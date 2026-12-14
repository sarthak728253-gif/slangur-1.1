import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import {
  getDailyChallengesForDate,
  getIstDateKey,
  getIstMonthKey,
  getIstWeekKey,
  ROLE_LEVELS,
  validateCustomRoleTitle,
  XP_REWARDS,
} from './src/lib/xpLogic.ts';

const PORT = Number(process.env.PORT || 3000);
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB decoded binary max
const MAX_JSON_BODY_BYTES = 7 * 1024 * 1024; // Base64 overhead for up to 4 MB image
let uploadsDir = path.resolve(process.cwd(), 'uploads');
const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9_-]+\.(png|jpg|webp|gif)$/;
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

interface FirebaseAppletConfig {
  apiKey?: string;
  projectId?: string;
}

function loadFirebaseConfig(): { apiKey: string; projectId: string } {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw) as FirebaseAppletConfig;
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      projectId: typeof parsed.projectId === 'string' ? parsed.projectId : '',
    };
  } catch {
    return { apiKey: '', projectId: '' };
  }
}

const { apiKey: FIREBASE_API_KEY, projectId: FIREBASE_PROJECT_ID } = loadFirebaseConfig();

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleFirebaseCerts(): Promise<Record<string, string> | null> {
  if (cachedGoogleCerts && Date.now() < cachedGoogleCerts.expiresAt) {
    return cachedGoogleCerts.certs;
  }
  try {
    const resp = await fetch(GOOGLE_CERTS_URL);
    if (!resp.ok) return null;
    const certs = (await resp.json()) as Record<string, string>;
    const cacheControl = resp.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
    cachedGoogleCerts = {
      certs,
      expiresAt: Date.now() + Math.min(maxAgeMs, 6 * 3600 * 1000),
    };
    return certs;
  } catch {
    return null;
  }
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const json = Buffer.from(segment, 'base64url').toString('utf-8');
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

async function verifyJwtWithGoogleCerts(
  idToken: string
): Promise<{ uid: string; emailVerified: boolean } | null> {
  if (!FIREBASE_PROJECT_ID) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerSeg, payloadSeg, signatureSeg] = parts;
  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerSeg);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email_verified?: boolean;
  }>(payloadSeg);

  if (!header || !payload || header.alg !== 'RS256' || !header.kid) {
    return null;
  }

  const expectedIssuer = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== FIREBASE_PROJECT_ID ||
    payload.iss !== expectedIssuer ||
    typeof payload.sub !== 'string' ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec - 60
  ) {
    return null;
  }

  const certs = await getGoogleFirebaseCerts();
  const certPem = certs?.[header.kid];
  if (!certPem) {
    // Refresh certs once in case Google rotated keys
    cachedGoogleCerts = null;
    const refreshed = await getGoogleFirebaseCerts();
    const refreshedCert = refreshed?.[header.kid];
    if (!refreshedCert) return null;
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerSeg}.${payloadSeg}`);
    verifier.end();
    const ok = verifier.verify(refreshedCert, Buffer.from(signatureSeg, 'base64url'));
    if (!ok) return null;
  } else {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerSeg}.${payloadSeg}`);
    verifier.end();
    const ok = verifier.verify(certPem, Buffer.from(signatureSeg, 'base64url'));
    if (!ok) return null;
  }

  return {
    uid: payload.sub,
    emailVerified: Boolean(payload.email_verified),
  };
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; emailVerified: boolean } | null> {
  if (!idToken || idToken.length > 8192) {
    return null;
  }

  // Primary: local cryptographic RS256 verification against Google's official Firebase X.509 certs
  const certVerified = await verifyJwtWithGoogleCerts(idToken);
  if (certVerified) {
    return certVerified;
  }

  // Fallback: Identity Toolkit lookup
  if (!FIREBASE_API_KEY) {
    return null;
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return {
      uid: user.localId,
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

type VerifiedImageFormat = {
  ext: 'png' | 'jpg' | 'webp' | 'gif';
  mime: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
};

function detectImageFormat(buf: Buffer): VerifiedImageFormat | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }

  // GIF: GIF87a or GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return { ext: 'gif', mime: 'image/gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }

  return null;
}

const SAFE_CLOUD_NAME_REGEX = /^[a-zA-Z0-9_-]+$/;

function readConfiguredEnv(name: string): string {
  const raw = process.env[name]?.trim() || '';
  const unquoted = raw.replace(/^["']|["']$/g, '').trim();
  if (!unquoted || /^(MY_|YOUR_|CHANGE_ME|PLACEHOLDER)/i.test(unquoted)) {
    return '';
  }
  return unquoted;
}

async function uploadToCloudinaryIfConfigured(
  buf: Buffer,
  mime: string
): Promise<string | null> {
  const cloudName = readConfiguredEnv('CLOUDINARY_CLOUD_NAME');
  const apiKey = readConfiguredEnv('CLOUDINARY_API_KEY');
  const apiSecret = readConfiguredEnv('CLOUDINARY_API_SECRET');
  if (!cloudName || !apiKey || !apiSecret || !SAFE_CLOUD_NAME_REGEX.test(cloudName)) {
    return null;
  }

  const timestamp = Math.floor(Date.now() / 1000).toString();
  const folder = 'slangur';
  const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(signaturePayload).digest('hex');

  const form = new FormData();
  const base64DataUri = `data:${mime};base64,${buf.toString('base64')}`;
  form.append('file', base64DataUri);
  form.append('api_key', apiKey);
  form.append('timestamp', timestamp);
  form.append('folder', folder);
  form.append('signature', signature);

  try {
    const resp = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!resp.ok) {
      console.warn(
        `[uploads] Cloudinary returned HTTP ${resp.status}; falling back to built-in image host.`
      );
      return null;
    }
    const result = (await resp.json()) as { secure_url?: string };
    if (typeof result.secure_url !== 'string' || !result.secure_url.startsWith('https://')) {
      console.warn('[uploads] Cloudinary returned an unexpected payload; falling back to built-in host.');
      return null;
    }
    return result.secure_url;
  } catch {
    console.warn('[uploads] Cloudinary request unreachable; falling back to built-in image host.');
    return null;
  }
}

const MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

function parseUploadBodyMiddleware(req: Request, res: Response, next: NextFunction) {
  const contentType = (req.headers['content-type'] || '').toLowerCase();
  const parser = contentType.includes('application/json')
    ? express.json({ limit: MAX_JSON_BODY_BYTES })
    : express.raw({ type: '*/*', limit: MAX_UPLOAD_BYTES + 256 * 1024 });

  parser(req, res, (err: unknown) => {
    if (err) {
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: number }).status)
          : 400;
      if (status === 413) {
        res.status(413).json({ error: 'Image must be 4 MB or smaller.' });
        return;
      }
      res.status(400).json({ error: 'Could not read uploaded image data.' });
      return;
    }
    next();
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  try {
    fs.mkdirSync(uploadsDir, { recursive: true });
  } catch {
    uploadsDir = path.join(os.tmpdir(), 'slangur-uploads');
    try {
      fs.mkdirSync(uploadsDir, { recursive: true });
    } catch {
      // Non-fatal: server still boots cleanly
    }
  }

  app.get('/healthz', (_req: Request, res: Response) => {
    res.status(200).json({ ok: true });
  });

  // Authenticated image upload endpoint (standard JSON or binary body; Cloudinary CDN or built-in host)
  app.post('/api/uploads', parseUploadBodyMiddleware, async (req: Request, res: Response) => {
    let token = '';
    let imageBuffer: Buffer | null = null;

    if (Buffer.isBuffer(req.body)) {
      imageBuffer = req.body;
    } else if (req.body && typeof req.body === 'object') {
      const jsonBody = req.body as { idToken?: unknown; imageBase64?: unknown };
      if (typeof jsonBody.idToken === 'string') {
        token = jsonBody.idToken.trim();
      }
      if (typeof jsonBody.imageBase64 === 'string' && jsonBody.imageBase64.length > 0) {
        const cleaned = jsonBody.imageBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '').trim();
        imageBuffer = Buffer.from(cleaned, 'base64');
      }
    }

    if (!token) {
      const firebaseHeader = req.headers['x-firebase-auth'];
      const customToken = Array.isArray(firebaseHeader)
        ? firebaseHeader[0]?.trim() || ''
        : typeof firebaseHeader === 'string'
          ? firebaseHeader.trim()
          : '';
      const authHeader = req.headers.authorization || '';
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      token = customToken || bearerToken;
    }

    if (!token) {
      res.status(401).json({ error: 'Sign in with Google to upload images.' });
      return;
    }

    const verifiedUser = await verifyFirebaseIdToken(token);
    if (!verifiedUser) {
      console.warn('[uploads] Rejected upload: Firebase ID token verification failed.');
      res.status(401).json({ error: 'Invalid or expired sign-in session. Please sign in again.' });
      return;
    }
    if (!verifiedUser.emailVerified) {
      console.warn('[uploads] Rejected upload: unverified email account.');
      res.status(403).json({ error: 'Verified account required to upload images.' });
      return;
    }

    if (!imageBuffer || imageBuffer.length === 0) {
      res.status(400).json({ error: 'No image file received.' });
      return;
    }
    if (imageBuffer.length > MAX_UPLOAD_BYTES) {
      res.status(413).json({ error: 'Image must be 4 MB or smaller.' });
      return;
    }

    const detected = detectImageFormat(imageBuffer);
    if (!detected) {
      res.status(400).json({
        error: 'Unsupported image format. Upload a valid PNG, JPG, WebP, or GIF image.',
      });
      return;
    }

    try {
      const cloudinaryUrl = await uploadToCloudinaryIfConfigured(imageBuffer, detected.mime);
      if (cloudinaryUrl) {
        res.status(201).json({ url: cloudinaryUrl, host: 'cloudinary' });
        return;
      }

      await fs.promises.mkdir(uploadsDir, { recursive: true });
      const filename = `${crypto.randomUUID()}.${detected.ext}`;
      const targetPath = path.resolve(uploadsDir, filename);
      if (!targetPath.startsWith(uploadsDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }

      await fs.promises.writeFile(targetPath, imageBuffer);
      res.status(201).json({ url: `/uploads/${filename}`, host: 'slangur' });
    } catch (err) {
      console.error('[uploads] Storage error:', err instanceof Error ? err.message : 'unknown');
      res.status(502).json({ error: 'Could not store your image right now. Please try again.' });
    }
  });

  // Serve hosted uploaded images with strict path confinement and safe headers
  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    if (!SAFE_FILENAME_REGEX.test(filename)) {
      res.status(400).end();
      return;
    }

    const resolvedPath = path.resolve(uploadsDir, filename);
    if (!resolvedPath.startsWith(uploadsDir + path.sep)) {
      res.status(403).end();
      return;
    }

    if (!fs.existsSync(resolvedPath)) {
      res.status(404).end();
      return;
    }

    const ext = filename.split('.').pop()?.toLowerCase() || '';
    const mime = MIME_BY_EXT[ext] || 'application/octet-stream';
    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(resolvedPath);
  });

  // Authoritative IST (Asia/Kolkata) XP period metadata and daily challenge catalog
  app.get('/api/xp/meta', (_req: Request, res: Response) => {
    const now = new Date();
    const istDate = getIstDateKey(now);
    const istWeek = getIstWeekKey(now);
    const istMonth = getIstMonthKey(now);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      serverTimeIso: now.toISOString(),
      timezone: 'Asia/Kolkata',
      istDate,
      istWeek,
      istMonth,
      rewards: XP_REWARDS,
      levels: ROLE_LEVELS,
      dailyChallenges: getDailyChallengesForDate(istDate),
    });
  });

  // Server-side validation for Level 4+ custom role titles (verified Firebase ID token required)
  app.post(
    '/api/roles/validate-title',
    express.json({ limit: '16kb' }),
    async (req: Request, res: Response) => {
      const authHeader = req.headers.authorization || '';
      const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const firebaseHeader = req.headers['x-firebase-auth'];
      const headerToken = Array.isArray(firebaseHeader)
        ? firebaseHeader[0]?.trim() || ''
        : typeof firebaseHeader === 'string'
          ? firebaseHeader.trim()
          : '';
      const bodyToken =
        req.body && typeof req.body === 'object' && typeof (req.body as { idToken?: unknown }).idToken === 'string'
          ? String((req.body as { idToken: string }).idToken).trim()
          : '';
      const token = headerToken || bearerToken || bodyToken;

      if (!token) {
        res.status(401).json({ valid: false, error: 'Sign in with Google to customize your role title.' });
        return;
      }

      const verifiedUser = await verifyFirebaseIdToken(token);
      if (!verifiedUser || !verifiedUser.emailVerified) {
        res.status(401).json({ valid: false, error: 'Invalid or expired sign-in session.' });
        return;
      }

      const rawTitle =
        req.body && typeof req.body === 'object' ? (req.body as { title?: unknown }).title : undefined;

      // Explicit null or empty string means "restore default role title"
      if (rawTitle === null || rawTitle === '') {
        res.status(200).json({ valid: true, sanitized: '' });
        return;
      }

      if (typeof rawTitle !== 'string') {
        res.status(400).json({ valid: false, error: 'Role title must be text.' });
        return;
      }

      const result = validateCustomRoleTitle(rawTitle);
      if (!result.valid) {
        res.status(400).json({ valid: false, error: result.error || 'Invalid custom role title.' });
        return;
      }

      res.status(200).json({ valid: true, sanitized: result.sanitized });
    }
  );

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Slangur server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
