import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, CalendarCheck, ClipboardCopy, ClipboardPaste, FileUp, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  type CourseBinder,
  type FacultyTimetable,
  formatIsoToDmy,
  type LessonPlanPayload,
  type LessonPlanRow,
  PO_PSO_HEADERS,
  type SyllabusPayload,
  type YearCalendarEntry,
} from '../types/iqac';
import { applyScheduleToLessonRows, generateSemesterSlots, getCourseWeeklySlots } from '../lib/scheduler';
import {
  buildLessonRowsFromGrid,
  detectUnitMarker,
  isLessonPlanHeaderRow,
  isMultiCellGrid,
  LESSON_UNITS,
  lessonPlanToClipboardBundle,
  type LessonUnit,
  parseClipboardGrid,
  parseDocxLessonPlan,
  stripListBullet,
} from '../lib/tablePaste';
import { LessonPlanBulkPasteModal, type StagedUnitApply } from './LessonPlanBulkPasteModal';
import { BulkEntryButton, SectionBulkEntryModal } from './SectionBulkEntryModal';
import { WordLikeCell } from './WordLikeCell';

interface LessonPlanEditorProps {
  course: CourseBinder;
  timetable: FacultyTimetable | null;
  syllabus: SyllabusPayload;
  data: LessonPlanPayload;
  yearCalendar?: YearCalendarEntry | null;
  onCourseChange: (patch: Partial<CourseBinder>) => Promise<void>;
  onChange: (next: LessonPlanPayload) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const UNITS: LessonUnit[] = LESSON_UNITS;

const PLAN_ROW_FIELDS: Array<
  'topic' | 'ilo' | 'coMapped' | 'btLevel' | 'plannedDate' | 'plannedPeriod' | 'actualDate' | 'actualPeriod'
> = [
  'topic',
  'ilo',
  'coMapped',
  'btLevel',
  'plannedDate',
  'plannedPeriod',
  'actualDate',
  'actualPeriod',
];

const TL_FIELDS: Array<
  'co' | 'sessionOutcome' | 'learningSpace' | 'methodology' | 'plannedMonthWeek' | 'actualDate' | 'periodDuration'
> = [
  'co',
  'sessionOutcome',
  'learningSpace',
  'methodology',
  'plannedMonthWeek',
  'actualDate',
  'periodDuration',
];

const ASSESSMENT_FIELDS: Array<keyof LessonPlanPayload['assessments'][number]> = [
  'label',
  'partA',
  'partB',
  'partC',
  'totalMarks',
  'co1',
  'co2',
  'co3',
  'co4',
  'co5',
  'k1',
  'k2',
  'k3',
  'k4',
  'k5',
  'k6',
  'proposedDate',
];

export const LessonPlanEditor: React.FC<LessonPlanEditorProps> = ({
  course,
  timetable,
  syllabus,
  data,
  yearCalendar,
  onCourseChange,
  onChange,
  onToast,
}) => {
  const [semStart, setSemStart] = useState(course.semesterStart || '');
  const [semEnd, setSemEnd] = useState(course.semesterEnd || '');
  const [excludedInput, setExcludedInput] = useState((course.excludedDates || []).join(', '));
  const [drafting, setDrafting] = useState(false);
  const [importingDocx, setImportingDocx] = useState(false);
  const [pasteModalUnit, setPasteModalUnit] = useState<LessonUnit | 'auto' | null>(null);
  const [sectionBulkModal, setSectionBulkModal] = useState<'outcomes' | 'po_matrix' | 'tl' | 'assessments' | null>(null);
  const docxInputRef = useRef<HTMLInputElement | null>(null);
  const pendingFocusRowIdRef = useRef<string | null>(null);
  const outcomesRef = useRef<HTMLDivElement | null>(null);
  const planRef = useRef<HTMLDivElement | null>(null);
  const tlRef = useRef<HTMLDivElement | null>(null);
  const assessmentsRef = useRef<HTMLDivElement | null>(null);

  const scrollToSection = (ref: React.RefObject<HTMLDivElement | null>) => {
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  useEffect(() => {
    if (pendingFocusRowIdRef.current) {
      pendingFocusRowIdRef.current = null;
    }
  }, [data.rows]);

  const weeklySlots = useMemo(
    () => getCourseWeeklySlots(timetable, course.code, course.abbrev),
    [timetable, course.code, course.abbrev],
  );

  const parseExcludedDates = (raw: string): string[] =>
    raw
      .split(/[,\s;]+/)
      .map((s) => s.trim())
      .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s));

  const handleAutoSchedule = async () => {
    if (!semStart || !semEnd) {
      onToast('Please enter both Semester Start Date and End Date first.', 'error');
      return;
    }
    if (weeklySlots.length === 0) {
      onToast(
        `No matching periods found for "${course.code}" (${course.abbrev || 'no abbrev'}) in your Faculty Timetable.`,
        'error',
      );
      return;
    }

    const excludedDates = parseExcludedDates(excludedInput);
    const slots = generateSemesterSlots({
      timetable,
      courseCode: course.code,
      courseAbbrev: course.abbrev,
      semesterStart: semStart,
      semesterEnd: semEnd,
      excludedDates,
      neededCount: data.rows.length,
    });

    if (slots.length === 0) {
      onToast('No valid class dates found in that date range. Check your start/end dates and holidays.', 'error');
      return;
    }

    const { updatedRows, scheduledCount, unscheduledCount } = applyScheduleToLessonRows(data.rows, slots);
    onChange({ ...data, rows: updatedRows });
    await onCourseChange({ semesterStart: semStart, semesterEnd: semEnd, excludedDates });

    if (unscheduledCount > 0) {
      onToast(
        `Scheduled ${scheduledCount} session(s). ${unscheduledCount} topic(s) exceeded your semester end date.`,
        'info',
      );
    } else {
      onToast(`Auto-scheduled all ${scheduledCount} lecture dates & periods from your timetable.`, 'success');
    }
  };

  const handleConfirmFromCalendar = async () => {
    if (!yearCalendar) {
      onToast('Open Academic Calendar in the sidebar to configure dates first.', 'info');
      return;
    }
    const nextStart = yearCalendar.semesterStart || semStart;
    const nextEnd = yearCalendar.semesterEnd || semEnd;
    const holidayIsos = yearCalendar.holidays.map((h) => h.date);
    const nextExcluded = holidayIsos.length > 0 ? holidayIsos : parseExcludedDates(excludedInput);

    setSemStart(nextStart);
    setSemEnd(nextEnd);
    setExcludedInput(nextExcluded.join(', '));

    const fmtRange = (start?: string, end?: string) =>
      start ? (end && end !== start ? `${formatIsoToDmy(start)}–${formatIsoToDmy(end)}` : formatIsoToDmy(start)) : '';

    const nextAssessments = data.assessments.map((a) => {
      const lbl = a.label.toLowerCase();
      if (lbl.includes('ciat') && lbl.includes('1') && yearCalendar.ciat1Date) {
        return { ...a, proposedDate: fmtRange(yearCalendar.ciat1Date, yearCalendar.ciat1EndDate) };
      }
      if (lbl.includes('ciat') && lbl.includes('2') && yearCalendar.ciat2Date) {
        return { ...a, proposedDate: fmtRange(yearCalendar.ciat2Date, yearCalendar.ciat2EndDate) };
      }
      if (lbl.includes('assignment') && (yearCalendar.assignment1Submission || yearCalendar.assignment1Issue)) {
        return { ...a, proposedDate: formatIsoToDmy(yearCalendar.assignment1Submission || yearCalendar.assignment1Issue) };
      }
      if (lbl.includes('ese') && yearCalendar.eseDate) {
        return { ...a, proposedDate: formatIsoToDmy(yearCalendar.eseDate) };
      }
      return a;
    });

    let nextRows = data.rows;
    let scheduledMsg = '';
    if (nextStart && nextEnd && weeklySlots.length > 0) {
      const slots = generateSemesterSlots({
        timetable,
        courseCode: course.code,
        courseAbbrev: course.abbrev,
        semesterStart: nextStart,
        semesterEnd: nextEnd,
        excludedDates: nextExcluded,
        neededCount: data.rows.length,
      });
      if (slots.length > 0) {
        const res = applyScheduleToLessonRows(data.rows, slots);
        nextRows = res.updatedRows;
        scheduledMsg = ` and scheduled ${res.scheduledCount} lecture slot(s)`;
      }
    }

    onChange({ ...data, rows: nextRows, assessments: nextAssessments });
    await onCourseChange({ semesterStart: nextStart, semesterEnd: nextEnd, excludedDates: nextExcluded });
    onToast(`Confirmed Year ${yearCalendar.year} calendar dates${scheduledMsg}.`, 'success');
  };

