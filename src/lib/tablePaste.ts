import mammoth from 'mammoth';
import {
  type AssessmentItemRow,
  type CourseBinder,
  type LessonPlanPayload,
  type LessonPlanRow,
  PO_PSO_HEADERS,
  type TlMethodRow,
} from '../types/iqac';

export type LessonUnit = 'UNIT-I' | 'UNIT-II' | 'UNIT-III' | 'UNIT-IV' | 'UNIT-V';

export const LESSON_UNITS: LessonUnit[] = ['UNIT-I', 'UNIT-II', 'UNIT-III', 'UNIT-IV', 'UNIT-V'];

function cleanCellText(raw: string): string {
  return raw
    .replace(/\u00a0/g, ' ')
    .replace(/\r\n|\r|\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses an HTML fragment containing <table> elements (as placed on the clipboard
 * by Word/Docs/Excel or produced by mammoth from a .docx file) into a 2D array,
 * preserving interleaved UNIT-I..UNIT-V heading markers.
 */
function parseHtmlToGrid(html: string): { rows: string[][]; tableCount: number } {
  if (!html || typeof DOMParser === 'undefined') return { rows: [], tableCount: 0 };

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const rows: string[][] = [];
    let tableCount = 0;

    const extractTableRows = (table: Element) => {
      tableCount++;
      const trList = Array.from(table.querySelectorAll('tr'));
      for (const tr of trList) {
        if (tr.closest('table') !== table) continue;
        const cells = Array.from(tr.children).filter(
          (el) => el.tagName === 'TD' || el.tagName === 'TH',
        );
        if (cells.length === 0) continue;

        const rowValues: string[] = [];
        for (const cell of cells) {
          const text = cleanCellText(cell.textContent || '');
          rowValues.push(text);
          const colspan = Number(cell.getAttribute('colspan') || '1');
          if (colspan > 1 && colspan <= 20) {
            for (let c = 1; c < colspan; c++) {
              rowValues.push('');
            }
          }
        }
        if (rowValues.some((v) => v.length > 0)) {
          rows.push(rowValues);
        }
      }
    };

    const walk = (node: Element) => {
      for (const child of Array.from(node.children)) {
        if (child.tagName === 'TABLE') {
          extractTableRows(child);
        } else if (child.querySelector('table')) {
          walk(child);
        } else {
          const text = cleanCellText(child.textContent || '');
          if (text && detectUnitMarker([text])) {
            rows.push([text]);
          }
        }
      }
    };

    walk(doc.body);
    return { rows, tableCount };
  } catch {
    return { rows: [], tableCount: 0 };
  }
}

/**
 * Parses an HTML <table> fragment (as placed on the clipboard by Word,
 * Google Docs, LibreOffice Writer, or Excel) into a 2D array of strings.
 */
function parseHtmlTable(html: string): string[][] | null {
  if (!html || !/<table[\s>]/i.test(html)) return null;
  const { rows } = parseHtmlToGrid(html);
  return rows.length > 0 ? rows : null;
}

/**
 * Reads a Microsoft Word (.docx) file directly in the browser via mammoth and
 * extracts all tables (plus interleaved UNIT-I..UNIT-V headings), falling back
 * to paragraph/list lines when the document has no tables.
 */
export async function parseDocxFileToGrid(
  file: File,
): Promise<{ grid: string[][]; tableCount: number }> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  const html = result.value || '';

  if (/<table[\s>]/i.test(html)) {
    const { rows, tableCount } = parseHtmlToGrid(html);
    if (rows.length > 0) {
      return { grid: rows, tableCount };
    }
  }

  // Fallback: extract non-empty paragraphs and list items when .docx has no tables
  if (typeof DOMParser !== 'undefined' && html.trim()) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const lines: string[][] = [];
    const blocks = Array.from(doc.body.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li'));
    for (const el of blocks) {
      const text = cleanCellText(el.textContent || '');
      if (!text) continue;
      // Preserve tab-separated lines if a user formatted pseudo-tables with tabs
      if (text.includes('\t')) {
        lines.push(text.split('\t').map((c) => cleanCellText(c)));
      } else {
        lines.push([text]);
      }
    }
    if (lines.length > 0) {
      return { grid: lines, tableCount: 0 };
    }
  }

  const rawTextResult = await mammoth.extractRawText({ arrayBuffer });
  return { grid: parsePlainGrid(rawTextResult.value || ''), tableCount: 0 };
}

/**
 * Parses TSV / plain multi-line clipboard text into a 2D array of strings,
 * respecting Excel-style double-quoted cells that contain newlines or tabs.
 */
