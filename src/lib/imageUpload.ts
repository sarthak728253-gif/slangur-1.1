import { auth } from './firebase';
import { isValidEditorialImageUrl } from './slangLogic';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
] as const;

export const MAX_IMAGE_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB
const MAX_DIMENSION_PX = 1600;
const COMPRESS_THRESHOLD_BYTES = 1.2 * 1024 * 1024; // Optimize photos above 1.2 MB

function isAllowedDirectMime(mime: string): boolean {
  return ALLOWED_IMAGE_MIME_TYPES.includes(mime as (typeof ALLOWED_IMAGE_MIME_TYPES)[number]);
}

function normalizeImageForUpload(file: File): Promise<Blob | null> {
  return new Promise((resolve) => {
    let settled = false;
    const objectUrl = URL.createObjectURL(file);
    const finish = (result: Blob | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      URL.revokeObjectURL(objectUrl);
      resolve(result);
    };

    const timer = window.setTimeout(() => finish(null), 6000);
    const img = new Image();

    img.onload = () => {
      try {
        const { naturalWidth: w, naturalHeight: h } = img;
        if (!w || !h) {
          finish(null);
          return;
        }
        const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const preferredType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        canvas.toBlob(
          (blob) => {
            if (blob && blob.size <= MAX_IMAGE_UPLOAD_BYTES) {
              finish(blob);
              return;
            }
            canvas.toBlob((jpegBlob) => finish(jpegBlob), 'image/jpeg', 0.8);
          },
          preferredType,
          0.85
        );
      } catch {
        finish(null);
      }
    };

    img.onerror = () => finish(null);
    img.src = objectUrl;
  });
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Invalid image encoding'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(new Error('Could not read selected image file'));
    reader.readAsDataURL(blob);
  });
}

export async function uploadImageFile(
  file: File
): Promise<{ ok: true; url: string; host: string } | { ok: false; error: string }> {
  const user = auth.currentUser;
  if (!user) {
    return {
      ok: false,
      error: 'Please sign in with Google before uploading an image.',
    };
  }

  let payload: Blob = file;

  const isGif = file.type === 'image/gif' || /\.gif$/i.test(file.name);
  const needsOptimization =
    !isGif && (!isAllowedDirectMime(file.type) || file.size > COMPRESS_THRESHOLD_BYTES);

  if (needsOptimization) {
    const optimized = await normalizeImageForUpload(file);
    if (optimized) {
      payload = optimized;
    } else if (!isAllowedDirectMime(file.type)) {
      return {
        ok: false,
        error: 'Please choose a PNG, JPG, WebP, or GIF image.',
      };
    }
  }

  if (payload.size === 0) {
    return {
      ok: false,
      error: 'Selected image file is empty. Please pick another image.',
    };
  }

  if (payload.size > MAX_IMAGE_UPLOAD_BYTES) {
    return {
      ok: false,
      error: 'Keep image uploads 4 MB or smaller.',
    };
  }

  try {
    const [idToken, imageBase64] = await Promise.all([
      user.getIdToken(true),
      blobToBase64(payload),
    ]);

    const resp = await fetch('/api/uploads', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        idToken,
        imageBase64,
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      url?: string;
      host?: string;
      error?: string;
    };

    if (!resp.ok || !data.url || !isValidEditorialImageUrl(data.url)) {
      return {
        ok: false,
        error: data.error || `Upload failed (HTTP ${resp.status}). Please try again.`,
      };
    }

    return {
      ok: true,
      url: data.url,
      host: data.host || 'slangur',
    };
  } catch {
    return {
      ok: false,
      error: 'Network error while uploading your image. Please try again.',
    };
  }
}