  const handleDraftFromSyllabus = async () => {
    const hasContent = syllabus.units.some((u) => u.content.trim().length > 0) || course.title.trim().length > 0;
    if (!hasContent) {
      onToast('Please add course title or unit content in the Syllabus first.', 'error');
      return;
    }
    setDrafting(true);
    try {
      const response = await fetch('/api/draft-lesson-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseCode: course.code,
          courseTitle: course.title,
          courseObjective: syllabus.objective,
          units: syllabus.units,
          totalHours: Number(syllabus.totalHours) || 45,
        }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(json?.error || `Drafting failed (${response.status})`);

      const result = json?.data || {};
      const nextOutcomes = Array.isArray(result.courseOutcomes) && result.courseOutcomes.length > 0
        ? data.outcomes.map((existing, idx) => {
            const match = result.courseOutcomes[idx];
            return match
              ? {
                  ...existing,
                  code: String(match.code || existing.code),
                  statement: String(match.statement || existing.statement),
                  btLevel: String(match.btLevel || existing.btLevel),
                }
              : existing;
          })
        : data.outcomes;

      let nextRows: LessonPlanRow[] = Array.isArray(result.topics) && result.topics.length > 0
        ? result.topics.map((t: Record<string, unknown>, idx: number) => ({
            id: `lp-${Date.now().toString(36)}-${idx}`,
            unit: UNITS.includes(t.unit as typeof UNITS[number]) ? (t.unit as typeof UNITS[number]) : 'UNIT-I',
            topic: String(t.topic || ''),
            ilo: String(t.ilo || ''),
            coMapped: String(t.coMapped || 'CO1'),
            btLevel: String(t.btLevel || 'K2'),
            plannedDate: '',
            plannedPeriod: '',
            actualDate: '',
            actualPeriod: '',
          }))
        : data.rows;

      // Immediately chain deterministic date mapping if dates & timetable exist
      if (semStart && semEnd && weeklySlots.length > 0) {
        const excludedDates = parseExcludedDates(excludedInput);
        const slots = generateSemesterSlots({
          timetable,
          courseCode: course.code,
          courseAbbrev: course.abbrev,
          semesterStart: semStart,
          semesterEnd: semEnd,
          excludedDates,
          neededCount: nextRows.length,
        });
        if (slots.length > 0) {
          nextRows = applyScheduleToLessonRows(nextRows, slots).updatedRows;
        }
      }

      const nextMethods = Array.isArray(result.methodologies) && result.methodologies.length > 0
        ? result.methodologies.map((m: Record<string, unknown>, idx: number) => ({
            id: `tl-${Date.now().toString(36)}-${idx}`,
            co: String(m.co || `CO${idx + 1}`),
            sessionOutcome: String(m.sessionOutcome || ''),
            learningSpace: String(m.learningSpace || 'Lecture Hall'),
            methodology: String(m.methodology || ''),
            plannedMonthWeek: String(m.plannedMonthWeek || ''),
            actualDate: '',
            periodDuration: '',
          }))
        : data.methodologies;

      onChange({
        ...data,
        outcomes: nextOutcomes,
        rows: nextRows,
        methodologies: nextMethods,
      });
      scrollToSection(planRef);
      onToast(`Drafted ${nextRows.length} lecture topics, COs, and methodologies from your syllabus.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to draft lesson plan.', 'error');
    } finally {
      setDrafting(false);
    }
  };

  const addRowToUnit = (unit: typeof UNITS[number], initialTopic = '') => {
    const unitNum = UNITS.indexOf(unit) + 1;
    const newId = `lp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const newRow: LessonPlanRow = {
      id: newId,
      unit,
      topic: initialTopic,
      ilo: '',
      coMapped: `CO${unitNum}`,
      btLevel: 'K2',
      plannedDate: '',
      plannedPeriod: '',
      actualDate: '',
      actualPeriod: '',
    };
    pendingFocusRowIdRef.current = newId;
    const nextRows = [...data.rows, newRow];
    const ordered: LessonPlanRow[] = [];
    for (const u of UNITS) {
      ordered.push(...nextRows.filter((r) => r.unit === u));
    }
    onChange({ ...data, rows: ordered });
  };

  const handleDirectDocxImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.docx$/i.test(file.name)) {
      onToast('Please choose a Word .docx file (save old .doc files as .docx first).', 'error');
      return;
    }

    setImportingDocx(true);
    try {
      const parsed = await parseDocxLessonPlan(file);
      if (parsed.matchedSections.length === 0) {
        onToast(
          'No matching Course Plan tables (COs, Unit Plan, TL Methods, or Assessments) were found in that Word file.',
          'error',
        );
        return;
      }

      // Merge ONLY the subdivisions found in the Word file (ignore headers/banners/signatures/unrelated tables)
      const nextOutcomes = data.outcomes.map((existing) => {
        const matchedCo = parsed.outcomes.find((o) => o.code === existing.code);
        const matchedPo = parsed.poMatrix[existing.code];
        return {
          ...existing,
          statement: matchedCo ? matchedCo.statement || existing.statement : existing.statement,
          btLevel: matchedCo ? matchedCo.btLevel || existing.btLevel : existing.btLevel,
          poMap: matchedPo ? { ...(existing.poMap || {}), ...matchedPo } : existing.poMap,
        };
      });

      let nextRows = data.rows;
      if (parsed.rows.length > 0) {
        const touchedUnits = new Set(parsed.rows.map((r) => r.unit));
        const kept = data.rows.filter((r) => !touchedUnits.has(r.unit));
        const combined = [...kept, ...parsed.rows];
        const ordered: LessonPlanRow[] = [];
        for (const u of UNITS) {
          ordered.push(...combined.filter((r) => r.unit === u));
        }
        nextRows = ordered;
      }

      const nextMethodologies = parsed.methodologies.length > 0 ? parsed.methodologies : data.methodologies;
      const nextAssessments = parsed.assessments.length > 0 ? parsed.assessments : data.assessments;

      onChange({
        ...data,
        outcomes: nextOutcomes,
        rows: nextRows,
        methodologies: nextMethodologies,
        assessments: nextAssessments,
      });

      const skipNote =
        parsed.ignoredTables > 0
          ? ` (ignored ${parsed.ignoredTables} header/metadata/unrelated table${parsed.ignoredTables === 1 ? '' : 's'})`
          : '';
      onToast(`Imported ${parsed.matchedSections.join(', ')} from "${file.name}"${skipNote}.`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? `Word import failed: ${err.message}` : 'Could not read Word (.docx) file.', 'error');
    } finally {
      setImportingDocx(false);
    }
  };

  const updateRow = (id: string, patch: Partial<LessonPlanRow>) => {
    onChange({
      ...data,
      rows: data.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    });
  };

  const deleteRow = (id: string) => {
    onChange({
      ...data,
      rows: data.rows.filter((r) => r.id !== id),
    });
  };

