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

interface ParsedResponse {
  ok: boolean;
  status: number;
  isJson: boolean;
  data: Record<string, unknown>;
}

async function fetchJsonSafe(url: string, init?: RequestInit): Promise<ParsedResponse> {
  const res = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const isJson = contentType.includes('application/json');
  let data: Record<string, unknown> = {};
  if (isJson) {
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      return { ok: false, status: res.status, isJson: false, data: {} };
    }
  }
  return { ok: res.ok && isJson, status: res.status, isJson, data };
}

function formatEndpointError(parsed: ParsedResponse, fallback: string): string {
  if (typeof parsed.data.error === 'string' && parsed.data.error.trim()) {
    return parsed.data.error;
  }
  if (parsed.status === 404 || !parsed.isJson) {
    return 'Guest login API is not available on this URL yet. Please redeploy the latest version or open the AI Studio preview link.';
  }
  if (parsed.status >= 500) {
    return `Guest login server returned HTTP ${parsed.status}. Please wait a moment and click Retry.`;
  }
  return fallback;
}

export async function fetchGuestAuthStatus(): Promise<GuestAuthStatus> {
  const parsed = await fetchJsonSafe('/api/guest-auth/status', { method: 'GET' });
  if (!parsed.ok) {
    throw new Error(formatEndpointError(parsed, 'Unable to check guest login status.'));
  }
  return {
    configured: Boolean(parsed.data.configured),
    source:
      parsed.data.source === 'env' || parsed.data.source === 'setup' || parsed.data.source === 'none'
        ? parsed.data.source
        : 'none',
  };
}

export async function setupGuestCredentials(
  username: string,
  password: string,
): Promise<GuestSession> {
  const parsed = await fetchJsonSafe('/api/guest-auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username.trim(), password }),
  });
  if (!parsed.ok) {
    throw new Error(formatEndpointError(parsed, 'Could not set up guest credentials.'));
  }
  const token = typeof parsed.data.token === 'string' ? parsed.data.token : '';
  const userRaw = (parsed.data.user || {}) as Record<string, unknown>;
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
  const parsed = await fetchJsonSafe('/api/guest-auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: username.trim(), password }),
  });
  if (!parsed.ok) {
    throw new Error(formatEndpointError(parsed, 'Invalid username or password.'));
  }
  const token = typeof parsed.data.token === 'string' ? parsed.data.token : '';
  const userRaw = (parsed.data.user || {}) as Record<string, unknown>;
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
