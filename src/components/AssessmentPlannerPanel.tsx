import React, { useMemo, useState } from 'react';
import { UndoRedoControls } from './UndoRedoControls';
import {
  AlertTriangle,
  BookCheck,
  Eye,
  EyeOff,
  FileDown,
  Printer,
  RefreshCw,
  Save,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  type AssessmentPlannerData,
  type AssignmentSubmissionRecord,
  type CourseBinder,
  type LessonPlanPayload,
  type PlannedAssignmentSet,
  type PlannedCiatPaper,
  type StudentMonitorData,
  type StudentRecord,
  type SyllabusPayload,
} from '../types/iqac';
import {
  buildScopeTopics,
  buildSubmissionSummary,
  computeMonitorAnalytics,
  generateAssignmentSet,
  generateCiatBlueprintPaper,
} from '../lib/studentAnalytics';

interface AssessmentPlannerPanelProps {
  course: CourseBinder;
  syllabus: SyllabusPayload;
  lessonPlan: LessonPlanPayload;
  students: StudentRecord[];
  monitorData: StudentMonitorData;
  plannerData: AssessmentPlannerData;
  initialTab?: 'ciat1' | 'ciat2' | 'assignment1' | 'assignment2' | 'retest';
  saving?: boolean;
  onChange: (next: AssessmentPlannerData) => void;
  onSave: (next?: AssessmentPlannerData) => Promise<void>;
  onPushCiatToBinder: (paper: PlannedCiatPaper) => Promise<void>;
  onPushAssignmentToBinder: (set: PlannedAssignmentSet) => Promise<void>;
  onGenerateRetestAndRemedial: () => Promise<void>;
  onExportMatrixPdf?: () => void;
  onExportMatrixWord?: () => void;
}

const DEFAULT_SUB: AssignmentSubmissionRecord = {
  assignment1Submitted: false,
  assignment1Mark: 0,
  assignment2Submitted: false,
  assignment2Mark: 0,
  remarks: '',
};

