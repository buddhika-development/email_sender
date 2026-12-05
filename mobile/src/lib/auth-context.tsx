import { isRunningInExpoGo } from 'expo';
import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { ApiError, exchangeCode, getCurrentUser, setSignedOutHandler, setToken, type User } from '@/lib/api';
import { API_URL } from '@/lib/config';
import { deleteToken, readToken, saveToken } from '@/lib/session-store';

const ERRORS: Record<string, string> = {
  not_configured: 'Google sign-in is not set up on the server yet.',
  invalid_state: 'The sign-in expired. Please try again.',
  access_denied: 'Sign-in was cancelled.',
  missing_permissions: 'Please allow both Gmail permissions to use the app.',
  failed: 'Sign-in failed. Please try again.',
};

/**
 * Expo Go can only be reopened with an exp:// address. Linking.createURL does not give one
 * when Expo Go reports itself as a normal app (seen on Android), so it is built here.
 */
function returnAddress() {
  const devServer = Constants.expoConfig?.hostUri;
  return isRunningInExpoGo() && devServer ? `exp://${devServer}/--/auth` : Linking.createURL('auth');
}

/** Where Google sign-in returns to. The server must list it in MOBILE_REDIRECT_URIS. */
export const redirectUri = returnAddress();

type Status = 'loading' | 'signedOut' | 'signedIn' | 'offline';

type Auth = {
  status: Status;
  user: User | null;
  signingIn: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  retry: () => void;
};

const AuthContext = createContext<Auth | null>(null);

export function useAuth(): Auth {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}

/** A random secret that proves the app asking for the token is the one that started sign-in. */
async function createProof() {
  const bytes = await Crypto.getRandomBytesAsync(32);
  const verifier = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return { verifier, challenge: hash.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  const signOut = useCallback(async () => {
    setToken(null);
    setUser(null);
    setStatus('signedOut');
    await deleteToken();
  }, []);

  useEffect(() => setSignedOutHandler(() => void signOut()), [signOut]);

  // on start, see whether the saved token still works
  useEffect(() => {
    let current = true;
    async function restore() {
      const saved = await readToken().catch(() => null);
      if (!saved) {
        if (current) setStatus('signedOut');
        return;
      }
      setToken(saved);
      try {
        const found = await getCurrentUser();
        if (!current) return;
        setUser(found);
        setStatus('signedIn');
      } catch (cause) {
        // a 401 has already signed the user out
        if (current && !(cause instanceof ApiError && cause.status === 401)) setStatus('offline');
      }
    }
    void restore();
    return () => {
      current = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setStatus('loading');
    setAttempt((count) => count + 1);
  }, []);

  const signIn = useCallback(async () => {
    if (!API_URL) {
      setError('Set EXPO_PUBLIC_API_URL in mobile/.env.local and restart the app.');
      return;
    }
    setSigningIn(true);
    setError(null);
    try {
      const { verifier, challenge } = await createProof();
      const url =
        `${API_URL}/api/auth/google/login?client=mobile` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}&code_challenge=${challenge}`;
      const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);
      // closing the browser is not an error
      if (result.type !== 'success') return;

      const { queryParams } = Linking.parse(result.url);
      const code = queryParams?.code;
      if (typeof code !== 'string') {
        const reason = typeof queryParams?.error === 'string' ? queryParams.error : 'failed';
        setError(ERRORS[reason] ?? ERRORS.failed);
        return;
      }
      const session = await exchangeCode(code, verifier);
      await saveToken(session.token);
      setToken(session.token);
      setUser(session.user);
      setStatus('signedIn');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : ERRORS.failed);
    } finally {
      setSigningIn(false);
    }
  }, []);

  const value = useMemo(
    () => ({ status, user, signingIn, error, signIn, signOut, retry }),
    [status, user, signingIn, error, signIn, signOut, retry],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
