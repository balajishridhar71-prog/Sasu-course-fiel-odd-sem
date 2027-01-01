import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  GitCompareArrows,
  Pin,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  type CourseBinder,
  type LessonPlanPayload,
  type LessonPlanRow,
  type StudentMonitorData,
  type StudentRecord,
} from '../types/iqac';
import {
  ALL_UNITS,
  buildMonitorCsv,
  computeParameterBreakdown,
  type CourseMonitorAnalytics,
  triggerCsvDownload,
} from '../lib/studentAnalytics';
import { UndoRedoControls } from './UndoRedoControls';

interface StudentToolsPanelProps {
  course: CourseBinder;
  students: StudentRecord[];
  lessonPlan: LessonPlanPayload;
  activePeriod: LessonPlanRow | null;
  monitorData: StudentMonitorData;
  analytics: CourseMonitorAnalytics;
  onChange: (next: StudentMonitorData) => void;
  onOpenStudentDrawer: (studentId: string) => void;
  onJumpToGrid: () => void;
  onToast?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const StudentToolsPanel: React.FC<StudentToolsPanelProps> = ({
  course,
  students,
  lessonPlan,
  activePeriod,
  monitorData,
  analytics,
  onChange,
  onOpenStudentDrawer,
  onJumpToGrid,
  onToast,
}) => {
  const [compareIds, setCompareIds] = useState<[string, string, string]>(() => [
    students[0]?.id || '',
    students[1]?.id || '',
    students[2]?.id || '',
  ]);
  const [pickerFilter, setPickerFilter] = useState<'all' | 'at-risk' | 'pinned' | 'passive'>('all');
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [currentPickId, setCurrentPickId] = useState<string | null>(null);
  const [hoveredDotId, setHoveredDotId] = useState<string | null>(null);

  const pinnedIds = useMemo(() => monitorData.pinnedStudentIds || [], [monitorData.pinnedStudentIds]);
  const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);

  const thresholds = {
    weakClarityThreshold: monitorData.thresholds?.weakClarityThreshold ?? 3.0,
    exitMissFlagCount: monitorData.thresholds?.exitMissFlagCount ?? 2,
    consecutiveLowCount: monitorData.thresholds?.consecutiveLowCount ?? 3,
  };

  const breakdown = useMemo(
    () => computeParameterBreakdown(students, lessonPlan, monitorData),
    [students, lessonPlan, monitorData],
  );

  const weakestParam = useMemo(() => {
    const scored = breakdown.diagnostics.filter((d) => d.key !== 'note' && d.sampleCount > 0);
    if (scored.length === 0) return null;
    return scored.reduce((min, cur) => (cur.pct < min.pct ? cur : min), scored[0]);
  }, [breakdown]);

  const insightMap = useMemo(
    () => new Map(analytics.studentInsights.map((s) => [s.student.id, s])),
    [analytics.studentInsights],
  );

  const scatterPoints = useMemo(
    () => analytics.studentInsights.filter((s) => s.trackedPeriods > 0),
    [analytics.studentInsights],
  );

  const pickerPool = useMemo(() => {
    const base = analytics.studentInsights.filter((s) => {
      if (pickerFilter === 'at-risk') return s.isAtRisk;
      if (pickerFilter === 'pinned') return pinnedSet.has(s.student.id);
      if (pickerFilter === 'passive') {
        if (!activePeriod) return s.avgClarity < 3.5 && s.trackedPeriods > 0;
        const e = monitorData.records[activePeriod.id]?.[s.student.id];
        return Boolean(e && (e.foc === 'P' || e.foc === 'D' || e.dbt === 'N'));
      }
      return true;
    });
    const unpicked = base.filter((s) => !pickedIds.includes(s.student.id));
    return unpicked.length > 0 ? unpicked : base;
  }, [analytics.studentInsights, pickerFilter, pinnedSet, activePeriod, monitorData.records, pickedIds]);

  const handlePickRandom = () => {
    if (pickerPool.length === 0) {
      onToast?.('No students match this cold-call filter yet.', 'info');
      return;
    }
    const chosen = pickerPool[Math.floor(Math.random() * pickerPool.length)];
    setCurrentPickId(chosen.student.id);
    setPickedIds((prev) => (prev.includes(chosen.student.id) ? prev : [...prev, chosen.student.id]));
  };

