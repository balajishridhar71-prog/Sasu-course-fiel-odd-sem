import React from 'react';
import {
  type AssessmentPlannerData,
  type CourseBinder,
  type LessonPlanPayload,
  type StudentMonitorData,
  type StudentRecord,
} from '../../types/iqac';
import { ALL_UNITS, buildSubmissionSummary, computeMonitorAnalytics } from '../../lib/studentAnalytics';
import { IqacBoxHeader, SignatureFooter } from '../IqacHeader';

function hodLabel(department?: string) {
  const d = (department || 'Civil').trim();
  if (/civil/i.test(d)) return 'HoD/Civil';
  return `HoD/${d.replace(/^department of\s+/i, '').slice(0, 12)}`;
}

// 1. Student Understanding Summary Sheet (A4 Landscape — Official Sasurie IQAC Frame)
export const StudentUnderstandingSummaryPrintSheet: React.FC<{
  course: CourseBinder;
  students: StudentRecord[];
  lessonPlan: LessonPlanPayload;
  monitorData: StudentMonitorData;
}> = ({ course, students, lessonPlan, monitorData }) => {
  const analytics = computeMonitorAnalytics(students, lessonPlan, monitorData);
  const shownPeriods = analytics.periodInsights.slice(0, 16);

  return (
    <div className="iqac-paper iqac-sheet-landscape iqac-page-break">
      <div className="iqac-double-frame-landscape">
        <IqacBoxHeader title="STUDENT UNDERSTANDING MONITORING & WEAK-TOPIC SUMMARY" compact />

        <table className="iqac-table text-[9.5px] mb-2">
          <tbody>
            <tr>
              <td className="w-[16%] font-bold">Course Code &amp; Title</td>
              <td className="w-[38%] font-semibold">
                {course.code} — {course.title}
              </td>
              <td className="w-[14%] font-bold">Year / Semester</td>
              <td className="w-[12%] text-center">{course.yearSem}</td>
              <td className="w-[10%] font-bold">Acad. Year</td>
              <td className="w-[10%] text-center">{course.academicYear}</td>
            </tr>
            <tr>
              <td className="font-bold">Faculty / Dept.</td>
              <td>
                {course.facultyName} / {course.department}
              </td>
              <td className="font-bold">Tracked Periods</td>
              <td className="text-center font-bold">
                {analytics.trackedPeriodsCount} / {(lessonPlan.rows || []).length}
              </td>
              <td className="font-bold">Class Clarity</td>
              <td className="text-center font-bold">
                {analytics.classAvgClarity > 0 ? `${analytics.classAvgClarity.toFixed(2)} / 5` : '—'}
              </td>
            </tr>
          </tbody>
        </table>

        <div className="font-bold text-[10px] mb-1">
          A. Two-Way Understanding Matrix (Clarity 1–5 · Up to 16 Scheduled Periods Shown)
        </div>
        <table className="iqac-table text-[8.3px] mb-2">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[4%]">S.No</th>
              <th className="w-[13%]">Reg. No.</th>
              <th className="w-[19%] text-left">Student Name</th>
              <th className="w-[6%]">Att%</th>
              <th className="w-[6%]">Avg</th>
              <th className="w-[9%]">Status</th>
              {shownPeriods.map((p) => (
                <th key={p.row.id} className="text-[7.5px]">
                  P{p.index + 1}
                  <br />
                  {p.row.unit.replace('UNIT-', 'U')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td colSpan={6 + shownPeriods.length} className="text-center py-3">
                  No students added in Section 2 (Nominal List).
                </td>
              </tr>
            ) : (
              analytics.studentInsights.map((s, idx) => (
                <tr key={s.student.id}>
                  <td className="text-center">{idx + 1}</td>
                  <td className="text-center">{s.student.regNo}</td>
                  <td className="text-left">{s.student.name}</td>
                  <td className="text-center">{s.trackedPeriods > 0 ? `${s.attendancePct}%` : '—'}</td>
                  <td className="text-center font-bold">{s.trackedPeriods > 0 ? s.avgClarity.toFixed(1) : '—'}</td>
                  <td className="text-center font-bold">{s.overallStatus}</td>
                  {shownPeriods.map((p) => {
                    const e = monitorData.records[p.row.id]?.[s.student.id];
                    return (
                      <td key={p.row.id} className="text-center">
                        {e ? e.cla : '—'}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
            <tr className="font-bold">
              <td colSpan={4} className="text-right">
                Class Topic Average (Target ≥ 3.0)
              </td>
              <td className="text-center">
                {analytics.classAvgClarity > 0 ? analytics.classAvgClarity.toFixed(1) : '—'}
              </td>
              <td className="text-center">
                {analytics.weakPeriods.length > 0 ? `${analytics.weakPeriods.length} Weak` : 'OK'}
              </td>
              {shownPeriods.map((p) => (
                <td key={p.row.id} className="text-center">
                  {p.trackedCount > 0 ? p.avgClarity.toFixed(1) : '—'}
                </td>
              ))}
            </tr>
          </tbody>
        </table>

        <div className="grid grid-cols-2 gap-3 text-[8.8px] mb-2">
          <div>
            <div className="font-bold text-[9.5px] mb-1">
              B. Flagged Weak Topics (&lt; 3.0 / 5 — Needs Revision)
            </div>
            <table className="iqac-table">
              <thead>
                <tr className="font-bold text-center">
                  <th className="w-[14%]">Period</th>
                  <th className="w-[18%]">Unit</th>
                  <th className="text-left">Topic</th>
                  <th className="w-[16%]">Avg</th>
                </tr>
              </thead>
              <tbody>
                {analytics.weakPeriods.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-2">
                      No weak topics flagged.
                    </td>
                  </tr>
                ) : (
                  analytics.weakPeriods.slice(0, 6).map((p) => (
                    <tr key={p.row.id}>
                      <td className="text-center">P{p.index + 1}</td>
                      <td className="text-center">{p.row.unit}</td>
                      <td>{p.row.topic || 'Untitled Topic'}</td>
                      <td className="text-center font-bold">{p.avgClarity.toFixed(1)} / 5</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div>
            <div className="font-bold text-[9.5px] mb-1">
              C. At-Risk / Slow Learners Roster (Synced to Sec. 10 &amp; 17)
            </div>
            <table className="iqac-table">
              <thead>
                <tr className="font-bold text-center">
                  <th className="w-[24%]">Reg. No.</th>
                  <th className="w-[34%] text-left">Student Name</th>
                  <th className="text-left">Flag Reason</th>
                </tr>
              </thead>
              <tbody>
                {analytics.atRiskStudents.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="text-center py-2">
                      No students flagged as At-Risk.
                    </td>
                  </tr>
                ) : (
                  analytics.atRiskStudents.slice(0, 6).map((s) => (
                    <tr key={s.student.id}>
                      <td className="text-center">{s.student.regNo}</td>
                      <td>{s.student.name}</td>
                      <td>{s.riskReasons[0]}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <SignatureFooter labels={['Course Faculty', 'Course Coordinator', hodLabel(course.department)]} />
      </div>
    </div>
  );
};

// 2. Assessment Blueprint & Matrix Sheet (A4 Portrait — Official Sasurie IQAC Frame)
export const AssessmentMatrixPrintSheet: React.FC<{
  course: CourseBinder;
  students: StudentRecord[];
  lessonPlan: LessonPlanPayload;
  monitorData: StudentMonitorData;
  plannerData: AssessmentPlannerData;
}> = ({ course, students, lessonPlan, monitorData, plannerData }) => {
  const analytics = computeMonitorAnalytics(students, lessonPlan, monitorData);
  const subSummary = buildSubmissionSummary(students, plannerData);

  const unitCounts = ALL_UNITS.map((u) => ({
    unit: u,
    totalPeriods: (lessonPlan.rows || []).filter((r) => r.unit === u && r.topic?.trim()).length,
    weakPeriods: analytics.weakPeriods.filter((p) => p.row.unit === u).length,
    ciat1Qs:
      (plannerData.ciat1?.partA.filter((q) => q.unit === u).length || 0) +
      (plannerData.ciat1?.partB.filter((q) => q.unit === u).length || 0),
    ciat2Qs:
      (plannerData.ciat2?.partA.filter((q) => q.unit === u).length || 0) +
      (plannerData.ciat2?.partB.filter((q) => q.unit === u).length || 0),
    asg1Qs: plannerData.assignment1?.items.filter((q) => q.unit === u).length || 0,
    asg2Qs: plannerData.assignment2?.items.filter((q) => q.unit === u).length || 0,
  }));

  return (
    <div className="iqac-paper iqac-sheet-portrait iqac-page-break">
      <div className="iqac-double-frame">
        <IqacBoxHeader title="ASSESSMENT BLUEPRINT & WEAK-TOPIC ALIGNMENT MATRIX" />

        <table className="iqac-table text-[9.5px] mb-2">
          <tbody>
            <tr>
              <td className="w-[22%] font-bold">Course Code &amp; Title</td>
              <td className="w-[46%] font-semibold">
                {course.code} — {course.title}
              </td>
              <td className="w-[16%] font-bold">Year / Semester</td>
              <td className="w-[16%] text-center">{course.yearSem}</td>
            </tr>
            <tr>
              <td className="font-bold">Faculty / Department</td>
              <td>
                {course.facultyName} / {course.department}
              </td>
              <td className="font-bold">Unit-III Split</td>
              <td className="text-center">First {plannerData.unit3SplitCount} → CIAT-1</td>
            </tr>
          </tbody>
        </table>

        <div className="font-bold text-[10px] mb-1">A. Unit-Wise Coverage &amp; Weak-Topic Blueprint Matrix</div>
        <table className="iqac-table text-[9px] mb-3">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[16%]">Unit</th>
              <th className="w-[14%]">Lecture Periods</th>
              <th className="w-[14%]">Weak Topics</th>
              <th className="w-[14%]">CIAT-1 Qs</th>
              <th className="w-[14%]">CIAT-2 Qs</th>
              <th className="w-[14%]">Assign. 1 Qs</th>
              <th className="w-[14%]">Assign. 2 Qs</th>
            </tr>
          </thead>
          <tbody>
            {unitCounts.map((u) => (
              <tr key={u.unit} className="text-center">
                <td className="font-bold">{u.unit}</td>
                <td>{u.totalPeriods}</td>
                <td className={u.weakPeriods > 0 ? 'font-bold' : ''}>{u.weakPeriods}</td>
                <td>{u.ciat1Qs}</td>
                <td>{u.ciat2Qs}</td>
                <td>{u.asg1Qs}</td>
                <td>{u.asg2Qs}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="font-bold text-[10px] mb-1">B. CIAT 1 &amp; 2 Planned Part B Alignment Summary</div>
        <table className="iqac-table text-[8.8px] mb-3">
          <thead>
            <tr className="font-bold text-center">
              <th className="w-[14%]">Exam</th>
              <th className="w-[10%]">Q.No</th>
              <th className="w-[12%]">Unit</th>
              <th className="text-left">Mapped Topics (a) / (b)</th>
              <th className="w-[12%]">CO / BT</th>
              <th className="w-[10%]">Marks</th>
            </tr>
          </thead>
          <tbody>
            {[plannerData.ciat1, plannerData.ciat2].map((paper) =>
              paper ? (
                paper.partB.map((q) => (
                  <tr key={`m-${paper.ciatNumber}-${q.qNo}`}>
                    <td className="text-center font-bold">CIAT-{paper.ciatNumber}</td>
                    <td className="text-center">{q.qNo}</td>
                    <td className="text-center">{q.unit}</td>
                    <td>
                      (a) {q.aTopic}
                      <br />
                      (b) {q.bTopic}
                    </td>
                    <td className="text-center">
                      {q.aCo}/{q.aBt}
                      <br />
                      {q.bCo}/{q.bBt}
                    </td>
                    <td className="text-center font-bold">{q.aMarks}</td>
                  </tr>
                ))
              ) : null,
            )}
            {!plannerData.ciat1 && !plannerData.ciat2 && (
              <tr>
                <td colSpan={6} className="text-center py-2.5">
                  No CIAT blueprints generated yet in the Assessment Planner.
                </td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="font-bold text-[10px] mb-1">C. Assignment 1 &amp; 2 Submission &amp; Remedial Readiness</div>
        <table className="iqac-table text-[9px] mb-3">
          <thead>
            <tr className="font-bold text-center">
              <th>Assignment</th>
              <th>Variant</th>
              <th>Submitted</th>
              <th>Class Avg (/40)</th>
              <th>At-Risk Students</th>
            </tr>
          </thead>
          <tbody>
            <tr className="text-center">
              <td className="font-bold">Assignment 1</td>
              <td>{plannerData.assignment1?.remedialVariant ? 'Remedial Variant' : 'Standard'}</td>
              <td>
                {subSummary.a1Done} / {students.length}
              </td>
              <td>{subSummary.avgA1 > 0 ? subSummary.avgA1.toFixed(1) : '—'}</td>
              <td>{analytics.atRiskStudents.length}</td>
            </tr>
            <tr className="text-center">
              <td className="font-bold">Assignment 2</td>
              <td>{plannerData.assignment2?.remedialVariant ? 'Remedial Variant' : 'Standard'}</td>
              <td>
                {subSummary.a2Done} / {students.length}
              </td>
              <td>{subSummary.avgA2 > 0 ? subSummary.avgA2.toFixed(1) : '—'}</td>
              <td>{analytics.atRiskStudents.length}</td>
            </tr>
          </tbody>
        </table>

        <SignatureFooter labels={['Course Faculty', 'Course Coordinator', hodLabel(course.department)]} />
      </div>
    </div>
  );
};
