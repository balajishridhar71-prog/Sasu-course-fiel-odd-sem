// Direct client-side PDF download using html2canvas-pro (Tailwind v4 oklch-safe) + jsPDF.
// Produces crisp A4 Portrait / A4 Landscape PDFs that download immediately even inside sandboxed iframes.

import html2canvas from 'html2canvas-pro';
import { jsPDF } from 'jspdf';

async function waitForImages(root: HTMLElement): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
        setTimeout(done, 2000);
      });
    }),
  );
}

export async function downloadContainerAsPdf(
  container: HTMLElement | null,
  filename: string,
  defaultOrientation: 'portrait' | 'landscape' = 'portrait',
): Promise<boolean> {
  if (!container) return false;

  const rawSheets = Array.from(
    container.querySelectorAll<HTMLElement>('.iqac-sheet-portrait, .iqac-sheet-landscape'),
  );
  const targets = rawSheets.length > 0 ? rawSheets : [container];

  const firstIsLandscape =
    targets[0].classList.contains('iqac-sheet-landscape') ||
    (rawSheets.length === 0 && defaultOrientation === 'landscape');

  const pdf = new jsPDF({
    orientation: firstIsLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  // Render sheets inside a clean visible offscreen host with zero box-shadow and exact A4 width
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-12000px';
  host.style.top = '0';
  host.style.background = '#ffffff';
  host.style.zIndex = '-1';
  host.style.pointerEvents = 'none';
  document.body.appendChild(host);

  const isStandardLines = Boolean(
    container.classList.contains('iqac-standard-lines') ||
      container.querySelector('.iqac-standard-lines'),
  );
  if (isStandardLines) {
    host.classList.add('iqac-standard-lines');
  }

  let addedPages = 0;

  try {
    for (const sheet of targets) {
      const isLandscape =
        sheet.classList.contains('iqac-sheet-landscape') ||
        (rawSheets.length === 0 && defaultOrientation === 'landscape');

      const pageW = isLandscape ? 297 : 210;
      const pageH = isLandscape ? 210 : 297;
      const marginMm = 4;
      const usableW = pageW - marginMm * 2;
      const usableH = pageH - marginMm * 2;

      const clone = sheet.cloneNode(true) as HTMLElement;
      clone.style.boxShadow = 'none';
      clone.style.margin = '0';
      clone.style.width = isLandscape ? '297mm' : '210mm';
      clone.style.minHeight = 'auto';
      clone.style.background = '#ffffff';
      host.innerHTML = '';
      host.appendChild(clone);

      await waitForImages(clone);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      const canvas = await html2canvas(clone, {
        scale: 2,
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: clone.scrollWidth || (isLandscape ? 1123 : 794),
      });

      const imgW = canvas.width;
      const imgH = canvas.height;
      const mmPerPx = usableW / imgW;
      const totalHeightMm = imgH * mmPerPx;

      // If sheet fits comfortably on 1 page (allow tiny 2% overflow scaling), scale cleanly onto 1 crisp page
      if (totalHeightMm <= usableH * 1.08) {
        if (addedPages > 0) {
          pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
        }
        const fitScale = Math.min(usableW / imgW, usableH / imgH);
        const drawW = imgW * fitScale;
        const drawH = imgH * fitScale;
        const offsetX = (pageW - drawW) / 2;
        const imgData = canvas.toDataURL('image/jpeg', 0.94);
        pdf.addImage(imgData, 'JPEG', offsetX, marginMm, drawW, drawH, undefined, 'FAST');
        addedPages++;
      } else {
        // Multi-page sheet (e.g. 45-row Lesson Plan or large Nominal Roll): slice cleanly into A4 pages
        const sliceHeightPx = Math.floor(usableH / mmPerPx);
        let yPx = 0;
        while (yPx < imgH) {
          const chunkH = Math.min(sliceHeightPx, imgH - yPx);
          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = imgW;
          sliceCanvas.height = chunkH;
          const ctx = sliceCanvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, imgW, chunkH);
            ctx.drawImage(canvas, 0, yPx, imgW, chunkH, 0, 0, imgW, chunkH);
            if (addedPages > 0) {
              pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
            }
            const drawH = chunkH * mmPerPx;
            pdf.addImage(
              sliceCanvas.toDataURL('image/jpeg', 0.94),
              'JPEG',
              marginMm,
              marginMm,
              usableW,
              drawH,
              undefined,
              'FAST',
            );
            addedPages++;
          }
          yPx += chunkH;
        }
      }
    }

    const safeName = filename.replace(/[^\w.\- ()]/g, '_').replace(/\.pdf$/i, '');
    pdf.save(`${safeName}.pdf`);
    return true;
  } finally {
    host.remove();
  }
}

export function downloadMonitorSummaryPdf(container: HTMLElement | null, courseCode: string): Promise<boolean> {
  return downloadContainerAsPdf(container, `${courseCode}_Student_Understanding_Summary`, 'landscape');
}

export function downloadAssessmentMatrixPdf(container: HTMLElement | null, courseCode: string): Promise<boolean> {
  return downloadContainerAsPdf(container, `${courseCode}_Assessment_Blueprint_Matrix`, 'portrait');
}