export function parsePlainGrid(text: string): string[][] {
  const normalized = (text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!normalized.trim()) return [];

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (inQuotes) {
      if (ch === '"') {
        if (normalized[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === '\t') {
      row.push(cleanCellText(cell));
      cell = '';
    } else if (ch === '\n') {
      row.push(cleanCellText(cell));
      cell = '';
      if (row.some((v) => v.length > 0)) {
        rows.push(row);
      }
      row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cleanCellText(cell));
  if (row.some((v) => v.length > 0)) {
    rows.push(row);
  }
  return rows;
}

/**
 * Extracts a 2D grid from a React/DOM ClipboardEvent, preferring rich HTML
 * tables (Word/Docs/Excel) and falling back to TSV/newline plain text.
 */
export function parseClipboardGrid(data: DataTransfer | null): string[][] {
  if (!data) return [];
  const html = data.getData('text/html');
  const htmlRows = parseHtmlTable(html);
  if (htmlRows && htmlRows.length > 0) return htmlRows;
  return parsePlainGrid(data.getData('text/plain'));
}

export function isMultiCellGrid(grid: string[][]): boolean {
  if (grid.length > 1) return true;
  if (grid.length === 1 && grid[0].length > 1) return true;
  return false;
}

/**
 * Detects a unit banner line/row such as "UNIT-I", "UNIT - II", "Unit 3", etc.
 */
export function detectUnitMarker(row: string[]): LessonUnit | null {
  const nonEmpty = row.filter((c) => c.trim().length > 0);
  if (nonEmpty.length === 0) return null;

  // Typically a unit divider row has 1 (or 2) short non-empty cells
  if (nonEmpty.length > 2) return null;
  const candidate = nonEmpty[0].trim().toUpperCase().replace(/[–—]/g, '-');

  const match = candidate.match(/^UNIT\s*[-:]?\s*(III|II|IV|V|I|1|2|3|4|5)(?:\b|[\s:\-.]|$)/);
  if (!match) return null;
  // Ignore long sentences starting with "Unit 1 covers..."
  if (nonEmpty[0].length > 80) return null;

  const token = match[1];
  if (token === 'I' || token === '1') return 'UNIT-I';
  if (token === 'II' || token === '2') return 'UNIT-II';
  if (token === 'III' || token === '3') return 'UNIT-III';
  if (token === 'IV' || token === '4') return 'UNIT-IV';
  if (token === 'V' || token === '5') return 'UNIT-V';
  return null;
}

/**
 * Detects common Lesson Plan header rows copied accidentally from Word/Excel.
 */
export function isLessonPlanHeaderRow(row: string[]): boolean {
  const joined = row.join(' ').toLowerCase();
  if (/\btopic\b/.test(joined) && (/\bilo\b|\blearning outcome\b|\bco\b|\bplanned\b|\bbt\b/.test(joined))) {
    return true;
  }
  if (/^\s*(planned|actual)\s+(date|period)\b/i.test(joined)) return true;
  if (/^date\s+period(\s+date\s+period)?$/i.test(joined.trim())) return true;
  return false;
}

function looksLikeSerialNumber(val: string): boolean {
  const t = val.trim();
  if (!t) return true;
  return /^\d{1,3}\.?$/.test(t) || /^(s\.?\s*no\.?|sl\.?\s*no\.?)$/i.test(t);
}

/**
 * Strips leading bullet or number markers from single-column Word lists
 * (e.g., "1. Introduction to Soil", "• Shear strength", "- Triaxial test").
 */
export function stripListBullet(text: string): string {
  return text
    .replace(/^[\u2022\u25CF\u25E6\u2023\u2043\-\*]\s+/, '')
    .replace(/^\d{1,3}[.)]\s+(?=[A-Za-z])/, '')
    .trim();
}

export interface ParsedLessonPlanImport {
  rows: LessonPlanRow[];
  hasSerialColumn: boolean;
  detectedUnitMarkers: number;
  skippedHeaders: number;
}

export interface LessonPlanParseOptions {
  targetUnit: LessonUnit | 'auto';
  stripSerialCol: 'auto' | 'yes' | 'no';
  skipHeaderRows: boolean;
  stripBullets?: boolean;
  defaultCo?: string;
  defaultBtLevel?: string;
}

export interface SectionGridParseOptions {
  columns: string[];
  stripSerialCol: 'auto' | 'yes' | 'no';
  skipHeaderRows: boolean;
  stripBullets: boolean;
  /** Optional custom regex for leading label/index columns (e.g. CO1..CO5, Q1..Q10, 11(a)) */
  leadingLabelPattern?: RegExp;
}

export interface ParsedSectionGrid {
  rows: string[][];
  hasSerialColumn: boolean;
  skippedHeaders: number;
}

/**
 * Detects whether a row pasted from Word/Excel/Docs looks like a table header
 * matching generic IQAC column keywords or the active section's column labels.
 */
export function detectHeaderRowForColumns(row: string[], columns: string[]): boolean {
  const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return false;
  if (nonEmpty.length === 1 && nonEmpty[0].length > 50) return false;

  const joined = nonEmpty.join(' ').toLowerCase();
  const normalizedCols = columns
    .map((c) =>
      c
        .toLowerCase()
        .replace(/\(.*?\)/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((c) => c.length >= 2);

  let matchCount = 0;
  for (const cell of nonEmpty) {
    const clean = cell
      .toLowerCase()
      .replace(/\(.*?\)/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!clean) continue;
    const isExactGeneric = /^(s\.?\s*no\.?|sl\.?\s*no\.?|sr\.?\s*no\.?|no|#|reg\.?\s*no\.?|register\s*no\.?|student\s*name|name|particulars?|field|value|link|url|remarks?|notes?|co|co\s*s|bt|bt\s*level|bl\s*level|marks?|total|pt\s*[abc]|part\s*[abc]|question|questions|unit|title|hours?|content|topic|ilo|planned|actual|date|period|duration|target\s*date|proposed\s*date|minutes|agenda|class|faculty|designation|test\s*name|sections?\/?\s*tests?|exc|excellent|v\.?\s*good|very\s*good|good|fair|poor|residence|day\s*scholar|po\d+|pso\d+|k[1-6]|co[1-6])$/.test(
      clean,
    );
    const matchesSectionCol = normalizedCols.some(
      (col) => clean === col || (clean.length >= 3 && col.includes(clean)) || (col.length >= 4 && clean.includes(col)),
    );
    if (isExactGeneric || matchesSectionCol) {
      matchCount++;
    }
  }

  if (nonEmpty.length === 1) {
    return /^(s\.?\s*no\.?|sl\.?\s*no\.?|unit|title|question|topic|answer\s*key|course\s*outcomes?|text\s*books?|references?|syllabus\s*content|particulars?)$/i.test(
      nonEmpty[0],
    );
  }
  if (matchCount >= 2 && matchCount / nonEmpty.length >= 0.55) {
    return true;
  }
  if (isLessonPlanHeaderRow(nonEmpty)) {
    return true;
  }
  if (
    /on\s+completion\s+of\s+the\s+course/.test(joined) ||
    /mapping\s+of\s+cos?\s+with\s+pos?/.test(joined) ||
    /mark\s+split\s*up|cognitive\s+process/.test(joined)
  ) {
    return true;
  }
  return false;
}

/**
 * Normalizes a pasted 2D grid for ANY Course Binder section using the exact same
 * smart parameters available in the Lecture Plan bulk entry dialog.
 */
export function normalizeSectionGrid(
  rawGrid: string[][],
  options: SectionGridParseOptions,
): ParsedSectionGrid {
  let skippedHeaders = 0;
  const cleanedRows: string[][] = [];

  for (const rawRow of rawGrid) {
    const cells = rawRow.map((c) => (c || '').trim());
    while (cells.length > 0 && !cells[cells.length - 1]) cells.pop();
    if (cells.length === 0) continue;

    if (options.skipHeaderRows && detectHeaderRowForColumns(cells, options.columns)) {
      skippedHeaders++;
      continue;
    }

    cleanedRows.push(cells);
  }

  const labelRegex = options.leadingLabelPattern || /^\d{1,3}\.?$/;
  let hasSerialColumn = false;

  if (options.stripSerialCol === 'yes') {
    hasSerialColumn = true;
  } else if (options.stripSerialCol === 'auto' && cleanedRows.length > 0) {
    const multiColRows = cleanedRows.filter((r) => r.length >= 2);
    if (multiColRows.length > 0) {
      const serialLike = multiColRows.filter((r) => {
        const first = r[0].trim();
        return !first || labelRegex.test(first) || /^(s\.?\s*no\.?|sl\.?\s*no\.?)$/i.test(first);
      }).length;
      const nonEmptyFirst = multiColRows.filter((r) => r[0].trim().length > 0).length;
      if (nonEmptyFirst > 0 && serialLike / multiColRows.length >= 0.7) {
        hasSerialColumn = true;
      }
    }
  }

  const rows = cleanedRows.map((cells) => {
    const sliced = hasSerialColumn && cells.length >= 2 ? cells.slice(1) : [...cells];
    if (options.stripBullets && sliced.length > 0) {
      sliced[0] = stripListBullet(sliced[0]);
    }
    return sliced;
  });

  return {
    rows: rows.filter((r) => r.some((c) => c.length > 0)),
    hasSerialColumn,
    skippedHeaders,
  };
}

/**
 * Converts a parsed 2D clipboard grid (from Word/Excel/Docs/text) into
 * ready-to-insert LessonPlanRow[] entries.
 */
export function buildLessonRowsFromGrid(
  rawGrid: string[][],
  options: LessonPlanParseOptions,
): ParsedLessonPlanImport {
  const stamp = Date.now().toString(36);
  let currentUnit: LessonUnit = options.targetUnit === 'auto' ? 'UNIT-I' : options.targetUnit;
  let detectedUnitMarkers = 0;
  let skippedHeaders = 0;

  // First pass: remove empty rows, detect unit markers & headers
  const contentRows: Array<{ unit: LessonUnit; cells: string[] }> = [];
  for (const rawRow of rawGrid) {
    // Trim trailing empty cells for cleaner inspection
    const cells = [...rawRow];
    while (cells.length > 0 && !cells[cells.length - 1].trim()) cells.pop();
    if (cells.length === 0) continue;

    if (options.targetUnit === 'auto') {
      const unitMark = detectUnitMarker(cells);
      if (unitMark) {
        currentUnit = unitMark;
        detectedUnitMarkers++;
        continue;
      }
    }

    if (options.skipHeaderRows && isLessonPlanHeaderRow(cells)) {
      skippedHeaders++;
      continue;
    }

    contentRows.push({ unit: currentUnit, cells });
  }

  // Decide whether column 0 is an S.No. column
  let hasSerialColumn = false;
  if (options.stripSerialCol === 'yes') {
    hasSerialColumn = true;
  } else if (options.stripSerialCol === 'auto' && contentRows.length > 0) {
    const multiColRows = contentRows.filter((r) => r.cells.length >= 2);
    if (multiColRows.length > 0) {
      const serialLike = multiColRows.filter((r) => looksLikeSerialNumber(r.cells[0])).length;
      const nonEmptyFirst = multiColRows.filter((r) => r.cells[0].trim().length > 0).length;
      if (nonEmptyFirst > 0 && serialLike / multiColRows.length >= 0.75) {
        hasSerialColumn = true;
      }
    }
  }

  const rows: LessonPlanRow[] = contentRows.map(({ unit, cells }, idx) => {
    let cols = hasSerialColumn && cells.length >= 2 ? cells.slice(1) : cells;
    let rowUnit = unit;
    if (options.targetUnit === 'auto' && cols.length >= 2) {
      const explicitUnit = detectUnitMarker([cols[0]]);
      if (explicitUnit) {
        rowUnit = explicitUnit;
        cols = cols.slice(1);
      }
    }
    const isSingleCol = cols.length === 1;
    const unitNum = LESSON_UNITS.indexOf(rowUnit) + 1;

    const topic =
      isSingleCol && options.stripBullets !== false ? stripListBullet(cols[0] || '') : (cols[0] || '').trim();
    const ilo = (cols[1] || '').trim();
    const coMapped = (cols[2] || '').trim() || options.defaultCo?.trim() || `CO${unitNum}`;
    const btLevel = (cols[3] || '').trim() || options.defaultBtLevel?.trim() || 'K2';
    const plannedDate = (cols[4] || '').trim();
    const plannedPeriod = (cols[5] || '').trim();
    const actualDate = (cols[6] || '').trim();
    const actualPeriod = (cols[7] || '').trim();

    return {
      id: `lp-paste-${stamp}-${idx}`,
      unit: rowUnit,
      topic,
      ilo,
      coMapped,
      btLevel,
      plannedDate,
      plannedPeriod,
      actualDate,
      actualPeriod,
    };
  });

  return {
    rows: rows.filter((r) => r.topic.length > 0 || r.ilo.length > 0 || r.plannedDate.length > 0),
    hasSerialColumn,
    detectedUnitMarkers,
    skippedHeaders,
  };
}

/**
 * Serializes LessonPlanRow[] into clean TSV suitable for pasting straight into
 * Microsoft Word, Excel, or Google Sheets.
 */
export function lessonRowsToTsv(rows: LessonPlanRow[], includeUnitBanners = true): string {
  const lines: string[] = [
    ['S.No.', 'Topic', 'Intended Learning Outcomes (ILOs)', 'CO(s) Mapped', 'BT Level', 'Planned Date', 'Planned Period', 'Actual Date', 'Actual Period'].join('\t'),
  ];
  let sno = 1;
  if (includeUnitBanners) {
    for (const unit of LESSON_UNITS) {
      const unitRows = rows.filter((r) => r.unit === unit);
      if (unitRows.length === 0) continue;
      lines.push(unit);
      for (const r of unitRows) {
        lines.push(
          [
            String(sno++),
            r.topic,
            r.ilo,
            r.coMapped,
            r.btLevel,
            r.plannedDate,
            r.plannedPeriod,
            r.actualDate,
            r.actualPeriod,
          ].join('\t'),
        );
      }
    }
  } else {
    for (const r of rows) {
      lines.push(
        [
          String(sno++),
          r.topic,
          r.ilo,
          r.coMapped,
          r.btLevel,
          r.plannedDate,
          r.plannedPeriod,
          r.actualDate,
          r.actualPeriod,
        ].join('\t'),
      );
    }
  }
  return lines.join('\n');
}

export interface ParsedWordCoursePlan {
  outcomes: Array<{ code: string; statement: string; btLevel: string }>;
  poMatrix: Record<string, Record<string, string>>;
  rows: LessonPlanRow[];
  methodologies: TlMethodRow[];
  assessments: AssessmentItemRow[];
  ignoredTables: number;
  detectedUnitMarkers: number;
  matchedSections: string[];
}

type DocSectionHint = 'unknown' | 'meta' | 'outcomes' | 'po_matrix' | 'plan' | 'tl' | 'assessments';

function detectSectionHint(text: string): DocSectionHint | null {
  const t = cleanCellText(text).toLowerCase();
  if (!t || t.length > 140) return null;
  if (/mapping\s+of\s+cos?\s+with\s+pos?/.test(t) || /\bcos?\s*\/\s*pos?\s*(&|and)?\s*psos?\b/.test(t)) {
    return 'po_matrix';
  }
  if (/^\s*1\s*[.)]?\s*course\s+outcomes?\b/.test(t) || /^course\s+outcomes?$/.test(t)) {
    return 'outcomes';
  }
  if (/^\s*2\s*[.)]?\s*course\s+plan\b/.test(t) || /^course\s+plan\b/.test(t) || /^lesson\s+plan\b/.test(t)) {
    return 'plan';
  }
  if (/^\s*3\s*[.)]?\s*teaching\s+learning\s+methodolog/.test(t) || /\btl\s+methodolog/.test(t)) {
    return 'tl';
  }
  if (/^\s*4\s*[.)]?\s*assessment\s+items?\b/.test(t) || /^assessment\s+items?\b/.test(t)) {
    return 'assessments';
  }
  if (/internal\s+quality\s+assurance\s+cell|sasurie\s+college|course\s+plan\s*[–—-]\s*theory/.test(t)) {
    return 'meta';
  }
  return null;
}