  const applyBulkPasteRows = (
    pastedRows: LessonPlanRow[],
    targetUnit: LessonUnit | 'auto',
    mode: 'append' | 'replace',
  ) => {
    if (pastedRows.length === 0) return;

    let nextRows: LessonPlanRow[];
    if (mode === 'append') {
      nextRows = [...data.rows, ...pastedRows];
    } else if (targetUnit === 'auto') {
      const touchedUnits = new Set(pastedRows.map((r) => r.unit));
      const kept = data.rows.filter((r) => !touchedUnits.has(r.unit));
      nextRows = [...kept, ...pastedRows];
    } else {
      const kept = data.rows.filter((r) => r.unit !== targetUnit);
      nextRows = [...kept, ...pastedRows];
    }

    // Keep units ordered cleanly from UNIT-I through UNIT-V
    const ordered: LessonPlanRow[] = [];
    for (const u of UNITS) {
      ordered.push(...nextRows.filter((r) => r.unit === u));
    }
    onChange({ ...data, rows: ordered });
    onToast(
      `Pasted ${pastedRows.length} session row(s) (${mode === 'replace' ? 'replaced' : 'appended'}) into Lesson Plan.`,
      'success',
    );
  };

  const applyBulkPasteBatches = (batches: StagedUnitApply[]) => {
    if (batches.length === 0) return;
    const stamp = Date.now().toString(36);
    let working = [...data.rows];
    let totalAdded = 0;

    batches.forEach((batch, bIdx) => {
      const normalized = batch.rows.map((r, rIdx) => ({
        ...r,
        id: `lp-u-${stamp}-${bIdx}-${rIdx}`,
      }));
      totalAdded += normalized.length;

      if (batch.mode === 'append') {
        working = [...working, ...normalized];
      } else if (batch.targetUnit === 'auto') {
        const touchedUnits = new Set(normalized.map((r) => r.unit));
        working = [...working.filter((r) => !touchedUnits.has(r.unit)), ...normalized];
      } else {
        working = [...working.filter((r) => r.unit !== batch.targetUnit), ...normalized];
      }
    });

    const ordered: LessonPlanRow[] = [];
    for (const u of UNITS) {
      ordered.push(...working.filter((r) => r.unit === u));
    }
    onChange({ ...data, rows: ordered });

    const labelList = batches
      .map((b) => (b.targetUnit === 'auto' ? `Auto (${b.rows.length})` : `${b.targetUnit} (${b.rows.length})`))
      .join(', ');
    onToast(`Applied ${totalAdded} session row(s) across ${labelList}.`, 'success');
  };

