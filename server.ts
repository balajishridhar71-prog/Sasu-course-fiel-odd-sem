import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Persistent directory for uploaded course file documents (original formats preserved verbatim)
const UPLOADS_DIR = path.resolve(__dirname, 'data', 'uploads');
const UPLOADS_INDEX_PATH = path.resolve(UPLOADS_DIR, 'index.json');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface StoredUploadRecord {
  id: string;
  courseId: string;
  ownerId: string;
  tocKey: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

function readUploadsIndex(): Record<string, StoredUploadRecord> {
  try {
    if (!fs.existsSync(UPLOADS_INDEX_PATH)) return {};
    const raw = fs.readFileSync(UPLOADS_INDEX_PATH, 'utf8');
    return JSON.parse(raw) as Record<string, StoredUploadRecord>;
  } catch {
    return {};
  }
}

function writeUploadsIndex(index: Record<string, StoredUploadRecord>): void {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  fs.writeFileSync(UPLOADS_INDEX_PATH, JSON.stringify(index, null, 2), 'utf8');
}

function safeId(input: string): string {
  return String(input || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
}

function sanitizeFileName(name: string): string {
  const base = path.basename(String(name || 'document')).replace(/[^\w.\- ()]/g, '_');
  return base.slice(0, 140) || 'document';
}

const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/csv',
  'text/plain',
]);

const ALLOWED_UPLOAD_EXTS = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.png', '.jpg', '.jpeg', '.webp', '.csv', '.txt',
]);

