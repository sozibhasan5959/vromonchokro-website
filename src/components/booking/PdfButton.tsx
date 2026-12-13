'use client';
import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';

/**
 * Saves the A4 sheets on the page (`.inv-sheet` inside `selector`) as a real PDF file.
 * Each sheet is drawn as an image in the browser, so Bengali text looks exactly as on screen.
 * Sheets taller than one page continue on the next page.
 */
export function PdfButton({ label, busyLabel, fileName, selector = '.print-area', className, errorText }: { label: string; busyLabel?: string; fileName: string; selector?: string; className?: string; errorText?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function save() {
    setBusy(true); setErr('');
    const root = document.querySelector<HTMLElement>(selector);
    const hidden = root ? getComputedStyle(root).display === 'none' : false;
    try {
      if (!root) throw new Error('nothing to save');
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas-pro'), import('jspdf')]);
      await document.fonts?.ready;
      if (hidden) { root.style.setProperty('display', 'block', 'important'); root.style.position = 'absolute'; root.style.left = '-10000px'; root.style.top = '0'; }
      const sheets = Array.from(root.querySelectorAll<HTMLElement>('.inv-sheet'));
      if (!sheets.length) throw new Error('nothing to save');
      let pdf: InstanceType<typeof jsPDF> | null = null;
      for (const sheet of sheets) {
        const canvas = await html2canvas(sheet, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, windowWidth: sheet.scrollWidth });
        const wMm = sheet.offsetWidth * 25.4 / 96;
        const ratio = canvas.height / canvas.width;
        const fullHmm = wMm * ratio;
        // Page height from the sheet's own paper size (min-height), so A4/A5/Letter all work.
        const minH = parseFloat(getComputedStyle(sheet).minHeight) * 25.4 / 96 || wMm * 1.414;
        const pageH = minH;
        const orientation = 'portrait';
        if (!pdf) pdf = new jsPDF({ unit: 'mm', format: [wMm, pageH], orientation, compress: true });
        else pdf.addPage([wMm, pageH], orientation);
        if (fullHmm <= pageH + 0.5) {
          pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, wMm, fullHmm);
        } else {
          // Long sheet: cut the image into page-sized slices.
          const slicePx = Math.floor(canvas.width * (pageH / wMm));
          for (let y = 0, first = true; y < canvas.height; y += slicePx, first = false) {
            const part = document.createElement('canvas');
            part.width = canvas.width; part.height = Math.min(slicePx, canvas.height - y);
            part.getContext('2d')!.drawImage(canvas, 0, y, canvas.width, part.height, 0, 0, canvas.width, part.height);
            if (!first) pdf.addPage([wMm, pageH], orientation);
            pdf.addImage(part.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, wMm, wMm * (part.height / canvas.width));
          }
        }
      }
      pdf!.save(fileName);
    } catch {
      setErr(errorText || 'PDF could not be created here. Use Print and choose "Save as PDF".');
    } finally {
      if (hidden && root) { root.style.removeProperty('display'); root.style.position = ''; root.style.left = ''; root.style.top = ''; }
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex flex-col">
      <button type="button" onClick={save} disabled={busy} data-testid="pdf-button"
        className={className || 'inline-flex items-center gap-2 rounded-md bg-forest-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-900 disabled:opacity-60'}>
        {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <FileDown aria-hidden className="size-4" />}{busy ? busyLabel || label : label}
      </button>
      {err ? <span role="alert" className="mt-1 text-xs text-ember-700">{err}</span> : null}
    </span>
  );
}
