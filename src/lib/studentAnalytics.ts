import {
  type AnswerKeyPayload,
  type AssessmentPlannerData,
  type AssignmentQpPayload,
  type CiatQpPayload,
  type CourseBinder,
  type LessonPlanPayload,
  type LessonPlanRow,
  type PlannedAssignmentItem,
  type PlannedAssignmentSet,
  type PlannedCiatPaper,
  type PlannedCiatPartAItem,
  type PlannedCiatPartBItem,
  type RemedialMeasuresPayload,
  type StudentMonitorData,
  type StudentPeriodEntry,
  type StudentRecord,
  type SyllabusPayload,
} from '../types/iqac';

export interface StudentInsight {
  student: StudentRecord;
  trackedPeriods: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  attendancePct: number;
  avgClarity: number;
  avgDerivation: number;
  exitTicketMisses: number;
  maxConsecutiveLowClarity: number;
  isAtRisk: boolean;
  riskReasons: string[];
  overallStatus: 'Mastered' | 'Progressing' | 'At-Risk' | 'Untracked';
  unitAverages: Array<{ unit: LessonPlanRow['unit']; avgClarity: number; avgDerivation: number; count: number }>;
  periodPoints: Array<{
    periodId: string;
    label: string;
    unit: LessonPlanRow['unit'];
    topic: string;
    clarity: number;
    derivation: number;
    att: StudentPeriodEntry['att'];
    ext: StudentPeriodEntry['ext'];
    mas: StudentPeriodEntry['mas'];
  }>;
}

export interface PeriodInsight {
  row: LessonPlanRow;
  index: number;
  trackedCount: number;
  presentCount: number;
  avgClarity: number;
  avgDerivation: number;
  atRiskCount: number;
  exitMissedCount: number;
  isWeakTopic: boolean;
}

export interface CourseMonitorAnalytics {
  studentInsights: StudentInsight[];
  periodInsights: PeriodInsight[];
  weakPeriodIds: Set<string>;
  weakPeriods: PeriodInsight[];
  atRiskStudents: StudentInsight[];
  classAvgClarity: number;
  classAvgAttendance: number;
  trackedPeriodsCount: number;
}

export const ALL_UNITS: LessonPlanRow['unit'][] = ['UNIT-I', 'UNIT-II', 'UNIT-III', 'UNIT-IV', 'UNIT-V'];

export function computeMasteryFromEntry(e: Pick<StudentPeriodEntry, 'cla' | 'der' | 'ext' | 'num'>): StudentPeriodEntry['mas'] {
  const avg = (e.cla + e.der) / 2;
  if (avg >= 4 && e.ext === 'D' && e.num !== 'S') return 'M';
  if (avg < 3 || e.ext === 'R' || e.num === 'S') return 'A';
  return 'P';
}

