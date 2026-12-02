import { PDFDocument, StandardFonts, rgb, type PDFImage } from 'pdf-lib';
import { fullName, formatAddress, usDate, type Profile } from '../profile';
import { GEORGIA_RULES } from '../rules/ga';
import { fillForm, sanitize, wrap } from './fill';
import { FORM_MAPS } from './maps';
import type { SignatureImage } from './types';

const TEAL = rgb(0.17, 0.42, 0.42);
const CHARCOAL = rgb(0.16, 0.18, 0.2);
const MUTED = rgb(0.42, 0.44, 0.47);
const BORDER = rgb(0.84, 0.82, 0.78);

export interface PacketItem {
  name: string;
  bytes: Uint8Array;
  mime: string;
}

export interface MergeResult {
  bytes: Uint8Array;
  warnings: string[];
}

export async function loadTemplate(templatePath: string): Promise<ArrayBuffer> {
  const res = await fetch(`./${templatePath.replace(/^\/+/, '')}`);
  if (!res.ok) throw new Error(`Could not load form template (${templatePath})`);
  return res.arrayBuffer();
}

export async function buildFilledForm(
  formId: string,
  profile: Profile,
  options: { signDate: string; parentSignature: SignatureImage | null; draftDoctorSections: boolean },
): Promise<Uint8Array> {
  const entry = GEORGIA_RULES.forms.find((f) => f.id === formId);
  const map = FORM_MAPS[formId];
  if (!entry?.templatePath || !map) throw new Error(`Unknown form: ${formId}`);
  const tpl = await loadTemplate(entry.templatePath);
  return fillForm(tpl, map, { profile, ...options });
}

/** Generate a clean, respectful cover letter to the child's pediatrician. */
export async function buildDoctorCoverLetter(profile: Profile, todayStr: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  let y = 735;
  const left = 54;
  const maxW = 504;

  page.drawText(sanitize('Georgia TEFRA / Katie Beckett Medicaid - Physician Packet'), {
    x: left,
    y,
    size: 15,
    font: bold,
    color: TEAL,
  });
  y -= 18;
  page.drawText(sanitize(`Prepared ${todayStr}`), { x: left, y, size: 9.5, font, color: MUTED });
  y -= 10;
  page.drawLine({ start: { x: left, y }, end: { x: 558, y }, thickness: 1, color: BORDER });
  y -= 24;

  const drawPara = (text: string, opts?: { bold?: boolean; size?: number; gap?: number }) => {
    const f = opts?.bold ? bold : font;
    const sz = opts?.size ?? 10.5;
    for (const line of wrap(sanitize(text), f, sz, maxW)) {
      page.drawText(line, { x: left, y, size: sz, font: f, color: CHARCOAL });
      y -= sz * 1.4;
    }
    y -= opts?.gap ?? 8;
  };

  drawPara(`Dear ${profile.physician.name || "Doctor's Office"},`, { bold: true });
  drawPara(
    `Thank you so much for caring for ${fullName(profile.child) || 'our child'} (DOB: ${usDate(profile.child.dob) || '___________'}). We are applying for Georgia's TEFRA / Katie Beckett Medicaid program, which helps children with complex medical or developmental needs receive care safely at home.`,
  );
  drawPara(
    'To save your team time, we have pre-filled the basic details on the attached official Georgia Medicaid forms as a draft for your review. Please feel free to adjust anything in the physician sections before signing.',
  );

  y -= 4;
  drawPara('Included in this packet:', { bold: true, gap: 4 });
  const items = [
    '1. Pediatric DMA-6(A) — Section A is completed and signed by us. Please review and complete Sections B & C, and sign Items 25 and 43.',
    '2. Medical Necessity / Level of Care Statement (DMA-706) — Please review the summary and sign on the Physician’s Signature line.',
    '3. Cost-Effectiveness Form (DMA-704) — Please review/update the estimated monthly in-home Medicaid costs and sign.',
  ];
  for (const item of items) {
    drawPara(item, { size: 10, gap: 5 });
  }

  y -= 4;
  const boxTop = y + 6;
  const boxH = 104;
  page.drawRectangle({
    x: left,
    y: boxTop - boxH,
    width: maxW,
    height: boxH,
    color: rgb(0.98, 0.96, 0.92),
    borderColor: TEAL,
    borderWidth: 1,
  });
  y = boxTop - 18;
  page.drawText(sanitize('Two Georgia Medicaid rules that prevent automatic rejections:'), {
    x: left + 12,
    y,
    size: 10,
    font: bold,
    color: TEAL,
  });
  y -= 16;
  for (const tip of [
    '- Original signatures only: Alliant Health Solutions rejects signature stamps on DMA-6A (Items 25 and 43).',
    '- Every item on DMA-6A must be answered (writing "N/A" is fine; blank boxes can trigger a technical denial).',
    '- 90-day clock: The DMA-6A is only valid for 90 days from the date you sign it. Please date it the day you sign.',
  ]) {
    for (const ln of wrap(sanitize(tip), font, 9.5, maxW - 24)) {
      page.drawText(ln, { x: left + 12, y, size: 9.5, font, color: CHARCOAL });
      y -= 13;
    }
  }
  y = boxTop - boxH - 22;

  drawPara('How to return the signed forms to us:', { bold: true, gap: 4 });
  drawPara(
    `Parent / Guardian: ${fullName(profile.applicant) || '___________'}   |   Phone: ${profile.applicant.phone || '___________'}   |   Email: ${profile.applicant.email || '___________'}`,
    { size: 10 },
  );
  drawPara('We are happy to pick up the signed originals in person or receive them through your patient portal. Thank you again for your partnership and support!');

  doc.setTitle('Doctor Packet Cover Letter - Georgia Katie Beckett');
  return doc.save();
}

