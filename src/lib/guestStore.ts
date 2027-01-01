import {
  type CourseBinder,
  createDefaultTocMeta,
  type DocType,
  type FacultyProfile,
  type FacultyTimetable,
  type StudentRecord,
} from '../types/iqac';

const STORAGE_KEY_PREFIX = 'sasurie_iqac_guest_workspace_v1_';

interface GuestWorkspaceSnapshot {
  profile: FacultyProfile | null;
  timetable: FacultyTimetable | null;
  courses: CourseBinder[];
  studentsByCourse: Record<string, StudentRecord[]>;
  docsByCourse: Record<string, Record<string, Record<string, unknown>>>;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clip(value: string | undefined | null, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function readSnapshot(uid: string): GuestWorkspaceSnapshot {
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_PREFIX}${uid}`);
    if (!raw) {
      return { profile: null, timetable: null, courses: [], studentsByCourse: {}, docsByCourse: {} };
    }
    const parsed = JSON.parse(raw) as Partial<GuestWorkspaceSnapshot>;
    return {
      profile: parsed.profile || null,
      timetable: parsed.timetable || null,
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      studentsByCourse: parsed.studentsByCourse && typeof parsed.studentsByCourse === 'object' ? parsed.studentsByCourse : {},
      docsByCourse: parsed.docsByCourse && typeof parsed.docsByCourse === 'object' ? parsed.docsByCourse : {},
    };
  } catch {
    return { profile: null, timetable: null, courses: [], studentsByCourse: {}, docsByCourse: {} };
  }
}

function writeSnapshot(uid: string, snapshot: GuestWorkspaceSnapshot): void {
  try {
    localStorage.setItem(`${STORAGE_KEY_PREFIX}${uid}`, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function getGuestProfile(uid: string): FacultyProfile | null {
  return readSnapshot(uid).profile;
}

export function saveGuestProfile(
  uid: string,
  profile: Omit<FacultyProfile, 'createdAt' | 'updatedAt'>,
): FacultyProfile {
  const snap = readSnapshot(uid);
  const clean: FacultyProfile = {
    ownerId: uid,
    displayName: clip(profile.displayName || 'Guest Faculty', 120),
    email: clip(profile.email || '', 200),
    designation: clip(profile.designation || 'Assistant Professor', 120),
    department: clip(profile.department || 'Civil Engineering', 150),
    defaultAcademicYear: clip(profile.defaultAcademicYear || '2026-2027 (ODD)', 60),
    hodTitle: clip(profile.hodTitle || 'HoD/Civil', 80),
  };
  snap.profile = clean;
  writeSnapshot(uid, snap);
  return clean;
}

export function getGuestTimetable(uid: string): FacultyTimetable | null {
  return readSnapshot(uid).timetable;
}

export function saveGuestTimetable(
  uid: string,
  input: Omit<FacultyTimetable, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string },
): FacultyTimetable {
  const snap = readSnapshot(uid);
  const saved: FacultyTimetable = {
    id: input.id && /^[a-zA-Z0-9_-]+$/.test(input.id) ? input.id : makeId('gtt'),
    ownerId: uid,
    department: clip(input.department, 150),
    academicYear: clip(input.academicYear, 60),
    facultyName: clip(input.facultyName, 150),
    designation: clip(input.designation, 120),
    workloadPerWeek: clip(input.workloadPerWeek, 40),
    wef: clip(input.wef, 60),
    classesHandled: clip(input.classesHandled, 200),
    slots: input.slots.slice(0, 42),
    courses: input.courses.slice(0, 20),
  };
  snap.timetable = saved;
  writeSnapshot(uid, snap);
  return saved;
}

export function listGuestCourses(uid: string): CourseBinder[] {
  return readSnapshot(uid).courses;
}

export function createGuestCourseBinder(
  uid: string,
  data: Omit<CourseBinder, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): CourseBinder {
  const snap = readSnapshot(uid);
  const created: CourseBinder = {
    ...data,
    id: makeId('gcourse'),
    ownerId: uid,
    code: clip(data.code || 'COURSE', 40),
    title: clip(data.title || 'Untitled Course', 200),
    tocMeta: data.tocMeta || createDefaultTocMeta(),
  };
  snap.courses.push(created);
  writeSnapshot(uid, snap);
  return created;
}

export function updateGuestCourseDetails(
  uid: string,
  courseId: string,
  patch: Partial<CourseBinder>,
): void {
  const snap = readSnapshot(uid);
  snap.courses = snap.courses.map((c) => (c.id === courseId ? { ...c, ...patch } : c));
  writeSnapshot(uid, snap);
}

export function updateGuestCourseTocMeta(
  uid: string,
  courseId: string,
  tocMeta: CourseBinder['tocMeta'],
): void {
  const snap = readSnapshot(uid);
  snap.courses = snap.courses.map((c) => (c.id === courseId ? { ...c, tocMeta } : c));
  writeSnapshot(uid, snap);
}

export function saveGuestStudentMonitorData(
  uid: string,
  courseId: string,
  currentTocMeta: CourseBinder['tocMeta'],
  studentMonitor: NonNullable<CourseBinder['tocMeta']['studentMonitor']>,
): CourseBinder['tocMeta'] {
  const nextMeta: CourseBinder['tocMeta'] = {
    ...currentTocMeta,
    studentMonitor: {
      ...studentMonitor,
      updatedAt: new Date().toISOString(),
    },
  };
  updateGuestCourseTocMeta(uid, courseId, nextMeta);
  return nextMeta;
}

export function saveGuestAssessmentPlannerData(
  uid: string,
  courseId: string,
  currentTocMeta: CourseBinder['tocMeta'],
  assessmentPlanner: NonNullable<CourseBinder['tocMeta']['assessmentPlanner']>,
): CourseBinder['tocMeta'] {
  const nextMeta: CourseBinder['tocMeta'] = {
    ...currentTocMeta,
    assessmentPlanner: {
      ...assessmentPlanner,
      updatedAt: new Date().toISOString(),
    },
  };
  updateGuestCourseTocMeta(uid, courseId, nextMeta);
  return nextMeta;
}

export function bulkUpdateGuestStudentsSlowLearnerFlags(
  uid: string,
  courseId: string,
  updates: Array<{ studentId: string; isSlowLearner: boolean; retestAttended: boolean; remarks?: string }>,
): void {
  if (updates.length === 0) return;
  const snap = readSnapshot(uid);
  const byId = new Map(updates.map((u) => [u.studentId, u]));
  const current = snap.studentsByCourse[courseId] || [];
  snap.studentsByCourse[courseId] = current.map((s) => {
    const u = byId.get(s.id);
    if (!u) return s;
    return {
      ...s,
      isSlowLearner: Boolean(u.isSlowLearner),
      retestAttended: Boolean(u.retestAttended),
      remarks: u.remarks !== undefined ? clip(u.remarks, 200) : s.remarks,
    };
  });
  writeSnapshot(uid, snap);
}

export function deleteGuestCourseBinder(uid: string, courseId: string): void {
  const snap = readSnapshot(uid);
  snap.courses = snap.courses.filter((c) => c.id !== courseId);
  delete snap.studentsByCourse[courseId];
  delete snap.docsByCourse[courseId];
  writeSnapshot(uid, snap);
}

export function syncGuestCoursesFromTimetable(
  uid: string,
  timetable: FacultyTimetable,
): { created: number; updated: number; courses: CourseBinder[] } {
  const snap = readSnapshot(uid);
  let created = 0;
  let updated = 0;
  const resulting = [...snap.courses];
  const normalize = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  for (const row of timetable.courses) {
    const codeNorm = normalize(row.code);
    if (!codeNorm) continue;
    const typeUp = row.type.trim().toUpperCase();
    if (['LH', 'MH', 'S'].includes(typeUp)) continue;

    const idx = resulting.findIndex(
      (c) => normalize(c.code) === codeNorm && normalize(c.yearSem) === normalize(row.yearSem),
    );
    if (idx >= 0) {
      resulting[idx] = {
        ...resulting[idx],
        timetableId: timetable.id,
        title: row.title || resulting[idx].title,
        abbrev: row.abbrev || resulting[idx].abbrev,
        type: row.type || resulting[idx].type,
        department: timetable.department || resulting[idx].department,
        academicYear: timetable.academicYear || resulting[idx].academicYear,
        facultyName: timetable.facultyName || resulting[idx].facultyName,
        designation: timetable.designation || resulting[idx].designation,
        credits: row.credit || resulting[idx].credits,
        weeklyHours: Math.max(0, Math.min(40, Math.round(Number(row.hours) || resulting[idx].weeklyHours || 0))),
      };
      updated += 1;
    } else {
      const creditsStr = clip(row.credit || '3', 10);
      resulting.push({
        id: makeId('gcourse'),
        ownerId: uid,
        timetableId: timetable.id,
        code: clip(row.code, 40),
        title: clip(row.title || row.code, 200),
        abbrev: clip(row.abbrev, 30),
        type: clip(row.type || 'T', 20),
        yearSem: clip(row.yearSem, 40),
        department: clip(timetable.department || 'Civil Engineering', 150),
        studentDepartment: clip(timetable.department || 'Civil Engineering', 150),
        academicYear: clip(timetable.academicYear || '2026-2027 (ODD)', 60),
        facultyName: clip(timetable.facultyName, 150),
        designation: clip(timetable.designation, 120),
        lectureHall: '',
        groupCode: '',
        credits: creditsStr,
        ltpc: `${creditsStr || '3'}-0-0-${creditsStr || '3'}`,
        weeklyHours: Math.max(0, Math.min(40, Math.round(Number(row.hours) || 0))),
        semesterStart: '',
        semesterEnd: '',
        excludedDates: [],
        tocMeta: createDefaultTocMeta(),
      });
      created += 1;
    }
  }

  snap.courses = resulting;
  writeSnapshot(uid, snap);
  return { created, updated, courses: resulting };
}

export function listGuestStudents(uid: string, courseId: string): StudentRecord[] {
  const list = readSnapshot(uid).studentsByCourse[courseId] || [];
  return [...list].sort((a, b) => a.orderIndex - b.orderIndex);
}

export function addGuestStudent(
  uid: string,
  courseId: string,
  student: Pick<StudentRecord, 'regNo' | 'name' | 'residence' | 'remarks' | 'orderIndex'>,
): StudentRecord {
  const snap = readSnapshot(uid);
  const created: StudentRecord = {
    id: makeId('gstu'),
    ownerId: uid,
    courseId,
    regNo: clip(student.regNo || 'REG', 40),
    name: clip(student.name || 'Student', 150),
    residence: ['Day Scholar', 'Hosteller', ''].includes(student.residence) ? student.residence : '',
    remarks: clip(student.remarks, 200),
    isSlowLearner: false,
    retestAttended: false,
    assignmentContent: 0,
    assignmentPresentation: 0,
    assignmentTimeliness: 0,
    orderIndex: Math.max(0, Math.min(500, Math.round(Number(student.orderIndex) || 0))),
  };
  const current = snap.studentsByCourse[courseId] || [];
  snap.studentsByCourse[courseId] = [...current, created];
  writeSnapshot(uid, snap);
  return created;
}

export function bulkAddGuestStudents(
  uid: string,
  courseId: string,
  entries: Array<{ regNo: string; name: string; residence?: 'Day Scholar' | 'Hosteller' | ''; remarks?: string }>,
  startIndex: number,
): StudentRecord[] {
  const snap = readSnapshot(uid);
  const created: StudentRecord[] = entries.slice(0, 120).map((entry, idx) => ({
    id: makeId(`gs${idx}`),
    ownerId: uid,
    courseId,
    regNo: clip(entry.regNo || `REG${startIndex + idx + 1}`, 40),
    name: clip(entry.name || 'Student', 150),
    residence: entry.residence && ['Day Scholar', 'Hosteller'].includes(entry.residence) ? entry.residence : '',
    remarks: clip(entry.remarks, 200),
    isSlowLearner: false,
    retestAttended: false,
    assignmentContent: 0,
    assignmentPresentation: 0,
    assignmentTimeliness: 0,
    orderIndex: Math.max(0, Math.min(500, startIndex + idx)),
  }));
  const current = snap.studentsByCourse[courseId] || [];
  snap.studentsByCourse[courseId] = [...current, ...created];
  writeSnapshot(uid, snap);
  return created;
}

export function updateGuestStudentProfile(
  uid: string,
  courseId: string,
  studentId: string,
  updates: Pick<StudentRecord, 'regNo' | 'name' | 'residence' | 'remarks' | 'orderIndex'>,
): void {
  const snap = readSnapshot(uid);
  const current = snap.studentsByCourse[courseId] || [];
  snap.studentsByCourse[courseId] = current.map((s) =>
    s.id === studentId
      ? {
          ...s,
          regNo: clip(updates.regNo || 'REG', 40),
          name: clip(updates.name || 'Student', 150),
          residence: ['Day Scholar', 'Hosteller', ''].includes(updates.residence) ? updates.residence : '',
          remarks: clip(updates.remarks, 200),
          orderIndex: Math.max(0, Math.min(500, Math.round(Number(updates.orderIndex) || 0))),
        }
      : s,
  );
  writeSnapshot(uid, snap);
}

export function updateGuestStudentAssessment(
  uid: string,
  courseId: string,
  studentId: string,
  updates: Pick<
    StudentRecord,
    'isSlowLearner' | 'retestAttended' | 'assignmentContent' | 'assignmentPresentation' | 'assignmentTimeliness' | 'remarks'
  >,
): void {
  const snap = readSnapshot(uid);
  const current = snap.studentsByCourse[courseId] || [];
  snap.studentsByCourse[courseId] = current.map((s) =>
    s.id === studentId
      ? {
          ...s,
          isSlowLearner: Boolean(updates.isSlowLearner),
          retestAttended: Boolean(updates.retestAttended),
          assignmentContent: Math.max(0, Math.min(20, Number(updates.assignmentContent) || 0)),
          assignmentPresentation: Math.max(0, Math.min(10, Number(updates.assignmentPresentation) || 0)),
          assignmentTimeliness: Math.max(0, Math.min(10, Number(updates.assignmentTimeliness) || 0)),
          remarks: clip(updates.remarks, 200),
        }
      : s,
  );
  writeSnapshot(uid, snap);
}

export function deleteGuestStudent(uid: string, courseId: string, studentId: string): void {
  const snap = readSnapshot(uid);
  const current = snap.studentsByCourse[courseId] || [];
  snap.studentsByCourse[courseId] = current.filter((s) => s.id !== studentId);
  writeSnapshot(uid, snap);
}

export function listGuestCourseDocuments(
  uid: string,
  courseId: string,
): Record<string, Record<string, unknown>> {
  return readSnapshot(uid).docsByCourse[courseId] || {};
}

export function saveGuestCourseDocument(
  uid: string,
  courseId: string,
  docType: DocType,
  payload: Record<string, unknown>,
): void {
  const snap = readSnapshot(uid);
  if (!snap.docsByCourse[courseId]) {
    snap.docsByCourse[courseId] = {};
  }
  snap.docsByCourse[courseId][docType] = payload;
  writeSnapshot(uid, snap);
}
