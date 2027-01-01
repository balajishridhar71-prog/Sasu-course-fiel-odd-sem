import React, { useState } from 'react';
import { CalendarCheck, Plus, Trash2 } from 'lucide-react';
import { UndoRedoControls } from './UndoRedoControls';
import {
  COMMITTEE_AGENDA_ITEMS,
  COURSE_FEEDBACK_QUESTIONS,
  FACULTY_FEEDBACK_QUESTIONS,
  formatIsoToDmy,
  TOC_STATIC_ITEMS,
  type AnswerKeyPayload,
  type AssignmentQpPayload,
  type CiatQpPayload,
  type CommitteeMinutesPayload,
  type CourseBinder,
  type CourseFeedbackPayload,
  type FacultyFeedbackPayload,
  type FeedbackRatingRow,
  type LectureNotesPayload,
  type RemedialMeasuresPayload,
  type RetestSlowLearnersPayload,
  type StudentRecord,
  type SyllabusPayload,
  type YearCalendarEntry,
} from '../types/iqac';
import { detectUnitMarker } from '../lib/tablePaste';
import { BulkEntryButton, SectionBulkEntryModal } from './SectionBulkEntryModal';
export { AssessmentPlannerPanel } from './AssessmentPlannerPanel';

function calcWeightedAvg(row: FeedbackRatingRow): string {
  const e = Number(row.excellent) || 0;
  const vg = Number(row.veryGood) || 0;
  const g = Number(row.good) || 0;
  const f = Number(row.fair) || 0;
  const p = Number(row.poor) || 0;
  const total = e + vg + g + f + p;
  if (total === 0) return '—';
  const sum = e * 5 + vg * 4 + g * 3 + f * 2 + p * 1;
  return (sum / total).toFixed(2);
}

