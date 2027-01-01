// Exports any rendered Sasurie IQAC sheet container into a genuine Microsoft Word (.docx) OpenXML file
// using the official `docx` library — opens cleanly in Microsoft Word, Google Docs, WPS Office, and LibreOffice
// with crisp A4 Portrait/Landscape sections, compact spacing, real borders, colSpan/rowSpan, and embedded images.

import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageOrientation,
  Paragraph,
  SectionType,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
} from 'docx';

const A4_PORTRAIT_W_TWIPS = 11906;
const A4_PORTRAIT_H_TWIPS = 16838;
const MARGIN_TWIPS = 450; // ~8 mm tight official margin

interface LoadedImage {
  data: Uint8Array;
  type: 'png' | 'jpg';
  width: number;
  height: number;
}

const imageCache = new Map<string, LoadedImage>();

async function loadImageForDocx(src: string, maxWidthPx: number, maxHeightPx: number): Promise<LoadedImage | null> {
  if (!src) return null;
  const cacheKey = `${src}|${maxWidthPx}|${maxHeightPx}`;
  const cached = imageCache.get(cacheKey);
  if (cached) return cached;

  try {
    let bytes: Uint8Array;
    let mime = 'image/png';

    if (src.startsWith('data:')) {
      const match = src.match(/^data:([^;,]+);base64,(.+)$/);
      if (!match) return null;
      mime = match[1].toLowerCase();
      const bin = atob(match[2]);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    } else {
      const absUrl = src.startsWith('http')
        ? src
        : `${window.location.origin}${src.startsWith('/') ? '' : '/'}${src}`;
      const res = await fetch(absUrl);
      if (!res.ok) return null;
      mime = (res.headers.get('content-type') || 'image/png').toLowerCase();
      const buf = await res.arrayBuffer();
      bytes = new Uint8Array(buf);
    }

    // Measure natural aspect ratio using an offscreen Image element
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: mime });
    const objectUrl = URL.createObjectURL(blob);
    let natW = 300;
    let natH = 80;
    try {
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const im = new Image();
        im.onload = () => resolve({ w: im.naturalWidth || 300, h: im.naturalHeight || 80 });
        im.onerror = () => resolve({ w: 300, h: 80 });
        im.src = objectUrl;
      });
      natW = dims.w;
      natH = dims.h;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }

    const scale = Math.min(maxWidthPx / natW, maxHeightPx / natH, 1);
    const width = Math.max(12, Math.round(natW * scale));
    const height = Math.max(10, Math.round(natH * scale));
    const type: 'png' | 'jpg' = mime.includes('jpeg') || mime.includes('jpg') ? 'jpg' : 'png';

    const loaded: LoadedImage = { data: bytes, type, width, height };
    imageCache.set(cacheKey, loaded);
    return loaded;
  } catch {
    return null;
  }
}

function getAlignment(el: Element | null): (typeof AlignmentType)[keyof typeof AlignmentType] {
  if (!el) return AlignmentType.LEFT;
  const cls = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className : '';
  const align = (el as HTMLElement).style?.textAlign || '';
  if (cls.includes('text-center') || align === 'center') return AlignmentType.CENTER;
  if (cls.includes('text-right') || align === 'right') return AlignmentType.RIGHT;
  if (cls.includes('text-justify') || align === 'justify') return AlignmentType.JUSTIFIED;
  return AlignmentType.LEFT;
}

function hasBold(el: Element): boolean {
  const tag = el.tagName;
  if (tag === 'TH' || tag === 'B' || tag === 'STRONG' || /^H[1-6]$/.test(tag)) return true;
  const cls = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className : '';
  return /\bfont-(bold|semibold|extrabold)\b/.test(cls);
}

function hasUnderline(el: Element): boolean {
  if (el.tagName === 'U') return true;
  const cls = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className : '';
  return /\bunderline\b/.test(cls);
}