/** Generate a clean "Day in the Life" parent letter PDF. */
export async function buildDayInTheLifePdf(profile: Profile, todayStr: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([612, 792]);
  const left = 58;
  const maxW = 496;
  let y = 730;

  for (const titleLn of wrap(sanitize(`A Day in the Life of ${fullName(profile.child) || 'Our Child'}`), bold, 15, maxW)) {
    page.drawText(titleLn, { x: left, y, size: 15, font: bold, color: TEAL });
    y -= 20;
  }
  page.drawText(
    sanitize(
      `Parent Supporting Statement for Georgia TEFRA / Katie Beckett Application  |  DOB: ${usDate(profile.child.dob) || '-'}  |  ${todayStr}`,
    ),
    { x: left, y, size: 9, font, color: MUTED },
  );
  y -= 10;
  page.drawLine({ start: { x: left, y }, end: { x: 554, y }, thickness: 1, color: BORDER });
  y -= 24;

  const paragraphs = (profile.health.dayInTheLife || '').split(/\n+/).map((p) => p.trim()).filter(Boolean);
  for (const para of paragraphs) {
    for (const line of wrap(sanitize(para), font, 10.5, maxW)) {
      if (y < 72) {
        page = doc.addPage([612, 792]);
        y = 735;
      }
      page.drawText(line, { x: left, y, size: 10.5, font, color: CHARCOAL });
      y -= 15.5;
    }
    y -= 9;
  }

  // Skip adding an automatic sign-off if the parent's letter already includes one near the end
  const tail = (profile.health.dayInTheLife || '').slice(-450);
  const hasClosing = /\b(sincerely|respectfully|warmly|cordially|best regards|thank you for your time)\s*,/i.test(tail);
  if (!hasClosing) {
    if (y < 95) {
      page = doc.addPage([612, 792]);
      y = 735;
    }
    y -= 10;
    page.drawText('Sincerely,', { x: left, y, size: 10.5, font, color: CHARCOAL });
    y -= 20;
    page.drawText(sanitize(fullName(profile.applicant) || 'Parent / Guardian'), {
      x: left,
      y,
      size: 11,
      font: bold,
      color: CHARCOAL,
    });
    y -= 15;
    page.drawText(
      sanitize([formatPhone(profile.applicant.phone), profile.applicant.email].filter(Boolean).join('  |  ')),
      { x: left, y, size: 9.5, font, color: MUTED },
    );
  }

  doc.setTitle('Day in the Life Statement');
  return doc.save();
}

function formatPhone(raw: string): string {
  const d = (raw ?? '').replace(/\D/g, '');
  if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
  return (raw ?? '').trim();
}

function normalizeBytes(raw: Uint8Array | ArrayBuffer | ArrayLike<number>): Uint8Array {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  return new Uint8Array(raw);
}

