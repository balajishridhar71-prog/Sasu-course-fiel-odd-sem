import type { CourseBinder, LessonPlanPayload, LessonPlanRow } from '../types/iqac';
import { LESSON_UNITS, detectUnitMarker } from './tablePaste';

const DOCS_API_BASE = 'https://docs.googleapis.com/v1/documents';

export class GoogleDocsAuthError extends Error {
  constructor(message = 'Your Google Docs permission expired. Please click Connect Google Docs to reconnect.') {
    super(message);
    this.name = 'GoogleDocsAuthError';
  }
}

interface GoogleDocTextRun {
  content?: string;
}

interface GoogleDocParagraphElement {
  textRun?: GoogleDocTextRun;
}

interface GoogleDocParagraph {
  elements?: GoogleDocParagraphElement[];
}

interface GoogleDocStructuralElement {
  startIndex?: number;
  endIndex?: number;
  paragraph?: GoogleDocParagraph;
  table?: {
    rows?: number;
    columns?: number;
    tableRows?: Array<{
      tableCells?: Array<{
        startIndex?: number;
        content?: GoogleDocStructuralElement[];
      }>;
    }>;
  };
}

export interface GoogleDocResource {
  documentId: string;
  title: string;
  body?: {
    content?: GoogleDocStructuralElement[];
  };
}

/**
 * Extracts a Google Docs document ID from either a full URL or a bare ID.
 */
export function extractGoogleDocId(input: string): string | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;
  const urlMatch = trimmed.match(/\/document\/d\/([a-zA-Z0-9_-]{15,})/);
  if (urlMatch) return urlMatch[1];
  const bareMatch = trimmed.match(/^([a-zA-Z0-9_-]{20,})$/);
  if (bareMatch) return bareMatch[1];
  return null;
}

export function buildGoogleDocUrl(documentId: string): string {
  return `https://docs.google.com/document/d/${documentId}/edit`;
}

async function docsFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
  };
  if (init?.body) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    ...init,
    headers: {
      ...headers,
      ...((init?.headers as Record<string, string>) || {}),
    },
  });

  if (res.status === 401) {
    throw new GoogleDocsAuthError();
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const rawMsg: string = errBody?.error?.message || '';
    const statusText: string = errBody?.error?.status || '';

    if (/has not been used in project|is disabled/i.test(rawMsg)) {
      throw new Error(
        'Google Docs API is not enabled yet in your Google Cloud project. Enable "Google Docs API" in Google Cloud Console and try again.',
      );
    }
    if (/insufficient authentication scopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(rawMsg) || statusText === 'PERMISSION_DENIED') {
      if (/insufficient authentication scopes/i.test(rawMsg)) {
        throw new GoogleDocsAuthError('Google Docs permission was not granted. Click Reconnect and check the Google Docs box.');
      }
      throw new Error(
        rawMsg ||
          'Permission denied. Make sure this Google Doc is shared with your signed-in Google account.',
      );
    }
    if (res.status === 404) {
      throw new Error('Google Doc not found. Please check the URL or make sure the document has not been deleted.');
    }
    throw new Error(rawMsg || `Google Docs API error (${res.status}).`);
  }

  return res;
}

export async function fetchGoogleDoc(documentId: string, accessToken: string): Promise<GoogleDocResource> {
  const res = await docsFetch(`${DOCS_API_BASE}/${encodeURIComponent(documentId)}`, accessToken, {
    method: 'GET',
  });
  return (await res.json()) as GoogleDocResource;
}

