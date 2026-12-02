import { BODY_SYSTEMS, formatSsn, fullName, usDate, type BodySystem } from '../../profile';
import type { ContinuationItem, FieldSpec, FormMap } from '../types';

const SYSTEM_Y: Record<BodySystem, number> = {
  cardiovascular: 523,
  neurological: 509,
  respiratory: 495,
  nutrition: 481,
  integumentary: 467,
  urogenital: 454,
  bowel: 440,
  endocrine: 426,
  immune: 412,
  skeletal: 398,
  other: 385,
};

// On DMA-706 Page 1, the printed underline for "Description of Skilled Nursing Needs"
// runs from x=216 to x=466 (~250pt). Keep text strictly inside 248pt and send any
// longer narrative automatically to an attached Continuation Sheet in full 10pt type.
const systemFields: FieldSpec[] = BODY_SYSTEMS.flatMap((s): FieldSpec[] => {
  const y = SYSTEM_Y[s.id];
  return [
    {
      kind: 'check',
      label: `${s.label} — None`,
      page: 0,
      x: 155,
      y: y + 3,
      size: 8,
      section: 'doctor',
      when: ({ profile }) => !profile.health.systems[s.id]?.has,
    },
    {
      kind: 'text',
      label: `${s.label} — Description`,
      page: 0,
      x: 218,
      y: y + 1,
      size: 8.5,
      minSize: 7.5,
      maxWidth: 248,
      overflowTitle: `Current Needs — ${s.label}`,
      section: 'doctor',
      value: ({ profile }) => (profile.health.systems[s.id]?.has ? profile.health.systems[s.id].description : ''),
    },
  ];
});