function hasItalic(el: Element): boolean {
  if (el.tagName === 'I' || el.tagName === 'EM') return true;
  const cls = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className : '';
  return /\bitalic\b/.test(cls);
}

function parseFontSizeHalfPoints(el: Element, fallbackHp = 19): number {
  const cls = typeof (el as HTMLElement).className === 'string' ? (el as HTMLElement).className : '';
  const pxMatch = cls.match(/text-\[(\d+(?:\.\d+)?)px\]/);
  if (pxMatch) {
    const px = Number(pxMatch[1]);
    // 1 px ~ 0.75 pt = 1.5 half-points
    return Math.max(13, Math.min(30, Math.round(px * 1.48)));
  }
  if (/\btext-xs\b/.test(cls)) return 18;
  if (/\btext-sm\b/.test(cls)) return 21;
  if (/\btext-base\b/.test(cls)) return 22;
  return fallbackHp;
}

function makeBorder(size: number, color = '000000') {
  return { style: BorderStyle.SINGLE, size, color };
}

function makeNoBorder() {
  return { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
}

function makeAllBorders(size: number, color = '000000') {
  const b = makeBorder(size, color);
  return { top: b, bottom: b, left: b, right: b };
}

function makeEmptyBorders() {
  const b = makeNoBorder();
  return { top: b, bottom: b, left: b, right: b };
}

async function buildInlineRuns(
  node: Node,
  inherited: { bold: boolean; italic: boolean; underline: boolean; size: number },
  maxImgW: number,
  maxImgH: number,
): Promise<Array<TextRun | ImageRun>> {
  const runs: Array<TextRun | ImageRun> = [];

  if (node.nodeType === Node.TEXT_NODE) {
    const txt = (node.textContent || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
    if (txt) {
      runs.push(
        new TextRun({
          text: txt,
          font: 'Times New Roman',
          size: inherited.size,
          bold: inherited.bold,
          italics: inherited.italic,
          underline: inherited.underline ? { type: UnderlineType.SINGLE } : undefined,
          color: '000000',
        }),
      );
    }
    return runs;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return runs;
  const el = node as HTMLElement;
  if (el.getAttribute('aria-hidden') === 'true') return runs;
  if (el.classList?.contains('no-print') || el.tagName === 'BUTTON') return runs;

  if (el.tagName === 'BR') {
    runs.push(new TextRun({ break: 1 }));
    return runs;
  }

  if (el.tagName === 'IMG') {
    const src = el.getAttribute('src') || '';
    const loaded = await loadImageForDocx(src, maxImgW, maxImgH);
    if (loaded) {
      runs.push(
        new ImageRun({
          type: loaded.type,
          data: loaded.data,
          transformation: { width: loaded.width, height: loaded.height },
        }),
      );
    }
    return runs;
  }

  const nextStyle = {
    bold: inherited.bold || hasBold(el),
    italic: inherited.italic || hasItalic(el),
    underline: inherited.underline || hasUnderline(el),
    size: parseFontSizeHalfPoints(el, inherited.size),
  };

  for (const child of Array.from(el.childNodes)) {
    const sub = await buildInlineRuns(child, nextStyle, maxImgW, maxImgH);
    runs.push(...sub);
  }
  return runs;
}

async function buildCellParagraphs(
  cellEl: HTMLElement,
  defaultBold: boolean,
  maxImgW: number,
  maxImgH: number,
): Promise<Paragraph[]> {
  const align = getAlignment(cellEl);
  const baseSize = parseFontSizeHalfPoints(cellEl, 18);
  const baseBold = defaultBold || hasBold(cellEl);
  const baseUnderline = hasUnderline(cellEl);
  const baseItalic = hasItalic(cellEl);

  const blocks = Array.from(cellEl.children).filter(
    (c) => ['P', 'DIV', 'LI'].includes(c.tagName) && !c.classList?.contains('no-print'),
  ) as HTMLElement[];

  if (blocks.length === 0) {
    const runs = await buildInlineRuns(
      cellEl,
      { bold: baseBold, italic: baseItalic, underline: baseUnderline, size: baseSize },
      maxImgW,
      maxImgH,
    );
    return [
      new Paragraph({
        alignment: align,
        spacing: { before: 10, after: 10, line: 240 },
        children: runs.length > 0 ? runs : [new TextRun({ text: '', font: 'Times New Roman', size: baseSize })],
      }),
    ];
  }

  const paragraphs: Paragraph[] = [];
  for (const child of Array.from(cellEl.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      const t = (child.textContent || '').trim();
      if (t) {
        paragraphs.push(
          new Paragraph({
            alignment: align,
            spacing: { before: 10, after: 10, line: 240 },
            children: [
              new TextRun({
                text: t,
                font: 'Times New Roman',
                size: baseSize,
                bold: baseBold,
                italics: baseItalic,
                underline: baseUnderline ? { type: UnderlineType.SINGLE } : undefined,
              }),
            ],
          }),
        );
      }
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const cEl = child as HTMLElement;
      if (cEl.classList?.contains('no-print') || cEl.tagName === 'BUTTON') continue;
      if (cEl.tagName === 'BR') {
        paragraphs.push(new Paragraph({ spacing: { before: 0, after: 0 } }));
        continue;
      }
      const cAlign =
        typeof cEl.className === 'string' && /text-(center|right|left)/.test(cEl.className)
          ? getAlignment(cEl)
          : align;
      const runs = await buildInlineRuns(
        cEl,
        {
          bold: baseBold || hasBold(cEl),
          italic: baseItalic || hasItalic(cEl),
          underline: baseUnderline || hasUnderline(cEl),
          size: parseFontSizeHalfPoints(cEl, baseSize),
        },
        maxImgW,
        maxImgH,
      );
      paragraphs.push(
        new Paragraph({
          alignment: cAlign,
          spacing: { before: 10, after: 10, line: 240 },
          children: runs,
        }),
      );
    }
  }

  return paragraphs.length > 0 ? paragraphs : [new Paragraph({ spacing: { before: 0, after: 0 } })];
}

async function convertHtmlTableToDocx(
  tbl: HTMLTableElement,
  borderSize: number,
  usableWidthTwips: number,
  isLandscape: boolean,
): Promise<Table> {
  const trList = Array.from(tbl.querySelectorAll('tr')).filter((tr) => tr.closest('table') === tbl);
  const rows: TableRow[] = [];

  for (const tr of trList) {
    const cellEls = Array.from(tr.children).filter(
      (c) => c.tagName === 'TD' || c.tagName === 'TH',
    ) as HTMLElement[];
    if (cellEls.length === 0) continue;

    const cells: TableCell[] = [];
    for (const cEl of cellEls) {
      const cls = typeof cEl.className === 'string' ? cEl.className : '';
      const isBreak = cls.includes('iqac-break-cell');
      const colSpan = Math.max(1, Number(cEl.getAttribute('colspan') || '1'));
      const rowSpan = Math.max(1, Number(cEl.getAttribute('rowspan') || '1'));
      const wPctMatch = cls.match(/w-\[(\d+(?:\.\d+)?)%\]/);

      const cellParagraphs = await buildCellParagraphs(
        cEl,
        cEl.tagName === 'TH',
        isLandscape ? 230 : 190,
        62,
      );

      cells.push(
        new TableCell({
          columnSpan: colSpan > 1 ? colSpan : undefined,
          rowSpan: rowSpan > 1 ? rowSpan : undefined,
          width: wPctMatch
            ? { size: Math.round((Number(wPctMatch[1]) / 100) * usableWidthTwips), type: WidthType.DXA }
            : undefined,
          verticalAlign: VerticalAlign.CENTER,
          borders: makeAllBorders(borderSize),
          shading: isBreak ? { fill: 'DCE6F1', type: ShadingType.CLEAR, color: 'auto' } : undefined,
          margins: { top: 45, bottom: 45, left: 65, right: 65 },
          children: cellParagraphs,
        }),
      );
    }
    rows.push(new TableRow({ children: cells }));
  }

  return new Table({
    width: { size: usableWidthTwips, type: WidthType.DXA },
    layout: TableLayoutType.AUTOFIT,
    rows,
  });
}

async function convertHeaderBoxToDocx(
  box: HTMLElement,
  borderSize: number,
  usableWidthTwips: number,
  isLandscape: boolean,
): Promise<Table> {
  const divs = Array.from(box.children) as HTMLElement[];
  const rows: TableRow[] = [];

  for (const div of divs) {
    const img = div.querySelector('img');
    const paragraphs: Paragraph[] = [];
    if (img) {
      const loaded = await loadImageForDocx(img.getAttribute('src') || '', isLandscape ? 660 : 540, 72);
      if (loaded) {
        paragraphs.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 20, after: 20 },
            children: [
              new ImageRun({
                type: loaded.type,
                data: loaded.data,
                transformation: { width: loaded.width, height: loaded.height },
              }),
            ],
          }),
        );
      }
    } else {
      const runs = await buildInlineRuns(
        div,
        { bold: true, italic: false, underline: hasUnderline(div), size: parseFontSizeHalfPoints(div, 21) },
        200,
        60,
      );
      paragraphs.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 25, after: 25, line: 240 },
          children: runs,
        }),
      );
    }

    rows.push(
      new TableRow({
        children: [
          new TableCell({
            width: { size: usableWidthTwips, type: WidthType.DXA },
            borders: makeAllBorders(borderSize),
            margins: { top: 35, bottom: 35, left: 60, right: 60 },
            children: paragraphs,
          }),
        ],
      }),
    );
  }

  return new Table({
    width: { size: usableWidthTwips, type: WidthType.DXA },
    rows,
  });
}

