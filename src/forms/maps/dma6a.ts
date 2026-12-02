import { ageOn, formatAddress, formatSsn, fullName, usDate } from '../../profile';
import type { ContinuationItem, FieldSpec, FormMap } from '../types';

export interface CareFlag {
  id: string;
  label: string;
  group: string;
  x: number;
  y: number;
}

/**
 * Every checkbox in DMA-6A Section C (page 2).
 * Labels are written in warm, plain language for parents; doctors confirm them on the form.
 */
export const CARE_FLAGS: CareFlag[] = [
  // 29. Nutrition
  { id: 'nutrition.regular', label: 'Regular diet', group: 'Nutrition', x: 34, y: 710 },
  { id: 'nutrition.diabeticShots', label: 'Diabetic shots (insulin)', group: 'Nutrition', x: 34, y: 703 },
  { id: 'nutrition.specialFormula', label: 'Special formula', group: 'Nutrition', x: 34, y: 695 },
  { id: 'nutrition.tubeFeeding', label: 'Tube feeding', group: 'Nutrition', x: 34, y: 688 },
  { id: 'nutrition.gtube', label: 'NG-tube or G-tube', group: 'Nutrition', x: 34, y: 680 },
  { id: 'nutrition.slowFeeder', label: 'Slow feeder', group: 'Nutrition', x: 34, y: 673 },
  { id: 'nutrition.ftt', label: 'Failure to thrive or premature', group: 'Nutrition', x: 34, y: 666 },
  { id: 'nutrition.hyperal', label: 'IV nutrition (TPN / hyperal)', group: 'Nutrition', x: 34, y: 658 },
  { id: 'nutrition.ivUse', label: 'IV use', group: 'Nutrition', x: 34, y: 651 },
  { id: 'nutrition.gtMeds', label: 'Medications through G-tube', group: 'Nutrition', x: 33, y: 643 },

  // 30. Bowel
  { id: 'bowel.ageDependent', label: 'Age-dependent incontinence', group: 'Bowel', x: 128, y: 710 },
  { id: 'bowel.incontinentOver3', label: 'Incontinent (over age 3)', group: 'Bowel', x: 128, y: 695 },
  { id: 'bowel.colostomy', label: 'Colostomy', group: 'Bowel', x: 128, y: 688 },
  { id: 'bowel.continent', label: 'Continent', group: 'Bowel', x: 128, y: 680 },

  // 31. Cardiopulmonary Status
  { id: 'cardio.monitoring', label: 'Cardiopulmonary monitoring', group: 'Heart & Breathing', x: 238, y: 710 },
  { id: 'cardio.cpap', label: 'CPAP / Bi-PAP', group: 'Heart & Breathing', x: 238, y: 703 },
  { id: 'cardio.cpMonitor', label: 'CP monitor', group: 'Heart & Breathing', x: 238, y: 695 },
  { id: 'cardio.pulseOx', label: 'Pulse oximeter', group: 'Heart & Breathing', x: 238, y: 688 },
  { id: 'cardio.vitals', label: 'Vital signs more than 2x/day', group: 'Heart & Breathing', x: 238, y: 680 },
  { id: 'cardio.therapy', label: 'Respiratory therapy', group: 'Heart & Breathing', x: 238, y: 673 },
  { id: 'cardio.oxygen', label: 'Oxygen', group: 'Heart & Breathing', x: 238, y: 666 },
  { id: 'cardio.homeVent', label: 'Home ventilator', group: 'Heart & Breathing', x: 238, y: 658 },
  { id: 'cardio.trach', label: 'Tracheostomy', group: 'Heart & Breathing', x: 238, y: 651 },
  { id: 'cardio.nebulizer', label: 'Nebulizer treatments', group: 'Heart & Breathing', x: 238, y: 643 },
  { id: 'cardio.suctioning', label: 'Suctioning', group: 'Heart & Breathing', x: 238, y: 636 },
  { id: 'cardio.chestPt', label: 'Chest physical therapy', group: 'Heart & Breathing', x: 238, y: 628 },
  { id: 'cardio.roomAir', label: 'Room air', group: 'Heart & Breathing', x: 238, y: 621 },

  // 32. Mobility
  { id: 'mobility.prosthesis', label: 'Prosthesis', group: 'Mobility', x: 361, y: 710 },
  { id: 'mobility.splints', label: 'Splints or braces', group: 'Mobility', x: 361, y: 703 },
  { id: 'mobility.unableToAmbulate', label: 'Unable to walk (over 18 months old) / wheelchair', group: 'Mobility', x: 361, y: 695 },
  { id: 'mobility.normal', label: 'Normal mobility', group: 'Mobility', x: 361, y: 673 },

  // 33. Behavioral Status
  { id: 'behavior.agitated', label: 'Agitated', group: 'Behavior & Development', x: 469, y: 710 },
  { id: 'behavior.cooperative', label: 'Cooperative', group: 'Behavior & Development', x: 469, y: 703 },
  { id: 'behavior.alert', label: 'Alert', group: 'Behavior & Development', x: 469, y: 695 },
  { id: 'behavior.developmentalDelay', label: 'Developmental delay', group: 'Behavior & Development', x: 469, y: 688 },
  {
    id: 'behavior.intellectualDisability',
    label: "Intellectual disability (form says 'Mental Retardation')",
    group: 'Behavior & Development',
    x: 469,
    y: 680,
  },
  { id: 'behavior.behavioralProblems', label: 'Behavioral challenges (describe below)', group: 'Behavior & Development', x: 469, y: 673 },
  { id: 'behavior.suicidal', label: 'Self-harm / suicidal risk', group: 'Behavior & Development', x: 469, y: 658 },
  { id: 'behavior.hostile', label: 'Aggressive / hostile', group: 'Behavior & Development', x: 469, y: 651 },

  // 34. Skin (Integument System)
  { id: 'skin.burnCare', label: 'Burn care', group: 'Skin', x: 31, y: 584 },
  { id: 'skin.sterileDressings', label: 'Sterile dressings', group: 'Skin', x: 31, y: 577 },
  { id: 'skin.decubiti', label: 'Pressure sores (decubiti)', group: 'Skin', x: 31, y: 569 },
  { id: 'skin.bedridden', label: 'Bedridden', group: 'Skin', x: 31, y: 562 },
  { id: 'skin.severeEczema', label: 'Severe eczema', group: 'Skin', x: 31, y: 554 },
  { id: 'skin.normal', label: 'Normal skin', group: 'Skin', x: 31, y: 547 },

  // 35. Urogenital
  { id: 'uro.dialysis', label: 'Dialysis at home', group: 'Bladder & Kidneys', x: 128, y: 584 },
  { id: 'uro.ostomy', label: 'Ostomy', group: 'Bladder & Kidneys', x: 128, y: 577 },
  { id: 'uro.incontinentOver3', label: 'Incontinent (over age 3)', group: 'Bladder & Kidneys', x: 128, y: 569 },
  { id: 'uro.catheterization', label: 'Catheterization', group: 'Bladder & Kidneys', x: 128, y: 562 },
  { id: 'uro.continent', label: 'Continent', group: 'Bladder & Kidneys', x: 128, y: 554 },

  // 36. Surgery
  { id: 'surgery.level1', label: '5 or more surgeries', group: 'Surgeries', x: 238, y: 584 },
  { id: 'surgery.level2', label: 'Fewer than 5 surgeries', group: 'Surgeries', x: 238, y: 577 },
  { id: 'surgery.none', label: 'No surgeries', group: 'Surgeries', x: 238, y: 569 },

  // 37. Therapy/Visits
  { id: 'visits.highTech', label: 'High-tech day care / 4+ times/week', group: 'Therapy & Visits', x: 361, y: 577 },
  { id: 'visits.lowTech', label: 'Low-tech / 3 or fewer times/week or >4 MD visits/mo', group: 'Therapy & Visits', x: 361, y: 562 },
  { id: 'visits.none', label: 'None', group: 'Therapy & Visits', x: 361, y: 540 },

  // 38. Neurological Status
  { id: 'neuro.deaf', label: 'Deaf / hard of hearing', group: 'Brain & Nerves', x: 469, y: 584 },
  { id: 'neuro.blind', label: 'Blind / low vision', group: 'Brain & Nerves', x: 469, y: 577 },
  { id: 'neuro.seizures', label: 'Seizures', group: 'Brain & Nerves', x: 469, y: 569 },
  { id: 'neuro.deficits', label: 'Neurological deficits', group: 'Brain & Nerves', x: 469, y: 562 },
  { id: 'neuro.paralysis', label: 'Paralysis', group: 'Brain & Nerves', x: 469, y: 554 },
  { id: 'neuro.normal', label: 'Normal neurological status', group: 'Brain & Nerves', x: 469, y: 547 },
];