export const dma706Map: FormMap = {
  formId: 'dma-706',
  formTitle: 'DMA-706 — Medical Necessity / Level of Care Statement',
  extraContinuations: ({ profile }): ContinuationItem[] => {
    const items: ContinuationItem[] = [];
    if (profile.health.hospitalizations.length > 1) {
      items.push({
        title: 'All Hospitalizations (Last 12 Months)',
        body: profile.health.hospitalizations
          .map((h) => [usDate(h.date), h.hospital, h.reason, h.duration].filter(Boolean).join(' — '))
          .join('; '),
      });
    }
    return items;
  },
  fields: [
    {
      kind: 'text',
      label: 'Member Name',
      page: 0,
      x: 112,
      y: 731,
      size: 9.5,
      maxWidth: 145,
      value: ({ profile }) => fullName(profile.child),
    },
    {
      kind: 'text',
      label: 'DOB',
      page: 0,
      x: 295,
      y: 731,
      size: 9.5,
      maxWidth: 55,
      value: ({ profile }) => usDate(profile.child.dob),
    },
    {
      kind: 'text',
      label: 'SS#',
      page: 0,
      x: 378,
      y: 731,
      size: 9.5,
      maxWidth: 100,
      value: ({ profile }) => formatSsn(profile.child.ssn),
    },
    {
      kind: 'text',
      label: 'Diagnosis',
      page: 0,
      firstLineX: 92,
      firstLineWidth: 472,
      x: 38,
      y: 717,
      size: 9,
      minSize: 7.5,
      maxWidth: 526,
      maxLines: 2,
      lineHeight: 14,
      overflowTitle: 'Complete Diagnosis List',
      value: ({ profile }) =>
        profile.health.diagnoses.map((d) => (d.icd ? `${d.name} (${d.icd})` : d.name)).join('; '),
    },
    {
      kind: 'check',
      label: 'Nursing facility level of care',
      page: 0,
      x: 50,
      y: 669,
      size: 6,
      section: 'doctor',
      when: ({ profile }) => profile.health.levelOfCare === 'nursing',
    },
    {
      kind: 'check',
      label: 'ICF-ID level of care',
      page: 0,
      x: 50,
      y: 651,
      size: 6,
      section: 'doctor',
      when: ({ profile }) => profile.health.levelOfCare === 'icf',
    },
    {
      kind: 'text',
      label: 'Medical History',
      page: 0,
      x: 38,
      y: 607,
      size: 8.5,
      minSize: 7.5,
      maxWidth: 528,
      maxLines: 2,
      lineHeight: 14,
      overflowTitle: 'Medical History',
      section: 'doctor',
      value: ({ profile }) => profile.health.history,
    },
    ...systemFields,
    {
      kind: 'text',
      label: 'Speech sessions/wk',
      page: 0,
      x: 192,
      y: 358,
      size: 9,
      maxWidth: 24,
      value: ({ profile }) => profile.health.therapies.speechPerWeek,
    },
    {
      kind: 'text',
      label: 'PT sessions/wk',
      page: 0,
      x: 294,
      y: 358,
      size: 9,
      maxWidth: 30,
      value: ({ profile }) => profile.health.therapies.ptPerWeek,
    },
    {
      kind: 'text',
      label: 'OT sessions/wk',
      page: 0,
      x: 407,
      y: 358,
      size: 9,
      maxWidth: 32,
      value: ({ profile }) => profile.health.therapies.otPerWeek,
    },
    {
      kind: 'text',
      label: 'Recent hospitalization date',
      page: 0,
      x: 72,
      y: 303,
      size: 8.5,
      maxWidth: 66,
      value: ({ profile }) => usDate(profile.health.hospitalizations[0]?.date ?? ''),
    },
    {
      kind: 'text',
      label: 'Recent hospitalization reason',
      page: 0,
      x: 185,
      y: 303,
      size: 8.5,
      maxWidth: 70,
      value: ({ profile }) => profile.health.hospitalizations[0]?.reason ?? '',
    },
    {
      kind: 'text',
      label: 'Recent hospitalization duration',
      page: 0,
      x: 308,
      y: 303,
      size: 8.5,
      maxWidth: 150,
      value: ({ profile }) => profile.health.hospitalizations[0]?.duration ?? '',
    },
    {
      kind: 'text',
      label: 'Comments',
      page: 0,
      firstLineX: 94,
      firstLineWidth: 372,
      x: 38,
      y: 289,
      size: 8.5,
      minSize: 7.5,
      maxWidth: 428,
      maxLines: 2,
      lineHeight: 14,
      overflowTitle: 'Additional Comments & Therapies',
      value: ({ profile }) => {
        const parts: string[] = [];
        if (profile.health.therapies.otherVisits) parts.push(`Other therapies: ${profile.health.therapies.otherVisits}`);
        if (profile.health.hospitalizations.length > 1) {
          parts.push(`Additional hospitalizations (${profile.health.hospitalizations.length - 1}) attached`);
        }
        return parts.join('. ');
      },
    },
    {
      kind: 'text',
      label: 'Child in school',
      page: 0,
      x: 118,
      y: 248,
      size: 8.5,
      maxWidth: 32,
      value: ({ profile }) =>
        profile.child.attendsSchool === 'yes' ? 'Yes' : profile.child.attendsSchool === 'no' ? 'No' : '',
    },
    {
      kind: 'text',
      label: 'School hrs/day',
      page: 0,
      x: 222,
      y: 248,
      size: 8.5,
      maxWidth: 28,
      value: ({ profile }) => (profile.child.attendsSchool === 'yes' ? profile.child.schoolHoursPerDay : ''),
    },
    {
      kind: 'text',
      label: 'School days/wk',
      page: 0,
      x: 316,
      y: 248,
      size: 8.5,
      maxWidth: 24,
      value: ({ profile }) => (profile.child.attendsSchool === 'yes' ? profile.child.schoolDaysPerWeek : ''),
    },
    {
      kind: 'text',
      label: 'School N/A',
      page: 0,
      x: 372,
      y: 248,
      size: 8.5,
      maxWidth: 22,
      value: ({ profile }) => (profile.child.attendsSchool === 'no' ? 'X' : ''),
    },
    {
      kind: 'text',
      label: 'IEP/IFSP',
      page: 0,
      x: 454,
      y: 248,
      size: 8.5,
      maxWidth: 40,
      value: ({ profile }) =>
        profile.child.schoolPlan === 'IEP' || profile.child.schoolPlan === 'IFSP' ? profile.child.schoolPlan : '',
    },
    {
      kind: 'text',
      label: 'Nurse in attendance at school',
      page: 0,
      x: 226,
      y: 234,
      size: 8.5,
      maxWidth: 34,
      value: ({ profile }) =>
        profile.child.attendsSchool === 'yes'
          ? profile.child.nurseAtSchool === 'yes'
            ? 'Yes'
            : profile.child.nurseAtSchool === 'no'
              ? 'No'
              : ''
          : '',
    },
    {
      kind: 'text',
      label: 'Nurse at school N/A',
      page: 0,
      x: 292,
      y: 234,
      size: 8.5,
      maxWidth: 22,
      value: ({ profile }) => (profile.child.attendsSchool === 'no' ? 'X' : ''),
    },
    {
      kind: 'text',
      label: 'Skilled nursing hrs/day',
      page: 0,
      x: 244,
      y: 206,
      size: 8.5,
      maxWidth: 38,
      value: ({ profile }) => profile.child.skilledNursingHoursPerDay,
    },
    {
      kind: 'text',
      label: 'Skilled nursing N/A',
      page: 0,
      x: 318,
      y: 206,
      size: 8.5,
      maxWidth: 22,
      value: ({ profile }) =>
        profile.child.skilledNursingHoursPerDay === '' || profile.child.skilledNursingHoursPerDay === '0' ? 'X' : '',
    },
    {
      kind: 'signature',
      label: 'Primary Caregiver Signature',
      page: 0,
      x: 184,
      y: 118,
      width: 155,
      height: 18,
    },
    {
      kind: 'text',
      label: 'Primary Caregiver Signature Date',
      page: 0,
      x: 398,
      y: 123,
      size: 9,
      maxWidth: 85,
      value: (c) => (c.parentSignature ? c.signDate : ''),
    },
  ],
};