async function convertSignatureFooterToDocx(
  footer: HTMLElement,
  usableWidthTwips: number,
): Promise<Table> {
  const blocks = Array.from(footer.children) as HTMLElement[];
  const colW = Math.round(usableWidthTwips / Math.max(1, blocks.length));
  const cells: TableCell[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const align =
      i === 0 ? AlignmentType.LEFT : i === blocks.length - 1 ? AlignmentType.RIGHT : AlignmentType.CENTER;
    const paras: Paragraph[] = [];
    const img = blk.querySelector('img');
    if (img) {
      const loaded = await loadImageForDocx(img.getAttribute('src') || '', 115, 36);
      if (loaded) {
        paras.push(
          new Paragraph({
            alignment: align,
            spacing: { before: 0, after: 20 },
            children: [
              new ImageRun({
                type: loaded.type,
                data: loaded.data,
                transformation: { width: loaded.width, height: loaded.height },
              }),
            ],
          }),
        );
      }
    } else {
      paras.push(new Paragraph({ spacing: { before: 120, after: 0 } }));
    }

    const spans = Array.from(blk.querySelectorAll('span'));
    if (spans.length > 0) {
      for (const sp of spans) {
        const text = (sp.textContent || '').trim();
        if (!text) continue;
        paras.push(
          new Paragraph({
            alignment: align,
            spacing: { before: 0, after: 10 },
            children: [
              new TextRun({
                text,
                font: 'Times New Roman',
                size: parseFontSizeHalfPoints(sp, 19),
                bold: hasBold(sp) || sp === spans[0],
              }),
            ],
          }),
        );
      }
    } else {
      const text = (blk.textContent || '').trim();
      if (text) {
        paras.push(
          new Paragraph({
            alignment: align,
            spacing: { before: 0, after: 10 },
            children: [new TextRun({ text, font: 'Times New Roman', size: 19, bold: true })],
          }),
        );
      }
    }

    cells.push(
      new TableCell({
        width: { size: colW, type: WidthType.DXA },
        borders: makeEmptyBorders(),
        verticalAlign: VerticalAlign.BOTTOM,
        margins: { top: 200, bottom: 20, left: 40, right: 40 },
        children: paras,
      }),
    );
  }

  return new Table({
    width: { size: usableWidthTwips, type: WidthType.DXA },
    borders: {
      top: makeNoBorder(),
      bottom: makeNoBorder(),
      left: makeNoBorder(),
      right: makeNoBorder(),
      insideHorizontal: makeNoBorder(),
      insideVertical: makeNoBorder(),
    },
    rows: [new TableRow({ children: cells })],
  });
}

