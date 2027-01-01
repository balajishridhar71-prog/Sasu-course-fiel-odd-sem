import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCheck,
  Download,
  FileDown,
  Grid3X3,
  ListChecks,
  Pin,
  Plus,
  Printer,
  Save,
  Search,
  Send,
  Trash2,
  UserCheck,
  Wrench,
  X,
} from 'lucide-react';
import {
  type AssessmentPlannerData,
  type AttentionLevel,
  type AttendanceStatus,
  type CourseBinder,
  createDefaultStudentPeriodEntry,
  createDefaultSyllabus,
  type DoubtLevel,
  type ExitTicketStatus,
  type LessonPlanPayload,
  type LessonPlanRow,
  type MasteryStatus,
  type NotesAccuracy,
  type NumericalReadiness,
  type RecallLevel,
  type RemedialActionLog,
  type StudentMonitorData,
  type StudentPeriodEntry,
  type StudentRecord,
  type SyllabusPayload,
  type TutorialAbility,
  type UnderstandingScore,
} from '../types/iqac';
import {
  ALL_UNITS,
  buildMonitorCsv,
  buildSyllabusAlignmentReport,
  computeMasteryFromEntry,
  computeMonitorAnalytics,
  type StudentInsight,
  triggerCsvDownload,
} from '../lib/studentAnalytics';
import { StudentTasksOutreachPanel } from './StudentTasksOutreachPanel';
import { StudentToolsPanel } from './StudentToolsPanel';
import { UndoRedoControls } from './UndoRedoControls';