function readParagraphText(paragraph?: GoogleDocParagraph): string {
  if (!paragraph?.elements) return '';
  return paragraph.elements
    .map((el) => el.textRun?.content || '')
    .join('')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function readCellText(elements?: GoogleDocStructuralElement[]): string {
  if (!elements) return '';
  const parts: string[] = [];
  for (const el of elements) {
    if (el.paragraph) {
      const t = readParagraphText(el.paragraph);
      if (t) parts.push(t);
    } else if (el.table?.tableRows) {
      for (const tr of el.table.tableRows) {
        const rowTxt = (tr.tableCells || [])
          .map((c) => readCellText(c.content))
          .filter(Boolean)
          .join(' | ');
        if (rowTxt) parts.push(rowTxt);
      }
    }
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export interface ParsedGoogleDocData {
  title: string;
  documentId: string;
  grid: string[][];
  tableCount: number;
  hasTables: boolean;
}

/**
 * Extracts all tables and interleaved UNIT markers (or plain lines if no tables)
 * from a Google Doc resource in exact document order.
 */
export function extractGridFromGoogleDoc(doc: GoogleDocResource): ParsedGoogleDocData {
  const content = doc.body?.content || [];
  const tableAndUnitRows: string[][] = [];
  const plainLines: string[][] = [];
  let tableCount = 0;

  for (const el of content) {
    if (el.table?.tableRows) {
      tableCount++;
      for (const tr of el.table.tableRows) {
        const cells = (tr.tableCells || []).map((c) => readCellText(c.content));
        if (cells.some((c) => c.length > 0)) {
          tableAndUnitRows.push(cells);
        }
      }
    } else if (el.paragraph) {
      const text = readParagraphText(el.paragraph);
      if (!text) continue;
      if (detectUnitMarker([text])) {
        tableAndUnitRows.push([text]);
      }
      if (text.includes('\t')) {
        plainLines.push(text.split('\t').map((c) => c.trim()));
      } else {
        plainLines.push([text]);
      }
    }
  }

  const hasTables = tableCount > 0;
  return {
    title: doc.title || 'Untitled Document',
    documentId: doc.documentId,
    grid: hasTables ? tableAndUnitRows : plainLines,
    tableCount,
    hasTables,
  };
}

/**
 * Converts an entire Google Doc (all paragraphs, headings, and tables in order)
 * into clean structured plain text for universal syncing into any Course File section.
 */
export function extractPlainTextFromGoogleDoc(doc: GoogleDocResource): string {
  const content = doc.body?.content || [];
  const lines: string[] = [];

  for (const el of content) {
    if (el.paragraph) {
      const t = readParagraphText(el.paragraph);
      if (t) lines.push(t);
    } else if (el.table?.tableRows) {
      lines.push('');
      for (const tr of el.table.tableRows) {
        const cells = (tr.tableCells || []).map((c) => readCellText(c.content));
        if (cells.some((c) => c.length > 0)) {
          lines.push(cells.join(' | '));
        }
      }
      lines.push('');
    }
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Serializes a rendered IQAC sheet container into clean structured lines + optional table
 * for pushing ANY Course File section (SL.No. 1–18) into Google Docs.
 */
export function extractContainerSnapshotForDocs(
  container: HTMLElement | null,
  heading: string,
): { intro: string; tables: string[][][] } {
  if (!container) return { intro: `${heading}\n\n`, tables: [] };
  const lines: string[] = [heading, ''];
  const tables: string[][][] = [];

  const clone = container.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print, button, img').forEach((el) => el.remove());

  clone.querySelectorAll('table').forEach((tbl) => {
    const matrix: string[][] = [];
    tbl.querySelectorAll('tr').forEach((tr) => {
      if (tr.closest('table') !== tbl) return;
      const cells = Array.from(tr.children)
        .filter((el) => el.tagName === 'TD' || el.tagName === 'TH')
        .map((c) => (c.textContent || '').replace(/\s+/g, ' ').trim());
      if (cells.some(Boolean)) matrix.push(cells);
    });
    if (matrix.length > 0) {
      tables.push(matrix);
    }
  });

  // Fallback text extraction if no tables exist
  if (tables.length === 0) {
    const txt = (clone.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
    if (txt) lines.push(txt);
  } else {
    // Emit readable key lines from tables
    for (const tbl of tables) {
      for (const row of tbl) {
        lines.push(row.join(' | '));
      }
      lines.push('');
    }
  }

  return {
    intro: lines.join('\n').slice(0, 95000),
    tables,
  };
}

const LESSON_DOC_HEADERS = [
  'S.No.',
  'Unit',
  'Topic',
  'Intended Learning Outcomes (ILOs)',
  'CO',
  'BT',
  'Planned Date',
  'Planned Period',
  'Actual Date',
  'Actual Period',
];

function buildTableMatrix(rows: LessonPlanRow[]): string[][] {
  const matrix: string[][] = [LESSON_DOC_HEADERS];
  const ordered: LessonPlanRow[] = [];
  for (const u of LESSON_UNITS) {
    ordered.push(...rows.filter((r) => r.unit === u));
  }
  const list = ordered.length > 0 ? ordered : rows;
  list.forEach((r, idx) => {
    matrix.push([
      String(idx + 1),
      r.unit,
      r.topic || '',
      r.ilo || '',
      r.coMapped || '',
      r.btLevel || '',
      r.plannedDate || '',
      r.plannedPeriod || '',
      r.actualDate || '',
      r.actualPeriod || '',
    ]);
  });
  return matrix;
}

async function populateLessonDoc(
  documentId: string,
  course: CourseBinder,
  lessonPlan: LessonPlanPayload,
  accessToken: string,
): Promise<void> {
  const matrix = buildTableMatrix(lessonPlan.rows);
  const numRows = matrix.length;
  const numCols = LESSON_DOC_HEADERS.length;

  const intro =
    `SASURIE COLLEGE OF ENGINEERING — IQAC LESSON PLAN\n` +
    `Course: ${course.code || 'COURSE'} — ${course.title || 'Untitled Course'}\n` +
    `Faculty: ${course.facultyName || ''} | Year/Sem: ${course.yearSem || ''} | Academic Year: ${course.academicYear || ''}\n` +
    `Edit any rows below (or add new rows to the table), then click "Import from Google Doc" inside the app to sync everything back.\n\n`;

  await docsFetch(`${DOCS_API_BASE}/${encodeURIComponent(documentId)}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        { insertText: { location: { index: 1 }, text: intro } },
        {
          insertTable: {
            rows: numRows,
            columns: numCols,
            endOfSegmentLocation: {},
          },
        },
      ],
    }),
  });

  const updatedDoc = await fetchGoogleDoc(documentId, accessToken);
  const tableEl = (updatedDoc.body?.content || []).find((el) => el.table?.tableRows);
  const tableRows = tableEl?.table?.tableRows;
  if (!tableRows) return;

  const cellWrites: Array<{ index: number; text: string; bold: boolean }> = [];
  for (let r = 0; r < Math.min(numRows, tableRows.length); r++) {
    const cells = tableRows[r].tableCells || [];
    for (let c = 0; c < Math.min(numCols, cells.length); c++) {
      const text = matrix[r][c];
      if (!text) continue;
      const firstParaStart = cells[c].content?.[0]?.startIndex;
      if (typeof firstParaStart === 'number') {
        cellWrites.push({ index: firstParaStart, text, bold: r === 0 });
      }
    }
  }

  cellWrites.sort((a, b) => b.index - a.index);

  const requests: Array<Record<string, unknown>> = [];
  for (const w of cellWrites) {
    requests.push({
      insertText: {
        location: { index: w.index },
        text: w.text,
      },
    });
    if (w.bold) {
      requests.push({
        updateTextStyle: {
          range: { startIndex: w.index, endIndex: w.index + w.text.length },
          textStyle: { bold: true },
          fields: 'bold',
        },
      });
    }
  }

  const chunkSize = 400;
  for (let i = 0; i < requests.length; i += chunkSize) {
    await docsFetch(`${DOCS_API_BASE}/${encodeURIComponent(documentId)}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({ requests: requests.slice(i, i + chunkSize) }),
    });
  }
}

async function clearDocBody(documentId: string, accessToken: string): Promise<void> {
  const existing = await fetchGoogleDoc(documentId, accessToken);
  const content = existing.body?.content || [];
  const lastEl = content[content.length - 1];
  const endIndex = lastEl?.endIndex ?? 2;

  if (endIndex > 2) {
    await docsFetch(`${DOCS_API_BASE}/${encodeURIComponent(documentId)}:batchUpdate`, accessToken, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            deleteContentRange: {
              range: { startIndex: 1, endIndex: endIndex - 1 },
            },
          },
        ],
      }),
    });
  }
}