function isNoiseOrIrrelevantText(text: string): boolean {
  const t = cleanCellText(text).toLowerCase();
  if (!t) return true;
  if (/internal\s+quality\s+assurance\s+cell/.test(t)) return true;
  if (/sasurie\s+college\s+of\s+engineering/.test(t)) return true;
  if (/approved\s+by\s+aicte|affiliated\s+to\s+anna\s+university|create\s+your\s+future|silver\s+jubilee|naac/.test(t)) return true;
  if (/^1\s*[–—-]\s*slight\b.*moderate\b.*substantial\b/.test(t)) return true;
  if (/^\*?\s*methods\s*:\s*/.test(t) && /industrial\s+expert|ict\s+usage|guest\s+lecture/.test(t)) return true;
  if (/^(course\s+faculty(\s+signature)?|hod\s*\/?\s*[a-z]+|course\s+coordinator|signature\s+of\s+the\s+faculty|principal)(\s+(course\s+faculty|hod\s*\/?\s*[a-z]+|course\s+coordinator))*$/.test(t)) {
    return true;
  }
  if (/^department\s+of\s+[a-z\s&]+$/.test(t)) return true;
  if (/^course\s+plan\s*[–—-]\s*theory(\s+course)?/.test(t)) return true;
  return false;
}

function extractRawTableRows(table: Element): string[][] {
  const rows: string[][] = [];
  const trList = Array.from(table.querySelectorAll('tr'));
  for (const tr of trList) {
    if (tr.closest('table') !== table) continue;
    const cells = Array.from(tr.children).filter((el) => el.tagName === 'TD' || el.tagName === 'TH');
    if (cells.length === 0) continue;

    const rowValues: string[] = [];
    for (const cell of cells) {
      rowValues.push(cleanCellText(cell.textContent || ''));
      const colspan = Number(cell.getAttribute('colspan') || '1');
      if (colspan > 1 && colspan <= 20) {
        for (let c = 1; c < colspan; c++) rowValues.push('');
      }
    }
    if (rowValues.some((v) => v.length > 0)) {
      rows.push(rowValues);
    }
  }
  return rows;
}

