export type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

export const DAYS_OF_WEEK: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export interface PeriodTiming {
  period: number;
  label: string;
  start: string;
  end: string;
}

export const PERIOD_TIMINGS: PeriodTiming[] = [
  { period: 1, label: '1', start: '09:10 AM', end: '09:55 AM' },
  { period: 2, label: '2', start: '09:55 AM', end: '10:40 AM' },
  { period: 3, label: '3', start: '11:00 AM', end: '11:45 AM' },
  { period: 4, label: '4', start: '11:45 AM', end: '12:30 PM' },
  { period: 5, label: '5', start: '01:30 PM', end: '02:15 PM' },
  { period: 6, label: '6', start: '02:30 PM', end: '03:15 PM' },
  { period: 7, label: '7', start: '03:15 PM', end: '04:00 PM' },
];

export const COURSE_TYPE_LEGEND =
  '*Course Type: T – Theory; L – Laboratory; TWL – Theory with Laboratory Component; TWP – Theory with Project Component; LWP – Laboratory with Project Component; PW – Project Work, HM – Honor/Minor, PT – Placement Training; TS/TT – Technical Seminar/Technical Training; LH – Library, MH – Mentor Hour, S - Sports.';

export interface FacultyProfile {
  ownerId: string;
  displayName: string;
  email: string;
  designation: string;
  department: string;
  defaultAcademicYear: string;
  hodTitle: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TimetableSlot {
  day: DayOfWeek;
  period: number;
  code: string;
  abbrev: string;
  classLabel: string;
  room: string;
  type: string;
}

export interface TimetableCourseRow {
  type: string;
  yearSem: string;
  code: string;
  title: string;
  abbrev: string;
  credit: string;
  hours: number;
}

export interface FacultyTimetable {
  id: string;
  ownerId: string;
  department: string;
  academicYear: string;
  facultyName: string;
  designation: string;
  workloadPerWeek: string;
  wef: string;
  classesHandled: string;
  slots: TimetableSlot[];
  courses: TimetableCourseRow[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TocCiatRow {
  questionPaper: boolean;
  answerKey: boolean;
  resultAnalysis: boolean;
  sampleScripts: boolean;
  slowLearners: boolean;
}

export interface TocOtherAssessmentRow {
  type: string;
  questionPaper: boolean;
  answerKeyRubrics: boolean;
  markStatement: boolean;
  sampleScripts: boolean;
  remarks: string;
}

export interface UploadedAttachment {
  id: string;
  tocKey: string;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
  downloadUrl: string;
  viewUrl: string;
}

export type AcademicYearKey = 'I' | 'II' | 'III' | 'IV';

export const ACADEMIC_YEAR_KEYS: AcademicYearKey[] = ['I', 'II', 'III', 'IV'];

export interface CalendarHoliday {
  date: string;
  label: string;
}

export interface YearCalendarEntry {
  year: AcademicYearKey;
  semesterLabel: string;
  semesterStart: string;
  semesterEnd: string;
  ciat1Date: string;
  ciat1EndDate?: string;
  ciat1QpSubmission?: string;
  ciat2Date: string;
  ciat2EndDate?: string;
  ciat2QpSubmission?: string;
  ciat3Date: string;
  assignment1Issue: string;
  assignment1Submission: string;
  assignment2Issue: string;
  assignment2Submission: string;
  eseDate: string;
  retestDate: string;
  holidays: CalendarHoliday[];
  notes: string;
  planLabel?: string;
  totalWorkingDays?: number;
  courseRegPeriod?: string;
  blockTeachingPeriod?: string;
  modelLabPeriod?: string;
  practicalExamPeriod?: string;
  attendanceSubmission?: string;
  meetingsSummary?: Array<{ label: string; rounds: string }>;
  sourceFileName?: string;
  sourceFileUrl?: string;
}

export interface AllYearAcademicCalendar {
  academicYearLabel: string;
  years: Record<AcademicYearKey, YearCalendarEntry>;
  uploadedFileName?: string;
  uploadedViewUrl?: string;
  uploadedDownloadUrl?: string;
}

export type SignatureRole =
  | 'faculty'
  | 'hod'
  | 'coordinator'
  | 'timetable_coordinator'
  | 'chief_mentor';

export interface DigitalSignatureEntry {
  role: SignatureRole;
  label: string;
  signerName: string;
  dataUrl: string;
  showDate: boolean;
  updatedAt: string;
}

export type DigitalSignaturesMap = Partial<Record<SignatureRole, DigitalSignatureEntry>>;

export interface TemplateConfig {
  boldLines: boolean;
  institutionCellText: string;
  departmentLineOverride: string;
  tocHeadingLine1: string;
  tocHeadingLine2: string;
  titleOverrides: Record<string, string>;
  tocLabelOverrides: Record<string, string>;
  signatureLabelOverrides: Record<string, string>;
  feedbackShowStudentSign: boolean;
  feedbackStudentSignRows: number;
  showDigitalSignatures: boolean;
}

export interface TocMeta {
  overrides: Record<string, 'Y' | 'N' | ''>;
  ciat: {
    ciat1: TocCiatRow;
    ciat2: TocCiatRow;
    ciat3: TocCiatRow;
    ese: { questionPaper: boolean; answerKey: boolean; resultAnalysis: boolean };
  };
  otherAssessments: TocOtherAssessmentRow[];
  attachments?: UploadedAttachment[];
  itemNotes?: Record<string, string>;
  templateConfig?: TemplateConfig;
  signatures?: DigitalSignaturesMap;
  studentMonitor?: StudentMonitorData;
  assessmentPlanner?: AssessmentPlannerData;
}

export interface CourseBinder {
  id: string;
  ownerId: string;
  timetableId: string;
  code: string;
  title: string;
  abbrev: string;
  type: string;
  yearSem: string;
  department: string;
  studentDepartment: string;
  academicYear: string;
  facultyName: string;
  designation: string;
  lectureHall: string;
  groupCode: string;
  credits: string;
  ltpc: string;
  weeklyHours: number;
  semesterStart: string;
  semesterEnd: string;
  excludedDates: string[];
  tocMeta: TocMeta;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudentRecord {
  id: string;
  ownerId: string;
  courseId: string;
  regNo: string;
  name: string;
  residence: 'Day Scholar' | 'Hosteller' | '';
  remarks: string;
  isSlowLearner: boolean;
  retestAttended: boolean;
  assignmentContent: number;
  assignmentPresentation: number;
  assignmentTimeliness: number;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type DocType =
  | 'syllabus'
  | 'lesson_plan'
  | 'lecture_notes'
  | 'course_feedback'
  | 'faculty_feedback'
  | 'committee_minutes'
  | 'assignment_qp'
  | 'assignment_answer_key'
  | 'ciat_qp_1'
  | 'ciat_qp_2'
  | 'ciat_qp_3'
  | 'ciat_answer_key_1'
  | 'ciat_answer_key_2'
  | 'ciat_answer_key_3'
  | 'retest_slow_learners'
  | 'remedial_measures';

export type IndexOnlySectionId =
  | 'tutorial'
  | 'innovative_tl'
  | 'course_end_survey'
  | 'consolidated_marks'
  | 'course_record'
  | 'co_attainment'
  | 'co_po_attainment'
  | 'iqac_audit';

export type BinderSectionId =
  | 'toc'
  | 'timetable'
  | 'nominal_list'
  | 'syllabus'
  | 'lesson_plan'
  | 'lecture_notes'
  | 'tutorial'
  | 'committee_minutes'
  | 'innovative_tl'
  | 'course_end_survey'
  | 'faculty_feedback'
  | 'course_feedback'
  | 'consolidated_marks'
  | 'course_record'
  | 'co_attainment'
  | 'co_po_attainment'
  | 'iqac_audit'
  | 'ciat_qp_1'
  | 'ciat_answer_key_1'
  | 'ciat_qp_2'
  | 'ciat_answer_key_2'
  | 'ciat_qp_3'
  | 'ciat_answer_key_3'
  | 'retest_slow_learners'
  | 'remedial_measures'
  | 'assignment_qp'
  | 'assignment_eval'
  | 'assignment_answer_key';

export type BinderSectionGroup = 'TOC Index (1–16)' | '17. CIAT and ESE' | '18. Other Assessments';

export interface BinderSectionDef {
  id: BinderSectionId;
  slNo: number;
  tocCode: string;
  tocKey: string;
  templateRef: string;
  label: string;
  shortLabel: string;
  filingNote: string;
  group: BinderSectionGroup;
  orientation: 'portrait' | 'landscape';
  hasTemplate: boolean;
}

export const BINDER_SECTIONS: BinderSectionDef[] = [
  { id: 'toc', slNo: 0, tocCode: 'Index', tocKey: 'toc', templateRef: '1', label: 'Table of Contents for Course File (Theory)', shortLabel: 'Table of Contents', filingNote: 'Cover / Index Page', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: true },
  { id: 'timetable', slNo: 1, tocCode: '1.', tocKey: 'timetable', templateRef: '3', label: 'Individual Time Table', shortLabel: 'Individual Time Table', filingNote: 'File & Course Record', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: true },
  { id: 'nominal_list', slNo: 2, tocCode: '2.', tocKey: 'nominal_list', templateRef: '2', label: "Students' Nominal Roll (Approved Copy)", shortLabel: 'Students’ Nominal Roll', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: true },
  { id: 'syllabus', slNo: 3, tocCode: '3.', tocKey: 'syllabus', templateRef: '4', label: 'Authenticated Syllabus Copy', shortLabel: 'Authenticated Syllabus', filingNote: 'File & Google Classroom', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: true },
  { id: 'lesson_plan', slNo: 4, tocCode: '4.', tocKey: 'lesson_plan', templateRef: '5', label: 'Lecture Plan - Theory', shortLabel: 'Lecture Plan - Theory', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'landscape', hasTemplate: true },
  { id: 'lecture_notes', slNo: 5, tocCode: '5.', tocKey: 'lecture_notes', templateRef: '16', label: 'Lecture Notes and other Teaching Materials', shortLabel: 'Lecture Notes & Materials', filingNote: 'Google Classroom', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: true },
  { id: 'tutorial', slNo: 6, tocCode: '6.', tocKey: 'tutorial', templateRef: 'Cover', label: 'Tutorial with Solutions (for 4 credit courses)', shortLabel: 'Tutorial with Solutions', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: false },
  { id: 'committee_minutes', slNo: 7, tocCode: '7.', tocKey: 'committee_minutes', templateRef: '8', label: 'Course Coordinators Meeting Minutes', shortLabel: 'Course Committee Minutes', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: true },
  { id: 'innovative_tl', slNo: 8, tocCode: '8.', tocKey: 'innovative_tl', templateRef: 'Cover', label: 'Details of Innovative Teaching Learning Methodology and Impact Analysis', shortLabel: 'Innovative TL & Impact', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: false },
  { id: 'course_end_survey', slNo: 9, tocCode: '9.', tocKey: 'course_end_survey', templateRef: 'Cover', label: 'Course End Survey & Consolidation', shortLabel: 'Course End Survey', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: false },
  { id: 'faculty_feedback', slNo: 10, tocCode: '10.', tocKey: 'faculty_feedback', templateRef: '7', label: "Course Faculty Feedback by Students'", shortLabel: 'Faculty Feedback', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: true },
  { id: 'course_feedback', slNo: 11, tocCode: '11.', tocKey: 'course_feedback', templateRef: '6', label: "Course Feedback by Students'", shortLabel: 'Course Feedback', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: true },
  { id: 'consolidated_marks', slNo: 12, tocCode: '12.', tocKey: 'consolidated_marks', templateRef: 'Cover', label: 'Consolidated Internal Mark Statement', shortLabel: 'Consolidated Marks', filingNote: 'File & Course Record', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: false },
  { id: 'course_record', slNo: 13, tocCode: '13.', tocKey: 'course_record', templateRef: 'Cover', label: 'Course Record', shortLabel: 'Course Record', filingNote: '--', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: false },
  { id: 'co_attainment', slNo: 14, tocCode: '14.', tocKey: 'co_attainment', templateRef: 'Cover', label: 'CO Attainment', shortLabel: 'CO Attainment', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: false },
  { id: 'co_po_attainment', slNo: 15, tocCode: '15.', tocKey: 'co_po_attainment', templateRef: 'Cover', label: 'CO - PO Attainment and Closure of the Quality loop', shortLabel: 'CO-PO Attainment', filingNote: 'File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: false },
  { id: 'iqac_audit', slNo: 16, tocCode: '16.', tocKey: 'iqac_audit', templateRef: 'Cover', label: 'IQAC Audit', shortLabel: 'IQAC Audit', filingNote: 'Audit File', group: 'TOC Index (1–16)', orientation: 'portrait', hasTemplate: false },
  { id: 'ciat_qp_1', slNo: 17, tocCode: '17.1a', tocKey: 'ciat_qp_1', templateRef: '15', label: 'CIAT-1 Question Paper', shortLabel: 'CIAT-1 QP', filingNote: 'CIAT and ESE', group: '17. CIAT and ESE', orientation: 'portrait', hasTemplate: true },
  { id: 'ciat_answer_key_1', slNo: 17, tocCode: '17.1b', tocKey: 'ciat_answer_key_1', templateRef: '14', label: 'CIAT-1 Answer Key', shortLabel: 'CIAT-1 Answer Key', filingNote: 'CIAT and ESE', group: '17. CIAT and ESE', orientation: 'portrait', hasTemplate: true },
  { id: 'ciat_qp_2', slNo: 17, tocCode: '17.2a', tocKey: 'ciat_qp_2', templateRef: '15', label: 'CIAT-2 Question Paper', shortLabel: 'CIAT-2 QP', filingNote: 'CIAT and ESE', group: '17. CIAT and ESE', orientation: 'portrait', hasTemplate: true },
  { id: 'ciat_answer_key_2', slNo: 17, tocCode: '17.2b', tocKey: 'ciat_answer_key_2', templateRef: '14', label: 'CIAT-2 Answer Key', shortLabel: 'CIAT-2 Answer Key', filingNote: 'CIAT and ESE', group: '17. CIAT and ESE', orientation: 'portrait', hasTemplate: true },
  { id: 'ciat_qp_3', slNo: 17, tocCode: '17.3a', tocKey: 'ciat_qp_3', templateRef: '15', label: 'CIAT-3 Question Paper', shortLabel: 'CIAT-3 QP', filingNote: 'CIAT and ESE', group: '17. CIAT and ESE', orientation: 'portrait', hasTemplate: true },
  { id: 'ciat_answer_key_3', slNo: 17, tocCode: '17.3b', tocKey: 'ciat_answer_key_3', templateRef: '14', label: 'CIAT-3 Answer Key', shortLabel: 'CIAT-3 Answer Key', filingNote: 'CIAT and ESE', group: '17. CIAT and ESE', orientation: 'portrait', hasTemplate: true },
  { id: 'retest_slow_learners', slNo: 17, tocCode: '17.4', tocKey: 'retest_slow_learners', templateRef: '10', label: 'CIAT Retest Attendance & Slow Learners Name List', shortLabel: 'Retest & Slow Learners', filingNote: 'CIAT and ESE', group: '17. CIAT and ESE', orientation: 'portrait', hasTemplate: true },
  { id: 'remedial_measures', slNo: 17, tocCode: '17.5', tocKey: 'remedial_measures', templateRef: '17', label: 'Remedial Measures for Weak / Failed Candidates', shortLabel: 'Remedial Measures', filingNote: 'CIAT and ESE', group: '17. CIAT and ESE', orientation: 'landscape', hasTemplate: true },
  { id: 'assignment_qp', slNo: 18, tocCode: '18.1', tocKey: 'assignment_qp', templateRef: '11', label: 'Assignment Question Paper', shortLabel: 'Assignment QP', filingNote: 'Other Assessments', group: '18. Other Assessments', orientation: 'portrait', hasTemplate: true },
  { id: 'assignment_eval', slNo: 18, tocCode: '18.2', tocKey: 'assignment_eval', templateRef: '12', label: 'Assignment Evaluation Sheet', shortLabel: 'Assignment Eval Sheet', filingNote: 'Other Assessments', group: '18. Other Assessments', orientation: 'portrait', hasTemplate: true },
  { id: 'assignment_answer_key', slNo: 18, tocCode: '18.3', tocKey: 'assignment_answer_key', templateRef: '13', label: 'Assignment Answer Key', shortLabel: 'Assignment Answer Key', filingNote: 'Other Assessments', group: '18. Other Assessments', orientation: 'portrait', hasTemplate: true },
];

export const TOC_STATIC_ITEMS: Array<{ key: string; slNo: number; label: string; note: string }> = [
  { key: 'timetable', slNo: 1, label: 'Individual Time Table', note: 'File & Course Record' },
  { key: 'nominal_list', slNo: 2, label: "Students' Nominal Roll (Approved Copy)", note: 'File' },
  { key: 'syllabus', slNo: 3, label: 'Authenticated Syllabus Copy', note: 'File & Google Classroom' },
  { key: 'lesson_plan', slNo: 4, label: 'Lecture Plan - Theory', note: 'File' },
  { key: 'lecture_notes', slNo: 5, label: 'Lecture Notes and other Teaching Materials', note: 'Google Classroom' },
  { key: 'tutorial', slNo: 6, label: 'Tutorial with Solutions (for 4 credit courses)', note: 'File' },
  { key: 'committee_minutes', slNo: 7, label: 'Course Coordinators Meeting Minutes', note: 'File' },
  { key: 'innovative_tl', slNo: 8, label: 'Details of Innovative Teaching Learning Methodology and Impact Analysis', note: 'File' },
  { key: 'course_end_survey', slNo: 9, label: 'Course End Survey & Consolidation', note: 'File' },
  { key: 'faculty_feedback', slNo: 10, label: "Course Faculty Feedback by Students'", note: 'File' },
  { key: 'course_feedback', slNo: 11, label: "Course Feedback by Students'", note: 'File' },
  { key: 'consolidated_marks', slNo: 12, label: 'Consolidated Internal Mark Statement', note: 'File & Course Record' },
  { key: 'course_record', slNo: 13, label: 'Course Record', note: '--' },
  { key: 'co_attainment', slNo: 14, label: 'CO Attainment', note: 'File' },
  { key: 'co_po_attainment', slNo: 15, label: 'CO - PO Attainment and Closure of the Quality loop', note: 'File' },
  { key: 'iqac_audit', slNo: 16, label: 'IQAC Audit', note: '' },
];

export const COURSE_FEEDBACK_QUESTIONS = [
  'Clarity of course objectives and outcomes',
  'Organization of the course and continuity of topics',
  'Depth of course content',
  'Relevance of text books and reference books',
  'Applicability/ relevance to real life situations',
  'Learning abilities and values (in terms of knowledge, skills, and behavioral perspectives)',
  'Overall rating of the course',
];

export const FACULTY_FEEDBACK_QUESTIONS = [
  'Subject knowledge and teaching style',
  'Ability to describe the course objective, outcome and plan',
  'Use of ICT tools, technology and multimedia in the class',
  'Ability to explain complex concepts and clear doubts',
  'Communication skills',
  'Promptness and availability for extra help outside of class',
  'Ability to inspire interest in the course',
  'Ability to create a positive and engaging learning environment',
  'Timely completion of the course as per the plan',
  'Overall, how would you rate this faculty and class?',
];

export const COMMITTEE_AGENDA_ITEMS = [
  'Review on course objectives and course outcomes',
  'Review and approval of the previous meeting minutes',
  'Adherence to Lecture plan (Review)',
  'Discussion on other assessments (Online Quiz, Open Book Test etc.,)',
  'Review of Laboratory experiments and Projects (if applicable)',
  'Review and discussion of student evaluations and feedback for specific course.',
  'Review and Analysis of CIAT/ESE results and remedial measures planned',
  'Planning for Future improvements',
  'Course Outcome Attainment and Analysis',
  'Any other points',
];

export const PO_PSO_HEADERS = [
  'PO1', 'PO2', 'PO3', 'PO4', 'PO5', 'PO6', 'PO7', 'PO8', 'PO9', 'PO10', 'PO11',
  'PSO1', 'PSO2', 'PSO3',
];

// Document payload shapes
export interface SyllabusUnit {
  unit: 'UNIT-I' | 'UNIT-II' | 'UNIT-III' | 'UNIT-IV' | 'UNIT-V';
  title: string;
  content: string;
  hours: number;
}

export interface SyllabusPayload {
  l: string;
  t: string;
  p: string;
  c: string;
  objective: string;
  units: SyllabusUnit[];
  outcomes: string;
  textBooks: string;
  references: string;
  totalHours: string;
}

export interface CourseOutcomeItem {
  code: string;
  statement: string;
  btLevel: string;
  poMap: Record<string, string>;
}

export interface LessonPlanRow {
  id: string;
  unit: 'UNIT-I' | 'UNIT-II' | 'UNIT-III' | 'UNIT-IV' | 'UNIT-V';
  topic: string;
  ilo: string;
  coMapped: string;
  btLevel: string;
  plannedDate: string;
  plannedPeriod: string;
  actualDate: string;
  actualPeriod: string;
}

export interface TlMethodRow {
  id: string;
  co: string;
  sessionOutcome: string;
  learningSpace: string;
  methodology: string;
  plannedMonthWeek: string;
  actualDate: string;
  periodDuration: string;
}

export interface AssessmentItemRow {
  label: string;
  partA: string;
  partB: string;
  partC: string;
  totalMarks: string;
  co1: string;
  co2: string;
  co3: string;
  co4: string;
  co5: string;
  k1: string;
  k2: string;
  k3: string;
  k4: string;
  k5: string;
  k6: string;
  proposedDate: string;
}

export interface LessonPlanPayload {
  outcomes: CourseOutcomeItem[];
  rows: LessonPlanRow[];
  methodologies: TlMethodRow[];
  assessments: AssessmentItemRow[];
}

export interface LectureNotesPayload {
  items: Array<{ particulars: string; link: string }>;
}

export interface FeedbackRatingRow {
  excellent: string;
  veryGood: string;
  good: string;
  fair: string;
  poor: string;
}

export interface CourseFeedbackPayload {
  degreeBranch: string;
  studentName?: string;
  studentRegNo?: string;
  studentDate?: string;
  studentSignRows?: number;
  rows: FeedbackRatingRow[];
}

export interface FacultyFeedbackPayload {
  degreeBranch: string;
  feedbackNumber: string;
  studentName?: string;
  studentRegNo?: string;
  studentDate?: string;
  studentSignRows?: number;
  rows: FeedbackRatingRow[];
}

export interface CommitteeMinutesPayload {
  dateTime: string;
  members: Array<{ className: string; facultyDesignation: string }>;
  agenda: Array<{ minutes: string; targetDate: string; lectureNote?: string; tutorialNote?: string }>;
}

export interface AssignmentQuestion {
  qNo: number;
  question: string;
  co: string;
  blLevel: string;
}

export interface AssignmentQpPayload {
  dateOfIssue: string;
  maxMarks: string;
  dateOfSubmission: string;
  questions: AssignmentQuestion[];
}

export interface AnswerKeyPayload {
  title: string;
  content: string;
  notes: string;
}

export interface CiatSectionAItem {
  qNo: number;
  question: string;
  marks: string;
  bt: string;
  co: string;
}

export interface CiatSectionBItem {
  qNo: number;
  aQuestion: string;
  aMarks: string;
  aBt: string;
  aCo: string;
  bQuestion: string;
  bMarks: string;
  bBt: string;
  bCo: string;
}

export interface CiatQpPayload {
  ciatNumber: '1' | '2' | '3';
  yearLabel: string;
  semesterLabel: string;
  dateAndSession: string;
  duration: string;
  maxMarks: string;
  academicYearLabel: string;
  sectionA: CiatSectionAItem[];
  sectionB: CiatSectionBItem[];
}

export interface RetestSlowLearnersPayload {
  retestTitle: string;
  retestDate: string;
  academicBanner: string;
}

export interface RemedialRow {
  testName: string;
  failurePercent: string;
  remedialMeasures: string;
  hodRemarks: string;
}

export interface RemedialMeasuresPayload {
  rows: RemedialRow[];
}

// Defaults
export function createDefaultTocMeta(): TocMeta {
  return {
    overrides: {},
    ciat: {
      ciat1: { questionPaper: false, answerKey: false, resultAnalysis: false, sampleScripts: false, slowLearners: false },
      ciat2: { questionPaper: false, answerKey: false, resultAnalysis: false, sampleScripts: false, slowLearners: false },
      ciat3: { questionPaper: false, answerKey: false, resultAnalysis: false, sampleScripts: false, slowLearners: false },
      ese: { questionPaper: false, answerKey: false, resultAnalysis: false },
    },
    otherAssessments: [
      { type: 'Assignment', questionPaper: false, answerKeyRubrics: false, markStatement: false, sampleScripts: false, remarks: '' },
      { type: '', questionPaper: false, answerKeyRubrics: false, markStatement: false, sampleScripts: false, remarks: '' },
      { type: '', questionPaper: false, answerKeyRubrics: false, markStatement: false, sampleScripts: false, remarks: '' },
      { type: '', questionPaper: false, answerKeyRubrics: false, markStatement: false, sampleScripts: false, remarks: '' },
      { type: '', questionPaper: false, answerKeyRubrics: false, markStatement: false, sampleScripts: false, remarks: '' },
    ],
    attachments: [],
    itemNotes: {},
  };
}

export function createDefaultSyllabus(): SyllabusPayload {
  return {
    l: '3',
    t: '0',
    p: '0',
    c: '3',
    objective: '',
    units: [
      { unit: 'UNIT-I', title: '', content: '', hours: 9 },
      { unit: 'UNIT-II', title: '', content: '', hours: 9 },
      { unit: 'UNIT-III', title: '', content: '', hours: 9 },
      { unit: 'UNIT-IV', title: '', content: '', hours: 9 },
      { unit: 'UNIT-V', title: '', content: '', hours: 9 },
    ],
    outcomes: '',
    textBooks: '',
    references: '',
    totalHours: '45',
  };
}

export function createDefaultLessonPlan(): LessonPlanPayload {
  const emptyMap = () => {
    const m: Record<string, string> = {};
    PO_PSO_HEADERS.forEach((h) => (m[h] = ''));
    return m;
  };
  return {
    outcomes: ['CO1', 'CO2', 'CO3', 'CO4', 'CO5'].map((code) => ({
      code,
      statement: '',
      btLevel: '',
      poMap: emptyMap(),
    })),
    rows: [
      { id: 'lp-1', unit: 'UNIT-I', topic: '', ilo: '', coMapped: 'CO1', btLevel: 'K2', plannedDate: '', plannedPeriod: '', actualDate: '', actualPeriod: '' },
      { id: 'lp-2', unit: 'UNIT-II', topic: '', ilo: '', coMapped: 'CO2', btLevel: 'K2', plannedDate: '', plannedPeriod: '', actualDate: '', actualPeriod: '' },
      { id: 'lp-3', unit: 'UNIT-III', topic: '', ilo: '', coMapped: 'CO3', btLevel: 'K3', plannedDate: '', plannedPeriod: '', actualDate: '', actualPeriod: '' },
      { id: 'lp-4', unit: 'UNIT-IV', topic: '', ilo: '', coMapped: 'CO4', btLevel: 'K3', plannedDate: '', plannedPeriod: '', actualDate: '', actualPeriod: '' },
      { id: 'lp-5', unit: 'UNIT-V', topic: '', ilo: '', coMapped: 'CO5', btLevel: 'K4', plannedDate: '', plannedPeriod: '', actualDate: '', actualPeriod: '' },
    ],
    methodologies: ['CO1', 'CO2', 'CO3', 'CO4', 'CO5'].map((co, i) => ({
      id: `tl-${i + 1}`,
      co,
      sessionOutcome: '',
      learningSpace: 'Lecture Hall',
      methodology: '',
      plannedMonthWeek: '',
      actualDate: '',
      periodDuration: '',
    })),
    assessments: [
      { label: 'CIAT -1', partA: '20', partB: '32', partC: '8', totalMarks: '60', co1: '', co2: '', co3: '', co4: '', co5: '', k1: '', k2: '', k3: '', k4: '', k5: '', k6: '', proposedDate: '' },
      { label: 'CIAT - 2', partA: '20', partB: '32', partC: '8', totalMarks: '60', co1: '', co2: '', co3: '', co4: '', co5: '', k1: '', k2: '', k3: '', k4: '', k5: '', k6: '', proposedDate: '' },
      { label: 'Other Assessment (Assignment)', partA: '', partB: '', partC: '', totalMarks: '40', co1: '', co2: '', co3: '', co4: '', co5: '', k1: '', k2: '', k3: '', k4: '', k5: '', k6: '', proposedDate: '' },
      { label: 'Other Assessment (Specify)', partA: '', partB: '', partC: '', totalMarks: '', co1: '', co2: '', co3: '', co4: '', co5: '', k1: '', k2: '', k3: '', k4: '', k5: '', k6: '', proposedDate: '' },
      { label: 'ESE', partA: '20', partB: '65', partC: '15', totalMarks: '100', co1: '', co2: '', co3: '', co4: '', co5: '', k1: '', k2: '', k3: '', k4: '', k5: '', k6: '', proposedDate: '' },
    ],
  };
}

export function createDefaultLectureNotes(): LectureNotesPayload {
  return {
    items: [{ particulars: 'Lecture Notes for All Units', link: '' }],
  };
}

export function createDefaultCourseFeedback(): CourseFeedbackPayload {
  return {
    degreeBranch: 'B.E. / Civil Engineering',
    rows: COURSE_FEEDBACK_QUESTIONS.map(() => ({ excellent: '', veryGood: '', good: '', fair: '', poor: '' })),
  };
}

export function createDefaultFacultyFeedback(): FacultyFeedbackPayload {
  return {
    degreeBranch: 'B.E. / Civil Engineering',
    feedbackNumber: '1',
    rows: FACULTY_FEEDBACK_QUESTIONS.map(() => ({ excellent: '', veryGood: '', good: '', fair: '', poor: '' })),
  };
}

export function createDefaultCommitteeMinutes(): CommitteeMinutesPayload {
  return {
    dateTime: '',
    members: [
      { className: '', facultyDesignation: '' },
      { className: '', facultyDesignation: '' },
    ],
    agenda: COMMITTEE_AGENDA_ITEMS.map((_, idx) => ({
      minutes: '',
      targetDate: '',
      ...(idx === 2 ? { lectureNote: '', tutorialNote: '' } : {}),
    })),
  };
}

export function createDefaultAssignmentQp(): AssignmentQpPayload {
  return {
    dateOfIssue: '',
    maxMarks: '40',
    dateOfSubmission: '',
    questions: [1, 2, 3, 4].map((qNo) => ({ qNo, question: '', co: `CO${qNo}`, blLevel: 'K3' })),
  };
}

export function createDefaultAnswerKey(title: string): AnswerKeyPayload {
  return { title, content: '', notes: '' };
}

export function createDefaultCiatQp(num: '1' | '2' | '3', yearSem = '', academicYear = ''): CiatQpPayload {
  const parts = yearSem.split('/');
  return {
    ciatNumber: num,
    yearLabel: parts[0]?.trim() || '',
    semesterLabel: parts[1]?.trim() || '',
    dateAndSession: '',
    duration: '1 Hr 45 Mins',
    maxMarks: '60',
    academicYearLabel: academicYear || '2026 – 2027 (ODD)',
    sectionA: Array.from({ length: 10 }, (_, idx) => ({
      qNo: idx + 1,
      question: '',
      marks: '02',
      bt: '',
      co: '',
    })),
    sectionB: [
      { qNo: 11, aQuestion: '', aMarks: '16', aBt: '', aCo: '', bQuestion: '', bMarks: '16', bBt: '', bCo: '' },
      { qNo: 12, aQuestion: '', aMarks: '16', aBt: '', aCo: '', bQuestion: '', bMarks: '16', bBt: '', bCo: '' },
      { qNo: 13, aQuestion: '', aMarks: '08', aBt: '', aCo: '', bQuestion: '', bMarks: '08', bBt: '', bCo: '' },
    ],
  };
}

export function createDefaultRetestSlowLearners(academicYear = '2026-2027 (ODD SEMESTER)'): RetestSlowLearnersPayload {
  return {
    retestTitle: 'CONTINUOUS INTERNAL ASSESSMENT RETEST',
    retestDate: '',
    academicBanner: `ACADEMIC YEAR ${academicYear}`,
  };
}

export function createDefaultRemedialMeasures(): RemedialMeasuresPayload {
  return {
    rows: [
      { testName: 'CIAT - I', failurePercent: '', remedialMeasures: '', hodRemarks: '' },
      { testName: 'CIAT - II', failurePercent: '', remedialMeasures: '', hodRemarks: '' },
      { testName: 'Optional / Re-test', failurePercent: '', remedialMeasures: '', hodRemarks: '' },
      { testName: 'End Semester', failurePercent: '', remedialMeasures: '', hodRemarks: '' },
    ],
  };
}

export const OFFICIAL_EVEN_2026_27_HOLIDAYS: CalendarHoliday[] = [
  { date: '2026-12-12', label: 'Holiday (Saturday)' },
  { date: '2026-12-25', label: 'Christmas' },
  { date: '2026-12-26', label: 'Holiday (4th Saturday)' },
  { date: '2027-01-01', label: 'New Year' },
  { date: '2027-01-02', label: 'Holiday (Saturday)' },
  { date: '2027-01-13', label: 'Pongal Holidays' },
  { date: '2027-01-14', label: 'Pongal Holidays' },
  { date: '2027-01-15', label: 'Pongal Holidays' },
  { date: '2027-01-16', label: 'Pongal Holidays' },
  { date: '2027-01-17', label: 'Pongal Holidays (Sun)' },
  { date: '2027-01-22', label: 'Thaipusam' },
  { date: '2027-01-26', label: 'Republic Day' },
  { date: '2027-02-13', label: 'Holiday (Saturday)' },
  { date: '2027-02-27', label: 'Holiday (4th Saturday)' },
  { date: '2027-03-10', label: 'Ramzan' },
  { date: '2027-03-13', label: 'Holiday (Saturday)' },
  { date: '2027-03-26', label: 'Good Friday' },
  { date: '2027-03-27', label: 'Holiday (4th Saturday)' },
  { date: '2027-04-07', label: 'Telugu New Year' },
  { date: '2027-04-10', label: 'Holiday (Saturday)' },
  { date: '2027-04-14', label: "Tamil New Year & Dr. B.R. Ambedkar's Birthday" },
  { date: '2027-04-19', label: 'Mahaveer Jayanthi' },
  { date: '2027-04-24', label: 'Holiday (4th Saturday)' },
  { date: '2027-05-01', label: 'May Day' },
  { date: '2027-05-22', label: 'Holiday (4th Saturday)' },
  { date: '2027-06-05', label: 'Holiday (Saturday)' },
  { date: '2027-06-15', label: 'Muharram' },
  { date: '2027-06-19', label: 'Holiday (Saturday)' },
];

const OFFICIAL_EVEN_2026_27_MEETINGS: Array<{ label: string; rounds: string }> = [
  { label: 'Course Coordinators Meeting', rounds: 'I: 04.01–06.01.2027 · II: 22.02–24.02.2027 · III: 01.04–03.04.2027' },
  { label: 'Class Committee Meeting', rounds: 'I: 25.01–29.01.2027 · II: 24.02–26.02.2027 · III: 15.04–17.04.2027' },
  { label: 'IQAC Audit', rounds: 'I: 22.03–30.03.2027 · II: 26.05–29.05.2027' },
];

export function createOfficialEven2026YearCalendar(year: 'II' | 'III'): YearCalendarEntry {
  const isSecond = year === 'II';
  return {
    year,
    semesterLabel: isSecond ? 'IV' : 'VI',
    semesterStart: isSecond ? '2026-12-28' : '2027-01-04',
    semesterEnd: '2027-05-15',
    ciat1Date: '2027-03-05',
    ciat1EndDate: '2027-03-08',
    ciat1QpSubmission: '2027-02-26',
    ciat2Date: '2027-05-11',
    ciat2EndDate: '2027-05-13',
    ciat2QpSubmission: '2027-05-06',
    ciat3Date: '',
    assignment1Issue: '',
    assignment1Submission: '',
    assignment2Issue: '',
    assignment2Submission: '',
    eseDate: '2027-05-25',
    retestDate: '',
    holidays: OFFICIAL_EVEN_2026_27_HOLIDAYS.map((h) => ({ ...h })),
    notes: isSecond
      ? 'Plan A · Dec: 4, Jan: 18, Feb: 22, Mar: 23, Apr: 21, May: 12 (Total: 100 working days) · CIAT-I Marks Entry: 11.03.2027 · Consolidated CIAT-I: 12.03.2027 · Consolidated CIAT-II: 15.05.2027'
      : 'Plan A · Jan: 18, Feb: 22, Mar: 23, Apr: 21, May: 12 (Total: 96 working days) · CIAT-I Marks Entry: 11.03.2027 · Consolidated CIAT-I: 12.03.2027 · Consolidated CIAT-II: 15.05.2027',
    planLabel: `Plan A · ${year} Year Even Sem 2026–2027`,
    totalWorkingDays: isSecond ? 100 : 96,
    courseRegPeriod: isSecond ? '28.12.2026 – 31.12.2026' : '04.01.2027 – 07.01.2027',
    blockTeachingPeriod: '04.01.2027 – 09.01.2027',
    modelLabPeriod: '26.04.2027 – 30.04.2027',
    practicalExamPeriod: '17.05.2027 – 21.05.2027',
    attendanceSubmission: '17.05.2027',
    meetingsSummary: OFFICIAL_EVEN_2026_27_MEETINGS.map((m) => ({ ...m })),
    sourceFileName: isSecond
      ? 'II_Year_Academic_Schedule_Even_Sem_2026-27_Signed.pdf'
      : 'III_Year_Academic_Schedule_Even_Sem_2026-27_Signed.pdf',
    sourceFileUrl: isSecond
      ? '/assets/aistudio/II_Year_Academic_Schedule_Even_Sem_2026-27_Signed__2__cd13145d.pdf'
      : '/assets/aistudio/III_Year_Academic_Schedule_Even_Sem_2026-27_Signed__1__894cc1a7.pdf',
  };
}

export function createDefaultYearCalendar(year: AcademicYearKey): YearCalendarEntry {
  if (year === 'II' || year === 'III') {
    return createOfficialEven2026YearCalendar(year);
  }
  const defaultSem = year === 'I' ? 'II' : 'VIII';
  return {
    year,
    semesterLabel: defaultSem,
    semesterStart: '',
    semesterEnd: '',
    ciat1Date: '',
    ciat2Date: '',
    ciat3Date: '',
    assignment1Issue: '',
    assignment1Submission: '',
    assignment2Issue: '',
    assignment2Submission: '',
    eseDate: '',
    retestDate: '',
    holidays: OFFICIAL_EVEN_2026_27_HOLIDAYS.map((h) => ({ ...h })),
    notes: '',
  };
}

export function createDefaultAllYearCalendar(academicYearLabel = '2026-2027 (EVEN)'): AllYearAcademicCalendar {
  return {
    academicYearLabel,
    years: {
      I: createDefaultYearCalendar('I'),
      II: createOfficialEven2026YearCalendar('II'),
      III: createOfficialEven2026YearCalendar('III'),
      IV: createDefaultYearCalendar('IV'),
    },
  };
}

export function mergeOfficialEven2026Schedules(existing: AllYearAcademicCalendar): AllYearAcademicCalendar {
  return {
    ...existing,
    academicYearLabel: '2026-2027 (EVEN)',
    years: {
      ...existing.years,
      II: createOfficialEven2026YearCalendar('II'),
      III: createOfficialEven2026YearCalendar('III'),
    },
  };
}

export function createDefaultTemplateConfig(): TemplateConfig {
  return {
    boldLines: true,
    institutionCellText: 'INTERNAL QUALITY ASSURANCE CELL',
    departmentLineOverride: '',
    tocHeadingLine1: 'TABLE OF CONTENTS FOR COURSE FILE',
    tocHeadingLine2: 'THEORY',
    titleOverrides: {},
    tocLabelOverrides: {},
    signatureLabelOverrides: {},
    feedbackShowStudentSign: true,
    feedbackStudentSignRows: 1,
    showDigitalSignatures: true,
  };
}

export function resolveAcademicYearKey(yearSem?: string): AcademicYearKey {
  const s = (yearSem || '').trim().toUpperCase();
  if (/^(IV|4)\b/.test(s) || /\/(VII|VIII|7|8)\b/.test(s)) return 'IV';
  if (/^(III|3)\b/.test(s) || /\/(V|VI|5|6)\b/.test(s)) return 'III';
  if (/^(II|2)\b/.test(s) || /\/(III|IV|3|4)\b/.test(s)) return 'II';
  return 'I';
}

export function formatIsoToDmy(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [y, m, d] = iso.split('-');
  return `${d}.${m}.${y}`;
}

// ---------------------------------------------------------------------------
// Student Monitoring & Understanding Tracker (Synced to Section 2 & Section 5)
// ---------------------------------------------------------------------------

export type AttendanceStatus = 'P' | 'L' | 'A'; // Present / Late / Absent
export type RecallLevel = 'S' | 'B' | 'W'; // Strong / Brush-Up / Weak
export type AttentionLevel = 'A' | 'P' | 'D'; // Active / Passive / Distracted
export type NumericalReadiness = 'I' | 'G' | 'S'; // Independent / Guided / Struggling
export type DoubtLevel = 'H' | 'M' | 'N'; // High / Moderate / None
export type NotesAccuracy = 'C' | 'P' | 'I'; // Complete / Partial / Incomplete
export type ExitTicketStatus = 'D' | 'P' | 'R'; // Done / Pending / Re-do
export type TutorialAbility = 'D' | 'V' | 'N'; // Demonstrated / Developing / Needs Support
export type MasteryStatus = 'M' | 'P' | 'A'; // Mastered / Progressing / At-Risk
export type UnderstandingScore = 1 | 2 | 3 | 4 | 5;

export interface StudentPeriodEntry {
  att: AttendanceStatus; // 1. Attendance & Punctuality
  rec: RecallLevel; // 2. Prerequisite Concept Recall
  foc: AttentionLevel; // 3. Classroom Attention & Focus
  cla: UnderstandingScore; // 4. Conceptual Clarity — Core Theory (1–5)
  der: UnderstandingScore; // 5. Derivation / Analytical Step Comprehension (1–5)
  num: NumericalReadiness; // 6. Numerical Problem-Solving Readiness
  dbt: DoubtLevel; // 7. In-Class Doubt Asking & Interaction
  nts: NotesAccuracy; // 8. Note-Taking & Engineering Sketch/Diagram Accuracy
  ext: ExitTicketStatus; // 9. Daily Micro-Task / Exit-Ticket Completion
  tut: TutorialAbility; // 10. Tutorial / Peer Application Ability
  mas: MasteryStatus; // 11. Overall Topic Mastery Status
  note?: string; // 12. Faculty Observation Note
}

export interface RemedialActionLog {
  id: string;
  date: string;
  topic: string;
  action: string;
  outcome: string;
}

export type StudentTaskTarget = 'at-risk' | 'progressing' | 'mastered' | 'all';

export interface StudentProgressTask {
  id: string;
  targetGroup: StudentTaskTarget;
  unit: LessonPlanRow['unit'];
  lessonRowId?: string;
  topic: string;
  title: string;
  instructions: string;
  source: 'lesson_plan' | 'syllabus' | 'custom';
  dueDate: string;
  createdAt: string;
  completedStudentIds: string[];
}

export interface StudentContactInfo {
  email?: string;
  whatsapp?: string;
}

export interface StudentMonitorData {
  /** Keyed by `${lessonRowId}` -> `${studentId}` -> compact 12-parameter entry */
  records: Record<string, Record<string, StudentPeriodEntry>>;
  /** Keyed by `${studentId}` -> dated remedial action notes */
  remedialLogs: Record<string, RemedialActionLog[]>;
  /** Keyed by `${studentId}` -> optional manual CIAT/assignment snapshot marks */
  marksOverlay?: Record<
    string,
    { ciat1?: number | ''; ciat2?: number | ''; assignment1?: number | ''; assignment2?: number | '' }
  >;
  /** Progress-based differentiated tasks linked to Lesson Plan & Syllabus */
  tasks?: StudentProgressTask[];
  /** Optional per-student contact directory for Gmail & WhatsApp outreach */
  contacts?: Record<string, StudentContactInfo>;
  /** Course Google Classroom link for quick task posting */
  googleClassroomUrl?: string;
  /** Course WhatsApp group label or invite note */
  whatsappGroupLabel?: string;
  /** Pinned priority students for close daily follow-up */
  pinnedStudentIds?: string[];
  /** Per-period session reflection / class takeaway notes */
  periodNotes?: Record<string, string>;
  /** Optional configurable monitoring alert thresholds */
  thresholds?: {
    weakClarityThreshold?: number;
    exitMissFlagCount?: number;
    consecutiveLowCount?: number;
  };
  updatedAt?: string;
}

// ---------------------------------------------------------------------------
// Syllabus & Lesson-Plan Assessment Planner (Sections 4, 5, 10–15 & 17)
// ---------------------------------------------------------------------------

export interface PlannedCiatPartAItem {
  qNo: number;
  unit: LessonPlanRow['unit'];
  topic: string;
  co: string;
  bt: string;
  marks: string;
  question: string;
  answerKey: string;
  markingScheme: string;
  isWeakTopic: boolean;
}

export interface PlannedCiatPartBItem {
  qNo: number;
  unit: LessonPlanRow['unit'];
  aTopic: string;
  aCo: string;
  aBt: string;
  aMarks: string;
  aQuestion: string;
  aAnswerKey: string;
  aMarkingScheme: string;
  aIsWeakTopic: boolean;
  bTopic: string;
  bCo: string;
  bBt: string;
  bMarks: string;
  bQuestion: string;
  bAnswerKey: string;
  bMarkingScheme: string;
  bIsWeakTopic: boolean;
}

export interface PlannedCiatPaper {
  ciatNumber: '1' | '2';
  partA: PlannedCiatPartAItem[];
  partB: PlannedCiatPartBItem[];
  showAnswerKey: boolean;
  generatedAt: string;
}

export type AssignmentCategory = 'Application / Design' | 'Step-by-Step Numerical' | 'Conceptual / Case';

export interface PlannedAssignmentItem {
  qNo: number;
  category: AssignmentCategory;
  unit: LessonPlanRow['unit'];
  topic: string;
  co: string;
  bt: string;
  marks: string;
  question: string;
  answerKey: string;
  markingScheme: string;
  isWeakTopic: boolean;
  isRemedialVariant: boolean;
}

export interface AssignmentSubmissionRecord {
  assignment1Submitted: boolean;
  assignment1Mark: number;
  assignment2Submitted: boolean;
  assignment2Mark: number;
  remarks: string;
}

export interface PlannedAssignmentSet {
  assignmentNumber: '1' | '2';
  remedialVariant: boolean;
  showAnswerKey: boolean;
  items: PlannedAssignmentItem[];
  generatedAt: string;
}

export interface AssessmentPlannerData {
  /** Number of Unit-III Lesson Plan periods assigned to CIAT-1 & Assignment-1 (remainder go to CIAT-2 & Assignment-2) */
  unit3SplitCount: number;
  ciat1: PlannedCiatPaper | null;
  ciat2: PlannedCiatPaper | null;
  assignment1: PlannedAssignmentSet | null;
  assignment2: PlannedAssignmentSet | null;
  /** Keyed by `${studentId}` */
  submissions: Record<string, AssignmentSubmissionRecord>;
  updatedAt?: string;
}

export type ExtraExportReportId = 'student_understanding_summary' | 'assessment_matrix';

export function createDefaultStudentPeriodEntry(): StudentPeriodEntry {
  return {
    att: 'P',
    rec: 'S',
    foc: 'A',
    cla: 4,
    der: 4,
    num: 'I',
    dbt: 'M',
    nts: 'C',
    ext: 'D',
    tut: 'D',
    mas: 'M',
  };
}

export function createDefaultStudentMonitor(existing?: StudentMonitorData | null): StudentMonitorData {
  return {
    records: existing?.records && typeof existing.records === 'object' ? existing.records : {},
    remedialLogs: existing?.remedialLogs && typeof existing.remedialLogs === 'object' ? existing.remedialLogs : {},
    marksOverlay: existing?.marksOverlay && typeof existing.marksOverlay === 'object' ? existing.marksOverlay : {},
    tasks: Array.isArray(existing?.tasks) ? existing.tasks : [],
    contacts: existing?.contacts && typeof existing.contacts === 'object' ? existing.contacts : {},
    googleClassroomUrl: typeof existing?.googleClassroomUrl === 'string' ? existing.googleClassroomUrl : '',
    whatsappGroupLabel: typeof existing?.whatsappGroupLabel === 'string' ? existing.whatsappGroupLabel : '',
    pinnedStudentIds: Array.isArray(existing?.pinnedStudentIds) ? existing.pinnedStudentIds : [],
    periodNotes: existing?.periodNotes && typeof existing.periodNotes === 'object' ? existing.periodNotes : {},
    thresholds: {
      weakClarityThreshold:
        typeof existing?.thresholds?.weakClarityThreshold === 'number'
          ? Math.max(2, Math.min(4.5, existing.thresholds.weakClarityThreshold))
          : 3.0,
      exitMissFlagCount:
        typeof existing?.thresholds?.exitMissFlagCount === 'number'
          ? Math.max(1, Math.min(6, Math.round(existing.thresholds.exitMissFlagCount)))
          : 2,
      consecutiveLowCount:
        typeof existing?.thresholds?.consecutiveLowCount === 'number'
          ? Math.max(2, Math.min(6, Math.round(existing.thresholds.consecutiveLowCount)))
          : 3,
    },
    updatedAt: existing?.updatedAt || '',
  };
}

export function createDefaultAssessmentPlanner(existing?: AssessmentPlannerData | null): AssessmentPlannerData {
  return {
    unit3SplitCount:
      typeof existing?.unit3SplitCount === 'number' && existing.unit3SplitCount >= 0
        ? Math.round(existing.unit3SplitCount)
        : 3,
    ciat1: existing?.ciat1 || null,
    ciat2: existing?.ciat2 || null,
    assignment1: existing?.assignment1 || null,
    assignment2: existing?.assignment2 || null,
    submissions: existing?.submissions && typeof existing.submissions === 'object' ? existing.submissions : {},
    updatedAt: existing?.updatedAt || '',
  };
}