interface StudentMonitorViewProps {
  course: CourseBinder;
  students: StudentRecord[];
  syllabus?: SyllabusPayload;
  lessonPlan: LessonPlanPayload;
  monitorData: StudentMonitorData;
  plannerData: AssessmentPlannerData;
  saving: boolean;
  onChange: (next: StudentMonitorData) => void;
  onSave: (next?: StudentMonitorData) => Promise<void>;
  onSyncAtRiskToRetest: (flaggedStudentIds: string[], weakTopicSummary: string) => Promise<void>;
  onJumpToSection: (
    section:
      | 'nominal_list'
      | 'syllabus'
      | 'lesson_plan'
      | 'assignment_qp'
      | 'retest_slow_learners'
      | 'remedial_measures',
  ) => void;
  onExportSummaryPdf: () => void;
  onExportSummaryWord: () => void;
  onToast?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const ATT_OPTS: Array<{ v: AttendanceStatus; label: string; short: string }> = [
  { v: 'P', label: 'Present', short: 'P' },
  { v: 'L', label: 'Late', short: 'L' },
  { v: 'A', label: 'Absent', short: 'A' },
];
const REC_OPTS: Array<{ v: RecallLevel; label: string; short: string }> = [
  { v: 'S', label: 'Strong', short: 'Str' },
  { v: 'B', label: 'Brush-Up', short: 'Br' },
  { v: 'W', label: 'Weak', short: 'Wk' },
];
const FOC_OPTS: Array<{ v: AttentionLevel; label: string; short: string }> = [
  { v: 'A', label: 'Active', short: 'Act' },
  { v: 'P', label: 'Passive', short: 'Pas' },
  { v: 'D', label: 'Distracted', short: 'Dis' },
];
const NUM_OPTS: Array<{ v: NumericalReadiness; label: string; short: string }> = [
  { v: 'I', label: 'Independent', short: 'Ind' },
  { v: 'G', label: 'Guided', short: 'Gdd' },
  { v: 'S', label: 'Struggling', short: 'Str' },
];
const DBT_OPTS: Array<{ v: DoubtLevel; label: string; short: string }> = [
  { v: 'H', label: 'High', short: 'Hi' },
  { v: 'M', label: 'Moderate', short: 'Md' },
  { v: 'N', label: 'None', short: 'No' },
];
const NTS_OPTS: Array<{ v: NotesAccuracy; label: string; short: string }> = [
  { v: 'C', label: 'Complete', short: 'Cmp' },
  { v: 'P', label: 'Partial', short: 'Par' },
  { v: 'I', label: 'Incomplete', short: 'Inc' },
];
const EXT_OPTS: Array<{ v: ExitTicketStatus; label: string; short: string }> = [
  { v: 'D', label: 'Done', short: 'Dn' },
  { v: 'P', label: 'Pending', short: 'Pd' },
  { v: 'R', label: 'Re-do', short: 'Re' },
];
const TUT_OPTS: Array<{ v: TutorialAbility; label: string; short: string }> = [
  { v: 'D', label: 'Demonstrated', short: 'Dem' },
  { v: 'V', label: 'Developing', short: 'Dev' },
  { v: 'N', label: 'Needs Support', short: 'Sup' },
];
const MAS_OPTS: Array<{ v: MasteryStatus; label: string }> = [
  { v: 'M', label: 'Mastered' },
  { v: 'P', label: 'Progressing' },
  { v: 'A', label: 'At-Risk' },
];

function masteryClasses(m: MasteryStatus) {
  if (m === 'M') return 'bg-emerald-50 text-emerald-800 border-emerald-300';
  if (m === 'A') return 'bg-rose-50 text-rose-800 border-rose-300';
  return 'bg-amber-50 text-amber-800 border-amber-300';
}

function scoreHeatBg(score: number): string {
  if (score <= 0) return 'bg-slate-50 text-slate-400';
  if (score >= 4.2) return 'bg-emerald-100 text-emerald-900';
  if (score >= 3.5) return 'bg-emerald-50 text-emerald-800';
  if (score >= 3.0) return 'bg-amber-50 text-amber-900';
  if (score >= 2.0) return 'bg-orange-100 text-orange-900';
  return 'bg-rose-100 text-rose-900';
}

function QuickToggleGroup<T extends string>({
  options,
  value,
  onSelect,
  toneFn,
  ariaLabel,
}: {
  options: Array<{ v: T; label: string; short: string }>;
  value: T;
  onSelect: (v: T) => void;
  toneFn?: (v: T) => string;
  ariaLabel: string;
}) {
  return (
    <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden" role="group" aria-label={ariaLabel}>
      {options.map((opt) => {
        const active = opt.v === value;
        const activeCls = toneFn
          ? toneFn(opt.v)
          : 'bg-[#1B365D] text-white';
        return (
          <button
            key={opt.v}
            type="button"
            title={opt.label}
            onClick={() => onSelect(opt.v)}
            className={`px-1.5 py-1 text-[10px] font-medium leading-none transition-colors border-r last:border-r-0 border-slate-200 dark:border-slate-700 ${
              active ? activeCls : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {opt.short}
          </button>
        );
      })}
    </div>
  );
}

function ScorePicker({
  value,
  onSelect,
  ariaLabel,
}: {
  value: UnderstandingScore;
  onSelect: (v: UnderstandingScore) => void;
  ariaLabel: string;
}) {
  return (
    <div className="inline-flex rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden" role="group" aria-label={ariaLabel}>
      {([1, 2, 3, 4, 5] as UnderstandingScore[]).map((n) => {
        const active = n === value;
        const cls = !active
          ? 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
          : n >= 4
            ? 'bg-emerald-600 text-white'
            : n === 3
              ? 'bg-amber-500 text-white'
              : 'bg-rose-600 text-white';
        return (
          <button
            key={n}
            type="button"
            onClick={() => onSelect(n)}
            className={`w-5 py-1 text-[10px] font-mono tabular-nums font-semibold leading-none border-r last:border-r-0 border-slate-200 dark:border-slate-700 transition-colors ${cls}`}
          >
            {n}
          </button>
        );
      })}
    </div>
  );
}

export const StudentMonitorView: React.FC<StudentMonitorViewProps> = ({
  course,
  students,
  syllabus,
  lessonPlan,
  monitorData,
  plannerData,
  saving,
  onChange,
  onSave,
  onSyncAtRiskToRetest,
  onJumpToSection,
  onExportSummaryPdf,
  onExportSummaryWord,
  onToast,
}) => {
  const periods = useMemo(() => lessonPlan.rows || [], [lessonPlan.rows]);
  const syllabusData = useMemo(() => syllabus || createDefaultSyllabus(), [syllabus]);
  const [subTab, setSubTab] = useState<'grid' | 'heatmap' | 'tasks' | 'tools'>('grid');
  const [unitFilter, setUnitFilter] = useState<'ALL' | LessonPlanRow['unit']>('ALL');
  const [selectedPeriodId, setSelectedPeriodId] = useState<string>(periods[0]?.id || '');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'at-risk' | 'progressing' | 'mastered' | 'pinned'>('all');
  const [drawerStudentId, setDrawerStudentId] = useState<string | null>(null);
  const [syncingFlags, setSyncingFlags] = useState(false);

  const pinnedIds = useMemo(() => monitorData.pinnedStudentIds || [], [monitorData.pinnedStudentIds]);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  // Drawer remedial log form state
  const [newLogTopic, setNewLogTopic] = useState('');
  const [newLogAction, setNewLogAction] = useState('');
  const [newLogOutcome, setNewLogOutcome] = useState('');

  const filteredPeriods = useMemo(
    () => (unitFilter === 'ALL' ? periods : periods.filter((p) => p.unit === unitFilter)),
    [periods, unitFilter],
  );

  const activePeriod =
    filteredPeriods.find((p) => p.id === selectedPeriodId) ||
    filteredPeriods[0] ||
    periods.find((p) => p.id === selectedPeriodId) ||
    periods[0] ||
    null;

  const analytics = useMemo(
    () => computeMonitorAnalytics(students, lessonPlan, monitorData),
    [students, lessonPlan, monitorData],
  );

  const syllabusAlignment = useMemo(
    () => buildSyllabusAlignmentReport(course, syllabusData, lessonPlan, analytics),
    [course, syllabusData, lessonPlan, analytics],
  );

  const matchingSyllabusUnit = useMemo(
    () => (activePeriod ? syllabusData.units?.find((u) => u.unit === activePeriod.unit) : undefined),
    [syllabusData, activePeriod],
  );

  const periodIndexMap = useMemo(
    () => new Map(periods.map((p, idx) => [p.id, idx])),
    [periods],
  );

  const periodInsightMap = useMemo(
    () => new Map(analytics.periodInsights.map((p) => [p.row.id, p])),
    [analytics.periodInsights],
  );

  const studentInsightMap = useMemo(
    () => new Map(analytics.studentInsights.map((s) => [s.student.id, s])),
    [analytics.studentInsights],
  );

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q) && !s.regNo.toLowerCase().includes(q)) return false;
      if (statusFilter === 'all') return true;
      const insight = studentInsightMap.get(s.id);
      if (!insight) return false;
      if (statusFilter === 'at-risk') return insight.isAtRisk;
      if (statusFilter === 'pinned') return pinnedSet.has(s.id);
      if (statusFilter === 'mastered') return insight.overallStatus === 'Mastered';
      if (statusFilter === 'progressing') return insight.overallStatus === 'Progressing';
      return true;
    });
  }, [students, search, statusFilter, studentInsightMap, pinnedSet]);

  const togglePinStudent = (studentId: string) => {
    const next = pinnedSet.has(studentId)
      ? pinnedIds.filter((id) => id !== studentId)
      : [...pinnedIds, studentId];
    onChange({ ...monitorData, pinnedStudentIds: next });
  };

  const handleBulkQuickAction = (action: string) => {
    if (!activePeriod || !action || students.length === 0) return;
    const prevBucket = monitorData.records[activePeriod.id] || {};
    const nextBucket: Record<string, StudentPeriodEntry> = { ...prevBucket };

    if (action === 'clear') {
      const nextRecords = { ...monitorData.records };
      delete nextRecords[activePeriod.id];
      onChange({ ...monitorData, records: nextRecords });
      onToast?.('Cleared entries for active period. Click Undo to restore.', 'info');
      return;
    }

    if (action === 'copy_prev_att') {
      const idx = periods.findIndex((p) => p.id === activePeriod.id);
      if (idx <= 0) {
        onToast?.('No previous period available to copy attendance from.', 'info');
        return;
      }
      const prevPeriodBucket = monitorData.records[periods[idx - 1].id] || {};
      students.forEach((s) => {
        const src = prevPeriodBucket[s.id];
        if (!src) return;
        const cur = nextBucket[s.id] || createDefaultStudentPeriodEntry();
        nextBucket[s.id] = { ...cur, att: src.att };
      });
      onChange({ ...monitorData, records: { ...monitorData.records, [activePeriod.id]: nextBucket } });
      onToast?.('Copied attendance from previous period.', 'success');
      return;
    }

    students.forEach((s) => {
      const cur = nextBucket[s.id] || createDefaultStudentPeriodEntry();
      if (action === 'all_present') nextBucket[s.id] = { ...cur, att: 'P' };
      else if (action === 'all_absent') nextBucket[s.id] = { ...cur, att: 'A' };
      else if (action === 'all_exit_pending') {
        const updated = { ...cur, ext: 'P' as ExitTicketStatus };
        updated.mas = computeMasteryFromEntry(updated);
        nextBucket[s.id] = updated;
      } else if (action === 'all_exit_done') {
        const updated = { ...cur, ext: 'D' as ExitTicketStatus };
        updated.mas = computeMasteryFromEntry(updated);
        nextBucket[s.id] = updated;
      }
    });
    onChange({ ...monitorData, records: { ...monitorData.records, [activePeriod.id]: nextBucket } });
    onToast?.('Applied bulk quick-fill to active period.', 'success');
  };

  const handlePeriodReflectionChange = (periodId: string, note: string) => {
    onChange({
      ...monitorData,
      periodNotes: {
        ...(monitorData.periodNotes || {}),
        [periodId]: note,
      },
    });
  };

  const updateEntry = (periodId: string, studentId: string, patch: Partial<StudentPeriodEntry>) => {
    const currentBucket = monitorData.records[periodId] || {};
    const existing = currentBucket[studentId] || createDefaultStudentPeriodEntry();
    const merged: StudentPeriodEntry = { ...existing, ...patch };
    if (patch.mas === undefined && (patch.cla !== undefined || patch.der !== undefined || patch.ext !== undefined || patch.num !== undefined)) {
      merged.mas = computeMasteryFromEntry(merged);
    }
    if (merged.note === '') delete merged.note;
    onChange({
      ...monitorData,
      records: {
        ...monitorData.records,
        [periodId]: {
          ...currentBucket,
          [studentId]: merged,
        },
      },
    });
  };

  const handleMarkAllUnderstood = () => {
    if (!activePeriod || students.length === 0) return;
    const nextBucket: Record<string, StudentPeriodEntry> = { ...(monitorData.records[activePeriod.id] || {}) };
    students.forEach((s) => {
      const prevNote = nextBucket[s.id]?.note;
      const entry: StudentPeriodEntry = {
        att: 'P',
        rec: 'S',
        foc: 'A',
        cla: 5,
        der: 4,
        num: 'I',
        dbt: 'M',
        nts: 'C',
        ext: 'D',
        tut: 'D',
        mas: 'M',
        ...(prevNote ? { note: prevNote } : {}),
      };
      nextBucket[s.id] = entry;
    });
    onChange({
      ...monitorData,
      records: {
        ...monitorData.records,
        [activePeriod.id]: nextBucket,
      },
    });
  };

  const handleSyncFlags = async () => {
    setSyncingFlags(true);
    try {
      const flaggedIds = analytics.atRiskStudents.map((s) => s.student.id);
      const summary = analytics.weakPeriods
        .slice(0, 5)
        .map((p) => `${p.row.unit}: ${p.row.topic || `P${p.index + 1}`}`)
        .join('; ');
      await onSyncAtRiskToRetest(flaggedIds, summary);
    } finally {
      setSyncingFlags(false);
    }
  };

  const drawerInsight: StudentInsight | null = drawerStudentId
    ? studentInsightMap.get(drawerStudentId) || null
    : null;

  const handleAddRemedialLog = (studentId: string) => {
    if (!newLogAction.trim()) return;
    const entry: RemedialActionLog = {
      id: `rem-${Date.now().toString(36)}`,
      date: new Date().toLocaleDateString('en-GB'),
      topic: newLogTopic.trim() || activePeriod?.topic || 'General Review',
      action: newLogAction.trim(),
      outcome: newLogOutcome.trim() || 'Pending follow-up',
    };
    const prev = monitorData.remedialLogs[studentId] || [];
    onChange({
      ...monitorData,
      remedialLogs: {
        ...monitorData.remedialLogs,
        [studentId]: [entry, ...prev],
      },
    });
    setNewLogTopic('');
    setNewLogAction('');
    setNewLogOutcome('');
  };

  const handleRemoveRemedialLog = (studentId: string, logId: string) => {
    const prev = monitorData.remedialLogs[studentId] || [];
    onChange({
      ...monitorData,
      remedialLogs: {
        ...monitorData.remedialLogs,
        [studentId]: prev.filter((l) => l.id !== logId),
      },
    });
  };

  const handleOverlayMarkChange = (
    studentId: string,
    field: 'ciat1' | 'ciat2' | 'assignment1' | 'assignment2',
    raw: string,
  ) => {
    const val: number | '' = raw === '' ? '' : Math.max(0, Math.min(100, Number(raw) || 0));
    const prevOverlay = monitorData.marksOverlay || {};
    onChange({
      ...monitorData,
      marksOverlay: {
        ...prevOverlay,
        [studentId]: {
          ...(prevOverlay[studentId] || {}),
          [field]: val,
        },
      },
    });
  };

  const activePeriodInsight = activePeriod ? periodInsightMap.get(activePeriod.id) : undefined;

  return (
    <div className="no-print max-w-[1400px] w-full mx-auto px-5 py-5 space-y-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            Student Understanding Monitor
          </h1>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-1.5">
            <span className="font-mono font-medium text-[#1B365D] dark:text-sky-400">{course.code}</span>
            <span aria-hidden="true">·</span>
            <span>{course.title}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{students.length} students (Sec. 2)</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{periods.length} lecture periods (Sec. 5)</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <UndoRedoControls size="sm" showLabels />
          <button
            type="button"
            onClick={() => {
              const csv = buildMonitorCsv(students, lessonPlan, monitorData, analytics, 'summary');
              triggerCsvDownload(`${course.code}_Student_Monitor_Summary.csv`, csv);
              onToast?.('Downloaded Student Monitor Summary CSV.', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            CSV
          </button>
          <button
            type="button"
            onClick={onExportSummaryWord}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-blue-900 dark:text-blue-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-blue-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
            Summary Word
          </button>
          <button
            type="button"
            onClick={onExportSummaryPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-900 dark:text-rose-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-rose-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
            Summary PDF
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void onSave()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-[#059669] to-[#0D9488] rounded-md hover:from-[#047857] hover:to-[#0F766E] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving…' : 'Save Monitor'}
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Tracked Periods</div>
          <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
            {analytics.trackedPeriodsCount}
            <span className="text-sm font-normal text-slate-400 dark:text-slate-500"> / {periods.length}</span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Class Clarity Average</div>
          <div className="text-2xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
            {analytics.classAvgClarity > 0 ? analytics.classAvgClarity.toFixed(2) : '—'}
            <span className="text-sm font-normal text-slate-400 dark:text-slate-500"> / 5.0</span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">At-Risk / Slow Learners</div>
          <div className={`text-2xl font-semibold tabular-nums mt-0.5 ${analytics.atRiskStudents.length > 0 ? 'text-rose-700 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {analytics.atRiskStudents.length}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
              {analytics.atRiskStudents.length > 0 ? 'Flagged' : 'None flagged'}
            </span>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-4 py-3">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Weak Topics (&lt; {(monitorData.thresholds?.weakClarityThreshold ?? 3.0).toFixed(1)} / 5)</div>
          <div className={`text-2xl font-semibold tabular-nums mt-0.5 ${analytics.weakPeriods.length > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
            {analytics.weakPeriods.length}
            <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ml-1.5">
              {analytics.weakPeriods.length > 0 ? 'Needs revision' : 'All clear'}
            </span>
          </div>
        </div>
      </div>

      {/* Unit-Wise Lesson Plan Progression Strip (Sec. 5 ↔ Sec. 4 Connectivity) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <BookOpen className="w-3.5 h-3.5 text-[#1B365D] dark:text-sky-400" />
            Lesson Plan Evaluation Progress by Unit (Sec. 5 ↔ Sec. 4)
            {unitFilter !== 'ALL' && (
              <button
                type="button"
                onClick={() => setUnitFilter('ALL')}
                className="text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:underline ml-1"
              >
                Show all units
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <UndoRedoControls />
            <button
              type="button"
              onClick={() => onJumpToSection('syllabus')}
              className="font-medium text-[#1B365D] dark:text-sky-400 hover:underline"
            >
              Open Sec. 4 Syllabus
            </button>
            <button
              type="button"
              onClick={() => onJumpToSection('lesson_plan')}
              className="font-medium text-[#1B365D] dark:text-sky-400 hover:underline"
            >
              Open Sec. 5 Lesson Plan
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {syllabusAlignment.map((u) => {
            const isSelected = unitFilter === u.unit;
            const evalPct = u.lessonPlanCount > 0 ? Math.round((u.evaluatedCount / u.lessonPlanCount) * 100) : 0;
            const barColor =
              u.weakCount > 0
                ? 'bg-amber-500'
                : u.evaluatedCount > 0
                  ? 'bg-emerald-500'
                  : 'bg-slate-300';
            const statusText =
              u.status === 'Needs Revision'
                ? 'text-amber-800'
                : u.status === 'Aligned'
                  ? 'text-emerald-700'
                  : u.status === 'Missing Lesson Plan'
                    ? 'text-rose-700'
                    : 'text-slate-500';
            return (
              <button
                key={u.unit}
                type="button"
                onClick={() => {
                  const nextFilter = isSelected ? 'ALL' : u.unit;
                  setUnitFilter(nextFilter);
                  if (nextFilter !== 'ALL') {
                    const firstInUnit = periods.find((p) => p.unit === nextFilter);
                    if (firstInUnit) setSelectedPeriodId(firstInUnit.id);
                  }
                }}
                className={`text-left rounded-md border p-2.5 transition-colors ${
                  isSelected
                    ? 'border-[#1B365D] dark:border-sky-400 bg-sky-50/60 dark:bg-sky-950/40 ring-1 ring-[#1B365D]/20 dark:ring-sky-400/25'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/40 dark:bg-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold font-mono text-[#1B365D] dark:text-sky-400">{u.unit}</span>
                  <span className={`text-[10px] font-semibold ${statusText}`}>{u.status}</span>
                </div>
                <div className="text-[11px] text-slate-700 dark:text-slate-200 truncate mt-0.5" title={u.title}>
                  {u.title}
                </div>
                <div className="mt-2 h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                  <div className={`h-full ${barColor} transition-all`} style={{ width: `${evalPct}%` }} />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>
                    {u.evaluatedCount}/{u.lessonPlanCount} eval · {u.deliveredCount} taught
                  </span>
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {u.avgClarity > 0 ? `${u.avgClarity.toFixed(1)}/5` : '—'}
                  </span>
                </div>
                {u.weakCount > 0 && (
                  <div className="text-[10px] font-medium text-amber-800 dark:text-amber-300 mt-0.5">
                    {u.weakCount} weak topic{u.weakCount > 1 ? 's' : ''} flagged
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Empty States when Section 2 or Section 5 missing */}
      {(students.length === 0 || periods.length === 0) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Sync Nominal Roll &amp; Lecture Plan first</h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {students.length === 0 && periods.length === 0
                ? 'Add students in Section 2 (Student Nominal List) and topics in Section 5 (Lecture Plan) to unlock tracking.'
                : students.length === 0
                  ? 'Add students in Section 2 (Student Nominal List) to start daily understanding tracking.'
                  : 'Add scheduled periods in Section 5 (Lecture Plan) to track student understanding per lecture.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {students.length === 0 && (
              <button
                type="button"
                onClick={() => onJumpToSection('nominal_list')}
                className="px-3.5 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
              >
                Open Student Nominal List
              </button>
            )}
            {periods.length === 0 && (
              <button
                type="button"
                onClick={() => onJumpToSection('lesson_plan')}
                className="px-3.5 py-2 text-xs font-medium text-[#1B365D] bg-sky-50 border border-sky-200 rounded-md hover:bg-sky-100"
              >
                Open Lecture Plan
              </button>
            )}
          </div>
        </div>
      )}

      {/* Keep Syllabus check & Tasks panel accessible even before nominal list / lesson plan are populated */}
      {(students.length === 0 || periods.length === 0) && (
        <StudentTasksOutreachPanel
          course={course}
          students={students}
          syllabus={syllabusData}
          lessonPlan={lessonPlan}
          activePeriod={activePeriod}
          monitorData={monitorData}
          analytics={analytics}
          onChange={onChange}
          onJumpToSection={onJumpToSection}
          onToast={onToast}
        />
      )}

      {/* Segmented View Bar & Action Controls */}
      {students.length > 0 && periods.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              <button
                type="button"
                onClick={() => setSubTab('grid')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  subTab === 'grid' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ListChecks className="w-3.5 h-3.5" />
                Daily 12-Parameter Grid
              </button>
              <button
                type="button"
                onClick={() => setSubTab('heatmap')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  subTab === 'heatmap' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
                Two-Way Heatmap &amp; Alerts
              </button>
              <button
                type="button"
                onClick={() => setSubTab('tasks')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  subTab === 'tasks' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                Tasks, Classroom &amp; Syllabus
                {(monitorData.tasks?.length || 0) > 0 && (
                  <span className="ml-0.5 text-[10px] font-mono tabular-nums text-sky-700 dark:text-sky-400">
                    ({monitorData.tasks?.length})
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSubTab('tools')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  subTab === 'tools' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Wrench className="w-3.5 h-3.5" />
                Tools &amp; Analytics
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search reg. no. or name..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 w-48 focus:outline-none focus:ring-2 focus:ring-sky-200 dark:focus:ring-sky-700"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <option value="all">All students ({students.length})</option>
                <option value="at-risk">At-Risk ({analytics.atRiskStudents.length})</option>
                <option value="pinned">Watchlist / Pinned ({pinnedIds.length})</option>
                <option value="progressing">Progressing</option>
                <option value="mastered">Mastered</option>
              </select>
              <button
                type="button"
                disabled={syncingFlags || analytics.atRiskStudents.length === 0}
                onClick={() => void handleSyncFlags()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-900 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100 disabled:opacity-45 transition-colors whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5" />
                {syncingFlags
                  ? 'Syncing…'
                  : `Sync At-Risk (${analytics.atRiskStudents.length}) to Sec. 10 & 17`}
              </button>
            </div>
          </div>

          {subTab === 'grid' && activePeriod && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              {/* Period Selector & Bulk Action Toolbar */}
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <label className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    Lecture Period{unitFilter !== 'ALL' ? ` (${unitFilter})` : ''}:
                  </label>
                  <select
                    value={activePeriod.id}
                    onChange={(e) => setSelectedPeriodId(e.target.value)}
                    className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 max-w-md"
                  >
                    {(filteredPeriods.length > 0 ? filteredPeriods : periods).map((p) => {
                      const globalIdx = periodIndexMap.get(p.id) ?? 0;
                      const info = periodInsightMap.get(p.id);
                      const weakTag = info?.isWeakTopic ? ' [WEAK TOPIC]' : '';
                      return (
                        <option key={p.id} value={p.id}>
                          P{globalIdx + 1} · {p.unit} · {p.plannedDate || 'TBD'} — {p.topic || '(Untitled Topic)'}{weakTag}
                        </option>
                      );
                    })}
                  </select>
                  {activePeriodInsight?.isWeakTopic && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      Weak Topic ({activePeriodInsight.avgClarity.toFixed(1)}/5) — Needs Revision
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <UndoRedoControls />
                  <select
                    value=""
                    aria-label="Bulk quick-fill action"
                    onChange={(e) => {
                      handleBulkQuickAction(e.target.value);
                      e.currentTarget.value = '';
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                  >
                    <option value="">Quick-Fill…</option>
                    <option value="all_present">Mark All Present</option>
                    <option value="all_absent">Mark All Absent</option>
                    <option value="all_exit_done">Mark All Exit-Ticket Done</option>
                    <option value="all_exit_pending">Mark All Exit-Ticket Pending</option>
                    <option value="copy_prev_att">Copy Prev Period Attendance</option>
                    <option value="clear">Clear Current Period</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setSubTab('tasks')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B365D] dark:text-sky-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-sky-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Assign Task
                  </button>
                  <button
                    type="button"
                    onClick={handleMarkAllUnderstood}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] transition-colors whitespace-nowrap"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    Mark All Understood
                  </button>
                </div>
              </div>

              {/* Active Lesson Plan & Syllabus Context Card */}
              <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-3 gap-3 text-[11px]">
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Lesson Plan Context (Sec. 5)
                  </div>
                  <div className="font-medium text-slate-900 dark:text-slate-100 truncate" title={activePeriod.topic}>
                    {activePeriod.unit} · {activePeriod.topic || 'Untitled Lecture Topic'}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 tabular-nums">
                    Planned: {activePeriod.plannedDate || 'TBD'} (P{activePeriod.plannedPeriod || '—'})
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    Actual: {activePeriod.actualDate || 'Not delivered'}
                    {activePeriod.actualPeriod ? ` (P${activePeriod.actualPeriod})` : ''}
                  </div>
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Outcome &amp; Bloom Mapping
                  </div>
                  <div className="text-slate-800 dark:text-slate-200">
                    CO: <strong className="font-mono">{activePeriod.coMapped || '—'}</strong>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    BT: <strong className="font-mono">{activePeriod.btLevel || '—'}</strong>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 truncate" title={activePeriod.ilo}>
                    ILO: {activePeriod.ilo || 'No ILO recorded in Lesson Plan'}
                  </div>
                </div>
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      Matching Syllabus Unit (Sec. 4)
                    </span>
                    <button
                      type="button"
                      onClick={() => setSubTab('tasks')}
                      className="text-[10.5px] font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
                    >
                      Check suggestions
                    </button>
                  </div>
                  <div className="font-medium text-slate-800 dark:text-slate-200 truncate" title={matchingSyllabusUnit?.title}>
                    {matchingSyllabusUnit?.title || `${activePeriod.unit} (not yet entered in Syllabus)`}
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 truncate" title={matchingSyllabusUnit?.content}>
                    {matchingSyllabusUnit?.content || 'Add unit content in Section 4 to check topic coverage and assignment ideas.'}
                  </div>
                </div>
              </div>

              {/* Per-Period Faculty Session Reflection Note */}
              <div className="px-4 py-2 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
                <label className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                  Class Takeaway / Recap Note:
                </label>
                <input
                  type="text"
                  value={monitorData.periodNotes?.[activePeriod.id] || ''}
                  onChange={(e) => handlePeriodReflectionChange(activePeriod.id, e.target.value)}
                  placeholder="Record what went well or what to revise at the start of the next period…"
                  maxLength={220}
                  className="flex-1 min-w-[220px] px-2.5 py-1 text-xs border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-sky-300"
                />
              </div>

              {/* 12-Parameter Legend Strip */}
              <div className="px-4 py-2 bg-sky-50/50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10.5px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-1">
                <span><strong>1. Att:</strong> P/L/A</span>
                <span><strong>2. Recall:</strong> Str/Br/Wk</span>
                <span><strong>3. Focus:</strong> Act/Pas/Dis</span>
                <span><strong>4. Clarity:</strong> 1–5</span>
                <span><strong>5. Deriv:</strong> 1–5</span>
                <span><strong>6. Num:</strong> Ind/Gdd/Str</span>
                <span><strong>7. Doubts:</strong> Hi/Md/No</span>
                <span><strong>8. Notes:</strong> Cmp/Par/Inc</span>
                <span><strong>9. Exit-Ticket:</strong> Dn/Pd/Re</span>
                <span><strong>10. Tutorial:</strong> Dem/Dev/Sup</span>
                <span><strong>11. Mastery:</strong> M / P / A</span>
                <span><strong>12. Note:</strong> Inline remark</span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse min-w-[1260px]">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-left">
                      <th className="py-2 px-2.5 w-10 text-center">#</th>
                      <th className="py-2 px-2.5 w-48 sticky left-0 bg-slate-50 dark:bg-slate-800 z-10 border-r border-slate-200 dark:border-slate-700">
                        Student (Click for 360°)
                      </th>
                      <th className="py-2 px-1.5 text-center">1. Att</th>
                      <th className="py-2 px-1.5 text-center">2. Recall</th>
                      <th className="py-2 px-1.5 text-center">3. Focus</th>
                      <th className="py-2 px-1.5 text-center">4. Clarity</th>
                      <th className="py-2 px-1.5 text-center">5. Deriv</th>
                      <th className="py-2 px-1.5 text-center">6. Num</th>
                      <th className="py-2 px-1.5 text-center">7. Doubts</th>
                      <th className="py-2 px-1.5 text-center">8. Notes</th>
                      <th className="py-2 px-1.5 text-center">9. Exit</th>
                      <th className="py-2 px-1.5 text-center">10. Tut</th>
                      <th className="py-2 px-1.5 text-center">11. Mastery</th>
                      <th className="py-2 px-2 w-44">12. Observation Note</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStudents.map((stu, idx) => {
                      const entry = monitorData.records[activePeriod.id]?.[stu.id] || createDefaultStudentPeriodEntry();
                      const isTracked = Boolean(monitorData.records[activePeriod.id]?.[stu.id]);
                      const insight = studentInsightMap.get(stu.id);
                      return (
                        <tr
                          key={stu.id}
                          className={`border-b border-slate-100 last:border-b-0 hover:bg-sky-50/40 transition-colors ${
                            !isTracked ? 'opacity-80' : ''
                          }`}
                        >
                          <td className="py-2 px-2.5 text-center font-mono tabular-nums text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5 sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-200 dark:border-slate-800">
                            <div className="flex items-start justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDrawerStudentId(stu.id)}
                                className="text-left group flex-1 min-w-0"
                              >
                                <div className="font-medium text-slate-900 dark:text-slate-100 group-hover:text-sky-700 dark:group-hover:text-sky-400 truncate max-w-[155px]">
                                  {stu.name}
                                </div>
                                <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                                  <span>{stu.regNo}</span>
                                  {insight?.isAtRisk && (
                                    <span className="text-rose-700 dark:text-rose-400 font-semibold font-sans">· At-Risk</span>
                                  )}
                                  {!isTracked && (
                                    <span className="text-slate-400 dark:text-slate-500 font-sans">· Unsaved</span>
                                  )}
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => togglePinStudent(stu.id)}
                                title={pinnedSet.has(stu.id) ? 'Unpin from Watchlist' : 'Pin to Watchlist'}
                                aria-label={pinnedSet.has(stu.id) ? 'Unpin student' : 'Pin student'}
                                className={`p-1 rounded transition-colors shrink-0 ${
                                  pinnedSet.has(stu.id)
                                    ? 'text-amber-500 hover:text-amber-600'
                                    : 'text-slate-300 dark:text-slate-600 hover:text-amber-500'
                                }`}
                              >
                                <Pin className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <QuickToggleGroup
                              ariaLabel="Attendance"
                              options={ATT_OPTS}
                              value={entry.att}
                              onSelect={(att) => updateEntry(activePeriod.id, stu.id, { att })}
                              toneFn={(v) =>
                                v === 'P' ? 'bg-emerald-600 text-white' : v === 'L' ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'
                              }
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <QuickToggleGroup
                              ariaLabel="Recall"
                              options={REC_OPTS}
                              value={entry.rec}
                              onSelect={(rec) => updateEntry(activePeriod.id, stu.id, { rec })}
                              toneFn={(v) =>
                                v === 'S' ? 'bg-emerald-600 text-white' : v === 'B' ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'
                              }
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <QuickToggleGroup
                              ariaLabel="Focus"
                              options={FOC_OPTS}
                              value={entry.foc}
                              onSelect={(foc) => updateEntry(activePeriod.id, stu.id, { foc })}
                              toneFn={(v) =>
                                v === 'A' ? 'bg-sky-600 text-white' : v === 'P' ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'
                              }
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <ScorePicker
                              ariaLabel="Conceptual clarity"
                              value={entry.cla}
                              onSelect={(cla) => updateEntry(activePeriod.id, stu.id, { cla })}
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <ScorePicker
                              ariaLabel="Derivation comprehension"
                              value={entry.der}
                              onSelect={(der) => updateEntry(activePeriod.id, stu.id, { der })}
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <QuickToggleGroup
                              ariaLabel="Numerical readiness"
                              options={NUM_OPTS}
                              value={entry.num}
                              onSelect={(num) => updateEntry(activePeriod.id, stu.id, { num })}
                              toneFn={(v) =>
                                v === 'I' ? 'bg-emerald-600 text-white' : v === 'G' ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'
                              }
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <QuickToggleGroup
                              ariaLabel="Doubts"
                              options={DBT_OPTS}
                              value={entry.dbt}
                              onSelect={(dbt) => updateEntry(activePeriod.id, stu.id, { dbt })}
                              toneFn={(v) =>
                                v === 'H' ? 'bg-teal-600 text-white' : v === 'M' ? 'bg-sky-600 text-white' : 'bg-slate-500 text-white'
                              }
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <QuickToggleGroup
                              ariaLabel="Notes accuracy"
                              options={NTS_OPTS}
                              value={entry.nts}
                              onSelect={(nts) => updateEntry(activePeriod.id, stu.id, { nts })}
                              toneFn={(v) =>
                                v === 'C' ? 'bg-emerald-600 text-white' : v === 'P' ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'
                              }
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <QuickToggleGroup
                              ariaLabel="Exit ticket"
                              options={EXT_OPTS}
                              value={entry.ext}
                              onSelect={(ext) => updateEntry(activePeriod.id, stu.id, { ext })}
                              toneFn={(v) =>
                                v === 'D' ? 'bg-emerald-600 text-white' : v === 'P' ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'
                              }
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <QuickToggleGroup
                              ariaLabel="Tutorial ability"
                              options={TUT_OPTS}
                              value={entry.tut}
                              onSelect={(tut) => updateEntry(activePeriod.id, stu.id, { tut })}
                              toneFn={(v) =>
                                v === 'D' ? 'bg-emerald-600 text-white' : v === 'V' ? 'bg-amber-500 text-white' : 'bg-rose-600 text-white'
                              }
                            />
                          </td>
                          <td className="py-1.5 px-1.5 text-center">
                            <select
                              value={entry.mas}
                              onChange={(e) => updateEntry(activePeriod.id, stu.id, { mas: e.target.value as MasteryStatus })}
                              className={`px-1.5 py-1 text-[10.5px] font-semibold rounded border ${masteryClasses(entry.mas)}`}
                            >
                              {MAS_OPTS.map((o) => (
                                <option key={o.v} value={o.v}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="text"
                              value={entry.note || ''}
                              placeholder="Remark..."
                              maxLength={140}
                              onChange={(e) => updateEntry(activePeriod.id, stu.id, { note: e.target.value })}
                              className="w-full px-2 py-1 text-[11px] border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-400"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {subTab === 'heatmap' && (
            <div className="space-y-4">
              {/* Alerts Summary */}
              {(analytics.weakPeriods.length > 0 || analytics.atRiskStudents.length > 0) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800/70 rounded-lg p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                        Column Alerts · Weak Topics ({analytics.weakPeriods.length})
                      </div>
                      <UndoRedoControls />
                    </div>
                    {analytics.weakPeriods.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">No topics currently average below {(monitorData.thresholds?.weakClarityThreshold ?? 3.0).toFixed(1)} / 5 clarity.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 max-h-36 overflow-y-auto">
                        {analytics.weakPeriods.map((p) => (
                          <li key={p.row.id} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                            <span className="truncate">
                              <strong className="font-mono text-amber-800 dark:text-amber-300 mr-1.5">P{p.index + 1}</strong>
                              {p.row.unit} · {p.row.topic || 'Untitled'}
                            </span>
                            <span className="font-mono tabular-nums text-rose-700 dark:text-rose-400 shrink-0">
                              {p.avgClarity.toFixed(1)}/5 · Revise
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800/70 rounded-lg p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-rose-900 dark:text-rose-300">
                        Row Alerts · At-Risk / Slow Learners ({analytics.atRiskStudents.length})
                      </div>
                      <div className="flex items-center gap-2">
                        <UndoRedoControls />
                        <button
                          type="button"
                          onClick={() => onJumpToSection('retest_slow_learners')}
                          className="text-[11px] font-medium text-[#1B365D] dark:text-sky-400 hover:underline"
                        >
                          Open Sec. 10 Retest
                        </button>
                      </div>
                    </div>
                    {analytics.atRiskStudents.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400">No students flagged under current thresholds.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 max-h-36 overflow-y-auto">
                        {analytics.atRiskStudents.map((s) => (
                          <li key={s.student.id} className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                            <button
                              type="button"
                              onClick={() => setDrawerStudentId(s.student.id)}
                              className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-sky-700 dark:hover:text-sky-400 truncate"
                            >
                              {s.student.regNo} · {s.student.name}
                            </button>
                            <span className="text-[10.5px] text-rose-700 dark:text-rose-400 shrink-0 truncate max-w-[200px]">
                              {s.riskReasons[0]}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Two-Way Matrix */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Students × Lesson Plan Topics Heatmap (Clarity 1–5)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Click any student for the 360° analytics drawer, or click a period column header to jump to its 12-parameter grid.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <UndoRedoControls />
                    <div className="flex items-center gap-3 text-[10.5px] text-slate-600 dark:text-slate-400">
                      <span>&lt;{(monitorData.thresholds?.weakClarityThreshold ?? 3.0).toFixed(1)} Weak (Red)</span>
                      <span aria-hidden="true">·</span>
                      <span>{(monitorData.thresholds?.weakClarityThreshold ?? 3.0).toFixed(1)}–3.9 Progressing (Amber)</span>
                      <span aria-hidden="true">·</span>
                      <span>4.0–5.0 Mastered (Green)</span>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                        <th className="py-2 px-3 text-left sticky left-0 bg-slate-50 dark:bg-slate-800 z-10 border-r border-slate-200 dark:border-slate-700 min-w-[190px]">
                          Student
                        </th>
                        <th className="py-2 px-2 text-center w-16 border-r border-slate-200 dark:border-slate-700">Avg</th>
                        <th className="py-2 px-2 text-center w-24 border-r border-slate-200 dark:border-slate-700">Status</th>
                        {analytics.periodInsights.map((p) => (
                          <th
                            key={p.row.id}
                            className={`py-2 px-1.5 text-center min-w-[54px] border-r border-slate-100 ${
                              p.isWeakTopic ? 'bg-amber-100/80 text-amber-900' : 'text-slate-600'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPeriodId(p.row.id);
                                setSubTab('grid');
                              }}
                              title={`${p.row.unit}: ${p.row.topic || 'Untitled'}${p.isWeakTopic ? ' (Weak Topic — Needs Revision)' : ''}`}
                              className="hover:underline font-mono font-semibold"
                            >
                              P{p.index + 1}
                            </button>
                            <div className="text-[9px] font-normal truncate max-w-[50px]">
                              {p.row.unit.replace('UNIT-', 'U')}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredStudents.map((stu) => {
                        const sInsight = studentInsightMap.get(stu.id)!;
                        return (
                          <tr key={stu.id} className="border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                            <td className="py-2 px-3 sticky left-0 bg-white dark:bg-slate-900 z-10 border-r border-slate-200 dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => setDrawerStudentId(stu.id)}
                                className="text-left hover:text-sky-700 dark:hover:text-sky-300 font-medium text-slate-900 dark:text-slate-100 truncate max-w-[175px] block"
                              >
                                {stu.name}
                              </button>
                              <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">{stu.regNo}</div>
                            </td>
                            <td className="py-2 px-2 text-center font-mono tabular-nums font-semibold border-r border-slate-200 dark:border-slate-800 dark:text-slate-100">
                              {sInsight.trackedPeriods > 0 ? sInsight.avgClarity.toFixed(1) : '—'}
                            </td>
                            <td className="py-2 px-2 text-center border-r border-slate-200 dark:border-slate-800">
                              <span
                                className={`text-[10.5px] font-semibold ${
                                  sInsight.overallStatus === 'At-Risk'
                                    ? 'text-rose-700'
                                    : sInsight.overallStatus === 'Mastered'
                                      ? 'text-emerald-700'
                                      : sInsight.overallStatus === 'Progressing'
                                        ? 'text-amber-700'
                                        : 'text-slate-400'
                                }`}
                              >
                                {sInsight.overallStatus}
                              </span>
                            </td>
                            {analytics.periodInsights.map((p) => {
                              const entry = monitorData.records[p.row.id]?.[stu.id];
                              const score = entry ? Number(entry.cla) || 0 : 0;
                              return (
                                <td
                                  key={p.row.id}
                                  title={
                                    entry
                                      ? `${stu.name} · P${p.index + 1}: Clarity ${entry.cla}/5, Deriv ${entry.der}/5, Exit: ${entry.ext}`
                                      : 'Not yet tracked'
                                  }
                                  className={`py-2 px-1 text-center font-mono tabular-nums border-r border-slate-100 ${scoreHeatBg(score)}`}
                                >
                                  {entry ? score : '·'}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                      {/* Column Average Row */}
                      <tr className="bg-slate-50 dark:bg-slate-800 font-semibold border-t border-slate-200 dark:border-slate-700">
                        <td className="py-2 px-3 sticky left-0 bg-slate-50 dark:bg-slate-800 z-10 border-r border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200">
                          Class Topic Avg
                        </td>
                        <td className="py-2 px-2 text-center font-mono tabular-nums border-r border-slate-200 dark:border-slate-700 dark:text-slate-100">
                          {analytics.classAvgClarity > 0 ? analytics.classAvgClarity.toFixed(1) : '—'}
                        </td>
                        <td className="py-2 px-2 text-center text-[10px] text-slate-500 dark:text-slate-400 border-r border-slate-200 dark:border-slate-700">
                          Target ≥ {(monitorData.thresholds?.weakClarityThreshold ?? 3.0).toFixed(1)}
                        </td>
                        {analytics.periodInsights.map((p) => (
                          <td
                            key={p.row.id}
                            className={`py-2 px-1 text-center font-mono tabular-nums border-r border-slate-100 dark:border-slate-700 ${
                              p.isWeakTopic ? 'bg-amber-100 dark:bg-amber-950/60 text-rose-800 dark:text-rose-200' : 'text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {p.trackedCount > 0 ? p.avgClarity.toFixed(1) : '—'}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {subTab === 'tasks' && (
            <StudentTasksOutreachPanel
              course={course}
              students={students}
              syllabus={syllabusData}
              lessonPlan={lessonPlan}
              activePeriod={activePeriod}
              monitorData={monitorData}
              analytics={analytics}
              onChange={onChange}
              onJumpToSection={onJumpToSection}
              onToast={onToast}
            />
          )}

          {subTab === 'tools' && (
            <StudentToolsPanel
              course={course}
              students={students}
              lessonPlan={lessonPlan}
              activePeriod={activePeriod}
              monitorData={monitorData}
              analytics={analytics}
              onChange={onChange}
              onOpenStudentDrawer={(id) => setDrawerStudentId(id)}
              onJumpToGrid={() => setSubTab('grid')}
              onToast={onToast}
            />
          )}
        </>
      )}

      {/* Student 360° Slide-Over Drawer */}
      {drawerInsight && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 no-print" onClick={() => setDrawerStudentId(null)}>
          <aside
            className="w-full max-w-lg bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 h-full border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-gradient-to-r from-[#102542] to-[#0284C7] text-white flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-sky-100">{drawerInsight.student.regNo}</div>
                <h2 className="text-base font-semibold truncate">{drawerInsight.student.name}</h2>
                <div className="text-[11px] text-sky-100 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span>{drawerInsight.overallStatus}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Attendance {drawerInsight.attendancePct}%</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">Clarity {drawerInsight.avgClarity.toFixed(2)}/5</span>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <UndoRedoControls />
                <button
                  type="button"
                  onClick={() => setDrawerStudentId(null)}
                  className="p-1.5 text-sky-100 hover:text-white hover:bg-white/15 rounded"
                  aria-label="Close student drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Risk Flags */}
              {drawerInsight.isAtRisk && (
                <div className="bg-rose-50 border border-rose-200 rounded-lg p-3.5 text-xs text-rose-900 space-y-1">
                  <div className="font-semibold">Flagged as Slow Learner / At-Risk</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-rose-800">
                    {drawerInsight.riskReasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Unit-Wise Understanding Curve (SVG) */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900">Unit-Wise Understanding Curve (Clarity vs. Derivation)</h3>
                <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                  <svg viewBox="0 0 360 140" className="w-full h-36">
                    {[1, 2, 3, 4, 5].map((tick) => {
                      const y = 115 - tick * 19;
                      return (
                        <g key={tick}>
                          <line x1="30" y1={y} x2="345" y2={y} stroke={tick === 3 ? '#f59e0b' : '#e2e8f0'} strokeDasharray={tick === 3 ? '3 3' : undefined} strokeWidth="1" />
                          <text x="20" y={y + 3} fontSize="9" fill="#64748b" textAnchor="end">{tick}</text>
                        </g>
                      );
                    })}
                    {drawerInsight.unitAverages.map((u, idx) => {
                      const x = 58 + idx * 64;
                      const cBarH = u.count > 0 ? u.avgClarity * 19 : 0;
                      const dBarH = u.count > 0 ? u.avgDerivation * 19 : 0;
                      return (
                        <g key={u.unit}>
                          <rect x={x - 14} y={115 - cBarH} width="12" height={cBarH} rx="2" fill="#0284c7" />
                          <rect x={x + 2} y={115 - dBarH} width="12" height={dBarH} rx="2" fill="#0d9488" />
                          <text x={x} y="131" fontSize="9" fill="#334155" textAnchor="middle" fontWeight="600">
                            {ALL_UNITS[idx].replace('UNIT-', 'U')}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                  <div className="flex items-center justify-center gap-4 text-[10.5px] text-slate-600 dark:text-slate-400 mt-1">
                    <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 bg-[#0284c7] inline-block rounded-xs" /> Clarity</span>
                    <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 bg-[#0d9488] inline-block rounded-xs" /> Derivation</span>
                    <span className="inline-flex items-center gap-1"><span className="w-3 border-t border-dashed border-amber-500 inline-block" /> 3.0 Target</span>
                  </div>
                </div>
              </div>

              {/* Attendance vs. Clarity Correlation */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Attendance vs. Clarity Correlation</h3>
                <div className="border border-slate-200 dark:border-slate-700 rounded-lg p-3 bg-white dark:bg-slate-800 flex items-center justify-between gap-4 text-xs">
                  <div className="space-y-1">
                    <div className="text-slate-500 dark:text-slate-400">Tracked Periods: <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{drawerInsight.trackedPeriods}</strong></div>
                    <div className="text-slate-500 dark:text-slate-400">Present / Late / Absent: <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{drawerInsight.presentCount} / {drawerInsight.lateCount} / {drawerInsight.absentCount}</strong></div>
                    <div className="text-slate-500 dark:text-slate-400">Exit-Ticket Misses: <strong className="text-slate-900 dark:text-slate-100 tabular-nums">{drawerInsight.exitTicketMisses}</strong></div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">Attendance × Clarity</div>
                    <div className="text-lg font-semibold font-mono tabular-nums text-[#1B365D] dark:text-sky-300">
                      {drawerInsight.attendancePct}% · {drawerInsight.avgClarity.toFixed(1)}/5
                    </div>
                  </div>
                </div>
              </div>

              {/* CIAT & Assignment Marks */}
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">CIAT &amp; Assignment Marks</h3>
                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  {(['ciat1', 'ciat2', 'assignment1', 'assignment2'] as const).map((field) => {
                    const labels = {
                      ciat1: 'CIAT 1 (/60)',
                      ciat2: 'CIAT 2 (/60)',
                      assignment1: 'Assignment 1 (/40)',
                      assignment2: 'Assignment 2 (/40)',
                    };
                    const overlay = monitorData.marksOverlay?.[drawerInsight.student.id] || {};
                    const sub = plannerData.submissions?.[drawerInsight.student.id];
                    const defaultVal =
                      field === 'assignment1' && sub?.assignment1Mark
                        ? sub.assignment1Mark
                        : field === 'assignment2' && sub?.assignment2Mark
                          ? sub.assignment2Mark
                          : '';
                    return (
                      <label key={field} className="block border border-slate-200 dark:border-slate-700 rounded-md p-2.5 bg-slate-50/60 dark:bg-slate-800/70">
                        <span className="text-[10.5px] text-slate-500 dark:text-slate-400 block mb-1">{labels[field]}</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={overlay[field] ?? defaultVal}
                          placeholder="—"
                          onChange={(e) => handleOverlayMarkChange(drawerInsight.student.id, field, e.target.value)}
                          className="w-full px-2 py-1 text-xs font-mono tabular-nums border border-slate-200 dark:border-slate-600 rounded bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </label>
                    );
                  })}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Sec. 12 Assignment Rubric: Content <strong className="tabular-nums text-slate-700 dark:text-slate-200">{drawerInsight.student.assignmentContent}</strong>/20 · Presentation <strong className="tabular-nums text-slate-700 dark:text-slate-200">{drawerInsight.student.assignmentPresentation}</strong>/10 · Timeliness <strong className="tabular-nums text-slate-700 dark:text-slate-200">{drawerInsight.student.assignmentTimeliness}</strong>/10
                </div>
              </div>

              {/* Remedial Action Log */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Remedial Action Log</h3>
                <div className="space-y-2">
                  <input
                    type="text"
                    value={newLogTopic}
                    onChange={(e) => setNewLogTopic(e.target.value)}
                    placeholder="Topic needing support (e.g. Shear Force Diagrams)"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                  <input
                    type="text"
                    value={newLogAction}
                    onChange={(e) => setNewLogAction(e.target.value)}
                    placeholder="Coaching / remedial action taken *"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newLogOutcome}
                      onChange={(e) => setNewLogOutcome(e.target.value)}
                      placeholder="Outcome / follow-up status"
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md"
                    />
                    <button
                      type="button"
                      disabled={!newLogAction.trim()}
                      onClick={() => handleAddRemedialLog(drawerInsight.student.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {(monitorData.remedialLogs[drawerInsight.student.id] || []).length === 0 ? (
                    <p className="text-xs text-slate-400">No remedial actions logged yet for this student.</p>
                  ) : (
                    (monitorData.remedialLogs[drawerInsight.student.id] || []).map((log) => (
                      <div key={log.id} className="border border-slate-200 rounded-md p-2.5 text-xs flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[10.5px] font-mono text-slate-500">
                            {log.date} · {log.topic}
                          </div>
                          <div className="font-medium text-slate-800 mt-0.5">{log.action}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">Outcome: {log.outcome}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveRemedialLog(drawerInsight.student.id, log.id)}
                          className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                          title="Remove log entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
