import React, { useRef, useState } from 'react';
import { CalendarDays, Copy, Download, ExternalLink, Loader2, Plus, Save, Trash2, Upload } from 'lucide-react';
import {
  ACADEMIC_YEAR_KEYS,
  type AcademicYearKey,
  type AllYearAcademicCalendar,
  formatIsoToDmy,
  mergeOfficialEven2026Schedules,
  type YearCalendarEntry,
} from '../types/iqac';

export const AcademicCalendarView: React.FC<{
  ownerId: string;
  calendar: AllYearAcademicCalendar;
  onChange: (next: AllYearAcademicCalendar) => void;
  onSave: (next: AllYearAcademicCalendar) => void;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}> = ({ ownerId, calendar, onChange, onSave, onToast }) => {
  const [activeYear, setActiveYear] = useState<AcademicYearKey>('III');
  const [holidayDate, setHolidayDate] = useState('');
  const [holidayLabel, setHolidayLabel] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const entry = calendar.years[activeYear];

  const updateEntry = (patch: Partial<YearCalendarEntry>) => {
    onChange({
      ...calendar,
      years: {
        ...calendar.years,
        [activeYear]: { ...entry, ...patch },
      },
    });
  };

  const addHoliday = () => {
    if (!holidayDate) return;
    if (entry.holidays.some((h) => h.date === holidayDate)) {
      onToast('That holiday date is already listed.', 'info');
      return;
    }
    const nextHolidays = [...entry.holidays, { date: holidayDate, label: holidayLabel.trim() || 'Holiday' }].sort(
      (a, b) => a.date.localeCompare(b.date),
    );
    updateEntry({ holidays: nextHolidays });
    setHolidayDate('');
    setHolidayLabel('');
  };

  const removeHoliday = (date: string) => {
    updateEntry({ holidays: entry.holidays.filter((h) => h.date !== date) });
  };

  const copyHolidaysToAllYears = () => {
    const nextYears = { ...calendar.years };
    ACADEMIC_YEAR_KEYS.forEach((yr) => {
      nextYears[yr] = { ...nextYears[yr], holidays: [...entry.holidays] };
    });
    onChange({ ...calendar, years: nextYears });
    onToast(`Copied ${entry.holidays.length} holiday(s) from Year ${activeYear} to Years I–IV.`, 'success');
  };

  const copyDatesToAllYears = () => {
    const nextYears = { ...calendar.years };
    ACADEMIC_YEAR_KEYS.forEach((yr) => {
      nextYears[yr] = {
        ...nextYears[yr],
        semesterStart: entry.semesterStart,
        semesterEnd: entry.semesterEnd,
        ciat1Date: entry.ciat1Date,
        ciat2Date: entry.ciat2Date,
        ciat3Date: entry.ciat3Date,
        assignment1Issue: entry.assignment1Issue,
        assignment1Submission: entry.assignment1Submission,
        assignment2Issue: entry.assignment2Issue,
        assignment2Submission: entry.assignment2Submission,
        retestDate: entry.retestDate,
        eseDate: entry.eseDate,
        holidays: [...entry.holidays],
      };
    });
    onChange({ ...calendar, years: nextYears });
    onToast(`Copied schedule & confirmation dates from Year ${activeYear} to all years (I–IV).`, 'success');
  };

  const handleUploadCalendarPdf = async (file: File) => {
    if (file.size > 15 * 1024 * 1024) {
      onToast('File must be under 15 MB.', 'error');
      return;
    }
    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const comma = result.indexOf(',');
          resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/uploads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId,
          courseId: 'academic-calendar',
          tocKey: 'academic_calendar',
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          fileBase64: base64,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Upload failed (${res.status})`);
      const next: AllYearAcademicCalendar = {
        ...calendar,
        uploadedFileName: json.data.fileName,
        uploadedViewUrl: json.data.viewUrl,
        uploadedDownloadUrl: json.data.downloadUrl,
      };
      onChange(next);
      onSave(next);
      onToast(`Uploaded official Academic Calendar "${json.data.fileName}".`, 'success');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Calendar upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#1B365D]" />
            Academic Calendar — All Years (I to IV)
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Set semester start/end, holidays, CIAT, assignment, and ESE dates once to confirm Lesson Plans &amp; Question Papers across every course.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUploadCalendarPdf(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => {
              const merged = mergeOfficialEven2026Schedules(calendar);
              onChange(merged);
              onSave(merged);
              onToast('Loaded signed Sasurie 2026–2027 Even Semester schedules for II & III Year.', 'success');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1B365D] bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Load Signed 2026-27 (II &amp; III Yr)
          </button>
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
          >
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            Upload Calendar File
          </button>
          <button
            type="button"
            onClick={() => onSave(calendar)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            Save Calendar
          </button>
        </div>
      </div>

      {/* Global Academic Year Label & Uploaded Official Copy */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <label className="block w-full sm:w-72">
          <span className="block text-xs font-medium text-slate-600 mb-1">Academic Year / Session</span>
          <input
            type="text"
            value={calendar.academicYearLabel}
            placeholder="2026-2027 (ODD)"
            onChange={(e) => onChange({ ...calendar, academicYearLabel: e.target.value })}
            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </label>
        {calendar.uploadedFileName && (
          <div className="flex items-center gap-3 text-xs bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
            <span className="font-medium text-slate-800 truncate max-w-[260px]">{calendar.uploadedFileName}</span>
            {calendar.uploadedViewUrl && (
              <a
                href={calendar.uploadedViewUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[#1B365D] hover:underline"
              >
                <ExternalLink className="w-3 h-3" />
                Open
              </a>
            )}
            {calendar.uploadedDownloadUrl && (
              <a
                href={calendar.uploadedDownloadUrl}
                download={calendar.uploadedFileName}
                className="inline-flex items-center gap-1 text-slate-700 hover:underline"
              >
                <Download className="w-3 h-3" />
                Download
              </a>
            )}
          </div>
        )}
      </section>

      {/* Year Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          {ACADEMIC_YEAR_KEYS.map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => setActiveYear(yr)}
              className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeYear === yr ? 'bg-white text-[#1B365D] shadow-sm font-semibold' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Year {yr} (Sem {calendar.years[yr].semesterLabel || '—'})
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={copyDatesToAllYears}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B365D] bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
        >
          <Copy className="w-3.5 h-3.5" />
          Apply Year {activeYear} Dates to All Years
        </button>
      </div>

      {/* Active Year Schedule & Confirmation Dates */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Year {activeYear} — Key Framing &amp; Confirmation Dates
          </h2>
          <span className="text-xs text-slate-500">Auto-linked to Lesson Plan, Assignment QP &amp; CIAT QP</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Semester Label</span>
            <input
              type="text"
              value={entry.semesterLabel}
              placeholder="V"
              onChange={(e) => updateEntry({ semesterLabel: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Semester Start Date</span>
            <input
              type="date"
              value={entry.semesterStart}
              onChange={(e) => updateEntry({ semesterStart: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Semester End Date</span>
            <input
              type="date"
              value={entry.semesterEnd}
              onChange={(e) => updateEntry({ semesterEnd: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">ESE / University Exam Date</span>
            <input
              type="date"
              value={entry.eseDate}
              onChange={(e) => updateEntry({ eseDate: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">CIAT – 1 Date</span>
            <input
              type="date"
              value={entry.ciat1Date}
              onChange={(e) => updateEntry({ ciat1Date: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">CIAT – 2 Date</span>
            <input
              type="date"
              value={entry.ciat2Date}
              onChange={(e) => updateEntry({ ciat2Date: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">CIAT – 3 / Model Date</span>
            <input
              type="date"
              value={entry.ciat3Date}
              onChange={(e) => updateEntry({ ciat3Date: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">CIAT Retest Date</span>
            <input
              type="date"
              value={entry.retestDate}
              onChange={(e) => updateEntry({ retestDate: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Assignment – 1 Issue</span>
            <input
              type="date"
              value={entry.assignment1Issue}
              onChange={(e) => updateEntry({ assignment1Issue: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Assignment – 1 Submission</span>
            <input
              type="date"
              value={entry.assignment1Submission}
              onChange={(e) => updateEntry({ assignment1Submission: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Assignment – 2 Issue</span>
            <input
              type="date"
              value={entry.assignment2Issue}
              onChange={(e) => updateEntry({ assignment2Issue: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Assignment – 2 Submission</span>
            <input
              type="date"
              value={entry.assignment2Submission}
              onChange={(e) => updateEntry({ assignment2Submission: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
        </div>

        <label className="block">
          <span className="block text-xs font-medium text-slate-600 mb-1">Academic Calendar Notes</span>
          <input
            type="text"
            value={entry.notes}
            placeholder="e.g., Working Saturdays: 12.09.2026, 26.09.2026 · Last working day: 18.11.2026"
            onChange={(e) => updateEntry({ notes: e.target.value })}
            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </label>

        {(entry.sourceFileUrl || entry.totalWorkingDays || entry.meetingsSummary?.length) && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-semibold text-slate-800">
                {entry.planLabel || `Official Schedule Details — Year ${activeYear}`}
                {entry.totalWorkingDays ? (
                  <span className="ml-2 font-mono font-semibold text-[#1B365D] tabular-nums">
                    ({entry.totalWorkingDays} Working Days)
                  </span>
                ) : null}
              </div>
              {entry.sourceFileUrl && (
                <div className="flex items-center gap-3 text-xs">
                  <a
                    href={entry.sourceFileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#1B365D] hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    View Signed PDF
                  </a>
                  <a
                    href={entry.sourceFileUrl}
                    download={entry.sourceFileName || `Year_${activeYear}_Academic_Schedule.pdf`}
                    className="inline-flex items-center gap-1 font-medium text-slate-700 hover:underline"
                  >
                    <Download className="w-3 h-3" />
                    Download PDF
                  </a>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
              {entry.courseRegPeriod && (
                <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500">Course Registration</div>
                  <div className="font-mono font-medium text-slate-800">{entry.courseRegPeriod}</div>
                </div>
              )}
              {entry.blockTeachingPeriod && (
                <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500">Block Teaching</div>
                  <div className="font-mono font-medium text-slate-800">{entry.blockTeachingPeriod}</div>
                </div>
              )}
              {entry.ciat1QpSubmission && (
                <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500">CIAT-I QP Submission / Exam</div>
                  <div className="font-mono font-medium text-slate-800">
                    QP: {formatIsoToDmy(entry.ciat1QpSubmission)} · Exam: {formatIsoToDmy(entry.ciat1Date)}
                    {entry.ciat1EndDate ? `–${formatIsoToDmy(entry.ciat1EndDate)}` : ''}
                  </div>
                </div>
              )}
              {entry.modelLabPeriod && (
                <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500">Model Lab</div>
                  <div className="font-mono font-medium text-slate-800">{entry.modelLabPeriod}</div>
                </div>
              )}
              {entry.ciat2QpSubmission && (
                <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500">CIAT-II QP Submission / Exam</div>
                  <div className="font-mono font-medium text-slate-800">
                    QP: {formatIsoToDmy(entry.ciat2QpSubmission)} · Exam: {formatIsoToDmy(entry.ciat2Date)}
                    {entry.ciat2EndDate ? `–${formatIsoToDmy(entry.ciat2EndDate)}` : ''}
                  </div>
                </div>
              )}
              {entry.practicalExamPeriod && (
                <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2">
                  <div className="text-[10px] text-slate-500">End Sem Practical / Attendance Sub.</div>
                  <div className="font-mono font-medium text-slate-800">
                    {entry.practicalExamPeriod}
                    {entry.attendanceSubmission ? ` · Att: ${entry.attendanceSubmission}` : ''}
                  </div>
                </div>
              )}
            </div>

            {entry.meetingsSummary && entry.meetingsSummary.length > 0 && (
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <table className="w-full text-xs border-collapse">
                  <tbody>
                    {entry.meetingsSummary.map((m) => (
                      <tr key={m.label} className="border-b border-slate-100 last:border-b-0">
                        <td className="py-1.5 px-3 font-medium text-slate-700 bg-slate-50 w-56">{m.label}</td>
                        <td className="py-1.5 px-3 font-mono text-slate-700">{m.rounds}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Holidays & Excluded Dates */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Holidays &amp; Non-Working Dates — Year {activeYear} ({entry.holidays.length})
            </h2>
            <p className="text-xs text-slate-500">Automatically skipped when framing Lesson Plan lecture dates.</p>
          </div>
          {entry.holidays.length > 0 && (
            <button
              type="button"
              onClick={copyHolidaysToAllYears}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B365D] bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Holidays to All Years
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-end gap-2.5">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Holiday Date</span>
            <input
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value)}
              className="px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block flex-1 min-w-[200px]">
            <span className="block text-xs font-medium text-slate-600 mb-1">Reason / Occasion</span>
            <input
              type="text"
              value={holidayLabel}
              placeholder="e.g., Independence Day, Deepavali, Study Holiday"
              onChange={(e) => setHolidayLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addHoliday();
                }
              }}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <button
            type="button"
            onClick={addHoliday}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Holiday
          </button>
        </div>

        {entry.holidays.length > 0 && (
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
            {entry.holidays.map((h) => (
              <div key={h.date} className="px-3.5 py-2 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono font-semibold text-[#1B365D] tabular-nums">{formatIsoToDmy(h.date)}</span>
                  <span className="text-slate-700 truncate">{h.label}</span>
                </div>
                <button
                  type="button"
                  onClick={() => removeHoliday(h.date)}
                  className="p-1 text-slate-400 hover:text-red-600 rounded"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Confirmation Summary Table Across All Years */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">All-Years Confirmation Matrix (I – IV)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[780px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 text-left">
                <th className="py-2.5 px-3">Year / Sem</th>
                <th className="py-2.5 px-2">Start → End</th>
                <th className="py-2.5 px-2">CIAT-1</th>
                <th className="py-2.5 px-2">CIAT-2</th>
                <th className="py-2.5 px-2">CIAT-3</th>
                <th className="py-2.5 px-2">Assignment 1</th>
                <th className="py-2.5 px-2">ESE</th>
                <th className="py-2.5 px-2 text-center">Holidays</th>
              </tr>
            </thead>
            <tbody>
              {ACADEMIC_YEAR_KEYS.map((yr) => {
                const y = calendar.years[yr];
                return (
                  <tr
                    key={yr}
                    onClick={() => setActiveYear(yr)}
                    className={`border-b border-slate-100 last:border-b-0 cursor-pointer hover:bg-slate-50 ${
                      activeYear === yr ? 'bg-[#1B365D]/5 font-medium' : ''
                    }`}
                  >
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#1B365D]">
                      Year {yr} / {y.semesterLabel}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">
                      {y.semesterStart ? formatIsoToDmy(y.semesterStart) : '—'} →{' '}
                      {y.semesterEnd ? formatIsoToDmy(y.semesterEnd) : '—'}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">{formatIsoToDmy(y.ciat1Date) || '—'}</td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">{formatIsoToDmy(y.ciat2Date) || '—'}</td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">{formatIsoToDmy(y.ciat3Date) || '—'}</td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">
                      {y.assignment1Issue ? `${formatIsoToDmy(y.assignment1Issue)} → ${formatIsoToDmy(y.assignment1Submission)}` : '—'}
                    </td>
                    <td className="py-2.5 px-2 font-mono tabular-nums">{formatIsoToDmy(y.eseDate) || '—'}</td>
                    <td className="py-2.5 px-2 font-mono text-center tabular-nums">{y.holidays.length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