  const togglePin = (studentId: string) => {
    const next = pinnedSet.has(studentId)
      ? pinnedIds.filter((id) => id !== studentId)
      : [...pinnedIds, studentId];
    onChange({ ...monitorData, pinnedStudentIds: next });
  };

  const updateThreshold = (
    field: 'weakClarityThreshold' | 'exitMissFlagCount' | 'consecutiveLowCount',
    value: number,
  ) => {
    onChange({
      ...monitorData,
      thresholds: {
        ...thresholds,
        [field]: value,
      },
    });
  };

  const handleExportCsv = (mode: 'summary' | 'period') => {
    if (mode === 'period' && !activePeriod) {
      onToast?.('Select a lecture period first to export its 12-parameter sheet.', 'info');
      return;
    }
    const csv = buildMonitorCsv(students, lessonPlan, monitorData, analytics, mode, activePeriod?.id);
    const suffix = mode === 'period' ? `Period_${activePeriod?.unit || 'P'}` : 'Summary_Risk_Roster';
    triggerCsvDownload(`${course.code}_Monitor_${suffix}.csv`, csv);
    onToast?.(`Downloaded ${mode === 'period' ? 'active period' : 'student summary'} CSV.`, 'success');
  };

  const pickedInsight = currentPickId ? insightMap.get(currentPickId) : null;
  const hoveredDot = hoveredDotId ? insightMap.get(hoveredDotId) : null;

  const comparedInsights = compareIds
    .map((id) => (id ? insightMap.get(id) || null : null))
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  // Scatter plot SVG coordinates
  const W = 520;
  const H = 260;
  const PL = 42;
  const PR = 18;
  const PT = 16;
  const PB = 34;
  const plotW = W - PL - PR;
  const plotH = H - PT - PB;
  const xFor = (att: number) => PL + (Math.max(0, Math.min(100, att)) / 100) * plotW;
  const yFor = (cla: number) => PT + ((5 - Math.max(0, Math.min(5, cla))) / 5) * plotH;

