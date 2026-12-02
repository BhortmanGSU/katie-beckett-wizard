import type { Profile } from '../profile';

export interface SignatureImage {
  /** PNG bytes of the parent's signature (transparent background). */
  png: Uint8Array;
  width: number;
  height: number;
}

export interface FillContext {
  profile: Profile;
  /** Date written next to the parent's signature, already formatted MM/DD/YYYY. */
  signDate: string;
  /** The parent's saved signature. Only placed when the parent approved that form. */
  parentSignature: SignatureImage | null;
  /** When true, the doctor's sections are pre-filled as a draft for the doctor to review. */
  draftDoctorSections: boolean;
}

export interface ContinuationItem {
  title: string;
  body: string;
}

/**
 * Coordinates are PDF points (1/72 inch), origin at the bottom-left of the page.
 * `page` is 0-based. For text, (x, y) is the left end of the text baseline.
 * For checks, (x, y) is the center of the checkbox.
 */
export type FieldSpec =
  | {
      kind: 'text';
      label: string;
      page: number;
      x: number;
      /** Optional x-coordinate for line 1 when line 1 starts after an inline label (e.g. "Diagnosis: "). */
      firstLineX?: number;
      /** Optional width for line 1 when firstLineX differs from x. */
      firstLineWidth?: number;
      y: number;
      size?: number; // default 9
      /** Minimum readable font size before truncating & sending full text to a Continuation Sheet. */
      minSize?: number; // default 7
      maxWidth?: number; // shrink-to-fit (single line) or wrap width (multi-line)
      maxLines?: number; // >1 wraps text; extra text triggers a Continuation Sheet
      lineHeight?: number;
      /** If set, overflowing text is automatically printed in full on an attached Continuation Sheet under this heading. */
      overflowTitle?: string;
      /** 'doctor' fields are only filled when draftDoctorSections is on. */
      section?: 'parent' | 'doctor';
      value: (c: FillContext) => string;
    }
  | {
      kind: 'check';
      label: string;
      page: number;
      x: number;
      y: number;
      size?: number; // default 7
      section?: 'parent' | 'doctor';
      when: (c: FillContext) => boolean;
    }
  | {
      kind: 'signature';
      label: string;
      page: number;
      x: number; // left
      y: number; // bottom
      width: number;
      height: number;
    };

export interface FormMap {
  formId: string;
  formTitle?: string;
  fields: FieldSpec[];
  /** Extra full-text items that don't fit in fixed form rows (e.g., Diagnosis #4+, Medications #5+). */
  extraContinuations?: (c: FillContext) => ContinuationItem[];
}
