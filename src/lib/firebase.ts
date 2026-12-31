import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = ['https://www.googleapis.com/auth/documents'] as const;

const app = initializeApp(firebaseConfig);
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({
  prompt: 'select_account',
  include_granted_scopes: 'true',
});

// Dedicated provider for explicit Google Docs connect/reconnect so Google always re-grants the Docs permission
function createDocsConsentProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
  });
  return provider;
}

// In-memory cache ONLY (never persisted to localStorage or sessionStorage)
let cachedDocsAccessToken: string | null = null;
let isConnectingDocs = false;

onAuthStateChanged(auth, (user: User | null) => {
  if (!user && !isConnectingDocs) {
    cachedDocsAccessToken = null;
  }
});

export function setDocsAccessToken(token: string | null): void {
  cachedDocsAccessToken = token;
}

export function getDocsAccessToken(): string | null {
  return cachedDocsAccessToken;
}

export function clearDocsAccessToken(): void {
  cachedDocsAccessToken = null;
}

export function isEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export async function signInWithGoogleRedirect(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

export async function completeGoogleRedirectSignIn(): Promise<User | null> {
  const result = await getRedirectResult(auth);
  if (!result) return null;
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedDocsAccessToken = credential.accessToken;
  }
  return result.user;
}

export function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `The domain "${host}" is not authorized in Firebase Authentication yet. Add it under Authentication → Settings → Authorized domains in Firebase Console.`;
    }
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Check your credentials or click "Create Account".';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to "Sign In" or reset your password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in Firebase Authentication yet. Please use "Continue with Google" or enable Email/Password in Firebase Console.';
    case 'auth/popup-blocked':
      return 'Popup was blocked by your browser. Please allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before completing. Please try again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting authentication server. Check your connection and retry.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    return cred.user;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function registerWithEmail(
  name: string,
  email: string,
  password: string,
): Promise<User> {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const trimmedName = name.trim().slice(0, 120);
    if (trimmedName) {
      await updateProfile(cred.user, { displayName: trimmedName });
    }
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Verification email can be resent from the workspace banner
    }
    return cred.user;
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function sendResetEmail(email: string): Promise<void> {
  const cleanEmail = email.trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Enter a valid email address first to receive a password reset link.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function resendVerificationEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in to send a verification email.');
  try {
    await sendEmailVerification(user);
  } catch (err) {
    throw new Error(mapAuthError(err));
  }
}

export async function refreshAuthVerification(): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  await reload(user);
  await user.getIdToken(true);
  return Boolean(auth.currentUser?.emailVerified);
}

export async function connectGoogleDocs(): Promise<{ user: User; accessToken: string }> {
  isConnectingDocs = true;
  try {
    const provider = createDocsConsentProvider();
    const result = auth.currentUser
      ? await reauthenticateWithPopup(auth.currentUser, provider)
      : await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error(
        'Google did not return a Docs access token. Please try connecting again and check the Google Docs permission box.',
      );
    }
    cachedDocsAccessToken = credential.accessToken;
    return { user: result.user, accessToken: credential.accessToken };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-blocked') {
      throw new Error('Popup was blocked by your browser. Please allow popups for this site and click Connect again.');
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google permission window was closed before completing. Please click Connect and finish sign-in.');
    }
    if (code === 'auth/user-mismatch') {
      // Fallback: user picked a different Google account inside reauthenticateWithPopup -> sign in cleanly
      const fallback = await signInWithPopup(auth, createDocsConsentProvider());
      const cred = GoogleAuthProvider.credentialFromResult(fallback);
      if (!cred?.accessToken) {
        throw new Error('Google did not return a Docs access token for that account.');
      }
      cachedDocsAccessToken = cred.accessToken;
      return { user: fallback.user, accessToken: cred.accessToken };
    }
    throw err instanceof Error ? err : new Error('Failed to connect Google Docs.');
  } finally {
    isConnectingDocs = false;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