  return (
    <div className="space-y-4">
      {/* Row 1: 12-Parameter Class Diagnostics + Quadrant Scatter Plot */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[#1B365D] dark:text-sky-400" />
                12-Parameter Class Diagnostics
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {breakdown.totalEntries} tracked student-period entries across {analytics.trackedPeriodsCount} period(s)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <UndoRedoControls />
              <button
                type="button"
                onClick={onJumpToGrid}
                className="text-[11px] font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap"
              >
                Open Grid
              </button>
            </div>
          </div>

          {breakdown.totalEntries === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              Track at least one lecture period in the Daily 12-Parameter Grid to see parameter diagnostics.
            </p>
          ) : (
            <div className="space-y-2">
              {weakestParam && weakestParam.pct < 75 && (
                <div className="text-[11px] px-3 py-2 rounded-md border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
                  Lowest class parameter: <strong>{weakestParam.index}. {weakestParam.label}</strong> ({weakestParam.displayValue}) — focus your next class recap here.
                </div>
              )}
              <div className="space-y-1.5">
                {breakdown.diagnostics.map((d) => {
                  const tone =
                    d.key === 'note'
                      ? 'bg-slate-400 dark:bg-slate-500'
                      : d.pct >= 75
                        ? 'bg-emerald-500'
                        : d.pct >= 55
                          ? 'bg-amber-500'
                          : 'bg-rose-500';
                  return (
                    <div key={d.key} className="grid grid-cols-[185px_1fr_56px] items-center gap-2.5 text-[11px]">
                      <span className="truncate text-slate-700 dark:text-slate-300" title={`${d.label} — ${d.detail}`}>
                        <span className="font-mono text-slate-400 dark:text-slate-500 mr-1">{d.index}.</span>
                        {d.label}
                      </span>
                      <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${tone}`} style={{ width: `${Math.max(2, d.pct)}%` }} />
                      </div>
                      <span className="text-right font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                        {d.displayValue}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Attendance vs. Clarity Quadrant Scatter Plot */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                <Target className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                Attendance vs. Clarity Quadrant Map
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Click any dot to open the student&apos;s 360° drawer
              </p>
            </div>
            <UndoRedoControls />
          </div>

          {scatterPoints.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
              No tracked student records yet. Fill a lecture period to plot the quadrant map.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="w-full overflow-x-auto">
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[560px] h-auto mx-auto block" role="img" aria-label="Attendance versus clarity scatter plot">
                  {/* Quadrant background regions */}
                  <rect x={PL} y={PT} width={plotW * 0.75} height={yFor(thresholds.weakClarityThreshold) - PT} className="fill-amber-50/70 dark:fill-amber-950/25" />
                  <rect x={xFor(75)} y={PT} width={plotW * 0.25} height={yFor(thresholds.weakClarityThreshold) - PT} className="fill-emerald-50/80 dark:fill-emerald-950/25" />
                  <rect x={PL} y={yFor(thresholds.weakClarityThreshold)} width={plotW * 0.75} height={H - PB - yFor(thresholds.weakClarityThreshold)} className="fill-rose-50/80 dark:fill-rose-950/25" />
                  <rect x={xFor(75)} y={yFor(thresholds.weakClarityThreshold)} width={plotW * 0.25} height={H - PB - yFor(thresholds.weakClarityThreshold)} className="fill-sky-50/70 dark:fill-sky-950/25" />

                  {/* Frame & Threshold guides */}
                  <rect x={PL} y={PT} width={plotW} height={plotH} fill="none" className="stroke-slate-300 dark:stroke-slate-700" strokeWidth={1} />
                  <line x1={xFor(75)} y1={PT} x2={xFor(75)} y2={H - PB} className="stroke-slate-400 dark:stroke-slate-500" strokeDasharray="4 3" strokeWidth={1} />
                  <line x1={PL} y1={yFor(thresholds.weakClarityThreshold)} x2={W - PR} y2={yFor(thresholds.weakClarityThreshold)} className="stroke-slate-400 dark:stroke-slate-500" strokeDasharray="4 3" strokeWidth={1} />

                  {/* Quadrant labels */}
                  <text x={PL + 6} y={PT + 13} className="fill-amber-800 dark:fill-amber-300 text-[9px] font-medium">Attendance Support</text>
                  <text x={W - PR - 6} y={PT + 13} textAnchor="end" className="fill-emerald-800 dark:fill-emerald-300 text-[9px] font-medium">Thriving</text>
                  <text x={PL + 6} y={H - PB - 6} className="fill-rose-800 dark:fill-rose-300 text-[9px] font-medium">Priority Intervention</text>
                  <text x={W - PR - 6} y={H - PB - 6} textAnchor="end" className="fill-sky-800 dark:fill-sky-300 text-[9px] font-medium">Concept Gap</text>

                  {/* Y-axis ticks */}
                  {[1, 2, 3, 4, 5].map((yVal) => (
                    <text key={yVal} x={PL - 8} y={yFor(yVal) + 3} textAnchor="end" className="fill-slate-500 dark:fill-slate-400 text-[9.5px] font-mono">
                      {yVal}.0
                    </text>
                  ))}
                  {/* X-axis ticks */}
                  {[0, 25, 50, 75, 100].map((xVal) => (
                    <text key={xVal} x={xFor(xVal)} y={H - PB + 13} textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 text-[9.5px] font-mono">
                      {xVal}%
                    </text>
                  ))}
                  <text x={PL + plotW / 2} y={H - 5} textAnchor="middle" className="fill-slate-600 dark:fill-slate-400 text-[10px] font-medium">
                    Attendance %
                  </text>

                  {/* Student dots */}
                  {scatterPoints.map((s) => {
                    const cx = xFor(s.attendancePct);
                    const cy = yFor(s.avgClarity);
                    const fill = s.isAtRisk ? '#e11d48' : s.overallStatus === 'Mastered' ? '#059669' : '#d97706';
                    const isPinned = pinnedSet.has(s.student.id);
                    const isHovered = hoveredDotId === s.student.id;
                    return (
                      <g
                        key={s.student.id}
                        className="cursor-pointer"
                        onMouseEnter={() => setHoveredDotId(s.student.id)}
                        onMouseLeave={() => setHoveredDotId(null)}
                        onClick={() => onOpenStudentDrawer(s.student.id)}
                      >
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isHovered ? 7.5 : isPinned ? 6.5 : 5}
                          fill={fill}
                          fillOpacity={0.88}
                          stroke={isPinned ? '#facc15' : '#ffffff'}
                          strokeWidth={isPinned ? 2 : 1.2}
                        />
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="min-h-[22px] text-[11px] text-slate-600 dark:text-slate-300 text-center tabular-nums">
                {hoveredDot ? (
                  <span>
                    <strong>{hoveredDot.student.name}</strong> ({hoveredDot.student.regNo}) · Attendance {hoveredDot.attendancePct}% · Clarity {hoveredDot.avgClarity.toFixed(2)}/5 · {hoveredDot.overallStatus}
                  </span>
                ) : (
                  <span className="text-slate-400 dark:text-slate-500">
                    Hover a dot to inspect · Red = At-Risk · Amber = Progressing · Green = Mastered · Yellow ring = Pinned
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Viva / Cold-Call Picker + Priority Watchlist + Thresholds & CSV Hub */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Random Viva / Cold-Call Picker */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Shuffle className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Classroom Viva Picker
            </h2>
            <UndoRedoControls />
          </div>
          <div className="flex items-center gap-2">
            <select
              value={pickerFilter}
              onChange={(e) => setPickerFilter(e.target.value as typeof pickerFilter)}
              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
            >
              <option value="all">All students ({students.length})</option>
              <option value="at-risk">At-Risk only ({analytics.atRiskStudents.length})</option>
              <option value="pinned">Watchlist / Pinned ({pinnedIds.length})</option>
              <option value="passive">Passive / Low Interaction</option>
            </select>
            <button
              type="button"
              onClick={handlePickRandom}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-md whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Pick Next
            </button>
          </div>
          {pickedInsight ? (
            <div className="rounded-md border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/40 p-3 space-y-1.5">
              <div className="text-[10.5px] font-mono text-indigo-700 dark:text-indigo-300">{pickedInsight.student.regNo}</div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">{pickedInsight.student.name}</div>
              <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                {pickedInsight.overallStatus} · Clarity {pickedInsight.avgClarity > 0 ? pickedInsight.avgClarity.toFixed(1) : '—'}/5 · Att {pickedInsight.attendancePct}%
              </div>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenStudentDrawer(pickedInsight.student.id)}
                  className="text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:underline"
                >
                  Open 360° Drawer
                </button>
                <button
                  type="button"
                  onClick={() => togglePin(pickedInsight.student.id)}
                  className="text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:underline"
                >
                  {pinnedSet.has(pickedInsight.student.id) ? 'Unpin' : 'Pin to Watchlist'}
                </button>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pick a student fairly during class check-ins or quick viva questions. {pickedIds.length > 0 ? `(${pickedIds.length} called so far)` : ''}
            </p>
          )}
          {pickedIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPickedIds([]);
                setCurrentPickId(null);
              }}
              className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 underline"
            >
              Reset called list ({pickedIds.length})
            </button>
          )}
        </section>

        {/* Priority Watchlist */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <Pin className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Priority Watchlist ({pinnedIds.length})
            </h2>
            <UndoRedoControls />
          </div>
          {pinnedIds.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click the pin icon next to any student in the Daily Grid to keep them on your daily follow-up watchlist.
            </p>
          ) : (
            <ul className="space-y-1.5 max-h-44 overflow-y-auto">
              {pinnedIds.map((id) => {
                const s = insightMap.get(id);
                if (!s) return null;
                return (
                  <li
                    key={id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenStudentDrawer(id)}
                      className="text-left min-w-0 flex-1 hover:text-sky-700 dark:hover:text-sky-400"
                    >
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{s.student.name}</div>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                        {s.student.regNo} · {s.avgClarity > 0 ? `${s.avgClarity.toFixed(1)}/5` : 'Untracked'} · {s.overallStatus}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePin(id)}
                      title="Remove from watchlist"
                      className="text-[10.5px] text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                    >
                      Remove
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Alert Thresholds & CSV Export Hub */}
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <SlidersHorizontal className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Thresholds &amp; CSV Export
            </h2>
            <UndoRedoControls />
          </div>
          <div className="space-y-2.5 text-xs">
            <label className="flex items-center justify-between gap-2">
              <span className="text-slate-700 dark:text-slate-300">Weak topic clarity &lt;</span>
              <select
                value={thresholds.weakClarityThreshold}
                onChange={(e) => updateThreshold('weakClarityThreshold', Number(e.target.value))}
                className="px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {[2.5, 2.8, 3.0, 3.2, 3.5, 4.0].map((v) => (
                  <option key={v} value={v}>
                    {v.toFixed(1)} / 5
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center justify-between gap-2">
              <span className="text-slate-700 dark:text-slate-300">Exit-ticket miss alert ≥</span>
              <select
                value={thresholds.exitMissFlagCount}
                onChange={(e) => updateThreshold('exitMissFlagCount', Number(e.target.value))}
                className="px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {[1, 2, 3, 4, 5].map((v) => (
                  <option key={v} value={v}>
                    {v} missed
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center justify-between gap-2">
              <span className="text-slate-700 dark:text-slate-300">Consecutive low periods ≥</span>
              <select
                value={thresholds.consecutiveLowCount}
                onChange={(e) => updateThreshold('consecutiveLowCount', Number(e.target.value))}
                className="px-2 py-1 text-xs font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {[2, 3, 4, 5].map((v) => (
                  <option key={v} value={v}>
                    {v} periods
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => handleExportCsv('summary')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B365D] dark:text-sky-200 bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 rounded-md hover:bg-sky-100 dark:hover:bg-slate-700 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export Student Summary (.csv)
            </button>
            <button
              type="button"
              onClick={() => handleExportCsv('period')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export Active Period Matrix (.csv)
            </button>
          </div>
        </section>
      </div>

      {/* Row 3: Side-by-Side Student Comparison */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
              <GitCompareArrows className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Side-by-Side Student Comparison
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Compare up to 3 students across attendance, clarity, derivation, exit-tickets, and unit averages
            </p>
          </div>
          <UndoRedoControls />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {[0, 1, 2].map((slotIdx) => (
            <select
              key={slotIdx}
              value={compareIds[slotIdx]}
              onChange={(e) => {
                const next: [string, string, string] = [...compareIds] as [string, string, string];
                next[slotIdx] = e.target.value;
                setCompareIds(next);
              }}
              className="px-2.5 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100"
            >
              <option value="">— Select Student {slotIdx + 1} —</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.regNo} · {s.name}
                </option>
              ))}
            </select>
          ))}
        </div>

        {comparedInsights.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[520px]">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-700 text-left text-slate-600 dark:text-slate-300">
                  <th className="py-2 px-3 w-48">Metric</th>
                  {comparedInsights.map((s) => (
                    <th key={s.student.id} className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => onOpenStudentDrawer(s.student.id)}
                        className="font-semibold text-slate-900 dark:text-white hover:text-sky-700 dark:hover:text-sky-400 text-left"
                      >
                        {s.student.name}
                      </button>
                      <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-normal">{s.student.regNo}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                <tr>
                  <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400">Overall Status</td>
                  {comparedInsights.map((s) => (
                    <td
                      key={s.student.id}
                      className={`py-1.5 px-3 font-semibold ${
                        s.overallStatus === 'At-Risk'
                          ? 'text-rose-700 dark:text-rose-400'
                          : s.overallStatus === 'Mastered'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {s.overallStatus}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400">Attendance %</td>
                  {comparedInsights.map((s) => (
                    <td key={s.student.id} className="py-1.5 px-3 font-mono tabular-nums">
                      {s.trackedPeriods > 0 ? `${s.attendancePct}%` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400">Avg Clarity / Derivation</td>
                  {comparedInsights.map((s) => (
                    <td key={s.student.id} className="py-1.5 px-3 font-mono tabular-nums">
                      {s.trackedPeriods > 0 ? `${s.avgClarity.toFixed(2)} / ${s.avgDerivation.toFixed(2)}` : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400">Exit-Ticket Misses</td>
                  {comparedInsights.map((s) => (
                    <td key={s.student.id} className="py-1.5 px-3 font-mono tabular-nums">
                      {s.exitTicketMisses}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400">Remedial Logs</td>
                  {comparedInsights.map((s) => (
                    <td key={s.student.id} className="py-1.5 px-3 font-mono tabular-nums">
                      {monitorData.remedialLogs?.[s.student.id]?.length || 0}
                    </td>
                  ))}
                </tr>
                {ALL_UNITS.map((unit) => (
                  <tr key={unit}>
                    <td className="py-1.5 px-3 text-slate-500 dark:text-slate-400 font-mono text-[11px]">{unit} Clarity</td>
                    {comparedInsights.map((s) => {
                      const u = s.unitAverages.find((x) => x.unit === unit);
                      return (
                        <td key={s.student.id} className="py-1.5 px-3 font-mono tabular-nums">
                          {u && u.count > 0 ? `${u.avgClarity.toFixed(1)}/5` : '—'}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
