import { initializeApp, getApps, getApp } from '@firebase/app';
import { getAuth, GoogleAuthProvider, type Auth } from '@firebase/auth';

function configured(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !/^(your[_-]|replace[_-]|<|example)/i.test(value.trim());
}

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let instance: Auth | null = null;
let provider: GoogleAuthProvider | null = null;
if ([firebaseConfig.apiKey, firebaseConfig.authDomain, firebaseConfig.projectId, firebaseConfig.appId].every(configured)) {
  try {
    instance = getAuth(getApps().length ? getApp() : initializeApp(firebaseConfig));
    provider = new GoogleAuthProvider();
  } catch {
    // Invalid configuration should not crash the local-account mode.
  }
}

export const auth = instance;
export const googleProvider = provider;
export const isFirebaseConfigured = () => auth !== null && googleProvider !== null;
