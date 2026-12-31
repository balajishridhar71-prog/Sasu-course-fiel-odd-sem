import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const attempts = new Map<string, { count: number; resetAt: number }>();

function sendJson(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function safeEqualStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const rec = attempts.get(ip);
  if (!rec || now > rec.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
    return false;
  }
  rec.count += 1;
  return rec.count > 12;
}

function signToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: `guest_${username.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`,
      username,
      role: 'guest',
      exp: Date.now() + TOKEN_TTL_MS,
    }),
    'utf8',
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

async function readJsonBody(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
    if (chunks.reduce((sum, c) => sum + c.length, 0) > 16 * 1024) {
      throw new Error('Request body too large');
    }
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') as Record<string, unknown>;
  } catch {
    return {};
  }
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse,
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const clientIp = forwarded || String(req.socket.remoteAddress || 'unknown');
  if (isRateLimited(clientIp)) {
    sendJson(res, 429, { error: 'Too many login attempts. Please wait a few minutes and try again.' });
    return;
  }

  const envPassword = process.env.GUEST_PASSWORD || '';
  if (!envPassword) {
    sendJson(res, 409, {
      error: 'Guest login is not configured on this deployment. Set GUEST_USERNAME and GUEST_PASSWORD in your environment variables.',
    });
    return;
  }
  const envUsername = (process.env.GUEST_USERNAME || 'guest').trim() || 'guest';

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch {
    sendJson(res, 400, { error: 'Invalid request payload.' });
    return;
  }
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password || username.length > 100 || password.length > 128) {
    sendJson(res, 400, { error: 'Please enter both username and password.' });
    return;
  }

  const userOk = safeEqualStrings(username.toLowerCase(), envUsername.toLowerCase());
  const passOk = safeEqualStrings(password, envPassword);
  if (!userOk || !passOk) {
    sendJson(res, 401, { error: 'Invalid guest username or password.' });
    return;
  }

  const token = signToken(envUsername);
  sendJson(res, 200, {
    token,
    user: { username: envUsername, displayName: 'Guest Faculty', role: 'guest' },
  });
}