function countPoHeaders(text: string): number {
  const matches = text.toUpperCase().match(/\b(PO\s*(?:1[0-2]|[1-9])|PSO\s*[1-3])\b/g);
  return matches ? new Set(matches.map((m) => m.replace(/\s+/g, ''))).size : 0;
}

function isBannerOrMetaOrSignatureTable(rows: string[][]): boolean {
  const joined = rows.map((r) => r.join(' ')).join(' ').toLowerCase();
  const nonEmptyRows = rows.filter((r) => r.some((c) => c.trim()));
  if (nonEmptyRows.length === 0) return true;

  // College logo / banner header table
  if (
    (/sasurie|internal\s+quality\s+assurance\s+cell|approved\s+by\s+aicte|naac|create\s+your\s+future/.test(joined)) &&
    nonEmptyRows.length <= 5
  ) {
    return true;
  }

  // Faculty / Course metadata table at top of Page 1
  if (
    /name\s+of\s+the\s+faculty/.test(joined) ||
    /lecture\s+hall\s+no/.test(joined) ||
    (/programme\s*(&|and)?\s*department/.test(joined) && /academic\s+year/.test(joined)) ||
    (/course\s+code\s*(&|and)?\s*(name|title)/.test(joined) && nonEmptyRows.length <= 5 && !/\btopic\b|\bilo\b|\bunit\b/.test(joined))
  ) {
    return true;
  }

  // Signature-only table at bottom of page
  if (
    nonEmptyRows.length <= 2 &&
    nonEmptyRows.every((r) => {
      const line = r.join(' ').trim();
      return !line || isNoiseOrIrrelevantText(line);
    })
  ) {
    return true;
  }

  // Pure legend / note table
  if (nonEmptyRows.length <= 2 && /1\s*[–—-]\s*slight|\*methods\s*:/.test(joined)) {
    return true;
  }

  return false;
}