/** Detect true file format from magic bytes first (Android file pickers often omit or mislabel MIME types). */
export function detectFileFormat(bytes: Uint8Array, mime: string, name = ''): 'pdf' | 'png' | 'jpeg' | 'image' | 'unknown' {
  // Check first 16 bytes for %PDF- (some PDFs have leading whitespace/BOM)
  const head = bytes.subarray(0, Math.min(bytes.length, 32));
  const headAscii = String.fromCharCode(...head);
  if (headAscii.includes('%PDF-')) return 'pdf';
  if (bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (mime === 'application/pdf' || name.toLowerCase().endsWith('.pdf')) return 'pdf';
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|heic|heif|gif|bmp)$/i.test(name)) return 'image';
  return 'unknown';
}

/** Decode any browser-supported image into a clean, print-sharp JPEG (max 1650px) to keep mobile RAM low. */
async function rasterizeImageForPdf(bytes: Uint8Array, mime: string): Promise<{ bytes: Uint8Array; kind: 'jpeg' | 'png' } | null> {
  if (typeof document === 'undefined') return null;
  const maxDim = 1650;
  const blob = new Blob([bytes as BlobPart], { type: mime || 'application/octet-stream' });

  const drawToCanvas = (src: CanvasImageSource, w: number, h: number) => {
    const scale = Math.min(1, maxDim / Math.max(w, h, 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
    return canvas;
  };

  let canvas: HTMLCanvasElement | null = null;
  try {
    if (typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(blob);
      try {
        canvas = drawToCanvas(bmp, bmp.width, bmp.height);
      } finally {
        bmp.close?.();
      }
    }
  } catch {
    canvas = null;
  }

  if (!canvas && typeof Image !== 'undefined' && typeof URL !== 'undefined') {
    const url = URL.createObjectURL(blob);
    try {
      const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = url;
      });
      canvas = drawToCanvas(imgEl, imgEl.naturalWidth || imgEl.width, imgEl.naturalHeight || imgEl.height);
    } catch {
      canvas = null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  if (!canvas) return null;
  try {
    const jpegBlob = await new Promise<Blob | null>((res) => canvas!.toBlob(res, 'image/jpeg', 0.85));
    if (jpegBlob) return { bytes: new Uint8Array(await jpegBlob.arrayBuffer()), kind: 'jpeg' };
    const pngBlob = await new Promise<Blob | null>((res) => canvas!.toBlob(res, 'image/png'));
    if (pngBlob) return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), kind: 'png' };
    return null;
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Fallback for encrypted / owner-locked / non-standard PDFs (very common for hospital MyChart,
 * school IEPs, and psychological evaluations): render pages via pdfjs-dist into crisp JPEG pages.
 */
async function renderPdfViaPdfJs(
  bytes: Uint8Array,
  merged: PDFDocument,
  itemName: string,
  onProgress?: (msg: string) => void,
): Promise<number> {
  if (typeof document === 'undefined') {
    throw new Error('Encrypted/protected PDF requires browser renderer.');
  }
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: bytes.slice() });
  const pdf = await task.promise;
  let added = 0;
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(`Rendering protected PDF "${itemName}" (page ${i} of ${pdf.numPages})...`);
      const page = await pdf.getPage(i);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(2, 1650 / Math.max(baseVp.width, baseVp.height, 1));
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vp.width));
      canvas.height = Math.max(1, Math.round(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;
      try {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.85));
        if (!blob) continue;
        const jpgBytes = new Uint8Array(await blob.arrayBuffer());
        const img = await merged.embedJpg(jpgBytes);
        const outPage = merged.addPage([baseVp.width, baseVp.height]);
        outPage.drawImage(img, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
        added++;
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    }
  } finally {
    await pdf.destroy?.();
  }
  if (added === 0) throw new Error('No pages could be rendered from PDF.');
  return added;
}

async function appendPlaceholderPage(merged: PDFDocument, itemName: string, reason: string) {
  const page = merged.addPage([612, 792]);
  const font = await merged.embedFont(StandardFonts.Helvetica);
  const bold = await merged.embedFont(StandardFonts.HelveticaBold);
  const left = 54;
  const maxW = 504;
  let y = 720;
  page.drawText(sanitize('Attachment Note - File Could Not Be Auto-Merged'), {
    x: left,
    y,
    size: 14,
    font: bold,
    color: TEAL,
  });
  y -= 24;
  for (const ln of wrap(sanitize(`File: ${itemName}`), bold, 11, maxW)) {
    page.drawText(ln, { x: left, y, size: 11, font: bold, color: CHARCOAL });
    y -= 16;
  }
  y -= 10;
  for (const ln of wrap(
    sanitize(
      `This file could not be automatically combined into the single PDF (${reason}). Please print or attach "${itemName}" right behind this page when mailing, faxing, or uploading your application.`,
    ),
    font,
    10.5,
    maxW,
  )) {
    page.drawText(ln, { x: left, y, size: 10.5, font, color: CHARCOAL });
    y -= 15;
  }
}

