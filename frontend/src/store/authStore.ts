import { create } from 'zustand';
import {
  signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, updateProfile, onIdTokenChanged, sendPasswordResetEmail,
  sendEmailVerification, type User as FirebaseUser,
} from '@firebase/auth';
import axios from 'axios';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';
import {
  closeRequestSession, openRequestSession, getSessionIdentity,
  setUnauthorizedHandler,
} from '../lib/session';
import type { User } from '../types';
import { safeGetItem, safeRemoveItem, safeSetItem } from '../utils/safeStorage';
import { authAPI, apiErrorMessage } from '../api/client';
import { useInterviewStore } from './interviewStore';
import { useResumeStore } from './resumeStore';
import { useAnalyticsStore } from './analyticsStore';
import { useSettingsStore } from './settingsStore';
import { useUIStore } from './uiStore';

const LOCAL_TOKEN = 'roundcraft-local-token';
let initialized = false;
let authVersion = 0;
let authAction = false;
let activeFirebaseUid: string | null = null;

function clearAccountData(keepOwner?: string) {
  useInterviewStore.getState().clearAccount(keepOwner);
  useResumeStore.getState().clearAccount();
  useAnalyticsStore.getState().reset();
  useSettingsStore.getState().resetAccount();
  useUIStore.getState().clearToasts();
}

function firebaseError(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password': return 'Invalid email or password.';
    case 'auth/email-already-in-use': return 'An account with this email already exists.';
    case 'auth/weak-password': return 'Use a stronger password.';
    case 'auth/invalid-email': return 'Please enter a valid email address.';
    case 'auth/network-request-failed': return 'Network error. Check your internet connection.';
    case 'auth/too-many-requests': return 'Too many attempts. Please try again later.';
    case 'auth/popup-closed-by-user': return 'Sign-in window closed before completion.';
    case 'auth/popup-blocked': return 'The sign-in popup was blocked. Allow popups and try again.';
    default: return 'Authentication failed. Please try again.';
  }
}

interface AuthState {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  initialized: boolean;
  loading: boolean;
  login: (user: User, token: string) => void;
  logout: () => Promise<void>;
  updateUser: (user: Partial<User>) => void;
  setLoading: (value: boolean) => void;
  signInWithGoogle: () => Promise<{ error?: string }>;
  signInWithEmail: (email: string, password: string, mode?: 'local' | 'firebase') => Promise<{ error?: string }>;
  signUpWithEmail: (email: string, password: string, firstName: string, lastName: string, mode?: 'local' | 'firebase') => Promise<{ error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ error?: string }>;
  initAuth: () => void;
}