async function populateGenericSectionDoc(
  documentId: string,
  sectionTitle: string,
  course: CourseBinder,
  snapshotText: string,
  accessToken: string,
): Promise<void> {
  const header =
    `SASURIE COLLEGE OF ENGINEERING — IQAC COURSE FILE\n` +
    `Section: ${sectionTitle}\n` +
    `Course: ${course.code || 'COURSE'} — ${course.title || 'Untitled Course'}\n` +
    `Faculty: ${course.facultyName || ''} | Year/Sem: ${course.yearSem || ''} | Academic Year: ${course.academicYear || ''}\n` +
    `--------------------------------------------------------------------\n\n`;
  const bodyText = `${header}${snapshotText || '(Empty section — type or paste your content here, then click Import from Google Doc inside the app.)'}\n`;

  await docsFetch(`${DOCS_API_BASE}/${encodeURIComponent(documentId)}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [{ insertText: { location: { index: 1 }, text: bodyText } }],
    }),
  });
}

export async function createLessonPlanGoogleDoc(
  course: CourseBinder,
  lessonPlan: LessonPlanPayload,
  accessToken: string,
): Promise<{ documentId: string; title: string; url: string }> {
  const title = `${course.code || 'Course'} - ${course.title || 'Lesson Plan'} (IQAC Lesson Plan)`;
  const createRes = await docsFetch(DOCS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
  const created = (await createRes.json()) as GoogleDocResource;
  await populateLessonDoc(created.documentId, course, lessonPlan, accessToken);
  return {
    documentId: created.documentId,
    title: created.title || title,
    url: buildGoogleDocUrl(created.documentId),
  };
}

export async function updateLessonPlanGoogleDoc(
  documentId: string,
  course: CourseBinder,
  lessonPlan: LessonPlanPayload,
  accessToken: string,
): Promise<void> {
  await clearDocBody(documentId, accessToken);
  await populateLessonDoc(documentId, course, lessonPlan, accessToken);
}

export async function createSectionGoogleDoc(
  course: CourseBinder,
  sectionLabel: string,
  snapshotText: string,
  accessToken: string,
): Promise<{ documentId: string; title: string; url: string }> {
  const title = `${course.code || 'Course'} - ${sectionLabel} (Sasurie IQAC)`;
  const createRes = await docsFetch(DOCS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({ title }),
  });
  const created = (await createRes.json()) as GoogleDocResource;
  await populateGenericSectionDoc(created.documentId, sectionLabel, course, snapshotText, accessToken);
  return {
    documentId: created.documentId,
    title: created.title || title,
    url: buildGoogleDocUrl(created.documentId),
  };
}

export async function updateSectionGoogleDoc(
  documentId: string,
  course: CourseBinder,
  sectionLabel: string,
  snapshotText: string,
  accessToken: string,
): Promise<void> {
  await clearDocBody(documentId, accessToken);
  await populateGenericSectionDoc(documentId, sectionLabel, course, snapshotText, accessToken);
}
