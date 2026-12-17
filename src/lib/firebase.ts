import { initializeApp } from 'firebase/app';
import { AppCheck, initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

let appCheckInstance: AppCheck | null = null;

function initAppCheckOnce(): AppCheck | null {
  if (appCheckInstance || typeof window === 'undefined') {
    return appCheckInstance;
  }

  // Enable Firebase App Check debug token workflow only in local development builds
  if (import.meta.env.DEV && typeof self !== 'undefined') {
    const rawDebug = import.meta.env.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN;
    if (typeof rawDebug === 'string') {
      const trimmed = rawDebug.trim();
      if (trimmed === 'true') {
        (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
      } else if (trimmed && trimmed !== 'false') {
        (self as unknown as Record<string, unknown>).FIREBASE_APPCHECK_DEBUG_TOKEN = trimmed;
      }
    }
  }

  const envSiteKey =
    typeof import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY === 'string'
      ? import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY
      : '';
  const configSiteKey =
    'recaptchaSiteKey' in firebaseConfig && typeof firebaseConfig.recaptchaSiteKey === 'string'
      ? firebaseConfig.recaptchaSiteKey
      : '';
  const siteKey = (envSiteKey || configSiteKey).trim();

  // Gracefully skip App Check initialization until a reCAPTCHA v3 site key is configured
  if (!siteKey) {
    return null;
  }

  try {
    appCheckInstance = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (error) {
    if (import.meta.env.DEV) {
      console.warn('Firebase App Check initialization skipped:', error);
    }
  }

  return appCheckInstance;
}

export const appCheck = initAppCheckOnce();

// CRITICAL: Always pass firebaseConfig.firestoreDatabaseId explicitly
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