function isCoCode(val: string): string | null {
  const m = val.trim().toUpperCase().match(/^CO\s*[-:]?\s*([1-6])$/);
  return m ? `CO${m[1]}` : null;
}

function isTlHeaderRow(row: string[]): boolean {
  const j = row.join(' ').toLowerCase();
  if (/session\s+outcome|learning\s+space|tl\s+methodolog/.test(j)) return true;
  if (/month\s*(&|and)\s*week|period\s*\/\s*duration/.test(j)) return true;
  return false;
}

function isAssessmentHeaderRow(row: string[]): boolean {
  const j = row.join(' ').toLowerCase();
  if (/mark\s+split\s*up|cognitive\s+process|proposed\s+date\s+of\s+assessment/.test(j)) return true;
  if (/sections?\s*\/\s*tests?|part\s*a.*part\s*b/.test(j)) return true;
  if (/\bco1\b/.test(j) && /\bk1\b/.test(j)) return true;
  return false;
}

function parseCombinedOutcomesAndMatrix(
  rows: string[][],
  outcomesOut: Array<{ code: string; statement: string; btLevel: string }>,
  poMatrixOut: Record<string, Record<string, string>>,
) {
  let mode: 'outcomes' | 'po_matrix' = 'outcomes';
  let poHeaderCols: Array<{ colIdx: number; key: string }> = [];

  for (const rawRow of rows) {
    const joined = rawRow.join(' ').trim();
    const lower = joined.toLowerCase();
    if (!joined) continue;

    // Detect switch from CO statements to CO-PO/PSO mapping matrix
    if (/mapping\s+of\s+cos?\s+with\s+pos?/.test(lower)) {
      mode = 'po_matrix';
      continue;
    }
    if (countPoHeaders(joined) >= 4) {
      mode = 'po_matrix';
      poHeaderCols = [];
      rawRow.forEach((cell, cIdx) => {
        const key = cell.toUpperCase().replace(/\s+/g, '');
        if ((PO_PSO_HEADERS as readonly string[]).includes(key)) {
          poHeaderCols.push({ colIdx: cIdx, key });
        }
      });
      continue;
    }
    if (isNoiseOrIrrelevantText(joined)) continue;
    if (/on\s+completion\s+of\s+the\s+course/.test(lower)) {
      mode = 'outcomes';
      continue;
    }

    const firstCo = isCoCode(rawRow[0] || '');

    if (mode === 'po_matrix') {
      if (!firstCo) continue;
      const map: Record<string, string> = { ...(poMatrixOut[firstCo] || {}) };
      if (poHeaderCols.length > 0) {
        for (const { colIdx, key } of poHeaderCols) {
          const val = (rawRow[colIdx] || '').trim();
          map[key] = ['1', '2', '3'].includes(val) ? val : '';
        }
      } else {
        PO_PSO_HEADERS.forEach((key, idx) => {
          const val = (rawRow[idx + 1] || '').trim();
          map[key] = ['1', '2', '3'].includes(val) ? val : '';
        });
      }
      poMatrixOut[firstCo] = map;
    } else if (firstCo) {
      // Course Outcome row: [CO1, statement, (optional blank cols due to colspan), btLevel]
      const nonEmptyRest = rawRow.slice(1).filter((c) => c.trim().length > 0);
      let statement = '';
      let btLevel = '';
      if (nonEmptyRest.length === 1) {
        statement = nonEmptyRest[0];
      } else if (nonEmptyRest.length >= 2) {
        const last = nonEmptyRest[nonEmptyRest.length - 1];
        if (/^(k\s*[1-6](\s*[,/&]\s*k\s*[1-6])*|bt\s*[1-6]|remember|understand|apply|analy[sz]e|evaluate|create)$/i.test(last.trim())) {
          btLevel = last.trim();
          statement = nonEmptyRest.slice(0, -1).join(' ');
        } else {
          statement = nonEmptyRest[0];
          btLevel = nonEmptyRest[nonEmptyRest.length - 1];
        }
      }
      if (statement || btLevel) {
        const existingIdx = outcomesOut.findIndex((o) => o.code === firstCo);
        const item = { code: firstCo, statement, btLevel };
        if (existingIdx >= 0) outcomesOut[existingIdx] = item;
        else outcomesOut.push(item);
      }
    }
  }
}

function parseTlRows(rows: string[][], out: TlMethodRow[]) {
  const stamp = Date.now().toString(36);
  let hasSerial = false;
  const headerRow = rows.find((r) => isTlHeaderRow(r));
  if (headerRow && /^(s\.?\s*no\.?|sl\.?\s*no\.?)$/i.test((headerRow[0] || '').trim())) {
    hasSerial = true;
  }

  for (const rawRow of rows) {
    const joined = rawRow.join(' ').trim();
    if (!joined || isTlHeaderRow(rawRow) || isNoiseOrIrrelevantText(joined)) continue;

    let cols = [...rawRow];
    while (cols.length > 0 && !cols[cols.length - 1].trim()) cols.pop();
    if (cols.length === 0) continue;

    if (hasSerial || (cols.length >= 3 && looksLikeSerialNumber(cols[0]) && isCoCode(cols[1] || ''))) {
      cols = cols.slice(1);
    }

    const row: TlMethodRow = {
      id: `tl-doc-${stamp}-${out.length}`,
      co: (cols[0] || '').trim() || `CO${Math.min(out.length + 1, 5)}`,
      sessionOutcome: (cols[1] || '').trim(),
      learningSpace: (cols[2] || '').trim(),
      methodology: (cols[3] || '').trim(),
      plannedMonthWeek: (cols[4] || '').trim(),
      actualDate: (cols[5] || '').trim(),
      periodDuration: (cols[6] || '').trim(),
    };
    if (row.sessionOutcome || row.methodology || row.learningSpace || row.plannedMonthWeek || row.actualDate) {
      out.push(row);
    }
  }
}

