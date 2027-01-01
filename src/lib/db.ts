import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  type CourseBinder,
  createDefaultTocMeta,
  type DocType,
  type FacultyProfile,
  type FacultyTimetable,
  type StudentRecord,
  type TimetableCourseRow,
  type TimetableSlot,
} from '../types/iqac';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function clip(value: string | undefined | null, maxLen: number): string {
  return String(value ?? '').trim().slice(0, maxLen);
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}-${Date.now().toString(36)}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Not signed in');
  return uid;
}

// 1. Faculty Profile
export async function getFacultyProfile(uid: string): Promise<FacultyProfile | null> {
  const path = `facultyProfiles/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'facultyProfiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as FacultyProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFacultyProfile(
  profile: Omit<FacultyProfile, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
): Promise<FacultyProfile> {
  const uid = requireUid();
  const path = `facultyProfiles/${uid}`;
  const clean: Record<string, unknown> = {
    ownerId: uid,
    displayName: clip(profile.displayName || auth.currentUser?.displayName || 'Faculty Member', 120),
    email: clip(profile.email || auth.currentUser?.email || '', 200),
    designation: clip(profile.designation || 'Assistant Professor', 120),
    department: clip(profile.department || 'Civil Engineering', 150),
    defaultAcademicYear: clip(profile.defaultAcademicYear || '2026-2027 (ODD)', 60),
    hodTitle: clip(profile.hodTitle || 'HoD/Civil', 80),
    updatedAt: serverTimestamp(),
  };
  try {
    if (isNew) {
      await setDoc(doc(db, 'facultyProfiles', uid), {
        ...clean,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'facultyProfiles', uid), clean);
    }
    return {
      ownerId: uid,
      displayName: clean.displayName as string,
      email: clean.email as string,
      designation: clean.designation as string,
      department: clean.department as string,
      defaultAcademicYear: clean.defaultAcademicYear as string,
      hodTitle: clean.hodTitle as string,
    };
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

// 2. Faculty Timetables
export async function listTimetables(uid: string): Promise<FacultyTimetable[]> {
  const path = 'timetables';
  try {
    const q = query(collection(db, 'timetables'), where('ownerId', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FacultyTimetable, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveTimetable(
  input: Omit<FacultyTimetable, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string },
): Promise<FacultyTimetable> {
  const uid = requireUid();
  const id = input.id && /^[a-zA-Z0-9_-]+$/.test(input.id) ? input.id : makeDocId('tt');
  const isNew = !input.id;
  const path = `timetables/${id}`;

  const cleanSlots: TimetableSlot[] = input.slots.slice(0, 42).map((s) => ({
    day: s.day,
    period: Math.min(7, Math.max(1, Math.round(Number(s.period) || 1))),
    code: clip(s.code, 40),
    abbrev: clip(s.abbrev, 30),
    classLabel: clip(s.classLabel, 40),
    room: clip(s.room, 40),
    type: clip(s.type, 20),
  }));

  const cleanCourses: TimetableCourseRow[] = input.courses.slice(0, 20).map((c) => ({
    type: clip(c.type || 'T', 20),
    yearSem: clip(c.yearSem, 40),
    code: clip(c.code, 40),
    title: clip(c.title, 200),
    abbrev: clip(c.abbrev, 30),
    credit: clip(c.credit, 10),
    hours: Math.max(0, Math.min(40, Math.round(Number(c.hours) || 0))),
  }));

  const payload = {
    department: clip(input.department, 150),
    academicYear: clip(input.academicYear, 60),
    facultyName: clip(input.facultyName, 150),
    designation: clip(input.designation, 120),
    workloadPerWeek: clip(input.workloadPerWeek, 40),
    wef: clip(input.wef, 60),
    classesHandled: clip(input.classesHandled, 200),
    slots: cleanSlots,
    courses: cleanCourses,
    updatedAt: serverTimestamp(),
  };

  try {
    if (isNew) {
      await setDoc(doc(db, 'timetables', id), {
        ownerId: uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'timetables', id), payload);
    }
    return {
      id,
      ownerId: uid,
      ...payload,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function deleteTimetable(id: string): Promise<void> {
  const path = `timetables/${id}`;
  try {
    await deleteDoc(doc(db, 'timetables', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// 3. Course Binders
export async function listCourses(uid: string): Promise<CourseBinder[]> {
  const path = 'courses';
  try {
    const q = query(collection(db, 'courses'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CourseBinder, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCourseBinder(
  data: Omit<CourseBinder, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
): Promise<CourseBinder> {
  const uid = requireUid();
  const id = makeDocId('course');
  const path = `courses/${id}`;

  const clean = {
    ownerId: uid,
    timetableId: clip(data.timetableId, 128),
    code: clip(data.code || 'COURSE', 40),
    title: clip(data.title || 'Untitled Course', 200),
    abbrev: clip(data.abbrev, 30),
    type: clip(data.type || 'T', 20),
    yearSem: clip(data.yearSem, 40),
    department: clip(data.department || 'Civil Engineering', 150),
    studentDepartment: clip(data.studentDepartment || data.department || 'Civil Engineering', 150),
    academicYear: clip(data.academicYear, 60),
    facultyName: clip(data.facultyName, 150),
    designation: clip(data.designation, 120),
    lectureHall: clip(data.lectureHall, 60),
    groupCode: clip(data.groupCode, 40),
    credits: clip(data.credits, 10),
    ltpc: clip(data.ltpc || '3-0-0-3', 30),
    weeklyHours: Math.max(0, Math.min(40, Math.round(Number(data.weeklyHours) || 0))),
    semesterStart: clip(data.semesterStart, 20),
    semesterEnd: clip(data.semesterEnd, 20),
    excludedDates: (data.excludedDates || []).slice(0, 80).map((d) => clip(d, 20)),
    tocMeta: data.tocMeta || createDefaultTocMeta(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'courses', id), clean);
    return {
      id,
      ...clean,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCourseDetails(
  courseId: string,
  updates: Partial<
    Pick<
      CourseBinder,
      | 'timetableId'
      | 'code'
      | 'title'
      | 'abbrev'
      | 'type'
      | 'yearSem'
      | 'department'
      | 'studentDepartment'
      | 'academicYear'
      | 'facultyName'
      | 'designation'
      | 'lectureHall'
      | 'groupCode'
      | 'credits'
      | 'ltpc'
      | 'weeklyHours'
      | 'semesterStart'
      | 'semesterEnd'
      | 'excludedDates'
    >
  >,
): Promise<void> {
  const path = `courses/${courseId}`;
  const clean: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.timetableId !== undefined) clean.timetableId = clip(updates.timetableId, 128);
  if (updates.code !== undefined) clean.code = clip(updates.code || 'COURSE', 40);
  if (updates.title !== undefined) clean.title = clip(updates.title || 'Untitled Course', 200);
  if (updates.abbrev !== undefined) clean.abbrev = clip(updates.abbrev, 30);
  if (updates.type !== undefined) clean.type = clip(updates.type, 20);
  if (updates.yearSem !== undefined) clean.yearSem = clip(updates.yearSem, 40);
  if (updates.department !== undefined) clean.department = clip(updates.department, 150);
  if (updates.studentDepartment !== undefined) clean.studentDepartment = clip(updates.studentDepartment, 150);
  if (updates.academicYear !== undefined) clean.academicYear = clip(updates.academicYear, 60);
  if (updates.facultyName !== undefined) clean.facultyName = clip(updates.facultyName, 150);
  if (updates.designation !== undefined) clean.designation = clip(updates.designation, 120);
  if (updates.lectureHall !== undefined) clean.lectureHall = clip(updates.lectureHall, 60);
  if (updates.groupCode !== undefined) clean.groupCode = clip(updates.groupCode, 40);
  if (updates.credits !== undefined) clean.credits = clip(updates.credits, 10);
  if (updates.ltpc !== undefined) clean.ltpc = clip(updates.ltpc, 30);
  if (updates.weeklyHours !== undefined) {
    clean.weeklyHours = Math.max(0, Math.min(40, Math.round(Number(updates.weeklyHours) || 0)));
  }
  if (updates.semesterStart !== undefined) clean.semesterStart = clip(updates.semesterStart, 20);
  if (updates.semesterEnd !== undefined) clean.semesterEnd = clip(updates.semesterEnd, 20);
  if (updates.excludedDates !== undefined) {
    clean.excludedDates = updates.excludedDates.slice(0, 80).map((d) => clip(d, 20));
  }

  try {
    await updateDoc(doc(db, 'courses', courseId), clean);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateCourseTocMeta(courseId: string, tocMeta: CourseBinder['tocMeta']): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId), {
      tocMeta,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveStudentMonitorData(
  courseId: string,
  currentTocMeta: CourseBinder['tocMeta'],
  studentMonitor: NonNullable<CourseBinder['tocMeta']['studentMonitor']>,
): Promise<CourseBinder['tocMeta']> {
  const nextMeta: CourseBinder['tocMeta'] = {
    ...currentTocMeta,
    studentMonitor: {
      ...studentMonitor,
      updatedAt: new Date().toISOString(),
    },
  };
  await updateCourseTocMeta(courseId, nextMeta);
  return nextMeta;
}

export async function saveAssessmentPlannerData(
  courseId: string,
  currentTocMeta: CourseBinder['tocMeta'],
  assessmentPlanner: NonNullable<CourseBinder['tocMeta']['assessmentPlanner']>,
): Promise<CourseBinder['tocMeta']> {
  const nextMeta: CourseBinder['tocMeta'] = {
    ...currentTocMeta,
    assessmentPlanner: {
      ...assessmentPlanner,
      updatedAt: new Date().toISOString(),
    },
  };
  await updateCourseTocMeta(courseId, nextMeta);
  return nextMeta;
}

export async function bulkUpdateStudentsSlowLearnerFlags(
  courseId: string,
  updates: Array<{ studentId: string; isSlowLearner: boolean; retestAttended: boolean; remarks?: string }>,
): Promise<void> {
  if (updates.length === 0) return;
  const path = `courses/${courseId}/students`;
  const batch = writeBatch(db);
  updates.slice(0, 120).forEach((u) => {
    const patch: Record<string, unknown> = {
      isSlowLearner: Boolean(u.isSlowLearner),
      retestAttended: Boolean(u.retestAttended),
      updatedAt: serverTimestamp(),
    };
    if (u.remarks !== undefined) {
      patch.remarks = clip(u.remarks, 200);
    }
    batch.update(doc(db, 'courses', courseId, 'students', u.studentId), patch);
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCourseBinder(courseId: string): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Batch sync Timetable Course Summary rows into Course Binders (creates missing, updates linked)
export async function syncCoursesFromTimetable(
  timetable: FacultyTimetable,
  existingCourses: CourseBinder[],
): Promise<{ created: number; updated: number; courses: CourseBinder[] }> {
  const uid = requireUid();
  const batch = writeBatch(db);
  let created = 0;
  let updated = 0;
  const resulting: CourseBinder[] = [...existingCourses];

  const normalize = (s: string) => s.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  for (const row of timetable.courses) {
    const codeNorm = normalize(row.code);
    if (!codeNorm) continue;
    // Skip non-academic breaks/library/mentor/sports unless faculty wants them explicitly
    const typeUp = row.type.trim().toUpperCase();
    if (['LH', 'MH', 'S'].includes(typeUp)) continue;

    const existing = resulting.find(
      (c) => normalize(c.code) === codeNorm && normalize(c.yearSem) === normalize(row.yearSem),
    );

    if (existing) {
      batch.update(doc(db, 'courses', existing.id), {
        timetableId: timetable.id,
        title: clip(row.title || existing.title, 200),
        abbrev: clip(row.abbrev || existing.abbrev, 30),
        type: clip(row.type || existing.type, 20),
        department: clip(timetable.department || existing.department, 150),
        academicYear: clip(timetable.academicYear || existing.academicYear, 60),
        facultyName: clip(timetable.facultyName || existing.facultyName, 150),
        designation: clip(timetable.designation || existing.designation, 120),
        credits: clip(row.credit || existing.credits, 10),
        weeklyHours: Math.max(0, Math.min(40, Math.round(Number(row.hours) || existing.weeklyHours || 0))),
        updatedAt: serverTimestamp(),
      });
      const idx = resulting.findIndex((c) => c.id === existing.id);
      if (idx >= 0) {
        resulting[idx] = {
          ...existing,
          timetableId: timetable.id,
          title: row.title || existing.title,
          abbrev: row.abbrev || existing.abbrev,
          type: row.type || existing.type,
          department: timetable.department || existing.department,
          academicYear: timetable.academicYear || existing.academicYear,
          facultyName: timetable.facultyName || existing.facultyName,
          designation: timetable.designation || existing.designation,
          credits: row.credit || existing.credits,
          weeklyHours: Math.max(0, Math.min(40, Math.round(Number(row.hours) || existing.weeklyHours || 0))),
        };
      }
      updated += 1;
    } else {
      const id = makeDocId('course');
      const creditsStr = clip(row.credit || '3', 10);
      const docData = {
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
        excludedDates: [] as string[],
        tocMeta: createDefaultTocMeta(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, 'courses', id), docData);
      resulting.push({ id, ...docData, createdAt: undefined, updatedAt: undefined });
      created += 1;
    }
  }

  try {
    if (created > 0 || updated > 0) {
      await batch.commit();
    }
    return { created, updated, courses: resulting };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'courses');
  }
}

// 4. Students subcollection
export async function listStudents(courseId: string): Promise<StudentRecord[]> {
  const uid = requireUid();
  const path = `courses/${courseId}/students`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'students'),
      where('ownerId', '==', uid),
      orderBy('orderIndex', 'asc'),
      limit(200),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentRecord, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addStudent(
  courseId: string,
  student: Pick<StudentRecord, 'regNo' | 'name' | 'residence' | 'remarks' | 'orderIndex'>,
): Promise<StudentRecord> {
  const uid = requireUid();
  const id = makeDocId('stu');
  const path = `courses/${courseId}/students/${id}`;
  const clean = {
    ownerId: uid,
    courseId,
    regNo: clip(student.regNo || 'REG', 40),
    name: clip(student.name || 'Student', 150),
    residence: (['Day Scholar', 'Hosteller', ''].includes(student.residence) ? student.residence : '') as
      | 'Day Scholar'
      | 'Hosteller'
      | '',
    remarks: clip(student.remarks, 200),
    isSlowLearner: false,
    retestAttended: false,
    assignmentContent: 0,
    assignmentPresentation: 0,
    assignmentTimeliness: 0,
    orderIndex: Math.max(0, Math.min(500, Math.round(Number(student.orderIndex) || 0))),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'courses', courseId, 'students', id), clean);
    return { id, ...clean, createdAt: undefined, updatedAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function bulkAddStudents(
  courseId: string,
  entries: Array<{ regNo: string; name: string; residence?: 'Day Scholar' | 'Hosteller' | ''; remarks?: string }>,
  startIndex: number,
): Promise<StudentRecord[]> {
  const uid = requireUid();
  const path = `courses/${courseId}/students`;
  const batch = writeBatch(db);
  const created: StudentRecord[] = [];
  const slice = entries.slice(0, 120);

  slice.forEach((entry, idx) => {
    const id = makeDocId(`s${idx}`);
    const orderIndex = Math.max(0, Math.min(500, startIndex + idx));
    const clean = {
      ownerId: uid,
      courseId,
      regNo: clip(entry.regNo || `REG${orderIndex + 1}`, 40),
      name: clip(entry.name || 'Student', 150),
      residence: (entry.residence && ['Day Scholar', 'Hosteller'].includes(entry.residence)
        ? entry.residence
        : '') as 'Day Scholar' | 'Hosteller' | '',
      remarks: clip(entry.remarks, 200),
      isSlowLearner: false,
      retestAttended: false,
      assignmentContent: 0,
      assignmentPresentation: 0,
      assignmentTimeliness: 0,
      orderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(doc(db, 'courses', courseId, 'students', id), clean);
    created.push({ id, ...clean, createdAt: undefined, updatedAt: undefined });
  });

  try {
    if (created.length > 0) await batch.commit();
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateStudentProfile(
  courseId: string,
  studentId: string,
  updates: Pick<StudentRecord, 'regNo' | 'name' | 'residence' | 'remarks' | 'orderIndex'>,
): Promise<void> {
  const path = `courses/${courseId}/students/${studentId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId, 'students', studentId), {
      regNo: clip(updates.regNo || 'REG', 40),
      name: clip(updates.name || 'Student', 150),
      residence: ['Day Scholar', 'Hosteller', ''].includes(updates.residence) ? updates.residence : '',
      remarks: clip(updates.remarks, 200),
      orderIndex: Math.max(0, Math.min(500, Math.round(Number(updates.orderIndex) || 0))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStudentAssessment(
  courseId: string,
  studentId: string,
  updates: Pick<
    StudentRecord,
    'isSlowLearner' | 'retestAttended' | 'assignmentContent' | 'assignmentPresentation' | 'assignmentTimeliness' | 'remarks'
  >,
): Promise<void> {
  const path = `courses/${courseId}/students/${studentId}`;
  try {
    await updateDoc(doc(db, 'courses', courseId, 'students', studentId), {
      isSlowLearner: Boolean(updates.isSlowLearner),
      retestAttended: Boolean(updates.retestAttended),
      assignmentContent: Math.max(0, Math.min(20, Number(updates.assignmentContent) || 0)),
      assignmentPresentation: Math.max(0, Math.min(10, Number(updates.assignmentPresentation) || 0)),
      assignmentTimeliness: Math.max(0, Math.min(10, Number(updates.assignmentTimeliness) || 0)),
      remarks: clip(updates.remarks, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudent(courseId: string, studentId: string): Promise<void> {
  const path = `courses/${courseId}/students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// 5. Course IQAC Documents subcollection
export async function listCourseDocuments(
  courseId: string,
): Promise<Record<string, Record<string, unknown>>> {
  const uid = requireUid();
  const path = `courses/${courseId}/documents`;
  try {
    const q = query(
      collection(db, 'courses', courseId, 'documents'),
      where('ownerId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    const map: Record<string, Record<string, unknown>> = {};
    snap.docs.forEach((d) => {
      const data = d.data() as { payload?: Record<string, unknown> };
      if (data?.payload) {
        map[d.id] = data.payload;
      }
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCourseDocument(
  courseId: string,
  docType: DocType,
  payload: Record<string, unknown>,
  existsInDb: boolean,
): Promise<void> {
  const uid = requireUid();
  const path = `courses/${courseId}/documents/${docType}`;
  try {
    if (existsInDb) {
      await updateDoc(doc(db, 'courses', courseId, 'documents', docType), {
        payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'courses', courseId, 'documents', docType), {
        ownerId: uid,
        courseId,
        docType,
        payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, existsInDb ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}