export const AssessmentPlannerPanel: React.FC<AssessmentPlannerPanelProps> = ({
  course,
  syllabus,
  lessonPlan,
  students,
  monitorData,
  plannerData,
  initialTab = 'ciat1',
  saving = false,
  onChange,
  onSave,
  onPushCiatToBinder,
  onPushAssignmentToBinder,
  onGenerateRetestAndRemedial,
  onExportMatrixPdf,
  onExportMatrixWord,
}) => {
  const [tab, setTab] = useState<'ciat1' | 'ciat2' | 'assignment1' | 'assignment2' | 'retest'>(initialTab);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [remedialToggle1, setRemedialToggle1] = useState<boolean>(plannerData.assignment1?.remedialVariant ?? false);
  const [remedialToggle2, setRemedialToggle2] = useState<boolean>(plannerData.assignment2?.remedialVariant ?? false);

  const analytics = useMemo(
    () => computeMonitorAnalytics(students, lessonPlan, monitorData),
    [students, lessonPlan, monitorData],
  );

  const u3Total = useMemo(
    () => (lessonPlan.rows || []).filter((r) => r.unit === 'UNIT-III' && r.topic?.trim()).length,
    [lessonPlan.rows],
  );

  const ciat1Scope = useMemo(
    () => buildScopeTopics('1', syllabus, lessonPlan, analytics.weakPeriodIds, plannerData.unit3SplitCount),
    [syllabus, lessonPlan, analytics.weakPeriodIds, plannerData.unit3SplitCount],
  );

  const ciat2Scope = useMemo(
    () => buildScopeTopics('2', syllabus, lessonPlan, analytics.weakPeriodIds, plannerData.unit3SplitCount),
    [syllabus, lessonPlan, analytics.weakPeriodIds, plannerData.unit3SplitCount],
  );

  const subSummary = useMemo(() => buildSubmissionSummary(students, plannerData), [students, plannerData]);

  const handleGenerateCiat = (num: '1' | '2') => {
    const paper = generateCiatBlueprintPaper(
      num,
      course,
      syllabus,
      lessonPlan,
      analytics.weakPeriodIds,
      plannerData.unit3SplitCount,
    );
    const next: AssessmentPlannerData = {
      ...plannerData,
      [num === '1' ? 'ciat1' : 'ciat2']: paper,
    };
    onChange(next);
  };

  const handleGenerateAssignment = (num: '1' | '2') => {
    const remedial = num === '1' ? remedialToggle1 : remedialToggle2;
    const set = generateAssignmentSet(
      num,
      course,
      syllabus,
      lessonPlan,
      analytics.weakPeriodIds,
      plannerData.unit3SplitCount,
      remedial,
    );
    const next: AssessmentPlannerData = {
      ...plannerData,
      [num === '1' ? 'assignment1' : 'assignment2']: set,
    };
    onChange(next);
  };

  const handlePushCiat = async (paper: PlannedCiatPaper) => {
    setBusyAction(`ciat-${paper.ciatNumber}`);
    try {
      await onSave(plannerData);
      await onPushCiatToBinder(paper);
    } finally {
      setBusyAction(null);
    }
  };

  const handlePushAssignment = async (set: PlannedAssignmentSet) => {
    setBusyAction(`asg-${set.assignmentNumber}`);
    try {
      await onSave(plannerData);
      await onPushAssignmentToBinder(set);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRetestSync = async () => {
    setBusyAction('retest');
    try {
      await onGenerateRetestAndRemedial();
    } finally {
      setBusyAction(null);
    }
  };

  const updateSubmission = (studentId: string, patch: Partial<AssignmentSubmissionRecord>) => {
    const prev = plannerData.submissions?.[studentId] || DEFAULT_SUB;
    onChange({
      ...plannerData,
      submissions: {
        ...(plannerData.submissions || {}),
        [studentId]: { ...prev, ...patch },
      },
    });
  };

  const activeCiat: PlannedCiatPaper | null = tab === 'ciat1' ? plannerData.ciat1 : tab === 'ciat2' ? plannerData.ciat2 : null;
  const activeScope = tab === 'ciat1' || tab === 'assignment1' ? ciat1Scope : ciat2Scope;
  const activeAsg: PlannedAssignmentSet | null =
    tab === 'assignment1' ? plannerData.assignment1 : tab === 'assignment2' ? plannerData.assignment2 : null;

  const updateActiveCiat = (paper: PlannedCiatPaper) => {
    onChange({
      ...plannerData,
      [paper.ciatNumber === '1' ? 'ciat1' : 'ciat2']: paper,
    });
  };

  const updateActiveAsg = (set: PlannedAssignmentSet) => {
    onChange({
      ...plannerData,
      [set.assignmentNumber === '1' ? 'assignment1' : 'assignment2']: set,
    });
  };

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden space-y-0">
      {/* Header Banner */}
      <div className="px-5 py-4 bg-gradient-to-r from-[#102542] via-[#1B365D] to-[#0D9488] text-white flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">
            Syllabus &amp; Lesson-Plan Assessment Planner
          </h2>
          <p className="text-[11.5px] text-sky-100 mt-0.5">
            {course.code} · Auto-maps Units I–V &amp; Student Monitor weak topics into Sections 10–15 &amp; 17
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <UndoRedoControls />
          {onExportMatrixWord && (
            <button
              type="button"
              onClick={onExportMatrixWord}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-white/15 hover:bg-white/25 text-white rounded-md transition-colors"
            >
              <FileDown className="w-3.5 h-3.5" />
              Matrix Word
            </button>
          )}
          {onExportMatrixPdf && (
            <button
              type="button"
              onClick={onExportMatrixPdf}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium bg-white/15 hover:bg-white/25 text-white rounded-md transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Matrix PDF
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => void onSave()}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-medium bg-emerald-500 hover:bg-emerald-600 text-white rounded-md transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving…' : 'Save Plan'}
          </button>
        </div>
      </div>

      {/* Unit 3 Split Config & Mode Tabs */}
      <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {[
            { id: 'ciat1', label: 'CIAT 1 + Key' },
            { id: 'ciat2', label: 'CIAT 2 + Key' },
            { id: 'assignment1', label: 'Assignment 1' },
            { id: 'assignment2', label: 'Assignment 2' },
            { id: 'retest', label: 'Retest & Remedial' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab === item.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-600">
          <span className="whitespace-nowrap">Unit-III topics in CIAT 1:</span>
          <input
            type="number"
            min={0}
            max={Math.max(6, u3Total)}
            value={plannerData.unit3SplitCount}
            onChange={(e) =>
              onChange({
                ...plannerData,
                unit3SplitCount: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
              })
            }
            className="w-14 px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded bg-white text-center"
          />
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            (remainder → CIAT 2)
          </span>
        </label>
      </div>

      {/* Mapped Topics Strip (shown for CIAT & Assignment tabs) */}
      {tab !== 'retest' && (
        <div className="px-5 py-3 border-b border-slate-200 bg-sky-50/35 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800">
              {tab === 'ciat1' || tab === 'assignment1'
                ? 'Auto-Mapped Scope: Units I & II + First ' + plannerData.unit3SplitCount + ' Unit-III Topics'
                : 'Auto-Mapped Scope: Remaining Unit-III + Units IV & V'}
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {activeScope.length} topic(s) · {activeScope.filter((t) => t.isWeakTopic).length} weak topic(s) prioritized
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5 text-[11px]">
            {activeScope.slice(0, 12).map((t, idx) => (
              <span
                key={`${t.unit}-${idx}`}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                  t.isWeakTopic
                    ? 'bg-amber-50 border-amber-300 text-amber-900 font-medium'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <span className="font-mono text-[10px] text-slate-500">{t.unit.replace('UNIT-', 'U')}</span>
                <span className="truncate max-w-[180px]">{t.topic}</span>
                {t.isWeakTopic && <span className="text-rose-700 font-semibold">· Recommended for Practice</span>}
              </span>
            ))}
            {activeScope.length > 12 && (
              <span className="text-[11px] text-slate-500 self-center">+{activeScope.length - 12} more</span>
            )}
          </div>
        </div>
      )}

      {/* TAB: CIAT 1 or CIAT 2 */}
      {(tab === 'ciat1' || tab === 'ciat2') && (
        <div className="p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleGenerateCiat(tab === 'ciat1' ? '1' : '2')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {activeCiat ? `Regenerate CIAT-${tab === 'ciat1' ? '1' : '2'} Blueprint` : `Generate CIAT-${tab === 'ciat1' ? '1' : '2'} Paper + Key`}
              </button>
              {activeCiat && (
                <button
                  type="button"
                  onClick={() => updateActiveCiat({ ...activeCiat, showAnswerKey: !activeCiat.showAnswerKey })}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  {activeCiat.showAnswerKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {activeCiat.showAnswerKey ? 'Hide Answer Key' : 'Show Answer Key'}
                </button>
              )}
            </div>
            {activeCiat && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handlePushCiat(activeCiat)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-[#059669] to-[#0D9488] rounded-md hover:from-[#047857] hover:to-[#0F766E] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {busyAction === `ciat-${activeCiat.ciatNumber}`
                  ? 'Pushing…'
                  : `Push to Sec. 15 (CIAT-${activeCiat.ciatNumber} QP) & Sec. 14 (Key)`}
              </button>
            )}
          </div>

          {!activeCiat ? (
            <div className="border border-dashed border-slate-300 rounded-lg p-8 text-center text-xs text-slate-500">
              Click <strong>Generate CIAT-{tab === 'ciat1' ? '1' : '2'} Paper + Key</strong> to build blueprint-aligned Part A (10 × 2M) and Part B ((a) OR (b), 16/16/8M) questions directly from your Syllabus and Lecture Plan.
            </div>
          ) : (
            <div className="space-y-6">
              {/* Part A Table */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Part A — 2 Marks Conceptual Checks (10 × 2 = 20 Marks)</h3>
                  <UndoRedoControls />
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                        <th className="py-2 px-2.5 w-10 text-center">Q#</th>
                        <th className="py-2 px-2 w-20">Unit</th>
                        <th className="py-2 px-2">Question</th>
                        <th className="py-2 px-2 w-16 text-center">CO</th>
                        <th className="py-2 px-2 w-14 text-center">BT</th>
                        <th className="py-2 px-2 w-14 text-center">M</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeCiat.partA.map((q, idx) => (
                        <tr key={q.qNo} className="border-b border-slate-100 last:border-b-0">
                          <td className="py-1.5 px-2.5 text-center font-mono tabular-nums">{q.qNo}</td>
                          <td className="py-1.5 px-2 text-[11px] font-mono text-slate-600">
                            {q.unit.replace('UNIT-', 'U')}
                            {q.isWeakTopic && <div className="text-[9.5px] font-sans font-semibold text-amber-700">Practice</div>}
                          </td>
                          <td className="py-1.5 px-2">
                            <input
                              type="text"
                              value={q.question}
                              onChange={(e) => {
                                const partA = activeCiat.partA.map((x, i) => (i === idx ? { ...x, question: e.target.value } : x));
                                updateActiveCiat({ ...activeCiat, partA });
                              }}
                              className="w-full px-2 py-1 text-xs border border-slate-200 rounded"
                            />
                          </td>
                          <td className="py-1.5 px-2 text-center font-mono">{q.co}</td>
                          <td className="py-1.5 px-2 text-center font-mono">{q.bt}</td>
                          <td className="py-1.5 px-2 text-center font-mono tabular-nums">{q.marks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Part B Table */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Part B — Derivations &amp; Numerical Problems ((a) OR (b), 40 Marks)</h3>
                  <UndoRedoControls />
                </div>
                <div className="space-y-3">
                  {activeCiat.partB.map((q, idx) => (
                    <div key={q.qNo} className="border border-slate-200 rounded-md p-3 space-y-2.5 bg-slate-50/40">
                      <div className="text-xs font-semibold text-[#1B365D]">
                        Question {q.qNo} ({q.aMarks} Marks · (a) OR (b))
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <div className="text-[10.5px] font-mono text-slate-500">
                            {q.qNo}(a) · {q.aCo} · {q.aBt} {q.aIsWeakTopic ? '· Recommended for Practice' : ''}
                          </div>
                          <textarea
                            rows={2}
                            value={q.aQuestion}
                            onChange={(e) => {
                              const partB = activeCiat.partB.map((x, i) => (i === idx ? { ...x, aQuestion: e.target.value } : x));
                              updateActiveCiat({ ...activeCiat, partB });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="text-[10.5px] font-mono text-slate-500">
                            {q.qNo}(b) · {q.bCo} · {q.bBt} {q.bIsWeakTopic ? '· Recommended for Practice' : ''}
                          </div>
                          <textarea
                            rows={2}
                            value={q.bQuestion}
                            onChange={(e) => {
                              const partB = activeCiat.partB.map((x, i) => (i === idx ? { ...x, bQuestion: e.target.value } : x));
                              updateActiveCiat({ ...activeCiat, partB });
                            }}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Answer Key Directly Below Questions */}
              {activeCiat.showAnswerKey && (
                <div className="border border-emerald-200 bg-emerald-50/35 rounded-lg p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-emerald-950 dark:text-emerald-200 inline-flex items-center gap-1.5">
                      <BookCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                      CIAT-{activeCiat.ciatNumber} Answer Key &amp; Marking Scheme
                    </h3>
                    <div className="flex items-center gap-2">
                      <UndoRedoControls />
                      <span className="text-[10.5px] text-emerald-800 dark:text-emerald-300">Synced directly to Section 14</span>
                    </div>
                  </div>
                  <div className="space-y-1.5 text-[11.5px] text-slate-800">
                    {activeCiat.partA.map((q) => (
                      <div key={`ak-a-${q.qNo}`} className="py-1 border-b border-emerald-200/60 last:border-b-0">
                        <strong className="font-mono">{q.qNo}.</strong> {q.answerKey}
                        <div className="text-[10.5px] text-emerald-900/80">Scheme: {q.markingScheme}</div>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 pt-2 border-t border-emerald-200 text-[11.5px] text-slate-800">
                    {activeCiat.partB.map((q) => (
                      <div key={`ak-b-${q.qNo}`} className="space-y-1">
                        <div>
                          <strong className="font-mono">{q.qNo}(a).</strong> {q.aAnswerKey}
                          <div className="text-[10.5px] text-emerald-900/80">Scheme: {q.aMarkingScheme}</div>
                        </div>
                        <div>
                          <strong className="font-mono">{q.qNo}(b).</strong> {q.bAnswerKey}
                          <div className="text-[10.5px] text-emerald-900/80">Scheme: {q.bMarkingScheme}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB: ASSIGNMENT 1 or 2 */}
      {(tab === 'assignment1' || tab === 'assignment2') && (
        <div className="p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handleGenerateAssignment(tab === 'assignment1' ? '1' : '2')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {activeAsg ? `Regenerate Assignment ${tab === 'assignment1' ? '1' : '2'}` : `Generate Assignment ${tab === 'assignment1' ? '1' : '2'}`}
              </button>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tab === 'assignment1' ? remedialToggle1 : remedialToggle2}
                  onChange={(e) =>
                    tab === 'assignment1'
                      ? setRemedialToggle1(e.target.checked)
                      : setRemedialToggle2(e.target.checked)
                  }
                  className="rounded border-slate-300 text-amber-600"
                />
                Remedial Variant (At-Risk Students)
              </label>
              {activeAsg && (
                <button
                  type="button"
                  onClick={() => updateActiveAsg({ ...activeAsg, showAnswerKey: !activeAsg.showAnswerKey })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  {activeAsg.showAnswerKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {activeAsg.showAnswerKey ? 'Hide Key' : 'Show Key'}
                </button>
              )}
            </div>
            {activeAsg && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handlePushAssignment(activeAsg)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-[#059669] to-[#0D9488] rounded-md hover:from-[#047857] hover:to-[#0F766E] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                {busyAction === `asg-${activeAsg.assignmentNumber}`
                  ? 'Syncing…'
                  : 'Sync to Sec. 11 (QP), 12 (Eval) & 13 (Key)'}
              </button>
            )}
          </div>

          {!activeAsg ? (
            <div className="border border-dashed border-slate-300 rounded-lg p-8 text-center text-xs text-slate-500">
              Click <strong>Generate Assignment {tab === 'assignment1' ? '1' : '2'}</strong> to build 1 Application/Design problem, 1 Step-by-Step Numerical problem, and 1 Conceptual/Case question with worked Answer Key.
            </div>
          ) : (
            <div className="space-y-4">
              {activeAsg.items.map((item, idx) => (
                <div key={item.qNo} className="border border-slate-200 rounded-lg p-4 space-y-2 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#1B365D]">
                      Q{item.qNo} · {item.category} ({item.marks} Marks)
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {item.unit} · {item.co} · {item.bt}
                      {item.isWeakTopic ? ' · Recommended for Practice' : ''}
                      {item.isRemedialVariant ? ' · Remedial Variant' : ''}
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={item.question}
                    onChange={(e) => {
                      const items = activeAsg.items.map((x, i) => (i === idx ? { ...x, question: e.target.value } : x));
                      updateActiveAsg({ ...activeAsg, items });
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-md"
                  />
                  {activeAsg.showAnswerKey && (
                    <div className="bg-emerald-50/50 border border-emerald-200 rounded-md p-3 text-[11.5px] text-slate-800 space-y-1">
                      <div className="font-semibold text-emerald-900">Worked Answer Key</div>
                      <div>{item.answerKey}</div>
                      <div className="text-[10.5px] text-emerald-800">Marking Scheme: {item.markingScheme}</div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Live Section 2 Roster Submission & Mark Tracker (Sec. 12 Sync) */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-900">
                Student Submission &amp; Mark Tracking (Section 2 Roster → Section 12 Eval Sheet)
              </span>
              <span className="text-slate-500 tabular-nums">
                A1 Submitted: {subSummary.a1Done}/{students.length} (Avg {subSummary.avgA1.toFixed(1)}) · A2 Submitted: {subSummary.a2Done}/{students.length} (Avg {subSummary.avgA2.toFixed(1)})
              </span>
            </div>
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-white border-b border-slate-200 text-slate-600 text-left">
                  <tr>
                    <th className="py-2 px-3 w-32">Reg. No.</th>
                    <th className="py-2 px-3">Student Name</th>
                    <th className="py-2 px-2 text-center w-24">A1 Done</th>
                    <th className="py-2 px-2 text-center w-24">A1 Mark (/40)</th>
                    <th className="py-2 px-2 text-center w-24">A2 Done</th>
                    <th className="py-2 px-2 text-center w-24">A2 Mark (/40)</th>
                    <th className="py-2 px-3">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {students.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        Add students in Section 2 (Student Nominal List) to track assignment submissions.
                      </td>
                    </tr>
                  ) : (
                    students.map((s) => {
                      const rec = plannerData.submissions?.[s.id] || DEFAULT_SUB;
                      return (
                        <tr key={s.id} className="border-b border-slate-100 last:border-b-0">
                          <td className="py-1.5 px-3 font-mono">{s.regNo}</td>
                          <td className="py-1.5 px-3 font-medium text-slate-800">{s.name}</td>
                          <td className="py-1.5 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={rec.assignment1Submitted}
                              onChange={(e) => updateSubmission(s.id, { assignment1Submitted: e.target.checked })}
                            />
                          </td>
                          <td className="py-1.5 px-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={40}
                              value={rec.assignment1Mark}
                              onChange={(e) => updateSubmission(s.id, { assignment1Mark: Math.min(40, Math.max(0, Number(e.target.value) || 0)) })}
                              className="w-16 px-1.5 py-0.5 text-center font-mono tabular-nums border border-slate-200 rounded"
                            />
                          </td>
                          <td className="py-1.5 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={rec.assignment2Submitted}
                              onChange={(e) => updateSubmission(s.id, { assignment2Submitted: e.target.checked })}
                            />
                          </td>
                          <td className="py-1.5 px-2 text-center">
                            <input
                              type="number"
                              min={0}
                              max={40}
                              value={rec.assignment2Mark}
                              onChange={(e) => updateSubmission(s.id, { assignment2Mark: Math.min(40, Math.max(0, Number(e.target.value) || 0)) })}
                              className="w-16 px-1.5 py-0.5 text-center font-mono tabular-nums border border-slate-200 rounded"
                            />
                          </td>
                          <td className="py-1.5 px-3">
                            <input
                              type="text"
                              value={rec.remarks}
                              onChange={(e) => updateSubmission(s.id, { remarks: e.target.value })}
                              className="w-full px-2 py-0.5 border border-slate-200 rounded"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: RETEST & REMEDIAL SYNC */}
      {tab === 'retest' && (
        <div className="p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="border border-rose-200 rounded-lg p-4 bg-rose-50/30 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-rose-900">
                <ShieldAlert className="w-4 h-4 text-rose-600" />
                Flagged At-Risk / Slow Learners ({analytics.atRiskStudents.length})
              </div>
              {analytics.atRiskStudents.length === 0 ? (
                <p className="text-xs text-slate-600">
                  No students currently flagged by the Student Monitor. Track periods in Student Monitor or manually mark students in Section 10.
                </p>
              ) : (
                <ul className="space-y-1 text-xs text-slate-800 max-h-48 overflow-y-auto">
                  {analytics.atRiskStudents.map((s) => (
                    <li key={s.student.id} className="flex items-center justify-between gap-2 py-1 border-b border-rose-200/50 last:border-b-0">
                      <span className="font-medium truncate">{s.student.regNo} · {s.student.name}</span>
                      <span className="text-[10.5px] text-rose-700 shrink-0">{s.riskReasons[0]}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border border-amber-200 rounded-lg p-4 bg-amber-50/30 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Weak Topics Flagged for Revision ({analytics.weakPeriods.length})
              </div>
              {analytics.weakPeriods.length === 0 ? (
                <p className="text-xs text-slate-600">
                  All tracked lecture topics currently meet the ≥ 3.0 / 5.0 clarity target.
                </p>
              ) : (
                <ul className="space-y-1 text-xs text-slate-800 max-h-48 overflow-y-auto">
                  {analytics.weakPeriods.map((p) => (
                    <li key={p.row.id} className="flex items-center justify-between gap-2 py-1 border-b border-amber-200/50 last:border-b-0">
                      <span className="truncate">{p.row.unit} · {p.row.topic || `P${p.index + 1}`}</span>
                      <span className="font-mono tabular-nums text-rose-700 shrink-0">{p.avgClarity.toFixed(1)}/5</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg p-4 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-700">
              One-click sync updates <strong>Section 10 (CIAT Retest &amp; Slow Learners)</strong> with flagged students and writes targeted weak-topic coaching actions into <strong>Section 17 (Remedial Measures)</strong>.
            </div>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleRetestSync()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-[#be123c] to-[#d97706] rounded-md hover:opacity-95 disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              {busyAction === 'retest' ? 'Generating…' : 'Generate Retest & Remedial Key from Weak Topics'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