const ALLOWED_EXTRACT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 500, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'API access was denied. Please verify your Gemini API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw.length > 260 ? raw.slice(0, 260) : raw,
  };
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // --- Guest User Fixed Username & Password Authentication (Server-Verified) ---
  const GUEST_AUTH_PATH = path.resolve(__dirname, 'data', 'guest_auth.json');
  const GUEST_SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
  const GUEST_TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
  const loginAttempts = new Map<string, { count: number; resetAt: number }>();

  interface StoredGuestAuth {
    username: string;
    salt: string;
    hash: string;
    createdAt: string;
  }

  function isGuestRateLimited(ip: string): boolean {
    const now = Date.now();
    const rec = loginAttempts.get(ip);
    if (!rec || now > rec.resetAt) {
      loginAttempts.set(ip, { count: 1, resetAt: now + 5 * 60 * 1000 });
      return false;
    }
    rec.count += 1;
    return rec.count > 12;
  }

  function safeEqualStrings(a: string, b: string): boolean {
    const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
    const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
    return crypto.timingSafeEqual(hashA, hashB);
  }

  function readStoredGuestAuth(): StoredGuestAuth | null {
    try {
      if (!fs.existsSync(GUEST_AUTH_PATH)) return null;
      const parsed = JSON.parse(fs.readFileSync(GUEST_AUTH_PATH, 'utf8')) as Partial<StoredGuestAuth>;
      if (
        typeof parsed.username === 'string' &&
        typeof parsed.salt === 'string' &&
        typeof parsed.hash === 'string'
      ) {
        return {
          username: parsed.username,
          salt: parsed.salt,
          hash: parsed.hash,
          createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  function signGuestToken(username: string): string {
    const payload = Buffer.from(
      JSON.stringify({
        sub: `guest_${username.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64)}`,
        username,
        role: 'guest',
        exp: Date.now() + GUEST_TOKEN_TTL_MS,
      }),
      'utf8',
    ).toString('base64url');
    const sig = crypto
      .createHmac('sha256', GUEST_SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    return `${payload}.${sig}`;
  }

  function verifyGuestToken(token: string): { username: string; role: 'guest' } | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    if (!payloadB64 || !sigB64) return null;
    const expectedSig = crypto
      .createHmac('sha256', GUEST_SESSION_SECRET)
      .update(payloadB64)
      .digest('base64url');
    if (!safeEqualStrings(sigB64, expectedSig)) return null;
    try {
      const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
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
        return null;
      }
      return { username: payload.username, role: 'guest' };
    } catch {
      return null;
    }
  }

  function getEnvGuestConfig(): { username: string; password: string } | null {
    const pw = process.env.GUEST_PASSWORD || '';
    if (!pw) return null;
    const uname = (process.env.GUEST_USERNAME || 'guest').trim();
    return { username: uname || 'guest', password: pw };
  }

  app.get('/api/guest-auth/status', (_req, res) => {
    if (getEnvGuestConfig()) {
      res.json({ configured: true, source: 'env' });
      return;
    }
    if (readStoredGuestAuth()) {
      res.json({ configured: true, source: 'setup' });
      return;
    }
    res.json({ configured: false, source: 'none' });
  });

  app.post('/api/guest-auth/setup', (req, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (isGuestRateLimited(clientIp)) {
      res.status(429).json({ error: 'Too many attempts. Please wait a few minutes and try again.' });
      return;
    }
    if (getEnvGuestConfig() || readStoredGuestAuth()) {
      res.status(409).json({ error: 'Guest credentials are already configured. Please sign in.' });
      return;
    }
    const body = req.body ?? {};
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!/^[a-zA-Z0-9._@-]{3,60}$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3–60 characters (letters, numbers, ., _, @, or -).' });
      return;
    }
    if (password.length < 6 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    const record: StoredGuestAuth = {
      username,
      salt,
      hash,
      createdAt: new Date().toISOString(),
    };
    try {
      fs.mkdirSync(path.dirname(GUEST_AUTH_PATH), { recursive: true });
      fs.writeFileSync(GUEST_AUTH_PATH, JSON.stringify(record, null, 2), { encoding: 'utf8', flag: 'wx' });
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException)?.code === 'EEXIST') {
        res.status(409).json({ error: 'Guest credentials were already configured. Please sign in.' });
        return;
      }
      res.status(500).json({ error: 'Could not save guest login setup.' });
      return;
    }
    const token = signGuestToken(username);
    res.status(201).json({
      token,
      user: { username, displayName: 'Guest Faculty', role: 'guest' },
    });
  });

  app.post('/api/guest-auth/login', (req, res) => {
    const clientIp = String(req.ip || req.socket.remoteAddress || 'unknown');
    if (isGuestRateLimited(clientIp)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a few minutes and try again.' });
      return;
    }
    const body = req.body ?? {};
    const username = typeof body.username === 'string' ? body.username.trim() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!username || !password || username.length > 100 || password.length > 128) {
      res.status(400).json({ error: 'Please enter both username and password.' });
      return;
    }

    const envCfg = getEnvGuestConfig();
    if (envCfg) {
      const userOk = safeEqualStrings(username.toLowerCase(), envCfg.username.toLowerCase());
      const passOk = safeEqualStrings(password, envCfg.password);
      if (!userOk || !passOk) {
        res.status(401).json({ error: 'Invalid guest username or password.' });
        return;
      }
      const token = signGuestToken(envCfg.username);
      res.json({ token, user: { username: envCfg.username, displayName: 'Guest Faculty', role: 'guest' } });
      return;
    }

    const stored = readStoredGuestAuth();
    if (!stored) {
      res.status(409).json({ error: 'Guest login is not configured yet. Set a username and password first.' });
      return;
    }
    const derivedHex = crypto.scryptSync(password, stored.salt, 64).toString('hex');
    const userOk = safeEqualStrings(username.toLowerCase(), stored.username.toLowerCase());
    const passOk = crypto.timingSafeEqual(Buffer.from(derivedHex, 'hex'), Buffer.from(stored.hash, 'hex'));
    if (!userOk || !passOk) {
      res.status(401).json({ error: 'Invalid guest username or password.' });
      return;
    }
    const token = signGuestToken(stored.username);
    res.json({ token, user: { username: stored.username, displayName: 'Guest Faculty', role: 'guest' } });
  });

  app.get('/api/guest-auth/me', (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = token ? verifyGuestToken(token) : null;
    if (!verified) {
      res.status(401).json({ error: 'Invalid or expired guest session.' });
      return;
    }
    res.json({ user: { username: verified.username, displayName: 'Guest Faculty', role: 'guest' } });
  });

  // Upload an original document (PDF, Word, Excel, PPT, Image, CSV, TXT) preserving exact binary format
  app.post('/api/uploads', (req, res) => {
    try {
      const body = req.body ?? {};
      const ownerId = safeId(body.ownerId);
      const courseId = safeId(body.courseId);
      const tocKey = safeId(body.tocKey);
      const fileName = sanitizeFileName(body.fileName);
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64.trim() : '';

      if (!ownerId || !courseId || !tocKey || !fileBase64) {
        res.status(400).json({ error: 'Missing required upload details.' });
        return;
      }

      const ext = path.extname(fileName).toLowerCase();
      if (!ALLOWED_UPLOAD_MIMES.has(mimeType) && !ALLOWED_UPLOAD_EXTS.has(ext)) {
        res.status(400).json({
          error: 'Unsupported file type. Upload PDF, Word (.doc/.docx), Excel, PPT, Image, CSV, or TXT.',
        });
        return;
      }

      const buffer = Buffer.from(fileBase64, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Uploaded file appears to be empty.' });
        return;
      }
      if (buffer.length > 15 * 1024 * 1024) {
        res.status(400).json({ error: 'File exceeds the 15 MB upload limit.' });
        return;
      }

      const id = `upl_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
      const safeExt = ALLOWED_UPLOAD_EXTS.has(ext) ? ext : '.bin';
      const storedName = `${id}${safeExt}`;
      const targetPath = path.join(UPLOADS_DIR, storedName);

      fs.writeFileSync(targetPath, buffer);

      const record: StoredUploadRecord = {
        id,
        courseId,
        ownerId,
        tocKey,
        originalName: fileName,
        storedName,
        mimeType: mimeType || 'application/octet-stream',
        size: buffer.length,
        uploadedAt: new Date().toISOString(),
      };

      const index = readUploadsIndex();
      index[id] = record;
      writeUploadsIndex(index);

      res.status(201).json({
        data: {
          id: record.id,
          tocKey: record.tocKey,
          fileName: record.originalName,
          mimeType: record.mimeType,
          size: record.size,
          uploadedAt: record.uploadedAt,
          downloadUrl: `/api/uploads/${record.id}/download`,
          viewUrl: `/api/uploads/${record.id}/view`,
        },
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Upload failed.' });
    }
  });

  // Download uploaded file verbatim with original filename & Content-Type
  app.get('/api/uploads/:id/download', (req, res) => {
    const id = safeId(req.params.id);
    const index = readUploadsIndex();
    const record = index[id];
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const filePath = path.join(UPLOADS_DIR, path.basename(record.storedName));
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Stored file is missing on server.' });
      return;
    }
    res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${record.originalName.replace(/"/g, '')}"`,
    );
    fs.createReadStream(filePath).pipe(res);
  });

  // Inline preview (PDF / images / text) preserving original bytes
  app.get('/api/uploads/:id/view', (req, res) => {
    const id = safeId(req.params.id);
    const index = readUploadsIndex();
    const record = index[id];
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    const filePath = path.join(UPLOADS_DIR, path.basename(record.storedName));
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Stored file is missing on server.' });
      return;
    }
    res.setHeader('Content-Type', record.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${record.originalName.replace(/"/g, '')}"`,
    );
    fs.createReadStream(filePath).pipe(res);
  });

  // Delete uploaded file
  app.delete('/api/uploads/:id', (req, res) => {
    const id = safeId(req.params.id);
    const ownerId = safeId(String(req.query.ownerId || ''));
    const index = readUploadsIndex();
    const record = index[id];
    if (!record) {
      res.status(404).json({ error: 'File not found.' });
      return;
    }
    if (ownerId && record.ownerId !== ownerId) {
      res.status(403).json({ error: 'Not authorized to remove this file.' });
      return;
    }
    const filePath = path.join(UPLOADS_DIR, path.basename(record.storedName));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    delete index[id];
    writeUploadsIndex(index);
    res.json({ ok: true });
  });

  // Extract Individual Faculty Timetable from PDF or image
  app.post('/api/extract-timetable', async (req, res) => {
    try {
      const body = req.body ?? {};
      const fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64.trim() : '';
      const mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';

      if (!fileBase64 || !mimeType) {
        res.status(400).json({ error: 'Please upload a valid timetable PDF or image file.' });
        return;
      }
      if (!ALLOWED_EXTRACT_MIMES.has(mimeType)) {
        res.status(400).json({
          error: 'Unsupported file format. Please upload a PDF, PNG, JPEG, or WebP file.',
        });
        return;
      }
      if (fileBase64.length > 20_000_000) {
        res.status(400).json({ error: 'File is too large. Please upload a file under 14 MB.' });
        return;
      }

      const ai = getGeminiClient();
      const blockType = mimeType === 'application/pdf' ? 'document' : 'image';

      const extractionSchema = {
        type: 'object',
        properties: {
          department: { type: 'string', description: 'Department name, e.g., Civil Engineering' },
          academicYear: { type: 'string', description: 'Academic year and semester, e.g., 2026-2027 (ODD)' },
          facultyName: { type: 'string', description: 'Full name of the faculty member' },
          designation: { type: 'string', description: 'Designation, e.g., Assistant Professor' },
          workloadPerWeek: { type: 'string', description: 'Total weekly hours/workload, e.g., 16' },
          wef: { type: 'string', description: 'With effect from date (W.E.F.)' },
          classesHandled: { type: 'string', description: 'Comma-separated classes handled, e.g., II/III, III/V, IV/VII' },
          slots: {
            type: 'array',
            description: 'All occupied timetable cells across Monday-Saturday, Periods 1-7',
            items: {
              type: 'object',
              properties: {
                day: {
                  type: 'string',
                  enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
                },
                period: { type: 'integer', description: 'Period number from 1 to 7' },
                code: { type: 'string', description: 'Course code if visible, e.g., CE3501' },
                abbrev: { type: 'string', description: 'Abbreviation shown in cell, e.g., DRCS' },
                classLabel: { type: 'string', description: 'Year/Sem/Section label, e.g., III/V' },
                room: { type: 'string', description: 'Lecture hall or lab name if shown' },
                type: {
                  type: 'string',
                  description: 'Course type code such as T, L, TWL, TWP, LWP, PW, HM, PT, TS/TT, LH, MH, S',
                },
              },
              required: ['day', 'period', 'abbrev'],
            },
          },
          courses: {
            type: 'array',
            description: 'Rows from the Course Summary table at the bottom of the timetable',
            items: {
              type: 'object',
              properties: {
                type: { type: 'string', description: 'Course type code (T, L, TWL, TWP, LWP, PW, HM, PT, TS/TT, LH, MH, S)' },
                yearSem: { type: 'string', description: 'Year/Semester e.g. III/V or II/III' },
                code: { type: 'string', description: 'Course code e.g. CE3501' },
                title: { type: 'string', description: 'Full Course Title' },
                abbrev: { type: 'string', description: 'Short abbreviation used in the grid' },
                credit: { type: 'string', description: 'Credit value as string e.g. 3 or 4' },
                hours: { type: 'integer', description: 'Weekly hours for this course' },
              },
              required: ['type', 'code', 'title', 'abbrev', 'hours'],
            },
          },
        },
        required: ['slots', 'courses'],
      };

      const prompt = [
        'Extract the complete Individual Faculty Timetable from this Sasurie College of Engineering (or similar Anna University affiliated college) timetable document.',
        'Capture header metadata: department, academicYear, facultyName, designation, workloadPerWeek, wef, classesHandled.',
        'Capture every occupied class cell across Monday to Saturday and Periods 1 to 7:',
        '  Period 1: 09:10 AM - 09:55 AM',
        '  Period 2: 09:55 AM - 10:40 AM',
        '  Period 3: 11:00 AM - 11:45 AM',
        '  Period 4: 11:45 AM - 12:30 PM',
        '  Period 5: 01:30 PM - 02:15 PM',
        '  Period 6: 02:30 PM - 03:15 PM',
        '  Period 7: 03:15 PM - 04:00 PM',
        'Skip blank/free cells, breaks (Morning Break, Lunch Break, Power Nap), and the 09:00-09:10 Mentor Mentee strip.',
        'If a lab or course spans multiple consecutive periods (e.g., P5-P7), emit one slot entry per period number.',
        'Extract every row from the bottom Course Summary table (Type, Year/Sem, Code, Course Title, Abbrev., Credit, Hours).',
        'Match each slot abbrev/code to its corresponding course accurately. If a field is blank in the document, return an empty string "".',
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are a precise academic timetable extraction engine. Return only structured JSON adhering strictly to the schema. Do not invent courses or periods not present in the document.',
        input: [
          blockType === 'document'
            ? { type: 'document' as const, mime_type: mimeType, data: fileBase64 }
            : { type: 'image' as const, mime_type: mimeType, data: fileBase64 },
          { type: 'text' as const, text: prompt },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: extractionSchema,
        },
        generation_config: { thinking_level: 'low' },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The model returned an empty response. Please try a clearer scan or PDF.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ data: parsed });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Draft Lesson Plan topics & methodologies from syllabus
  app.post('/api/draft-lesson-plan', async (req, res) => {
    try {
      const body = req.body ?? {};
      const courseCode = typeof body.courseCode === 'string' ? body.courseCode.trim() : '';
      const courseTitle = typeof body.courseTitle === 'string' ? body.courseTitle.trim() : '';
      const courseObjective = typeof body.courseObjective === 'string' ? body.courseObjective.trim() : '';
      const units = Array.isArray(body.units) ? body.units : [];
      const totalTargetHours = Number(body.totalHours) > 0 ? Math.min(Number(body.totalHours), 75) : 45;

      if (!courseTitle && units.length === 0) {
        res.status(400).json({ error: 'Please add a course title and syllabus unit content before drafting.' });
        return;
      }

      const ai = getGeminiClient();

      const planSchema = {
        type: 'object',
        properties: {
          courseOutcomes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                code: { type: 'string', description: 'CO1 to CO5' },
                statement: { type: 'string', description: 'Clear outcome statement starting with an action verb' },
                btLevel: { type: 'string', description: 'Bloom taxonomy level e.g. K2, K3, K4' },
              },
              required: ['code', 'statement', 'btLevel'],
            },
          },
          topics: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                unit: { type: 'string', enum: ['UNIT-I', 'UNIT-II', 'UNIT-III', 'UNIT-IV', 'UNIT-V'] },
                topic: { type: 'string', description: 'Concise lecture topic for one 45-minute period' },
                ilo: { type: 'string', description: 'Intended Learning Outcome (measurable student takeaway)' },
                coMapped: { type: 'string', description: 'e.g. CO1' },
                btLevel: { type: 'string', description: 'e.g. K1, K2, K3, K4, K5, K6' },
              },
              required: ['unit', 'topic', 'ilo', 'coMapped', 'btLevel'],
            },
          },
          methodologies: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                co: { type: 'string', description: 'CO1 to CO5' },
                sessionOutcome: { type: 'string' },
                learningSpace: { type: 'string', description: 'e.g. Lecture Hall / Smart Classroom / Lab' },
                methodology: {
                  type: 'string',
                  description: 'e.g. ICT usage, Tutorial, Online Quiz, Activity based learning, Seminar, Assignment',
                },
                plannedMonthWeek: { type: 'string', description: 'e.g. Week 3 / Aug' },
              },
              required: ['co', 'sessionOutcome', 'learningSpace', 'methodology', 'plannedMonthWeek'],
            },
          },
        },
        required: ['courseOutcomes', 'topics', 'methodologies'],
      };

      const unitSummary = units
        .slice(0, 5)
        .map((u: { unit?: string; content?: string; hours?: number }, idx: number) => {
          const label = u?.unit || `UNIT-${['I', 'II', 'III', 'IV', 'V'][idx]}`;
          return `${label} (${u?.hours || 9} hrs): ${u?.content || ''}`;
        })
        .join('\n');

      const prompt = [
        `Draft a structured Anna University / Sasurie College of Engineering IQAC Lesson Plan for:`,
        `Course: ${courseCode} - ${courseTitle}`,
        courseObjective ? `Objective: ${courseObjective}` : '',
        `Target total lecture sessions: ${totalTargetHours} (distributed across UNIT-I through UNIT-V).`,
        `Syllabus Units:\n${unitSummary}`,
        '',
        'Provide:',
        '1. 5 Course Outcomes (CO1..CO5) aligned to Units I–V with Bloom’s Taxonomy levels (K1–K6).',
        `2. Approximately ${Math.min(Math.max(Math.round(totalTargetHours / 1.0), 15), 45)} focused single-period lecture topics spread evenly across UNIT-I to UNIT-V, each with a concise ILO, CO mapped, and BT level.`,
        '3. 5 Teaching Learning Methodology rows (at least one per CO1–CO5).',
      ]
        .filter(Boolean)
        .join('\n');

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are an experienced engineering faculty academic coordinator preparing IQAC outcome-based education (OBE) lesson plans. Return crisp, accurate JSON following the provided schema.',
        input: prompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: planSchema,
        },
        generation_config: { thinking_level: 'low' },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Empty response received while drafting lesson plan.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ data: parsed });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Extract structured content from an uploaded course document to auto-sync into the original template
  app.post('/api/extract-course-document', async (req, res) => {
    try {
      const body = req.body ?? {};
      const sectionId = safeId(body.sectionId || body.tocKey);
      const uploadId = safeId(body.uploadId || '');
      const ownerId = safeId(body.ownerId || '');
      let fileBase64 = typeof body.fileBase64 === 'string' ? body.fileBase64.trim() : '';
      let mimeType = typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
      let fileName = sanitizeFileName(body.fileName || 'document');

      if (!sectionId) {
        res.status(400).json({ error: 'Missing target template section.' });
        return;
      }

      if (uploadId && !fileBase64) {
        const index = readUploadsIndex();
        const record = index[uploadId];
        if (!record) {
          res.status(404).json({ error: 'Uploaded file record not found.' });
          return;
        }
        if (ownerId && record.ownerId !== ownerId) {
          res.status(403).json({ error: 'Not authorized to read this file.' });
          return;
        }
        const filePath = path.join(UPLOADS_DIR, path.basename(record.storedName));
        if (!fs.existsSync(filePath)) {
          res.status(404).json({ error: 'Stored file is missing on server.' });
          return;
        }
        fileBase64 = fs.readFileSync(filePath).toString('base64');
        mimeType = (record.mimeType || '').toLowerCase();
        fileName = record.originalName;
      }

      if (!fileBase64) {
        res.status(400).json({ error: 'Please provide a file or uploadId to sync.' });
        return;
      }

      const ext = path.extname(fileName).toLowerCase();
      if (!mimeType || mimeType === 'application/octet-stream') {
        if (ext === '.pdf') mimeType = 'application/pdf';
        else if (ext === '.png') mimeType = 'image/png';
        else if (ext === '.jpg' || ext === '.jpeg') mimeType = 'image/jpeg';
        else if (ext === '.webp') mimeType = 'image/webp';
        else if (ext === '.csv') mimeType = 'text/csv';
        else if (ext === '.txt') mimeType = 'text/plain';
      }

      const isText = mimeType === 'text/plain' || mimeType === 'text/csv' || ext === '.txt' || ext === '.csv';
      const isSupportedMedia = ALLOWED_EXTRACT_MIMES.has(mimeType);
      if (!isSupportedMedia && !isText) {
        res.status(400).json({
          error:
            'Auto-sync supports PDF, PNG, JPG, WebP, CSV, and TXT files. Your file is still stored safely verbatim; export Word/Excel as PDF to auto-fill template fields.',
        });
        return;
      }

      if (fileBase64.length > 20_000_000) {
        res.status(400).json({ error: 'File is too large for auto-extraction (limit 14 MB).' });
        return;
      }

      // Build section-specific schema & instructions
      let schema: Record<string, unknown>;
      let prompt = '';
      let target: string = sectionId;

      if (sectionId === 'syllabus') {
        schema = {
          type: 'object',
          properties: {
            courseCode: { type: 'string' },
            courseTitle: { type: 'string' },
            l: { type: 'string' },
            t: { type: 'string' },
            p: { type: 'string' },
            c: { type: 'string' },
            totalHours: { type: 'string' },
            objective: { type: 'string' },
            units: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  unit: { type: 'string', enum: ['UNIT-I', 'UNIT-II', 'UNIT-III', 'UNIT-IV', 'UNIT-V'] },
                  title: { type: 'string' },
                  content: { type: 'string' },
                  hours: { type: 'integer' },
                },
                required: ['unit', 'content'],
              },
            },
            outcomes: { type: 'string' },
            textBooks: { type: 'string' },
            references: { type: 'string' },
          },
          required: ['units'],
        };
        prompt =
          'Extract the course syllabus verbatim from this document. Capture courseCode, courseTitle, L/T/P/C credits, totalHours, objective, all 5 units (UNIT-I through UNIT-V with title, full topic content, and hours), course outcomes, textBooks, and references.';
      } else if (sectionId === 'nominal_list') {
        schema = {
          type: 'object',
          properties: {
            students: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  regNo: { type: 'string' },
                  name: { type: 'string' },
                  residence: { type: 'string', enum: ['', 'Day Scholar', 'Hosteller'] },
                  remarks: { type: 'string' },
                },
                required: ['regNo', 'name'],
              },
            },
          },
          required: ['students'],
        };
        prompt =
          'Extract every student row from the Student Nominal List in this document. Preserve exact Register Number (regNo) and full Student Name (name). Include residence (Day Scholar / Hosteller) and remarks if present.';
      } else if (sectionId === 'lesson_plan') {
        schema = {
          type: 'object',
          properties: {
            outcomes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  code: { type: 'string' },
                  statement: { type: 'string' },
                  btLevel: { type: 'string' },
                },
              },
            },
            rows: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  unit: { type: 'string', enum: ['UNIT-I', 'UNIT-II', 'UNIT-III', 'UNIT-IV', 'UNIT-V'] },
                  topic: { type: 'string' },
                  ilo: { type: 'string' },
                  coMapped: { type: 'string' },
                  btLevel: { type: 'string' },
                  plannedDate: { type: 'string' },
                  plannedPeriod: { type: 'string' },
                  actualDate: { type: 'string' },
                  actualPeriod: { type: 'string' },
                },
                required: ['unit', 'topic'],
              },
            },
            methodologies: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  co: { type: 'string' },
                  sessionOutcome: { type: 'string' },
                  learningSpace: { type: 'string' },
                  methodology: { type: 'string' },
                  plannedMonthWeek: { type: 'string' },
                  actualDate: { type: 'string' },
                  periodDuration: { type: 'string' },
                },
              },
            },
            assessments: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  label: { type: 'string' },
                  partA: { type: 'string' },
                  partB: { type: 'string' },
                  partC: { type: 'string' },
                  totalMarks: { type: 'string' },
                  proposedDate: { type: 'string' },
                },
              },
            },
          },
          required: ['rows'],
        };
        prompt =
          'Extract the Course Plan / Lesson Plan from this document, including Course Outcomes (CO1-CO5), every lecture row under UNIT-I through UNIT-V (topic, ILO, CO mapped, BT level, planned date/period, actual date/period), Teaching Learning Methodologies, and Assessment Items (CIAT-1, CIAT-2, Assignment, ESE with marks and proposedDate).';
      } else if (sectionId === 'lecture_notes') {
        schema = {
          type: 'object',
          properties: {
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  particulars: { type: 'string' },
                  link: { type: 'string' },
                },
                required: ['particulars'],
              },
            },
          },
          required: ['items'],
        };
        prompt =
          'Extract lecture notes titles/particulars and any Google Classroom, Drive, or web URLs from this document. If no URL is present, put a short unit/topic label in particulars and leave link empty.';
      } else if (sectionId === 'course_feedback') {
        schema = {
          type: 'object',
          properties: {
            degreeBranch: { type: 'string' },
            studentName: { type: 'string' },
            studentRegNo: { type: 'string' },
            studentDate: { type: 'string' },
            rows: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  excellent: { type: 'string' },
                  veryGood: { type: 'string' },
                  good: { type: 'string' },
                  fair: { type: 'string' },
                  poor: { type: 'string' },
                },
              },
            },
          },
          required: ['rows'],
        };
        prompt =
          'Extract Course Feedback ratings for the 7 feedback questions (order 1 to 7) with counts/ticks under Excellent(5), Very Good(4), Good(3), Fair(2), Poor(1), plus degreeBranch and optional studentName, studentRegNo, studentDate if filled.';
      } else if (sectionId === 'faculty_feedback') {
        schema = {
          type: 'object',
          properties: {
            degreeBranch: { type: 'string' },
            feedbackNumber: { type: 'string' },
            studentName: { type: 'string' },
            studentRegNo: { type: 'string' },
            studentDate: { type: 'string' },
            rows: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  excellent: { type: 'string' },
                  veryGood: { type: 'string' },
                  good: { type: 'string' },
                  fair: { type: 'string' },
                  poor: { type: 'string' },
                },
              },
            },
          },
          required: ['rows'],
        };
        prompt =
          'Extract Faculty / Students Feedback ratings for all 10 questions (order 1 to 10) with counts/ticks under Excellent(5), Very Good(4), Good(3), Fair(2), Poor(1), plus degreeBranch, feedbackNumber, and optional studentName, studentRegNo, studentDate if filled.';
      } else if (sectionId === 'committee_minutes') {
        schema = {
          type: 'object',
          properties: {
            dateTime: { type: 'string' },
            members: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  className: { type: 'string' },
                  facultyDesignation: { type: 'string' },
                },
              },
            },
            agenda: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  minutes: { type: 'string' },
                  targetDate: { type: 'string' },
                  lectureNote: { type: 'string' },
                  tutorialNote: { type: 'string' },
                },
              },
            },
          },
          required: ['agenda'],
        };
        prompt =
          'Extract the Minutes of Course Committee Meeting: dateTime, members present (className, facultyDesignation), and all 10 agenda items in order (with minutes and targetDate; for item 3 include lectureNote and tutorialNote).';
      } else if (sectionId === 'retest_slow_learners') {
        schema = {
          type: 'object',
          properties: {
            retestTitle: { type: 'string' },
            retestDate: { type: 'string' },
            academicBanner: { type: 'string' },
            students: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  regNo: { type: 'string' },
                  name: { type: 'string' },
                  residence: { type: 'string', enum: ['', 'Day Scholar', 'Hosteller'] },
                  retestAttended: { type: 'boolean' },
                  isSlowLearner: { type: 'boolean' },
                  remarks: { type: 'string' },
                },
              },
            },
          },
        };
        prompt =
          'Extract Retest Attendance Sheet and/or Slow Learners List details: retestTitle, retestDate, academicBanner, and any student rows with regNo, name, residence (Day Scholar/Hosteller), retestAttended (boolean), isSlowLearner (boolean), and remarks.';
      } else if (sectionId === 'assignment_qp' || sectionId === 'assignment_eval') {
        target = 'assignment_qp';
        schema = {
          type: 'object',
          properties: {
            dateOfIssue: { type: 'string' },
            maxMarks: { type: 'string' },
            dateOfSubmission: { type: 'string' },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  qNo: { type: 'integer' },
                  question: { type: 'string' },
                  co: { type: 'string' },
                  blLevel: { type: 'string' },
                },
                required: ['qNo', 'question'],
              },
            },
          },
          required: ['questions'],
        };
        prompt =
          'Extract Assignment Question Paper details: dateOfIssue, maxMarks, dateOfSubmission, and every question with qNo, full question text, CO mapping (e.g. CO1), and BL level (e.g. K3).';
      } else if (
        sectionId === 'assignment_answer_key' ||
        sectionId === 'ciat_answer_key_1' ||
        sectionId === 'ciat_answer_key_2' ||
        sectionId === 'ciat_answer_key_3'
      ) {
        schema = {
          type: 'object',
          properties: {
            title: { type: 'string' },
            content: { type: 'string' },
            notes: { type: 'string' },
          },
          required: ['content'],
        };
        prompt =
          'Extract the full Answer Key and Marking Scheme from this document verbatim, preserving question numbers, sub-parts, and mark allocations clearly inside content. Put the document title in title and any rubric/instruction notes in notes.';
      } else if (sectionId === 'ciat_qp_1' || sectionId === 'ciat_qp_2' || sectionId === 'ciat_qp_3') {
        schema = {
          type: 'object',
          properties: {
            yearLabel: { type: 'string' },
            semesterLabel: { type: 'string' },
            dateAndSession: { type: 'string' },
            duration: { type: 'string' },
            maxMarks: { type: 'string' },
            academicYearLabel: { type: 'string' },
            sectionA: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  qNo: { type: 'integer' },
                  question: { type: 'string' },
                  marks: { type: 'string' },
                  bt: { type: 'string' },
                  co: { type: 'string' },
                },
                required: ['qNo', 'question'],
              },
            },
            sectionB: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  qNo: { type: 'integer' },
                  aQuestion: { type: 'string' },
                  aMarks: { type: 'string' },
                  aBt: { type: 'string' },
                  aCo: { type: 'string' },
                  bQuestion: { type: 'string' },
                  bMarks: { type: 'string' },
                  bBt: { type: 'string' },
                  bCo: { type: 'string' },
                },
                required: ['qNo'],
              },
            },
          },
          required: ['sectionA', 'sectionB'],
        };
        prompt =
          'Extract the CIAT Question Paper verbatim: yearLabel, semesterLabel, dateAndSession, duration, maxMarks, academicYearLabel, all Section A short questions (1–10 with marks, BT, CO), and all Section B Either/OR questions (11–13 with aQuestion/aMarks/aBt/aCo and bQuestion/bMarks/bBt/bCo).';
      } else if (sectionId === 'remedial_measures') {
        schema = {
          type: 'object',
          properties: {
            rows: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  testName: { type: 'string' },
                  failurePercent: { type: 'string' },
                  remedialMeasures: { type: 'string' },
                  hodRemarks: { type: 'string' },
                },
              },
            },
          },
          required: ['rows'],
        };
        prompt =
          'Extract Remedial Measures table rows: testName (e.g. CIAT - I, CIAT - II, Optional / Re-test, End Semester), failurePercent, remedialMeasures, and hodRemarks.';
      } else if (sectionId === 'timetable') {
        schema = {
          type: 'object',
          properties: {
            department: { type: 'string' },
            academicYear: { type: 'string' },
            facultyName: { type: 'string' },
            designation: { type: 'string' },
            workloadPerWeek: { type: 'string' },
            wef: { type: 'string' },
            classesHandled: { type: 'string' },
            slots: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  day: {
                    type: 'string',
                    enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
                  },
                  period: { type: 'integer' },
                  code: { type: 'string' },
                  abbrev: { type: 'string' },
                  classLabel: { type: 'string' },
                  room: { type: 'string' },
                  type: { type: 'string' },
                },
                required: ['day', 'period', 'abbrev'],
              },
            },
            courses: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string' },
                  yearSem: { type: 'string' },
                  code: { type: 'string' },
                  title: { type: 'string' },
                  abbrev: { type: 'string' },
                  credit: { type: 'string' },
                  hours: { type: 'integer' },
                },
                required: ['type', 'code', 'title', 'abbrev', 'hours'],
              },
            },
          },
          required: ['slots', 'courses'],
        };
        prompt =
          'Extract the Individual Faculty Timetable metadata, all occupied Monday–Saturday Periods 1–7 slots (skip breaks and mentor strip), and the bottom Course Summary table.';
      } else {
        target = 'index_note';
        schema = {
          type: 'object',
          properties: {
            notes: { type: 'string', description: 'Concise structured summary of the uploaded document contents for the IQAC index cover sheet' },
          },
          required: ['notes'],
        };
        prompt = `Summarize the key factual contents, dates, figures, and outcomes of this document concisely for the IQAC Course File section "${sectionId}".`;
      }

      const ai = getGeminiClient();
      const textContent = isText ? Buffer.from(fileBase64, 'base64').toString('utf8').slice(0, 60000) : '';
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are an accurate academic document parser for Sasurie College of Engineering IQAC course files. Extract only real values visible in the uploaded document as strict JSON matching the schema. Use empty string "" for missing fields; never invent content.',
        input: isText
          ? [{ type: 'text' as const, text: `${prompt}\n\nDocument (${fileName}):\n${textContent}` }]
          : [
              mimeType === 'application/pdf'
                ? { type: 'document' as const, mime_type: mimeType, data: fileBase64 }
                : { type: 'image' as const, mime_type: mimeType, data: fileBase64 },
              { type: 'text' as const, text: prompt },
            ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
        generation_config: { thinking_level: 'low' },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'The model returned an empty extraction result.' });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ data: { target, extracted: parsed, fileName } });
    } catch (err) {
      const { status, message } = formatApiError(err);
      res.status(status).json({ error: message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sasurie IQAC Course File Manager running on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