const medRows: FieldSpec[] = [0, 1, 2, 3].flatMap((i): FieldSpec[] => {
  const y = 313.5 - i * 9.5;
  return [
    {
      kind: 'text',
      label: `Medication ${i + 1} name`,
      page: 0,
      x: 24,
      y,
      size: 7.5,
      maxWidth: 141,
      section: 'doctor',
      value: ({ profile }) => profile.health.medications[i]?.name ?? '',
    },
    {
      kind: 'text',
      label: `Medication ${i + 1} dosage`,
      page: 0,
      x: 172,
      y,
      size: 7.5,
      maxWidth: 59,
      section: 'doctor',
      value: ({ profile }) => profile.health.medications[i]?.dosage ?? '',
    },
    {
      kind: 'text',
      label: `Medication ${i + 1} route`,
      page: 0,
      x: 238,
      y,
      size: 7.5,
      maxWidth: 58,
      section: 'doctor',
      value: ({ profile }) => profile.health.medications[i]?.route ?? '',
    },
    {
      kind: 'text',
      label: `Medication ${i + 1} frequency`,
      page: 0,
      x: 304,
      y,
      size: 7.5,
      maxWidth: 58,
      section: 'doctor',
      value: ({ profile }) => profile.health.medications[i]?.frequency ?? '',
    },
  ];
});