export function computeMonitorAnalytics(
  students: StudentRecord[],
  lessonPlan: LessonPlanPayload,
  monitor: StudentMonitorData,
): CourseMonitorAnalytics {
  const rows = (lessonPlan.rows || []).filter(Boolean);
  const records = monitor.records || {};

  const periodInsights: PeriodInsight[] = rows.map((row, index) => {
    const bucket = records[row.id] || {};
    let trackedCount = 0;
    let presentCount = 0;
    let claritySum = 0;
    let derivSum = 0;
    let atRiskCount = 0;
    let exitMissedCount = 0;

    students.forEach((stu) => {
      const entry = bucket[stu.id];
      if (!entry) return;
      trackedCount += 1;
      if (entry.att === 'P' || entry.att === 'L') presentCount += 1;
      claritySum += Number(entry.cla) || 0;
      derivSum += Number(entry.der) || 0;
      if (entry.mas === 'A') atRiskCount += 1;
      if (entry.ext === 'P' || entry.ext === 'R') exitMissedCount += 1;
    });

    const weakCutoff = monitor.thresholds?.weakClarityThreshold ?? 3.0;
    const avgClarity = trackedCount > 0 ? claritySum / trackedCount : 0;
    const avgDerivation = trackedCount > 0 ? derivSum / trackedCount : 0;
    const isWeakTopic = trackedCount > 0 && avgClarity < weakCutoff;

    return {
      row,
      index,
      trackedCount,
      presentCount,
      avgClarity,
      avgDerivation,
      atRiskCount,
      exitMissedCount,
      isWeakTopic,
    };
  });

  const weakPeriodIds = new Set(periodInsights.filter((p) => p.isWeakTopic).map((p) => p.row.id));
  const weakPeriods = periodInsights.filter((p) => p.isWeakTopic);

  const weakCutoff = monitor.thresholds?.weakClarityThreshold ?? 3.0;
  const consecLimit = monitor.thresholds?.consecutiveLowCount ?? 3;
  const exitLimit = monitor.thresholds?.exitMissFlagCount ?? 2;

  const studentInsights: StudentInsight[] = students.map((student) => {
    let trackedPeriods = 0;
    let presentCount = 0;
    let lateCount = 0;
    let absentCount = 0;
    let claritySum = 0;
    let derivSum = 0;
    let exitTicketMisses = 0;
    let curStreak = 0;
    let maxConsecutiveLowClarity = 0;

    const unitAcc = new Map<LessonPlanRow['unit'], { cSum: number; dSum: number; count: number }>();
    ALL_UNITS.forEach((u) => unitAcc.set(u, { cSum: 0, dSum: 0, count: 0 }));

    const periodPoints: StudentInsight['periodPoints'] = [];

    rows.forEach((row, idx) => {
      const entry = records[row.id]?.[student.id];
      if (!entry) {
        curStreak = 0;
        return;
      }
      trackedPeriods += 1;
      if (entry.att === 'P') presentCount += 1;
      else if (entry.att === 'L') lateCount += 1;
      else absentCount += 1;

      const cla = Number(entry.cla) || 0;
      const der = Number(entry.der) || 0;
      claritySum += cla;
      derivSum += der;

      if (entry.ext === 'P' || entry.ext === 'R') exitTicketMisses += 1;

      if (cla < weakCutoff) {
        curStreak += 1;
        if (curStreak > maxConsecutiveLowClarity) maxConsecutiveLowClarity = curStreak;
      } else {
        curStreak = 0;
      }

      const uStat = unitAcc.get(row.unit);
      if (uStat) {
        uStat.cSum += cla;
        uStat.dSum += der;
        uStat.count += 1;
      }

      periodPoints.push({
        periodId: row.id,
        label: `P${idx + 1}`,
        unit: row.unit,
        topic: row.topic || `Period ${idx + 1}`,
        clarity: cla,
        derivation: der,
        att: entry.att,
        ext: entry.ext,
        mas: entry.mas,
      });
    });

    const attendancePct = trackedPeriods > 0 ? Math.round(((presentCount + lateCount) / trackedPeriods) * 100) : 0;
    const avgClarity = trackedPeriods > 0 ? claritySum / trackedPeriods : 0;
    const avgDerivation = trackedPeriods > 0 ? derivSum / trackedPeriods : 0;

    const riskReasons: string[] = [];
    if (maxConsecutiveLowClarity >= consecLimit) {
      riskReasons.push(`${maxConsecutiveLowClarity} consecutive periods < ${weakCutoff.toFixed(1)}/5 clarity`);
    }
    if (exitTicketMisses >= exitLimit) {
      riskReasons.push(`${exitTicketMisses} missed / re-do exit-tickets`);
    }
    if (trackedPeriods > 0 && avgClarity < Math.max(2.0, weakCutoff - 0.4) && maxConsecutiveLowClarity < consecLimit) {
      riskReasons.push(`Low avg clarity (${avgClarity.toFixed(1)}/5)`);
    }
    if (trackedPeriods >= 3 && attendancePct < 75) {
      riskReasons.push(`Attendance ${attendancePct}% (< 75%)`);
    }

    const isAtRisk = riskReasons.length > 0;
    const overallStatus: StudentInsight['overallStatus'] =
      trackedPeriods === 0 ? 'Untracked' : isAtRisk ? 'At-Risk' : avgClarity >= 4.0 ? 'Mastered' : 'Progressing';

    const unitAverages = ALL_UNITS.map((unit) => {
      const s = unitAcc.get(unit)!;
      return {
        unit,
        avgClarity: s.count > 0 ? s.cSum / s.count : 0,
        avgDerivation: s.count > 0 ? s.dSum / s.count : 0,
        count: s.count,
      };
    });

    return {
      student,
      trackedPeriods,
      presentCount,
      lateCount,
      absentCount,
      attendancePct,
      avgClarity,
      avgDerivation,
      exitTicketMisses,
      maxConsecutiveLowClarity,
      isAtRisk,
      riskReasons,
      overallStatus,
      unitAverages,
      periodPoints,
    };
  });

  const trackedStudents = studentInsights.filter((s) => s.trackedPeriods > 0);
  const classAvgClarity =
    trackedStudents.length > 0
      ? trackedStudents.reduce((acc, s) => acc + s.avgClarity, 0) / trackedStudents.length
      : 0;
  const classAvgAttendance =
    trackedStudents.length > 0
      ? Math.round(trackedStudents.reduce((acc, s) => acc + s.attendancePct, 0) / trackedStudents.length)
      : 0;
  const trackedPeriodsCount = periodInsights.filter((p) => p.trackedCount > 0).length;
  const atRiskStudents = studentInsights.filter((s) => s.isAtRisk);

  return {
    studentInsights,
    periodInsights,
    weakPeriodIds,
    weakPeriods,
    atRiskStudents,
    classAvgClarity,
    classAvgAttendance,
    trackedPeriodsCount,
  };
}

// ---------------------------------------------------------------------------
// Smart Unit & Weak-Topic Auto-Mapping
// ---------------------------------------------------------------------------

export interface MappedAssessmentScope {
  unit: LessonPlanRow['unit'];
  topic: string;
  co: string;
  bt: string;
  isWeakTopic: boolean;
  source: 'lesson_plan' | 'syllabus';
  periodId?: string;
}

function defaultCoForUnit(unit: LessonPlanRow['unit']): string {
  const idx = ALL_UNITS.indexOf(unit);
  return `CO${idx >= 0 ? idx + 1 : 1}`;
}

function splitSyllabusTopics(content: string): string[] {
  return content
    .split(/[.;\n–—]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 4 && s.length <= 120);
}

export function buildScopeTopics(
  assessmentNumber: '1' | '2',
  syllabus: SyllabusPayload,
  lessonPlan: LessonPlanPayload,
  weakPeriodIds: Set<string>,
  unit3SplitCount: number,
): MappedAssessmentScope[] {
  const rows = (lessonPlan.rows || []).filter((r) => r.topic?.trim());
  const byUnit = new Map<LessonPlanRow['unit'], LessonPlanRow[]>();
  ALL_UNITS.forEach((u) => byUnit.set(u, rows.filter((r) => r.unit === u)));

  const buildUnitItems = (unit: LessonPlanRow['unit'], subset?: LessonPlanRow[]): MappedAssessmentScope[] => {
    const unitRows = subset ?? byUnit.get(unit) ?? [];
    if (unitRows.length > 0) {
      return unitRows.map((r) => ({
        unit,
        topic: r.topic.trim(),
        co: r.coMapped?.trim() || defaultCoForUnit(unit),
        bt: r.btLevel?.trim() || 'K2',
        isWeakTopic: weakPeriodIds.has(r.id),
        source: 'lesson_plan' as const,
        periodId: r.id,
      }));
    }
    const sylUnit = syllabus.units?.find((u) => u.unit === unit);
    if (sylUnit?.content?.trim()) {
      return splitSyllabusTopics(sylUnit.content)
        .slice(0, 6)
        .map((t) => ({
          unit,
          topic: t,
          co: defaultCoForUnit(unit),
          bt: assessmentNumber === '1' ? 'K2' : 'K3',
          isWeakTopic: false,
          source: 'syllabus' as const,
        }));
    }
    if (sylUnit?.title?.trim()) {
      return [
        {
          unit,
          topic: sylUnit.title.trim(),
          co: defaultCoForUnit(unit),
          bt: assessmentNumber === '1' ? 'K2' : 'K3',
          isWeakTopic: false,
          source: 'syllabus' as const,
        },
      ];
    }
    return [
      {
        unit,
        topic: `${unit} Core Concepts`,
        co: defaultCoForUnit(unit),
        bt: 'K2',
        isWeakTopic: false,
        source: 'syllabus' as const,
      },
    ];
  };

  const u3Rows = byUnit.get('UNIT-III') || [];
  const safeSplit = Math.max(0, Math.min(u3Rows.length || 6, unit3SplitCount));

  if (assessmentNumber === '1') {
    const u3First = u3Rows.length > 0 ? u3Rows.slice(0, safeSplit) : [];
    const items = [
      ...buildUnitItems('UNIT-I'),
      ...buildUnitItems('UNIT-II'),
      ...(u3First.length > 0
        ? buildUnitItems('UNIT-III', u3First)
        : safeSplit > 0
          ? buildUnitItems('UNIT-III').slice(0, Math.min(2, safeSplit))
          : []),
    ];
    return prioritizeWeakTopics(items);
  }

  const u3Rest = u3Rows.length > 0 ? u3Rows.slice(safeSplit) : [];
  const items = [
    ...(u3Rest.length > 0
      ? buildUnitItems('UNIT-III', u3Rest)
      : buildUnitItems('UNIT-III').slice(Math.min(2, safeSplit))),
    ...buildUnitItems('UNIT-IV'),
    ...buildUnitItems('UNIT-V'),
  ];
  return prioritizeWeakTopics(items);
}

