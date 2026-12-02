import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import * as mupdf from 'mupdf';
import { checkDocumentFreshness } from './docs/freshness';
import { computeDeadlines } from './deadlines/engine';
import { buildIcsCalendar } from './deadlines/ics';
import { fillForm } from './forms/fill';
import { FORM_MAPS } from './forms/maps';
import { form94Map } from './forms/maps/form94';
import {
  buildDayInTheLifePdf,
  buildDoctorCoverLetter,
  detectFileFormat,
  mergePacketItems,
} from './forms/packet';
import { sampleProfile } from './fixtures/sampleProfile';
import { formatSsn } from './profile';
import { GEORGIA_RULES } from './rules/ga';
import { decryptBackup, encryptBackup } from './storage/crypto';
import { todayIso } from './utils/download';

describe('Document freshness & form version checks', () => {
  const dma6aSlot = GEORGIA_RULES.documentSlots.find((s) => s.id === 'dma-6a');
  const evalSlot = GEORGIA_RULES.documentSlots.find((s) => s.id === 'psych-eval');

  it('classifies DMA-6A correctly even though it mentions "Date of Medicaid Application"', () => {
    const dma6aText =
      'DMA-6A (1/2018) PEDIATRIC DMA 6(A) PHYSICIAN RECOMMENDATION FOR PEDIATRIC CARE 9. Date of Medicaid Application 11/10/2026';
    const report = checkDocumentFreshness(dma6aText, dma6aSlot, undefined, new Date('2026-11-25T12:00:00Z'));
    expect(report.detectedFormId).toBe('dma-6a');
    expect(report.detectedFormCode).toBe('DMA-6A');
    expect(report.status).toBe('current');
  });

  it('classifies Form 94 correctly', () => {
    const f94Text = 'Form 94 (Revised 10/2022) MEDICAID APPLICATION EXPRESS LANE ELIGIBILITY';
    const report = checkDocumentFreshness(f94Text, undefined);
    expect(report.detectedFormId).toBe('form-94');
    expect(report.status).toBe('current');
  });

  it('flags an expired DMA-6A older than 90 days', () => {
    const now = new Date('2026-11-25T12:00:00Z');
    const report = checkDocumentFreshness(
      'PEDIATRIC DMA 6(A) DMA-6A (1/2018) Physician signature date 07/01/2026',
      dma6aSlot,
      undefined,
      now,
    );
    expect(report.status).toBe('expired');
    expect(report.detectedFormCode).toBe('DMA-6A');
    expect(report.daysOld).toBeGreaterThan(90);
  });

  it('marks a recent DMA-6A current and extracts NPI & ICD suggestions', () => {
    const now = new Date('2026-11-25T12:00:00Z');
    const report = checkDocumentFreshness(
      'DMA-6A (1/2018) Physician Recommendation NPI: 1234567890 Diagnosis G80.0 Signed 11/10/2026',
      dma6aSlot,
      undefined,
      now,
    );
    expect(report.status).toBe('current');
    expect(report.suggestions.some((s) => s.key === 'physician.npi' && s.value === '1234567890')).toBe(true);
    expect(report.suggestions.some((s) => s.key === 'diagnosis.icd' && s.value === 'G80.0')).toBe(true);
  });

  it('flags an outdated/superseded form version', () => {
    const report = checkDocumentFreshness("Physician's Referral Form TEFRA/Katie Beckett", undefined);
    expect(report.status).toBe('outdated-form');
  });

  it('flags a psychological evaluation older than 3 years', () => {
    const now = new Date('2026-11-25T12:00:00Z');
    const report = checkDocumentFreshness('Comprehensive Psychological Evaluation', evalSlot, '2022-05-01', now);
    expect(report.status).toBe('expired');
  });
});

describe('Deadlines & ICS calendar export', () => {
  it('uses local calendar dates (no UTC rollover bug)', () => {
    const lateEvening = new Date(2026, 10, 25, 22, 30, 0); // Nov 25 2026 10:30 PM local
    expect(todayIso(lateEvening)).toBe('2026-11-25');
  });

  it('computes 90-day DMA-6A deadline, 30-day RFI, and 1-yr / 2-yr renewals', () => {
    const now = new Date(2026, 10, 25, 12, 0, 0);
    const items = computeDeadlines(
      {
        targetSubmitDate: '2026-12-10',
        dma6aSignedDate: '2026-11-01',
        evalDate: '2025-02-01',
        submittedDate: '',
        rfiNoticeDate: '2026-11-20',
        approvalDate: '2026-11-25',
      },
      now,
    );
    expect(items.find((x) => x.id === 'dma6a-expiry')?.dueDate).toBe('2027-01-30');
    expect(items.find((x) => x.id === 'rfi-30day')?.dueDate).toBe('2026-12-20');
    expect(items.some((x) => x.id === 'annual-eligibility')).toBe(true);
    expect(items.some((x) => x.id === 'loc-2year-renewal')).toBe(true);

    const ics = buildIcsCalendar(items, 'Lily Thompson');
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('DMA-6A 90-day signature deadline');
  });
});