/**
 * Merge PDFs and photos into one clean PDF document.
 * Handles encrypted/owner-locked hospital & school PDFs (via pdfjs-dist fallback),
 * mislabeled Android photos (via magic-byte sniffing + canvas conversion), and huge camera
 * photos (auto-downsampled to crisp print resolution) without crashing the packet.
 */
export async function mergePacketItems(
  items: PacketItem[],
  onProgress?: (msg: string) => void,
): Promise<MergeResult> {
  const merged = await PDFDocument.create();
  const warnings: string[] = [];

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const bytes = normalizeBytes(item.bytes);
    if (!bytes.length) {
      warnings.push(`Skipped empty file "${item.name}".`);
      continue;
    }
    onProgress?.(`Adding ${item.name} (${idx + 1} of ${items.length})...`);
    const fmt = detectFileFormat(bytes, item.mime, item.name);

    if (fmt === 'pdf') {
      let copied = false;
      try {
        const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
        // pdf-lib cannot decrypt encrypted content streams (copyPages yields corrupt/blank pages),
        // so route encrypted PDFs straight to the pdfjs-dist renderer instead.
        if (!src.isEncrypted) {
          const pages = await merged.copyPages(src, src.getPageIndices());
          pages.forEach((p) => merged.addPage(p));
          copied = true;
        }
      } catch {
        copied = false;
      }

      if (!copied) {
        try {
          await renderPdfViaPdfJs(bytes, merged, item.name, onProgress);
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'protected or unsupported PDF';
          warnings.push(`"${item.name}" could not be auto-merged (${msg}) — added a placeholder sheet so you can attach it separately.`);
          await appendPlaceholderPage(merged, item.name, msg);
        }
      }
      continue;
    }

    if (fmt === 'png' || fmt === 'jpeg' || fmt === 'image') {
      let img: PDFImage | null = null;
      const shouldDownsample = bytes.byteLength > 2 * 1024 * 1024;
      if (!shouldDownsample && fmt === 'png') {
        try {
          img = await merged.embedPng(bytes);
        } catch {
          img = null;
        }
      } else if (!shouldDownsample && fmt === 'jpeg') {
        try {
          img = await merged.embedJpg(bytes);
        } catch {
          img = null;
        }
      }

      if (!img) {
        const converted = await rasterizeImageForPdf(bytes, item.mime);
        if (converted) {
          try {
            img =
              converted.kind === 'jpeg'
                ? await merged.embedJpg(converted.bytes)
                : await merged.embedPng(converted.bytes);
          } catch {
            img = null;
          }
        }
      }

      // Final fallback if canvas wasn't available (e.g. non-browser test env) on a >2MB valid PNG/JPG
      if (!img && fmt === 'png') {
        try {
          img = await merged.embedPng(bytes);
        } catch {
          img = null;
        }
      } else if (!img && fmt === 'jpeg') {
        try {
          img = await merged.embedJpg(bytes);
        } catch {
          img = null;
        }
      }

      if (img) {
        const page = merged.addPage([612, 792]);
        const margin = 36;
        const scale = Math.min((612 - margin * 2) / img.width, (792 - margin * 2) / img.height, 1);
        const w = img.width * scale;
        const h = img.height * scale;
        page.drawImage(img, { x: (612 - w) / 2, y: (792 - h) / 2, width: w, height: h });
      } else {
        warnings.push(`"${item.name}" could not be decoded as an image — added a placeholder sheet so you can attach it separately.`);
        await appendPlaceholderPage(merged, item.name, 'unsupported image format');
      }
      continue;
    }

    warnings.push(`"${item.name}" is not a PDF or photo — added a placeholder sheet so you can attach it separately.`);
    await appendPlaceholderPage(merged, item.name, 'unsupported file type');
  }

  onProgress?.('Finalizing PDF packet...');
  const outBytes = await merged.save();
  return { bytes: outBytes, warnings };
}

/** Merge several PDFs (and optionally images) into one clean PDF document. */
export async function mergePdfsAndImages(items: PacketItem[]): Promise<Uint8Array> {
  const { bytes } = await mergePacketItems(items);
  return bytes;
}