export const useAuthStore = create<AuthState>((set, get) => {
  function clearSession() {
    closeRequestSession();
    activeFirebaseUid = null;
    safeRemoveItem(LOCAL_TOKEN, 'session');
    set({ user: null, token: null, isAuthenticated: false, initialized: true, loading: false });
    clearAccountData();
  }
  function activateLocal(user: User, token: string) {
    if (getSessionIdentity() !== user.id) clearAccountData(user.id);
    activeFirebaseUid = null;
    openRequestSession(user.id, async (force) => force ? null : get().token);
    // The JWT is scoped to this browser tab; user data is recovered from /me.
    safeSetItem(LOCAL_TOKEN, token, 'session');
    set({ user, token, isAuthenticated: true, initialized: true, loading: false });
  }
  async function activateFirebase(user: FirebaseUser, version: number) {
    if (!user.emailVerified) throw new Error('Verify your email before signing in.');
    const token = await user.getIdToken();
    const { data: verifiedUser } = await authAPI.verify(token);
    if (version !== authVersion || auth?.currentUser?.uid !== user.uid) return;
    if (getSessionIdentity() !== verifiedUser.id) clearAccountData(verifiedUser.id);
    safeRemoveItem(LOCAL_TOKEN, 'session');
    activeFirebaseUid = user.uid;
    openRequestSession(verifiedUser.id, async (force) => {
      if (auth?.currentUser?.uid !== user.uid || activeFirebaseUid !== user.uid) return null;
      const refreshed = await auth.currentUser.getIdToken(force);
      if (auth?.currentUser?.uid !== user.uid || activeFirebaseUid !== user.uid) return null;
      set({ token: refreshed });
      return refreshed;
    });
    set({ user: verifiedUser, token, isAuthenticated: true, initialized: true, loading: false });
  }
  function localLoginError(error: unknown, signingUp = false) {
    if (axios.isAxiosError(error)) {
      if (error.response?.status === 401) return 'Invalid email or password.';
      if ([400, 409, 422].includes(error.response?.status ?? 0)) {
        return signingUp ? 'Unable to create account. Check your details or sign in if you already have one.' : 'Check your login details.';
      }
    }
    return apiErrorMessage(error, 'Authentication failed. Please try again.');
  }
  async function performAuth(action: (version: number) => Promise<{ error?: string }>): Promise<{ error?: string }> {
    if (authAction) return { error: 'Another sign-in action is already in progress.' };
    authAction = true;
    const version = ++authVersion;
    clearSession();
    set({ loading: true });
    try {
      return await action(version);
    } finally {
      authAction = false;
      if (version === authVersion) set({ loading: false, initialized: true });
    }
  }

  return {
    user: null, token: null, isAuthenticated: false, initialized: false, loading: false,
    login: activateLocal,
    logout: async () => {
      ++authVersion;
      clearSession();
      if (auth) {
        try { await signOut(auth); } catch { /* Local state remains signed out. */ }
      }
    },
    updateUser: (updates) => set(state => ({ user: state.user ? { ...state.user, ...updates } : null })),
    setLoading: loading => set({ loading }),
    sendPasswordReset: async email => {
      if (!auth) return { error: 'Password reset is unavailable in local-account mode.' };
      try {
        await sendPasswordResetEmail(auth, email.trim());
        return {};
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'auth/user-not-found') return {};
        return { error: firebaseError(error) };
      }
    },
    signInWithGoogle: () => performAuth(async version => {
      if (!auth || !googleProvider) return { error: 'Google sign-in is not configured.' };
      try {
        const result = await signInWithPopup(auth, googleProvider);
        await activateFirebase(result.user, version);
        return {};
      } catch (error) {
        if (version === authVersion) {
          clearSession();
          try { await signOut(auth); } catch { /* Signed out locally. */ }
        }
        return { error: error instanceof Error && error.message === 'Verify your email before signing in.' ? error.message : firebaseError(error) };
      }
    }),
    signInWithEmail: (email, password, mode = auth ? 'firebase' : 'local') => performAuth(async version => {
      if (mode === 'firebase' && !auth) return { error: 'Google and Firebase sign-in are not configured.' };
      if (mode === 'firebase' && auth) {
        try {
          const result = await signInWithEmailAndPassword(auth, email.trim(), password);
          await activateFirebase(result.user, version);
          return {};
        } catch (error) {
          if (version === authVersion) {
            clearSession();
            try { await signOut(auth); } catch { /* Signed out locally. */ }
          }
          return { error: error instanceof Error && error.message === 'Verify your email before signing in.' ? error.message : firebaseError(error) };
        }
      }
      try {
        if (auth?.currentUser) await signOut(auth);
        const { data } = await authAPI.login(email.trim(), password);
        if (version === authVersion) activateLocal(data.user, data.access_token);
        return {};
      } catch (error) { return { error: localLoginError(error) }; }
    }),
    signUpWithEmail: (email, password, firstName, lastName, mode = auth ? 'firebase' : 'local') => performAuth(async version => {
      if (mode === 'firebase' && !auth) return { error: 'Google and Firebase sign-in are not configured.' };
      if (mode === 'firebase' && auth) {
        try {
          const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
          await updateProfile(result.user, { displayName: `${firstName.trim()} ${lastName.trim()}` });
          await sendEmailVerification(result.user);
          await signOut(auth);
          return { error: 'Verification email sent. Confirm your email address, then sign in.' };
        } catch (error) {
          if (version === authVersion) {
            clearSession();
            try { await signOut(auth); } catch { /* Signed out locally. */ }
          }
          return { error: firebaseError(error) };
        }
      }
      try {
        if (auth?.currentUser) await signOut(auth);
        const { data } = await authAPI.register({ email: email.trim(), password, firstName: firstName.trim(), lastName: lastName.trim() });
        if (version === authVersion) activateLocal(data.user, data.access_token);
        return {};
      } catch (error) { return { error: localLoginError(error, true) }; }
    }),
    initAuth: () => {
      if (initialized) return;
      initialized = true;
      // Discard previous app's unscoped, persisted credentials and private data.
      for (const key of ['prepmate-auth', 'prepmate-resume', 'prepmate-interview']) safeRemoveItem(key);
      const token = safeGetItem(LOCAL_TOKEN, 'session');
      const verifyingLocal = Boolean(token);
      if (auth && isFirebaseConfigured()) {
        onIdTokenChanged(auth, async firebaseUser => {
          if (authAction || (get().isAuthenticated && activeFirebaseUid === null)) return;
          if (verifyingLocal && !get().initialized) return;
          if (!firebaseUser || !firebaseUser.emailVerified) {
            ++authVersion;
            clearSession();
            return;
          }
          if (activeFirebaseUid === firebaseUser.uid && get().isAuthenticated) {
            // Every API call obtains a currently valid Firebase token from the SDK.
            return;
          }
          const version = ++authVersion;
          if (get().isAuthenticated) clearSession();
          set({ initialized: false, loading: true });
          try { await activateFirebase(firebaseUser, version); }
          catch {
            if (version === authVersion) clearSession();
          }
        }, () => { if (!get().isAuthenticated || activeFirebaseUid !== null) { ++authVersion; clearSession(); } });
        if (!token) return;
      }
      if (!token) { set({ initialized: true }); return; }
      const version = ++authVersion;
      set({ loading: true });
      void authAPI.verify(token).then(({ data }) => {
        if (version === authVersion) activateLocal(data, token);
      }).catch(() => {
        if (version === authVersion) clearSession();
      });
    },
  };
});

setUnauthorizedHandler(() => { void useAuthStore.getState().logout(); });
