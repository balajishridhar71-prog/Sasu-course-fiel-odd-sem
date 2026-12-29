import type {
  AnswerKeyPayload,
  AssignmentQpPayload,
  BinderSectionId,
  CiatQpPayload,
  CommitteeMinutesPayload,
  CourseBinder,
  CourseFeedbackPayload,
  DigitalSignaturesMap,
  FacultyFeedbackPayload,
  FacultyProfile,
  FacultyTimetable,
  LessonPlanPayload,
  RemedialMeasuresPayload,
  RetestSlowLearnersPayload,
  StudentRecord,
  SyllabusPayload,
  YearCalendarEntry,
} from '../types/iqac';
import { getCourseWeeklySlots } from './scheduler';

export type CheckSeverity = 'ok' | 'warn' | 'error';

export interface ParameterCheckItem {
  id: string;
  group: string;
  label: string;
  detail: string;
  severity: CheckSeverity;
  targetSection?: BinderSectionId | 'timetable' | 'calendar' | 'profile' | 'signatures';
}

export interface ParameterAuditResult {
  items: ParameterCheckItem[];
  okCount: number;
  warnCount: number;
  errorCount: number;
  readinessPct: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function hasAnyRating(rows?: Array<{ excellent?: string; veryGood?: string; good?: string; fair?: string; poor?: string }>): boolean {
  if (!rows || !Array.isArray(rows)) return false;
  return rows.some((r) =>
    [r?.excellent, r?.veryGood, r?.good, r?.fair, r?.poor].some((v) => String(v || '').trim() !== ''),
  );
}

export function runFullParameterAudit(params: {
  email: string;
  emailVerified: boolean;
  profile: FacultyProfile | null;
  timetable: FacultyTimetable | null;
  course: CourseBinder | null;
  yearCalendar: YearCalendarEntry | null;
  students: StudentRecord[];
  docsMap: Record<string, Record<string, unknown>>;
  signatures: DigitalSignaturesMap;
}): ParameterAuditResult {
  const { email, emailVerified, profile, timetable, course, yearCalendar, students, docsMap, signatures } = params;
  const items: ParameterCheckItem[] = [];

  const push = (
    id: string,
    group: string,
    label: string,
    severity: CheckSeverity,
    detail: string,
    targetSection?: ParameterCheckItem['targetSection'],
  ) => {
    items.push({ id, group, label, severity, detail, targetSection });
  };

  // 1. Account & Login Credentials
  push(
    'auth-signed-in',
    'Account & Credentials',
    'Authenticated Account',
    email ? 'ok' : 'error',
    email ? `Signed in as ${email}` : 'Not signed in.',
  );
  push(
    'auth-verified',
    'Account & Credentials',
    'Email Verification (Cloud Save)',
    emailVerified ? 'ok' : 'error',
    emailVerified
      ? 'Verified — cloud saves and updates are enabled.'
      : 'Email is not verified yet. Cloud database saves are blocked until verified.',
  );
  push(
    'profile-defaults',
    'Account & Credentials',
    'Faculty Profile Defaults',
    profile?.displayName?.trim() && profile?.designation?.trim() && profile?.department?.trim()
      ? 'ok'
      : 'warn',
    profile?.displayName?.trim()
      ? `${profile.displayName} · ${profile.designation || 'No designation'} · ${profile.department || 'No dept'}`
      : 'Faculty profile defaults are incomplete.',
    'profile',
  );

  // 2. Faculty Timetable
  if (!timetable) {
    push(
      'tt-missing',
      'Faculty Timetable',
      'Individual Timetable',
      'error',
      'No timetable saved yet. Upload or enter your weekly timetable first.',
      'timetable',
    );
  } else {
    const slotCount = timetable.slots.length;
    const courseCount = timetable.courses.length;
    push(
      'tt-slots',
      'Faculty Timetable',
      'Weekly Timetable Grid',
      slotCount > 0 ? 'ok' : 'warn',
      slotCount > 0
        ? `${slotCount} period slot(s) and ${courseCount} course row(s) saved.`
        : 'Timetable exists but has no period slots entered yet.',
      'timetable',
    );
  }

  // If no active course binder is selected, stop early with helpful message
  if (!course) {
    push(
      'course-none',
      'Course File Binder',
      'Active Course Selected',
      'error',
      'Create a course binder or sync courses from your timetable to audit all course parameters.',
      'timetable',
    );
    return summarize(items);
  }

  // 3. Master Course Header & TOC
  const missingHeader: string[] = [];
  if (!course.code.trim()) missingHeader.push('Course Code');
  if (!course.title.trim()) missingHeader.push('Course Title');
  if (!course.yearSem.trim()) missingHeader.push('Year/Sem');
  if (!course.academicYear.trim()) missingHeader.push('Academic Year');
  if (!course.facultyName.trim()) missingHeader.push('Faculty Name');
  if (!course.department.trim()) missingHeader.push('Department');

  push(
    'toc-header',
    'Master Header & TOC (1)',
    'Core Course Metadata',
    missingHeader.length === 0 ? 'ok' : 'error',
    missingHeader.length === 0
      ? `${course.code} — ${course.title} (${course.yearSem}, ${course.academicYear})`
      : `Missing: ${missingHeader.join(', ')}`,
    'toc',
  );

  const lengthIssues: string[] = [];
  if (course.code.length > 40) lengthIssues.push('Code > 40 chars');
  if (course.title.length > 200) lengthIssues.push('Title > 200 chars');
  if (course.abbrev.length > 30) lengthIssues.push('Abbrev > 30 chars');
  if (course.lectureHall.length > 60) lengthIssues.push('Lecture Hall > 60 chars');
  if (course.groupCode.length > 40) lengthIssues.push('Group Code > 40 chars');
  if (lengthIssues.length > 0) {
    push('toc-limits', 'Master Header & TOC (1)', 'Field Length Limits', 'error', lengthIssues.join(', '), 'toc');
  }

  const matchedSlots = getCourseWeeklySlots(timetable, course.code, course.abbrev);
  push(
    'toc-tt-match',
    'Master Header & TOC (1)',
    'Timetable Slot Match',
    matchedSlots.length > 0 ? 'ok' : 'warn',
    matchedSlots.length > 0
      ? `Matched ${matchedSlots.length} weekly slot(s) (${matchedSlots.map((s) => `${s.day.slice(0, 3)} P${s.period}`).join(', ')}).`
      : `No timetable slot matches "${course.code}" / "${course.abbrev}". Auto-scheduling needs a match.`,
    'timetable',
  );

  // 4. Semester Dates & Academic Calendar
  const start = course.semesterStart?.trim() || '';
  const end = course.semesterEnd?.trim() || '';
  if (!start || !end) {
    push(
      'cal-dates',
      'Academic Calendar & Dates',
      'Semester Start / End Dates',
      'warn',
      'Start or End date is missing. Set them in Academic Calendar or Lesson Plan.',
      'calendar',
    );
  } else if (!ISO_DATE_RE.test(start) || !ISO_DATE_RE.test(end)) {
    push(
      'cal-dates',
      'Academic Calendar & Dates',
      'Semester Start / End Dates',
      'error',
      'Dates must be in valid YYYY-MM-DD format.',
      'lesson_plan',
    );
  } else if (start >= end) {
    push(
      'cal-dates',
      'Academic Calendar & Dates',
      'Semester Date Order',
      'error',
      `Semester Start (${start}) must be earlier than End (${end}).`,
      'lesson_plan',
    );
  } else {
    push(
      'cal-dates',
      'Academic Calendar & Dates',
      'Semester Date Range',
      'ok',
      `${start} to ${end} (${(course.excludedDates || []).length} excluded holiday date(s)).`,
      'calendar',
    );
  }

  const invalidExcluded = (course.excludedDates || []).filter((d) => !ISO_DATE_RE.test(d));
  if (invalidExcluded.length > 0) {
    push(
      'cal-holidays',
      'Academic Calendar & Dates',
      'Excluded Holiday Formats',
      'error',
      `Invalid date(s): ${invalidExcluded.slice(0, 5).join(', ')} (use YYYY-MM-DD).`,
      'lesson_plan',
    );
  }

  if (yearCalendar) {
    const hasKeyDates = Boolean(yearCalendar.ciat1Date || yearCalendar.ciat2Date || yearCalendar.eseDate);
    push(
      'cal-year',
      'Academic Calendar & Dates',
      `Year ${yearCalendar.year} Key Dates`,
      hasKeyDates ? 'ok' : 'warn',
      hasKeyDates
        ? `Configured CIAT/ESE dates with ${yearCalendar.holidays.length} holiday(s).`
        : 'Year calendar exists but CIAT/ESE dates are not entered yet.',
      'calendar',
    );
  }

  // 5. Student Nominal List (SL.No. 2)
  if (students.length === 0) {
    push(
      'stu-count',
      'Student Nominal List (2)',
      'Student Entries',
      'warn',
      'No students added yet. Nominal Roll, Assignment Eval, Retest, and Slow Learners rely on this list.',
      'nominal_list',
    );
  } else {
    const regCounts = new Map<string, number>();
    let blankNames = 0;
    let badRubric = 0;
    for (const s of students) {
      const reg = s.regNo.trim().toUpperCase();
      if (reg) regCounts.set(reg, (regCounts.get(reg) || 0) + 1);
      if (!s.name.trim()) blankNames++;
      if (
        s.assignmentContent < 0 || s.assignmentContent > 20 ||
        s.assignmentPresentation < 0 || s.assignmentPresentation > 10 ||
        s.assignmentTimeliness < 0 || s.assignmentTimeliness > 10
      ) {
        badRubric++;
      }
    }
    const duplicates = Array.from(regCounts.entries()).filter(([, c]) => c > 1).map(([r]) => r);
    if (duplicates.length > 0 || blankNames > 0) {
      const msgs: string[] = [];
      if (duplicates.length > 0) msgs.push(`Duplicate Reg. No: ${duplicates.slice(0, 4).join(', ')}`);
      if (blankNames > 0) msgs.push(`${blankNames} student(s) missing name`);
      push('stu-integrity', 'Student Nominal List (2)', 'Nominal Roll Validation', 'error', msgs.join(' · '), 'nominal_list');
    } else {
      push(
        'stu-integrity',
        'Student Nominal List (2)',
        'Nominal Roll Validation',
        'ok',
        `${students.length} student(s) verified — no duplicates or blank names.`,
        'nominal_list',
      );
    }
    if (badRubric > 0) {
      push(
        'stu-rubric',
        'Assignments (18)',
        'Assignment Rubric Range',
        'error',
        `${badRubric} student(s) have marks outside allowed limits (Content 0–20, Presentation 0–10, Timeliness 0–10).`,
        'assignment_eval',
      );
    }
  }

  // 6. Syllabus (SL.No. 3)
  const syllabus = docsMap.syllabus as unknown as SyllabusPayload | undefined;
  if (!syllabus) {
    push('syl-doc', 'Syllabus (3)', 'Syllabus Content', 'warn', 'Syllabus not saved yet.', 'syllabus');
  } else {
    const filledUnits = (syllabus.units || []).filter((u) => u.content?.trim().length > 0).length;
    const totalHoursNum = Number(syllabus.totalHours);
    const missingSyl: string[] = [];
    if (!syllabus.objective?.trim()) missingSyl.push('Objective');
    if (filledUnits < 5) missingSyl.push(`${5 - filledUnits} unit(s) empty`);
    if (!syllabus.textBooks?.trim()) missingSyl.push('Text Books');
    if (!syllabus.totalHours || Number.isNaN(totalHoursNum) || totalHoursNum <= 0) missingSyl.push('Total Hours');
    push(
      'syl-doc',
      'Syllabus (3)',
      'Syllabus Completeness',
      missingSyl.length === 0 ? 'ok' : filledUnits > 0 ? 'warn' : 'error',
      missingSyl.length === 0
        ? `All 5 units, objective, textbooks, and ${totalHoursNum} hours entered.`
        : `Incomplete: ${missingSyl.join(', ')}`,
      'syllabus',
    );
  }

  // 7. Lesson Plan (SL.No. 4)
  const lp = docsMap.lesson_plan as unknown as LessonPlanPayload | undefined;
  if (!lp) {
    push('lp-doc', 'Lesson Plan (4)', 'Course Plan Document', 'warn', 'Lesson Plan not saved yet.', 'lesson_plan');
  } else {
    const coFilled = (lp.outcomes || []).filter((o) => o.statement?.trim()).length;
    const poFilled = (lp.outcomes || []).filter((o) =>
      Object.values(o.poMap || {}).some((v) => v === '1' || v === '2' || v === '3'),
    ).length;
    push(
      'lp-co',
      'Lesson Plan (4)',
      'Course Outcomes & PO/PSO Matrix',
      coFilled >= 5 && poFilled >= 5 ? 'ok' : coFilled > 0 ? 'warn' : 'error',
      `${coFilled}/5 CO statements entered · ${poFilled}/5 CO rows mapped to PO/PSO.`,
      'lesson_plan',
    );

    const rows = lp.rows || [];
    const unitsCovered = new Set(rows.filter((r) => r.topic?.trim()).map((r) => r.unit)).size;
    const scheduledCount = rows.filter((r) => r.plannedDate?.trim()).length;
    push(
      'lp-rows',
      'Lesson Plan (4)',
      'Unit Plan Sessions (I–V)',
      unitsCovered === 5 && scheduledCount > 0 ? 'ok' : rows.length > 0 ? 'warn' : 'error',
      rows.length === 0
        ? 'No lecture rows entered yet.'
        : `${rows.length} session(s) across ${unitsCovered}/5 units · ${scheduledCount} with planned dates.`,
      'lesson_plan',
    );

    const tlFilled = (lp.methodologies || []).filter((m) => m.sessionOutcome?.trim() || m.methodology?.trim()).length;
    push(
      'lp-tl',
      'Lesson Plan (4)',
      'TL Methodologies',
      tlFilled > 0 ? 'ok' : 'warn',
      tlFilled > 0 ? `${tlFilled} methodology row(s) entered.` : 'No Teaching Learning Methodology rows entered.',
      'lesson_plan',
    );

    const badMarks = (lp.assessments || []).filter((a) => {
      const kVals = [a.k1, a.k2, a.k3, a.k4, a.k5, a.k6].map((v) => Number(v) || 0);
      const coVals = [a.co1, a.co2, a.co3, a.co4, a.co5].map((v) => Number(v) || 0);
      const kSum = kVals.reduce((s, n) => s + n, 0);
      const coSum = coVals.reduce((s, n) => s + n, 0);
      return (kSum > 0 && kSum !== 100) || (coSum > 0 && coSum !== 100);
    });
    push(
      'lp-assess',
      'Lesson Plan (4)',
      'Assessment CO / K-Level % Totals',
      badMarks.length === 0 ? 'ok' : 'warn',
      badMarks.length === 0
        ? 'All entered CO and K-level distributions sum to 100%.'
        : `Check % totals (should equal 100%) on: ${badMarks.map((b) => b.label).join(', ')}`,
      'lesson_plan',
    );
  }

  // 8. Feedback (SL.No. 10 & 11)
  const cf = docsMap.course_feedback as unknown as CourseFeedbackPayload | undefined;
  const ff = docsMap.faculty_feedback as unknown as FacultyFeedbackPayload | undefined;
  const hasCf = hasAnyRating(cf?.rows);
  const hasFf = hasAnyRating(ff?.rows);
  push(
    'fb-check',
    'Feedback (10 & 11)',
    'Course & Faculty Feedback',
    hasCf && hasFf ? 'ok' : 'warn',
    `Course FB: ${hasCf ? 'Entered' : 'Blank'} · Faculty FB: ${hasFf ? 'Entered' : 'Blank'}`,
    'course_feedback',
  );

  // 9. Course Committee Meeting (SL.No. 7)
  const cm = docsMap.committee_minutes as unknown as CommitteeMinutesPayload | undefined;
  const cmOk = Boolean(cm?.dateTime?.trim() && cm?.agenda && cm.agenda.some((a) => a.minutes?.trim()));
  push(
    'cm-check',
    'Committee Minutes (7)',
    'Meeting Date & Minutes',
    cmOk ? 'ok' : 'warn',
    cmOk ? `Date: ${cm?.dateTime} · Minutes recorded.` : 'Date/Time or agenda minutes not filled yet.',
    'committee_minutes',
  );

  // 10. Assignment QP (SL.No. 18)
  const aqp = docsMap.assignment_qp as unknown as AssignmentQpPayload | undefined;
  const aqpQCount = (aqp?.questions || []).filter((q) => q.question?.trim()).length;
  push(
    'asgn-qp',
    'Assignments (18)',
    'Assignment Question Paper',
    aqpQCount > 0 && aqp?.dateOfIssue && aqp?.dateOfSubmission ? 'ok' : 'warn',
    aqpQCount > 0
      ? `${aqpQCount} question(s) · Max Marks: ${aqp?.maxMarks || '—'} · Issue: ${aqp?.dateOfIssue || '—'} · Due: ${aqp?.dateOfSubmission || '—'}`
      : 'Assignment questions or issue/submission dates not filled.',
    'assignment_qp',
  );

  // 11. CIAT 1 Question Paper & Answer Key (SL.No. 17)
  const ciat1 = docsMap.ciat_qp_1 as unknown as CiatQpPayload | undefined;
  const ciat1Key = docsMap.ciat_answer_key_1 as unknown as AnswerKeyPayload | undefined;
  const ciat1PartA = (ciat1?.sectionA || []).filter((q) => q.question?.trim()).length;
  const ciat1PartB = (ciat1?.sectionB || []).filter((q) => q.aQuestion?.trim() || q.bQuestion?.trim()).length;
  push(
    'ciat-1',
    'CIAT & ESE (17)',
    'CIAT – 1 QP & Answer Key',
    ciat1PartA > 0 && ciat1Key?.content?.trim() ? 'ok' : 'warn',
    `Part A: ${ciat1PartA}/10 · Part B: ${ciat1PartB}/3 · Answer Key: ${ciat1Key?.content?.trim() ? 'Entered' : 'Blank'}`,
    'ciat_qp_1',
  );

  // 12. Retest & Remedial
  const retest = docsMap.retest_slow_learners as unknown as RetestSlowLearnersPayload | undefined;
  const remedial = docsMap.remedial_measures as unknown as RemedialMeasuresPayload | undefined;
  const remedialCount = (remedial?.rows || []).filter((r) => r.remedialMeasures?.trim() || r.failurePercent?.trim()).length;
  push(
    'remedial-check',
    'Retest & Remedial',
    'Retest & Remedial Measures',
    retest?.retestDate || remedialCount > 0 ? 'ok' : 'warn',
    `Retest Date: ${retest?.retestDate || '—'} · Remedial rows filled: ${remedialCount}`,
    'remedial_measures',
  );

  // 13. Digital Signatures
  const hasFacultySig = Boolean(signatures.faculty?.dataUrl);
  const hasHodSig = Boolean(signatures.hod?.dataUrl);
  push(
    'sig-check',
    'Signatures & Branding',
    'Digital Signatures',
    hasFacultySig && hasHodSig ? 'ok' : 'warn',
    `Faculty: ${hasFacultySig ? 'Saved' : 'Not set'} · HoD: ${hasHodSig ? 'Saved' : 'Not set'}`,
    'signatures',
  );

  return summarize(items);
}

function summarize(items: ParameterCheckItem[]): ParameterAuditResult {
  const okCount = items.filter((i) => i.severity === 'ok').length;
  const warnCount = items.filter((i) => i.severity === 'warn').length;
  const errorCount = items.filter((i) => i.severity === 'error').length;
  const readinessPct = items.length > 0 ? Math.round((okCount / items.length) * 100) : 0;
  return { items, okCount, warnCount, errorCount, readinessPct };
}