async function walkSheetToDocxChildren(
  root: HTMLElement,
  borderSize: number,
  usableWidthTwips: number,
  isLandscape: boolean,
): Promise<Array<Paragraph | Table>> {
  const output: Array<Paragraph | Table> = [];

  for (const child of Array.from(root.children) as HTMLElement[]) {
    if (child.getAttribute('aria-hidden') === 'true') continue;
    if (child.classList?.contains('no-print') || child.tagName === 'BUTTON') continue;
    const cls = typeof child.className === 'string' ? child.className : '';

    if (child.getAttribute('data-iqac-signature-footer') === 'true') {
      output.push(await convertSignatureFooterToDocx(child, usableWidthTwips));
      continue;
    }

    if (cls.includes('iqac-header-box')) {
      output.push(await convertHeaderBoxToDocx(child, borderSize, usableWidthTwips, isLandscape));
      output.push(new Paragraph({ spacing: { before: 0, after: 60 } }));
      continue;
    }

    if (child.tagName === 'TABLE') {
      output.push(await convertHtmlTableToDocx(child as HTMLTableElement, borderSize, usableWidthTwips, isLandscape));
      output.push(new Paragraph({ spacing: { before: 0, after: 70 } }));
      continue;
    }

    if (child.tagName === 'IMG') {
      const loaded = await loadImageForDocx(child.getAttribute('src') || '', isLandscape ? 500 : 280, 72);
      if (loaded) {
        output.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 20, after: 40 },
            children: [
              new ImageRun({
                type: loaded.type,
                data: loaded.data,
                transformation: { width: loaded.width, height: loaded.height },
              }),
            ],
          }),
        );
      }
      continue;
    }

    // If wrapper contains nested tables, header boxes, images, or signature footers, recurse cleanly
    if (
      child.querySelector(
        'table, .iqac-header-box, [data-iqac-signature-footer="true"]',
      )
    ) {
      const nested = await walkSheetToDocxChildren(child, borderSize, usableWidthTwips, isLandscape);
      output.push(...nested);
      continue;
    }

    // Simple leaf block (headings, department banner, feedback lines, standalone logo div)
    const leafImg = child.querySelector('img');
    if (leafImg && !(child.textContent || '').trim()) {
      const loaded = await loadImageForDocx(leafImg.getAttribute('src') || '', isLandscape ? 520 : 240, 72);
      if (loaded) {
        output.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 20, after: 30 },
            children: [
              new ImageRun({
                type: loaded.type,
                data: loaded.data,
                transformation: { width: loaded.width, height: loaded.height },
              }),
            ],
          }),
        );
      }
      continue;
    }

    // Multi-line direct child paragraphs
    const hasChildBlocks = Array.from(child.children).some(
      (c) => ['DIV', 'P', 'LI', 'H1', 'H2', 'H3', 'H4'].includes(c.tagName),
    );
    if (hasChildBlocks) {
      const nested = await walkSheetToDocxChildren(child, borderSize, usableWidthTwips, isLandscape);
      output.push(...nested);
      continue;
    }

    const runs = await buildInlineRuns(
      child,
      {
        bold: hasBold(child),
        italic: hasItalic(child),
        underline: hasUnderline(child),
        size: parseFontSizeHalfPoints(child, 20),
      },
      isLandscape ? 520 : 240,
      70,
    );
    if (runs.length > 0) {
      output.push(
        new Paragraph({
          alignment: getAlignment(child),
          spacing: { before: 20, after: 35, line: 240 },
          children: runs,
        }),
      );
    }
  }

  return output;
}

