import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  profileReady: boolean;
  authLoading: boolean;
  authError: string | null;
  externalBrowserAuthWaiting: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithManualAuthCode: (code: string) => Promise<boolean>;
  cancelExternalBrowserAuth: () => void;
  signOutUser: () => Promise<void>;
}

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

function clampStr(val: string | null | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

async function ensureMasterUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = clampStr(user.displayName || '교사', 100);
    const email = clampStr(user.email || '', 200);
    const photoURL = clampStr(user.photoURL, 500);
    const authProvider = clampStr(user.providerData?.[0]?.providerId || 'google.com', 40);
    const emailVerified = Boolean(user.emailVerified);

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        email,
        authProvider,
        emailVerified,
        lastLoginAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(ref, payload);
    } else {
      const patch: Record<string, unknown> = {
        displayName,
        email,
        authProvider,
        emailVerified,
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) patch.photoURL = photoURL;
      await updateDoc(ref, patch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [externalBrowserAuthWaiting, setExternalBrowserAuthWaiting] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfileReady(false);
        return;
      }
      setExternalBrowserAuthWaiting(false);
      setAuthError(null);
      setProfileReady(false);
      ensureMasterUserProfile(nextUser)
        .then(() => setProfileReady(true))
        .catch((err) => {
          setAuthError(err instanceof Error ? err.message : '프로필 초기화에 실패했습니다.');
        });
    });
    return unsubscribe;
  }, []);

  const completeSignInWithTokens = useCallback(
    async (idToken?: string | null, accessToken?: string | null): Promise<boolean> => {
      if (!idToken && !accessToken) return false;
      setAuthLoading(true);
      setAuthError(null);
      try {
        const credential = GoogleAuthProvider.credential(idToken ?? null, accessToken ?? null);
        await signInWithCredential(auth, credential);
        setExternalBrowserAuthWaiting(false);
        return true;
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Google 로그인 연동에 실패했습니다.');
        return false;
      } finally {
        setAuthLoading(false);
      }
    },
    []
  );

  // Bridge credential returned from Electron's external system browser loopback server
  useEffect(() => {
    if (typeof window === 'undefined' || !window.electronAPI?.onGoogleAuthResult) return;
    return window.electronAPI.onGoogleAuthResult(async (payload) => {
      if (payload?.error) {
        setAuthError(payload.error);
        setAuthLoading(false);
        setExternalBrowserAuthWaiting(false);
        return;
      }
      if (payload?.idToken || payload?.accessToken) {
        await completeSignInWithTokens(payload.idToken, payload.accessToken);
      }
    });
  }, [completeSignInWithTokens]);

  const signInWithManualAuthCode = useCallback(
    async (code: string): Promise<boolean> => {
      const trimmed = code.trim();
      if (!trimmed) return false;
      try {
        const decoded = JSON.parse(atob(trimmed)) as {
          idToken?: string | null;
          accessToken?: string | null;
        };
        return await completeSignInWithTokens(decoded.idToken, decoded.accessToken);
      } catch {
        setAuthError('유효하지 않은 인증 코드입니다. 브라우저에서 복사한 코드를 정확히 붙여넣어 주세요.');
        return false;
      }
    },
    [completeSignInWithTokens]
  );

  const cancelExternalBrowserAuth = useCallback(() => {
    setExternalBrowserAuthWaiting(false);
    setAuthLoading(false);
  }, []);

  const signInWithGoogle = async () => {
    setAuthError(null);
    const isElectron = typeof window !== 'undefined' && Boolean(window.electronAPI?.isElectron);

    // In Electron desktop app: ALWAYS open Google OAuth in the user's real default system browser
    // (Chrome / Edge) via shell.openExternal so Google never blocks embedded Electron WebViews
    // with "브라우저 또는 앱이 안전하지 않을 수 있습니다".
    if (isElectron && window.electronAPI?.openGoogleAuthWindow) {
      setExternalBrowserAuthWaiting(true);
      try {
        await window.electronAPI.openGoogleAuthWindow();
      } catch (err) {
        setExternalBrowserAuthWaiting(false);
        setAuthError(
          err instanceof Error ? err.message : '외부 웹 브라우저 로그인 창을 열지 못했습니다.'
        );
      }
      return;
    }

    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google 로그인에 실패했습니다.';
      if (msg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setAuthError(
          `현재 실행 도메인(${host})이 Firebase 승인 도메인에 등록되어 있지 않습니다. (Firebase 콘솔 → Authentication → 설정 → 승인된 도메인에 추가하거나 localhost로 실행해 주세요.)`
        );
      } else if (!msg.includes('popup-closed-by-user')) {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const signOutUser = async () => {
    setAuthLoading(true);
    setAuthError(null);
    setExternalBrowserAuthWaiting(false);
    try {
      await signOut(auth);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : '로그아웃에 실패했습니다.');
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        authReady,
        profileReady,
        authLoading,
        authError,
        externalBrowserAuthWaiting,
        signInWithGoogle,
        signInWithManualAuthCode,
        cancelExternalBrowserAuth,
        signOutUser,
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebaseAuth(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebaseAuth must be used inside FirebaseProvider');
  }
  return ctx;
}
