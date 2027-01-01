import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { FacultyProfile, YearCalendarEntry } from '../types/iqac';
import { resolveAcademicYearKey, type AllYearAcademicCalendar } from '../types/iqac';

export interface ManualCourseDraft {
  code: string;
  title: string;
  abbrev: string;
  type: string;
  yearSem: string;
  academicYear: string;
  department: string;
  studentDepartment: string;
  facultyName: string;
  designation: string;
  lectureHall: string;
  groupCode: string;
  credits: string;
  ltpc: string;
  weeklyHours: number;
  semesterStart: string;
  semesterEnd: string;
}

interface ManualCourseModalProps {
  profile: FacultyProfile | null;
  academicCalendar: AllYearAcademicCalendar;
  onClose: () => void;
  onCreate: (draft: ManualCourseDraft) => Promise<void> | void;
}

const YEAR_SEM_OPTIONS = ['I/I', 'I/II', 'II/III', 'II/IV', 'III/V', 'III/VI', 'IV/VII', 'IV/VIII'];
const COURSE_TYPES = [
  { code: 'T', label: 'T — Theory' },
  { code: 'L', label: 'L — Laboratory' },
  { code: 'TWL', label: 'TWL — Theory with Lab' },
  { code: 'TWP', label: 'TWP — Theory with Project' },
  { code: 'LWP', label: 'LWP — Lab with Project' },
  { code: 'PW', label: 'PW — Project Work' },
  { code: 'HM', label: 'HM — Humanities / Mgmt' },
  { code: 'PT', label: 'PT — Placement / Training' },
  { code: 'TS/TT', label: 'TS/TT — Tutorial' },
];