function parseAssessmentRows(rows: string[][], out: AssessmentItemRow[]) {
  const stampCount = (r: string[]) => r.filter((c) => c.trim().length > 0).length;
  for (const rawRow of rows) {
    const joined = rawRow.join(' ').trim();
    if (!joined || isAssessmentHeaderRow(rawRow) || isNoiseOrIrrelevantText(joined)) continue;
    if (stampCount(rawRow) === 0) continue;

    const label = (rawRow[0] || '').trim();
    if (!label) continue;

    const item: AssessmentItemRow = {
      label,
      partA: (rawRow[1] || '').trim(),
      partB: (rawRow[2] || '').trim(),
      partC: (rawRow[3] || '').trim(),
      totalMarks: (rawRow[4] || '').trim(),
      co1: (rawRow[5] || '').trim(),
      co2: (rawRow[6] || '').trim(),
      co3: (rawRow[7] || '').trim(),
      co4: (rawRow[8] || '').trim(),
      co5: (rawRow[9] || '').trim(),
      k1: (rawRow[10] || '').trim(),
      k2: (rawRow[11] || '').trim(),
      k3: (rawRow[12] || '').trim(),
      k4: (rawRow[13] || '').trim(),
      k5: (rawRow[14] || '').trim(),
      k6: (rawRow[15] || '').trim(),
      proposedDate: (rawRow[16] || '').trim(),
    };
    out.push(item);
  }
}

/**
 * Strictly parses an entire Sasurie Course Plan / Lesson Plan Word (.docx) document
 * into its 3 official subdivisions (1. COs & PO/PSO Matrix, 2. Unit Plan I–V,
 * 3. TL Methodologies & 4. Assessments) while automatically ignoring college logos,
 * faculty metadata tables, signature footers, legends, and unrelated content.
 */
export async function parseDocxLessonPlan(file: File): Promise<ParsedWordCoursePlan> {
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.convertToHtml({ arrayBuffer });
  const html = result.value || '';

  const outcomes: Array<{ code: string; statement: string; btLevel: string }> = [];
  const poMatrix: Record<string, Record<string, string>> = {};
  const planRawGrid: string[][] = [];
  const methodologies: TlMethodRow[] = [];
  const assessments: AssessmentItemRow[] = [];
  let ignoredTables = 0;
  let foundExplicitPlanTable = false;
  let currentSection: DocSectionHint = 'unknown';
  let currentUnit: LessonUnit | null = null;
  let sawAnyRecognizedTable = false;
  const unknownCandidateTables: Array<{ rows: string[][]; unit: LessonUnit | null }> = [];

  if (typeof DOMParser !== 'undefined' && html.trim()) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const handleTable = (table: Element) => {
      const rows = extractRawTableRows(table);
      if (rows.length === 0) {
        ignoredTables++;
        return;
      }

      const joined = rows.map((r) => r.join(' ')).join(' ');
      const lower = joined.toLowerCase();

      // 1. Always ignore college banner, faculty metadata, legends, and signature boxes
      if (isBannerOrMetaOrSignatureTable(rows)) {
        ignoredTables++;
        return;
      }

      // 2. Classify by the table's OWN headers/structure first (most reliable)
      const hasTopicHeader = rows.some((r) => isLessonPlanHeaderRow(r));
      const hasUnitRows = rows.some((r) => detectUnitMarker(r) !== null);
      const hasAssessmentHeader =
        rows.some((r) => isAssessmentHeaderRow(r)) ||
        (/\bciat\b/.test(lower) && /\bese\b/.test(lower) && rows.some((r) => r.length >= 10));
      const hasTlHeader = rows.some((r) => isTlHeaderRow(r));
      const hasPoHeader = countPoHeaders(joined) >= 4 || /mapping\s+of\s+cos?\s+with\s+pos?/.test(lower);
      const hasCoHeader = /on\s+completion\s+of\s+the\s+course/.test(lower);
      const coLeadCount = rows.filter((r) => isCoCode(r[0] || '') !== null).length;

      if (hasAssessmentHeader) {
        sawAnyRecognizedTable = true;
        parseAssessmentRows(rows, assessments);
        currentSection = 'assessments';
        return;
      }

      if (hasTlHeader) {
        sawAnyRecognizedTable = true;
        parseTlRows(rows, methodologies);
        currentSection = 'tl';
        return;
      }

      if (hasTopicHeader || hasUnitRows) {
        sawAnyRecognizedTable = true;
        foundExplicitPlanTable = true;
        currentSection = 'plan';
        if (currentUnit && !hasUnitRows) planRawGrid.push([currentUnit]);
        for (const r of rows) {
          const rJoin = r.join(' ').trim();
          if (!rJoin || isNoiseOrIrrelevantText(rJoin)) continue;
          const u = detectUnitMarker(r);
          if (u) currentUnit = u;
          planRawGrid.push(r);
        }
        return;
      }

      if (hasPoHeader || hasCoHeader || (!hasTopicHeader && coLeadCount >= 2 && coLeadCount >= rows.length - 2)) {
        sawAnyRecognizedTable = true;
        parseCombinedOutcomesAndMatrix(rows, outcomes, poMatrix);
        currentSection = hasPoHeader ? 'po_matrix' : 'outcomes';
        return;
      }

      // 3. Otherwise respect explicit section heading immediately above the table
      if (currentSection === 'assessments') {
        sawAnyRecognizedTable = true;
        parseAssessmentRows(rows, assessments);
        return;
      }
      if (currentSection === 'tl') {
        sawAnyRecognizedTable = true;
        parseTlRows(rows, methodologies);
        return;
      }
      if (currentSection === 'outcomes' || currentSection === 'po_matrix') {
        sawAnyRecognizedTable = true;
        parseCombinedOutcomesAndMatrix(rows, outcomes, poMatrix);
        return;
      }
      if (currentSection === 'plan') {
        sawAnyRecognizedTable = true;
        foundExplicitPlanTable = true;
        if (currentUnit) planRawGrid.push([currentUnit]);
        for (const r of rows) {
          const rJoin = r.join(' ').trim();
          if (!rJoin || isNoiseOrIrrelevantText(rJoin)) continue;
          const u = detectUnitMarker(r);
          if (u) currentUnit = u;
          planRawGrid.push(r);
        }
        return;
      }

      // 4. Hold ambiguous tables aside so we only use them if NO Course Plan table exists
      unknownCandidateTables.push({ rows, unit: currentUnit });
    };

    const walk = (node: Element) => {
      for (const child of Array.from(node.children)) {
        if (child.tagName === 'TABLE') {
          handleTable(child);
        } else if (child.querySelector('table')) {
          walk(child);
        } else {
          const text = cleanCellText(child.textContent || '');
          if (!text) continue;
          const hint = detectSectionHint(text);
          if (hint) {
            currentSection = hint;
            continue;
          }
          const u = detectUnitMarker([text]);
          if (u) {
            currentUnit = u;
            if (currentSection === 'plan' || foundExplicitPlanTable) {
              planRawGrid.push([u]);
            }
          }
        }
      }
    };

    walk(doc.body);
  }

  // Only if the user uploaded a standalone plain Course Plan table (no recognized headings at all),
  // accept clean multi-column candidate tables.
  if (!foundExplicitPlanTable && !sawAnyRecognizedTable && unknownCandidateTables.length > 0) {
    for (const cand of unknownCandidateTables) {
      if (cand.unit) planRawGrid.push([cand.unit]);
      for (const r of cand.rows) {
        const j = r.join(' ').trim();
        if (!j || isNoiseOrIrrelevantText(j)) continue;
        planRawGrid.push(r);
      }
    }
  } else {
    ignoredTables += unknownCandidateTables.length;
  }

  let rows: LessonPlanRow[] = [];
  let detectedUnitMarkers = 0;
  if (planRawGrid.length > 0) {
    const parsedPlan = buildLessonRowsFromGrid(planRawGrid, {
      targetUnit: 'auto',
      stripSerialCol: 'auto',
      skipHeaderRows: true,
    });
    rows = parsedPlan.rows.filter((r) => !isNoiseOrIrrelevantText(r.topic) || r.ilo.trim().length > 0);
    detectedUnitMarkers = parsedPlan.detectedUnitMarkers;
  }

  // Final fallback: only if NO tables matched anywhere in the document, read clean bullet/topic lines
  if (
    outcomes.length === 0 &&
    Object.keys(poMatrix).length === 0 &&
    rows.length === 0 &&
    methodologies.length === 0 &&
    assessments.length === 0 &&
    !sawAnyRecognizedTable
  ) {
    const { grid } = await parseDocxFileToGrid(file);
    const cleaned = grid.filter((r) => !isNoiseOrIrrelevantText(r.join(' ')));
    if (cleaned.length > 0) {
      const parsedPlan = buildLessonRowsFromGrid(cleaned, {
        targetUnit: 'auto',
        stripSerialCol: 'auto',
        skipHeaderRows: true,
      });
      rows = parsedPlan.rows;
      detectedUnitMarkers = parsedPlan.detectedUnitMarkers;
    }
  }

  const matchedSections: string[] = [];
  if (outcomes.length > 0) matchedSections.push(`${outcomes.length} CO(s)`);
  if (Object.keys(poMatrix).length > 0) matchedSections.push('CO–PO/PSO Matrix');
  if (rows.length > 0) matchedSections.push(`${rows.length} Unit Plan row(s)`);
  if (methodologies.length > 0) matchedSections.push(`${methodologies.length} TL Method(s)`);
  if (assessments.length > 0) matchedSections.push(`${assessments.length} Assessment item(s)`);

  return {
    outcomes,
    poMatrix,
    rows,
    methodologies,
    assessments,
    ignoredTables,
    detectedUnitMarkers,
    matchedSections,
  };
}

