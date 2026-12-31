import { toBlob } from 'html-to-image';
import { jsPDF } from 'jspdf';
import type { InvoicePaperSize } from '../types';

let cachedFontEmbedCSS: string | null = null;

async function fetchAsBase64DataUrl(url: string, timeoutMs = 2500): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { mode: 'cors', signal: controller.signal });
    if (!resp.ok) throw new Error('Fetch failed');
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Read error'));
      reader.readAsDataURL(blob);
    });
  } finally {
    clearTimeout(timer);
  }
}

async function getSafeFontEmbedCSS(): Promise<string> {
  if (cachedFontEmbedCSS !== null) return cachedFontEmbedCSS;

  try {
    const fontLinks = Array.from(
      document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href*="fonts.googleapis.com"]')
    );
    if (fontLinks.length === 0) {
      cachedFontEmbedCSS = '';
      return '';
    }

    const cssBlocks: string[] = [];

    for (const link of fontLinks) {
      if (!link.href) continue;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2500);
      let rawCss = '';
      try {
        const resp = await fetch(link.href, { mode: 'cors', signal: controller.signal });
        if (!resp.ok) continue;
        rawCss = await resp.text();
      } catch {
        continue;
      } finally {
        clearTimeout(timer);
      }

      // Parse blocks with optional preceding subset comment like /* latin */ or /* arabic */
      const blockRegex = /(?:\/\*\s*([^*]+?)\s*\*\/\s*)?(@font-face\s*\{[^}]+\})/g;
      const candidateBlocks: string[] = [];
      let match: RegExpExecArray | null;
      while ((match = blockRegex.exec(rawCss)) !== null) {
        const subset = (match[1] || '').toLowerCase();
        const rule = match[2];
        // Keep only latin, arabic, or unlabeled font-face subsets to keep export fast and compact
        if (!subset || subset === 'latin' || subset === 'arabic') {
          candidateBlocks.push(rule);
        }
      }

      const inlinedRules = await Promise.all(
        candidateBlocks.map(async (rule) => {
          const urlMatch = rule.match(/url\(["']?([^"')]+)["']?\)/);
          if (!urlMatch) return '';
          const fontUrl = urlMatch[1];
          if (fontUrl.startsWith('data:')) return rule;
          try {
            const dataUrl = await fetchAsBase64DataUrl(fontUrl, 2500);
            if (!dataUrl) return '';
            return rule.replace(urlMatch[0], `url("${dataUrl}")`);
          } catch {
            return '';
          }
        })
      );

      cssBlocks.push(...inlinedRules.filter(Boolean));
    }

    const combined = cssBlocks.join('\n');
    if (combined) {
      cachedFontEmbedCSS = combined;
    }
    return combined;
  } catch {
    return '';
  }
}

async function inlineOrSanitizeImages(root: HTMLElement): Promise<() => void> {
  const imgs = Array.from(root.querySelectorAll('img'));
  const restores: Array<() => void> = [];

  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') || '';
      if (!src || src.startsWith('data:') || src.startsWith('blob:')) return;

      const origSrc = img.src;
      const origVisibility = img.style.visibility;

      try {
        const dataUrl = await fetchAsBase64DataUrl(src, 3000);
        if (dataUrl) {
          img.src = dataUrl;
          restores.push(() => {
            img.src = origSrc;
          });
        }
      } catch {
        // Hide cross-origin images that block CORS so html-to-image never taints canvas
        img.style.visibility = 'hidden';
        restores.push(() => {
          img.style.visibility = origVisibility;
        });
      }
    })
  );

  return () => {
    restores.forEach((fn) => fn());
  };
}

async function captureRaw(element: HTMLElement): Promise<Blob> {
  const [restore, fontEmbedCSS] = await Promise.all([
    inlineOrSanitizeImages(element),
    getSafeFontEmbedCSS(),
  ]);
  try {
    const blob = await toBlob(element, {
      pixelRatio: 2,
      backgroundColor: '#FFFFFF',
      cacheBust: true,
      fontEmbedCSS,
      skipFonts: fontEmbedCSS.length === 0,
    });
    if (!blob) {
      throw new Error('Could not generate invoice image.');
    }
    return blob;
  } finally {
    restore();
  }
}

const PAGE_PX: Record<string, { width: number; height: number }> = {
  a4: { width: 794, height: 1123 },
  letter: { width: 816, height: 1056 },
  a5: { width: 559, height: 794 },
};

/**
 * Lays the bill out so that it has the exact shape of the paper: short bills are stretched
 * to the full height, long bills get a wider layout (then scaled down) instead of side gaps.
 * `zoom` scales that layout to the real paper width. Call `restore` when finished.
 */
