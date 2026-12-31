import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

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

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const parts = token.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    sendJson(res, 401, { error: 'Invalid or expired guest session.' });
    return;
  }
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(parts[0]).digest('base64url');
  if (!safeEqualStrings(parts[1], expected)) {
    sendJson(res, 401, { error: 'Invalid or expired guest session.' });
    return;
  }
  try {
    const payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as {
      username?: unknown;
      role?: unknown;
      exp?: unknown;
    };
    if (
      payload.role !== 'guest' ||
      typeof payload.username !== 'string' ||
      typeof payload.exp !== 'number' ||
      Date.now() > payload.exp
    ) {
      sendJson(res, 401, { error: 'Invalid or expired guest session.' });
      return;
    }
    sendJson(res, 200, { user: { username: payload.username, displayName: 'Guest Faculty', role: 'guest' } });
  } catch {
    sendJson(res, 401, { error: 'Invalid or expired guest session.' });
  }
}