// 1. Table of Contents Editor
export const TocEditor: React.FC<{
  course: CourseBinder;
  studentsCount: number;
  autoStatus: Record<string, 'Y' | 'N'>;
  onCourseDetailsChange: (patch: Partial<CourseBinder>) => void;
  onTocMetaChange: (meta: CourseBinder['tocMeta']) => void;
}> = ({ course, studentsCount, autoStatus, onCourseDetailsChange, onTocMetaChange }) => {
  const tocMeta = course.tocMeta;
  const [headerBulkOpen, setHeaderBulkOpen] = useState(false);

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Master Course Header (Shared Across All 16 Sheets)</h2>
          <div className="flex items-center gap-2">
            <UndoRedoControls />
            <BulkEntryButton compact onClick={() => setHeaderBulkOpen(true)} />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { label: 'Course Code *', key: 'code', maxLength: 40 },
            { label: 'Course Title *', key: 'title', span: true, maxLength: 200 },
            { label: 'Abbreviation (Matches Timetable)', key: 'abbrev', maxLength: 30 },
            { label: 'Year / Semester', key: 'yearSem', maxLength: 40 },
            { label: 'Academic Year', key: 'academicYear', maxLength: 60 },
            { label: 'Faculty Name', key: 'facultyName', maxLength: 150 },
            { label: 'Designation', key: 'designation', maxLength: 120 },
            { label: 'Faculty Department', key: 'department', maxLength: 150 },
            { label: 'Students Department', key: 'studentDepartment', maxLength: 150 },
            { label: 'Lecture Hall No.', key: 'lectureHall', maxLength: 60 },
            { label: 'Group Code (Feedback)', key: 'groupCode', maxLength: 40 },
          ].map(({ label, key, span, maxLength }) => (
            <label key={key} className={span ? 'md:col-span-2 block' : 'block'}>
              <span className="block text-xs font-medium text-slate-600 mb-1">{label}</span>
              <input
                type="text"
                maxLength={maxLength}
                value={String((course as unknown as Record<string, unknown>)[key] ?? '')}
                onChange={(e) => onCourseDetailsChange({ [key]: e.target.value })}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
              />
            </label>
          ))}
          <div className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Students Strength (Auto)</span>
            <div className="px-3 py-1.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-700 tabular-nums">
              {studentsCount}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Checklist Availability (Items 1–16)</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Auto-computed from populated documents; override manually if needed.</p>
          </div>
          <UndoRedoControls />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-left">
                <th className="py-2 px-3 w-12 text-center">#</th>
                <th className="py-2 px-3">Contents</th>
                <th className="py-2 px-3 w-40">Filing Note</th>
                <th className="py-2 px-3 w-24 text-center">Detected</th>
                <th className="py-2 px-3 w-32 text-center">Override</th>
              </tr>
            </thead>
            <tbody>
              {TOC_STATIC_ITEMS.map((item) => {
                const det = autoStatus[item.key] || 'N';
                const ov = tocMeta.overrides?.[item.key] || '';
                return (
                  <tr key={item.key} className="border-b border-slate-100 last:border-b-0">
                    <td className="py-2 px-3 text-center tabular-nums text-slate-500">{item.slNo}</td>
                    <td className="py-2 px-3 text-slate-800">{item.label}</td>
                    <td className="py-2 px-3 text-slate-500">{item.note || '—'}</td>
                    <td className="py-2 px-3 text-center font-mono font-medium">
                      <span className={det === 'Y' ? 'text-emerald-700' : 'text-slate-400'}>{det}</span>
                    </td>
                    <td className="py-1.5 px-3 text-center">
                      <select
                        value={ov}
                        onChange={(e) =>
                          onTocMetaChange({
                            ...tocMeta,
                            overrides: { ...tocMeta.overrides, [item.key]: e.target.value as 'Y' | 'N' | '' },
                          })
                        }
                        className="px-2 py-1 border border-slate-200 rounded bg-white text-xs"
                      >
                        <option value="">Auto ({det})</option>
                        <option value="Y">Y</option>
                        <option value="N">N</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Item 17 · CIAT &amp; ESE Evidence Matrix</h2>
          <UndoRedoControls />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-center">
                <th className="py-2 px-3 text-left">Test</th>
                <th className="py-2 px-2">Question Paper</th>
                <th className="py-2 px-2">Answer Key</th>
                <th className="py-2 px-2">Result Analysis</th>
                <th className="py-2 px-2">Sample Scripts</th>
                <th className="py-2 px-2">Slow Learners &amp; Remedial</th>
              </tr>
            </thead>
            <tbody>
              {(['ciat1', 'ciat2', 'ciat3'] as const).map((k, idx) => {
                const row = tocMeta.ciat[k];
                const cols: Array<keyof typeof row> = [
                  'questionPaper', 'answerKey', 'resultAnalysis', 'sampleScripts', 'slowLearners',
                ];
                return (
                  <tr key={k} className="border-b border-slate-100 text-center">
                    <td className="py-2 px-3 text-left font-medium">CIAT – {idx + 1}</td>
                    {cols.map((col) => (
                      <td key={col} className="py-2 px-2">
                        <input
                          type="checkbox"
                          checked={row[col]}
                          onChange={(e) =>
                            onTocMetaChange({
                              ...tocMeta,
                              ciat: {
                                ...tocMeta.ciat,
                                [k]: { ...row, [col]: e.target.checked },
                              },
                            })
                          }
                          className="rounded border-slate-300 text-[#1B365D]"
                        />
                      </td>
                    ))}
                  </tr>
                );
              })}
              <tr className="text-center">
                <td className="py-2 px-3 text-left font-medium">ESE</td>
                {(['questionPaper', 'answerKey', 'resultAnalysis'] as const).map((col) => (
                  <td key={col} className="py-2 px-2">
                    <input
                      type="checkbox"
                      checked={tocMeta.ciat.ese[col]}
                      onChange={(e) =>
                        onTocMetaChange({
                          ...tocMeta,
                          ciat: {
                            ...tocMeta.ciat,
                            ese: { ...tocMeta.ciat.ese, [col]: e.target.checked },
                          },
                        })
                      }
                      className="rounded border-slate-300 text-[#1B365D]"
                    />
                  </td>
                ))}
                <td className="text-slate-300">—</td>
                <td className="text-slate-300">—</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Item 18 · Other Assessments</h2>
          <UndoRedoControls />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-center">
                <th className="py-2 px-2 text-left w-36">Type</th>
                <th className="py-2 px-2">QP</th>
                <th className="py-2 px-2">Answer Key</th>
                <th className="py-2 px-2">Mark Stmt</th>
                <th className="py-2 px-2">Sample</th>
                <th className="py-2 px-2 text-left">Remarks</th>
              </tr>
            </thead>
            <tbody>
              {tocMeta.otherAssessments.map((r, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-b-0 text-center">
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={r.type}
                      placeholder="Quiz / OBT"
                      onChange={(e) => {
                        const next = tocMeta.otherAssessments.map((x, idx) =>
                          idx === i ? { ...x, type: e.target.value } : x,
                        );
                        onTocMetaChange({ ...tocMeta, otherAssessments: next });
                      }}
                      className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                    />
                  </td>
                  {(['questionPaper', 'answerKeyRubrics', 'markStatement', 'sampleScripts'] as const).map((col) => (
                    <td key={col} className="py-2 px-2">
                      <input
                        type="checkbox"
                        checked={r[col]}
                        onChange={(e) => {
                          const next = tocMeta.otherAssessments.map((x, idx) =>
                            idx === i ? { ...x, [col]: e.target.checked } : x,
                          );
                          onTocMetaChange({ ...tocMeta, otherAssessments: next });
                        }}
                        className="rounded border-slate-300 text-[#1B365D]"
                      />
                    </td>
                  ))}
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={r.remarks}
                      onChange={(e) => {
                        const next = tocMeta.otherAssessments.map((x, idx) =>
                          idx === i ? { ...x, remarks: e.target.value } : x,
                        );
                        onTocMetaChange({ ...tocMeta, otherAssessments: next });
                      }}
                      className="w-full px-2 py-1 border border-slate-200 rounded text-xs"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {headerBulkOpen && (
        <SectionBulkEntryModal
          title="Master Course Header"
          columns={['Field', 'Value']}
          hint="Paste key-value lines (e.g. Course Code: CE3501, Course Title: Design of RC Elements, Faculty Name: Dr. ...) or a 2-column table from Word/Excel."
          onClose={() => setHeaderBulkOpen(false)}
          onApply={(grid, _mode, rawText) => {
            const patch: Partial<CourseBinder> = {};
            const pairs: Array<[string, string]> = [];
            for (const row of grid) {
              if (row.length >= 2 && row[0].trim()) {
                pairs.push([row[0].trim(), row.slice(1).join(' ').trim()]);
              }
            }
            if (pairs.length === 0) {
              rawText.split(/\r?\n/).forEach((line) => {
                const idx = line.indexOf(':');
                if (idx > 0) pairs.push([line.slice(0, idx).trim(), line.slice(idx + 1).trim()]);
              });
            }
            for (const [kRaw, vRaw] of pairs) {
              const k = kRaw.toLowerCase();
              const v = vRaw.trim();
              if (!v) continue;
              if (/course\s*code|subject\s*code/.test(k)) patch.code = v.slice(0, 40);
              else if (/course\s*(title|name)|subject\s*(title|name)/.test(k)) patch.title = v.slice(0, 200);
              else if (/abbrev|short\s*code/.test(k)) patch.abbrev = v.slice(0, 30);
              else if (/year\s*\/?\s*sem/.test(k)) patch.yearSem = v.slice(0, 40);
              else if (/academic\s*year/.test(k)) patch.academicYear = v.slice(0, 60);
              else if (/faculty\s*name|name\s*of\s*the\s*faculty/.test(k)) patch.facultyName = v.slice(0, 150);
              else if (/designation/.test(k)) patch.designation = v.slice(0, 120);
              else if (/student.*dep/.test(k)) patch.studentDepartment = v.slice(0, 150);
              else if (/department|programme/.test(k)) patch.department = v.slice(0, 150);
              else if (/lecture\s*hall|room/.test(k)) patch.lectureHall = v.slice(0, 60);
              else if (/group\s*code/.test(k)) patch.groupCode = v.slice(0, 40);
            }
            if (Object.keys(patch).length > 0) {
              onCourseDetailsChange(patch);
            }
          }}
        />
      )}
    </div>
  );
};

// 2. Student Nominal List Editor (with CSV / Excel clipboard paste)
export const NominalListEditor: React.FC<{
  students: StudentRecord[];
  onAdd: (s: Pick<StudentRecord, 'regNo' | 'name' | 'residence' | 'remarks'>) => Promise<void>;
  onBulkAdd: (rows: Array<{ regNo: string; name: string; residence?: 'Day Scholar' | 'Hosteller' | ''; remarks?: string }>) => Promise<void>;
  onUpdateProfile: (student: StudentRecord) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}> = ({ students, onAdd, onBulkAdd, onUpdateProfile, onDelete }) => {
  const [regNo, setRegNo] = useState('');
  const [name, setName] = useState('');
  const [residence, setResidence] = useState<'Day Scholar' | 'Hosteller' | ''>('');
  const [remarks, setRemarks] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [formError, setFormError] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanReg = regNo.trim().slice(0, 40);
    const cleanName = name.trim().slice(0, 150);
    if (!cleanReg || !cleanName) {
      setFormError('Both Register Number and Student Name are required.');
      return;
    }
    const exists = students.some((s) => s.regNo.trim().toUpperCase() === cleanReg.toUpperCase());
    if (exists) {
      setFormError(`Register Number "${cleanReg}" already exists in the nominal list.`);
      return;
    }
    await onAdd({ regNo: cleanReg, name: cleanName, residence, remarks: remarks.trim().slice(0, 200) });
    setRegNo('');
    setName('');
    setRemarks('');
  };

  const handleBulkGridApply = async (grid: string[][], _mode: 'replace' | 'append', rawText: string) => {
    setFormError('');
    const rowsToParse =
      grid.length > 0
        ? grid
        : rawText
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter(Boolean)
            .map((line) => (line.includes('\t') ? line.split('\t') : line.split(',')));

    const existingRegs = new Set(students.map((s) => s.regNo.trim().toUpperCase()));
    const seenInBatch = new Set<string>();
    let skippedDup = 0;
    let skippedBad = 0;

    const parsed = rowsToParse
      .map((parts) => {
        if (parts.length < 2) {
          skippedBad++;
          return null;
        }
        const reg = (parts[0] || '').trim().slice(0, 40);
        const stuName = (parts[1] || '').trim().slice(0, 150);
        if (!reg || !stuName) {
          skippedBad++;
          return null;
        }
        const key = reg.toUpperCase();
        if (existingRegs.has(key) || seenInBatch.has(key)) {
          skippedDup++;
          return null;
        }
        seenInBatch.add(key);
        const resRaw = (parts[2] || '').trim().toLowerCase();
        return {
          regNo: reg,
          name: stuName,
          residence: (resRaw.includes('hostel')
            ? 'Hosteller'
            : resRaw.includes('day')
              ? 'Day Scholar'
              : '') as 'Day Scholar' | 'Hosteller' | '',
          remarks: (parts[3] || '').trim().slice(0, 200),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    if (parsed.length === 0) {
      setFormError(
        `No new valid students found (${skippedDup} duplicate(s), ${skippedBad} incomplete line(s)).`,
      );
      return;
    }
    await onBulkAdd(parsed);
    if (skippedDup > 0 || skippedBad > 0) {
      setFormError(`Imported ${parsed.length} student(s). Skipped ${skippedDup} duplicate(s) and ${skippedBad} invalid line(s).`);
    }
  };

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Add Student</h2>
          <div className="flex items-center gap-2">
            <UndoRedoControls />
            <BulkEntryButton compact label="Bulk Entry (Excel / Word / .docx)" onClick={() => setPasteOpen(true)} />
          </div>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
          <label className="md:col-span-3 block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Register Number</span>
            <input
              type="text"
              required
              maxLength={40}
              value={regNo}
              placeholder="713322103001"
              onChange={(e) => {
                setRegNo(e.target.value);
                if (formError) setFormError('');
              }}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="md:col-span-4 block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Student Name</span>
            <input
              type="text"
              required
              maxLength={150}
              value={name}
              placeholder="Full name"
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError('');
              }}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <label className="md:col-span-2 block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Residence</span>
            <select
              value={residence}
              onChange={(e) => setResidence(e.target.value as 'Day Scholar' | 'Hosteller' | '')}
              className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="">Unspecified</option>
              <option value="Day Scholar">Day Scholar</option>
              <option value="Hosteller">Hosteller</option>
            </select>
          </label>
          <label className="md:col-span-2 block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Remarks</span>
            <input
              type="text"
              maxLength={200}
              value={remarks}
              placeholder="Optional"
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <button
            type="submit"
            className="md:col-span-1 py-1.5 px-3 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] h-[34px]"
          >
            Add
          </button>
        </form>
        {formError && (
          <p className="mt-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-1.5">
            {formError}
          </p>
        )}

        {pasteOpen && (
          <SectionBulkEntryModal
            title="Student Nominal List"
            columns={['Reg. No.', 'Student Name', 'Residence', 'Remarks']}
            defaultMode="append"
            defaultStripBullets={false}
            leadingLabelName="S.No."
            hint="Paste students from Excel, Word, or CSV (or upload .docx). Leading S.No. (1, 2, 3…) and header rows are skipped automatically, and duplicate Register Numbers are ignored."
            onClose={() => setPasteOpen(false)}
            onApply={(grid, mode, rawText) => void handleBulkGridApply(grid, mode, rawText)}
          />
        )}
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Nominal Roll ({students.length} students)</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">Synced with Assignment Eval, Retest, and Slow Learners sheets</span>
          </div>
          <UndoRedoControls />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-left">
                <th className="py-2 px-3 w-12 text-center">#</th>
                <th className="py-2 px-2 w-40">Reg. No.</th>
                <th className="py-2 px-2">Student Name</th>
                <th className="py-2 px-2 w-36">Residence</th>
                <th className="py-2 px-2 w-44">Remarks</th>
                <th className="py-2 px-2 w-12" />
              </tr>
            </thead>
            <tbody>
              {students.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                    No students added yet. Use the form above or bulk paste from Excel/CSV.
                  </td>
                </tr>
              ) : (
                students.map((s, idx) => (
                  <tr key={s.id} className="border-b border-slate-100 last:border-b-0">
                    <td className="py-1.5 px-3 text-center tabular-nums text-slate-500">{idx + 1}</td>
                    <td className="p-1">
                      <input
                        type="text"
                        defaultValue={s.regNo}
                        onBlur={(e) => {
                          if (e.target.value !== s.regNo) void onUpdateProfile({ ...s, regNo: e.target.value });
                        }}
                        className="w-full px-2 py-1 font-mono border border-slate-200 rounded"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="text"
                        defaultValue={s.name}
                        onBlur={(e) => {
                          if (e.target.value !== s.name) void onUpdateProfile({ ...s, name: e.target.value });
                        }}
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                    </td>
                    <td className="p-1">
                      <select
                        value={s.residence}
                        onChange={(e) =>
                          void onUpdateProfile({ ...s, residence: e.target.value as 'Day Scholar' | 'Hosteller' | '' })
                        }
                        className="w-full px-1.5 py-1 border border-slate-200 rounded bg-white"
                      >
                        <option value="">Unspecified</option>
                        <option value="Day Scholar">Day Scholar</option>
                        <option value="Hosteller">Hosteller</option>
                      </select>
                    </td>
                    <td className="p-1">
                      <input
                        type="text"
                        defaultValue={s.remarks}
                        onBlur={(e) => {
                          if (e.target.value !== s.remarks) void onUpdateProfile({ ...s, remarks: e.target.value });
                        }}
                        className="w-full px-2 py-1 border border-slate-200 rounded"
                      />
                    </td>
                    <td className="p-1 text-center">
                      <button
                        type="button"
                        onClick={() => void onDelete(s.id)}
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

// 4. Syllabus Editor
export const SyllabusEditor: React.FC<{
  data: SyllabusPayload;
  onChange: (next: SyllabusPayload) => void;
}> = ({ data, onChange }) => {
  const [bulkTarget, setBulkTarget] = useState<
    | null
    | { kind: 'all_units' }
    | { kind: 'unit'; index: number }
    | { kind: 'field'; key: 'objective' | 'outcomes' | 'textBooks' | 'references'; label: string }
  >(null);

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(['l', 't', 'p', 'c'] as const).map((k) => (
            <label key={k} className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1 uppercase">{k}</span>
              <input
                type="text"
                value={data[k]}
                onChange={(e) => onChange({ ...data, [k]: e.target.value })}
                className="w-full px-3 py-1.5 text-sm font-mono text-center border border-slate-300 rounded-md"
              />
            </label>
          ))}
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Total Hours</span>
            <input
              type="text"
              value={data.totalHours}
              onChange={(e) => onChange({ ...data, totalHours: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono text-center border border-slate-300 rounded-md"
            />
          </label>
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-slate-600">Course Objective</span>
            <BulkEntryButton
              compact
              onClick={() => setBulkTarget({ kind: 'field', key: 'objective', label: 'Course Objective' })}
            />
          </div>
          <textarea
            rows={3}
            value={data.objective}
            onChange={(e) => onChange({ ...data, objective: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Syllabus Units (I – V)</h2>
          <div className="flex items-center gap-2">
            <UndoRedoControls />
            <BulkEntryButton compact label="Bulk Entry (All Units)" onClick={() => setBulkTarget({ kind: 'all_units' })} />
          </div>
        </div>
        {data.units.map((u, idx) => (
          <div key={u.unit} className="pb-4 border-b border-slate-100 last:border-b-0 last:pb-0 space-y-2">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
              <div className="md:col-span-2 flex items-center justify-between md:justify-start gap-2">
                <span className="text-xs font-bold font-mono text-[#1B365D]">{u.unit}</span>
                <BulkEntryButton compact onClick={() => setBulkTarget({ kind: 'unit', index: idx })} />
              </div>
              <input
                type="text"
                value={u.title}
                placeholder="Unit Title"
                onChange={(e) => {
                  const units = data.units.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x));
                  onChange({ ...data, units });
                }}
                className="md:col-span-8 px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="number"
                min={1}
                max={30}
                value={u.hours}
                onChange={(e) => {
                  const units = data.units.map((x, i) =>
                    i === idx ? { ...x, hours: Math.max(1, Number(e.target.value) || 9) } : x,
                  );
                  onChange({ ...data, units });
                }}
                className="md:col-span-2 px-3 py-1.5 text-sm font-mono text-center border border-slate-300 rounded-md"
              />
            </div>
            <textarea
              rows={3}
              value={u.content}
              placeholder={`Enter syllabus topics for ${u.unit}...`}
              onChange={(e) => {
                const units = data.units.map((x, i) => (i === idx ? { ...x, content: e.target.value } : x));
                onChange({ ...data, units });
              }}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        ))}
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-slate-600">Course Outcomes</span>
            <BulkEntryButton
              compact
              onClick={() => setBulkTarget({ kind: 'field', key: 'outcomes', label: 'Course Outcomes' })}
            />
          </div>
          <textarea
            rows={4}
            value={data.outcomes}
            onChange={(e) => onChange({ ...data, outcomes: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-slate-600">Text Books</span>
            <BulkEntryButton
              compact
              onClick={() => setBulkTarget({ kind: 'field', key: 'textBooks', label: 'Text Books' })}
            />
          </div>
          <textarea
            rows={3}
            value={data.textBooks}
            onChange={(e) => onChange({ ...data, textBooks: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-slate-600">References</span>
            <BulkEntryButton
              compact
              onClick={() => setBulkTarget({ kind: 'field', key: 'references', label: 'References' })}
            />
          </div>
          <textarea
            rows={4}
            value={data.references}
            onChange={(e) => onChange({ ...data, references: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
          />
        </div>
      </section>

      {bulkTarget?.kind === 'all_units' && (
        <SectionBulkEntryModal
          title="Syllabus Units (I – V)"
          columns={['Unit', 'Title', 'Hours', 'Content']}
          hint="Paste a 4-column table (Unit | Title | Hours | Content) OR paste raw syllabus blocks starting with UNIT-I, UNIT-II, ..., UNIT-V."
          onClose={() => setBulkTarget(null)}
          onApply={(grid, _mode, rawText) => {
            const units = data.units.map((u) => ({ ...u }));
            const isStructured = grid.some((r) => r.length >= 3 && detectUnitMarker([r[0]]) !== null);
            if (isStructured) {
              for (const row of grid) {
                const unitMark = detectUnitMarker([row[0]]);
                if (!unitMark) continue;
                const uIdx = units.findIndex((u) => u.unit === unitMark);
                if (uIdx < 0) continue;
                if (row[1]?.trim()) units[uIdx].title = row[1].trim();
                const hrs = Number(row[2]);
                if (!Number.isNaN(hrs) && hrs > 0) units[uIdx].hours = Math.min(30, hrs);
                if (row[3]?.trim()) units[uIdx].content = row[3].trim();
              }
            } else {
              // Freeform syllabus text grouped by UNIT-I..UNIT-V markers
              let activeIdx = -1;
              const buckets: string[][] = units.map(() => []);
              rawText.split(/\r?\n/).forEach((line) => {
                const trimmed = line.trim();
                if (!trimmed) return;
                const mark = detectUnitMarker([trimmed]);
                if (mark) {
                  activeIdx = units.findIndex((u) => u.unit === mark);
                  const rest = trimmed.replace(/^UNIT\s*[-:]?\s*(III|II|IV|V|I|1|2|3|4|5)\s*[-:]?\s*/i, '').trim();
                  if (activeIdx >= 0 && rest) units[activeIdx].title = rest;
                } else if (activeIdx >= 0) {
                  buckets[activeIdx].push(trimmed);
                }
              });
              buckets.forEach((lines, i) => {
                if (lines.length > 0) units[i].content = lines.join(' ');
              });
            }
            onChange({ ...data, units });
          }}
        />
      )}

      {bulkTarget?.kind === 'unit' && (
        <SectionBulkEntryModal
          title={`Syllabus ${data.units[bulkTarget.index].unit}`}
          columns={['Syllabus Content']}
          hint="Paste the full syllabus paragraph or upload a .docx file for this unit."
          onClose={() => setBulkTarget(null)}
          onApply={(_grid, _mode, rawText) => {
            const clean = rawText.replace(/\r\n/g, '\n').trim();
            if (!clean) return;
            const units = data.units.map((x, i) => (i === bulkTarget.index ? { ...x, content: clean } : x));
            onChange({ ...data, units });
          }}
        />
      )}

      {bulkTarget?.kind === 'field' && (
        <SectionBulkEntryModal
          title={bulkTarget.label}
          columns={[bulkTarget.label]}
          allowAppend
          hint={`Paste or upload a .docx file for ${bulkTarget.label}.`}
          onClose={() => setBulkTarget(null)}
          onApply={(_grid, mode, rawText) => {
            const clean = rawText.replace(/\r\n/g, '\n').trim();
            if (!clean) return;
            const prev = data[bulkTarget.key] || '';
            onChange({
              ...data,
              [bulkTarget.key]: mode === 'append' && prev.trim() ? `${prev.trim()}\n${clean}` : clean,
            });
          }}
        />
      )}
    </div>
  );
};

// 16. Lecture Notes Links Editor
export const LectureNotesEditor: React.FC<{
  data: LectureNotesPayload;
  onChange: (next: LectureNotesPayload) => void;
}> = ({ data, onChange }) => {
  const [bulkOpen, setBulkOpen] = useState(false);

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Google Classroom Lecture Notes Links</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Add shared links for all units or individual modules.</p>
        </div>
        <UndoRedoControls />
        <div className="flex items-center gap-2">
          <BulkEntryButton compact onClick={() => setBulkOpen(true)} />
          <button
            type="button"
            onClick={() => onChange({ items: [...data.items, { particulars: '', link: '' }] })}
            className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium text-[#1B365D] bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Link
          </button>
        </div>
      </div>
      <div className="space-y-3">
        {data.items.map((item, idx) => (
          <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
            <input
              type="text"
              value={item.particulars}
              placeholder="Lecture Notes for All Units"
              onChange={(e) => {
                const items = data.items.map((x, i) => (i === idx ? { ...x, particulars: e.target.value } : x));
                onChange({ items });
              }}
              className="md:col-span-5 px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
            <input
              type="url"
              value={item.link}
              placeholder="https://classroom.google.com/..."
              onChange={(e) => {
                const items = data.items.map((x, i) => (i === idx ? { ...x, link: e.target.value } : x));
                onChange({ items });
              }}
              className="md:col-span-6 px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
            <button
              type="button"
              onClick={() => onChange({ items: data.items.filter((_, i) => i !== idx) })}
              className="md:col-span-1 p-1.5 text-slate-400 hover:text-red-600 justify-self-center"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {bulkOpen && (
        <SectionBulkEntryModal
          title="Lecture Notes & Materials Links"
          columns={['Particulars', 'Link URL']}
          allowAppend
          hint="Paste 2-column rows (Title | URL) or one URL per line."
          onClose={() => setBulkOpen(false)}
          onApply={(grid, mode) => {
            const parsed = grid
              .map((cols, i) => {
                if (cols.length >= 2) {
                  return { particulars: cols[0].trim() || `Unit Material ${i + 1}`, link: cols[1].trim() };
                }
                const val = (cols[0] || '').trim();
                if (/^https?:\/\//i.test(val)) {
                  return { particulars: `Lecture Notes Link ${i + 1}`, link: val };
                }
                return { particulars: val, link: '' };
              })
              .filter((r) => r.particulars || r.link);
            if (parsed.length === 0) return;
            onChange({ items: mode === 'append' ? [...data.items, ...parsed] : parsed });
          }}
        />
      )}
    </section>
  );
};

// 6 & 7. Feedback Editors
export const FeedbackEditor: React.FC<{
  mode: 'course' | 'faculty';
  courseData?: CourseFeedbackPayload;
  facultyData?: FacultyFeedbackPayload;
  onCourseChange?: (next: CourseFeedbackPayload) => void;
  onFacultyChange?: (next: FacultyFeedbackPayload) => void;
}> = ({ mode, courseData, facultyData, onCourseChange, onFacultyChange }) => {
  const [bulkOpen, setBulkOpen] = useState(false);
  const questions = mode === 'course' ? COURSE_FEEDBACK_QUESTIONS : FACULTY_FEEDBACK_QUESTIONS;
  const rows = mode === 'course' ? courseData!.rows : facultyData!.rows;
  const updateRow = (idx: number, patch: Partial<FeedbackRatingRow>) => {
    const nextRows = rows.map((r, i) => (i === idx ? { ...r, ...patch } : r));
    if (mode === 'course' && courseData && onCourseChange) onCourseChange({ ...courseData, rows: nextRows });
    if (mode === 'faculty' && facultyData && onFacultyChange) onFacultyChange({ ...facultyData, rows: nextRows });
  };

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Degree / Branch</span>
            <input
              type="text"
              value={mode === 'course' ? courseData!.degreeBranch : facultyData!.degreeBranch}
              onChange={(e) => {
                if (mode === 'course' && courseData && onCourseChange)
                  onCourseChange({ ...courseData, degreeBranch: e.target.value });
                if (mode === 'faculty' && facultyData && onFacultyChange)
                  onFacultyChange({ ...facultyData, degreeBranch: e.target.value });
              }}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          {mode === 'faculty' && facultyData && onFacultyChange && (
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Feedback Number</span>
              <input
                type="text"
                value={facultyData.feedbackNumber}
                onChange={(e) => onFacultyChange({ ...facultyData, feedbackNumber: e.target.value })}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
              />
            </label>
          )}
        </div>

        <div className="pt-3 border-t border-slate-100">
          <div className="text-xs font-semibold text-slate-800 mb-2.5">
            Student Name &amp; Signature Space (Optional Pre-fill for Printed / Word Sheet)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Student Name</span>
              <input
                type="text"
                placeholder="Leave blank for hand-writing"
                value={(mode === 'course' ? courseData?.studentName : facultyData?.studentName) || ''}
                onChange={(e) => {
                  if (mode === 'course' && courseData && onCourseChange)
                    onCourseChange({ ...courseData, studentName: e.target.value });
                  if (mode === 'faculty' && facultyData && onFacultyChange)
                    onFacultyChange({ ...facultyData, studentName: e.target.value });
                }}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Register Number</span>
              <input
                type="text"
                placeholder="7133..."
                value={(mode === 'course' ? courseData?.studentRegNo : facultyData?.studentRegNo) || ''}
                onChange={(e) => {
                  if (mode === 'course' && courseData && onCourseChange)
                    onCourseChange({ ...courseData, studentRegNo: e.target.value });
                  if (mode === 'faculty' && facultyData && onFacultyChange)
                    onFacultyChange({ ...facultyData, studentRegNo: e.target.value });
                }}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Date</span>
              <input
                type="text"
                placeholder="DD.MM.YYYY"
                value={(mode === 'course' ? courseData?.studentDate : facultyData?.studentDate) || ''}
                onChange={(e) => {
                  if (mode === 'course' && courseData && onCourseChange)
                    onCourseChange({ ...courseData, studentDate: e.target.value });
                  if (mode === 'faculty' && facultyData && onFacultyChange)
                    onFacultyChange({ ...facultyData, studentDate: e.target.value });
                }}
                className="w-full px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Blank Sign Rows</span>
              <select
                value={String((mode === 'course' ? courseData?.studentSignRows : facultyData?.studentSignRows) || '')}
                onChange={(e) => {
                  const val = e.target.value ? Number(e.target.value) : undefined;
                  if (mode === 'course' && courseData && onCourseChange)
                    onCourseChange({ ...courseData, studentSignRows: val });
                  if (mode === 'faculty' && facultyData && onFacultyChange)
                    onFacultyChange({ ...facultyData, studentSignRows: val });
                }}
                className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="">Template Default</option>
                <option value="1">1 Row</option>
                <option value="2">2 Rows</option>
                <option value="3">3 Rows</option>
                <option value="5">5 Rows</option>
              </select>
            </label>
          </div>
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {mode === 'course' ? 'Course Feedback Ratings' : 'Faculty Feedback Ratings'} ({questions.length} Questions)
          </h2>
          <UndoRedoControls />
          <BulkEntryButton compact onClick={() => setBulkOpen(true)} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse min-w-[700px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-center">
                <th className="py-2 px-2 w-10">#</th>
                <th className="py-2 px-2 text-left">Question</th>
                <th className="py-2 px-1 w-20">Exc (5)</th>
                <th className="py-2 px-1 w-20">V.Good (4)</th>
                <th className="py-2 px-1 w-20">Good (3)</th>
                <th className="py-2 px-1 w-20">Fair (2)</th>
                <th className="py-2 px-1 w-20">Poor (1)</th>
                <th className="py-2 px-2 w-20">Avg</th>
              </tr>
            </thead>
            <tbody>
              {questions.map((q, idx) => {
                const row = rows[idx] || { excellent: '', veryGood: '', good: '', fair: '', poor: '' };
                return (
                  <tr key={idx} className="border-b border-slate-100 last:border-b-0">
                    <td className="py-2 px-2 text-center text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="py-2 px-2 text-slate-800">{q}</td>
                    {(['excellent', 'veryGood', 'good', 'fair', 'poor'] as const).map((k) => (
                      <td key={k} className="p-1">
                        <input
                          type="text"
                          value={row[k]}
                          onChange={(e) => updateRow(idx, { [k]: e.target.value })}
                          className="w-full px-1.5 py-1 text-center font-mono border border-slate-200 rounded"
                        />
                      </td>
                    ))}
                    <td className="py-2 px-2 text-center font-mono font-semibold text-[#1B365D] tabular-nums">
                      {calcWeightedAvg(row)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {bulkOpen && (
        <SectionBulkEntryModal
          title={mode === 'course' ? 'Course Feedback Ratings' : 'Faculty Feedback Ratings'}
          columns={['Exc (5)', 'V.Good (4)', 'Good (3)', 'Fair (2)', 'Poor (1)']}
          hint="Paste 5 numeric rating columns from Excel/Word (leading S.No. or Question text columns are automatically skipped)."
          formatPreviewRows={(grid) =>
            grid.map((cols) => {
              const tail = cols.length > 5 ? cols.slice(cols.length - 5) : cols;
              return tail.slice(0, 5);
            })
          }
          onClose={() => setBulkOpen(false)}
          onApply={(grid) => {
            const nextRows = questions.map((_, idx) => {
              const existing = rows[idx] || { excellent: '', veryGood: '', good: '', fair: '', poor: '' };
              const raw = grid[idx];
              if (!raw) return existing;
              const vals = raw.length > 5 ? raw.slice(raw.length - 5) : raw;
              return {
                excellent: (vals[0] ?? existing.excellent).trim(),
                veryGood: (vals[1] ?? existing.veryGood).trim(),
                good: (vals[2] ?? existing.good).trim(),
                fair: (vals[3] ?? existing.fair).trim(),
                poor: (vals[4] ?? existing.poor).trim(),
              };
            });
            if (mode === 'course' && courseData && onCourseChange) onCourseChange({ ...courseData, rows: nextRows });
            if (mode === 'faculty' && facultyData && onFacultyChange) onFacultyChange({ ...facultyData, rows: nextRows });
          }}
        />
      )}
    </div>
  );
};

// 8. Committee Meeting Minutes Editor
export const CommitteeMinutesEditor: React.FC<{
  data: CommitteeMinutesPayload;
  onChange: (next: CommitteeMinutesPayload) => void;
}> = ({ data, onChange }) => {
  const [bulkMode, setBulkMode] = useState<'members' | 'agenda' | null>(null);

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <label className="block max-w-sm">
          <span className="block text-xs font-medium text-slate-600 mb-1">Date &amp; Time of Meeting</span>
          <input
            type="text"
            value={data.dateTime}
            placeholder="12.08.2026 / 10:00 AM"
            onChange={(e) => onChange({ ...data, dateTime: e.target.value })}
            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Members Present</h3>
          <div className="flex items-center gap-2">
            <UndoRedoControls />
            <BulkEntryButton compact onClick={() => setBulkMode('members')} />
            <button
              type="button"
              onClick={() => onChange({ ...data, members: [...data.members, { className: '', facultyDesignation: '' }] })}
              className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium text-[#1B365D] bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              <Plus className="w-3 h-3" />
              Add Member
            </button>
          </div>
        </div>
        <div className="space-y-2">
          {data.members.map((m, idx) => (
            <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <input
                type="text"
                value={m.className}
                placeholder="III Year / V Sem"
                onChange={(e) => {
                  const members = data.members.map((x, i) => (i === idx ? { ...x, className: e.target.value } : x));
                  onChange({ ...data, members });
                }}
                className="md:col-span-4 px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={m.facultyDesignation}
                placeholder="Faculty Name & Designation"
                onChange={(e) => {
                  const members = data.members.map((x, i) =>
                    i === idx ? { ...x, facultyDesignation: e.target.value } : x,
                  );
                  onChange({ ...data, members });
                }}
                className="md:col-span-7 px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
              <button
                type="button"
                onClick={() => onChange({ ...data, members: data.members.filter((_, i) => i !== idx) })}
                className="md:col-span-1 p-1 text-slate-400 hover:text-red-600 justify-self-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Agenda &amp; Minutes (Items 1–10)</h3>
          <div className="flex items-center gap-2">
            <UndoRedoControls />
            <BulkEntryButton compact onClick={() => setBulkMode('agenda')} />
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {COMMITTEE_AGENDA_ITEMS.map((item, idx) => {
            const row = data.agenda[idx] || { minutes: '', targetDate: '' };
            const updateAgenda = (patch: Partial<typeof row>) => {
              const agenda = COMMITTEE_AGENDA_ITEMS.map((_, i) =>
                i === idx ? { ...(data.agenda[i] || { minutes: '', targetDate: '' }), ...patch } : data.agenda[i] || { minutes: '', targetDate: '' },
              );
              onChange({ ...data, agenda });
            };
            return (
              <div key={idx} className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                <div className="md:col-span-4 text-xs font-medium text-slate-800">
                  <span className="font-mono text-slate-500 mr-1.5">{idx + 1}.</span>
                  {item}
                </div>
                <div className="md:col-span-6 space-y-2">
                  {idx === 2 ? (
                    <>
                      <input
                        type="text"
                        value={row.lectureNote || ''}
                        placeholder="Lecture adherence status..."
                        onChange={(e) => updateAgenda({ lectureNote: e.target.value })}
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                      />
                      <input
                        type="text"
                        value={row.tutorialNote || ''}
                        placeholder="Tutorial adherence status..."
                        onChange={(e) => updateAgenda({ tutorialNote: e.target.value })}
                        className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                      />
                    </>
                  ) : (
                    <textarea
                      rows={2}
                      value={row.minutes}
                      placeholder="Record discussion minutes..."
                      onChange={(e) => updateAgenda({ minutes: e.target.value })}
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                  )}
                </div>
                <div className="md:col-span-2">
                  <input
                    type="text"
                    value={row.targetDate}
                    placeholder="DD.MM.YYYY"
                    onChange={(e) => updateAgenda({ targetDate: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {bulkMode === 'members' && (
        <SectionBulkEntryModal
          title="Members Present"
          columns={['Class / Year-Sem', 'Faculty Name & Designation']}
          allowAppend
          hint="Paste 2-column rows from Word or Excel (Class | Faculty & Designation)."
          onClose={() => setBulkMode(null)}
          onApply={(grid, mode) => {
            const parsed = grid
              .map((cols) => ({
                className: cols.length >= 2 ? cols[0].trim() : '',
                facultyDesignation: cols.length >= 2 ? cols.slice(1).join(' ').trim() : (cols[0] || '').trim(),
              }))
              .filter((m) => m.className || m.facultyDesignation);
            if (parsed.length === 0) return;
            onChange({ ...data, members: mode === 'append' ? [...data.members, ...parsed] : parsed });
          }}
        />
      )}

      {bulkMode === 'agenda' && (
        <SectionBulkEntryModal
          title="Agenda & Minutes (Items 1–10)"
          columns={['Minutes / Discussion', 'Target Date']}
          leadingLabelPattern={/^\d{1,2}\.?$/}
          leadingLabelName="S.No."
          hint="Paste 10 rows (Minutes | Target Date). Leading S.No. or Agenda heading columns are skipped automatically — use First Column above to override."
          formatPreviewRows={(grid) =>
            grid.map((cols) => (cols.length >= 3 ? cols.slice(1, 3) : cols.slice(0, 2)))
          }
          onClose={() => setBulkMode(null)}
          onApply={(grid) => {
            const agenda = COMMITTEE_AGENDA_ITEMS.map((_, idx) => {
              const existing = data.agenda[idx] || { minutes: '', targetDate: '' };
              const raw = grid[idx];
              if (!raw) return existing;
              const cols = raw.length >= 3 ? raw.slice(1) : raw;
              const min = (cols[0] || '').trim();
              const dt = (cols[1] || '').trim();
              return {
                ...existing,
                minutes: min || existing.minutes,
                ...(idx === 2 && min ? { lectureNote: min } : {}),
                targetDate: dt || existing.targetDate,
              };
            });
            onChange({ ...data, agenda });
          }}
        />
      )}
    </div>
  );
};

// 10. Retest Attendance & Slow Learners Editor
export const RetestSlowLearnersEditor: React.FC<{
  data: RetestSlowLearnersPayload;
  students: StudentRecord[];
  onChange: (next: RetestSlowLearnersPayload) => void;
  onUpdateAssessment: (student: StudentRecord) => Promise<void>;
}> = ({ data, students, onChange, onUpdateAssessment }) => (
  <div className="space-y-5">
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Retest Heading</span>
        <input
          type="text"
          value={data.retestTitle}
          onChange={(e) => onChange({ ...data, retestTitle: e.target.value })}
          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
        />
      </label>
      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Retest Date</span>
        <input
          type="text"
          value={data.retestDate}
          placeholder="DD.MM.YYYY"
          onChange={(e) => onChange({ ...data, retestDate: e.target.value })}
          className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
        />
      </label>
      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Slow Learners Academic Banner</span>
        <input
          type="text"
          value={data.academicBanner}
          onChange={(e) => onChange({ ...data, academicBanner: e.target.value })}
          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
        />
      </label>
    </section>

    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Select Students for Retest Attendance &amp; Slow Learners List</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">Checked students populate both printable PDF sheets automatically.</p>
        </div>
        <UndoRedoControls />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-left">
              <th className="py-2 px-3 w-36">Reg. No.</th>
              <th className="py-2 px-3">Student Name</th>
              <th className="py-2 px-3 w-28 text-center">Residence</th>
              <th className="py-2 px-3 w-28 text-center">Retest Sheet</th>
              <th className="py-2 px-3 w-28 text-center">Slow Learner</th>
              <th className="py-2 px-3 w-48">Remarks</th>
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                  Add students in the <strong>Student Nominal List</strong> first to populate these sheets.
                </td>
              </tr>
            ) : (
              students.map((s) => (
                <tr key={s.id} className="border-b border-slate-100 last:border-b-0">
                  <td className="py-2 px-3 font-mono">{s.regNo}</td>
                  <td className="py-2 px-3 font-medium text-slate-800">{s.name}</td>
                  <td className="py-2 px-3 text-center text-slate-600">{s.residence || '—'}</td>
                  <td className="py-2 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={s.retestAttended}
                      onChange={(e) => void onUpdateAssessment({ ...s, retestAttended: e.target.checked })}
                      className="rounded border-slate-300 text-[#1B365D]"
                    />
                  </td>
                  <td className="py-2 px-3 text-center">
                    <input
                      type="checkbox"
                      checked={s.isSlowLearner}
                      onChange={(e) => void onUpdateAssessment({ ...s, isSlowLearner: e.target.checked })}
                      className="rounded border-slate-300 text-[#1B365D]"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      defaultValue={s.remarks}
                      onBlur={(e) => {
                        if (e.target.value !== s.remarks) void onUpdateAssessment({ ...s, remarks: e.target.value });
                      }}
                      className="w-full px-2 py-1 border border-slate-200 rounded"
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  </div>
);

// 11. Assignment Question Paper Editor
export const AssignmentQpEditor: React.FC<{
  data: AssignmentQpPayload;
  onChange: (next: AssignmentQpPayload) => void;
  yearCalendar?: YearCalendarEntry | null;
}> = ({ data, onChange, yearCalendar }) => {
  const [bulkOpen, setBulkOpen] = useState(false);
  const hasAsg1 = Boolean(yearCalendar?.assignment1Issue || yearCalendar?.assignment1Submission);
  const hasAsg2 = Boolean(yearCalendar?.assignment2Issue || yearCalendar?.assignment2Submission);

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        {(hasAsg1 || hasAsg2) && yearCalendar && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <span className="text-xs text-slate-600">
              Confirm dates from <strong className="text-slate-800">Year {yearCalendar.year}</strong> Academic Calendar:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {hasAsg1 && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...data,
                      dateOfIssue: formatIsoToDmy(yearCalendar.assignment1Issue) || data.dateOfIssue,
                      dateOfSubmission: formatIsoToDmy(yearCalendar.assignment1Submission) || data.dateOfSubmission,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1B365D] bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  Apply Assignment 1 Dates
                </button>
              )}
              {hasAsg2 && (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...data,
                      dateOfIssue: formatIsoToDmy(yearCalendar.assignment2Issue) || data.dateOfIssue,
                      dateOfSubmission: formatIsoToDmy(yearCalendar.assignment2Submission) || data.dateOfSubmission,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1B365D] bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100"
                >
                  <CalendarCheck className="w-3.5 h-3.5" />
                  Apply Assignment 2 Dates
                </button>
              )}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Date of Issue</span>
            <input
              type="text"
              value={data.dateOfIssue}
              placeholder="DD.MM.YYYY"
              onChange={(e) => onChange({ ...data, dateOfIssue: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Maximum Marks</span>
            <input
              type="text"
              value={data.maxMarks}
              onChange={(e) => onChange({ ...data, maxMarks: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Date of Submission</span>
            <input
              type="text"
              value={data.dateOfSubmission}
              placeholder="DD.MM.YYYY"
              onChange={(e) => onChange({ ...data, dateOfSubmission: e.target.value })}
              className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Assignment Questions (Q1 – Q4)</h2>
          <div className="flex items-center gap-2">
            <UndoRedoControls />
            <BulkEntryButton compact onClick={() => setBulkOpen(true)} />
          </div>
        </div>
        {data.questions.map((q, idx) => (
          <div key={q.qNo} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start pb-3 border-b border-slate-100 last:border-b-0">
            <div className="md:col-span-1 text-xs font-bold font-mono pt-2 text-[#1B365D]">Q{q.qNo}</div>
            <textarea
              rows={2}
              value={q.question}
              placeholder="Enter assignment question..."
              onChange={(e) => {
                const questions = data.questions.map((x, i) => (i === idx ? { ...x, question: e.target.value } : x));
                onChange({ ...data, questions });
              }}
              className="md:col-span-7 px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
            <input
              type="text"
              value={q.co}
              placeholder="CO1"
              onChange={(e) => {
                const questions = data.questions.map((x, i) => (i === idx ? { ...x, co: e.target.value } : x));
                onChange({ ...data, questions });
              }}
              className="md:col-span-2 px-2 py-1.5 text-sm font-mono text-center border border-slate-300 rounded-md"
            />
            <input
              type="text"
              value={q.blLevel}
              placeholder="K3"
              onChange={(e) => {
                const questions = data.questions.map((x, i) => (i === idx ? { ...x, blLevel: e.target.value } : x));
                onChange({ ...data, questions });
              }}
              className="md:col-span-2 px-2 py-1.5 text-sm font-mono text-center border border-slate-300 rounded-md"
            />
          </div>
        ))}
      </section>

      {bulkOpen && (
        <SectionBulkEntryModal
          title="Assignment Questions (Q1 – Q4)"
          columns={['Question', 'CO', 'BL Level']}
          leadingLabelPattern={/^q?\d{1,2}\.?$/i}
          leadingLabelName="Q.No."
          hint="Paste up to 4 rows (Question | CO | BL Level). Leading Q1/1. labels are skipped automatically — use First Column above to override."
          onClose={() => setBulkOpen(false)}
          onApply={(grid) => {
            const questions = data.questions.map((q, idx) => {
              const cols = grid[idx];
              if (!cols) return q;
              return {
                ...q,
                question: (cols[0] || q.question).trim(),
                co: (cols[1] || q.co).trim(),
                blLevel: (cols[2] || q.blLevel).trim(),
              };
            });
            onChange({ ...data, questions });
          }}
        />
      )}
    </div>
  );
};

// 12. Assignment Evaluation Sheet Editor (per-student rubrics: 20 + 10 + 10 = 40)
export const AssignmentEvalEditor: React.FC<{
  students: StudentRecord[];
  selectedStudentId: string;
  onSelectStudentId: (id: string) => void;
  onUpdateAssessment: (student: StudentRecord) => Promise<void>;
}> = ({ students, selectedStudentId, onSelectStudentId, onUpdateAssessment }) => {
  const [bulkOpen, setBulkOpen] = useState(false);

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Assignment Rubric Marks (Max 40)</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select a student to highlight in Print Preview. Content (20) + Presentation (10) + Timeliness (10).
          </p>
        </div>
        <UndoRedoControls />
        <div className="flex flex-wrap items-center gap-2">
          {students.length > 0 && (
            <>
              <BulkEntryButton compact onClick={() => setBulkOpen(true)} />
              <select
                value={selectedStudentId}
                onChange={(e) => onSelectStudentId(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="">Blank Sheet Template</option>
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.regNo} — {s.name}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-center">
              <th className="py-2 px-3 text-left w-32">Reg. No.</th>
              <th className="py-2 px-3 text-left">Student Name</th>
              <th className="py-2 px-2 w-28">Content (20)</th>
              <th className="py-2 px-2 w-28">Presentation (10)</th>
              <th className="py-2 px-2 w-28">Timeliness (10)</th>
              <th className="py-2 px-2 w-24">Total (40)</th>
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                  Add students in the <strong>Student Nominal List</strong> to grade individual assignment sheets.
                </td>
              </tr>
            ) : (
              students.map((s) => {
                const total = (Number(s.assignmentContent) || 0) + (Number(s.assignmentPresentation) || 0) + (Number(s.assignmentTimeliness) || 0);
                return (
                  <tr key={s.id} className={`border-b border-slate-100 last:border-b-0 ${selectedStudentId === s.id ? 'bg-[#1B365D]/5' : ''}`}>
                    <td className="py-1.5 px-3 font-mono">{s.regNo}</td>
                    <td className="py-1.5 px-3 font-medium text-slate-800">{s.name}</td>
                    <td className="p-1">
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={s.assignmentContent}
                        onChange={(e) => {
                          const clamped = Math.min(20, Math.max(0, Number(e.target.value) || 0));
                          void onUpdateAssessment({ ...s, assignmentContent: clamped });
                        }}
                        className="w-full px-2 py-1 text-center font-mono border border-slate-200 rounded tabular-nums"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={s.assignmentPresentation}
                        onChange={(e) => {
                          const clamped = Math.min(10, Math.max(0, Number(e.target.value) || 0));
                          void onUpdateAssessment({ ...s, assignmentPresentation: clamped });
                        }}
                        className="w-full px-2 py-1 text-center font-mono border border-slate-200 rounded tabular-nums"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        min={0}
                        max={10}
                        value={s.assignmentTimeliness}
                        onChange={(e) => {
                          const clamped = Math.min(10, Math.max(0, Number(e.target.value) || 0));
                          void onUpdateAssessment({ ...s, assignmentTimeliness: clamped });
                        }}
                        className="w-full px-2 py-1 text-center font-mono border border-slate-200 rounded tabular-nums"
                      />
                    </td>
                    <td className="py-1.5 px-2 text-center font-mono font-bold text-[#1B365D] tabular-nums">{total}</td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {bulkOpen && (
        <SectionBulkEntryModal
          title="Assignment Rubric Marks (Max 40)"
          columns={['Reg. No. (optional)', 'Content (0–20)', 'Presentation (0–10)', 'Timeliness (0–10)']}
          hint="Paste marks from Excel. Include Reg. No. to match students accurately, or paste just 3 mark columns in table order."
          onClose={() => setBulkOpen(false)}
          onApply={(grid) => {
            const byReg = new Map(students.map((s) => [s.regNo.trim().toUpperCase(), s]));
            grid.forEach((cols, idx) => {
              const firstReg = (cols[0] || '').trim().toUpperCase();
              const matched = byReg.get(firstReg);
              const target = matched || students[idx];
              if (!target) return;
              const vals = matched ? cols.slice(1) : cols.length >= 4 ? cols.slice(cols.length - 3) : cols;
              const content = Math.min(20, Math.max(0, Number(vals[0] ?? target.assignmentContent) || 0));
              const presentation = Math.min(10, Math.max(0, Number(vals[1] ?? target.assignmentPresentation) || 0));
              const timeliness = Math.min(10, Math.max(0, Number(vals[2] ?? target.assignmentTimeliness) || 0));
              void onUpdateAssessment({
                ...target,
                assignmentContent: content,
                assignmentPresentation: presentation,
                assignmentTimeliness: timeliness,
              });
            });
          }}
        />
      )}
    </section>
  );
};

// 13 & 14. Answer Key Editor
export const AnswerKeyEditor: React.FC<{
  data: AnswerKeyPayload;
  onChange: (next: AnswerKeyPayload) => void;
}> = ({ data, onChange }) => {
  const [bulkOpen, setBulkOpen] = useState(false);

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block flex-1 min-w-[220px] max-w-md">
          <span className="block text-xs font-medium text-slate-600 mb-1">Document Heading</span>
          <input
            type="text"
            value={data.title}
            onChange={(e) => onChange({ ...data, title: e.target.value })}
            className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
          />
        </label>
        <BulkEntryButton compact label="Bulk Entry / Import .docx" onClick={() => setBulkOpen(true)} />
      </div>
      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Answer Key &amp; Marking Scheme</span>
        <textarea
          rows={14}
          value={data.content}
          placeholder="Enter structured answer key points and mark split-up..."
          onChange={(e) => onChange({ ...data, content: e.target.value })}
          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md leading-relaxed"
        />
      </label>
      <label className="block">
        <span className="block text-xs font-medium text-slate-600 mb-1">Optional Evaluation Notes</span>
        <input
          type="text"
          value={data.notes}
          onChange={(e) => onChange({ ...data, notes: e.target.value })}
          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
        />
      </label>

      {bulkOpen && (
        <SectionBulkEntryModal
          title="Answer Key & Marking Scheme"
          columns={['Answer Key Content']}
          allowAppend
          hint="Paste structured answer points or upload a Word (.docx) answer key document."
          onClose={() => setBulkOpen(false)}
          onApply={(_grid, mode, rawText) => {
            const clean = rawText.replace(/\r\n/g, '\n').trim();
            if (!clean) return;
            onChange({
              ...data,
              content: mode === 'append' && data.content.trim() ? `${data.content.trim()}\n\n${clean}` : clean,
            });
          }}
        />
      )}
    </section>
  );
};

// 15. CIAT Question Paper Editor
export const CiatQpEditor: React.FC<{
  data: CiatQpPayload;
  onChange: (next: CiatQpPayload) => void;
  yearCalendar?: YearCalendarEntry | null;
}> = ({ data, onChange, yearCalendar }) => {
  const [bulkSec, setBulkSec] = useState<'A' | 'B' | null>(null);
  const secATotal = data.sectionA.reduce((s, q) => s + (Number(q.marks) || 0), 0);
  const secBTotal = data.sectionB.reduce((s, q) => s + (Number(q.aMarks) || 0), 0);

  const calStart =
    data.ciatNumber === '1'
      ? yearCalendar?.ciat1Date
      : data.ciatNumber === '2'
        ? yearCalendar?.ciat2Date
        : yearCalendar?.ciat3Date;
  const calEnd =
    data.ciatNumber === '1'
      ? yearCalendar?.ciat1EndDate
      : data.ciatNumber === '2'
        ? yearCalendar?.ciat2EndDate
        : undefined;
  const calQpSub =
    data.ciatNumber === '1'
      ? yearCalendar?.ciat1QpSubmission
      : data.ciatNumber === '2'
        ? yearCalendar?.ciat2QpSubmission
        : undefined;
  const calDateLabel = calStart
    ? calEnd && calEnd !== calStart
      ? `${formatIsoToDmy(calStart)} – ${formatIsoToDmy(calEnd)}`
      : formatIsoToDmy(calStart)
    : '';

  return (
    <div className="space-y-5">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        {yearCalendar && (calDateLabel || calQpSub) && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div className="text-xs text-slate-600">
              <strong className="text-slate-800">Year {yearCalendar.year} Calendar</strong>
              {calDateLabel ? ` · CIAT-${data.ciatNumber}: ${calDateLabel}` : ''}
              {calQpSub ? ` · QP Submission: ${formatIsoToDmy(calQpSub)}` : ''}
            </div>
            {calDateLabel && (
              <button
                type="button"
                onClick={() => onChange({ ...data, dateAndSession: `${calDateLabel} FN` })}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#1B365D] bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                Confirm Date from Calendar
              </button>
            )}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Year</span>
            <input
              type="text"
              value={data.yearLabel}
              placeholder="III"
              onChange={(e) => onChange({ ...data, yearLabel: e.target.value })}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Semester</span>
            <input
              type="text"
              value={data.semesterLabel}
              placeholder="V"
              onChange={(e) => onChange({ ...data, semesterLabel: e.target.value })}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <label className="block lg:col-span-2">
            <span className="block text-xs font-medium text-slate-600 mb-1">Academic Year Banner</span>
            <input
              type="text"
              value={data.academicYearLabel}
              placeholder="2026 – 2027 (EVEN)"
              onChange={(e) => onChange({ ...data, academicYearLabel: e.target.value })}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Date &amp; Session</span>
            <input
              type="text"
              value={data.dateAndSession}
              placeholder="05.03.2027 FN"
              onChange={(e) => onChange({ ...data, dateAndSession: e.target.value })}
              className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Duration / Max</span>
            <input
              type="text"
              value={data.duration}
              placeholder="1 Hr 45 Mins"
              onChange={(e) => onChange({ ...data, duration: e.target.value })}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Section A (Answer All Questions)</h3>
          <div className="flex items-center gap-2.5">
            <UndoRedoControls />
            <span className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">Sum: {secATotal} Marks</span>
            <BulkEntryButton compact onClick={() => setBulkSec('A')} />
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {data.sectionA.map((q, idx) => (
            <div key={q.qNo} className="p-2.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <span className="md:col-span-1 text-center font-mono text-xs font-semibold text-slate-600">{q.qNo}.</span>
              <input
                type="text"
                value={q.question}
                placeholder="Two-mark question..."
                onChange={(e) => {
                  const sectionA = data.sectionA.map((x, i) => (i === idx ? { ...x, question: e.target.value } : x));
                  onChange({ ...data, sectionA });
                }}
                className="md:col-span-8 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={q.marks}
                onChange={(e) => {
                  const sectionA = data.sectionA.map((x, i) => (i === idx ? { ...x, marks: e.target.value } : x));
                  onChange({ ...data, sectionA });
                }}
                className="md:col-span-1 px-1.5 py-1.5 text-xs font-mono text-center border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={q.bt}
                placeholder="BT"
                onChange={(e) => {
                  const sectionA = data.sectionA.map((x, i) => (i === idx ? { ...x, bt: e.target.value } : x));
                  onChange({ ...data, sectionA });
                }}
                className="md:col-span-1 px-1.5 py-1.5 text-xs font-mono text-center border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={q.co}
                placeholder="CO"
                onChange={(e) => {
                  const sectionA = data.sectionA.map((x, i) => (i === idx ? { ...x, co: e.target.value } : x));
                  onChange({ ...data, sectionA });
                }}
                className="md:col-span-1 px-1.5 py-1.5 text-xs font-mono text-center border border-slate-300 rounded-md"
              />
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Section B (Either / OR Questions 11–13)</h3>
          <div className="flex items-center gap-2.5">
            <UndoRedoControls />
            <span className="text-xs font-mono text-slate-600 dark:text-slate-400 tabular-nums">Sum: {secBTotal} Marks (Total {secATotal + secBTotal})</span>
            <BulkEntryButton compact onClick={() => setBulkSec('B')} />
          </div>
        </div>
        <div className="divide-y divide-slate-200">
          {data.sectionB.map((item, idx) => (
            <div key={item.qNo} className="p-4 space-y-2.5">
              <div className="text-xs font-bold font-mono text-[#1B365D]">Question {item.qNo}</div>
              {(['a', 'b'] as const).map((part) => (
                <div key={part} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-start">
                  <span className="md:col-span-1 text-center font-mono text-xs pt-2 font-semibold">({part})</span>
                  <textarea
                    rows={2}
                    value={part === 'a' ? item.aQuestion : item.bQuestion}
                    placeholder={`Enter ${item.qNo}(${part}) question...`}
                    onChange={(e) => {
                      const patch = part === 'a' ? { aQuestion: e.target.value } : { bQuestion: e.target.value };
                      onChange({
                        ...data,
                        sectionB: data.sectionB.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                      });
                    }}
                    className="md:col-span-8 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                  <input
                    type="text"
                    value={part === 'a' ? item.aMarks : item.bMarks}
                    onChange={(e) => {
                      const patch = part === 'a' ? { aMarks: e.target.value } : { bMarks: e.target.value };
                      onChange({
                        ...data,
                        sectionB: data.sectionB.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                      });
                    }}
                    className="md:col-span-1 px-1.5 py-1.5 text-xs font-mono text-center border border-slate-300 rounded-md"
                  />
                  <input
                    type="text"
                    value={part === 'a' ? item.aBt : item.bBt}
                    placeholder="BT"
                    onChange={(e) => {
                      const patch = part === 'a' ? { aBt: e.target.value } : { bBt: e.target.value };
                      onChange({
                        ...data,
                        sectionB: data.sectionB.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                      });
                    }}
                    className="md:col-span-1 px-1.5 py-1.5 text-xs font-mono text-center border border-slate-300 rounded-md"
                  />
                  <input
                    type="text"
                    value={part === 'a' ? item.aCo : item.bCo}
                    placeholder="CO"
                    onChange={(e) => {
                      const patch = part === 'a' ? { aCo: e.target.value } : { bCo: e.target.value };
                      onChange({
                        ...data,
                        sectionB: data.sectionB.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
                      });
                    }}
                    className="md:col-span-1 px-1.5 py-1.5 text-xs font-mono text-center border border-slate-300 rounded-md"
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      {bulkSec === 'A' && (
        <SectionBulkEntryModal
          title={`CIAT-${data.ciatNumber} Section A (Q1–Q10)`}
          columns={['Question', 'Marks', 'BT', 'CO']}
          leadingLabelPattern={/^\d{1,2}\.?$/}
          leadingLabelName="Q.No."
          hint="Paste up to 10 two-mark questions from Word or Excel. Leading question numbers (1.–10.) are skipped automatically — use First Column above to override."
          onClose={() => setBulkSec(null)}
          onApply={(grid) => {
            const sectionA = data.sectionA.map((q, idx) => {
              const cols = grid[idx];
              if (!cols) return q;
              return {
                ...q,
                question: (cols[0] || q.question).trim(),
                marks: (cols[1] || q.marks).trim(),
                bt: (cols[2] || q.bt).trim(),
                co: (cols[3] || q.co).trim(),
              };
            });
            onChange({ ...data, sectionA });
          }}
        />
      )}

      {bulkSec === 'B' && (
        <SectionBulkEntryModal
          title={`CIAT-${data.ciatNumber} Section B (Q11a/b – Q13a/b)`}
          columns={['Question', 'Marks', 'BT', 'CO']}
          leadingLabelPattern={/^(1[1-3]\s*\(?[ab]\)?|\(?[ab]\)?)$/i}
          leadingLabelName="Q.No."
          hint="Paste 6 rows in order: 11(a), 11(b), 12(a), 12(b), 13(a), 13(b). Leading labels like 11(a)/(a) are skipped automatically — use First Column above to override."
          onClose={() => setBulkSec(null)}
          onApply={(grid) => {
            const sectionB = data.sectionB.map((item, idx) => {
              const colsA = grid[idx * 2];
              const colsB = grid[idx * 2 + 1];
              return {
                ...item,
                ...(colsA
                  ? {
                      aQuestion: (colsA[0] || item.aQuestion).trim(),
                      aMarks: (colsA[1] || item.aMarks).trim(),
                      aBt: (colsA[2] || item.aBt).trim(),
                      aCo: (colsA[3] || item.aCo).trim(),
                    }
                  : {}),
                ...(colsB
                  ? {
                      bQuestion: (colsB[0] || item.bQuestion).trim(),
                      bMarks: (colsB[1] || item.bMarks).trim(),
                      bBt: (colsB[2] || item.bBt).trim(),
                      bCo: (colsB[3] || item.bCo).trim(),
                    }
                  : {}),
              };
            });
            onChange({ ...data, sectionB });
          }}
        />
      )}
    </div>
  );
};

// 17. Remedial Measures Editor
export const RemedialEditor: React.FC<{
  data: RemedialMeasuresPayload;
  onChange: (next: RemedialMeasuresPayload) => void;
}> = ({ data, onChange }) => {
  const [bulkOpen, setBulkOpen] = useState(false);

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Follow-up Actions for Weak / Failed Candidates</h2>
        <div className="flex items-center gap-2">
          <UndoRedoControls />
          <BulkEntryButton compact onClick={() => setBulkOpen(true)} />
        </div>
      </div>
      <div className="divide-y divide-slate-100">
        {data.rows.map((r, idx) => (
          <div key={idx} className="p-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
            <div className="md:col-span-2 text-xs font-semibold text-slate-800 pt-1.5">{r.testName}</div>
            <label className="md:col-span-2 block">
              <span className="block text-[10px] text-slate-500 mb-0.5">% of Failure</span>
              <input
                type="text"
                value={r.failurePercent}
                placeholder="e.g. 12%"
                onChange={(e) => {
                  const rows = data.rows.map((x, i) => (i === idx ? { ...x, failurePercent: e.target.value } : x));
                  onChange({ rows });
                }}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
              />
            </label>
            <label className="md:col-span-4 block">
              <span className="block text-[10px] text-slate-500 mb-0.5">Remedial Measures Taken</span>
              <textarea
                rows={2}
                value={r.remedialMeasures}
                placeholder="Special sessions, practice assignments, retests..."
                onChange={(e) => {
                  const rows = data.rows.map((x, i) => (i === idx ? { ...x, remedialMeasures: e.target.value } : x));
                  onChange({ rows });
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </label>
            <label className="md:col-span-4 block">
              <span className="block text-[10px] text-slate-500 mb-0.5">HoD Statements / Suggestions</span>
              <textarea
                rows={2}
                value={r.hodRemarks}
                placeholder="Optional remarks..."
                onChange={(e) => {
                  const rows = data.rows.map((x, i) => (i === idx ? { ...x, hodRemarks: e.target.value } : x));
                  onChange({ rows });
                }}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </label>
          </div>
        ))}
      </div>

      {bulkOpen && (
        <SectionBulkEntryModal
          title="Remedial Measures"
          columns={['Test Name', '% of Failure', 'Remedial Measures', 'HoD Remarks']}
          defaultStripSerialCol="no"
          defaultStripBullets={false}
          hint="Paste 4 rows (CIAT-I, CIAT-II, Retest, End Semester) from Word or Excel. Switch First Column to Always skip col 1 if your table includes an S.No. column."
          onClose={() => setBulkOpen(false)}
          onApply={(grid) => {
            const rows = data.rows.map((r, idx) => {
              const cols = grid[idx];
              if (!cols) return r;
              const hasLabel = cols.length >= 4;
              return {
                testName: hasLabel ? cols[0].trim() || r.testName : r.testName,
                failurePercent: (hasLabel ? cols[1] : cols[0] ?? r.failurePercent).trim(),
                remedialMeasures: (hasLabel ? cols[2] : cols[1] ?? r.remedialMeasures).trim(),
                hodRemarks: (hasLabel ? cols[3] : cols[2] ?? r.hodRemarks).trim(),
              };
            });
            onChange({ rows });
          }}
        />
      )}
    </section>
  );
};