export async function downloadContainerAsWord(
  container: HTMLElement | null,
  filename: string,
  defaultOrientation: 'portrait' | 'landscape' = 'portrait',
): Promise<boolean> {
  if (!container) return false;

  const isStandard = Boolean(
    container.classList.contains('iqac-standard-lines') || container.querySelector('.iqac-standard-lines'),
  );
  const borderSize = isStandard ? 4 : 10; // 0.5pt thin vs 1.25pt bold crisp Word lines

  const rawSheets = Array.from(
    container.querySelectorAll<HTMLElement>('.iqac-sheet-portrait, .iqac-sheet-landscape'),
  );
  const sheets = rawSheets.length > 0 ? rawSheets : [container];

  const sections = [];

  for (let i = 0; i < sheets.length; i++) {
    const sheet = sheets[i];
    const isLandscape =
      sheet.classList.contains('iqac-sheet-landscape') ||
      (rawSheets.length === 0 && defaultOrientation === 'landscape');

    const pageW = isLandscape ? A4_PORTRAIT_H_TWIPS : A4_PORTRAIT_W_TWIPS;
    const pageH = isLandscape ? A4_PORTRAIT_W_TWIPS : A4_PORTRAIT_H_TWIPS;
    const usableW = pageW - MARGIN_TWIPS * 2;

    const children = await walkSheetToDocxChildren(sheet, borderSize, usableW, isLandscape);

    sections.push({
      properties: {
        type: i === 0 ? undefined : SectionType.NEXT_PAGE,
        page: {
          size: {
            width: A4_PORTRAIT_W_TWIPS,
            height: A4_PORTRAIT_H_TWIPS,
            orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
          },
          margin: {
            top: MARGIN_TWIPS,
            bottom: MARGIN_TWIPS,
            left: MARGIN_TWIPS,
            right: MARGIN_TWIPS,
          },
          borders: {
            pageBorderTop: { style: BorderStyle.DOUBLE, size: isStandard ? 6 : 12, space: 12, color: '000000' },
            pageBorderBottom: { style: BorderStyle.DOUBLE, size: isStandard ? 6 : 12, space: 12, color: '000000' },
            pageBorderLeft: { style: BorderStyle.DOUBLE, size: isStandard ? 6 : 12, space: 12, color: '000000' },
            pageBorderRight: { style: BorderStyle.DOUBLE, size: isStandard ? 6 : 12, space: 12, color: '000000' },
          },
        },
      },
      children:
        children.length > 0
          ? children
          : [new Paragraph({ children: [new TextRun({ text: ' ', font: 'Times New Roman' })] })],
    });
  }

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: 'Times New Roman',
            size: 19,
            color: '000000',
          },
          paragraph: {
            spacing: { before: 0, after: 0, line: 240 },
          },
        },
      },
    },
    sections,
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = filename.replace(/[^\w.\- ()]/g, '_').replace(/\.(doc|docx)$/i, '');
  a.href = url;
  a.download = `${safeName}.docx`;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
  return true;
}

export function downloadMonitorSummaryWord(container: HTMLElement | null, courseCode: string): Promise<boolean> {
  return downloadContainerAsWord(container, `${courseCode}_Student_Understanding_Summary`, 'landscape');
}

export function downloadAssessmentMatrixWord(container: HTMLElement | null, courseCode: string): Promise<boolean> {
  return downloadContainerAsWord(container, `${courseCode}_Assessment_Blueprint_Matrix`, 'portrait');
}