describe('Encrypted backup round-trip', () => {
  it('encrypts and decrypts with the right passphrase, and rejects wrong passphrases', async () => {
    const payload = { child: 'Lily', county: 'Cobb' };
    const enc = await encryptBackup(payload, 'kind-neighbor-2026');
    expect(enc).not.toContain('Lily');
    const dec = await decryptBackup<typeof payload>(enc, 'kind-neighbor-2026');
    expect(dec).toEqual(payload);
    await expect(decryptBackup(enc, 'wrong-pass')).rejects.toThrow(/passphrase/i);
  });
});

describe('Official Georgia PDF form filling', () => {
  it('formats 9-digit bare SSNs as XXX-XX-XXXX', () => {
    expect(formatSsn('555019999')).toBe('555-01-9999');
    expect(formatSsn('555-01-9999')).toBe('555-01-9999');
    expect(formatSsn('')).toBe('');
  });

  it('fills all 4 official Georgia PDFs without error (appending continuation sheets only when needed)', async () => {
    const profile = sampleProfile();
    for (const [id, map] of Object.entries(FORM_MAPS)) {
      const tpl = fs.readFileSync(path.resolve(`public/forms/ga/${id}.pdf`));
      const orig = await PDFDocument.load(tpl, { ignoreEncryption: true });
      const filled = await fillForm(tpl, map, {
        profile,
        signDate: '11/25/2026',
        parentSignature: null,
        draftDoctorSections: true,
      });
      const out = await PDFDocument.load(filled);
      expect(out.getPageCount()).toBeGreaterThanOrEqual(orig.getPageCount());
    }
  });

  it('does not copy the applying child parent-in-home flags onto other children in a blended family on Form 94', () => {
    const profile = sampleProfile();
    profile.fatherInHome = 'yes';
    profile.motherInHome = 'no';
    profile.household = [
      {
        id: 'hh-partner',
        firstName: 'Taylor',
        middleInitial: '',
        lastName: 'Brooks',
        suffix: '',
        dob: '1988-06-14',
        sex: 'F',
        race: 'White',
        relationship: 'Partner',
        ssn: '',
        citizenOrQualified: 'yes',
        needsCoverage: 'no',
      },
      {
        id: 'hh-partner-son',
        firstName: 'Jordan',
        middleInitial: '',
        lastName: 'Brooks',
        suffix: '',
        dob: '2016-09-02',
        sex: 'M',
        race: 'White',
        relationship: 'Partner Son',
        ssn: '',
        citizenOrQualified: 'yes',
        needsCoverage: 'no',
        fatherInHome: 'no',
        motherInHome: 'yes',
      },
      {
        id: 'hh-stepchild-unset',
        firstName: 'Riley',
        middleInitial: '',
        lastName: 'Brooks',
        suffix: '',
        dob: '2018-11-20',
        sex: 'F',
        race: 'White',
        relationship: 'Step-daughter',
        ssn: '',
        citizenOrQualified: 'yes',
        needsCoverage: 'no',
      },
    ];

    const ctx = {
      profile,
      signDate: '12/02/2026',
      parentSignature: null,
      draftDoctorSections: true,
    };
    const valOf = (label: string) => {
      const f = form94Map.fields.find((x) => x.kind === 'text' && x.label === label);
      if (!f || f.kind !== 'text') throw new Error(`Missing field ${label}`);
      return f.value(ctx);
    };

    // Row 2 = applying child (inherits fatherInHome=Y, motherInHome=N)
    expect(valOf('Row 2 Father')).toBe('Y');
    expect(valOf('Row 2 Mother')).toBe('N');
    // Row 3 = partner (adult: blank)
    expect(valOf('Row 3 Father')).toBe('');
    expect(valOf('Row 3 Mother')).toBe('');
    // Row 4 = partner's son (explicitly Father=N, Mother=Y)
    expect(valOf('Row 4 Father')).toBe('N');
    expect(valOf('Row 4 Mother')).toBe('Y');
    // Row 5 = step-daughter with unset flags (stays blank, never guesses)
    expect(valOf('Row 5 Father')).toBe('');
    expect(valOf('Row 5 Mother')).toBe('');
  });

  it('appends clean Continuation Sheets with full untruncated text when long narratives overflow medical forms', async () => {
    const profile = sampleProfile();
    const longNeed =
      'Severe oral-motor/feeding/swallowing/dysphagia disorder requiring specialized pediatric medical formula, continuous feeding supervision, and skilled caregiver monitoring throughout the day and night without exception.';
    profile.health.systems.nutrition = { has: true, description: longNeed };
    profile.health.history =
      'Complex lifelong neurodevelopmental and gastrointestinal history beginning in early infancy with surgical repair for congenital obstruction, followed by global developmental delay, severe oral aversion, and recurrent emesis. Child is non-speaking and requires continuous multidisciplinary medical oversight across neurology, gastroenterology, and audiology, intensive daily behavioral and feeding interventions, specialized pediatric medical formula supplementation, and 24-hour line-of-sight skilled supervision to maintain safety and prevent hospitalization.';
    profile.health.prognosis =
      'Chronic lifelong complex neurodevelopmental and feeding disorder requiring continuous intensive multidisciplinary therapies, specialized nutritional supplementation, and constant skilled caregiver supervision to prevent regression.';

    for (const id of ['dma-706', 'dma-6a', 'dma-704'] as const) {
      const tpl = fs.readFileSync(path.resolve(`public/forms/ga/${id}.pdf`));
      const orig = await PDFDocument.load(tpl, { ignoreEncryption: true });
      const filled = await fillForm(tpl, FORM_MAPS[id], {
        profile,
        signDate: '12/02/2026',
        parentSignature: null,
        draftDoctorSections: true,
      });
      const out = await PDFDocument.load(filled);
      expect(out.getPageCount()).toBeGreaterThan(orig.getPageCount());

      // Verify Continuation Sheet contains the complete untruncated narrative
      const mdoc = mupdf.Document.openDocument(filled, 'application/pdf');
      const lastPageText = mdoc
        .loadPage(mdoc.countPages() - 1)
        .toStructuredText('preserve-whitespace')
        .asText()
        .replace(/\s+/g, ' ');
      expect(lastPageText).toContain('Continuation Sheet');
      if (id === 'dma-706') {
        expect(lastPageText).toContain('oral-motor/feeding/swallowing/dysphagia');
        expect(lastPageText).toContain('throughout the day and night without exception.');
      }
      if (id === 'dma-6a') {
        expect(lastPageText).toContain('prevent hospitalization.');
      }
      if (id === 'dma-704') {
        expect(lastPageText).toContain('prevent regression.');
      }
    }
  });

  it('sanitizes emojis and unicode in Day-in-the-Life & Doctor Cover Letter and never crashes on bad/encrypted attachments', async () => {
    const profile = sampleProfile();
    profile.child.firstName = 'Sam 🙂';
    profile.health.dayInTheLife = 'Morning routine • “hard day” — keep going 💪\n\nEvening routine';

    const story = await buildDayInTheLifePdf(profile, '12/02/2026');
    const cover = await buildDoctorCoverLetter(profile, '12/02/2026');
    expect((await PDFDocument.load(story)).getPageCount()).toBeGreaterThanOrEqual(1);
    expect((await PDFDocument.load(cover)).getPageCount()).toBe(1);

    // Magic-byte sniffing catches Android MIME mismatch (JPEG tagged as image/png)
    const fakeJpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(detectFileFormat(fakeJpg, 'image/png', 'photo.jpg')).toBe('jpeg');
    expect(detectFileFormat(story, '', 'doc')).toBe('pdf');

    // Valid PNG + valid PDF + corrupt JPEG + AES-256 encrypted PDF should merge without throwing
    const png1x1 = Uint8Array.from(
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        'base64',
      ),
    );
    const mdoc = mupdf.Document.openDocument(cover, 'application/pdf').asPDF()!;
    const encPdf = mdoc.saveToBuffer('compress,encrypt=aes-256,owner-password=secret,user-password=').asUint8Array();

    const result = await mergePacketItems([
      { name: 'Cover.pdf', bytes: cover, mime: 'application/pdf' },
      { name: 'Photo.png', bytes: png1x1, mime: 'image/jpeg' }, // mislabeled MIME!
      { name: 'Corrupt.jpg', bytes: fakeJpg, mime: 'image/png' },
      { name: 'EncryptedIEP.pdf', bytes: encPdf, mime: 'application/pdf' },
    ]);
    const outDoc = await PDFDocument.load(result.bytes);
    // Cover (1) + mislabeled valid PNG (1) + 2 placeholder pages = 4 pages, never crashes
    expect(outDoc.getPageCount()).toBe(4);
    expect(result.warnings.length).toBe(2);
  });
});