export function fitBillToPage(element: HTMLElement, paperSize: InvoicePaperSize = 'a4') {
  const page = PAGE_PX[paperSize] || PAGE_PX.a4;
  const ratio = page.height / page.width;
  const before = element.getAttribute('style');
  element.classList.add('bill-page');

  let width = paperSize === 'letter' ? 816 : 794;
  const setWidth = () => {
    element.style.width = element.style.minWidth = element.style.maxWidth = `${width}px`;
  };
  setWidth();
  while (element.offsetHeight > width * ratio && width < 1800) {
    width += 16;
    setWidth();
  }
  element.style.minHeight = `${Math.floor(width * ratio) - 4}px`;

  return {
    zoom: page.width / width,
    restore: () => {
      element.classList.remove('bill-page');
      if (before === null) element.removeAttribute('style');
      else element.setAttribute('style', before);
    },
  };
}

/** The bill filling one full page, whatever the screen size. */
export async function captureInvoicePngBlob(
  element: HTMLElement,
  paperSize: InvoicePaperSize = 'a4'
): Promise<Blob> {
  if (element.offsetWidth > 0 && element.offsetWidth < 320) return captureRaw(element); // 80mm roll keeps its own shape
  const { restore } = fitBillToPage(element, paperSize);
  try {
    return await captureRaw(element);
  } finally {
    restore();
  }
}

export async function captureInvoicePdfBlob(
  element: HTMLElement,
  paperSize: InvoicePaperSize = 'a4'
): Promise<Blob> {
  const pngBlob = await (paperSize === 'thermal_80mm' ? captureRaw(element) : captureInvoicePngBlob(element, paperSize));
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image for PDF'));
    reader.readAsDataURL(pngBlob);
  });

  const imgProps = await new Promise<{ width: number; height: number }>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.width, height: image.height });
    image.onerror = () => reject(new Error('Could not measure invoice dimensions'));
    image.src = dataUrl;
  });

  const imgRatio = imgProps.height / imgProps.width;

  if (paperSize === 'thermal_80mm') {
    const rollWidth = 80;
    const hMargin = 2.5;
    const vMargin = 4;
    const usableWidth = rollWidth - hMargin * 2;
    const renderHeight = usableWidth * imgRatio;
    const totalHeight = Math.max(110, Math.ceil(renderHeight + vMargin * 2));

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [rollWidth, totalHeight],
    });
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, rollWidth, totalHeight, 'F');
    pdf.addImage(dataUrl, 'PNG', hMargin, vMargin, usableWidth, renderHeight, undefined, 'FAST');
    return pdf.output('blob');
  }

  const pdfFormat: 'a4' | 'letter' | 'a5' = paperSize === 'letter' ? 'letter' : paperSize === 'a5' ? 'a5' : 'a4';
  const margin = 0; // the A4 picture already has its own margins

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: pdfFormat,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const usableWidth = pageWidth - margin * 2;
  const usableHeight = pageHeight - margin * 2;

  let renderWidth = usableWidth;
  let renderHeight = renderWidth * imgRatio;

  // Paint crisp white page background so PDF looks cohesive
  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, pageWidth, pageHeight, 'F');

  if (renderHeight <= usableHeight) {
    pdf.addImage(dataUrl, 'PNG', margin, margin, renderWidth, renderHeight, undefined, 'FAST');
  } else {
    // Always keep long multi-item invoices cleanly on 1 page with proportional fit
    const scale = usableHeight / renderHeight;
    renderWidth = renderWidth * scale;
    renderHeight = usableHeight;
    const xOffset = (pageWidth - renderWidth) / 2;
    pdf.addImage(dataUrl, 'PNG', xOffset, margin, renderWidth, renderHeight, undefined, 'FAST');
  }

  return pdf.output('blob');
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function tryCopyImageBlobToClipboard(blob: Blob): Promise<boolean> {
  try {
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard &&
      typeof ClipboardItem !== 'undefined'
    ) {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export async function tryNativeFileShare(
  file: File,
  title: string,
  text: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'unsupported';
  }
  try {
    if (typeof navigator.canShare === 'function' && !navigator.canShare({ files: [file] })) {
      return 'unsupported';
    }
    await navigator.share({
      files: [file],
      title,
      text,
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

export async function tryNativeBrowserPrint(): Promise<boolean> {
  if (typeof window === 'undefined' || typeof window.print !== 'function') {
    return false;
  }

  let printEventFired = false;
  const markTriggered = () => {
    printEventFired = true;
  };

  window.addEventListener('beforeprint', markTriggered, { once: true });
  window.addEventListener('afterprint', markTriggered, { once: true });
  window.addEventListener('blur', markTriggered, { once: true });

  const startedAt = Date.now();
  try {
    window.print();
  } catch {
    window.removeEventListener('beforeprint', markTriggered);
    window.removeEventListener('afterprint', markTriggered);
    window.removeEventListener('blur', markTriggered);
    return false;
  }

  const elapsed = Date.now() - startedAt;
  if (!printEventFired && elapsed < 100) {
    // Allow brief window for async print dialogs (e.g., Firefox / mobile) before concluding print was blocked
    await new Promise((resolve) => setTimeout(resolve, 180));
  }

  window.removeEventListener('beforeprint', markTriggered);
  window.removeEventListener('afterprint', markTriggered);
  window.removeEventListener('blur', markTriggered);

  return printEventFired || elapsed >= 100;
}
