import React from 'react';
import {
  COMMITTEE_AGENDA_ITEMS,
  COURSE_FEEDBACK_QUESTIONS,
  COURSE_TYPE_LEGEND,
  type AnswerKeyPayload,
  type AssignmentQpPayload,
  type CiatQpPayload,
  type CommitteeMinutesPayload,
  type CourseBinder,
  type CourseFeedbackPayload,
  DAYS_OF_WEEK,
  FACULTY_FEEDBACK_QUESTIONS,
  type FacultyFeedbackPayload,
  type FacultyTimetable,
  type LectureNotesPayload,
  type LessonPlanPayload,
  PERIOD_TIMINGS,
  PO_PSO_HEADERS,
  type RemedialMeasuresPayload,
  type RetestSlowLearnersPayload,
  type StudentRecord,
  type SyllabusPayload,
  TOC_STATIC_ITEMS,
  type UploadedAttachment,
} from '../../types/iqac';
import { useIqacConfig } from '../../context/IqacConfigContext';
import { IqacBoxHeader, IqacCiatHeader, IqacTocHeader, SignatureFooter } from '../IqacHeader';

function hodLabel(department?: string) {
  const d = (department || 'Civil').trim();
  if (/civil/i.test(d)) return 'HoD/Civil';
  return `HoD/${d.replace(/^department of\s+/i, '').slice(0, 12)}`;
}

const DeptBanner: React.FC<{ department?: string; className?: string }> = ({ department, className = '' }) => {
  const { templateConfig } = useIqacConfig();
  const raw = (templateConfig.departmentLineOverride || department || 'CIVIL ENGINEERING').trim().toUpperCase();
  const text = raw.startsWith('DEPARTMENT') ? raw : `DEPARTMENT OF ${raw}`;
  return <div className={className}>{text}</div>;
};