function prioritizeWeakTopics(items: MappedAssessmentScope[]): MappedAssessmentScope[] {
  const weak = items.filter((i) => i.isWeakTopic);
  const normal = items.filter((i) => !i.isWeakTopic);
  return [...weak, ...normal];
}

function pickCyclical(pool: MappedAssessmentScope[], idx: number): MappedAssessmentScope {
  if (pool.length === 0) {
    return {
      unit: 'UNIT-I',
      topic: 'Core Principle',
      co: 'CO1',
      bt: 'K2',
      isWeakTopic: false,
      source: 'syllabus',
    };
  }
  return pool[idx % pool.length];
}

const PART_A_TEMPLATES = [
  { bt: 'K1', q: (t: string) => `Define ${t} and state its primary significance.` },
  { bt: 'K2', q: (t: string) => `State the governing principle / equation associated with ${t}.` },
  { bt: 'K1', q: (t: string) => `List any two key assumptions or limitations in ${t}.` },
  { bt: 'K2', q: (t: string) => `Differentiate the primary parameters influencing ${t}.` },
  { bt: 'K2', q: (t: string) => `Briefly explain the engineering application of ${t}.` },
  { bt: 'K1', q: (t: string) => `Write the standard units and boundary conditions used in ${t}.` },
  { bt: 'K2', q: (t: string) => `Sketch a neat schematic illustrating ${t}.` },
  { bt: 'K2', q: (t: string) => `Mention two practical design considerations for ${t}.` },
  { bt: 'K3', q: (t: string) => `State the procedural step sequence to evaluate ${t}.` },
  { bt: 'K2', q: (t: string) => `Why is ${t} critical in quality or safety verification?` },
];

export function generateCiatBlueprintPaper(
  ciatNumber: '1' | '2',
  course: CourseBinder,
  syllabus: SyllabusPayload,
  lessonPlan: LessonPlanPayload,
  weakPeriodIds: Set<string>,
  unit3SplitCount: number,
): PlannedCiatPaper {
  const scope = buildScopeTopics(ciatNumber, syllabus, lessonPlan, weakPeriodIds, unit3SplitCount);

  const partA: PlannedCiatPartAItem[] = Array.from({ length: 10 }, (_, idx) => {
    const item = pickCyclical(scope, idx);
    const tpl = PART_A_TEMPLATES[idx % PART_A_TEMPLATES.length];
    const cleanTopic = item.topic.replace(/\.+$/, '');
    return {
      qNo: idx + 1,
      unit: item.unit,
      topic: cleanTopic,
      co: item.co,
      bt: tpl.bt,
      marks: '02',
      question: tpl.q(cleanTopic),
      answerKey: `${cleanTopic}: Concise definition / governing relation with SI units and relevant assumptions as covered in ${item.unit} (${course.code}).`,
      markingScheme: 'Definition / Equation: 1 Mark · Key condition / unit / sketch: 1 Mark',
      isWeakTopic: item.isWeakTopic,
    };
  });

  // Matches Sasurie CIAT format: Q11 (16), Q12 (16), Q13 (08) => Total Part B = 40, Part A = 20 => Total = 60
  const bSpecs: Array<{ qNo: number; marks: string; aBt: string; bBt: string; aIdx: number; bIdx: number }> = [
    { qNo: 11, marks: '16', aBt: 'K2', bBt: 'K3', aIdx: 0, bIdx: 1 },
    { qNo: 12, marks: '16', aBt: 'K3', bBt: 'K4', aIdx: 2, bIdx: 3 },
    { qNo: 13, marks: '08', aBt: 'K3', bBt: 'K3', aIdx: 4, bIdx: 5 },
  ];

  const partB: PlannedCiatPartBItem[] = bSpecs.map((spec) => {
    const aItem = pickCyclical(scope, spec.aIdx);
    const bItem = pickCyclical(scope, spec.bIdx);
    const aTopic = aItem.topic.replace(/\.+$/, '');
    const bTopic = bItem.topic.replace(/\.+$/, '');
    const is8 = spec.marks === '08';

    return {
      qNo: spec.qNo,
      unit: aItem.unit,
      aTopic,
      aCo: aItem.co,
      aBt: spec.aBt,
      aMarks: spec.marks,
      aQuestion: is8
        ? `Illustrate with a neat sketch and explain the analytical steps involved in ${aTopic}.`
        : `Derive the governing analytical expression for ${aTopic} with a neat labeled diagram and state all assumptions.`,
      aAnswerKey: `Step 1: Problem setup & schematic for ${aTopic}. Step 2: Governing equations & boundary conditions. Step 3: Systematic derivation/steps. Step 4: Final boxed expression and engineering interpretation.`,
      aMarkingScheme: is8
        ? 'Schematic: 2M · Step-by-step procedure: 4M · Verification / Remarks: 2M'
        : 'Diagram & Assumptions: 4M · Governing Relation: 4M · Derivation Steps: 6M · Final Result: 2M',
      aIsWeakTopic: aItem.isWeakTopic,
      bTopic,
      bCo: bItem.co,
      bBt: spec.bBt,
      bMarks: spec.marks,
      bQuestion: is8
        ? `Solve a structured engineering problem on ${bTopic} showing input data, formula substitution, and final units.`
        : `Analyze and solve a step-by-step numerical / design case on ${bTopic}. Show free-body/flow diagram, governing checks, and design recommendations.`,
      bAnswerKey: `Step 1: List given parameters with SI units for ${bTopic}. Step 2: Select governing formula & verify limits. Step 3: Intermediate numerical calculation. Step 4: Final answer with units & safety/adequacy check.`,
      bMarkingScheme: is8
        ? 'Given Data & Formula: 2M · Substitution & Calculation: 4M · Final Answer & Units: 2M'
        : 'Data & Schematic: 3M · Formula & Checks: 4M · Step-by-Step Numerical Solution: 6M · Adequacy Conclusion: 3M',
      bIsWeakTopic: bItem.isWeakTopic,
    };
  });

  return {
    ciatNumber,
    partA,
    partB,
    showAnswerKey: true,
    generatedAt: new Date().toISOString(),
  };
}

