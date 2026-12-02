import { useEffect, useState } from 'react';
import { fullName, type Profile } from '../profile';
import { GEORGIA_RULES } from '../rules/ga';
import {
  buildDayInTheLifePdf,
  buildDoctorPacket,
  buildFilledForm,
  buildSubmissionCoverSheet,
  mergePacketItems,
  type PacketItem,
} from '../forms/packet';
import type { StoredDocument } from '../storage/db';
import { canShareFiles, dataUrlToBytes, downloadBytes, shareBytes, todayIso, todayUs } from '../utils/download';

interface Props {
  profile: Profile;
  docs: StoredDocument[];
  signatureDataUrl: string;
  signatureWidth: number;
  signatureHeight: number;
  approvedForms: Record<string, boolean>;
  draftDoctorSections: boolean;
  onBack: () => void;
  onJumpToStep: (idx: number) => void;
}

interface ReadyPdf {
  label: string;
  fileName: string;
  bytes: Uint8Array;
  url: string;
  sizeText: string;
}

function formatSize(byteLength: number): string {
  if (byteLength >= 1024 * 1024) return `${(byteLength / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(byteLength / 1024))} KB`;
}

export function SubmitStep({
  profile,
  docs,
  signatureDataUrl,
  signatureWidth,
  signatureHeight,
  approvedForms,
  draftDoctorSections,
  onBack,
  onJumpToStep,
}: Props) {
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [mergeWarnings, setMergeWarnings] = useState<string[]>([]);
  const [readyPdf, setReadyPdf] = useState<ReadyPdf | null>(null);
  const uploadedForm94 = docs.filter((d) => d.slotId === 'form-94');
  // Default to the wizard-filled Form 94 whenever the parent already signed/approved it in Step 6
  const [useUploadedForm94, setUseUploadedForm94] = useState(() => !approvedForms['form-94'] && uploadedForm94.length > 0);

  useEffect(() => {
    return () => {
      if (readyPdf?.url) URL.revokeObjectURL(readyPdf.url);
    };
  }, [readyPdf]);

  let sig: { png: Uint8Array; width: number; height: number } | null = null;
  if (signatureDataUrl) {
    try {
      sig = { png: dataUrlToBytes(signatureDataUrl), width: signatureWidth, height: signatureHeight };
    } catch {
      sig = null;
    }
  }
  const childSlug = (fullName(profile.child) || 'child').toLowerCase().replace(/[^a-z0-9]+/g, '-');

  const deliverPdf = (label: string, bytes: Uint8Array, fileName: string) => {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }));
    setReadyPdf((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return { label, fileName, bytes, url, sizeText: formatSize(bytes.byteLength) };
    });
    downloadBytes(bytes, fileName, 'application/pdf');
  };

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setProgress('');
    setError('');
    setMergeWarnings([]);
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong building the PDF.';
      setError(`Could not build PDF: ${msg}`);
    } finally {
      setBusy('');
      setProgress('');
    }
  };

  const downloadDoctorPacket = () =>
    run('doctor', async () => {
      const bytes = await buildDoctorPacket(profile, {
        signDate: todayUs(),
        parentSignature: sig,
        draftDoctorSections,
        approvedForms,
        onProgress: setProgress,
      });
      deliverPdf('Doctor’s Ready-to-Sign Packet', bytes, `GA-Katie-Beckett-Doctor-Packet-${childSlug}-${todayIso()}.pdf`);
    });

  const downloadDayInLife = () =>
    run('story', async () => {
      setProgress('Building Day in the Life letter...');
      const bytes = await buildDayInTheLifePdf(profile, todayUs());
      deliverPdf('Day in the Life Letter', bytes, `Day-in-the-Life-${childSlug}.pdf`);
    });

  const downloadCompletePacket = () =>
    run('complete', async () => {
      const parts: PacketItem[] = [];
      const labels: string[] = [];

      // Use uploaded signed copy of a form if present; for Form 94, respect the parent's choice
      // so an accidentally uploaded blank template never overrides the wizard's filled Form 94.
      for (const form of GEORGIA_RULES.forms) {
        const uploaded = docs.filter((d) => d.slotId === form.id);
        const shouldUseUploaded = uploaded.length > 0 && (form.id !== 'form-94' || useUploadedForm94);
        if (shouldUseUploaded) {
          for (const u of uploaded) {
            parts.push({ name: u.fileName, bytes: u.bytes, mime: u.mimeType });
            labels.push(`${form.code} (uploaded: ${u.fileName})`);
          }
        } else {
          setProgress(`Filling ${form.code}...`);
          const bytes = await buildFilledForm(form.id, profile, {
            signDate: todayUs(),
            parentSignature: approvedForms[form.id] ? sig : null,
            draftDoctorSections,
          });
          parts.push({ name: form.title, bytes, mime: 'application/pdf' });
          labels.push(`${form.title}${approvedForms[form.id] && sig ? ' (parent signed)' : ''}`);
        }
      }

      // Day in the life letter (generated if written and not uploaded separately)
      if (profile.health.dayInTheLife.trim() && !docs.some((d) => d.slotId === 'day-in-life')) {
        setProgress('Creating Day in the Life statement...');
        const storyBytes = await buildDayInTheLifePdf(profile, todayUs());
        parts.push({ name: 'Day in the Life', bytes: storyBytes, mime: 'application/pdf' });
        labels.push('Parent "Day in the Life" Supporting Statement');
      }

      // All other uploaded supporting documents
      const formIds = new Set(GEORGIA_RULES.forms.map((f) => f.id));
      for (const d of docs.filter((x) => !formIds.has(x.slotId))) {
        const slot = GEORGIA_RULES.documentSlots.find((s) => s.id === d.slotId);
        parts.push({ name: d.fileName, bytes: d.bytes, mime: d.mimeType });
        labels.push(`${slot?.title ?? 'Supporting document'} (${d.fileName})`);
      }

      setProgress('Creating packet cover sheet...');
      const cover = await buildSubmissionCoverSheet(profile, labels, todayUs());
      const { bytes: merged, warnings: mWarnings } = await mergePacketItems(
        [{ name: 'Cover Sheet', bytes: cover, mime: 'application/pdf' }, ...parts],
        setProgress,
      );
      if (mWarnings.length > 0) setMergeWarnings(mWarnings);
      deliverPdf(
        'Complete Application Packet',
        merged,
        `GA-Katie-Beckett-Complete-Packet-${childSlug}-${todayIso()}.pdf`,
      );
    });

  const handleShareReady = async () => {
    if (!readyPdf) return;
    try {
      const shared = await shareBytes(readyPdf.bytes, readyPdf.fileName, 'application/pdf', readyPdf.label);
      if (!shared) downloadBytes(readyPdf.bytes, readyPdf.fileName, 'application/pdf');
    } catch (e) {
      // Ignore user cancelling native share sheet
      if (e instanceof Error && e.name === 'AbortError') return;
      downloadBytes(readyPdf.bytes, readyPdf.fileName, 'application/pdf');
    }
  };

  // Pre-flight checks
  const warnings: { text: string; step: number }[] = [];
  if (!profile.child.firstName || !profile.child.dob) {
    warnings.push({ text: 'Your child’s name or date of birth is still blank.', step: 1 });
  }
  if (!approvedForms['form-94'] || !signatureDataUrl) {
    warnings.push({ text: 'Form 94 has not been signed yet in Step 6.', step: 5 });
  }
  if (!docs.some((d) => d.slotId === 'dma-6a')) {
    warnings.push({
      text: 'You haven’t uploaded your pediatrician’s ink-signed DMA-6A yet (download the Doctor’s Packet below first!).',
      step: 4,
    });
  }
  const expiredDocs = docs.filter((d) => d.freshness.status === 'expired' || d.freshness.status === 'outdated-form');
  for (const d of expiredDocs) {
    warnings.push({ text: `Freshness alert on "${d.fileName}": ${d.freshness.headline}`, step: 4 });
  }

  return (
    <div>
      <div className="page-header">
        <div className="warm-note">You made it! Take a deep breath — you’ve done the hardest part.</div>
        <h1>Download &amp; Submit to Georgia</h1>
        <p>
          Download your Doctor’s Packet first if your pediatrician still needs to sign in original ink. Once you’ve
          uploaded their signed scans, download your Complete Application Packet to mail, fax, or upload.
        </p>
      </div>

      {error && <div className="callout danger">{error}</div>}
      {progress && <div className="callout">{progress}</div>}

      {mergeWarnings.length > 0 && (
        <div className="callout warm">
          <strong>Your packet was built, with a quick note about {mergeWarnings.length} uploaded file(s):</strong>
          <ul style={{ margin: '0.4rem 0 0 1.15rem', padding: 0, fontSize: '0.88rem' }}>
            {mergeWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {readyPdf && (
        <div className="callout sage">
          <strong>
            {readyPdf.label} is ready! ({readyPdf.sizeText})
          </strong>
          <div style={{ fontSize: '0.88rem', marginTop: '0.2rem' }}>
            If your browser didn’t automatically save it, use one of the buttons below:
          </div>
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', marginTop: '0.65rem' }}>
            <a className="btn btn-primary btn-sm" href={readyPdf.url} download={readyPdf.fileName}>
              Save PDF ({readyPdf.sizeText})
            </a>
            {canShareFiles() && (
              <button type="button" className="btn btn-warm btn-sm" onClick={handleShareReady}>
                Share / Save to Drive or Files
              </button>
            )}
            <a className="btn btn-outline btn-sm" href={readyPdf.url} target="_blank" rel="noreferrer">
              Open PDF
            </a>
          </div>
        </div>
      )}

      {/* Pre-flight check */}
      {warnings.length > 0 ? (
        <div className="card">
          <h2>Quick pre-flight check</h2>
          <p className="card-hint">Nothing stops you from downloading today, just a few helpful reminders:</p>
          <ul style={{ margin: 0, paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            {warnings.map((w, i) => (
              <li key={i} style={{ fontSize: '0.92rem' }}>
                {w.text}{' '}
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onJumpToStep(w.step)}>
                  Go fix →
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="callout sage">
          <strong>Everything looks ready to go!</strong>
          Your forms are filled and signed, and no uploaded documents are flagged as expired.
        </div>
      )}

      {/* Download Buttons */}
      <div className="card">
        <h2>Step A — For your child’s pediatrician</h2>
        <p className="card-hint">
          Includes a warm cover letter explaining Georgia’s 90-day clock &amp; original-signature rule, plus your
          pre-filled DMA-6A, DMA-706, and DMA-704 ready for your doctor to review and sign.
        </p>
        <button type="button" className="btn btn-warm" disabled={Boolean(busy)} onClick={downloadDoctorPacket}>
          {busy === 'doctor' ? progress || 'Building Doctor’s Packet...' : 'Download Doctor’s Ready-to-Sign Packet (PDF)'}
        </button>
      </div>

      <div className="card">
        <h2>Step B — Your Complete Submission Packet</h2>
        <p className="card-hint">
          Combines a neat cover sheet, your filled official Georgia forms (using your uploaded doctor-signed copies
          wherever you uploaded them), your “Day in the Life” letter, and every supporting PDF/photo into one packet.
        </p>
        {uploadedForm94.length > 0 && (
          <div className="callout warm" style={{ marginBottom: '0.85rem' }}>
            <strong>Form 94 choice:</strong> You uploaded <code>{uploadedForm94[0].fileName}</code> in Step 5, and this
            wizard also filled Form 94 for you.
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
              <button
                type="button"
                className={`chip-btn ${!useUploadedForm94 ? 'selected' : ''}`}
                onClick={() => setUseUploadedForm94(false)}
              >
                Use wizard’s auto-filled Form 94 (Recommended)
              </button>
              <button
                type="button"
                className={`chip-btn ${useUploadedForm94 ? 'selected' : ''}`}
                onClick={() => setUseUploadedForm94(true)}
              >
                Use my uploaded Form 94 instead
              </button>
            </div>
          </div>
        )}
        <div style={{ display: 'flex', gap: '0.7rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" disabled={Boolean(busy)} onClick={downloadCompletePacket}>
            {busy === 'complete'
              ? progress || 'Building Complete Packet...'
              : 'Download Complete Application Packet (PDF)'}
          </button>
          {profile.health.dayInTheLife.trim() && (
            <button type="button" className="btn btn-outline" disabled={Boolean(busy)} onClick={downloadDayInLife}>
              Download “Day in the Life” Letter Only
            </button>
          )}
        </div>
      </div>

      {/* Where to send in Georgia */}
      <div className="card">
        <h2>Where to send your Georgia packet</h2>
        <div className="callout warm">
          <strong>{GEORGIA_RULES.submission.teamName}</strong>
          <div>{GEORGIA_RULES.submission.addressLines.join(', ')}</div>
          <div>
            Phone: <strong>{GEORGIA_RULES.submission.phone}</strong> &nbsp;|&nbsp; Fax:{' '}
            <strong>{GEORGIA_RULES.submission.fax}</strong>
          </div>
        </div>
        <p style={{ fontSize: '0.88rem', color: 'var(--danger)', fontWeight: 700 }}>
          ⚠ {GEORGIA_RULES.submission.oldAddressWarning}
        </p>

        <h3 style={{ fontSize: '1rem', marginTop: '1rem' }}>After you send it</h3>
        <ol style={{ margin: '0.35rem 0 0.9rem 1.25rem', padding: 0, fontSize: '0.92rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <li>Keep a copy of everything you sent and write down your fax confirmation or mailing tracking number.</li>
          <li>
            Call <strong>{GEORGIA_RULES.submission.phone}</strong> about 3–5 business days later to confirm your packet
            is attached to your child’s file.
          </li>
          <li>
            Watch your email for an invite to the{' '}
            <a href={GEORGIA_RULES.portalUrl} target="_blank" rel="noreferrer">
              Georgia Katie Beckett Online Portal
            </a>{' '}
            (where you can track status and upload renewals).
          </li>
        </ol>

        <div style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--border)', fontSize: '0.86rem', color: 'var(--muted)' }}>
          <strong>Free Georgia family support &amp; advocacy:</strong>{' '}
          {GEORGIA_RULES.legalAid.map((l) => `${l.name} (${l.phone})`).join('  •  ')}
        </div>
      </div>

      <div className="wizard-footer">
        <button type="button" className="btn btn-outline" onClick={onBack}>
          ← Back to Deadlines
        </button>
        <span style={{ fontSize: '0.88rem', color: 'var(--sage)', fontWeight: 700 }}>
          Saved automatically on this device ✓
        </span>
      </div>
    </div>
  );
}