export const ManualCourseModal: React.FC<ManualCourseModalProps> = ({
  profile,
  academicCalendar,
  onClose,
  onCreate,
}) => {
  const initialYearSem = 'III/V';
  const initialCal: YearCalendarEntry | undefined =
    academicCalendar.years[resolveAcademicYearKey(initialYearSem)];

  const [draft, setDraft] = useState<ManualCourseDraft>({
    code: '',
    title: '',
    abbrev: '',
    type: 'T',
    yearSem: initialYearSem,
    academicYear: profile?.defaultAcademicYear || academicCalendar.academicYearLabel || '2026-2027 (ODD)',
    department: profile?.department || 'Civil Engineering',
    studentDepartment: profile?.department || 'Civil Engineering',
    facultyName: profile?.displayName || '',
    designation: profile?.designation || 'Assistant Professor',
    lectureHall: '',
    groupCode: '',
    credits: '3',
    ltpc: '3-0-0-3',
    weeklyHours: 4,
    semesterStart: initialCal?.semesterStart || '',
    semesterEnd: initialCal?.semesterEnd || '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const missingRequired = useMemo(() => {
    const missing: string[] = [];
    if (!draft.code.trim()) missing.push('Course Code');
    if (!draft.title.trim()) missing.push('Course Title');
    if (!draft.yearSem.trim()) missing.push('Year / Sem');
    if (!draft.academicYear.trim()) missing.push('Academic Year');
    if (!draft.facultyName.trim()) missing.push('Faculty Name');
    if (!draft.department.trim()) missing.push('Department');
    return missing;
  }, [draft]);

  const handleYearSemChange = (value: string) => {
    const cal = academicCalendar.years[resolveAcademicYearKey(value)];
    setDraft((prev) => ({
      ...prev,
      yearSem: value,
      semesterStart: prev.semesterStart || cal?.semesterStart || '',
      semesterEnd: prev.semesterEnd || cal?.semesterEnd || '',
    }));
  };

  const handleCreditsChange = (value: string) => {
    const clean = value.slice(0, 10);
    const num = clean.trim() || '3';
    setDraft((prev) => ({
      ...prev,
      credits: clean,
      ltpc: /^\d+-0-0-\d+$/.test(prev.ltpc) || !prev.ltpc.trim() ? `${num}-0-0-${num}` : prev.ltpc,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (missingRequired.length > 0) {
      setError(`Please fill required fields: ${missingRequired.join(', ')}.`);
      return;
    }
    if (draft.semesterStart && draft.semesterEnd && draft.semesterEnd < draft.semesterStart) {
      setError('Semester End Date cannot be earlier than Semester Start Date.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onCreate({
        ...draft,
        code: draft.code.trim().toUpperCase(),
        title: draft.title.trim(),
        abbrev: draft.abbrev.trim() || draft.code.trim().toUpperCase(),
        weeklyHours: Math.max(1, Math.min(40, Math.round(Number(draft.weeklyHours) || 4))),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create course binder.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl shadow-2xl my-auto flex flex-col max-h-[92vh] overflow-hidden"
      >
        <div className="h-[3px] sasurie-accent-bar shrink-0" />
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#102542] via-[#1B365D] to-[#0284C7] flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Manual Course Entry (No Timetable Required)
            </h3>
            <p className="text-[11px] text-sky-100 mt-0.5">
              Enter the required IQAC course parameters below to open all 18 Course File sections directly.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-sky-100 hover:text-white hover:bg-white/15 rounded-md"
            aria-label="Close manual course entry"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto">
          {/* 1. Course Identity */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-sky-900 bg-sky-50 border border-sky-200 rounded-md px-3 py-1.5 uppercase tracking-wide">
              1. Course Identity
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  Course Code <span className="text-red-600">*</span>
                </span>
                <input
                  type="text"
                  required
                  maxLength={40}
                  placeholder="CE3501"
                  value={draft.code}
                  onChange={(e) => setDraft({ ...draft, code: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Abbreviation</span>
                <input
                  type="text"
                  maxLength={30}
                  placeholder="DRCS"
                  value={draft.abbrev}
                  onChange={(e) => setDraft({ ...draft, abbrev: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Course Type</span>
                <select
                  value={draft.type}
                  onChange={(e) => setDraft({ ...draft, type: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {COURSE_TYPES.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">
                Course Title <span className="text-red-600">*</span>
              </span>
              <input
                type="text"
                required
                maxLength={200}
                placeholder="Design of Reinforced Concrete Structural Elements"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  Year / Semester <span className="text-red-600">*</span>
                </span>
                <input
                  list="sasurie-year-sem-options"
                  type="text"
                  required
                  maxLength={40}
                  placeholder="III/V"
                  value={draft.yearSem}
                  onChange={(e) => handleYearSemChange(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
                <datalist id="sasurie-year-sem-options">
                  {YEAR_SEM_OPTIONS.map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  Academic Year &amp; Term <span className="text-red-600">*</span>
                </span>
                <input
                  type="text"
                  required
                  maxLength={60}
                  placeholder="2026-2027 (ODD)"
                  value={draft.academicYear}
                  onChange={(e) => setDraft({ ...draft, academicYear: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </label>
            </div>
          </div>

          {/* 2. Faculty & Class Details */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 rounded-md px-3 py-1.5 uppercase tracking-wide">
              2. Faculty &amp; Class Details
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  Faculty Name <span className="text-red-600">*</span>
                </span>
                <input
                  type="text"
                  required
                  maxLength={150}
                  placeholder="Dr. / Prof. Full Name"
                  value={draft.facultyName}
                  onChange={(e) => setDraft({ ...draft, facultyName: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Designation</span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="Assistant Professor"
                  value={draft.designation}
                  onChange={(e) => setDraft({ ...draft, designation: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">
                  Handling Department <span className="text-red-600">*</span>
                </span>
                <input
                  type="text"
                  required
                  maxLength={150}
                  placeholder="Civil Engineering"
                  value={draft.department}
                  onChange={(e) => setDraft({ ...draft, department: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Student Department / Branch</span>
                <input
                  type="text"
                  maxLength={150}
                  placeholder="Civil Engineering"
                  value={draft.studentDepartment}
                  onChange={(e) => setDraft({ ...draft, studentDepartment: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Lecture Hall / Lab</span>
                <input
                  type="text"
                  maxLength={60}
                  placeholder="e.g. LH-204"
                  value={draft.lectureHall}
                  onChange={(e) => setDraft({ ...draft, lectureHall: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Section / Group Code</span>
                <input
                  type="text"
                  maxLength={40}
                  placeholder="e.g. A / G1"
                  value={draft.groupCode}
                  onChange={(e) => setDraft({ ...draft, groupCode: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </label>
            </div>
          </div>

          {/* 3. Credits & Schedule (without Timetable) */}
          <div className="space-y-3">
            <h4 className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5 uppercase tracking-wide">
              3. Credits &amp; Semester Dates (Optional — Replaces Timetable)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Credits</span>
                <input
                  type="text"
                  maxLength={10}
                  placeholder="3"
                  value={draft.credits}
                  onChange={(e) => handleCreditsChange(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">L-T-P-C</span>
                <input
                  type="text"
                  maxLength={30}
                  placeholder="3-0-0-3"
                  value={draft.ltpc}
                  onChange={(e) => setDraft({ ...draft, ltpc: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Hours / Week</span>
                <input
                  type="number"
                  min={1}
                  max={40}
                  value={draft.weeklyHours}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      weeklyHours: Math.max(1, Math.min(40, Math.round(Number(e.target.value) || 1))),
                    })
                  }
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Semester Start Date</span>
                <input
                  type="date"
                  value={draft.semesterStart}
                  onChange={(e) => setDraft({ ...draft, semesterStart: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-medium text-slate-600 mb-1">Semester End Date</span>
                <input
                  type="date"
                  value={draft.semesterEnd}
                  onChange={(e) => setDraft({ ...draft, semesterEnd: e.target.value })}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                />
              </label>
            </div>
          </div>

          {error && (
            <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
              {error}
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-500">
            <span className="text-red-600">*</span> Required fields for IQAC header &amp; audit check
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-[#059669] to-[#0D9488] rounded-md hover:from-[#047857] hover:to-[#0F766E] disabled:opacity-60 shadow-xs transition-all"
            >
              {submitting ? 'Creating...' : 'Create Course & Open Binder'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
