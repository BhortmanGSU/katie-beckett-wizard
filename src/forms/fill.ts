import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { fullName, usDate } from '../profile';
import type { ContinuationItem, FieldSpec, FillContext, FormMap } from './types';

const INK = rgb(0.05, 0.1, 0.35); // calm "pen blue" so filled-in answers are easy to spot
const TEAL = rgb(0.17, 0.42, 0.42);
const CHARCOAL = rgb(0.16, 0.18, 0.2);
const MUTED = rgb(0.42, 0.44, 0.47);
const BORDER = rgb(0.84, 0.82, 0.78);

/** Replace characters the standard PDF fonts cannot encode. */
export function sanitize(s: string): string {
  return (s ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

/** Break a single overlong token (e.g. slash/comma-joined words with no spaces) so it never exceeds maxWidth. */
function splitLongToken(token: string, font: PDFFont, size: number, maxWidth: number): string[] {
  if (font.widthOfTextAtSize(token, size) <= maxWidth) return [token];
  const chunks: string[] = [];
  let cur = '';
  for (const ch of token) {
    if (cur && font.widthOfTextAtSize(cur + ch, size) > maxWidth) {
      chunks.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/**
 * Word-wrap text into lines where line 0 may have a different maxWidth than subsequent lines.
 * Never produces a line wider than its allowed width.
 */
export function wrap(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
  firstLineWidth: number = maxWidth,
): string[] {
  const rawWords = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  const limitFor = (idx: number) => (idx === 0 ? firstLineWidth : maxWidth);

  for (const rawWord of rawWords) {
    const curLimit = limitFor(lines.length);
    const pieces = splitLongToken(rawWord, font, size, Math.min(curLimit, maxWidth));
    for (const w of pieces) {
      const lim = limitFor(lines.length);
      const test = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) <= lim) {
        line = test;
      } else {
        if (line) lines.push(line);
        line = w;
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

function truncateWithSuffix(text: string, suffix: string, font: PDFFont, size: number, maxWidth: number): string {
  const chosen = font.widthOfTextAtSize(suffix, size) < maxWidth - 10 ? suffix : '...';
  let out = text.trimEnd();
  while (out.length > 0 && font.widthOfTextAtSize(out + chosen, size) > maxWidth) {
    out = out.slice(0, -1).trimEnd();
  }
  return out ? out + chosen : chosen;
}

function overflowSuffix(hasOverflowSheet: boolean, limitWidth: number): string {
  if (!hasOverflowSheet) return '...';
  return limitWidth >= 135 ? '... (see attached)' : '... (cont.)';
}

/**
 * Draw text strictly inside its allowed width & line count.
 * Returns `true` if the text had to be truncated (so caller can append a Continuation Sheet).
 */
function drawText(page: PDFPage, font: PDFFont, f: Extract<FieldSpec, { kind: 'text' }>, raw: string): boolean {
  const text = sanitize(raw).trim();
  if (!text) return false;
  let size = f.size ?? 9;
  const minSize = f.minSize ?? (f.overflowTitle ? 7.25 : 5.5);
  const maxLines = f.maxLines ?? 1;
  const x0 = f.firstLineX ?? f.x;
  const w0 = f.firstLineWidth ?? f.maxWidth ?? 400;
  const wRest = f.maxWidth ?? 400;

  if (maxLines <= 1) {
    if (f.maxWidth) {
      while (size > minSize && font.widthOfTextAtSize(text, size) > w0) size -= 0.25;
    }
    const overflowed = Boolean(f.maxWidth && font.widthOfTextAtSize(text, size) > w0);
    const suffix = overflowSuffix(Boolean(f.overflowTitle), w0);
    const out = overflowed && f.maxWidth ? truncateWithSuffix(text, suffix, font, size, w0) : text;
    page.drawText(out, { x: x0, y: f.y, size, font, color: INK });
    return overflowed;
  }

  let lines = wrap(text, font, size, wRest, w0);
  while (lines.length > maxLines && size > minSize) {
    size -= 0.25;
    lines = wrap(text, font, size, wRest, w0);
  }
  const overflowed = lines.length > maxLines;
  if (overflowed) {
    lines = lines.slice(0, maxLines);
    const lastLimit = maxLines === 1 ? w0 : wRest;
    const suffix = overflowSuffix(Boolean(f.overflowTitle), lastLimit);
    lines[maxLines - 1] = truncateWithSuffix(lines[maxLines - 1], suffix, font, size, lastLimit);
  }
  const lh = f.lineHeight ?? size * 1.25;
  lines.forEach((ln, i) => {
    const x = i === 0 ? x0 : f.x;
    page.drawText(ln, { x, y: f.y - i * lh, size, font, color: INK });
  });
  return overflowed;
}

function drawCheck(page: PDFPage, font: PDFFont, f: Extract<FieldSpec, { kind: 'check' }>) {
  const size = f.size ?? 8;
  const w = font.widthOfTextAtSize('X', size);
  page.drawText('X', { x: f.x - w / 2, y: f.y - size * 0.35, size, font, color: INK });
}

function appendContinuationPages(
  doc: PDFDocument,
  font: PDFFont,
  bold: PDFFont,
  formTitle: string,
  ctx: FillContext,
  items: ContinuationItem[],
) {
  const left = 54;
  const maxW = 504;
  let pageNum = 0;
  let page: PDFPage;
  let y = 0;

  const newPage = () => {
    pageNum++;
    page = doc.addPage([612, 792]);
    y = 742;
    page.drawText(sanitize(`${formTitle} — Continuation Sheet${pageNum > 1 ? ` (Page ${pageNum})` : ''}`), {
      x: left,
      y,
      size: 13.5,
      font: bold,
      color: TEAL,
    });
    y -= 17;
    const meta = [
      `Child / Applicant: ${fullName(ctx.profile.child) || '—'}`,
      `DOB: ${usDate(ctx.profile.child.dob) || '—'}`,
      `Date: ${ctx.signDate || '—'}`,
    ].join('   |   ');
    page.drawText(sanitize(meta), { x: left, y, size: 9, font, color: MUTED });
    y -= 9;
    page.drawLine({ start: { x: left, y }, end: { x: 558, y }, thickness: 1, color: BORDER });
    y -= 22;
  };

  newPage();

  for (const item of items) {
    const cleanBody = sanitize(item.body).trim();
    if (!cleanBody) continue;
    const bodyLines = wrap(cleanBody, font, 10, maxW);
    // Ensure heading + at least 2 lines stay together
    if (y < 95) newPage();
    page!.drawText(sanitize(item.title), { x: left, y, size: 10.5, font: bold, color: CHARCOAL });
    y -= 15;
    for (const ln of bodyLines) {
      if (y < 64) newPage();
      page!.drawText(ln, { x: left, y, size: 10, font, color: INK });
      y -= 14;
    }
    y -= 10;
  }
}

/** Fill a flat (non-fillable) official PDF by drawing answers on top of it. */
export async function fillForm(template: Uint8Array | ArrayBuffer, map: FormMap, ctx: FillContext): Promise<Uint8Array> {
  const doc = await PDFDocument.load(template, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  let sig = null;
  if (ctx.parentSignature?.png?.length) {
    try {
      sig = await doc.embedPng(ctx.parentSignature.png);
    } catch (e) {
      console.warn(`Could not embed signature image on ${map.formId}`, e);
    }
  }
  const continuations: ContinuationItem[] = [];

  for (const f of map.fields) {
    const page = pages[f.page];
    if (!page) continue;
    if ('section' in f && f.section === 'doctor' && !ctx.draftDoctorSections) continue;
    try {
      if (f.kind === 'text') {
        const val = f.value(ctx);
        const overflowed = drawText(page, font, f, val);
        if (overflowed && f.overflowTitle) {
          continuations.push({ title: f.overflowTitle, body: val });
        }
      } else if (f.kind === 'check') {
        if (f.when(ctx)) drawCheck(page, bold, f);
      } else if (f.kind === 'signature' && sig) {
        const scale = Math.min(f.width / sig.width, f.height / sig.height);
        const w = sig.width * scale;
        const h = sig.height * scale;
        page.drawImage(sig, { x: f.x, y: f.y, width: w, height: h });
      }
    } catch (e) {
      console.warn(`Could not fill "${f.label}" on ${map.formId}`, e);
    }
  }

  if (map.extraContinuations) {
    for (const extra of map.extraContinuations(ctx)) {
      if (extra.body.trim()) continuations.push(extra);
    }
  }

  if (continuations.length > 0) {
    appendContinuationPages(doc, font, bold, map.formTitle ?? map.formId.toUpperCase(), ctx, continuations);
  }

  doc.setProducer('Katie Beckett Helper');
  return doc.save();
}