const procRows: FieldSpec[] = [0, 1, 2, 3].flatMap((i): FieldSpec[] => {
  const y = 313.5 - i * 9.5;
  return [
    {
      kind: 'text',
      label: `Procedure ${i + 1} type`,
      page: 0,
      x: 370,
      y,
      size: 7.5,
      maxWidth: 122,
      section: 'doctor',
      value: ({ profile }) => profile.health.procedures[i]?.type ?? '',
    },
    {
      kind: 'text',
      label: `Procedure ${i + 1} frequency`,
      page: 0,
      x: 496,
      y,
      size: 7.5,
      maxWidth: 92,
      section: 'doctor',
      value: ({ profile }) => profile.health.procedures[i]?.frequency ?? '',
    },
  ];
});

const flagFields: FieldSpec[] = CARE_FLAGS.map((f) => ({
  kind: 'check',
  label: `Section C: ${f.label}`,
  page: 1,
  x: f.x,
  y: f.y,
  size: 6.5,
  section: 'doctor',
  when: ({ profile }) => profile.health.careFlags.includes(f.id),
}));

export const dma6aMap: FormMap = {
  formId: 'dma-6a',
  formTitle: 'Pediatric DMA-6(A) — Physician Recommendation',
  extraContinuations: ({ profile, draftDoctorSections }): ContinuationItem[] => {
    if (!draftDoctorSections) return [];
    const items: ContinuationItem[] = [];
    if (profile.health.diagnoses.length > 3) {
      items.push({
        title: 'Item 13 — Additional Diagnoses (#4+)',
        body: profile.health.diagnoses
          .slice(3)
          .map((d, i) => `${i + 4}) ${d.name}${d.icd ? ` (${d.icd})` : ''}`)
          .join('; '),
      });
    }
    if (profile.health.medications.length > 4) {
      items.push({
        title: 'Item 14 — Additional Medications',
        body: profile.health.medications
          .slice(4)
          .map((m) => [m.name, m.dosage, m.route, m.frequency].filter(Boolean).join(' — '))
          .join('; '),
      });
    }
    if (profile.health.procedures.length > 4) {
      items.push({
        title: 'Item 15 — Additional Diagnostic & Treatment Procedures',
        body: profile.health.procedures
          .slice(4)
          .map((p) => [p.type, p.frequency].filter(Boolean).join(' — '))
          .join('; '),
      });
    }
    return items;
  },
  fields: [
    // Program type
    { kind: 'check', label: 'Program: TEFRA/Katie Beckett', page: 0, x: 417, y: 762, size: 7, when: () => true },

    // Section A — Parent / Guardian
    {
      kind: 'text',
      label: '1. Applicant Name',
      page: 0,
      x: 30,
      y: 688,
      size: 9,
      maxWidth: 230,
      value: ({ profile }) => fullName(profile.child),
    },
    {
      kind: 'text',
      label: 'DFCS County',
      page: 0,
      x: 152,
      y: 666,
      size: 8.5,
      maxWidth: 110,
      value: ({ profile }) => profile.county,
    },
    {
      kind: 'text',
      label: 'Mailing Address',
      page: 0,
      x: 58,
      y: 636,
      size: 8,
      maxWidth: 205,
      value: ({ profile }) => formatAddress(profile.mailingAddress),
    },
    {
      kind: 'text',
      label: '2. Medicaid Number',
      page: 0,
      x: 274,
      y: 688,
      size: 9,
      maxWidth: 150,
      value: ({ profile }) => profile.child.medicaidNumber,
    },
    {
      kind: 'text',
      label: '3. Social Security Number',
      page: 0,
      x: 440,
      y: 688,
      size: 9,
      maxWidth: 145,
      value: ({ profile }) => formatSsn(profile.child.ssn),
    },
    {
      kind: 'text',
      label: '4. Sex',
      page: 0,
      x: 444,
      y: 656,
      size: 9,
      maxWidth: 25,
      value: ({ profile }) => profile.child.sex,
    },
    {
      kind: 'text',
      label: 'Age',
      page: 0,
      x: 480,
      y: 656,
      size: 9,
      maxWidth: 32,
      value: ({ profile }) => {
        const a = ageOn(profile.child.dob);
        return a === null ? '' : String(a);
      },
    },
    {
      kind: 'text',
      label: '4A. Birthdate',
      page: 0,
      x: 522,
      y: 656,
      size: 9,
      maxWidth: 68,
      value: ({ profile }) => usDate(profile.child.dob),
    },
    {
      kind: 'text',
      label: '5. Primary Care Physician',
      page: 0,
      x: 274,
      y: 613,
      size: 9,
      maxWidth: 300,
      value: ({ profile }) =>
        [profile.physician.name, profile.physician.practice].filter(Boolean).join(' — '),
    },
    {
      kind: 'text',
      label: '6. Applicant Telephone #',
      page: 0,
      x: 375,
      y: 599,
      size: 9,
      maxWidth: 180,
      value: ({ profile }) => profile.applicant.phone,
    },
    {
      kind: 'check',
      label: '7. Would require institutionalization: Yes',
      page: 0,
      x: 200,
      y: 574,
      size: 7,
      when: ({ profile }) => profile.health.wouldNeedInstitution === 'yes',
    },
    {
      kind: 'check',
      label: '7. Would require institutionalization: No',
      page: 0,
      x: 230,
      y: 574,
      size: 7,
      when: ({ profile }) => profile.health.wouldNeedInstitution === 'no',
    },
    {
      kind: 'check',
      label: '8. Does child attend school: Yes',
      page: 0,
      x: 291,
      y: 575,
      size: 7,
      when: ({ profile }) => profile.child.attendsSchool === 'yes',
    },
    {
      kind: 'check',
      label: '8. Does child attend school: No',
      page: 0,
      x: 321,
      y: 575,
      size: 7,
      when: ({ profile }) => profile.child.attendsSchool === 'no',
    },
    {
      kind: 'text',
      label: '9. Date of Medicaid Application (MM)',
      page: 0,
      x: 450,
      y: 572,
      size: 8.5,
      maxWidth: 14,
      value: ({ signDate }) => signDate.split('/')[0] ?? '',
    },
    {
      kind: 'text',
      label: '9. Date of Medicaid Application (DD)',
      page: 0,
      x: 470,
      y: 572,
      size: 8.5,
      maxWidth: 14,
      value: ({ signDate }) => signDate.split('/')[1] ?? '',
    },
    {
      kind: 'text',
      label: '9. Date of Medicaid Application (YYYY)',
      page: 0,
      x: 490,
      y: 572,
      size: 8.5,
      maxWidth: 30,
      value: ({ signDate }) => signDate.split('/')[2] ?? '',
    },
    {
      kind: 'text',
      label: 'Caregiver #1',
      page: 0,
      x: 102,
      y: 539,
      size: 8.5,
      maxWidth: 120,
      value: ({ profile }) => fullName(profile.applicant),
    },
    {
      kind: 'text',
      label: 'Caregiver #2',
      page: 0,
      x: 304,
      y: 539,
      size: 8.5,
      maxWidth: 130,
      value: ({ profile }) => profile.caregiver2.name,
    },
    {
      kind: 'signature',
      label: '10. Parent / Legal Representative Signature',
      page: 0,
      x: 72,
      y: 484,
      width: 210,
      height: 20,
    },
    {
      kind: 'text',
      label: '11. Date',
      page: 0,
      x: 336,
      y: 486,
      size: 9,
      maxWidth: 110,
      value: (c) => (c.parentSignature ? c.signDate : ''),
    },

    // Section B — Doctor draft (only filled when draftDoctorSections is on)
    {
      kind: 'text',
      label: '12. History',
      page: 0,
      x: 28,
      y: 425,
      size: 7.75,
      minSize: 7.25,
      maxWidth: 550,
      maxLines: 3,
      lineHeight: 9.2,
      overflowTitle: 'Item 12 — Medical History',
      section: 'doctor',
      value: ({ profile }) => profile.health.history,
    },
    {
      kind: 'text',
      label: 'ICD 1',
      page: 0,
      x: 461,
      y: 386,
      size: 8,
      maxWidth: 38,
      section: 'doctor',
      value: ({ profile }) => profile.health.diagnoses[0]?.icd ?? '',
    },
    {
      kind: 'text',
      label: 'ICD 2',
      page: 0,
      x: 503,
      y: 386,
      size: 8,
      maxWidth: 38,
      section: 'doctor',
      value: ({ profile }) => profile.health.diagnoses[1]?.icd ?? '',
    },
    {
      kind: 'text',
      label: 'ICD 3',
      page: 0,
      x: 545,
      y: 386,
      size: 8,
      maxWidth: 40,
      section: 'doctor',
      value: ({ profile }) => profile.health.diagnoses[2]?.icd ?? '',
    },
    {
      kind: 'text',
      label: '13. Diagnosis 1',
      page: 0,
      x: 46,
      y: 367,
      size: 7.5,
      minSize: 6.75,
      maxWidth: 100,
      overflowTitle: 'Item 13 — Diagnosis #1',
      section: 'doctor',
      value: ({ profile }) => profile.health.diagnoses[0]?.name ?? '',
    },
    {
      kind: 'text',
      label: '13. Diagnosis 2',
      page: 0,
      x: 162,
      y: 367,
      size: 7.5,
      minSize: 6.75,
      maxWidth: 98,
      overflowTitle: 'Item 13 — Diagnosis #2',
      section: 'doctor',
      value: ({ profile }) => profile.health.diagnoses[1]?.name ?? '',
    },
    {
      kind: 'text',
      label: '13. Diagnosis 3',
      page: 0,
      x: 276,
      y: 367,
      size: 7.5,
      minSize: 6.75,
      maxWidth: 104,
      overflowTitle: 'Item 13 — Diagnosis #3',
      section: 'doctor',
      value: ({ profile }) => profile.health.diagnoses[2]?.name ?? '',
    },
    ...medRows,
    ...procRows,
    {
      kind: 'text',
      label: '16. Previous Hospitalizations',
      page: 0,
      x: 28,
      y: 247,
      size: 7.5,
      minSize: 7,
      maxWidth: 158,
      overflowTitle: 'Item 16 — Previous Hospitalizations',
      section: 'doctor',
      value: ({ profile }) =>
        profile.health.hospitalizations
          .map((h) => [usDate(h.date), h.reason, h.duration].filter(Boolean).join(' '))
          .join('; '),
    },
    {
      kind: 'text',
      label: '16. Rehabilitative Services',
      page: 0,
      x: 196,
      y: 247,
      size: 7.5,
      minSize: 7,
      maxWidth: 175,
      overflowTitle: 'Item 16 — Rehabilitative / Habilitative Services',
      section: 'doctor',
      value: ({ profile }) => profile.health.rehabServices,
    },
    {
      kind: 'text',
      label: '16. Other Health Services',
      page: 0,
      x: 382,
      y: 247,
      size: 7.5,
      minSize: 7,
      maxWidth: 200,
      overflowTitle: 'Item 16 — Other Health Services',
      section: 'doctor',
      value: ({ profile }) => profile.health.otherHealthServices,
    },
    {
      kind: 'text',
      label: '16. Hospital Diagnosis 1',
      page: 0,
      x: 98,
      y: 230,
      size: 7.5,
      minSize: 6.5,
      maxWidth: 94,
      section: 'doctor',
      value: ({ profile }) => profile.health.hospitalizations[0]?.reason ?? '',
    },
    {
      kind: 'check',
      label: '18. Level of Care: Nursing Facility',
      page: 0,
      x: 379,
      y: 200,
      size: 7,
      section: 'doctor',
      when: ({ profile }) => profile.health.levelOfCare === 'nursing',
    },
    {
      kind: 'check',
      label: '18. Level of Care: ICF/ID',
      page: 0,
      x: 435,
      y: 200,
      size: 7,
      section: 'doctor',
      when: ({ profile }) => profile.health.levelOfCare === 'icf',
    },
    {
      kind: 'check',
      label: '19. Initial recommendation',
      page: 0,
      x: 43,
      y: 159,
      size: 7,
      section: 'doctor',
      when: ({ profile }) => !profile.child.medicaidNumber,
    },
    {
      kind: 'check',
      label: '19. Continued placement',
      page: 0,
      x: 43,
      y: 144,
      size: 7,
      section: 'doctor',
      when: ({ profile }) => Boolean(profile.child.medicaidNumber),
    },
    {
      kind: 'check',
      label: '20. Lives at home',
      page: 0,
      x: 212,
      y: 153,
      size: 7,
      section: 'doctor',
      when: () => true,
    },
    {
      kind: 'check',
      label: '21. Permanent',
      page: 0,
      x: 344,
      y: 159,
      size: 7,
      section: 'doctor',
      when: () => true,
    },
    {
      kind: 'text',
      label: '24. Physician Name',
      page: 0,
      x: 374,
      y: 131,
      size: 8.5,
      maxWidth: 205,
      section: 'doctor',
      value: ({ profile }) => profile.physician.name,
    },
    {
      kind: 'text',
      label: '24. Physician Address',
      page: 0,
      x: 378,
      y: 112,
      size: 8,
      maxWidth: 205,
      section: 'doctor',
      value: ({ profile }) => profile.physician.address,
    },
    {
      kind: 'text',
      label: '27. Physician Licensure No.',
      page: 0,
      x: 380,
      y: 81,
      size: 8.5,
      maxWidth: 102,
      section: 'doctor',
      value: ({ profile }) => profile.physician.licenseNumber,
    },
    {
      kind: 'text',
      label: '28. Physician Phone (Area)',
      page: 0,
      x: 503,
      y: 81,
      size: 7.5,
      maxWidth: 13,
      section: 'doctor',
      value: ({ profile }) => {
        const d = profile.physician.phone.replace(/\D/g, '');
        return d.length === 10 ? d.slice(0, 3) : '';
      },
    },
    {
      kind: 'text',
      label: '28. Physician Phone (Number)',
      page: 0,
      x: 521,
      y: 81,
      size: 8.5,
      maxWidth: 68,
      section: 'doctor',
      value: ({ profile }) => {
        const d = profile.physician.phone.replace(/\D/g, '');
        return d.length === 10 ? `${d.slice(3, 6)}-${d.slice(6)}` : profile.physician.phone;
      },
    },

    // Section C — Page 2 checkboxes (doctor draft)
    ...flagFields,
    {
      kind: 'check',
      label: '39. Other therapy visits: 5 days/week',
      page: 1,
      x: 35,
      y: 491,
      size: 7,
      section: 'doctor',
      when: ({ profile }) => profile.health.therapies.fiveDaysPerWeek === 'yes',
    },
    {
      kind: 'check',
      label: '39. Other therapy visits: <5 days/week',
      page: 1,
      x: 106,
      y: 491,
      size: 7,
      section: 'doctor',
      when: ({ profile }) => profile.health.therapies.fiveDaysPerWeek === 'no',
    },
    {
      kind: 'text',
      label: '40. Remarks',
      page: 1,
      x: 237,
      y: 495,
      size: 7.5,
      minSize: 7,
      maxWidth: 345,
      maxLines: 2,
      lineHeight: 8,
      overflowTitle: 'Item 40 — Behavior & Additional Remarks',
      section: 'doctor',
      value: ({ profile }) => profile.health.behaviorDescription,
    },
  ],
};