/** Build the Doctor's Ready-to-Sign Packet (cover letter + DMA-6A + DMA-706 + DMA-704). */
export async function buildDoctorPacket(
  profile: Profile,
  options: {
    signDate: string;
    parentSignature: SignatureImage | null;
    draftDoctorSections: boolean;
    approvedForms: Record<string, boolean>;
    onProgress?: (msg: string) => void;
  },
): Promise<Uint8Array> {
  options.onProgress?.('Creating pediatrician cover letter...');
  const cover = await buildDoctorCoverLetter(profile, options.signDate);
  const parts: PacketItem[] = [{ name: 'Cover Letter', bytes: cover, mime: 'application/pdf' }];
  for (const id of ['dma-6a', 'dma-706', 'dma-704']) {
    options.onProgress?.(`Filling ${id.toUpperCase()}...`);
    const bytes = await buildFilledForm(id, profile, {
      signDate: options.signDate,
      parentSignature: options.approvedForms[id] ? options.parentSignature : null,
      draftDoctorSections: options.draftDoctorSections,
    });
    parts.push({ name: id.toUpperCase(), bytes, mime: 'application/pdf' });
  }
  const { bytes } = await mergePacketItems(parts, options.onProgress);
  return bytes;
}

/** Build a clean submission cover sheet listing every document in the packet. */
export async function buildSubmissionCoverSheet(
  profile: Profile,
  includedLabels: string[],
  todayStr: string,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  let page = doc.addPage([612, 792]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const left = 54;
  const maxW = 504;
  let y = 735;

  page.drawText('Georgia TEFRA / Katie Beckett Medicaid Application Packet', {
    x: left,
    y,
    size: 15,
    font: bold,
    color: TEAL,
  });
  y -= 20;
  page.drawText(sanitize(`Prepared ${todayStr}`), { x: left, y, size: 9.5, font, color: MUTED });
  y -= 10;
  page.drawLine({ start: { x: left, y }, end: { x: 558, y }, thickness: 1, color: BORDER });
  y -= 24;

  const lines = [
    ['Applicant (Child):', `${fullName(profile.child) || '-'}   (DOB: ${usDate(profile.child.dob) || '-'})`],
    ['Parent / Guardian:', `${fullName(profile.applicant) || '-'}   |   ${formatPhone(profile.applicant.phone) || '-'}`],
    ['Address:', `${formatAddress(profile.mailingAddress) || '-'}   (${profile.county ? `${profile.county} County` : 'GA'})`],
    ['Submit To:', `${GEORGIA_RULES.submission.teamName}, ${GEORGIA_RULES.submission.addressLines.join(', ')}`],
    ['Fax / Phone:', `Fax: ${GEORGIA_RULES.submission.fax}   |   Phone: ${GEORGIA_RULES.submission.phone}`],
  ];
  for (const [k, v] of lines) {
    page.drawText(k, { x: left, y, size: 10, font: bold, color: CHARCOAL });
    const wrapped = wrap(sanitize(v), font, 10, maxW - 112);
    wrapped.forEach((ln, idx) => {
      page.drawText(ln, { x: left + 112, y: y - idx * 14, size: 10, font, color: CHARCOAL });
    });
    y -= Math.max(1, wrapped.length) * 14 + 5;
  }

  y -= 10;
  page.drawText('Documents Included in This Packet:', { x: left, y, size: 11, font: bold, color: TEAL });
  y -= 18;
  for (const item of includedLabels) {
    const wrapped = wrap(`[X]  ${sanitize(item)}`, font, 10, maxW - 8);
    for (const ln of wrapped) {
      if (y < 72) {
        page = doc.addPage([612, 792]);
        y = 735;
      }
      page.drawText(ln, { x: left + 8, y, size: 10, font, color: CHARCOAL });
      y -= 14.5;
    }
    y -= 2;
  }

  y -= 14;
  for (const ln of wrap(
    'Note: Please confirm receipt by calling the Centralized Katie Beckett Team at 678-248-7449 a few days after mailing or faxing.',
    font,
    9,
    maxW,
  )) {
    if (y < 54) {
      page = doc.addPage([612, 792]);
      y = 735;
    }
    page.drawText(ln, { x: left, y, size: 9, font, color: MUTED });
    y -= 13;
  }
  return doc.save();
}