function escHtml(val: string): string {
  return (val || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * Generates BOTH plain TSV and formatted Word-compatible HTML combining all
 * 3 subdivisions of the Sasurie Course Plan into ONE single Word document paste.
 */
export function lessonPlanToClipboardBundle(
  course: CourseBinder,
  data: LessonPlanPayload,
): { text: string; html: string } {
  const textParts: string[] = [
    `COURSE PLAN – THEORY COURSE (T)`,
    `Course Code & Name:\t${course.code} — ${course.title}`,
    `Faculty:\t${[course.facultyName, course.designation, course.department].filter(Boolean).join(', ')}`,
    `Academic Year / Semester:\t${[course.academicYear, course.yearSem].filter(Boolean).join(' / ')}`,
    '',
    '1. COURSE OUTCOMES',
    ['CO', 'Statement', 'BT Level'].join('\t'),
    ...data.outcomes.map((o) => [o.code, o.statement, o.btLevel].join('\t')),
    '',
    'Mapping of COs with POs and PSOs',
    ['CO', ...PO_PSO_HEADERS].join('\t'),
    ...data.outcomes.map((o) => [o.code, ...PO_PSO_HEADERS.map((h) => o.poMap?.[h] || '')].join('\t')),
    '',
    '2. COURSE PLAN',
    lessonRowsToTsv(data.rows, true),
    '',
    '3. Teaching Learning Methodology',
    ['S.No.', 'Course Outcomes', 'Session Outcome', 'Learning Space', 'TL Methodology', 'Planned Month & Week', 'Actual Date', 'Period/Duration'].join('\t'),
    ...data.methodologies.map((m, i) =>
      [String(i + 1), m.co, m.sessionOutcome, m.learningSpace, m.methodology, m.plannedMonthWeek, m.actualDate, m.periodDuration].join('\t'),
    ),
    '',
    '4. Assessment Items',
    ['Sections/Tests', 'Part A', 'Part B', 'Part C', 'Total Marks', 'CO1', 'CO2', 'CO3', 'CO4', 'CO5', 'K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'Proposed Date'].join('\t'),
    ...data.assessments.map((a) =>
      [a.label, a.partA, a.partB, a.partC, a.totalMarks, a.co1, a.co2, a.co3, a.co4, a.co5, a.k1, a.k2, a.k3, a.k4, a.k5, a.k6, a.proposedDate].join('\t'),
    ),
  ];

  const tblStyle = 'border-collapse:collapse;width:100%;font-family:"Times New Roman",serif;font-size:10pt;margin-bottom:10pt;';
  const tdStyle = 'border:1px solid #000;padding:3px 5px;vertical-align:top;';
  const thStyle = `${tdStyle}font-weight:bold;background:#f1f5f9;text-align:center;`;

  let sno = 0;
  const planRowsHtml = LESSON_UNITS.map((unit) => {
    const unitRows = data.rows.filter((r) => r.unit === unit);
    const header = `<tr><td colspan="9" style="${thStyle}text-align:center;">${unit}</td></tr>`;
    const body = unitRows
      .map((r) => {
        sno++;
        return `<tr>
          <td style="${tdStyle}text-align:center;">${sno}</td>
          <td style="${tdStyle}">${escHtml(r.topic)}</td>
          <td style="${tdStyle}">${escHtml(r.ilo)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(r.coMapped)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(r.btLevel)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(r.plannedDate)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(r.plannedPeriod)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(r.actualDate)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(r.actualPeriod)}</td>
        </tr>`;
      })
      .join('');
    return header + body;
  }).join('');

  const html = `
    <div style="font-family:'Times New Roman',serif;">
      <h3 style="margin:0 0 6pt;">COURSE PLAN – THEORY COURSE (T)</h3>
      <p style="margin:0 0 8pt;font-size:10pt;"><b>${escHtml(course.code)} — ${escHtml(course.title)}</b></p>

      <h4 style="margin:6pt 0 3pt;">1. COURSE OUTCOMES</h4>
      <table style="${tblStyle}">
        <tr><th style="${thStyle}width:8%;">CO</th><th style="${thStyle}text-align:left;">On completion of the course, the students will be able to</th><th style="${thStyle}width:14%;">BT Level</th></tr>
        ${data.outcomes.map((o) => `<tr><td style="${tdStyle}text-align:center;font-weight:bold;">${escHtml(o.code)}</td><td style="${tdStyle}">${escHtml(o.statement)}</td><td style="${tdStyle}text-align:center;">${escHtml(o.btLevel)}</td></tr>`).join('')}
      </table>
      <table style="${tblStyle}">
        <tr><th colspan="${PO_PSO_HEADERS.length + 1}" style="${thStyle}">Mapping of COs with POs and PSOs</th></tr>
        <tr><th style="${thStyle}">CO</th>${PO_PSO_HEADERS.map((h) => `<th style="${thStyle}">${h}</th>`).join('')}</tr>
        ${data.outcomes.map((o) => `<tr><td style="${tdStyle}text-align:center;font-weight:bold;">${escHtml(o.code)}</td>${PO_PSO_HEADERS.map((h) => `<td style="${tdStyle}text-align:center;">${escHtml(o.poMap?.[h] || '')}</td>`).join('')}</tr>`).join('')}
      </table>

      <h4 style="margin:10pt 0 3pt;">2. COURSE PLAN</h4>
      <table style="${tblStyle}">
        <tr>
          <th rowspan="2" style="${thStyle}">S.No.</th>
          <th rowspan="2" style="${thStyle}">Topic</th>
          <th rowspan="2" style="${thStyle}">Intended Learning Outcomes (ILOs)</th>
          <th rowspan="2" style="${thStyle}">CO(s) Mapped</th>
          <th rowspan="2" style="${thStyle}">BT Level</th>
          <th colspan="2" style="${thStyle}">Planned</th>
          <th colspan="2" style="${thStyle}">Actual</th>
        </tr>
        <tr>
          <th style="${thStyle}">Date</th><th style="${thStyle}">Period</th>
          <th style="${thStyle}">Date</th><th style="${thStyle}">Period</th>
        </tr>
        ${planRowsHtml}
      </table>

      <h4 style="margin:10pt 0 3pt;">3. Teaching Learning Methodology</h4>
      <table style="${tblStyle}">
        <tr>
          <th style="${thStyle}">S.No.</th><th style="${thStyle}">CO</th><th style="${thStyle}">Session Outcome</th>
          <th style="${thStyle}">Learning Space</th><th style="${thStyle}">TL Methodology</th>
          <th style="${thStyle}">Planned Month &amp; Week</th><th style="${thStyle}">Actual Date</th><th style="${thStyle}">Period/Duration</th>
        </tr>
        ${data.methodologies.map((m, i) => `<tr>
          <td style="${tdStyle}text-align:center;">${i + 1}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(m.co)}</td>
          <td style="${tdStyle}">${escHtml(m.sessionOutcome)}</td>
          <td style="${tdStyle}">${escHtml(m.learningSpace)}</td>
          <td style="${tdStyle}">${escHtml(m.methodology)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(m.plannedMonthWeek)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(m.actualDate)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(m.periodDuration)}</td>
        </tr>`).join('')}
      </table>

      <h4 style="margin:10pt 0 3pt;">4. Assessment Items</h4>
      <table style="${tblStyle}">
        <tr>
          <th style="${thStyle}">Sections/Tests</th><th style="${thStyle}">Part A</th><th style="${thStyle}">Part B</th><th style="${thStyle}">Part C</th><th style="${thStyle}">Total</th>
          <th style="${thStyle}">CO1</th><th style="${thStyle}">CO2</th><th style="${thStyle}">CO3</th><th style="${thStyle}">CO4</th><th style="${thStyle}">CO5</th>
          <th style="${thStyle}">K1</th><th style="${thStyle}">K2</th><th style="${thStyle}">K3</th><th style="${thStyle}">K4</th><th style="${thStyle}">K5</th><th style="${thStyle}">K6</th>
          <th style="${thStyle}">Proposed Date</th>
        </tr>
        ${data.assessments.map((a) => `<tr>
          <td style="${tdStyle}font-weight:bold;">${escHtml(a.label)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.partA)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.partB)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.partC)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.totalMarks)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.co1)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.co2)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.co3)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.co4)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.co5)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.k1)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.k2)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.k3)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.k4)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.k5)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.k6)}</td>
          <td style="${tdStyle}text-align:center;">${escHtml(a.proposedDate)}</td>
        </tr>`).join('')}
      </table>
    </div>`;

  return { text: textParts.join('\n'), html };
}

