import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Eye,
  FileDown,
  FileUp,
  Loader2,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  COURSE_TYPE_LEGEND,
  DAYS_OF_WEEK,
  type DayOfWeek,
  type FacultyTimetable,
  PERIOD_TIMINGS,
  type TimetableCourseRow,
  type TimetableSlot,
} from '../types/iqac';
import { downloadContainerAsWord } from '../lib/exportWord';
import { triggerPrintWithOrientation } from '../lib/print';
import { useIqacConfig } from '../context/IqacConfigContext';
import { TimetablePrintSheet } from './print/PrintSheets';

interface TimetableViewProps {
  timetable: FacultyTimetable;
  onChange: (next: FacultyTimetable) => void;
  onSave: (tt: FacultyTimetable) => Promise<void>;
  onSyncCourses: (tt: FacultyTimetable) => Promise<void>;
  onOpenCourseByCode?: (code: string, abbrev: string) => void;
  onOpenManualCourse?: () => void;
  saving: boolean;
  syncing: boolean;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

export const TimetableView: React.FC<TimetableViewProps> = ({
  timetable,
  onChange,
  onSave,
  onSyncCourses,
  onOpenCourseByCode,
  onOpenManualCourse,
  saving,
  syncing,
  onToast,
}) => {
  const { templateConfig } = useIqacConfig();
  const linesClass = templateConfig.boldLines ? '' : 'iqac-standard-lines';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wordExportRef = useRef<HTMLDivElement | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState('');
  const [previewMode, setPreviewMode] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [editingCell, setEditingCell] = useState<{ day: DayOfWeek; period: number } | null>(null);
  const [cellDraft, setCellDraft] = useState<TimetableSlot>({
    day: 'Monday',
    period: 1,
    code: '',
    abbrev: '',
    classLabel: '',
    room: '',
    type: 'T',
  });

  const handleFile = async (file: File) => {
    setExtractError('');
    const allowed = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setExtractError('Please upload a PDF, PNG, JPEG, or WebP file of your Faculty Timetable.');
      return;
    }
    if (file.size > 14 * 1024 * 1024) {
      setExtractError('Please choose a file smaller than 14 MB.');
      return;
    }

    setExtracting(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const commaIdx = result.indexOf(',');
          resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
        };
        reader.onerror = () => reject(new Error('Could not read the selected file.'));
        reader.readAsDataURL(file);
      });

      const response = await fetch('/api/extract-timetable', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileBase64: base64,
          mimeType: file.type,
          fileName: file.name,
        }),
      });

      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(json?.error || `Extraction failed (${response.status})`);
      }

      const extracted = json?.data || {};
      const nextCourses: TimetableCourseRow[] = Array.isArray(extracted.courses)
        ? extracted.courses.map((c: Record<string, unknown>) => ({
            type: String(c.type || 'T'),
            yearSem: String(c.yearSem || ''),
            code: String(c.code || ''),
            title: String(c.title || ''),
            abbrev: String(c.abbrev || ''),
            credit: String(c.credit || ''),
            hours: Math.max(0, Math.round(Number(c.hours) || 0)),
          }))
        : [];

      const nextSlots: TimetableSlot[] = Array.isArray(extracted.slots)
        ? extracted.slots
            .filter(
              (s: Record<string, unknown>) =>
                DAYS_OF_WEEK.includes(s.day as DayOfWeek) && Number(s.period) >= 1 && Number(s.period) <= 7,
            )
            .map((s: Record<string, unknown>) => ({
              day: s.day as DayOfWeek,
              period: Number(s.period),
              code: String(s.code || ''),
              abbrev: String(s.abbrev || ''),
              classLabel: String(s.classLabel || ''),
              room: String(s.room || ''),
              type: String(s.type || 'T'),
            }))
        : [];

      const totalHours = nextCourses.reduce((sum, r) => sum + (Number(r.hours) || 0), 0);

      const merged: FacultyTimetable = {
        ...timetable,
        department: String(extracted.department || timetable.department),
        academicYear: String(extracted.academicYear || timetable.academicYear),
        facultyName: String(extracted.facultyName || timetable.facultyName),
        designation: String(extracted.designation || timetable.designation),
        workloadPerWeek: String(extracted.workloadPerWeek || (totalHours ? `${totalHours}` : timetable.workloadPerWeek)),
        wef: String(extracted.wef || timetable.wef),
        classesHandled: String(extracted.classesHandled || timetable.classesHandled),
        slots: nextSlots,
        courses: nextCourses,
      };

      onChange(merged);
      await onSave(merged);
      onToast(
        `Extracted ${nextCourses.length} course(s) and ${nextSlots.length} period slot(s). Review and click Sync Courses to Binders.`,
        'success',
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to extract timetable.';
      setExtractError(msg);
      onToast(msg, 'error');
    } finally {
      setExtracting(false);
    }
  };

  const openCellEditor = (day: DayOfWeek, period: number) => {
    const existing = timetable.slots.find((s) => s.day === day && s.period === period);
    setCellDraft(
      existing
        ? { ...existing }
        : { day, period, code: '', abbrev: '', classLabel: '', room: '', type: 'T' },
    );
    setEditingCell({ day, period });
  };

  const commitCellEdit = () => {
    if (!editingCell) return;
    const filtered = timetable.slots.filter(
      (s) => !(s.day === editingCell.day && s.period === editingCell.period),
    );
    const hasContent = cellDraft.abbrev.trim() || cellDraft.code.trim();
    const nextSlots = hasContent ? [...filtered, { ...cellDraft, day: editingCell.day, period: editingCell.period }] : filtered;
    onChange({ ...timetable, slots: nextSlots });
    setEditingCell(null);
  };

  const clearCell = () => {
    if (!editingCell) return;
    const filtered = timetable.slots.filter(
      (s) => !(s.day === editingCell.day && s.period === editingCell.period),
    );
    onChange({ ...timetable, slots: filtered });
    setEditingCell(null);
  };

  const selectCourseForCell = (course: TimetableCourseRow) => {
    setCellDraft((prev) => ({
      ...prev,
      code: course.code,
      abbrev: course.abbrev || course.code,
      classLabel: course.yearSem,
      type: course.type || 'T',
    }));
  };

  const updateCourseRow = (idx: number, patch: Partial<TimetableCourseRow>) => {
    const next = timetable.courses.map((row, i) => (i === idx ? { ...row, ...patch } : row));
    onChange({ ...timetable, courses: next });
  };

  const addCourseRow = () => {
    onChange({
      ...timetable,
      courses: [
        ...timetable.courses,
        { type: 'T', yearSem: '', code: '', title: '', abbrev: '', credit: '3', hours: 4 },
      ],
    });
  };

  const removeCourseRow = (idx: number) => {
    onChange({
      ...timetable,
      courses: timetable.courses.filter((_, i) => i !== idx),
    });
  };

  const totalHours = timetable.courses.reduce((sum, r) => sum + (Number(r.hours) || 0), 0);

  const handleDownloadWord = async () => {
    setExportingWord(true);
    try {
      const ok = await downloadContainerAsWord(
        wordExportRef.current,
        `Faculty_Timetable_${timetable.academicYear || 'IQAC'}`,
        'portrait',
      );
      if (ok) onToast('Downloaded Individual Faculty Timetable (.doc).', 'success');
    } catch {
      onToast('Could not generate Word document.', 'error');
    } finally {
      setExportingWord(false);
    }
  };

  if (previewMode) {
    return (
      <div className="flex flex-col flex-1 min-h-0">
        <div className="no-print flex flex-wrap items-center justify-between gap-4 px-6 py-3 bg-white border-b border-slate-200">
          <div className="text-xs text-slate-600">
            Official Print Preview <span className="mx-1.5">·</span> Individual Faculty Timetable (A4 Portrait)
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPreviewMode(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              Back to Editor
            </button>
            <button
              type="button"
              disabled={exportingWord}
              onClick={() => void handleDownloadWord()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B365D] bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {exportingWord ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
              Word (.doc)
            </button>
            <button
              type="button"
              onClick={() => triggerPrintWithOrientation('portrait')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              Download PDF
            </button>
          </div>
        </div>
        <div ref={wordExportRef} className={`sheet-preview-stage flex-1 overflow-y-auto ${linesClass}`}>
          <TimetablePrintSheet timetable={timetable} />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1220px] mx-auto px-6 py-6 space-y-6">
      {/* Action strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Individual Faculty Timetable</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Upload your timetable PDF or image to auto-extract every period and create course file binders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenManualCourse && (
            <button
              type="button"
              onClick={onOpenManualCourse}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-900 bg-emerald-50 border border-emerald-300 rounded-md hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-700" />
              Add Course (No Timetable)
            </button>
          )}
          <button
            type="button"
            onClick={() => setPreviewMode(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-900 bg-teal-50 border border-teal-300 rounded-md hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Eye className="w-3.5 h-3.5 text-teal-700" />
            Preview
          </button>
          <button
            type="button"
            disabled={exportingWord}
            onClick={() => void handleDownloadWord()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-300 rounded-md hover:bg-blue-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {exportingWord ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5 text-blue-700" />}
            Word (.doc)
          </button>
          <button
            type="button"
            onClick={() => triggerPrintWithOrientation('portrait')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-900 bg-rose-50 border border-rose-300 rounded-md hover:bg-rose-100 transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5 text-rose-700" />
            PDF
          </button>
          <button
            type="button"
            onClick={() => void onSave(timetable)}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-gradient-to-r from-[#059669] to-[#0D9488] rounded-md hover:from-[#047857] hover:to-[#0F766E] disabled:opacity-50 transition-all shadow-xs whitespace-nowrap shrink-0"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save
          </button>
          <button
            type="button"
            onClick={() => void onSyncCourses(timetable)}
            disabled={syncing || timetable.courses.length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-[#1B365D] via-[#1D4ED8] to-[#0284C7] rounded-md hover:from-[#102542] hover:via-[#1E40AF] hover:to-[#0369A1] disabled:opacity-50 transition-all shadow-xs whitespace-nowrap shrink-0"
          >
            {syncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Sync Courses
          </button>
        </div>
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const f = e.dataTransfer.files?.[0];
          if (f) void handleFile(f);
        }}
        className={`rounded-xl border-2 border-dashed p-5 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs ${
          dragActive
            ? 'border-sky-500 bg-sky-100/80'
            : 'border-sky-300 bg-gradient-to-r from-sky-50/90 via-white to-emerald-50/70'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#0284C7] to-[#0D9488] flex items-center justify-center shrink-0 text-white shadow-xs">
            {extracting ? <Loader2 className="w-5 h-5 animate-spin" /> : <FileUp className="w-5 h-5" />}
          </div>
          <div>
            <div className="text-sm font-semibold text-slate-900">
              {extracting ? 'Extracting timetable schedule and courses...' : 'Import Individual Faculty Timetable'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              Drop a PDF, PNG, JPEG, or WebP scan of your Sasurie timetable. All slots and course rows populate automatically.
            </div>
            {extractError && (
              <div className="mt-2 flex items-center gap-1.5 text-xs text-red-700 font-medium">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{extractError}</span>
              </div>
            )}
          </div>
        </div>
        <div className="shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={extracting}
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 text-xs font-medium text-white bg-gradient-to-r from-[#0284C7] to-[#1D4ED8] rounded-md hover:from-[#0369A1] hover:to-[#1E40AF] disabled:opacity-60 transition-all shadow-xs whitespace-nowrap shrink-0"
          >
            {extracting ? 'Extracting...' : 'Choose PDF or Image'}
          </button>
        </div>
      </div>

      {/* Header Metadata */}
      <section className="bg-white border border-sky-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3 bg-gradient-to-r from-sky-50 to-indigo-50/60 border-b border-sky-200">
          <h2 className="text-sm font-semibold text-[#1B365D]">Faculty &amp; Term Header</h2>
        </div>
        <div className="p-5 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {[
            { label: 'Department', key: 'department', placeholder: 'Civil Engineering' },
            { label: 'Academic Year', key: 'academicYear', placeholder: '2026-2027 (ODD)' },
            { label: 'Faculty Name', key: 'facultyName', placeholder: 'Dr. / Prof. Name' },
            { label: 'Designation', key: 'designation', placeholder: 'Assistant Professor' },
            { label: 'Work Load / Week', key: 'workloadPerWeek', placeholder: String(totalHours || 16) },
            { label: 'W.E.F.', key: 'wef', placeholder: '01.07.2026' },
            { label: 'Classes Handled', key: 'classesHandled', placeholder: 'II/III, III/V, IV/VII' },
          ].map(({ label, key, placeholder }) => (
            <label key={key} className={`block ${key === 'classesHandled' ? 'md:col-span-2' : ''}`}>
              <span className="block text-xs font-medium text-slate-600 mb-1">{label}</span>
              <input
                type="text"
                value={String((timetable as unknown as Record<string, unknown>)[key] ?? '')}
                placeholder={placeholder}
                onChange={(e) => onChange({ ...timetable, [key]: e.target.value })}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Interactive Weekly Period Grid */}
      <section className="bg-white border border-indigo-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-50 via-sky-50/70 to-teal-50/60 border-b border-indigo-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-indigo-950">Weekly Period Grid</h2>
            <p className="text-xs text-slate-600">Click any cell to assign or modify a course period. Colors match course type.</p>
          </div>
          <span className="text-xs font-medium text-indigo-800 bg-white/80 border border-indigo-200 px-2.5 py-0.5 rounded-md tabular-nums">
            {timetable.slots.length} occupied slot{timetable.slots.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs min-w-[820px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                <th className="py-2.5 px-3 text-left font-semibold w-[112px]">Day / Period</th>
                {PERIOD_TIMINGS.map((p, i) => (
                  <React.Fragment key={p.period}>
                    {i === 2 && (
                      <th className="w-7 bg-[#DCE6F1]/70 text-[10px] font-semibold text-slate-700 border-x border-slate-200">
                        MB
                      </th>
                    )}
                    {i === 4 && (
                      <th className="w-7 bg-[#DCE6F1]/70 text-[10px] font-semibold text-slate-700 border-x border-slate-200">
                        LB
                      </th>
                    )}
                    {i === 5 && (
                      <th className="w-7 bg-[#DCE6F1]/70 text-[10px] font-semibold text-slate-700 border-x border-slate-200">
                        PN
                      </th>
                    )}
                    <th className="py-2 px-2 text-center border-l border-slate-200">
                      <div className="font-semibold text-slate-900">P{p.label}</div>
                      <div className="font-mono text-[10px] font-normal text-slate-500 tabular-nums">
                        {p.start.replace(' AM', '').replace(' PM', '')}–{p.end.replace(' AM', '').replace(' PM', '')}
                      </div>
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {DAYS_OF_WEEK.map((day, dIdx) => (
                <tr key={day} className="border-b border-slate-200 last:border-b-0">
                  <td className="py-3 px-3 font-medium text-slate-800 bg-slate-50/40">{day}</td>
                  {PERIOD_TIMINGS.map((p, i) => {
                    const slot = timetable.slots.find((s) => s.day === day && s.period === p.period);
                    const courseType = slot
                      ? (
                          timetable.courses.find(
                            (c) =>
                              (c.code && slot.code && c.code.toUpperCase() === slot.code.toUpperCase()) ||
                              (c.abbrev && slot.abbrev && c.abbrev.toUpperCase() === slot.abbrev.toUpperCase()),
                          )?.type || 'T'
                        ).toUpperCase()
                      : '';
                    const slotStyle =
                      courseType === 'L'
                        ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border border-emerald-300'
                        : courseType === 'TWL'
                          ? 'bg-indigo-50 hover:bg-indigo-100 text-indigo-950 border border-indigo-300'
                          : courseType === 'TWP' || courseType === 'LWP'
                            ? 'bg-teal-50 hover:bg-teal-100 text-teal-950 border border-teal-300'
                            : courseType === 'PW'
                              ? 'bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300'
                              : courseType === 'HM' || courseType === 'PT'
                                ? 'bg-violet-50 hover:bg-violet-100 text-violet-950 border border-violet-300'
                                : 'bg-sky-50 hover:bg-sky-100 text-sky-950 border border-sky-300';
                    return (
                      <React.Fragment key={p.period}>
                        {i === 2 && dIdx === 0 && (
                          <td
                            rowSpan={6}
                            className="bg-amber-50/90 border-x border-amber-200 text-center align-middle p-0"
                          >
                            <span className="iqac-vertical-text text-[10px] text-amber-800 font-semibold">
                              Morning Break
                            </span>
                          </td>
                        )}
                        {i === 4 && dIdx === 0 && (
                          <td
                            rowSpan={6}
                            className="bg-emerald-50/90 border-x border-emerald-200 text-center align-middle p-0"
                          >
                            <span className="iqac-vertical-text text-[10px] text-emerald-800 font-semibold">
                              Lunch Break
                            </span>
                          </td>
                        )}
                        {i === 5 && dIdx === 0 && (
                          <td
                            rowSpan={6}
                            className="bg-sky-50/90 border-x border-sky-200 text-center align-middle p-0"
                          >
                            <span className="iqac-vertical-text text-[10px] text-sky-800 font-semibold">
                              Power Nap
                            </span>
                          </td>
                        )}
                        <td className="border-l border-slate-200 p-1">
                          <button
                            type="button"
                            onClick={() => openCellEditor(day, p.period)}
                            className={`w-full min-h-[52px] rounded-md px-1.5 py-1 text-center transition-colors ${
                              slot
                                ? slotStyle
                                : 'hover:bg-sky-50/60 text-slate-400'
                            }`}
                          >
                            {slot ? (
                              <div className="leading-tight">
                                <div className="font-semibold text-[11px] truncate">{slot.abbrev || slot.code}</div>
                                <div className="text-[10px] opacity-80 truncate">
                                  {[slot.classLabel, slot.room].filter(Boolean).join(' · ') || slot.code}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[10px]">+</span>
                            )}
                          </button>
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500">
          Mentor Mentee Meeting: 09:00 AM – 09:10 AM daily <span className="mx-1.5">·</span> Morning Break: 10:40 – 11:00 AM{' '}
          <span className="mx-1.5">·</span> Lunch: 12:30 – 01:30 PM <span className="mx-1.5">·</span> Power Nap: 02:15 – 02:30 PM
        </div>
      </section>

      {/* Course Summary Table */}
      <section className="bg-white border border-teal-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-gradient-to-r from-teal-50 to-emerald-50/70 border-b border-teal-200 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-teal-950">Course Summary Table</h2>
            <p className="text-xs text-slate-600">
              Each academic course row syncs directly into its own Course File Binder.
            </p>
          </div>
          <button
            type="button"
            onClick={addCourseRow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-900 bg-white border border-teal-300 rounded-md hover:bg-teal-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-teal-700" />
            Add Course Row
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium text-left">
                <th className="py-2.5 px-3 w-12 text-center">#</th>
                <th className="py-2.5 px-2 w-20">Type*</th>
                <th className="py-2.5 px-2 w-24">Year/Sem</th>
                <th className="py-2.5 px-2 w-28">Code</th>
                <th className="py-2.5 px-2">Course Title</th>
                <th className="py-2.5 px-2 w-24">Abbrev.</th>
                <th className="py-2.5 px-2 w-20">Credit</th>
                <th className="py-2.5 px-2 w-20">Hours</th>
                <th className="py-2.5 px-2 w-28 text-center">Binder</th>
                <th className="py-2.5 px-2 w-10" />
              </tr>
            </thead>
            <tbody>
              {timetable.courses.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-500 text-sm">
                    No courses yet. Upload your timetable PDF/image above or click <strong>Add Course Row</strong>.
                  </td>
                </tr>
              ) : (
                timetable.courses.map((row, idx) => (
                  <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50/60">
                    <td className="py-2 px-3 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-1.5 px-1.5">
                      <select
                        value={row.type}
                        onChange={(e) => updateCourseRow(idx, { type: e.target.value })}
                        className="w-full px-1.5 py-1 border border-slate-200 rounded bg-white text-xs"
                      >
                        {['T', 'L', 'TWL', 'TWP', 'LWP', 'PW', 'HM', 'PT', 'TS/TT', 'LH', 'MH', 'S'].map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-1.5 px-1.5">
                      <input
                        type="text"
                        value={row.yearSem}
                        placeholder="III/V"
                        onChange={(e) => updateCourseRow(idx, { yearSem: e.target.value })}
                        className="w-full px-2 py-1 border border-slate-200 rounded font-mono text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-1.5">
                      <input
                        type="text"
                        value={row.code}
                        placeholder="CE3501"
                        onChange={(e) => updateCourseRow(idx, { code: e.target.value })}
                        className="w-full px-2 py-1 border border-slate-200 rounded font-mono text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-1.5">
                      <input
                        type="text"
                        value={row.title}
                        placeholder="Design of Reinforced Concrete Structural Elements"
                        onChange={(e) => updateCourseRow(idx, { title: e.target.value })}
                        className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-1.5">
                      <input
                        type="text"
                        value={row.abbrev}
                        placeholder="DRCS"
                        onChange={(e) => updateCourseRow(idx, { abbrev: e.target.value })}
                        className="w-full px-2 py-1 border border-slate-200 rounded font-mono text-xs"
                      />
                    </td>
                    <td className="py-1.5 px-1.5">
                      <input
                        type="text"
                        value={row.credit}
                        placeholder="3"
                        onChange={(e) => updateCourseRow(idx, { credit: e.target.value })}
                        className="w-full px-2 py-1 border border-slate-200 rounded font-mono text-xs text-center tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-1.5">
                      <input
                        type="number"
                        min={0}
                        max={40}
                        value={row.hours}
                        onChange={(e) => updateCourseRow(idx, { hours: Math.max(0, Number(e.target.value) || 0) })}
                        className="w-full px-2 py-1 border border-slate-200 rounded font-mono text-xs text-center tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-1.5 text-center">
                      {onOpenCourseByCode && (row.code.trim() || row.abbrev.trim()) ? (
                        <button
                          type="button"
                          onClick={() => onOpenCourseByCode(row.code, row.abbrev)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1B365D] border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap"
                        >
                          <BookOpen className="w-3 h-3" />
                          Open
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-1.5 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => removeCourseRow(idx)}
                        aria-label="Remove course row"
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-50 border-t border-slate-200 font-semibold text-slate-800">
                <td colSpan={7} className="py-2.5 px-3 text-right">
                  TOTAL WEEKLY HOURS
                </td>
                <td className="py-2.5 px-2 text-center font-mono tabular-nums">{totalHours}</td>
                <td colSpan={2} />
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="px-5 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between gap-4">
          <span>{COURSE_TYPE_LEGEND}</span>
          {timetable.courses.length > 0 && (
            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium whitespace-nowrap shrink-0">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Ready to sync
            </span>
          )}
        </div>
      </section>

      {/* Cell Editor Modal */}
      {editingCell && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-lg">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                {editingCell.day} — Period {editingCell.period}
              </h3>
              <button
                type="button"
                onClick={() => setEditingCell(null)}
                className="text-slate-400 hover:text-slate-700 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {timetable.courses.length > 0 && (
                <div>
                  <span className="block text-xs font-medium text-slate-600 mb-1.5">Quick pick from summary table</span>
                  <div className="flex flex-wrap gap-1.5">
                    {timetable.courses.map((c, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => selectCourseForCell(c)}
                        className="px-2.5 py-1 text-xs border border-slate-300 rounded-md hover:border-[#1B365D] hover:bg-slate-50 text-slate-700"
                      >
                        {c.abbrev || c.code} ({c.yearSem || c.type})
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">Abbreviation</span>
                  <input
                    type="text"
                    value={cellDraft.abbrev}
                    placeholder="DRCS"
                    onChange={(e) => setCellDraft({ ...cellDraft, abbrev: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">Course Code</span>
                  <input
                    type="text"
                    value={cellDraft.code}
                    placeholder="CE3501"
                    onChange={(e) => setCellDraft({ ...cellDraft, code: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">Year / Sem</span>
                  <input
                    type="text"
                    value={cellDraft.classLabel}
                    placeholder="III/V"
                    onChange={(e) => setCellDraft({ ...cellDraft, classLabel: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">Room / Hall</span>
                  <input
                    type="text"
                    value={cellDraft.room}
                    placeholder="LH-204"
                    onChange={(e) => setCellDraft({ ...cellDraft, room: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </label>
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={clearCell}
                  className="text-xs font-medium text-red-600 hover:text-red-700"
                >
                  Clear Slot
                </button>
                {onOpenCourseByCode && (cellDraft.code.trim() || cellDraft.abbrev.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = cellDraft.code;
                      const abbrev = cellDraft.abbrev;
                      setEditingCell(null);
                      onOpenCourseByCode(code, abbrev);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1B365D] hover:underline"
                  >
                    <BookOpen className="w-3 h-3" />
                    Open Course Binder
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCell(null)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={commitCellEdit}
                  className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
                >
                  Apply Slot
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hidden exact-format export & print container for Edit mode */}
      <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
        <div ref={wordExportRef} className={linesClass}>
          <TimetablePrintSheet timetable={timetable} />
        </div>
      </div>
      <div className={`print-only ${linesClass}`}>
        <TimetablePrintSheet timetable={timetable} />
      </div>
    </div>
  );
};