export function generateAssignmentSet(
  assignmentNumber: '1' | '2',
  course: CourseBinder,
  syllabus: SyllabusPayload,
  lessonPlan: LessonPlanPayload,
  weakPeriodIds: Set<string>,
  unit3SplitCount: number,
  remedialVariant: boolean,
): PlannedAssignmentSet {
  const scope = buildScopeTopics(assignmentNumber, syllabus, lessonPlan, weakPeriodIds, unit3SplitCount);
  const t1 = pickCyclical(scope, 0);
  const t2 = pickCyclical(scope, 1);
  const t3 = pickCyclical(scope, 2);

  const items: PlannedAssignmentItem[] = [
    {
      qNo: 1,
      category: 'Application / Design',
      unit: t1.unit,
      topic: t1.topic,
      co: t1.co,
      bt: remedialVariant ? 'K2' : 'K3',
      marks: '15',
      question: remedialVariant
        ? `[Remedial Guided Design] Using a step-by-step checklist, outline the core procedure and draw a labeled schematic for ${t1.topic} in a standard ${course.department} field scenario.`
        : `Apply the principles of ${t1.topic} to develop a complete engineering design / workflow for a realistic ${course.department} case, specifying assumptions, constraints, and code checks.`,
      answerKey: remedialVariant
        ? `Worked Key: (1) Recall definitions & standard units. (2) Neat labeled sketch. (3) Sequenced 4-step procedure covering ${t1.topic}. (4) Summary check box.`
        : `Worked Key: (1) Problem statement & boundary conditions. (2) Governing equations & codal assumptions. (3) Detailed design / layout steps for ${t1.topic}. (4) Validation against permissible limits.`,
      markingScheme: 'Concept & Setup: 4M · Procedure / Design Steps: 7M · Diagram & Verification: 4M',
      isWeakTopic: t1.isWeakTopic,
      isRemedialVariant: remedialVariant,
    },
    {
      qNo: 2,
      category: 'Step-by-Step Numerical',
      unit: t2.unit,
      topic: t2.topic,
      co: t2.co,
      bt: remedialVariant ? 'K2' : 'K3',
      marks: '15',
      question: remedialVariant
        ? `[Remedial Numerical Drill] Solve a guided two-step problem on ${t2.topic}: (a) Convert given values to SI units and select the formula; (b) Substitute step-by-step and verify the units of the result.`
        : `Formulate and solve a comprehensive numerical problem on ${t2.topic}. Present given data, governing formula, intermediate calculations, sensitivity check, and final conclusion.`,
      answerKey: remedialVariant
        ? `Worked Key: (a) Parameter list with SI conversion & exact formula identification. (b) Clean arithmetic substitution showing intermediate value. (c) Boxed final answer with unit check.`
        : `Worked Key: (1) Given data table. (2) Governing equation with assumptions. (3) Full numerical steps with intermediate values. (4) Sensitivity / sanity check & final conclusion.`,
      markingScheme: 'Given Data & Formula: 4M · Intermediate Calculations: 7M · Final Result & Units: 4M',
      isWeakTopic: t2.isWeakTopic,
      isRemedialVariant: remedialVariant,
    },
    {
      qNo: 3,
      category: 'Conceptual / Case',
      unit: t3.unit,
      topic: t3.topic,
      co: t3.co,
      bt: remedialVariant ? 'K2' : 'K4',
      marks: '10',
      question: remedialVariant
        ? `[Remedial Concept Check] Prepare a concise comparison table and key takeaways explaining common errors encountered while studying ${t3.topic}.`
        : `Critically evaluate a real-world engineering failure or optimization case involving ${t3.topic}. Recommend corrective measures grounded in ${course.code} theory.`,
      answerKey: remedialVariant
        ? `Worked Key: Key definitions, visual summary/table of ${t3.topic}, list of 3 common mistakes with corrections, and 2 short self-check answers.`
        : `Worked Key: Case background & root-cause analysis tied to ${t3.topic}, technical trade-offs, and justified engineering recommendations.`,
      markingScheme: 'Key Analysis: 4M · Justification / Corrections: 4M · Presentation & Summary: 2M',
      isWeakTopic: t3.isWeakTopic,
      isRemedialVariant: remedialVariant,
    },
  ];

  return {
    assignmentNumber,
    remedialVariant,
    showAnswerKey: true,
    items,
    generatedAt: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Conversion Helpers → Existing Sasurie Binder Templates (10, 11, 13, 14, 15, 17)
// ---------------------------------------------------------------------------

export function plannedCiatToQpPayload(paper: PlannedCiatPaper, existing: CiatQpPayload): CiatQpPayload {
  return {
    ...existing,
    ciatNumber: paper.ciatNumber,
    maxMarks: '60',
    sectionA: paper.partA.map((q) => ({
      qNo: q.qNo,
      question: q.question,
      marks: q.marks,
      bt: q.bt,
      co: q.co,
    })),
    sectionB: paper.partB.map((q) => ({
      qNo: q.qNo,
      aQuestion: q.aQuestion,
      aMarks: q.aMarks,
      aBt: q.aBt,
      aCo: q.aCo,
      bQuestion: q.bQuestion,
      bMarks: q.bMarks,
      bBt: q.bBt,
      bCo: q.bCo,
    })),
  };
}

export function plannedCiatToAnswerKeyPayload(paper: PlannedCiatPaper): AnswerKeyPayload {
  const lines: string[] = [];
  lines.push(`PART A — ANSWER KEY & MARKING SCHEME (10 × 2 = 20 Marks)`);
  lines.push('');
  paper.partA.forEach((q) => {
    lines.push(`${q.qNo}. [${q.unit} | ${q.co} | ${q.bt}${q.isWeakTopic ? ' | Weak Topic' : ''}] ${q.answerKey}`);
    lines.push(`   Marking Scheme: ${q.markingScheme}`);
  });
  lines.push('');
  lines.push(`PART B — ANSWER KEY & MARKING SCHEME (40 Marks)`);
  lines.push('');
  paper.partB.forEach((q) => {
    lines.push(`${q.qNo}(a). [${q.unit} | ${q.aCo} | ${q.aBt} | ${q.aMarks}M] ${q.aAnswerKey}`);
    lines.push(`       Marking Scheme: ${q.aMarkingScheme}`);
    lines.push(`${q.qNo}(b). [${q.unit} | ${q.bCo} | ${q.bBt} | ${q.bMarks}M] ${q.bAnswerKey}`);
    lines.push(`       Marking Scheme: ${q.bMarkingScheme}`);
    lines.push('');
  });
  return {
    title: `CIAT-${paper.ciatNumber} ANSWER KEY`,
    content: lines.join('\n').trim(),
    notes: 'Blueprint-aligned key auto-synced from Syllabus & Lesson Plan Assessment Planner.',
  };
}

export function plannedAssignmentToQpPayload(
  set: PlannedAssignmentSet,
  existing: AssignmentQpPayload,
): AssignmentQpPayload {
  return {
    ...existing,
    maxMarks: '40',
    questions: set.items.map((item) => ({
      qNo: item.qNo,
      question: `[${item.category} · ${item.marks} Marks] ${item.question}`,
      co: item.co,
      blLevel: item.bt,
    })),
  };
}

export function plannedAssignmentToAnswerKeyPayload(set: PlannedAssignmentSet): AnswerKeyPayload {
  const lines: string[] = [];
  lines.push(
    `ASSIGNMENT ${set.assignmentNumber} WORKED ANSWER KEY${set.remedialVariant ? ' (REMEDIAL VARIANT)' : ''}`,
  );
  lines.push('');
  set.items.forEach((item) => {
    lines.push(
      `Q${item.qNo}. [${item.category} | ${item.unit} | ${item.co} | ${item.bt} | ${item.marks}M${
        item.isWeakTopic ? ' | Weak Topic' : ''
      }]`,
    );
    lines.push(`Answer: ${item.answerKey}`);
    lines.push(`Marking Scheme: ${item.markingScheme}`);
    lines.push('');
  });
  return {
    title: `ASSIGNMENT ${set.assignmentNumber} ANSWER KEY`,
    content: lines.join('\n').trim(),
    notes: set.remedialVariant
      ? 'Includes targeted remedial practice guidance for At-Risk / Slow Learners.'
      : 'Synced from Assessment Planner.',
  };
}

export function buildRemedialFromWeakTopics(
  analytics: CourseMonitorAnalytics,
  existing: RemedialMeasuresPayload,
): RemedialMeasuresPayload {
  const weakList = analytics.weakPeriods
    .slice(0, 6)
    .map((p) => `${p.row.unit}: ${p.row.topic || `P${p.index + 1}`} (${p.avgClarity.toFixed(1)}/5)`)
    .join('; ');
  const atRiskCount = analytics.atRiskStudents.length;
  const totalCount = Math.max(1, analytics.studentInsights.length);
  const pct = `${Math.round((atRiskCount / totalCount) * 100)}%`;

  const actionText = weakList
    ? `Targeted revision & tutorial coaching on weak topics — ${weakList}. Daily exit-ticket re-check + guided numerical drill sheets assigned to ${atRiskCount} flagged student(s).`
    : `Small-group remedial coaching, worked problem bank, and doubt-clearing clinic arranged for ${atRiskCount} flagged student(s).`;

  const baseRows = existing.rows && existing.rows.length > 0 ? existing.rows : [];
  const nextRows = baseRows.map((r) => {
    if (/optional|re-?test/i.test(r.testName)) {
      return {
        ...r,
        failurePercent: r.failurePercent || pct,
        remedialMeasures: actionText,
        hodRemarks: r.hodRemarks || 'Verify improvement after retest.',
      };
    }
    return r;
  });

  if (!nextRows.some((r) => /optional|re-?test/i.test(r.testName))) {
    nextRows.push({
      testName: 'Optional / Re-test',
      failurePercent: pct,
      remedialMeasures: actionText,
      hodRemarks: 'Verify improvement after retest.',
    });
  }

  return { rows: nextRows };
}

export function buildSubmissionSummary(
  students: StudentRecord[],
  planner: AssessmentPlannerData,
): { a1Done: number; a2Done: number; avgA1: number; avgA2: number } {
  let a1Done = 0;
  let a2Done = 0;
  let a1Sum = 0;
  let a2Sum = 0;
  let a1Count = 0;
  let a2Count = 0;
  students.forEach((s) => {
    const rec = planner.submissions?.[s.id];
    if (!rec) return;
    if (rec.assignment1Submitted) {
      a1Done += 1;
      a1Sum += Number(rec.assignment1Mark) || 0;
      a1Count += 1;
    }
    if (rec.assignment2Submitted) {
      a2Done += 1;
      a2Sum += Number(rec.assignment2Mark) || 0;
      a2Count += 1;
    }
  });
  return {
    a1Done,
    a2Done,
    avgA1: a1Count > 0 ? a1Sum / a1Count : 0,
    avgA2: a2Count > 0 ? a2Sum / a2Count : 0,
  };
}

// ---------------------------------------------------------------------------
// Syllabus Suggestions, Assignment Check & Progress-Based Outreach Tasks
// ---------------------------------------------------------------------------

export interface SyllabusUnitAlignment {
  unit: LessonPlanRow['unit'];
  title: string;
  syllabusHours: number;
  syllabusTopics: string[];
  lessonPlanCount: number;
  deliveredCount: number;
  evaluatedCount: number;
  weakCount: number;
  avgClarity: number;
  studySuggestions: string[];
  assignmentSuggestions: Array<{
    type: 'Application / Design' | 'Numerical Problem' | 'Conceptual / Case';
    topic: string;
    prompt: string;
    co: string;
    bt: string;
  }>;
  status: 'Aligned' | 'Needs Revision' | 'Pending Tracking' | 'Missing Lesson Plan';
}

export function buildSyllabusAlignmentReport(
  course: CourseBinder,
  syllabus: SyllabusPayload,
  lessonPlan: LessonPlanPayload,
  analytics: CourseMonitorAnalytics,
): SyllabusUnitAlignment[] {
  const lpRows = lessonPlan.rows || [];
  const pMap = new Map(analytics.periodInsights.map((p) => [p.row.id, p]));

  return ALL_UNITS.map((unit, idx) => {
    const sylUnit = syllabus.units?.find((u) => u.unit === unit);
    const title = sylUnit?.title?.trim() || `${unit} Core Topics`;
    const syllabusTopics = sylUnit?.content?.trim()
      ? splitSyllabusTopics(sylUnit.content).slice(0, 8)
      : sylUnit?.title?.trim()
        ? [sylUnit.title.trim()]
        : [];
    const unitLp = lpRows.filter((r) => r.unit === unit);
    const deliveredCount = unitLp.filter((r) => Boolean(r.actualDate?.trim())).length;
    const evaluated = unitLp.map((r) => pMap.get(r.id)).filter((p): p is PeriodInsight => Boolean(p && p.trackedCount > 0));
    const weakCount = evaluated.filter((p) => p.isWeakTopic).length;
    const avgClarity =
      evaluated.length > 0 ? evaluated.reduce((sum, p) => sum + p.avgClarity, 0) / evaluated.length : 0;

    const status: SyllabusUnitAlignment['status'] =
      unitLp.length === 0
        ? 'Missing Lesson Plan'
        : weakCount > 0
          ? 'Needs Revision'
          : evaluated.length === 0
            ? 'Pending Tracking'
            : 'Aligned';

    const seedTopic = syllabusTopics[0] || unitLp[0]?.topic || title;
    const secondTopic = syllabusTopics[1] || unitLp[1]?.topic || seedTopic;
    const thirdTopic = syllabusTopics[2] || unitLp[2]?.topic || seedTopic;
    const co = `CO${idx + 1}`;

    const studySuggestions: string[] = [];
    if (weakCount > 0) {
      const weakNames = evaluated
        .filter((p) => p.isWeakTopic)
        .slice(0, 2)
        .map((p) => p.row.topic || `P${p.index + 1}`)
        .join(', ');
      studySuggestions.push(`Re-teach and issue a 1-page formula/diagram recap on flagged weak topic(s): ${weakNames}.`);
    }
    if (syllabusTopics.length > 0) {
      studySuggestions.push(`Check textbook coverage for "${seedTopic}" and give a 10-minute exit quiz.`);
    }
    if (syllabus.textBooks?.trim()) {
      studySuggestions.push(`Assign guided reading from course textbook: ${syllabus.textBooks.split('\n')[0].trim().slice(0, 90)}.`);
    } else {
      studySuggestions.push(`Share annotated lecture notes / solved examples for ${unit} in Google Classroom.`);
    }
    if (unitLp.length === 0 && syllabusTopics.length > 0) {
      studySuggestions.push(`Add ${unit} syllabus topics (${syllabusTopics.slice(0, 2).join(', ')}) into Lecture Plan (Sec. 5).`);
    }

    const assignmentSuggestions: SyllabusUnitAlignment['assignmentSuggestions'] = [
      {
        type: 'Application / Design',
        topic: seedTopic,
        prompt: `Using ${unit} syllabus principles (${seedTopic}), design or outline an engineering workflow for a practical ${course.department} problem, stating key assumptions and diagrams.`,
        co,
        bt: 'K3',
      },
      {
        type: 'Numerical Problem',
        topic: secondTopic,
        prompt: `Solve a step-by-step numerical problem on "${secondTopic}" showing given data in SI units, governing formula, intermediate calculations, and final verification.`,
        co,
        bt: 'K3',
      },
      {
        type: 'Conceptual / Case',
        topic: thirdTopic,
        prompt: `Prepare a short analytical comparison or real-world failure/optimization note explaining the significance of "${thirdTopic}" in ${course.code}.`,
        co,
        bt: idx >= 3 ? 'K4' : 'K2',
      },
    ];

    return {
      unit,
      title,
      syllabusHours: Number(sylUnit?.hours) || 9,
      syllabusTopics,
      lessonPlanCount: unitLp.length,
      deliveredCount,
      evaluatedCount: evaluated.length,
      weakCount,
      avgClarity,
      studySuggestions,
      assignmentSuggestions,
      status,
    };
  });
}

export function buildProgressBasedTasks(
  course: CourseBinder,
  period: LessonPlanRow,
  syllabus: SyllabusPayload,
): Array<{
  targetGroup: 'at-risk' | 'progressing' | 'mastered';
  unit: LessonPlanRow['unit'];
  lessonRowId: string;
  topic: string;
  title: string;
  instructions: string;
  source: 'lesson_plan' | 'syllabus';
}> {
  const topic = period.topic?.trim() || `${period.unit} Lecture Topic`;
  const ilo = period.ilo?.trim();
  const sylUnit = syllabus.units?.find((u) => u.unit === period.unit);
  const tbLine = syllabus.textBooks?.split('\n')[0]?.trim() || '';
  const dueRef = tbLine ? ` Reference: ${tbLine.slice(0, 80)}.` : '';

  return [
    {
      targetGroup: 'at-risk',
      unit: period.unit,
      lessonRowId: period.id,
      topic,
      title: `Remedial Drill: ${topic}`,
      instructions: `1) Write the 3 core definitions & governing formula for "${topic}" (${period.unit}).\n2) Redraw the key schematic/diagram neatly with labels.\n3) Solve 1 guided example step-by-step and submit for quick doubt check.${ilo ? `\nTarget outcome: ${ilo}` : ''}${dueRef}`,
      source: 'lesson_plan',
    },
    {
      targetGroup: 'progressing',
      unit: period.unit,
      lessonRowId: period.id,
      topic,
      title: `Practice Task: ${topic}`,
      instructions: `1) Complete 2 standard numerical/application problems covering "${topic}".\n2) Highlight the assumptions and unit checks used.\n3) Upload a clean PDF/photo to Google Classroom before the next class.${sylUnit?.title ? `\nSyllabus Unit: ${sylUnit.title}` : ''}${dueRef}`,
      source: 'lesson_plan',
    },
    {
      targetGroup: 'mastered',
      unit: period.unit,
      lessonRowId: period.id,
      topic,
      title: `Enrichment Challenge: ${topic}`,
      instructions: `1) Apply "${topic}" to a real-world ${course.department} case or mini design note.\n2) Summarize 1 optimization/edge case and share a 2-minute takeaway or help review a peer's solution during tutorial.`,
      source: 'syllabus',
    },
  ];
}

export function formatTaskShareMessage(
  course: CourseBinder,
  task: {
    title: string;
    targetGroup: 'at-risk' | 'progressing' | 'mastered' | 'all';
    unit: string;
    topic: string;
    instructions: string;
    dueDate?: string;
  },
  classroomUrl?: string,
): string {
  const groupLabel =
    task.targetGroup === 'at-risk'
      ? 'Support / Remedial Group'
      : task.targetGroup === 'progressing'
        ? 'Progressing Practice Group'
        : task.targetGroup === 'mastered'
          ? 'Enrichment / Peer Mentor Group'
          : 'All Students';
  const lines = [
    `${course.code} — ${course.title}`,
    `Task: ${task.title}`,
    `Unit / Topic: ${task.unit} · ${task.topic}`,
    `Group: ${groupLabel}`,
    task.dueDate ? `Due Date: ${task.dueDate}` : '',
    '',
    task.instructions,
    classroomUrl ? `\nGoogle Classroom: ${classroomUrl}` : '',
    '',
    `— ${course.facultyName || 'Course Faculty'}, ${course.department || 'Sasurie College of Engineering'}`,
  ];
  return lines.filter((l, idx) => l !== '' || idx === 5 || idx === 8).join('\n').trim();
}

export function buildGmailComposeUrl(
  subject: string,
  body: string,
  bccEmails: string[] = [],
): string {
  const cleanBcc = bccEmails.map((e) => e.trim()).filter((e) => e.includes('@')).join(',');
  const params = new URLSearchParams({
    view: 'cm',
    fs: '1',
    su: subject,
    body,
  });
  if (cleanBcc) params.set('bcc', cleanBcc);
  return `https://mail.google.com/mail/?${params.toString()}`;
}

export function buildWhatsAppShareUrl(message: string, phone?: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  const encoded = encodeURIComponent(message);
  if (digits.length >= 10) {
    const normalized = digits.length === 10 ? `91${digits}` : digits;
    return `https://wa.me/${normalized}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

// ---------------------------------------------------------------------------
// Advanced Monitoring Diagnostics & CSV Export Helpers
// ---------------------------------------------------------------------------

export interface ParameterDiagnostic {
  key: string;
  index: number;
  label: string;
  pct: number; // 0–100 normalized score
  displayValue: string;
  detail: string;
  sampleCount: number;
}

export function computeParameterBreakdown(
  students: StudentRecord[],
  lessonPlan: LessonPlanPayload,
  monitorData: StudentMonitorData,
): { totalEntries: number; diagnostics: ParameterDiagnostic[] } {
  const rows = lessonPlan.rows || [];
  const records = monitorData.records || {};
  let total = 0;
  let attOk = 0;
  let recStrong = 0;
  let focActive = 0;
  let claSum = 0;
  let derSum = 0;
  let numIndep = 0;
  let dbtEngaged = 0;
  let ntsComplete = 0;
  let extDone = 0;
  let tutDemo = 0;
  let masMastered = 0;
  let noted = 0;

  rows.forEach((row) => {
    const bucket = records[row.id];
    if (!bucket) return;
    students.forEach((stu) => {
      const e = bucket[stu.id];
      if (!e) return;
      total += 1;
      if (e.att === 'P' || e.att === 'L') attOk += 1;
      if (e.rec === 'S') recStrong += 1;
      if (e.foc === 'A') focActive += 1;
      claSum += Number(e.cla) || 0;
      derSum += Number(e.der) || 0;
      if (e.num === 'I') numIndep += 1;
      if (e.dbt === 'H' || e.dbt === 'M') dbtEngaged += 1;
      if (e.nts === 'C') ntsComplete += 1;
      if (e.ext === 'D') extDone += 1;
      if (e.tut === 'D') tutDemo += 1;
      if (e.mas === 'M') masMastered += 1;
      if (e.note && e.note.trim()) noted += 1;
    });
  });

  const pctOf = (n: number) => (total > 0 ? Math.round((n / total) * 100) : 0);
  const claAvg = total > 0 ? claSum / total : 0;
  const derAvg = total > 0 ? derSum / total : 0;

  const diagnostics: ParameterDiagnostic[] = [
    { key: 'att', index: 1, label: 'Attendance & Punctuality', pct: pctOf(attOk), displayValue: `${pctOf(attOk)}%`, detail: `${attOk}/${total} present or late`, sampleCount: total },
    { key: 'rec', index: 2, label: 'Prerequisite Recall (Strong)', pct: pctOf(recStrong), displayValue: `${pctOf(recStrong)}%`, detail: `${recStrong}/${total} strong recall`, sampleCount: total },
    { key: 'foc', index: 3, label: 'Active Focus & Attention', pct: pctOf(focActive), displayValue: `${pctOf(focActive)}%`, detail: `${focActive}/${total} actively focused`, sampleCount: total },
    { key: 'cla', index: 4, label: 'Core Theory Clarity', pct: Math.round((claAvg / 5) * 100), displayValue: total > 0 ? `${claAvg.toFixed(2)}/5` : '—', detail: 'Target ≥ 3.5 / 5', sampleCount: total },
    { key: 'der', index: 5, label: 'Derivation Comprehension', pct: Math.round((derAvg / 5) * 100), displayValue: total > 0 ? `${derAvg.toFixed(2)}/5` : '—', detail: 'Target ≥ 3.2 / 5', sampleCount: total },
    { key: 'num', index: 6, label: 'Numerical Independence', pct: pctOf(numIndep), displayValue: `${pctOf(numIndep)}%`, detail: `${numIndep}/${total} independent`, sampleCount: total },
    { key: 'dbt', index: 7, label: 'Doubt Interaction (Hi/Mod)', pct: pctOf(dbtEngaged), displayValue: `${pctOf(dbtEngaged)}%`, detail: `${dbtEngaged}/${total} interactive`, sampleCount: total },
    { key: 'nts', index: 8, label: 'Complete Notes & Sketches', pct: pctOf(ntsComplete), displayValue: `${pctOf(ntsComplete)}%`, detail: `${ntsComplete}/${total} complete`, sampleCount: total },
    { key: 'ext', index: 9, label: 'Exit-Ticket Completion', pct: pctOf(extDone), displayValue: `${pctOf(extDone)}%`, detail: `${extDone}/${total} done`, sampleCount: total },
    { key: 'tut', index: 10, label: 'Tutorial Application Ready', pct: pctOf(tutDemo), displayValue: `${pctOf(tutDemo)}%`, detail: `${tutDemo}/${total} demonstrated`, sampleCount: total },
    { key: 'mas', index: 11, label: 'Topic Mastery (Mastered)', pct: pctOf(masMastered), displayValue: `${pctOf(masMastered)}%`, detail: `${masMastered}/${total} mastered`, sampleCount: total },
    { key: 'note', index: 12, label: 'Faculty Observation Logged', pct: pctOf(noted), displayValue: `${noted}`, detail: `${noted}/${total} entries noted`, sampleCount: total },
  ];

  return { totalEntries: total, diagnostics };
}

function escapeCsvCell(v: string | number | undefined | null): string {
  const s = String(v ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildMonitorCsv(
  students: StudentRecord[],
  lessonPlan: LessonPlanPayload,
  monitorData: StudentMonitorData,
  analytics: CourseMonitorAnalytics,
  mode: 'summary' | 'period',
  activePeriodId?: string,
): string {
  if (mode === 'period' && activePeriodId) {
    const period = (lessonPlan.rows || []).find((r) => r.id === activePeriodId);
    const bucket = monitorData.records[activePeriodId] || {};
    const header = [
      'Reg No',
      'Student Name',
      'Unit',
      'Period Topic',
      'Attendance',
      'Recall',
      'Focus',
      'Clarity (1-5)',
      'Derivation (1-5)',
      'Numerical',
      'Doubts',
      'Notes',
      'Exit Ticket',
      'Tutorial',
      'Mastery',
      'Observation Note',
    ];
    const rows = students.map((stu) => {
      const e = bucket[stu.id];
      return [
        stu.regNo,
        stu.name,
        period?.unit || '',
        period?.topic || '',
        e?.att || '',
        e?.rec || '',
        e?.foc || '',
        e?.cla ?? '',
        e?.der ?? '',
        e?.num || '',
        e?.dbt || '',
        e?.nts || '',
        e?.ext || '',
        e?.tut || '',
        e?.mas || '',
        e?.note || '',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    return [header.map(escapeCsvCell).join(','), ...rows].join('\n');
  }

  const header = [
    'Reg No',
    'Student Name',
    'Tracked Periods',
    'Attendance %',
    'Avg Clarity (/5)',
    'Avg Derivation (/5)',
    'Exit-Ticket Misses',
    'Max Consecutive Low',
    'Status',
    'At-Risk Reasons',
    'CIAT 1',
    'CIAT 2',
    'Assignment 1',
    'Assignment 2',
    'Remedial Log Count',
    'Pinned',
  ];
  const pinned = new Set(monitorData.pinnedStudentIds || []);
  const rows = analytics.studentInsights.map((s) => {
    const marks = monitorData.marksOverlay?.[s.student.id] || {};
    const logs = monitorData.remedialLogs?.[s.student.id]?.length || 0;
    return [
      s.student.regNo,
      s.student.name,
      s.trackedPeriods,
      s.attendancePct,
      s.trackedPeriods > 0 ? s.avgClarity.toFixed(2) : '',
      s.trackedPeriods > 0 ? s.avgDerivation.toFixed(2) : '',
      s.exitTicketMisses,
      s.maxConsecutiveLowClarity,
      s.overallStatus,
      s.riskReasons.join('; '),
      marks.ciat1 ?? '',
      marks.ciat2 ?? '',
      marks.assignment1 ?? '',
      marks.assignment2 ?? '',
      logs,
      pinned.has(s.student.id) ? 'Yes' : 'No',
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  return [header.map(escapeCsvCell).join(','), ...rows].join('\n');
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.replace(/[^a-zA-Z0-9._-]+/g, '_');
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}