// 1. Table of Contents for Course File (Theory) — PDF #1
export const TocPrintSheet: React.FC<{
  course: CourseBinder;
  studentsCount: number;
  autoStatus: Record<string, 'Y' | 'N'>;
}> = ({ course, studentsCount, autoStatus }) => {
  const { templateConfig } = useIqacConfig();
  const facultyLine = [course.facultyName, course.designation, course.department].filter(Boolean).join(' / ');

  return (
    <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
      <div className="iqac-gold-frame">
        <IqacTocHeader department={course.department} />

        <table className="iqac-table text-[10.5px] mb-2">
          <tbody>
            <tr>
              <td className="w-[27%] font-bold text-center leading-tight py-1.5">
                Name of the Faculty/
                <br />
                Design. /Dept.
              </td>
              <td colSpan={2} className="w-[36%] px-2 font-semibold">
                {facultyLine}
              </td>
              <td className="w-[19%] font-bold text-center">Students Strength</td>
              <td className="w-[18%] text-center font-semibold">{studentsCount || ''}</td>
            </tr>
            <tr>
              <td className="font-bold text-center py-1">Course Code &amp; Title</td>
              <td className="w-[3%] text-center font-bold">:</td>
              <td colSpan={3} className="px-2 font-semibold">
                {course.code} — {course.title}
              </td>
            </tr>
            <tr>
              <td className="font-bold text-center leading-tight py-1">
                Department of the
                <br />
                Students
              </td>
              <td className="text-center font-bold">:</td>
              <td colSpan={3} className="px-2">
                {course.studentDepartment || course.department}
              </td>
            </tr>
            <tr>
              <td className="font-bold text-center py-1">Year / Semester</td>
              <td className="text-center font-bold">:</td>
              <td className="px-2">{course.yearSem}</td>
              <td className="font-bold text-center">Academic Year :</td>
              <td className="px-2 text-center">{course.academicYear}</td>
            </tr>
          </tbody>
        </table>

        <table className="iqac-table text-[9.8px]">
          <thead>
            <tr className="font-bold text-center text-[10.5px]">
              <th className="w-[8%] py-1">SL.No.</th>
              <th className="w-[56%] py-1">Contents</th>
              <th colSpan={2} className="w-[36%] py-1">
                Available (Y/N)
              </th>
            </tr>
          </thead>
          <tbody>
            {TOC_STATIC_ITEMS.map((item) => {
              const override = course.tocMeta?.overrides?.[item.key] || '';
              const status = override || autoStatus[item.key] || '';
              return (
                <tr key={item.key}>
                  <td className="text-center py-[3px]">{item.slNo}.</td>
                  <td className="py-[3px] px-1.5">{templateConfig.tocLabelOverrides?.[item.key] || item.label}</td>
                  <td className="w-[16%] text-center text-[8.5px] leading-tight py-[2px]">{item.note}</td>
                  <td className="w-[20%] text-center font-bold py-[3px]">{status}</td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {/* Item 17: CIAT and ESE */}
        <table className="iqac-table text-[9px] border-t-0">
          <tbody>
            <tr>
              <td rowSpan={6} className="w-[8%] text-center font-semibold">
                17.
              </td>
              <td colSpan={6} className="py-1 px-1.5 text-[9.5px]">
                CIAT and ESE <span className="text-[8px]">(Tick the corresponding cell)</span>
              </td>
            </tr>
            <tr className="text-center font-normal">
              <td className="w-[9%] py-1">Test no.</td>
              <td className="w-[13%] py-1">
                Question
                <br />
                Paper
              </td>
              <td className="w-[16%] py-1">Answer Key</td>
              <td className="w-[13%] py-1">
                Result
                <br />
                Analysis
              </td>
              <td className="w-[19%] py-1">Sample Answer Scripts</td>
              <td className="w-[22%] py-1">Slow Learners List and Remedial Measures</td>
            </tr>
            {(['ciat1', 'ciat2', 'ciat3'] as const).map((k, idx) => {
              const row = course.tocMeta?.ciat?.[k] || {
                questionPaper: false,
                answerKey: false,
                resultAnalysis: false,
                sampleScripts: false,
                slowLearners: false,
              };
              const mark = (v: boolean) => (v ? '✓' : '');
              return (
                <tr key={k} className="text-center">
                  <td className="py-1">{idx + 1}</td>
                  <td className="font-bold text-[11px]">{mark(row.questionPaper)}</td>
                  <td className="font-bold text-[11px]">{mark(row.answerKey)}</td>
                  <td className="font-bold text-[11px]">{mark(row.resultAnalysis)}</td>
                  <td className="font-bold text-[11px]">{mark(row.sampleScripts)}</td>
                  <td className="font-bold text-[11px]">{mark(row.slowLearners)}</td>
                </tr>
              );
            })}
            <tr className="text-center">
              <td className="py-1">ESE</td>
              <td className="font-bold text-[11px]">{course.tocMeta?.ciat?.ese?.questionPaper ? '✓' : ''}</td>
              <td className="font-bold text-[11px]">{course.tocMeta?.ciat?.ese?.answerKey ? '✓' : ''}</td>
              <td className="font-bold text-[11px]">{course.tocMeta?.ciat?.ese?.resultAnalysis ? '✓' : ''}</td>
              <td>----</td>
              <td>----</td>
            </tr>
          </tbody>
        </table>

        {/* Item 18: Other Assessments */}
        <table className="iqac-table text-[9px] border-t-0">
          <tbody>
            <tr>
              <td rowSpan={7} className="w-[8%] text-center font-semibold">
                18.
              </td>
              <td colSpan={6} className="py-1 px-1.5 text-[9.5px]">
                Other Assessments (Quiz/Open Book Test / Assignment etc.,){' '}
                <span className="text-[8px]">(Tick the corresponding cell)</span>
              </td>
            </tr>
            <tr className="text-center">
              <td className="w-[14%] py-1">Type</td>
              <td className="w-[13%] py-1">
                Question
                <br />
                Paper
              </td>
              <td className="w-[18%] py-1">
                Answer Key with
                <br />
                Rubrics (If any)
              </td>
              <td className="w-[13%] py-1">
                Mark
                <br />
                Statement
              </td>
              <td className="w-[15%] py-1">
                Sample Answer
                <br />
                Scripts
              </td>
              <td className="w-[19%] py-1">Details/Remarks</td>
            </tr>
            {(course.tocMeta?.otherAssessments || []).slice(0, 5).map((r, i) => (
              <tr key={i} className="text-center">
                <td className="py-1.5 px-1">{r.type}</td>
                <td className="font-bold text-[11px]">{r.questionPaper ? '✓' : ''}</td>
                <td className="font-bold text-[11px]">{r.answerKeyRubrics ? '✓' : ''}</td>
                <td className="font-bold text-[11px]">{r.markStatement ? '✓' : ''}</td>
                <td className="font-bold text-[11px]">{r.sampleScripts ? '✓' : ''}</td>
                <td className="text-left px-1 text-[8.5px]">{r.remarks}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-[8px] mt-1">Note: Documents shall be filed in chronological order</div>
        <SignatureFooter labels={['Course In-charge', hodLabel(course.department)]} className="pt-8" />
      </div>
    </div>
  );
};

// 2. Student Nominal Name List — PDF #2
export const NominalListPrintSheet: React.FC<{
  course: CourseBinder;
  students: StudentRecord[];
}> = ({ course, students }) => {
  const rows = students.length > 0 ? students : Array.from({ length: 10 }, () => null);
  return (
    <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
      <div className="iqac-double-frame">
        <IqacBoxHeader title="STUDENT NOMINAL NAME LIST" />
        <DeptBanner department={course.department} className="text-center font-bold text-[13px] mt-3 mb-1" />
        <div className="text-center font-bold text-[12px] underline underline-offset-2 mb-4">
          ACADEMIC YEAR {course.academicYear || '2026-2027 (ODD SEMESTER)'}
        </div>

        <table className="iqac-table text-[11.5px] mb-5">
          <tbody>
            <tr>
              <td className="w-[28%] font-bold py-2 px-2">Course Code &amp; Name</td>
              <td className="w-[72%] px-2 font-semibold">
                {course.code} — {course.title}
              </td>
            </tr>
            <tr>
              <td className="font-bold py-2 px-2">Year/Semester</td>
              <td className="px-2">{course.yearSem}</td>
            </tr>
          </tbody>
        </table>

        <table className="iqac-table text-[11px]">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[9%] py-1.5">S.NO.</th>
              <th className="w-[20%] py-1.5">REG.NO.</th>
              <th className="w-[41%] py-1.5">NAME OF THE STUDENT</th>
              <th className="w-[30%] py-1.5">REMARKS</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((stu, idx) => (
              <tr key={stu ? stu.id : idx}>
                <td className="text-center py-1.5 font-semibold">{idx + 1}.</td>
                <td className="text-center px-1.5 font-mono text-[10px]">{stu?.regNo || ''}</td>
                <td className="px-2">{stu?.name || ''}</td>
                <td className="px-2 text-[10px]">{stu?.remarks || ''}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <SignatureFooter labels={['Course Faculty', hodLabel(course.department)]} />
      </div>
    </div>
  );
};

// 3. Individual Faculty Timetable — PDF #3
export const TimetablePrintSheet: React.FC<{
  timetable: FacultyTimetable;
}> = ({ timetable }) => {
  const getCellText = (day: string, period: number) => {
    const matches = timetable.slots.filter((s) => s.day === day && s.period === period);
    if (matches.length === 0) return null;
    return matches.map((m, i) => (
      <div key={i} className="leading-tight">
        <div className="font-bold text-[10px]">{m.abbrev || m.code}</div>
        {(m.classLabel || m.room) && (
          <div className="text-[8px]">{[m.classLabel, m.room].filter(Boolean).join(' · ')}</div>
        )}
      </div>
    ));
  };

  const totalHours = timetable.courses.reduce((sum, c) => sum + (Number(c.hours) || 0), 0);

  return (
    <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
      <div className="px-1 py-1 min-h-[calc(297mm-18mm)] flex flex-col">
        <IqacBoxHeader title="INDIVIDUAL FACULTY TIMETABLE" />

        <table className="iqac-table text-[10.5px] mb-3 mt-1">
          <tbody>
            <tr>
              <td className="w-[21%] font-bold py-1 px-1.5">Department</td>
              <td className="w-[3%] text-center font-bold">:</td>
              <td className="w-[33%] px-1.5">{timetable.department}</td>
              <td className="w-[18%] font-bold px-1.5">Academic Year</td>
              <td className="w-[3%] text-center font-bold">:</td>
              <td className="w-[22%] px-1.5">{timetable.academicYear}</td>
            </tr>
            <tr>
              <td className="font-bold py-1 px-1.5">Faculty Name</td>
              <td className="text-center font-bold">:</td>
              <td className="px-1.5 font-semibold">{timetable.facultyName}</td>
              <td className="font-bold px-1.5">Designation</td>
              <td className="text-center font-bold">:</td>
              <td className="px-1.5">{timetable.designation}</td>
            </tr>
            <tr>
              <td className="font-bold py-1 px-1.5">Work Load / Week</td>
              <td className="text-center font-bold">:</td>
              <td className="px-1.5">{timetable.workloadPerWeek || `${totalHours} Hrs`}</td>
              <td className="font-bold px-1.5">W.E.F.</td>
              <td className="text-center font-bold">:</td>
              <td className="px-1.5">{timetable.wef}</td>
            </tr>
            <tr>
              <td className="font-bold py-1 px-1.5">Classes Handled</td>
              <td className="text-center font-bold">:</td>
              <td colSpan={4} className="px-1.5">
                {timetable.classesHandled}
              </td>
            </tr>
          </tbody>
        </table>

        {/* Exact Mon–Sat × 7 Period Grid with Mentor Mentee & Blue Break Strips */}
        <table className="iqac-table text-[9.5px] mb-3 text-center">
          <thead>
            <tr className="iqac-break-cell font-bold">
              <th rowSpan={2} className="w-[12%] py-1">
                Timing /
                <br />
                Day
              </th>
              <th rowSpan={2} className="w-[5.5%] py-1" />
              <th colSpan={10} className="py-1">
                Period
              </th>
            </tr>
            <tr className="iqac-break-cell font-bold">
              <th className="w-[9.5%]">1</th>
              <th className="w-[9.5%]">2</th>
              <th rowSpan={3} className="w-[4.5%] iqac-break-cell" />
              <th className="w-[9.5%]">3</th>
              <th className="w-[9.5%]">4</th>
              <th rowSpan={3} className="w-[4.5%] iqac-break-cell" />
              <th className="w-[9.5%]">5</th>
              <th rowSpan={3} className="w-[4.5%] iqac-break-cell" />
              <th className="w-[9.5%]">6</th>
              <th className="w-[9.5%]">7</th>
            </tr>
            <tr className="iqac-break-cell font-bold text-[8.5px]">
              <th className="py-1.5">Start Time</th>
              <th className="leading-tight">
                09:00
                <br />
                AM
              </th>
              <th>{PERIOD_TIMINGS[0].start}</th>
              <th>{PERIOD_TIMINGS[1].start}</th>
              <th>{PERIOD_TIMINGS[2].start}</th>
              <th>{PERIOD_TIMINGS[3].start}</th>
              <th>{PERIOD_TIMINGS[4].start}</th>
              <th>{PERIOD_TIMINGS[5].start}</th>
              <th>{PERIOD_TIMINGS[6].start}</th>
            </tr>
            <tr className="iqac-break-cell font-bold text-[8.5px]">
              <th className="py-1.5">End Time</th>
              <th className="leading-tight">
                09:10
                <br />
                AM
              </th>
              <th>{PERIOD_TIMINGS[0].end}</th>
              <th>{PERIOD_TIMINGS[1].end}</th>
              <th>{PERIOD_TIMINGS[2].end}</th>
              <th>{PERIOD_TIMINGS[3].end}</th>
              <th>{PERIOD_TIMINGS[4].end}</th>
              <th>{PERIOD_TIMINGS[5].end}</th>
              <th>{PERIOD_TIMINGS[6].end}</th>
            </tr>
          </thead>
          <tbody>
            {DAYS_OF_WEEK.map((day, dIdx) => (
              <tr key={day} className="h-[44px]">
                <td className="font-bold text-[10px]">{day}</td>
                {dIdx === 0 && (
                  <td rowSpan={6} className="iqac-break-cell p-0 align-middle">
                    <span className="iqac-vertical-text text-[9px]">Mentor Mentee Meeting</span>
                  </td>
                )}
                <td className="px-0.5">{getCellText(day, 1)}</td>
                <td className="px-0.5">{getCellText(day, 2)}</td>
                {dIdx === 0 && (
                  <td rowSpan={6} className="iqac-break-cell p-0 align-middle">
                    <span className="iqac-vertical-text text-[8.5px]">
                      MORNING BREAK
                      <br />
                      10:40 AM – 11:00 AM
                    </span>
                  </td>
                )}
                <td className="px-0.5">{getCellText(day, 3)}</td>
                <td className="px-0.5">{getCellText(day, 4)}</td>
                {dIdx === 0 && (
                  <td rowSpan={6} className="iqac-break-cell p-0 align-middle">
                    <span className="iqac-vertical-text text-[8.5px]">
                      LUNCH BREAK
                      <br />
                      12:30 PM – 01:30 PM
                    </span>
                  </td>
                )}
                <td className="px-0.5">{getCellText(day, 5)}</td>
                {dIdx === 0 && (
                  <td rowSpan={6} className="iqac-break-cell p-0 align-middle">
                    <span className="iqac-vertical-text text-[8.5px]">
                      POWER NAP SESSION
                      <br />
                      02:15 PM – 02:30 PM
                    </span>
                  </td>
                )}
                <td className="px-0.5">{getCellText(day, 6)}</td>
                <td className="px-0.5">{getCellText(day, 7)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Course Summary Table */}
        <table className="iqac-table text-[9.5px] mb-1.5">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[6%] py-1">S.No.</th>
              <th className="w-[8%] py-1">Type*</th>
              <th className="w-[10%] py-1">Year/Sem.</th>
              <th className="w-[11%] py-1">Code</th>
              <th className="w-[37%] py-1">Course Title</th>
              <th className="w-[10%] py-1">Abbrev.</th>
              <th className="w-[9%] py-1">Credit</th>
              <th className="w-[9%] py-1">Hours</th>
            </tr>
          </thead>
          <tbody>
            {(timetable.courses.length > 0 ? timetable.courses : [null]).map((c, idx) => (
              <tr key={idx} className="text-center">
                <td className="py-1">{c ? idx + 1 : ''}</td>
                <td>{c?.type || ''}</td>
                <td>{c?.yearSem || ''}</td>
                <td className="font-semibold">{c?.code || ''}</td>
                <td className="text-left px-1.5">{c?.title || ''}</td>
                <td>{c?.abbrev || ''}</td>
                <td>{c?.credit || ''}</td>
                <td className="font-semibold">{c ? c.hours : ''}</td>
              </tr>
            ))}
            <tr className="font-bold">
              <td colSpan={7} className="text-center py-1">
                TOTAL HOURS
              </td>
              <td className="text-center py-1">{totalHours || ''}</td>
            </tr>
          </tbody>
        </table>

        <div className="text-[8.5px] leading-snug mb-2">{COURSE_TYPE_LEGEND}</div>
        <SignatureFooter labels={['Time-Table Co-Ordinator', hodLabel(timetable.department)]} className="pt-12" />
      </div>
    </div>
  );
};

// 4. Course Syllabus — PDF #4 (2 pages with Anna University watermark)
export const SyllabusPrintSheet: React.FC<{
  course: CourseBinder;
  data: SyllabusPayload;
}> = ({ course, data }) => {
  const Watermark = () => (
    <img
      src="/assets/emblems/anna_univ_watermark.png"
      alt=""
      aria-hidden="true"
      className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[110mm] h-auto opacity-30"
      referrerPolicy="no-referrer"
    />
  );

  return (
    <>
      <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
        <div className="iqac-double-frame overflow-hidden">
          <Watermark />
          <div className="relative z-10 flex flex-col flex-1">
            <IqacBoxHeader title="COURSE SYLLABUS" />
            <DeptBanner department={course.department} className="text-center font-bold text-[13px] my-2" />

            <table className="iqac-table text-[11px] mb-2">
              <tbody>
                <tr className="font-bold text-center">
                  <td rowSpan={2} className="w-[14%] px-1.5">
                    {course.code}
                  </td>
                  <td rowSpan={2} className="w-[66%] px-2 text-left uppercase">
                    {course.title}
                  </td>
                  <td className="w-[5%] py-0.5">L</td>
                  <td className="w-[5%] py-0.5">T</td>
                  <td className="w-[5%] py-0.5">P</td>
                  <td className="w-[5%] py-0.5">C</td>
                </tr>
                <tr className="font-bold text-center">
                  <td className="py-0.5">{data.l}</td>
                  <td className="py-0.5">{data.t}</td>
                  <td className="py-0.5">{data.p}</td>
                  <td className="py-0.5">{data.c}</td>
                </tr>
              </tbody>
            </table>

            <table className="iqac-table text-[10.5px] flex-1">
              <tbody>
                <tr>
                  <td className="align-top p-2 min-h-[60px]">
                    <div className="font-bold mb-1">COURSE OBJECTIVE:</div>
                    <div className="whitespace-pre-wrap leading-snug">{data.objective}</div>
                  </td>
                </tr>
                {data.units.map((u) => (
                  <tr key={u.unit}>
                    <td className="align-top p-2 min-h-[75px]">
                      <div className="flex justify-between font-bold mb-0.5">
                        <span>
                          {u.unit}
                          {u.title ? `: ${u.title}` : ''}
                        </span>
                        <span>{u.hours ? `${u.hours} Hrs` : ''}</span>
                      </div>
                      <div className="whitespace-pre-wrap leading-snug text-[10px]">{u.content}</div>
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="align-top p-2 min-h-[75px]">
                    <div className="font-bold mb-1">COURSE OUTCOMES:</div>
                    <div className="whitespace-pre-wrap leading-snug text-[10px]">{data.outcomes}</div>
                  </td>
                </tr>
                <tr>
                  <td className="align-top p-2 min-h-[68px]">
                    <div className="font-bold mb-1">TEXT BOOKS:</div>
                    <div className="whitespace-pre-wrap leading-snug text-[10px]">{data.textBooks}</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Page 2: References & Total Hours */}
      <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
        <div className="iqac-double-frame overflow-hidden">
          <Watermark />
          <div className="relative z-10 flex flex-col flex-1">
            <table className="iqac-table text-[10.5px] mb-12">
              <tbody>
                <tr>
                  <td className="align-top p-3 min-h-[140px]">
                    <div className="font-bold mb-1">REFERENCES:</div>
                    <div className="whitespace-pre-wrap leading-snug text-[10px] min-h-[110px]">
                      {data.references}
                    </div>
                  </td>
                </tr>
                <tr>
                  <td className="text-right font-bold px-3 py-2">
                    TOTAL HOURS: {data.totalHours || '45'}
                  </td>
                </tr>
              </tbody>
            </table>

            <SignatureFooter labels={['Course Faculty', hodLabel(course.department)]} className="mt-16 mb-auto" />
          </div>
        </div>
      </div>
    </>
  );
};

// 5. Course Plan – Theory (Lesson Plan) — PDF #5 (3 A4 Landscape pages)
export const LessonPlanPrintSheet: React.FC<{
  course: CourseBinder;
  data: LessonPlanPayload;
}> = ({ course, data }) => {
  const unitGroups: Array<'UNIT-I' | 'UNIT-II' | 'UNIT-III' | 'UNIT-IV' | 'UNIT-V'> = [
    'UNIT-I',
    'UNIT-II',
    'UNIT-III',
    'UNIT-IV',
    'UNIT-V',
  ];

  return (
    <>
      {/* Page 1: Header + COs + CO-PO/PSO Matrix */}
      <div className="iqac-paper iqac-sheet-landscape iqac-page-break">
        <div className="iqac-double-frame-landscape">
          <IqacBoxHeader title="COURSE PLAN – THEORY COURSE (T)" compact />

          <table className="iqac-table text-[10.5px] mb-3 mt-1">
            <tbody>
              <tr>
                <td rowSpan={2} className="w-[21%] font-bold text-center px-2">
                  Name of the Faculty,
                  <br />
                  Designation &amp; Dept.
                </td>
                <td rowSpan={2} className="w-[31%] px-2 font-semibold">
                  {[course.facultyName, course.designation, course.department].filter(Boolean).join(', ')}
                </td>
                <td className="w-[23%] font-bold text-center px-2">
                  Programme &amp; Department of
                  <br />
                  the Students
                </td>
                <td className="w-[25%] px-2">{course.studentDepartment || course.department}</td>
              </tr>
              <tr>
                <td className="font-bold text-center py-1 px-2">Academic Year, Semester</td>
                <td className="px-2">
                  {[course.academicYear, course.yearSem].filter(Boolean).join(' / ')}
                </td>
              </tr>
              <tr>
                <td className="font-bold text-center py-1.5 px-2">Course Code &amp; Name</td>
                <td className="px-2 font-semibold">
                  {course.code} — {course.title}
                </td>
                <td className="font-bold text-center py-1.5 px-2">Lecture Hall No.</td>
                <td className="px-2">{course.lectureHall}</td>
              </tr>
            </tbody>
          </table>

          <div className="font-bold text-[11px] mb-1">1. COURSE OUTCOMES</div>
          <table className="iqac-table text-[10px]">
            <thead>
              <tr>
                <th colSpan={2} className="text-left px-2 py-1 w-[82%] font-normal">
                  On completion of the course, the students will be able to
                </th>
                <th className="w-[18%] py-1 text-center font-bold">BT Level</th>
              </tr>
            </thead>
            <tbody>
              {data.outcomes.map((co) => (
                <tr key={co.code}>
                  <td className="w-[7%] text-center font-bold py-1.5">{co.code}</td>
                  <td className="px-2 py-1.5">{co.statement}</td>
                  <td className="text-center font-semibold">{co.btLevel}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <table className="iqac-table text-[9.5px] border-t-0 text-center">
            <thead>
              <tr>
                <th colSpan={15} className="py-1 font-bold">
                  Mapping of COs with POs and PSOs
                </th>
              </tr>
              <tr>
                <th className="w-[10%] py-1 leading-tight">
                  COs /
                  <br />
                  POs &amp; PSOs
                </th>
                {PO_PSO_HEADERS.map((h) => (
                  <th key={h} className="py-1">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.outcomes.map((co) => (
                <tr key={co.code}>
                  <td className="font-bold py-1.5">{co.code}</td>
                  {PO_PSO_HEADERS.map((h) => (
                    <td key={h} className="py-1.5 font-semibold">
                      {co.poMap?.[h] || ''}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td colSpan={15} className="text-left px-2 py-1 text-[9.5px]">
                  1 – Slight, 2 – Moderate, 3 – Substantial
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Page 2: Course Plan Unit I–V */}
      <div className="iqac-paper iqac-sheet-landscape iqac-page-break">
        <div className="iqac-double-frame-landscape">
          <div className="font-bold text-[11px] mb-1.5">
            2. COURSE PLAN — <span className="font-normal">{course.code} {course.title}</span>
          </div>
          <table className="iqac-table text-[9.2px]">
            <thead>
              <tr className="text-center font-bold">
                <th rowSpan={2} className="w-[4.5%] py-1">
                  S.No.
                </th>
                <th rowSpan={2} className="w-[29%] py-1">
                  Topic
                </th>
                <th rowSpan={2} className="w-[30%] py-1">
                  Intended Learning Outcomes (ILOs)
                </th>
                <th rowSpan={2} className="w-[7%] py-1">
                  CO(s)
                  <br />
                  Mapped
                </th>
                <th rowSpan={2} className="w-[5.5%] py-1">
                  BT
                  <br />
                  Level
                </th>
                <th colSpan={2} className="w-[12%] py-0.5">
                  Planned
                </th>
                <th colSpan={2} className="w-[12%] py-0.5">
                  Actual
                </th>
              </tr>
              <tr className="text-center font-bold">
                <th className="py-0.5">Date</th>
                <th className="py-0.5">Period</th>
                <th className="py-0.5">Date</th>
                <th className="py-0.5">Period</th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                let running = 0;
                return unitGroups.map((unit) => {
                  const unitRows = data.rows.filter((r) => r.unit === unit);
                  return (
                    <React.Fragment key={unit}>
                      <tr>
                        <td colSpan={9} className="text-center font-bold bg-slate-50 py-1 text-[10px]">
                          {unit}
                        </td>
                      </tr>
                      {(unitRows.length > 0 ? unitRows : [null]).map((row, idx) => {
                        if (row) running += 1;
                        return (
                          <tr key={row ? row.id : `${unit}-empty-${idx}`}>
                            <td className="text-center py-1">{row ? running : ''}</td>
                            <td className="px-1.5 py-1">{row?.topic || ''}</td>
                            <td className="px-1.5 py-1">{row?.ilo || ''}</td>
                            <td className="text-center">{row?.coMapped || ''}</td>
                            <td className="text-center">{row?.btLevel || ''}</td>
                            <td className="text-center font-mono text-[8.5px]">{row?.plannedDate || ''}</td>
                            <td className="text-center text-[8.5px]">{row?.plannedPeriod || ''}</td>
                            <td className="text-center font-mono text-[8.5px]">{row?.actualDate || ''}</td>
                            <td className="text-center text-[8.5px]">{row?.actualPeriod || ''}</td>
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  );
                });
              })()}
            </tbody>
          </table>

          <SignatureFooter labels={['Course Faculty Signature', hodLabel(course.department)]} className="pt-8" />
        </div>
      </div>

      {/* Page 3: TL Methodology & Assessment Items */}
      <div className="iqac-paper iqac-sheet-landscape iqac-page-break">
        <div className="iqac-double-frame-landscape">
          <div className="font-bold text-[11px] mb-1">3. Teaching Learning Methodology</div>
          <table className="iqac-table text-[9.5px] mb-1.5">
            <thead>
              <tr className="text-center font-bold">
                <th rowSpan={2} className="w-[5%]">
                  S.No.
                </th>
                <th rowSpan={2} className="w-[9%]">
                  Course
                  <br />
                  Outcomes
                </th>
                <th rowSpan={2} className="w-[29%]">
                  Session Outcome
                </th>
                <th rowSpan={2} className="w-[12%]">
                  Learning
                  <br />
                  Space
                </th>
                <th rowSpan={2} className="w-[18%]">
                  * TL Methodology
                  <br />
                  (Min. one Methodology / CO)
                </th>
                <th className="w-[11%] py-0.5">Planned</th>
                <th colSpan={2} className="w-[16%] py-0.5">
                  Actual
                </th>
              </tr>
              <tr className="text-center font-bold">
                <th className="py-0.5">Month &amp; Week</th>
                <th className="py-0.5">Date</th>
                <th className="py-0.5">Period/Duration</th>
              </tr>
            </thead>
            <tbody>
              {data.methodologies.map((m, idx) => (
                <tr key={m.id}>
                  <td className="text-center py-1.5">{idx + 1}</td>
                  <td className="text-center font-bold">{m.co}</td>
                  <td className="px-1.5">{m.sessionOutcome}</td>
                  <td className="text-center">{m.learningSpace}</td>
                  <td className="px-1.5">{m.methodology}</td>
                  <td className="text-center">{m.plannedMonthWeek}</td>
                  <td className="text-center font-mono text-[8.5px]">{m.actualDate}</td>
                  <td className="text-center">{m.periodDuration}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-[9px] mb-4">
            <strong>*Methods:</strong> Industrial Expert Lecture, ICT usage, Field Visit, Guest Lecture, Tutorial,
            Online Quiz, Hands-on training, Activity based learning, Assignment, Seminar, Mini projects, etc.,
          </div>

          <div className="font-bold text-[11px] mb-1">4. Assessment Items</div>
          <table className="iqac-table text-[9px] text-center">
            <thead>
              <tr className="font-bold">
                <th colSpan={5} className="py-1">
                  Mark Split up
                </th>
                <th colSpan={5} className="py-1">
                  CO Distribution (%)
                </th>
                <th colSpan={6} className="py-1">
                  Cognitive Process K Levels Distribution in Percentage
                </th>
                <th className="py-1">Proposed Date of Assessment</th>
              </tr>
              <tr className="font-bold">
                <th className="w-[14%] py-1">Sections/ Tests</th>
                <th>Part A</th>
                <th>Part B</th>
                <th>Part C</th>
                <th>Total Marks</th>
                <th>CO1</th>
                <th>CO2</th>
                <th>CO3</th>
                <th>CO4</th>
                <th>CO5</th>
                <th>K1</th>
                <th>K2</th>
                <th>K3</th>
                <th>K4</th>
                <th>K5</th>
                <th>K6</th>
                <th className="w-[12%]" />
              </tr>
            </thead>
            <tbody>
              {data.assessments.map((a, idx) => (
                <tr key={idx}>
                  <td className="font-bold py-1.5 px-1">{a.label}</td>
                  <td>{a.partA}</td>
                  <td>{a.partB}</td>
                  <td>{a.partC}</td>
                  <td className="font-bold">{a.totalMarks}</td>
                  <td>{a.co1}</td>
                  <td>{a.co2}</td>
                  <td>{a.co3}</td>
                  <td>{a.co4}</td>
                  <td>{a.co5}</td>
                  <td>{a.k1}</td>
                  <td>{a.k2}</td>
                  <td>{a.k3}</td>
                  <td>{a.k4}</td>
                  <td>{a.k5}</td>
                  <td>{a.k6}</td>
                  <td className="font-mono text-[8.5px]">{a.proposedDate}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <SignatureFooter
            labels={['Course Faculty', 'Course Coordinator', hodLabel(course.department)]}
            className="pt-10"
          />
        </div>
      </div>
    </>
  );
};

// Shared Student Name & Signature box for Feedback sheets (PDF #6 & #7)
const FeedbackStudentSignBlock: React.FC<{
  studentName?: string;
  studentRegNo?: string;
  studentDate?: string;
  rowCount?: number;
}> = ({ studentName, studentRegNo, studentDate, rowCount }) => {
  const { templateConfig } = useIqacConfig();
  if (!templateConfig.feedbackShowStudentSign) return null;
  const count = Math.max(1, Math.min(8, Number(rowCount || templateConfig.feedbackStudentSignRows || 1)));
  return (
    <div className="mt-4">
      <div className="text-[10.5px] font-bold mb-1">Student Acknowledgement &amp; Signature</div>
      <table className="iqac-table text-[10px]">
        <thead>
          <tr className="font-bold text-center">
            <th className="w-[8%] py-1">S.No.</th>
            <th className="w-[32%] py-1">Student Name</th>
            <th className="w-[22%] py-1">Register Number</th>
            <th className="w-[23%] py-1">Student Signature</th>
            <th className="w-[15%] py-1">Date</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: count }, (_, idx) => (
            <tr key={idx}>
              <td className="text-center py-2.5">{idx + 1}.</td>
              <td className="px-2 py-2.5 font-semibold">{idx === 0 ? studentName || '' : ''}</td>
              <td className="px-2 py-2.5 text-center font-mono">{idx === 0 ? studentRegNo || '' : ''}</td>
              <td className="px-2 py-2.5" style={{ height: '30px' }} />
              <td className="px-2 py-2.5 text-center font-mono">{idx === 0 ? studentDate || '' : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

// 6. Course Feedback — PDF #6
export const CourseFeedbackPrintSheet: React.FC<{
  course: CourseBinder;
  data: CourseFeedbackPayload;
  studentsCount: number;
}> = ({ course, data, studentsCount }) => (
  <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
    <div className="iqac-double-frame">
      <IqacBoxHeader title="COURSE FEEDBACK" />
      <table className="w-full text-[11px] mb-3 mt-1.5">
        <tbody>
          {[
            ['Academic Year / Sem', `${course.academicYear} / ${course.yearSem}`],
            ['Degree / Branch', data.degreeBranch],
            ['Year / Section', course.yearSem],
            ['Course Code & Name', `${course.code} — ${course.title}`],
            ['Group Code', course.groupCode],
            ['Name of the Course Faculty', course.facultyName],
            ['Strength of the Group Code', studentsCount ? String(studentsCount) : ''],
          ].map(([label, val]) => (
            <tr key={label}>
              <td className="w-[38%] py-0.5">{label}</td>
              <td className="w-[4%] text-center">:</td>
              <td className="w-[58%] font-semibold">{val}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="iqac-table text-[10.5px]">
        <thead>
          <tr className="font-bold text-center">
            <th className="w-[8%] py-1.5">S.No.</th>
            <th className="w-[47%] py-1.5">Questions</th>
            <th className="w-[10%] py-1.5">
              Excellent
              <br />
              (5)
            </th>
            <th className="w-[10%] py-1.5">
              Very
              <br />
              Good (4)
            </th>
            <th className="w-[9%] py-1.5">
              Good
              <br />
              (3)
            </th>
            <th className="w-[8%] py-1.5">
              Fair
              <br />
              (2)
            </th>
            <th className="w-[8%] py-1.5">
              Poor
              <br />
              (1)
            </th>
          </tr>
        </thead>
        <tbody>
          {COURSE_FEEDBACK_QUESTIONS.map((q, idx) => {
            const row = data.rows[idx] || { excellent: '', veryGood: '', good: '', fair: '', poor: '' };
            return (
              <tr key={idx}>
                <td className="text-center py-2">{idx + 1}.</td>
                <td className="px-2 py-2">{q}</td>
                <td className="text-center font-semibold">{row.excellent}</td>
                <td className="text-center font-semibold">{row.veryGood}</td>
                <td className="text-center font-semibold">{row.good}</td>
                <td className="text-center font-semibold">{row.fair}</td>
                <td className="text-center font-semibold">{row.poor}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <FeedbackStudentSignBlock
        studentName={data.studentName}
        studentRegNo={data.studentRegNo}
        studentDate={data.studentDate}
        rowCount={data.studentSignRows}
      />

      <SignatureFooter labels={['Course Faculty', hodLabel(course.department)]} className="mt-8 mb-auto" />
    </div>
  </div>
);

// 7. Faculty Feedback by Students — PDF #7
export const FacultyFeedbackPrintSheet: React.FC<{
  course: CourseBinder;
  data: FacultyFeedbackPayload;
  studentsCount: number;
}> = ({ course, data, studentsCount }) => (
  <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
    <div className="iqac-double-frame">
      <IqacBoxHeader title="STUDENTS FEEDBACK FORM" />
      <table className="w-full text-[10.8px] mb-2 mt-1">
        <tbody>
          {[
            ['Academic Year / Sem', `${course.academicYear} / ${course.yearSem}`],
            ['Degree / Branch', data.degreeBranch],
            ['Year / Section', course.yearSem],
            ['Course Code & Name', `${course.code} — ${course.title}`],
            ['Group Code', course.groupCode],
            ['Name of the Course Faculty', course.facultyName],
            ['Feedback Number', data.feedbackNumber],
            ['Strength of the Group Code', studentsCount ? String(studentsCount) : ''],
          ].map(([label, val]) => (
            <tr key={label}>
              <td className="w-[38%] py-[1.5px]">{label}</td>
              <td className="w-[4%] text-center">:</td>
              <td className="w-[58%] font-semibold">{val}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="iqac-table text-[9.9px]">
        <thead>
          <tr className="font-bold text-center">
            <th className="w-[8%] py-1">S.No.</th>
            <th className="w-[47%] py-1">Questions</th>
            <th className="w-[10%] py-1">
              Excellent
              <br />
              (5)
            </th>
            <th className="w-[10%] py-1">
              Very
              <br />
              Good
              <br />
              (4)
            </th>
            <th className="w-[9%] py-1">
              Good
              <br />
              (3)
            </th>
            <th className="w-[8%] py-1">
              Fair
              <br />
              (2)
            </th>
            <th className="w-[8%] py-1">
              Poor
              <br />
              (1)
            </th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={7} className="px-2 py-1 font-semibold">
              The faculty’s
            </td>
          </tr>
          {FACULTY_FEEDBACK_QUESTIONS.map((q, idx) => {
            const row = data.rows[idx] || { excellent: '', veryGood: '', good: '', fair: '', poor: '' };
            return (
              <tr key={idx}>
                <td className="text-center py-1.5">{idx + 1}.</td>
                <td className="px-2 py-1.5">{q}</td>
                <td className="text-center font-semibold">{row.excellent}</td>
                <td className="text-center font-semibold">{row.veryGood}</td>
                <td className="text-center font-semibold">{row.good}</td>
                <td className="text-center font-semibold">{row.fair}</td>
                <td className="text-center font-semibold">{row.poor}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <FeedbackStudentSignBlock
        studentName={data.studentName}
        studentRegNo={data.studentRegNo}
        studentDate={data.studentDate}
        rowCount={data.studentSignRows}
      />

      <SignatureFooter labels={['Course Faculty', hodLabel(course.department)]} className="mt-7 mb-auto" />
    </div>
  </div>
);

// 8. Minutes of Course Committee Meeting — PDF #8
export const CommitteeMeetingPrintSheet: React.FC<{
  course: CourseBinder;
  data: CommitteeMinutesPayload;
}> = ({ course, data }) => (
  <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
    <div className="iqac-double-frame">
      <IqacBoxHeader title="MINUTES OF COURSE COMMITTEE MEETING" />

      <table className="iqac-table text-[11px] mb-2 mt-2">
        <tbody>
          <tr>
            <td className="w-[30%] font-bold py-1.5 px-2">Course Code &amp; Title</td>
            <td className="w-[70%] px-2 font-semibold">
              {course.code} — {course.title}
            </td>
          </tr>
          <tr>
            <td className="font-bold py-1.5 px-2">Date &amp; Time</td>
            <td className="px-2">{data.dateTime}</td>
          </tr>
        </tbody>
      </table>

      <div className="font-bold text-[11px] mb-1 ml-6">Members Present</div>
      <table className="iqac-table text-[10.5px] mb-3">
        <thead>
          <tr className="font-bold text-center">
            <th className="w-[9%] py-1">S.No.</th>
            <th className="w-[30%] py-1">Name of the Class</th>
            <th className="w-[61%] py-1">Name of the Course Faculty &amp; Designation</th>
          </tr>
        </thead>
        <tbody>
          {data.members.map((m, idx) => (
            <tr key={idx}>
              <td className="text-center py-1">{idx + 1}.</td>
              <td className="px-2">{m.className}</td>
              <td className="px-2">{m.facultyDesignation}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="iqac-table text-[10px]">
        <thead>
          <tr className="font-bold text-center">
            <th className="w-[7%] py-1.5">S.No.</th>
            <th className="w-[35%] py-1.5">Agenda for Discussion</th>
            <th className="w-[46%] py-1.5">Minutes</th>
            <th className="w-[12%] py-1.5">
              Target
              <br />
              Date
            </th>
          </tr>
        </thead>
        <tbody>
          {COMMITTEE_AGENDA_ITEMS.map((item, idx) => {
            const row = data.agenda[idx] || { minutes: '', targetDate: '' };
            if (idx === 2) {
              return (
                <React.Fragment key={idx}>
                  <tr>
                    <td rowSpan={2} className="text-center">
                      3
                    </td>
                    <td rowSpan={2} className="px-1.5">
                      {item}
                    </td>
                    <td className="p-0">
                      <div className="flex">
                        <span className="w-[24%] border-r border-black px-1.5 py-2">Lecture</span>
                        <span className="flex-1 px-1.5 py-2">{row.lectureNote || row.minutes}</span>
                      </div>
                    </td>
                    <td rowSpan={2} className="text-center px-1">
                      {row.targetDate}
                    </td>
                  </tr>
                  <tr>
                    <td className="p-0">
                      <div className="flex">
                        <span className="w-[24%] border-r border-black px-1.5 py-2">Tutorial</span>
                        <span className="flex-1 px-1.5 py-2">{row.tutorialNote || ''}</span>
                      </div>
                    </td>
                  </tr>
                </React.Fragment>
              );
            }
            return (
              <tr key={idx}>
                <td className="text-center py-2.5">{idx + 1}</td>
                <td className="px-1.5 py-2.5">{item}</td>
                <td className="px-1.5 py-2.5 whitespace-pre-wrap">{row.minutes}</td>
                <td className="text-center px-1">{row.targetDate}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <SignatureFooter labels={['Course Faculty', hodLabel(course.department)]} className="pt-10" />
    </div>
  </div>
);

// 10. CIAT Retest Attendance Sheet + Slow Learners Name List — PDF #10 (2 pages)
export const RetestSlowLearnersPrintSheet: React.FC<{
  course: CourseBinder;
  data: RetestSlowLearnersPayload;
  students: StudentRecord[];
}> = ({ course, data, students }) => {
  const retestStudents = students.filter((s) => s.retestAttended);
  const retestRows = retestStudents.length > 0 ? retestStudents : Array.from({ length: 6 }, () => null);
  const slowStudents = students.filter((s) => s.isSlowLearner);
  const slowRows = slowStudents.length > 0 ? slowStudents : Array.from({ length: 6 }, () => null);

  return (
    <>
      <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
        <div className="iqac-double-frame">
          <IqacBoxHeader title="" />
          <DeptBanner department={course.department} className="text-center font-bold text-[13px] mt-4 mb-3" />
          <div className="text-center font-bold text-[12px] underline underline-offset-2 mb-2">
            {data.retestTitle || 'CONTINUOUS INTERNAL ASSESSMENT RETEST'}
          </div>
          <div className="text-center font-bold text-[12px] underline underline-offset-2 mb-5">
            ATTENDANCE SHEET
          </div>

          <table className="iqac-table text-[11px] mb-6">
            <tbody>
              <tr>
                <td className="w-[28%] font-bold py-2 px-2">Course Code &amp; Name</td>
                <td className="w-[72%] px-2 font-semibold">
                  {course.code} — {course.title}
                </td>
              </tr>
              <tr>
                <td className="font-bold py-2 px-2">Year/Semester</td>
                <td className="px-2">
                  {course.yearSem}
                  {data.retestDate ? `  |  Date: ${data.retestDate}` : ''}
                </td>
              </tr>
            </tbody>
          </table>

          <table className="iqac-table text-[11px]">
            <thead>
              <tr className="font-bold text-center">
                <th className="w-[10%] py-1.5">S.NO.</th>
                <th className="w-[22%] py-1.5">REG.NO.</th>
                <th className="w-[46%] py-1.5">STUDENT NAME</th>
                <th className="w-[22%] py-1.5">SIGNATURE</th>
              </tr>
            </thead>
            <tbody>
              {retestRows.map((s, idx) => (
                <tr key={s ? s.id : idx} className="h-[34px]">
                  <td className="text-center">{s ? idx + 1 : ''}</td>
                  <td className="text-center font-mono text-[10px]">{s?.regNo || ''}</td>
                  <td className="px-2">{s?.name || ''}</td>
                  <td />
                </tr>
              ))}
            </tbody>
          </table>

          <SignatureFooter labels={['Course Faculty', hodLabel(course.department)]} className="mt-16 mb-auto" />
        </div>
      </div>

      <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
        <div className="iqac-double-frame">
          <IqacBoxHeader title="" />
          <DeptBanner department={course.department} className="text-center font-bold text-[13px] mt-4 mb-3" />
          <div className="text-center font-bold text-[12px] underline underline-offset-2 mb-2">
            {data.academicBanner || `ACADEMIC YEAR ${course.academicYear}`}
          </div>
          <div className="text-center font-bold text-[12px] mb-5">SLOW LEARNERS NAME LIST</div>

          <table className="iqac-table text-[11px] mb-6">
            <tbody>
              <tr>
                <td className="w-[28%] font-bold py-2 px-2">Course Code &amp; Name</td>
                <td className="w-[72%] px-2 font-semibold">
                  {course.code} — {course.title}
                </td>
              </tr>
              <tr>
                <td className="font-bold py-2 px-2">Year/Semester</td>
                <td className="px-2">{course.yearSem}</td>
              </tr>
            </tbody>
          </table>

          <table className="iqac-table text-[10.5px]">
            <thead>
              <tr className="font-bold text-center">
                <th className="w-[8%] py-1.5">S.NO.</th>
                <th className="w-[18%] py-1.5">REG.NO.</th>
                <th className="w-[33%] py-1.5">STUDENT NAME</th>
                <th className="w-[21%] py-1.5">Day Scholar/ Hosteller</th>
                <th className="w-[20%] py-1.5">REMARKS</th>
              </tr>
            </thead>
            <tbody>
              {slowRows.map((s, idx) => (
                <tr key={s ? s.id : idx} className="h-[34px]">
                  <td className="text-center font-semibold">{idx + 1}.</td>
                  <td className="text-center font-mono text-[10px]">{s?.regNo || ''}</td>
                  <td className="px-2">{s?.name || ''}</td>
                  <td className="text-center">{s?.residence || ''}</td>
                  <td className="px-1.5 text-[10px]">{s?.remarks || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <SignatureFooter labels={['Course Faculty', hodLabel(course.department)]} className="mt-16 mb-auto" />
        </div>
      </div>
    </>
  );
};

// 11. Assignment Question Paper — PDF #11
export const AssignmentQpPrintSheet: React.FC<{
  course: CourseBinder;
  data: AssignmentQpPayload;
}> = ({ course, data }) => {
  return (
    <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
      <div className="iqac-double-frame">
        <IqacBoxHeader title="ASSIGNMENT QUESTION PAPER" />
        <DeptBanner department={course.department} className="text-center font-bold text-[13px] my-4" />

        <table className="iqac-table text-[11px] mb-5">
          <tbody>
            <tr>
              <td colSpan={6} className="text-center font-bold py-1">
                ASSIGNMENT
              </td>
            </tr>
            <tr>
              <td className="w-[18%] font-bold px-2 py-1.5">Date of Issue</td>
              <td className="w-[18%] text-center">{data.dateOfIssue}</td>
              <td className="w-[20%] font-bold px-2 text-center">Maximum Marks</td>
              <td className="w-[10%] text-center font-bold">{data.maxMarks}</td>
              <td className="w-[20%] font-bold px-2">Date of Submission</td>
              <td className="w-[14%] text-center">{data.dateOfSubmission}</td>
            </tr>
            <tr>
              <td className="font-bold px-2 py-1.5">Course Code</td>
              <td className="text-center font-semibold">{course.code}</td>
              <td className="font-bold px-2 text-center">Course Name</td>
              <td colSpan={3} className="px-2 font-semibold">
                {course.title}
              </td>
            </tr>
            <tr>
              <td className="font-bold px-2 py-1.5">Year/Semester</td>
              <td className="text-center">{course.yearSem}</td>
              <td className="font-bold px-2 text-center">Academic Year</td>
              <td colSpan={3} className="px-2">
                {course.academicYear}
              </td>
            </tr>
          </tbody>
        </table>

        <table className="iqac-table text-[11px]">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[8%] py-1.5">Q.No.</th>
              <th className="w-[69%] py-1.5">Question</th>
              <th className="w-[10%] py-1.5">CO</th>
              <th className="w-[13%] py-1.5">BL LEVEL</th>
            </tr>
          </thead>
          <tbody>
            {data.questions.map((q) => (
              <tr key={q.qNo}>
                <td className="text-center font-bold py-3">{q.qNo}.</td>
                <td className="px-2 py-3 whitespace-pre-wrap">{q.question}</td>
                <td className="text-center font-semibold">{q.co}</td>
                <td className="text-center font-semibold">{q.blLevel}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <SignatureFooter labels={['Name and Signature of the Faculty', hodLabel(course.department)]} className="mt-20 mb-auto" />
      </div>
    </div>
  );
};

// 12. Assignment Evaluation Sheet — PDF #12
export const AssignmentEvalPrintSheet: React.FC<{
  course: CourseBinder;
  assignment: AssignmentQpPayload;
  student: StudentRecord | null;
}> = ({ course, assignment, student }) => {
  const cVal = student ? Number(student.assignmentContent) || 0 : null;
  const pVal = student ? Number(student.assignmentPresentation) || 0 : null;
  const tVal = student ? Number(student.assignmentTimeliness) || 0 : null;
  const total = cVal !== null && pVal !== null && tVal !== null ? cVal + pVal + tVal : null;

  return (
    <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
      <div className="iqac-double-frame">
        <IqacBoxHeader title="ASSIGNMENT EVALUATION SHEET" />
        <DeptBanner department={course.department} className="text-center font-bold text-[13px] my-3" />

        <div className="text-[12px] font-bold space-y-2 mb-3 px-1">
          <div>
            Name of the Student: <span className="font-normal underline ml-1">{student?.name || '______________________________'}</span>
          </div>
          <div>
            Student Register Number: <span className="font-mono font-normal underline ml-1">{student?.regNo || '_______________________'}</span>
          </div>
        </div>

        <table className="iqac-table text-[10.8px] mb-4">
          <tbody>
            <tr>
              <td colSpan={6} className="text-center font-bold py-1">
                ASSIGNMENT
              </td>
            </tr>
            <tr>
              <td className="w-[18%] font-bold px-2 py-1">Date of Issue</td>
              <td className="w-[18%] text-center">{assignment.dateOfIssue}</td>
              <td className="w-[20%] font-bold px-2 text-center">Maximum Marks</td>
              <td className="w-[10%] text-center font-bold">{assignment.maxMarks}</td>
              <td className="w-[20%] font-bold px-2">Date of Submission</td>
              <td className="w-[14%] text-center">{assignment.dateOfSubmission}</td>
            </tr>
            <tr>
              <td className="font-bold px-2 py-1">Course Code</td>
              <td className="text-center font-semibold">{course.code}</td>
              <td className="font-bold px-2 text-center">Course Name</td>
              <td colSpan={3} className="px-2 font-semibold">
                {course.title}
              </td>
            </tr>
            <tr>
              <td className="font-bold px-2 py-1">Year/Semester</td>
              <td className="text-center">{course.yearSem}</td>
              <td className="font-bold px-2 text-center">Academic Year</td>
              <td colSpan={3} className="px-2">
                {course.academicYear}
              </td>
            </tr>
          </tbody>
        </table>

        <table className="iqac-table text-[10.5px] mb-6">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[8%] py-1.5">Q.No.</th>
              <th className="w-[69%] py-1.5">Question</th>
              <th className="w-[10%] py-1.5">CO</th>
              <th className="w-[13%] py-1.5">BL LEVEL</th>
            </tr>
          </thead>
          <tbody>
            {assignment.questions.map((q) => (
              <tr key={q.qNo}>
                <td className="text-center font-bold py-2.5">{q.qNo}.</td>
                <td className="px-2 py-2.5 whitespace-pre-wrap">{q.question}</td>
                <td className="text-center font-semibold">{q.co}</td>
                <td className="text-center font-semibold">{q.blLevel}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-center font-bold text-[12px] mb-2">Allocation of Marks</div>
        <table className="iqac-table text-[11px] mb-6">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[40%] py-1.5 text-left px-3">Rubrics</th>
              <th className="w-[30%] py-1.5">Marks Allotted</th>
              <th className="w-[30%] py-1.5">Marks Awarded</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="font-bold px-3 py-2">Content Quality</td>
              <td className="text-center font-bold">20</td>
              <td className="text-center font-semibold">{cVal !== null ? cVal : ''}</td>
            </tr>
            <tr>
              <td className="font-bold px-3 py-2">Presentation Quality</td>
              <td className="text-center font-bold">10</td>
              <td className="text-center font-semibold">{pVal !== null ? pVal : ''}</td>
            </tr>
            <tr>
              <td className="font-bold px-3 py-2">Time Submission</td>
              <td className="text-center font-bold">10</td>
              <td className="text-center font-semibold">{tVal !== null ? tVal : ''}</td>
            </tr>
            <tr className="font-bold">
              <td className="px-3 py-2">Total Marks</td>
              <td className="text-center">40</td>
              <td className="text-center">{total !== null ? total : ''}</td>
            </tr>
          </tbody>
        </table>

        <SignatureFooter labels={['Name and Signature of the Faculty', hodLabel(course.department)]} className="mt-10 mb-auto" />
      </div>
    </div>
  );
};

// 13 & 14. Branded Answer Key Sheet (Assignment / CIAT) — PDF #13 & #14
export const AnswerKeyPrintSheet: React.FC<{
  course: CourseBinder;
  data: AnswerKeyPayload;
  fallbackTitle: string;
}> = ({ course, data, fallbackTitle }) => (
  <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
    <div className="px-2 py-1 min-h-[calc(297mm-18mm)] flex flex-col">
      <IqacBoxHeader title={data.title || fallbackTitle} />
      <div className="text-[11px] font-bold mb-3 pb-1 border-b border-black flex justify-between">
        <span>
          {course.code} — {course.title}
        </span>
        <span>
          {course.yearSem} | {course.academicYear}
        </span>
      </div>
      <div className="flex-1 text-[11px] whitespace-pre-wrap leading-relaxed px-1">
        {data.content}
      </div>
      {data.notes && (
        <div className="mt-4 pt-2 border-t border-black text-[10px]">
          <strong>Evaluation Notes:</strong> {data.notes}
        </div>
      )}
      <SignatureFooter labels={['Course Faculty', hodLabel(course.department)]} className="pt-8" />
    </div>
  </div>
);

// 15. CIAT Question Paper — PDF #15
export const CiatQpPrintSheet: React.FC<{
  course: CourseBinder;
  data: CiatQpPayload;
}> = ({ course, data }) => (
  <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
    <div className="px-2 py-2 min-h-[calc(297mm-18mm)] flex flex-col">
      <IqacCiatHeader department={course.department} academicYear={data.academicYearLabel || course.academicYear} />

      <table className="iqac-table text-[10.8px] border-t-0">
        <tbody>
          <tr>
            <td className="w-[24%] font-bold px-2 py-1">Course Code &amp; Title</td>
            <td className="w-[3%] text-center font-bold">:</td>
            <td colSpan={3} className="px-2 font-semibold">
              {course.code} — {course.title}
            </td>
          </tr>
          <tr>
            <td className="font-bold px-2 py-1">Year</td>
            <td className="text-center font-bold">:</td>
            <td className="w-[18%] px-2">{data.yearLabel}</td>
            <td className="w-[26%] px-2 font-semibold">Semester: {data.semesterLabel}</td>
            <td className="w-[29%] px-2">Date &amp; Sess.: {data.dateAndSession}</td>
          </tr>
          <tr>
            <td className="font-bold px-2 py-1">CIAT</td>
            <td className="text-center font-bold">:</td>
            <td className="px-2 font-semibold">{data.ciatNumber}</td>
            <td className="px-2">Duration: {data.duration}</td>
            <td className="px-2">Max. Marks: {data.maxMarks}</td>
          </tr>
        </tbody>
      </table>

      <table className="iqac-table text-[10.2px] border-t-0">
        <thead>
          <tr className="font-bold text-center">
            <th className="w-[8%] py-1">Q.No.</th>
            <th className="w-[69%] py-1">
              Section - A (10 x 2 = 20 Marks)
              <br />
              Answer All Questions
            </th>
            <th className="w-[8%] py-1">Marks</th>
            <th className="w-[7.5%] py-1">BT</th>
            <th className="w-[7.5%] py-1">CO</th>
          </tr>
        </thead>
        <tbody>
          {data.sectionA.map((q) => (
            <tr key={q.qNo}>
              <td className="text-center py-2 font-semibold">{q.qNo}.</td>
              <td className="px-2 py-2 whitespace-pre-wrap">{q.question}</td>
              <td className="text-center">{q.marks || '02'}</td>
              <td className="text-center">{q.bt}</td>
              <td className="text-center">{q.co}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="iqac-table text-[10.2px] border-t-0">
        <thead>
          <tr className="font-bold text-center">
            <th className="w-[8%] py-1">Q.No.</th>
            <th className="w-[69%] py-1">
              Section- B (2 x 16 = 32 Marks &amp; 1 x 8 = 8 Marks)
              <br />
              Answer All Questions
            </th>
            <th className="w-[8%] py-1">Marks</th>
            <th className="w-[7.5%] py-1">BT</th>
            <th className="w-[7.5%] py-1">CO</th>
          </tr>
        </thead>
        <tbody>
          {data.sectionB.map((item) => (
            <React.Fragment key={item.qNo}>
              <tr>
                <td rowSpan={3} className="text-center font-bold">
                  {item.qNo}.
                </td>
                <td className="p-0">
                  <div className="flex">
                    <span className="w-[7%] border-r border-black text-center py-3 font-semibold">(a)</span>
                    <span className="flex-1 px-2 py-3 whitespace-pre-wrap">{item.aQuestion}</span>
                  </div>
                </td>
                <td className="text-center">{item.aMarks}</td>
                <td className="text-center">{item.aBt}</td>
                <td className="text-center">{item.aCo}</td>
              </tr>
              <tr>
                <td colSpan={4} className="text-center font-bold py-0.5 text-[10px]">
                  (OR)
                </td>
              </tr>
              <tr>
                <td className="p-0">
                  <div className="flex">
                    <span className="w-[7%] border-r border-black text-center py-3 font-semibold">(b)</span>
                    <span className="flex-1 px-2 py-3 whitespace-pre-wrap">{item.bQuestion}</span>
                  </div>
                </td>
                <td className="text-center">{item.bMarks}</td>
                <td className="text-center">{item.bBt}</td>
                <td className="text-center">{item.bCo}</td>
              </tr>
            </React.Fragment>
          ))}
        </tbody>
      </table>

      <SignatureFooter labels={['Faculty Signature', hodLabel(course.department)]} className="pt-14" />
    </div>
  </div>
);

// 16. Lecture Notes in Google Classroom — PDF #16
export const LectureNotesPrintSheet: React.FC<{
  course: CourseBinder;
  data: LectureNotesPayload;
}> = ({ course, data }) => {
  return (
    <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
      <div className="iqac-double-frame">
        <IqacBoxHeader title="LECTURE NOTES IN GOOGLE CLASS ROOM" />
        <DeptBanner department={course.department} className="text-center font-bold text-[13px] my-6" />

        <table className="iqac-table text-[11px] mb-8">
          <tbody>
            <tr>
              <td className="w-[18%] font-bold px-2 py-2">Course Code</td>
              <td className="w-[18%] text-center font-bold">{course.code}</td>
              <td className="w-[18%] font-bold px-2">Course Name</td>
              <td className="w-[46%] px-2 font-bold text-center">{course.title}</td>
            </tr>
            <tr>
              <td className="font-bold px-2 py-2">Year/Semester</td>
              <td className="text-center font-bold">{course.yearSem}</td>
              <td className="font-bold px-2">Academic Year</td>
              <td className="px-2 font-bold text-center">{course.academicYear}</td>
            </tr>
          </tbody>
        </table>

        <table className="iqac-table text-[11px] mb-12">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[13%] py-2">SL.NO.</th>
              <th className="w-[54%] py-2">Particulars</th>
              <th className="w-[33%] py-2">Google Class Link</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((item, idx) => (
              <tr key={idx}>
                <td className="text-center font-bold py-6">{idx + 1}</td>
                <td className="text-center font-bold px-2 py-6">{item.particulars}</td>
                <td className="text-center px-2 py-6 break-all">
                  {item.link ? (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-700 underline"
                    >
                      {item.link}
                    </a>
                  ) : (
                    ''
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <SignatureFooter labels={['Name and Signature of the Faculty', hodLabel(course.department)]} className="mt-16 mb-auto" />
      </div>
    </div>
  );
};

// 17. Remedial Measures for Weak / Failed Candidates — PDF #17 (A4 Landscape)
export const RemedialPrintSheet: React.FC<{
  course: CourseBinder;
  data: RemedialMeasuresPayload;
}> = ({ course, data }) => {
  return (
    <div className="iqac-paper iqac-sheet-landscape iqac-page-break">
      <div className="px-2 py-2 min-h-[calc(210mm-18mm)] flex flex-col">
        <IqacBoxHeader title="REMEDIAL MEASURES FOR WEAK / FAILED CANDIDATES" compact />
        <DeptBanner department={course.department} className="text-center font-bold text-[13px] my-3" />

        <table className="iqac-table text-[10.8px]">
          <tbody>
            <tr>
              <td colSpan={2} className="w-[22%] font-bold px-2 py-2">
                Name of the Faculty,
                <br />
                Designation &amp; Dept.
              </td>
              <td colSpan={3} className="w-[38%] px-2 font-semibold">
                {[course.facultyName, course.designation, course.department].filter(Boolean).join(', ')}
              </td>
              <td colSpan={2} className="w-[17%] font-bold px-2 leading-tight">
                Programme &amp; Department of the students
              </td>
              <td colSpan={2} className="w-[23%] px-2">
                {course.studentDepartment || course.department}
              </td>
            </tr>
            <tr>
              <td colSpan={2} className="font-bold px-2 py-2">
                Course Code &amp; Name
              </td>
              <td colSpan={3} className="px-2 font-semibold">
                {course.code} — {course.title}
              </td>
              <td colSpan={2} className="font-bold px-2 leading-tight">
                Academic Year, Semester &amp; Section
              </td>
              <td colSpan={2} className="px-2">
                {[course.academicYear, course.yearSem].filter(Boolean).join(' / ')}
              </td>
            </tr>
            <tr>
              <td colSpan={9} className="text-center font-bold py-2 text-[11.5px]">
                Follow-up Actions for Weak / Failed Candidates in Continuous Internal Assessment Test (CIAT)
              </td>
            </tr>
            <tr className="font-bold text-center text-[9.5px]">
              <td className="w-[5.5%] py-2">Sl. No.</td>
              <td className="w-[10%]">Test Name</td>
              <td className="w-[10%]">
                Percentage of
                <br />
                Failure
              </td>
              <td className="w-[27%]">
                *Remedial Measures for Weak / Failed candidates
                <br />
                (Assignments, Special Session, Special Tests etc..)
              </td>
              <td className="w-[9.5%]">Signature of Course Faculty</td>
              <td className="w-[9.5%]">Signature of Course Co-Ordinator</td>
              <td className="w-[8.5%]">Signature of Chief Mentor</td>
              <td colSpan={2} className="w-[20%]">
                Statements / Suggestions - by HOD about measures taken and Signature
              </td>
            </tr>
            {data.rows.map((r, idx) => (
              <tr key={idx} className="h-[58px]">
                <td className="text-center">{idx + 1}.</td>
                <td className="text-center font-semibold">{r.testName}</td>
                <td className="text-center">{r.failurePercent}</td>
                <td className="px-2 py-1 align-top whitespace-pre-wrap text-[10px]">{r.remedialMeasures}</td>
                <td />
                <td />
                <td />
                <td colSpan={2} className="px-2 py-1 align-top whitespace-pre-wrap text-[9.5px]">
                  {r.hodRemarks}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Generic Official Sasurie IQAC Index Cover Sheet for upload-only TOC items (6, 8, 9, 12, 13, 14, 15, 16)
export const GenericIndexCoverSheet: React.FC<{
  course: CourseBinder;
  slNo: string;
  title: string;
  filingNote: string;
  notes: string;
  attachments: UploadedAttachment[];
}> = ({ course, slNo, title, filingNote, notes, attachments }) => {
  const fmtBytes = (b: number) =>
    b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(1)} KB` : `${(b / (1024 * 1024)).toFixed(1)} MB`;

  return (
    <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
      <div className="iqac-double-frame">
        <IqacBoxHeader title={title.toUpperCase()} />
        <DeptBanner department={course.department} className="text-center font-bold text-[13px] mt-3 mb-1" />
        <div className="text-center font-bold text-[11px] underline underline-offset-2 mb-4">
          COURSE FILE INDEX SL.NO. {slNo} — {course.academicYear || '2026-2027'}
        </div>

        <table className="iqac-table text-[11px] mb-4">
          <tbody>
            <tr>
              <td className="w-[30%] font-bold py-1.5 px-2">Course Code &amp; Title</td>
              <td className="w-[70%] px-2 font-semibold">
                {course.code} — {course.title}
              </td>
            </tr>
            <tr>
              <td className="font-bold py-1.5 px-2">Faculty / Designation</td>
              <td className="px-2">{[course.facultyName, course.designation].filter(Boolean).join(', ')}</td>
            </tr>
            <tr>
              <td className="font-bold py-1.5 px-2">Year / Semester</td>
              <td className="px-2">{course.yearSem}</td>
            </tr>
            <tr>
              <td className="font-bold py-1.5 px-2">Filing Mode (TOC)</td>
              <td className="px-2">{filingNote || 'Course File'}</td>
            </tr>
          </tbody>
        </table>

        {notes?.trim() && (
          <div className="mb-4">
            <div className="font-bold text-[11px] mb-1">Summary / Remarks:</div>
            <div className="border border-black p-2.5 text-[10.5px] whitespace-pre-wrap leading-snug min-h-[70px]">
              {notes}
            </div>
          </div>
        )}

        <div className="font-bold text-[11px] mb-1">Attached / Filed Documents</div>
        <table className="iqac-table text-[10.5px] mb-8">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[10%] py-1.5">S.No.</th>
              <th className="w-[54%] py-1.5">Document File Name</th>
              <th className="w-[16%] py-1.5">Size</th>
              <th className="w-[20%] py-1.5">Uploaded Date</th>
            </tr>
          </thead>
          <tbody>
            {attachments.length > 0 ? (
              attachments.map((att, idx) => (
                <tr key={att.id}>
                  <td className="text-center py-1.5">{idx + 1}.</td>
                  <td className="px-2 py-1.5 break-all">{att.fileName}</td>
                  <td className="text-center py-1.5">{fmtBytes(att.size)}</td>
                  <td className="text-center py-1.5">
                    {new Date(att.uploadedAt).toLocaleDateString()}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="text-center py-8 text-[10px]">
                  No supporting document uploaded yet. File signed copy behind this index divider sheet.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <SignatureFooter labels={['Course Faculty', hodLabel(course.department)]} className="mt-16 mb-auto" />
      </div>
    </div>
  );
};

