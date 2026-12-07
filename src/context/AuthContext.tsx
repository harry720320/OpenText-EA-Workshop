import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { ADMIN_EMAIL, auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ensureUserAccountAndProfile } from '../lib/firestoreService';
import { isValidOpenTextEmail } from '../lib/templateUtils';
import type { UserAccount } from '../types/workshop';

interface AuthContextValue {
  firebaseUser: User | null;
  userAccount: UserAccount | null;
  authReady: boolean;
  needsVerification: boolean;
  providerNotEnabled: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signIn: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  refreshVerification: () => Promise<void>;
  resetPassword: (email: string) => Promise<boolean>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapAuthError(err: unknown): { message: string; providerNotEnabled: boolean } {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return {
      message:
        'Email/Password sign-in is not yet enabled in Firebase Authentication. Follow the setup instructions below to turn it on in Firebase Console.',
      providerNotEnabled: true,
    };
  }
  if (code === 'auth/email-already-in-use') {
    return {
      message:
        'An account with this email already exists. Please switch to Architect Sign In (or use Forgot password? if needed).',
      providerNotEnabled: false,
    };
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return { message: 'Invalid email or password.', providerNotEnabled: false };
  }
  if (code === 'auth/weak-password') {
    return { message: 'Password must be at least 6 characters.', providerNotEnabled: false };
  }
  if (code === 'auth/too-many-requests') {
    return {
      message: 'Too many attempts. Please wait a moment and try again.',
      providerNotEnabled: false,
    };
  }
  return {
    message: err instanceof Error ? err.message : 'Authentication failed.',
    providerNotEnabled: false,
  };
}

const inflightSyncs = new Map<string, Promise<UserAccount>>();

async function syncVerifiedUser(user: User): Promise<UserAccount> {
  const existing = inflightSyncs.get(user.uid);
  if (existing) return existing;

  const promise = (async () => {
    // Force-refresh ID token so Firestore rules see email_verified == true in request.auth.token
    await user.getIdToken(true);
    if (!auth.currentUser || auth.currentUser.uid !== user.uid) {
      throw new Error('Authentication session ended before profile sync completed. Please sign in again.');
    }
    return ensureUserAccountAndProfile({
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Architect'),
    });
  })();

  inflightSyncs.set(user.uid, promise);
  try {
    return await promise;
  } finally {
    inflightSyncs.delete(user.uid);
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userAccount, setUserAccount] = useState<UserAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [providerNotEnabled, setProviderNotEnabled] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setIsVerified(false);
        setUserAccount(null);
        setAuthReady(true);
        return;
      }
      if (!user.email || !isValidOpenTextEmail(user.email)) {
        setAuthError('Access is restricted strictly to @opentext.com email addresses.');
        await firebaseSignOut(auth);
        setIsVerified(false);
        setUserAccount(null);
        setAuthReady(true);
        return;
      }

      if (!user.emailVerified) {
        // Reload once in case user verified in another tab
        try {
          await user.reload();
        } catch {
          // ignore reload failure
        }
      }

      if (!user.emailVerified) {
        setIsVerified(false);
        setUserAccount(null);
        setAuthReady(true);
        return;
      }

      setIsVerified(true);
      try {
        const account = await syncVerifiedUser(user);
        if (auth.currentUser?.uid === user.uid) {
          setUserAccount(account);
        }
      } catch (err) {
        if (auth.currentUser?.uid === user.uid) {
          setAuthError(err instanceof Error ? err.message : 'Failed to load architect profile.');
        }
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // Real-time listener on own user doc after account sync completes
  const activeUid = userAccount?.uid;
  useEffect(() => {
    if (!authReady || !isVerified || !activeUid) return;
    const unsub = onSnapshot(
      doc(db, 'users', activeUid),
      (snap) => {
        if (snap.exists()) {
          setUserAccount(snap.data() as UserAccount);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, `users/${activeUid}`);
      }
    );
    return unsub;
  }, [authReady, isVerified, activeUid]);

  const signIn = async (email: string, password: string) => {
    setAuthError(null);
    setProviderNotEnabled(false);
    const trimmed = email.trim().toLowerCase();
    if (!isValidOpenTextEmail(trimmed)) {
      setAuthError('Please sign in with your @opentext.com email address.');
      return;
    }
    try {
      const cred = await signInWithEmailAndPassword(auth, trimmed, password);
      if (!cred.user.emailVerified) {
        await cred.user.reload();
      }
      setFirebaseUser(cred.user);
      if (cred.user.emailVerified) {
        setIsVerified(true);
        const account = await syncVerifiedUser(cred.user);
        if (auth.currentUser?.uid === cred.user.uid) {
          setUserAccount(account);
        }
      } else {
        setIsVerified(false);
      }
    } catch (err) {
      const mapped = mapAuthError(err);
      setAuthError(mapped.message);
      setProviderNotEnabled(mapped.providerNotEnabled);
    }
  };

  const register = async (email: string, password: string, displayName: string) => {
    setAuthError(null);
    setProviderNotEnabled(false);
    const trimmed = email.trim().toLowerCase();
    if (!isValidOpenTextEmail(trimmed)) {
      setAuthError('Registration is restricted strictly to @opentext.com email addresses.');
      return;
    }
    if (!displayName.trim()) {
      setAuthError('Please enter your full name.');
      return;
    }
    try {
      const cred = await createUserWithEmailAndPassword(auth, trimmed, password);
      await updateProfile(cred.user, { displayName: displayName.trim() });
      await sendEmailVerification(cred.user);
      setFirebaseUser(cred.user);
      setIsVerified(false);
    } catch (err) {
      const mapped = mapAuthError(err);
      setAuthError(mapped.message);
      setProviderNotEnabled(mapped.providerNotEnabled);
    }
  };

  const resendVerification = async () => {
    if (!auth.currentUser) return;
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      const mapped = mapAuthError(err);
      setAuthError(mapped.message);
    }
  };

  const refreshVerification = async () => {
    if (!auth.currentUser) return;
    setAuthError(null);
    try {
      await auth.currentUser.reload();
      const refreshed = auth.currentUser;
      setFirebaseUser(refreshed);
      if (refreshed?.emailVerified && refreshed.email) {
        setIsVerified(true);
        const account = await syncVerifiedUser(refreshed);
        setUserAccount(account);
      } else {
        setIsVerified(false);
        setAuthError(
          'Email is not verified yet. Please check your email inbox and click the verification link.'
        );
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to refresh verification status.');
    }
  };

  const resetPassword = async (email: string): Promise<boolean> => {
    setAuthError(null);
    setProviderNotEnabled(false);
    const trimmed = email.trim().toLowerCase();
    if (!isValidOpenTextEmail(trimmed)) {
      setAuthError('Enter a valid @opentext.com or approved test email address first.');
      return false;
    }
    try {
      await sendPasswordResetEmail(auth, trimmed);
      return true;
    } catch (err) {
      const mapped = mapAuthError(err);
      setAuthError(mapped.message);
      setProviderNotEnabled(mapped.providerNotEnabled);
      return false;
    }
  };

  const signOut = async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
    setIsVerified(false);
    setUserAccount(null);
  };

  const needsVerification = Boolean(firebaseUser && !isVerified);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userAccount,
        authReady,
        needsVerification,
        providerNotEnabled,
        authError,
        clearAuthError: () => setAuthError(null),
        signIn,
        register,
        resendVerification,
        refreshVerification,
        resetPassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}

export function isSystemAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === ADMIN_EMAIL);
}
