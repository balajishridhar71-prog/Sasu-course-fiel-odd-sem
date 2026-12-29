import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = ['https://www.googleapis.com/auth/documents'] as const;

const app = initializeApp(firebaseConfig);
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
