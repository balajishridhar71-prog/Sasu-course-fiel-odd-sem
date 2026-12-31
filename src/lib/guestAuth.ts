export interface GuestUser {
  uid: string;
  username: string;
  displayName: string;
  role: 'guest';
}

export interface GuestSession {
  token: string;
  user: GuestUser;
}

export interface GuestAuthStatus {
  configured: boolean;
  source: 'env' | 'setup' | 'none';
}

// Held strictly in JS memory — never persisted to localStorage or sessionStorage
let inMemoryGuestToken: string | null = null;

export function getGuestToken(): string | null {
  return inMemoryGuestToken;
}

export function clearGuestToken(): void {
  inMemoryGuestToken = null;
}

async function parseJsonSafe(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function fetchGuestAuthStatus(): Promise<GuestAuthStatus> {
  const res = await fetch('/api/guest-auth/status', { method: 'GET' });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Unable to check guest login status.');
  }
  return {
    configured: Boolean(data.configured),
    source:
      data.source === 'env' || data.source === 'setup' || data.source === 'none'
        ? data.source
        : 'none',
  };
}

export async function setupGuestCredentials(
  username: string,
  password: string,
): Promise<GuestSession> {
  const res = await fetch('/api/guest-auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username.trim(), password }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Could not set up guest credentials.');
  }
  const token = typeof data.token === 'string' ? data.token : '';
  const userRaw = (data.user || {}) as Record<string, unknown>;
  const uname = typeof userRaw.username === 'string' ? userRaw.username : username.trim();
  const safeUid = `guest_${uname.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`;
  if (!token) {
    throw new Error('Server did not return a session token.');
  }
  inMemoryGuestToken = token;
  return {
    token,
    user: {
      uid: safeUid,
      username: uname,
      displayName: typeof userRaw.displayName === 'string' ? userRaw.displayName : 'Guest Faculty',
      role: 'guest',
    },
  };
}

export async function loginWithGuestCredentials(
  username: string,
  password: string,
): Promise<GuestSession> {
  const res = await fetch('/api/guest-auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username.trim(), password }),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Invalid username or password.');
  }
  const token = typeof data.token === 'string' ? data.token : '';
  const userRaw = (data.user || {}) as Record<string, unknown>;
  const uname = typeof userRaw.username === 'string' ? userRaw.username : username.trim();
  const safeUid = `guest_${uname.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`;
  if (!token) {
    throw new Error('Server did not return a session token.');
  }
  inMemoryGuestToken = token;
  return {
    token,
    user: {
      uid: safeUid,
      username: uname,
      displayName: typeof userRaw.displayName === 'string' ? userRaw.displayName : 'Guest Faculty',
      role: 'guest',
    },
  };
}