  const handleCopyAllPlan = async () => {
    const bundle = lessonPlanToClipboardBundle(course, data);
    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([bundle.html], { type: 'text/html' }),
            'text/plain': new Blob([bundle.text], { type: 'text/plain' }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(bundle.text);
      }
      onToast('Copied entire 3-section Course Plan — paste straight into Microsoft Word or Excel.', 'success');
    } catch {
      try {
        await navigator.clipboard.writeText(bundle.text);
        onToast('Copied entire Course Plan as text table — paste into Word or Excel.', 'success');
      } catch {
        onToast('Clipboard permission blocked. Allow clipboard access to copy.', 'error');
      }
    }
  };

  const handlePlanCellPaste = (
    e: React.ClipboardEvent<HTMLElement>,
    unit: LessonUnit,
    rowIndexInUnit: number,
    colIndex: number,
  ) => {
    const grid = parseClipboardGrid(e.clipboardData);
    if (!isMultiCellGrid(grid)) return;
    e.preventDefault();

    // If the user pasted a multi-unit block (contains UNIT-I..V dividers) into col 0, route through smart multi-unit parser
    const hasUnitMarkers = grid.some((r) => detectUnitMarker(r) !== null);
    if (hasUnitMarkers) {
      const parsed = buildLessonRowsFromGrid(grid, {
        targetUnit: 'auto',
        stripSerialCol: 'auto',
        skipHeaderRows: true,
      });
      if (parsed.rows.length > 0) {
        applyBulkPasteRows(parsed.rows, 'auto', 'replace');
      }
      return;
    }

    const cleanGrid = grid.filter((r) => !isLessonPlanHeaderRow(r));
    if (cleanGrid.length === 0) return;

    // Auto-skip S.No. column when pasting into Topic (col 0) from Word/Excel
    let normalizedGrid = cleanGrid;
    if (colIndex === 0) {
      const multiCol = cleanGrid.filter((r) => r.length >= 2);
      if (multiCol.length > 0) {
        const serialLike = multiCol.filter((r) => /^\d{1,3}\.?$/.test((r[0] || '').trim())).length;
        if (serialLike / multiCol.length >= 0.75) {
          normalizedGrid = cleanGrid.map((r) => (r.length >= 2 ? r.slice(1) : r));
        }
      }
    }

    const unitRows = data.rows.filter((r) => r.unit === unit).map((r) => ({ ...r }));
    const unitNum = UNITS.indexOf(unit) + 1;
    const stamp = Date.now().toString(36);

    for (let rOff = 0; rOff < normalizedGrid.length; rOff++) {
      const targetIdx = rowIndexInUnit + rOff;
      while (unitRows.length <= targetIdx) {
        unitRows.push({
          id: `lp-p-${stamp}-${targetIdx}`,
          unit,
          topic: '',
          ilo: '',
          coMapped: `CO${unitNum}`,
          btLevel: 'K2',
          plannedDate: '',
          plannedPeriod: '',
          actualDate: '',
          actualPeriod: '',
        });
      }
      const pastedCols = normalizedGrid[rOff];
      for (let cOff = 0; cOff < pastedCols.length; cOff++) {
        const fieldIdx = colIndex + cOff;
        if (fieldIdx >= PLAN_ROW_FIELDS.length) break;
        const field = PLAN_ROW_FIELDS[fieldIdx];
        const rawVal = pastedCols[cOff];
        unitRows[targetIdx][field] =
          pastedCols.length === 1 && field === 'topic' ? stripListBullet(rawVal) : rawVal;
      }
    }

    const ordered: LessonPlanRow[] = [];
    for (const u of UNITS) {
      ordered.push(...(u === unit ? unitRows : data.rows.filter((r) => r.unit === u)));
    }
    onChange({ ...data, rows: ordered });
    onToast(`Pasted ${normalizedGrid.length} row(s) directly into ${unit}.`, 'success');
  };

  const handleOutcomePaste = (
    e: React.ClipboardEvent<HTMLElement>,
    startRowIdx: number,
    startCol: 'statement' | 'btLevel',
  ) => {
    const grid = parseClipboardGrid(e.clipboardData);
    if (!isMultiCellGrid(grid)) return;
    e.preventDefault();

    const next = data.outcomes.map((o) => ({ ...o }));
    for (let rOff = 0; rOff < grid.length; rOff++) {
      const idx = startRowIdx + rOff;
      if (idx >= next.length) break;
      let cols = grid[rOff];
      // Skip leading "CO1" / "1" label when pasting directly into statement
      if (startCol === 'statement' && cols.length >= 2 && /^(co\s*\d+|\d+\.?)$/i.test(cols[0].trim())) {
        cols = cols.slice(1);
      }
      if (startCol === 'statement') {
        if (cols[0] !== undefined) next[idx].statement = cols[0];
        if (cols[1] !== undefined) next[idx].btLevel = cols[1];
      } else {
        next[idx].btLevel = cols[0] || next[idx].btLevel;
      }
    }
    onChange({ ...data, outcomes: next });
    onToast(`Pasted ${Math.min(grid.length, next.length - startRowIdx)} Course Outcome row(s).`, 'success');
  };

  const handlePoMatrixPaste = (
    e: React.ClipboardEvent<HTMLSelectElement>,
    startRowIdx: number,
    startColIdx: number,
  ) => {
    const grid = parseClipboardGrid(e.clipboardData);
    if (!isMultiCellGrid(grid)) return;
    e.preventDefault();

    const next = data.outcomes.map((o) => ({ ...o, poMap: { ...(o.poMap || {}) } }));
    for (let rOff = 0; rOff < grid.length; rOff++) {
      const rowIdx = startRowIdx + rOff;
      if (rowIdx >= next.length) break;
      let cols = grid[rOff];
      if (startColIdx === 0 && cols.length > PO_PSO_HEADERS.length && /^co\s*\d+$/i.test(cols[0].trim())) {
        cols = cols.slice(1);
      }
      for (let cOff = 0; cOff < cols.length; cOff++) {
        const colIdx = startColIdx + cOff;
        if (colIdx >= PO_PSO_HEADERS.length) break;
        const val = (cols[cOff] || '').trim();
        next[rowIdx].poMap[PO_PSO_HEADERS[colIdx]] = ['1', '2', '3'].includes(val) ? val : '';
      }
    }
    onChange({ ...data, outcomes: next });
    onToast('Pasted CO–PO/PSO matrix values.', 'success');
  };

  const handleTlPaste = (
    e: React.ClipboardEvent<HTMLElement>,
    startRowIdx: number,
    startColIdx: number,
  ) => {
    const grid = parseClipboardGrid(e.clipboardData);
    if (!isMultiCellGrid(grid)) return;
    e.preventDefault();

    const next = data.methodologies.map((m) => ({ ...m }));
    const stamp = Date.now().toString(36);
    for (let rOff = 0; rOff < grid.length; rOff++) {
      const idx = startRowIdx + rOff;
      while (next.length <= idx) {
        next.push({
          id: `tl-p-${stamp}-${idx}`,
          co: 'CO1',
          sessionOutcome: '',
          learningSpace: 'Lecture Hall',
          methodology: '',
          plannedMonthWeek: '',
          actualDate: '',
          periodDuration: '',
        });
      }
      let cols = grid[rOff];
      // Skip leading S.No. column if copied from Word table
      if (startColIdx === 0 && cols.length >= 2 && /^\d{1,3}\.?$/.test(cols[0].trim())) {
        cols = cols.slice(1);
      }
      for (let cOff = 0; cOff < cols.length; cOff++) {
        const fIdx = startColIdx + cOff;
        if (fIdx >= TL_FIELDS.length) break;
        next[idx][TL_FIELDS[fIdx]] = cols[cOff];
      }
    }
    onChange({ ...data, methodologies: next });
    onToast(`Pasted ${grid.length} TL Methodology row(s).`, 'success');
  };

  const handleAssessmentPaste = (
    e: React.ClipboardEvent<HTMLElement>,
    startRowIdx: number,
    startColIdx: number,
  ) => {
    const grid = parseClipboardGrid(e.clipboardData);
    if (!isMultiCellGrid(grid)) return;
    e.preventDefault();

    const next = data.assessments.map((a) => ({ ...a }));
    for (let rOff = 0; rOff < grid.length; rOff++) {
      const idx = startRowIdx + rOff;
      if (idx >= next.length) break;
      const cols = grid[rOff];
      for (let cOff = 0; cOff < cols.length; cOff++) {
        const fIdx = startColIdx + cOff;
        if (fIdx >= ASSESSMENT_FIELDS.length) break;
        next[idx][ASSESSMENT_FIELDS[fIdx]] = cols[cOff];
      }
    }
    onChange({ ...data, assessments: next });
    onToast(`Pasted ${Math.min(grid.length, next.length - startRowIdx)} Assessment row(s).`, 'success');
  };

  return (
    <div className="space-y-5">
      {/* Timetable Auto-Scheduler Strip */}
      <section className="bg-white border border-slate-200 rounded-lg p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Timetable Date &amp; Topic Automation</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {weeklySlots.length > 0 ? (
                <>
                  Matched weekly slots from timetable:{' '}
                  <span className="font-mono text-slate-700">
                    {weeklySlots.map((s) => `${s.day.slice(0, 3)} P${s.period}`).join(' · ')}
                  </span>
                </>
              ) : (
                'No matching period slots found in your timetable yet. Ensure the course code or abbreviation matches.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {yearCalendar && (yearCalendar.semesterStart || yearCalendar.ciat1Date) && (
              <button
                type="button"
                onClick={() => void handleConfirmFromCalendar()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B365D] bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                Confirm Dates from Year {yearCalendar.year} Calendar
              </button>
            )}
            <button
              type="button"
              disabled={drafting}
              onClick={() => void handleDraftFromSyllabus()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {drafting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Draft Topics from Syllabus
            </button>
            <button
              type="button"
              onClick={() => void handleAutoSchedule()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] transition-colors whitespace-nowrap shrink-0"
            >
              <Calendar className="w-3.5 h-3.5" />
              Auto-Schedule Dates
            </button>
          </div>
        </div>

        {yearCalendar && (yearCalendar.semesterStart || yearCalendar.ciat1Date || yearCalendar.eseDate) && (
          <div className="mb-3 px-3 py-2 bg-slate-50 border border-slate-200 rounded-md text-[11px] text-slate-700 flex flex-wrap gap-x-4 gap-y-1 font-mono">
            <span>
              <strong>Year {yearCalendar.year} / Sem {yearCalendar.semesterLabel}</strong>
              {yearCalendar.totalWorkingDays ? ` (${yearCalendar.totalWorkingDays} days)` : ''}
            </span>
            {yearCalendar.semesterStart && (
              <span>
                Start: {formatIsoToDmy(yearCalendar.semesterStart)} → {formatIsoToDmy(yearCalendar.semesterEnd)}
              </span>
            )}
            {yearCalendar.ciat1Date && (
              <span>
                CIAT-I: {formatIsoToDmy(yearCalendar.ciat1Date)}
                {yearCalendar.ciat1EndDate ? `–${formatIsoToDmy(yearCalendar.ciat1EndDate)}` : ''}
              </span>
            )}
            {yearCalendar.ciat2Date && (
              <span>
                CIAT-II: {formatIsoToDmy(yearCalendar.ciat2Date)}
                {yearCalendar.ciat2EndDate ? `–${formatIsoToDmy(yearCalendar.ciat2EndDate)}` : ''}
              </span>
            )}
            {yearCalendar.eseDate && <span>ESE: {formatIsoToDmy(yearCalendar.eseDate)}</span>}
            <span>Holidays: {yearCalendar.holidays.length}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Semester Start Date</span>
            <input
              type="date"
              value={semStart}
              onChange={(e) => setSemStart(e.target.value)}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Semester End Date</span>
            <input
              type="date"
              value={semEnd}
              onChange={(e) => setSemEnd(e.target.value)}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block md:col-span-2">
            <span className="block text-xs font-medium text-slate-600 mb-1">
              Excluded Holidays / Exam Dates (YYYY-MM-DD, comma-separated)
            </span>
            <input
              type="text"
              value={excludedInput}
              placeholder="2026-08-15, 2026-09-05, 2026-10-02"
              onChange={(e) => setExcludedInput(e.target.value)}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
        </div>
      </section>

      {/* Sticky Whole-Document Toolbar: Jump Links + Smart Word (.docx) Import + Copy All */}
      <div className="sticky top-0 z-20 bg-white/95 backdrop-blur border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
        <div className="flex flex-wrap items-center gap-1">
          {[
            { label: '1. COs & PO Matrix', ref: outcomesRef },
            { label: `2. Unit Plan (${data.rows.length})`, ref: planRef },
            { label: `3. TL Methods (${data.methodologies.length})`, ref: tlRef },
            { label: '4. Assessments', ref: assessmentsRef },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => scrollToSection(item.ref)}
              className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={docxInputRef}
            type="file"
            accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => void handleDirectDocxImport(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={importingDocx}
            onClick={() => docxInputRef.current?.click()}
            title="Import Word (.docx) — automatically keeps only COs, Unit Plan, TL Methods & Assessments and skips banners/metadata"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            {importingDocx ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
            {importingDocx ? 'Importing Word…' : 'Import Word (.docx)'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopyAllPlan()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            Copy Whole Doc
          </button>
          <button
            type="button"
            onClick={() => setPasteModalUnit('UNIT-I')}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1B365D] bg-white border border-[#1B365D]/40 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            Bulk Entry (Unit-wise)
          </button>
        </div>
      </div>

      {/* ONE Single Combined Word-Style Course Plan Document (All 3 Subdivisions Together) */}
      <article className="bg-white border-2 border-slate-900 rounded-sm shadow-sm p-4 sm:p-6 space-y-8">
        {/* Document Header Summary */}
        <div className="border-b-2 border-slate-900 pb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900 tracking-wide uppercase">
              COURSE PLAN – THEORY COURSE (T)
            </h2>
            <p className="text-xs text-slate-700 mt-0.5 font-medium">
              {course.code} — {course.title}
              {course.yearSem ? ` · ${course.yearSem}` : ''}
              {course.academicYear ? ` · ${course.academicYear}` : ''}
            </p>
          </div>
          <p className="text-[11px] text-slate-500">
            All 3 subdivisions combined · Click any cell to type or paste (<kbd className="px-1 py-0.5 font-mono bg-slate-100 border border-slate-300 rounded">Ctrl+V</kbd>)
          </p>
        </div>

        {/* SUBDIVISION 1: 1. Course Outcomes & CO–PO/PSO Matrix */}
        <div ref={outcomesRef} className="space-y-4 scroll-mt-20">
          <section className="overflow-hidden border-2 border-slate-900 rounded-sm">
            <div className="px-3.5 py-2 bg-gradient-to-r from-sky-100 to-sky-50 border-b-2 border-sky-700 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-sky-950 uppercase tracking-wide">
                1. Course Outcomes (CO1 – CO5)
              </h3>
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-[11px] text-sky-800">Direct Word/Excel paste (Ctrl+V)</span>
                <BulkEntryButton compact onClick={() => setSectionBulkModal('outcomes')} />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-900 text-slate-900 font-bold">
                    <th className="py-2 px-2 w-16 border-r border-slate-900 text-center">CO</th>
                    <th className="py-2 px-2 border-r border-slate-900 text-left">On completion of the course, the students will be able to</th>
                    <th className="py-2 px-2 w-28 text-center">BT Level</th>
                  </tr>
                </thead>
                <tbody>
                  {data.outcomes.map((co, idx) => (
                    <tr key={co.code} className="border-b border-slate-400 last:border-b-0 align-top">
                      <td className="py-2 px-2 text-center font-bold font-mono text-[#1B365D] border-r border-slate-400 bg-slate-50/50">
                        {co.code}
                      </td>
                      <td className="p-0 border-r border-slate-400">
                        <WordLikeCell
                          value={co.statement}
                          placeholder="On completion of the course, the students will be able to..."
                          onPaste={(e) => handleOutcomePaste(e, idx, 'statement')}
                          onChange={(val) => {
                            const next = data.outcomes.map((o, i) => (i === idx ? { ...o, statement: val } : o));
                            onChange({ ...data, outcomes: next });
                          }}
                          className="text-xs px-2.5 py-1.5"
                        />
                      </td>
                      <td className="p-0">
                        <WordLikeCell
                          value={co.btLevel}
                          align="center"
                          placeholder="K2 / K3"
                          onPaste={(e) => handleOutcomePaste(e, idx, 'btLevel')}
                          onChange={(val) => {
                            const next = data.outcomes.map((o, i) => (i === idx ? { ...o, btLevel: val } : o));
                            onChange({ ...data, outcomes: next });
                          }}
                          className="text-xs font-mono py-1.5"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden border-2 border-slate-900 rounded-sm">
            <div className="px-3.5 py-2 bg-gradient-to-r from-indigo-100 to-indigo-50 border-b border-indigo-700 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-indigo-950">Mapping of COs with POs and PSOs</h3>
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline text-[11px] text-indigo-800">1 – Slight · 2 – Moderate · 3 – Substantial</span>
                <BulkEntryButton compact onClick={() => setSectionBulkModal('po_matrix')} />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[780px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-900 text-slate-900 font-bold">
                    <th className="py-1.5 px-2 text-center w-16 border-r border-slate-400">CO</th>
                    {PO_PSO_HEADERS.map((h) => (
                      <th key={h} className="py-1.5 px-1 text-center font-mono border-r border-slate-300 last:border-r-0">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.outcomes.map((co, idx) => (
                    <tr key={co.code} className="border-b border-slate-400 last:border-b-0">
                      <td className="py-1 px-2 text-center font-mono font-bold text-[#1B365D] border-r border-slate-400 bg-slate-50/50">
                        {co.code}
                      </td>
                      {PO_PSO_HEADERS.map((h, hIdx) => (
                        <td key={h} className="p-0.5 border-r border-slate-300 last:border-r-0">
                          <select
                            value={co.poMap?.[h] || ''}
                            onPaste={(e) => handlePoMatrixPaste(e, idx, hIdx)}
                            onChange={(e) => {
                              const next = data.outcomes.map((o, i) =>
                                i === idx ? { ...o, poMap: { ...(o.poMap || {}), [h]: e.target.value } } : o,
                              );
                              onChange({ ...data, outcomes: next });
                            }}
                            className="w-full px-0.5 py-1 text-center font-mono text-xs bg-white focus:bg-blue-50/70 outline-none"
                          >
                            <option value="">-</option>
                            <option value="1">1</option>
                            <option value="2">2</option>
                            <option value="3">3</option>
                          </select>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* SUBDIVISION 2: 2. Course Plan (UNIT-I – UNIT-V) */}
        <div ref={planRef} className="scroll-mt-20 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wide">
              2. Course Plan ({data.rows.length} session{data.rows.length === 1 ? '' : 's'})
            </h3>
            <span className="text-[11px] text-slate-500">
              Press Enter for a new row · Shift+Enter for a line break inside a cell
            </span>
          </div>

          {/* ONE Unified Official Sasurie Course Plan Table (Word-like entry) */}
          <section className="bg-white border-2 border-slate-900 rounded-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[960px] table-fixed">
                <thead>
                  <tr className="bg-slate-100 text-slate-900 font-bold text-center border-b border-slate-900">
                    <th rowSpan={2} className="py-2 px-1 w-[46px] border-r border-slate-900">S.No.</th>
                    <th rowSpan={2} className="py-2 px-2 w-[26%] border-r border-slate-900 text-left">Topic</th>
                    <th rowSpan={2} className="py-2 px-2 w-[26%] border-r border-slate-900 text-left">Intended Learning Outcomes (ILOs)</th>
                    <th rowSpan={2} className="py-2 px-1 w-[62px] border-r border-slate-900">CO(s)<br />Mapped</th>
                    <th rowSpan={2} className="py-2 px-1 w-[52px] border-r border-slate-900">BT<br />Level</th>
                    <th colSpan={2} className="py-1 px-1 border-r border-b border-slate-900">Planned</th>
                    <th colSpan={2} className="py-1 px-1 border-r border-b border-slate-900">Actual</th>
                    <th rowSpan={2} className="py-1 px-1 w-[34px]" />
                  </tr>
                  <tr className="bg-slate-100 text-slate-900 font-bold text-center border-b-2 border-slate-900">
                    <th className="py-1 px-1 w-[88px] border-r border-slate-900 text-[11px]">Date</th>
                    <th className="py-1 px-1 w-[68px] border-r border-slate-900 text-[11px]">Period</th>
                    <th className="py-1 px-1 w-[80px] border-r border-slate-900 text-[11px]">Date</th>
                    <th className="py-1 px-1 w-[56px] border-r border-slate-900 text-[11px]">Period</th>
                  </tr>
                </thead>
                <tbody>
                  {(() => {
                    let runningSno = 0;
                    return UNITS.map((unit, uIdx) => {
                      const unitRows = data.rows.filter((r) => r.unit === unit);
                      const unitThemes = [
                        { row: 'bg-sky-100/90 border-sky-700', text: 'text-sky-950', count: 'text-sky-800', btn: 'bg-[#0284C7] border-[#0284C7] hover:bg-[#0369A1]' },
                        { row: 'bg-teal-100/90 border-teal-700', text: 'text-teal-950', count: 'text-teal-800', btn: 'bg-[#0D9488] border-[#0D9488] hover:bg-[#0F766E]' },
                        { row: 'bg-indigo-100/90 border-indigo-700', text: 'text-indigo-950', count: 'text-indigo-800', btn: 'bg-[#4F46E5] border-[#4F46E5] hover:bg-[#4338CA]' },
                        { row: 'bg-amber-100/90 border-amber-700', text: 'text-amber-950', count: 'text-amber-800', btn: 'bg-[#D97706] border-[#D97706] hover:bg-[#B45309]' },
                        { row: 'bg-rose-100/90 border-rose-700', text: 'text-rose-950', count: 'text-rose-800', btn: 'bg-[#BE123C] border-[#BE123C] hover:bg-[#9F1239]' },
                      ];
                      const ut = unitThemes[uIdx % unitThemes.length];
                      return (
                        <React.Fragment key={unit}>
                          {/* Color-coded Unit Divider Row */}
                          <tr className={`${ut.row} border-t-2 border-b`}>
                            <td colSpan={10} className="py-1.5 px-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className={`font-bold ${ut.text} tracking-wide`}>
                                  {unit}
                                  <span className={`font-normal ${ut.count} ml-2 text-[11px]`}>
                                    ({unitRows.length} session{unitRows.length === 1 ? '' : 's'})
                                  </span>
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setPasteModalUnit(unit)}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-white border rounded transition-colors ${ut.btn}`}
                                  >
                                    <ClipboardPaste className="w-3 h-3" />
                                    Bulk Entry
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => addRowToUnit(unit)}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#1B365D] bg-white border border-slate-400 rounded hover:bg-slate-50"
                                  >
                                    <Plus className="w-3 h-3" />
                                    Add Row
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>

                          {unitRows.length === 0 ? (
                            <tr className="border-b border-slate-300 bg-white">
                              <td className="py-1.5 px-1 text-center text-slate-300 font-mono border-r border-slate-400">—</td>
                              <td colSpan={8} className="p-0 border-r border-slate-400">
                                <WordLikeCell
                                  value=""
                                  placeholder={`Click here and paste ${unit} rows from Word/Excel (Ctrl+V), or type a topic…`}
                                  onPaste={(e) => handlePlanCellPaste(e, unit, 0, 0)}
                                  onChange={(val) => {
                                    if (val.trim()) addRowToUnit(unit, val);
                                  }}
                                  className="text-xs italic text-slate-600 px-2 py-1.5"
                                />
                              </td>
                              <td className="p-0 text-center text-slate-300">—</td>
                            </tr>
                          ) : (
                            unitRows.map((row, rowIdx) => {
                              runningSno += 1;
                              return (
                                <tr key={row.id} className="border-b border-slate-400 bg-white align-top group">
                                  <td className="py-1.5 px-1 text-center font-mono text-[11px] text-slate-600 border-r border-slate-400 select-none bg-slate-50/40">
                                    {runningSno}
                                  </td>
                                  <td className="p-0 border-r border-slate-400">
                                    <WordLikeCell
                                      value={row.topic}
                                      placeholder="Lecture topic"
                                      autoFocusEnd={pendingFocusRowIdRef.current === row.id}
                                      onPaste={(e) => handlePlanCellPaste(e, unit, rowIdx, 0)}
                                      onEnterAddRow={() => addRowToUnit(unit)}
                                      onChange={(val) => updateRow(row.id, { topic: val })}
                                      className="text-xs"
                                    />
                                  </td>
                                  <td className="p-0 border-r border-slate-400">
                                    <WordLikeCell
                                      value={row.ilo}
                                      placeholder="Student will be able to..."
                                      onPaste={(e) => handlePlanCellPaste(e, unit, rowIdx, 1)}
                                      onEnterAddRow={() => addRowToUnit(unit)}
                                      onChange={(val) => updateRow(row.id, { ilo: val })}
                                      className="text-xs"
                                    />
                                  </td>
                                  <td className="p-0 border-r border-slate-400">
                                    <WordLikeCell
                                      value={row.coMapped}
                                      align="center"
                                      onPaste={(e) => handlePlanCellPaste(e, unit, rowIdx, 2)}
                                      onChange={(val) => updateRow(row.id, { coMapped: val })}
                                      className="text-xs font-mono"
                                    />
                                  </td>
                                  <td className="p-0 border-r border-slate-400">
                                    <WordLikeCell
                                      value={row.btLevel}
                                      align="center"
                                      onPaste={(e) => handlePlanCellPaste(e, unit, rowIdx, 3)}
                                      onChange={(val) => updateRow(row.id, { btLevel: val })}
                                      className="text-xs font-mono"
                                    />
                                  </td>
                                  <td className="p-0 border-r border-slate-400 bg-slate-50/40">
                                    <WordLikeCell
                                      value={row.plannedDate}
                                      align="center"
                                      placeholder="DD.MM.YYYY"
                                      onPaste={(e) => handlePlanCellPaste(e, unit, rowIdx, 4)}
                                      onChange={(val) => updateRow(row.id, { plannedDate: val })}
                                      className="text-[11px] font-mono"
                                    />
                                  </td>
                                  <td className="p-0 border-r border-slate-400 bg-slate-50/40">
                                    <WordLikeCell
                                      value={row.plannedPeriod}
                                      align="center"
                                      placeholder="P1 (Mon)"
                                      onPaste={(e) => handlePlanCellPaste(e, unit, rowIdx, 5)}
                                      onChange={(val) => updateRow(row.id, { plannedPeriod: val })}
                                      className="text-[11px]"
                                    />
                                  </td>
                                  <td className="p-0 border-r border-slate-400">
                                    <WordLikeCell
                                      value={row.actualDate}
                                      align="center"
                                      placeholder="DD.MM.YY"
                                      onPaste={(e) => handlePlanCellPaste(e, unit, rowIdx, 6)}
                                      onChange={(val) => updateRow(row.id, { actualDate: val })}
                                      className="text-[11px] font-mono"
                                    />
                                  </td>
                                  <td className="p-0 border-r border-slate-400">
                                    <WordLikeCell
                                      value={row.actualPeriod}
                                      align="center"
                                      placeholder="P1"
                                      onPaste={(e) => handlePlanCellPaste(e, unit, rowIdx, 7)}
                                      onChange={(val) => updateRow(row.id, { actualPeriod: val })}
                                      className="text-[11px]"
                                    />
                                  </td>
                                  <td className="p-0.5 text-center align-middle">
                                    <button
                                      type="button"
                                      title="Delete row"
                                      onClick={() => deleteRow(row.id)}
                                      className="p-1 text-slate-300 hover:text-red-600 group-hover:text-slate-500 rounded"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </React.Fragment>
                      );
                    });
                  })()}
                  {/* Bottom direct-paste starter row for effortless bulk Word/Excel Ctrl+V */}
                  <tr className="bg-slate-50 border-t-2 border-slate-900">
                    <td className="py-1.5 px-1 text-center text-slate-400 font-mono border-r border-slate-400">+</td>
                    <td colSpan={9} className="p-0">
                      <WordLikeCell
                        value=""
                        placeholder="Quick bulk paste: click here and press Ctrl+V to drop an entire multi-unit Word or Excel lesson plan table…"
                        onPaste={(e) => handlePlanCellPaste(e, 'UNIT-I', data.rows.filter((r) => r.unit === 'UNIT-I').length, 0)}
                        onChange={(val) => {
                          if (val.trim()) addRowToUnit('UNIT-V', val);
                        }}
                        className="text-xs text-slate-600 px-2.5 py-2"
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        {/* SUBDIVISION 3: 3. Teaching Learning Methodology & 4. Assessment Items */}
        <div ref={tlRef} className="space-y-6 scroll-mt-20">
          <section className="bg-white border-2 border-slate-900 rounded-sm overflow-hidden">
            <div className="px-3.5 py-2 bg-gradient-to-r from-teal-100 to-emerald-50 border-b-2 border-teal-700 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-teal-950 uppercase tracking-wide">3. Teaching Learning Methodology</h3>
              <div className="flex items-center gap-1.5">
                <BulkEntryButton compact onClick={() => setSectionBulkModal('tl')} />
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...data,
                      methodologies: [
                        ...data.methodologies,
                        {
                          id: `tl-${Date.now().toString(36)}`,
                          co: 'CO1',
                          sessionOutcome: '',
                          learningSpace: 'Lecture Hall',
                          methodology: '',
                          plannedMonthWeek: '',
                          actualDate: '',
                          periodDuration: '',
                        },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium text-[#1B365D] bg-white border border-slate-400 rounded hover:bg-slate-50"
                >
                  <Plus className="w-3 h-3" />
                  Add Row
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[820px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-900 text-slate-900 font-bold text-center">
                    <th className="py-2 px-1 w-10 border-r border-slate-400">S.No.</th>
                    <th className="py-2 px-2 w-16 border-r border-slate-400">CO</th>
                    <th className="py-2 px-2 text-left border-r border-slate-400">Session Outcome</th>
                    <th className="py-2 px-2 w-28 border-r border-slate-400">Learning Space</th>
                    <th className="py-2 px-2 w-40 border-r border-slate-400">TL Methodology</th>
                    <th className="py-2 px-2 w-24 border-r border-slate-400">Month &amp; Week</th>
                    <th className="py-2 px-2 w-24 border-r border-slate-400">Act. Date</th>
                    <th className="py-2 px-2 w-24 border-r border-slate-400">Duration</th>
                    <th className="py-2 px-1 w-8" />
                  </tr>
                </thead>
                <tbody>
                  {data.methodologies.map((m, idx) => (
                    <tr key={m.id} className="border-b border-slate-400 last:border-b-0 align-top group">
                      <td className="py-1.5 px-1 text-center font-mono text-[11px] text-slate-600 border-r border-slate-400 bg-slate-50/40">
                        {idx + 1}
                      </td>
                      <td className="p-0 border-r border-slate-300">
                        <WordLikeCell
                          value={m.co}
                          align="center"
                          onPaste={(e) => handleTlPaste(e, idx, 0)}
                          onChange={(val) => {
                            const next = data.methodologies.map((x, i) => (i === idx ? { ...x, co: val } : x));
                            onChange({ ...data, methodologies: next });
                          }}
                          className="text-xs font-mono"
                        />
                      </td>
                      <td className="p-0 border-r border-slate-300">
                        <WordLikeCell
                          value={m.sessionOutcome}
                          onPaste={(e) => handleTlPaste(e, idx, 1)}
                          onChange={(val) => {
                            const next = data.methodologies.map((x, i) =>
                              i === idx ? { ...x, sessionOutcome: val } : x,
                            );
                            onChange({ ...data, methodologies: next });
                          }}
                          className="text-xs"
                        />
                      </td>
                      <td className="p-0 border-r border-slate-300">
                        <WordLikeCell
                          value={m.learningSpace}
                          onPaste={(e) => handleTlPaste(e, idx, 2)}
                          onChange={(val) => {
                            const next = data.methodologies.map((x, i) =>
                              i === idx ? { ...x, learningSpace: val } : x,
                            );
                            onChange({ ...data, methodologies: next });
                          }}
                          className="text-xs"
                        />
                      </td>
                      <td className="p-0 border-r border-slate-300">
                        <WordLikeCell
                          value={m.methodology}
                          placeholder="ICT / Quiz / Tutorial"
                          onPaste={(e) => handleTlPaste(e, idx, 3)}
                          onChange={(val) => {
                            const next = data.methodologies.map((x, i) =>
                              i === idx ? { ...x, methodology: val } : x,
                            );
                            onChange({ ...data, methodologies: next });
                          }}
                          className="text-xs"
                        />
                      </td>
                      <td className="p-0 border-r border-slate-300">
                        <WordLikeCell
                          value={m.plannedMonthWeek}
                          placeholder="Aug Wk 2"
                          onPaste={(e) => handleTlPaste(e, idx, 4)}
                          onChange={(val) => {
                            const next = data.methodologies.map((x, i) =>
                              i === idx ? { ...x, plannedMonthWeek: val } : x,
                            );
                            onChange({ ...data, methodologies: next });
                          }}
                          className="text-xs"
                        />
                      </td>
                      <td className="p-0 border-r border-slate-300">
                        <WordLikeCell
                          value={m.actualDate}
                          onPaste={(e) => handleTlPaste(e, idx, 5)}
                          onChange={(val) => {
                            const next = data.methodologies.map((x, i) =>
                              i === idx ? { ...x, actualDate: val } : x,
                            );
                            onChange({ ...data, methodologies: next });
                          }}
                          className="text-xs font-mono"
                        />
                      </td>
                      <td className="p-0 border-r border-slate-300">
                        <WordLikeCell
                          value={m.periodDuration}
                          placeholder="45 min"
                          onPaste={(e) => handleTlPaste(e, idx, 6)}
                          onChange={(val) => {
                            const next = data.methodologies.map((x, i) =>
                              i === idx ? { ...x, periodDuration: val } : x,
                            );
                            onChange({ ...data, methodologies: next });
                          }}
                          className="text-xs"
                        />
                      </td>
                      <td className="p-0.5 text-center align-middle">
                        <button
                          type="button"
                          title="Delete row"
                          onClick={() =>
                            onChange({
                              ...data,
                              methodologies: data.methodologies.filter((x) => x.id !== m.id),
                            })
                          }
                          className="p-1 text-slate-300 hover:text-red-600 group-hover:text-slate-500 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div ref={assessmentsRef} className="scroll-mt-20">
            <section className="bg-white border-2 border-slate-900 rounded-sm overflow-hidden">
              <div className="px-3.5 py-2 bg-gradient-to-r from-amber-100 to-amber-50 border-b-2 border-amber-700 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-amber-950 uppercase tracking-wide">4. Assessment Items</h3>
                <div className="flex items-center gap-2">
                  <span className="hidden sm:inline text-[11px] text-amber-900">Mark Split up · CO Distribution (%) · K Levels (%)</span>
                  <BulkEntryButton compact onClick={() => setSectionBulkModal('assessments')} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] border-collapse min-w-[960px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-900 text-slate-900 font-bold text-center">
                      <th colSpan={5} className="py-1 px-2 border-r border-slate-900">Mark Split up</th>
                      <th colSpan={5} className="py-1 px-2 border-r border-slate-900">CO Distribution (%)</th>
                      <th colSpan={6} className="py-1 px-2 border-r border-slate-900">Cognitive Process K Levels (%)</th>
                      <th className="py-1 px-2 w-24">Proposed Date</th>
                    </tr>
                    <tr className="bg-slate-50 border-b border-slate-900 text-slate-800 font-semibold text-center">
                      <th className="py-1.5 px-2 text-left w-36 border-r border-slate-400">Sections / Tests</th>
                      <th className="border-r border-slate-300">Pt A</th>
                      <th className="border-r border-slate-300">Pt B</th>
                      <th className="border-r border-slate-300">Pt C</th>
                      <th className="border-r border-slate-900">Total</th>
                      <th className="border-r border-slate-300">CO1</th>
                      <th className="border-r border-slate-300">CO2</th>
                      <th className="border-r border-slate-300">CO3</th>
                      <th className="border-r border-slate-300">CO4</th>
                      <th className="border-r border-slate-900">CO5</th>
                      <th className="border-r border-slate-300">K1</th>
                      <th className="border-r border-slate-300">K2</th>
                      <th className="border-r border-slate-300">K3</th>
                      <th className="border-r border-slate-300">K4</th>
                      <th className="border-r border-slate-300">K5</th>
                      <th className="border-r border-slate-900">K6</th>
                      <th className="w-24">of Assessment</th>
                    </tr>
                  </thead>
                <tbody>
                  {data.assessments.map((a, idx) => {
                    const fields: Array<keyof typeof a> = [
                      'partA', 'partB', 'partC', 'totalMarks',
                      'co1', 'co2', 'co3', 'co4', 'co5',
                      'k1', 'k2', 'k3', 'k4', 'k5', 'k6',
                      'proposedDate',
                    ];
                    return (
                      <tr key={idx} className="border-b border-slate-300 last:border-b-0 align-top">
                        <td className="p-0 border-r border-slate-300">
                          <WordLikeCell
                            value={a.label}
                            onPaste={(e) => handleAssessmentPaste(e, idx, 0)}
                            onChange={(val) => {
                              const next = data.assessments.map((x, i) =>
                                i === idx ? { ...x, label: val } : x,
                              );
                              onChange({ ...data, assessments: next });
                            }}
                            className="text-[11px] font-medium"
                          />
                        </td>
                        {fields.map((f, fIdx) => (
                          <td key={f} className="p-0 border-r border-slate-200 last:border-r-0">
                            <WordLikeCell
                              value={a[f]}
                              align="center"
                              onPaste={(e) => handleAssessmentPaste(e, idx, fIdx + 1)}
                              onChange={(val) => {
                                const next = data.assessments.map((x, i) =>
                                  i === idx ? { ...x, [f]: val } : x,
                                );
                                onChange({ ...data, assessments: next });
                              }}
                              className="text-[11px] font-mono px-1"
                            />
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
          </div>
        </div>
      </article>

      {pasteModalUnit !== null && (
        <LessonPlanBulkPasteModal
          initialUnit={pasteModalUnit}
          existingRows={data.rows}
          onClose={() => setPasteModalUnit(null)}
          onApplyBatch={applyBulkPasteBatches}
        />
      )}

      {sectionBulkModal === 'outcomes' && (
        <SectionBulkEntryModal
          title="1. Course Outcomes (CO1 – CO5)"
          columns={['CO', 'Statement', 'BT Level']}
          leadingLabelPattern={/^co\s*\d+$/i}
          leadingLabelName="CO Label"
          hint="Paste CO1–CO5 rows from Word or Excel. Leading CO1..CO5 labels are automatically skipped if included — plain 5-line lists also work."
          formatPreviewRows={(grid) =>
            grid.map((cols, idx) => {
              const hasCo = /^co\s*\d+$/i.test((cols[0] || '').trim()) && cols.length >= 2;
              const code = hasCo ? cols[0].trim().toUpperCase().replace(/\s+/g, '') : `CO${idx + 1}`;
              const statement = hasCo ? cols[1] || '' : cols[0] || '';
              const bt = hasCo ? cols[2] || '' : cols[1] || '';
              return [code, statement, bt];
            })
          }
          onClose={() => setSectionBulkModal(null)}
          onApply={(grid) => {
            const next = data.outcomes.map((o) => ({ ...o }));
            grid.forEach((cols, idx) => {
              const hasCo = /^co\s*\d+$/i.test((cols[0] || '').trim()) && cols.length >= 2;
              const targetCode = hasCo ? cols[0].trim().toUpperCase().replace(/\s+/g, '') : `CO${idx + 1}`;
              const tIdx = next.findIndex((o) => o.code === targetCode);
              const rowIdx = tIdx >= 0 ? tIdx : idx;
              if (rowIdx >= next.length) return;
              const stmt = hasCo ? cols[1] : cols[0];
              const bt = hasCo ? cols[2] : cols[1];
              if (stmt !== undefined) next[rowIdx].statement = stmt.trim();
              if (bt !== undefined && bt.trim()) next[rowIdx].btLevel = bt.trim();
            });
            onChange({ ...data, outcomes: next });
            onToast('Updated Course Outcomes from bulk entry.', 'success');
          }}
        />
      )}

      {sectionBulkModal === 'po_matrix' && (
        <SectionBulkEntryModal
          title="CO–PO / PSO Mapping Matrix"
          columns={['CO', ...PO_PSO_HEADERS]}
          leadingLabelPattern={/^co\s*\d+$/i}
          leadingLabelName="CO Label"
          defaultStripBullets={false}
          hint="Paste a 5×14 grid (values 1, 2, 3 or blank). Leading CO1–CO5 column is automatically skipped if included."
          formatPreviewRows={(grid) =>
            grid.map((cols, idx) => {
              const hasCo = /^co\s*\d+$/i.test((cols[0] || '').trim());
              const vals = hasCo ? cols.slice(1) : cols;
              return [`CO${idx + 1}`, ...PO_PSO_HEADERS.map((_, i) => vals[i] || '')];
            })
          }
          onClose={() => setSectionBulkModal(null)}
          onApply={(grid) => {
            const next = data.outcomes.map((o) => ({ ...o, poMap: { ...(o.poMap || {}) } }));
            grid.forEach((cols, idx) => {
              if (idx >= next.length) return;
              const hasCo = /^co\s*\d+$/i.test((cols[0] || '').trim());
              const vals = hasCo ? cols.slice(1) : cols;
              PO_PSO_HEADERS.forEach((h, hIdx) => {
                const v = (vals[hIdx] || '').trim();
                next[idx].poMap[h] = ['1', '2', '3'].includes(v) ? v : '';
              });
            });
            onChange({ ...data, outcomes: next });
            onToast('Updated CO–PO/PSO mapping matrix from bulk entry.', 'success');
          }}
        />
      )}

      {sectionBulkModal === 'tl' && (
        <SectionBulkEntryModal
          title="3. Teaching Learning Methodology"
          columns={['CO', 'Session Outcome', 'Learning Space', 'TL Methodology', 'Month & Week', 'Act. Date', 'Duration']}
          hint="Paste rows from Word/Excel. A leading S.No. column is automatically skipped if present — use First Column above to override."
          allowAppend
          onClose={() => setSectionBulkModal(null)}
          onApply={(grid, mode) => {
            const stamp = Date.now().toString(36);
            const built = grid
              .map((cols, idx) => ({
                id: `tl-b-${stamp}-${idx}`,
                co: (cols[0] || '').trim() || `CO${(idx % 5) + 1}`,
                sessionOutcome: (cols[1] || '').trim(),
                learningSpace: (cols[2] || '').trim() || 'Lecture Hall',
                methodology: (cols[3] || '').trim(),
                plannedMonthWeek: (cols[4] || '').trim(),
                actualDate: (cols[5] || '').trim(),
                periodDuration: (cols[6] || '').trim(),
              }))
              .filter((r) => r.sessionOutcome || r.methodology || r.plannedMonthWeek);
            if (built.length === 0) return;
            onChange({
              ...data,
              methodologies: mode === 'append' ? [...data.methodologies, ...built] : built,
            });
            onToast(`Applied ${built.length} Teaching Learning Methodology row(s).`, 'success');
          }}
        />
      )}

      {sectionBulkModal === 'assessments' && (
        <SectionBulkEntryModal
          title="4. Assessment Items"
          columns={['Test', 'Pt A', 'Pt B', 'Pt C', 'Total', 'CO1', 'CO2', 'CO3', 'CO4', 'CO5', 'K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'Proposed Date']}
          defaultStripSerialCol="no"
          defaultStripBullets={false}
          hint="Paste Assessment rows (CIAT-1, CIAT-2, Assignment, ESE) from Word or Excel. Switch First Column to Always skip col 1 if your table includes an S.No. column."
          onClose={() => setSectionBulkModal(null)}
          onApply={(grid) => {
            const next = data.assessments.map((a) => ({ ...a }));
            grid.forEach((cols, rIdx) => {
              if (rIdx >= next.length) return;
              ASSESSMENT_FIELDS.forEach((field, fIdx) => {
                if (cols[fIdx] !== undefined) next[rIdx][field] = cols[fIdx].trim();
              });
            });
            onChange({ ...data, assessments: next });
            onToast('Updated Assessment Items from bulk entry.', 'success');
          }}
        />
      )}
    </div>
  );
};
