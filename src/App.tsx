import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Eye,
  FileDown,
  FileStack,
  Loader2,
  LogOut,
  MailCheck,
  Menu,
  Pencil,
  PenTool,
  Plus,
  Printer,
  Redo2,
  Save,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  type AllYearAcademicCalendar,
  type AssessmentPlannerData,
  BINDER_SECTIONS,
  type AnswerKeyPayload,
  type AssignmentQpPayload,
  type BinderSectionGroup,
  type BinderSectionId,
  type CiatQpPayload,
  type CommitteeMinutesPayload,
  type CourseBinder,
  type CourseFeedbackPayload,
  createDefaultAllYearCalendar,
  createDefaultAnswerKey,
  createDefaultAssessmentPlanner,
  createDefaultAssignmentQp,
  createDefaultCiatQp,
  createDefaultCommitteeMinutes,
  createDefaultCourseFeedback,
  createDefaultFacultyFeedback,
  createDefaultLectureNotes,
  createDefaultLessonPlan,
  createDefaultRemedialMeasures,
  createDefaultRetestSlowLearners,
  createDefaultStudentMonitor,
  createDefaultSyllabus,
  createDefaultTemplateConfig,
  createDefaultTocMeta,
  type DigitalSignaturesMap,
  type DocType,
  type ExtraExportReportId,
  type FacultyFeedbackPayload,
  type FacultyProfile,
  type FacultyTimetable,
  type IndexOnlySectionId,
  type LectureNotesPayload,
  type LessonPlanPayload,
  type PlannedAssignmentSet,
  type PlannedCiatPaper,
  type RemedialMeasuresPayload,
  resolveAcademicYearKey,
  type RetestSlowLearnersPayload,
  type StudentMonitorData,
  type StudentRecord,
  type SyllabusPayload,
  type TemplateConfig,
  type UploadedAttachment,
} from './types/iqac';
import {
  addStudent,
  bulkAddStudents,
  bulkUpdateStudentsSlowLearnerFlags,
  createCourseBinder,
  deleteCourseBinder,
  deleteStudent,
  getFacultyProfile,
  listCourseDocuments,
  listCourses,
  listStudents,
  listTimetables,
  saveAssessmentPlannerData,
  saveCourseDocument,
  saveFacultyProfile,
  saveStudentMonitorData,
  saveTimetable,
  syncCoursesFromTimetable,
  updateCourseDetails,
  updateCourseTocMeta,
  updateStudentAssessment,
  updateStudentProfile,
} from './lib/db';
import {
  auth,
  clearDocsAccessToken,
  completeGoogleRedirectSignIn,
  FIREBASE_PROJECT_ID,
  googleProvider,
  isEmbeddedFrame,
  mapAuthError,
  refreshAuthVerification,
  registerWithEmail,
  resendVerificationEmail,
  sendResetEmail,
  setDocsAccessToken,
  signInWithEmail,
  signInWithGoogleRedirect,
} from './lib/firebase';
import { clearGuestToken, type GuestSession } from './lib/guestAuth';
import {
  addGuestStudent,
  bulkAddGuestStudents,
  bulkUpdateGuestStudentsSlowLearnerFlags,
  createGuestCourseBinder,
  deleteGuestCourseBinder,
  deleteGuestStudent,
  getGuestProfile,
  getGuestTimetable,
  listGuestCourseDocuments,
  listGuestCourses,
  listGuestStudents,
  saveGuestAssessmentPlannerData,
  saveGuestCourseDocument,
  saveGuestProfile,
  saveGuestStudentMonitorData,
  saveGuestTimetable,
  syncGuestCoursesFromTimetable,
  updateGuestCourseDetails,
  updateGuestCourseTocMeta,
  updateGuestStudentAssessment,
  updateGuestStudentProfile,
} from './lib/guestStore';
import {
  downloadAssessmentMatrixWord,
  downloadContainerAsWord,
  downloadMonitorSummaryWord,
} from './lib/exportWord';
import {
  downloadAssessmentMatrixPdf,
  downloadContainerAsPdf,
  downloadMonitorSummaryPdf,
} from './lib/exportPdf';
import {
  buildRemedialFromWeakTopics,
  computeMonitorAnalytics,
  plannedAssignmentToAnswerKeyPayload,
  plannedAssignmentToQpPayload,
  plannedCiatToAnswerKeyPayload,
  plannedCiatToQpPayload,
} from './lib/studentAnalytics';
import { triggerPrintWithOrientation } from './lib/print';
import { LESSON_UNITS, type LessonUnit } from './lib/tablePaste';
import { getCourseWeeklySlots } from './lib/scheduler';
import { type ParameterCheckItem, runFullParameterAudit } from './lib/validation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DocumentUploadPanel } from './components/DocumentUploadPanel';
import { GoogleDocsPanel } from './components/GoogleDocsPanel';
import { GuestLoginPanel } from './components/GuestLoginPanel';
import { type ManualCourseDraft, ManualCourseModal } from './components/ManualCourseModal';
import { ParameterCheckModal } from './components/ParameterCheckModal';
import { TimetableView } from './components/TimetableView';
import { LessonPlanEditor } from './components/LessonPlanEditor';
import {
  AnswerKeyEditor,
  AssessmentPlannerPanel,
  AssignmentEvalEditor,
  AssignmentQpEditor,
  CiatQpEditor,
  CommitteeMinutesEditor,
  FeedbackEditor,
  LectureNotesEditor,
  NominalListEditor,
  RemedialEditor,
  RetestSlowLearnersEditor,
  SyllabusEditor,
  TocEditor,
} from './components/CourseBinderEditors';
import { StudentMonitorView } from './components/StudentMonitorView';
import { UndoRedoControls } from './components/UndoRedoControls';
import { ThemeToggleButton } from './components/ThemeToggleButton';
import { WorkspaceHistoryBridge } from './context/WorkspaceUiContext';
import {
  AnswerKeyPrintSheet,
  AssignmentEvalPrintSheet,
  AssignmentQpPrintSheet,
  CiatQpPrintSheet,
  CommitteeMeetingPrintSheet,
  CourseFeedbackPrintSheet,
  FacultyFeedbackPrintSheet,
  GenericIndexCoverSheet,
  LectureNotesPrintSheet,
  LessonPlanPrintSheet,
  NominalListPrintSheet,
  RemedialPrintSheet,
  RetestSlowLearnersPrintSheet,
  SyllabusPrintSheet,
  TimetablePrintSheet,
  TocPrintSheet,
} from './components/print/PrintSheets';
import {
  AssessmentMatrixPrintSheet,
  StudentUnderstandingSummaryPrintSheet,
} from './components/print/MonitorPrintSheets';
import { IqacConfigProvider } from './context/IqacConfigContext';
import { AcademicCalendarView } from './components/AcademicCalendarView';
import { BatchPrintModal } from './components/BatchPrintModal';
import { ProfileModal } from './components/ProfileModal';
import { TemplateSettingsModal } from './components/TemplateSettingsModal';

function makeBlankTimetable(profile: FacultyProfile): FacultyTimetable {
  return {
    id: '',
    ownerId: profile.ownerId,
    department: profile.department || 'Civil Engineering',
    academicYear: profile.defaultAcademicYear || '2026-2027 (ODD)',
    facultyName: profile.displayName || '',
    designation: profile.designation || 'Assistant Professor',
    workloadPerWeek: '',
    wef: '',
    classesHandled: '',
    slots: [],
    courses: [],
  };
}

function getDefaultDocPayload(docType: DocType, course: CourseBinder): Record<string, unknown> {
  switch (docType) {
    case 'syllabus':
      return createDefaultSyllabus() as unknown as Record<string, unknown>;
    case 'lesson_plan':
      return createDefaultLessonPlan() as unknown as Record<string, unknown>;
    case 'lecture_notes':
      return createDefaultLectureNotes() as unknown as Record<string, unknown>;
    case 'course_feedback':
      return createDefaultCourseFeedback() as unknown as Record<string, unknown>;
    case 'faculty_feedback':
      return createDefaultFacultyFeedback() as unknown as Record<string, unknown>;
    case 'committee_minutes':
      return createDefaultCommitteeMinutes() as unknown as Record<string, unknown>;
    case 'assignment_qp':
      return createDefaultAssignmentQp() as unknown as Record<string, unknown>;
    case 'assignment_answer_key':
      return createDefaultAnswerKey('ASSIGNMENT ANSWER KEY') as unknown as Record<string, unknown>;
    case 'ciat_qp_1':
      return createDefaultCiatQp('1', course.yearSem, course.academicYear) as unknown as Record<string, unknown>;
    case 'ciat_qp_2':
      return createDefaultCiatQp('2', course.yearSem, course.academicYear) as unknown as Record<string, unknown>;
    case 'ciat_qp_3':
      return createDefaultCiatQp('3', course.yearSem, course.academicYear) as unknown as Record<string, unknown>;
    case 'ciat_answer_key_1':
      return createDefaultAnswerKey('CIAT-1 ANSWER KEY') as unknown as Record<string, unknown>;
    case 'ciat_answer_key_2':
      return createDefaultAnswerKey('CIAT-2 ANSWER KEY') as unknown as Record<string, unknown>;
    case 'ciat_answer_key_3':
      return createDefaultAnswerKey('CIAT-3 ANSWER KEY') as unknown as Record<string, unknown>;
    case 'retest_slow_learners':
      return createDefaultRetestSlowLearners(course.academicYear) as unknown as Record<string, unknown>;
    case 'remedial_measures':
      return createDefaultRemedialMeasures() as unknown as Record<string, unknown>;
  }
}

const INDEX_ONLY_SECTIONS: Set<string> = new Set<IndexOnlySectionId>([
  'tutorial',
  'innovative_tl',
  'course_end_survey',
  'consolidated_marks',
  'course_record',
  'co_attainment',
  'co_po_attainment',
  'iqac_audit',
]);

function isIndexOnlySection(section: BinderSectionId): section is IndexOnlySectionId {
  return INDEX_ONLY_SECTIONS.has(section);
}

function sectionToDocType(section: BinderSectionId): DocType | null {
  if (
    section === 'toc' ||
    section === 'timetable' ||
    section === 'nominal_list' ||
    section === 'assignment_eval' ||
    isIndexOnlySection(section)
  ) {
    return null;
  }
  return section;
}

interface ToastItem {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}

function CourseFileApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [guestSession, setGuestSession] = useState<GuestSession | null>(null);
  const [quickEntryMode, setQuickEntryMode] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const localUid = !user ? (guestSession?.user.uid || (quickEntryMode ? 'local_quick_entry' : '')) : '';
  const isGuest = Boolean(localUid);
  const activeUid = user?.uid || localUid;

  const [profile, setProfile] = useState<FacultyProfile | null>(null);
  const [timetable, setTimetable] = useState<FacultyTimetable | null>(null);
  const [courses, setCourses] = useState<CourseBinder[]>([]);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);

  const [activeView, setActiveView] = useState<'timetable' | 'calendar' | 'binder' | 'monitor'>('timetable');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [activeSection, setActiveSection] = useState<BinderSectionId>('toc');
  const [previewMode, setPreviewMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [docsMap, setDocsMap] = useState<Record<string, Record<string, unknown>>>({});
  const [persistedDocKeys, setPersistedDocKeys] = useState<Set<string>>(new Set());
  const [loadingCourseData, setLoadingCourseData] = useState(false);
  const [selectedEvalStudentId, setSelectedEvalStudentId] = useState('');

  const [savingTimetable, setSavingTimetable] = useState(false);
  const [syncingCourses, setSyncingCourses] = useState(false);
  const [savingDoc, setSavingDoc] = useState(false);
  const [dirtyDocs, setDirtyDocs] = useState<Set<string>>(new Set());

  // Undo / Redo history per active document/view (tracks manual edits + bulk pastes)
  const historyRef = useRef<Map<string, { past: unknown[]; future: unknown[]; lastPushAt: number }>>(new Map());
  const [historyTick, setHistoryTick] = useState(0);

  const [academicCalendar, setAcademicCalendar] = useState<AllYearAcademicCalendar>(() =>
    createDefaultAllYearCalendar(),
  );
  const [defaultTemplateConfig, setDefaultTemplateConfig] = useState<TemplateConfig>(() =>
    createDefaultTemplateConfig(),
  );
  const [defaultSignatures, setDefaultSignatures] = useState<DigitalSignaturesMap>({});
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateModalTab, setTemplateModalTab] = useState<'lines' | 'titles' | 'signatures'>('lines');

  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [checkModalOpen, setCheckModalOpen] = useState(false);
  const [batchPrintOpen, setBatchPrintOpen] = useState(false);
  const [batchPrintIds, setBatchPrintIds] = useState<BinderSectionId[] | null>(null);
  const [batchWordIds, setBatchWordIds] = useState<BinderSectionId[] | null>(null);
  const [batchExtraReports, setBatchExtraReports] = useState<ExtraExportReportId[]>([]);
  const [savingMonitor, setSavingMonitor] = useState(false);
  const [savingPlanner, setSavingPlanner] = useState(false);
  const [plannerExpanded, setPlannerExpanded] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [newCourseModalOpen, setNewCourseModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'register'>('signin');
  const [showGuestAuth, setShowGuestAuth] = useState(false);
  const [showEmailAuth, setShowEmailAuth] = useState(false);
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const activeExportRef = useRef<HTMLDivElement | null>(null);
  const batchWordRef = useRef<HTMLDivElement | null>(null);
  const monitorSummaryRef = useRef<HTMLDivElement | null>(null);
  const assessmentMatrixRef = useRef<HTMLDivElement | null>(null);

  const toast = useCallback((message: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  // Auth listener & redirect sign-in completion (for standalone/mobile deployments)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setIsEmailVerified(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
    });
    if (!isEmbeddedFrame()) {
      void completeGoogleRedirectSignIn().catch((err) => {
        const msg = mapAuthError(err);
        setAuthError(msg);
      });
    }
    return unsub;
  }, []);

  // Load local per-user preferences (academic calendar, template defaults, digital signatures)
  useEffect(() => {
    if (!activeUid) return;
    try {
      const raw = localStorage.getItem(`sasurie_iqac_prefs_${activeUid}`);
      if (!raw) {
        setAcademicCalendar(createDefaultAllYearCalendar());
        return;
      }
      const parsed = JSON.parse(raw) as {
        academicCalendar?: AllYearAcademicCalendar;
        templateConfig?: TemplateConfig;
        signatures?: DigitalSignaturesMap;
      };
      if (parsed.academicCalendar?.years) {
        const def = createDefaultAllYearCalendar(parsed.academicCalendar.academicYearLabel || '2026-2027 (EVEN)');
        const hasIiData = Boolean(parsed.academicCalendar.years.II?.semesterStart);
        const hasIiiData = Boolean(parsed.academicCalendar.years.III?.semesterStart);
        setAcademicCalendar({
          ...def,
          ...parsed.academicCalendar,
          years: {
            I: parsed.academicCalendar.years.I || def.years.I,
            II: hasIiData ? parsed.academicCalendar.years.II : def.years.II,
            III: hasIiiData ? parsed.academicCalendar.years.III : def.years.III,
            IV: parsed.academicCalendar.years.IV || def.years.IV,
          },
        });
      }
      if (parsed.templateConfig) {
        setDefaultTemplateConfig({ ...createDefaultTemplateConfig(), ...parsed.templateConfig });
      }
      if (parsed.signatures) {
        setDefaultSignatures(parsed.signatures);
      }
    } catch {
      // Ignore corrupt localStorage prefs
    }
  }, [activeUid]);

  const persistLocalPrefs = useCallback(
    (patch: {
      academicCalendar?: AllYearAcademicCalendar;
      templateConfig?: TemplateConfig;
      signatures?: DigitalSignaturesMap;
    }) => {
      if (!activeUid) return;
      try {
        const key = `sasurie_iqac_prefs_${activeUid}`;
        const nextPayload = {
          academicCalendar: patch.academicCalendar ?? academicCalendar,
          templateConfig: patch.templateConfig ?? defaultTemplateConfig,
          signatures: patch.signatures ?? defaultSignatures,
        };
        localStorage.setItem(key, JSON.stringify(nextPayload));
      } catch {
        // Ignore quota errors
      }
    },
    [activeUid, academicCalendar, defaultTemplateConfig, defaultSignatures],
  );

  // Load workspace after login (Firebase cloud OR isolated local workspace)
  useEffect(() => {
    if (!authReady || (!user && !isGuest)) {
      setProfile(null);
      setTimetable(null);
      setCourses([]);
      return;
    }

    let cancelled = false;
    setLoadingWorkspace(true);

    (async () => {
      try {
        if (isGuest && localUid) {
          let prof = getGuestProfile(localUid);
          if (!prof) {
            prof = saveGuestProfile(localUid, {
              ownerId: localUid,
              displayName: guestSession?.user.displayName || 'Faculty Member',
              email: guestSession ? `${guestSession.user.username}@guest.local` : 'local@workspace',
              designation: 'Assistant Professor',
              department: 'Civil Engineering',
              defaultAcademicYear: '2026-2027 (ODD)',
              hodTitle: 'HoD/Civil',
            });
          }
          const savedTt = getGuestTimetable(localUid);
          const crs = listGuestCourses(localUid);
          if (cancelled) return;
          setProfile(prof);
          setTimetable(savedTt || makeBlankTimetable(prof));
          setCourses(crs);
          if (crs.length > 0 && !selectedCourseId) {
            setSelectedCourseId(crs[0].id);
          } else if (crs.length === 0 && quickEntryMode) {
            // Prompt immediate manual course entry without requiring a timetable
            setNewCourseModalOpen(true);
          }
          return;
        }

        if (!user) return;
        let prof = await getFacultyProfile(user.uid);
        if (!prof) {
          prof = await saveFacultyProfile(
            {
              ownerId: user.uid,
              displayName: user.displayName || 'Faculty Member',
              email: user.email || '',
              designation: 'Assistant Professor',
              department: 'Civil Engineering',
              defaultAcademicYear: '2026-2027 (ODD)',
              hodTitle: 'HoD/Civil',
            },
            true,
          );
        }
        const [tts, crs] = await Promise.all([listTimetables(user.uid), listCourses(user.uid)]);
        if (cancelled) return;
        setProfile(prof);
        setTimetable(tts[0] || makeBlankTimetable(prof));
        setCourses(crs);
        if (crs.length > 0 && !selectedCourseId) {
          setSelectedCourseId(crs[0].id);
        }
      } catch (err) {
        if (!cancelled) {
          toast(err instanceof Error ? err.message : 'Unable to load workspace.', 'error');
        }
      } finally {
        if (!cancelled) setLoadingWorkspace(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, guestSession, quickEntryMode, isGuest, localUid]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load active course students & documents
  useEffect(() => {
    if ((!user && !isGuest) || !selectedCourseId) {
      setStudents([]);
      setDocsMap({});
      setPersistedDocKeys(new Set());
      setDirtyDocs(new Set());
      return;
    }

    let cancelled = false;
    setLoadingCourseData(true);
    (async () => {
      try {
        if (isGuest && localUid) {
          const stu = listGuestStudents(localUid, selectedCourseId);
          const docs = listGuestCourseDocuments(localUid, selectedCourseId);
          if (cancelled) return;
          setStudents(stu);
          setDocsMap(docs);
          setPersistedDocKeys(new Set(Object.keys(docs)));
          setDirtyDocs(new Set());
          setSelectedEvalStudentId(stu[0]?.id || '');
          return;
        }
        const [stu, docs] = await Promise.all([listStudents(selectedCourseId), listCourseDocuments(selectedCourseId)]);
        if (cancelled) return;
        setStudents(stu);
        setDocsMap(docs);
        setPersistedDocKeys(new Set(Object.keys(docs)));
        setDirtyDocs(new Set());
        setSelectedEvalStudentId(stu[0]?.id || '');
      } catch (err) {
        if (!cancelled) toast(err instanceof Error ? err.message : 'Could not load course records.', 'error');
      } finally {
        if (!cancelled) setLoadingCourseData(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, isGuest, localUid, selectedCourseId, toast]);

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId],
  );

  const effectiveTemplateConfig = useMemo<TemplateConfig>(() => {
    const base = createDefaultTemplateConfig();
    const courseCfg = activeCourse?.tocMeta?.templateConfig;
    return {
      ...base,
      ...defaultTemplateConfig,
      ...(courseCfg || {}),
      titleOverrides: {
        ...(defaultTemplateConfig.titleOverrides || {}),
        ...(courseCfg?.titleOverrides || {}),
      },
      tocLabelOverrides: {
        ...(defaultTemplateConfig.tocLabelOverrides || {}),
        ...(courseCfg?.tocLabelOverrides || {}),
      },
      signatureLabelOverrides: {
        ...(defaultTemplateConfig.signatureLabelOverrides || {}),
        ...(courseCfg?.signatureLabelOverrides || {}),
      },
    };
  }, [defaultTemplateConfig, activeCourse?.tocMeta?.templateConfig]);

  const effectiveSignatures = useMemo<DigitalSignaturesMap>(
    () => ({
      ...defaultSignatures,
      ...(activeCourse?.tocMeta?.signatures || {}),
    }),
    [defaultSignatures, activeCourse?.tocMeta?.signatures],
  );

  const activeYearCalendar = useMemo(() => {
    if (!activeCourse) return null;
    const yr = resolveAcademicYearKey(activeCourse.yearSem);
    return academicCalendar.years[yr] || null;
  }, [academicCalendar, activeCourse]);

  const parameterAudit = useMemo(
    () =>
      runFullParameterAudit({
        email: user?.email || (guestSession ? `${guestSession.user.username}@guest.local` : quickEntryMode ? 'local@workspace' : ''),
        emailVerified: isGuest ? true : isEmailVerified,
        profile,
        timetable,
        course: activeCourse,
        yearCalendar: activeYearCalendar,
        students,
        docsMap,
        signatures: effectiveSignatures,
      }),
    [user?.email, guestSession, quickEntryMode, isGuest, isEmailVerified, profile, timetable, activeCourse, activeYearCalendar, students, docsMap, effectiveSignatures],
  );

  const linesClass = effectiveTemplateConfig.boldLines ? '' : 'iqac-standard-lines';

  const getDocPayload = useCallback(
    <T,>(docType: DocType): T => {
      if (docsMap[docType]) return docsMap[docType] as unknown as T;
      if (activeCourse) return getDefaultDocPayload(docType, activeCourse) as unknown as T;
      return {} as T;
    },
    [docsMap, activeCourse],
  );

  const cloneSnapshot = <T,>(value: T): T => {
    try {
      return JSON.parse(JSON.stringify(value)) as T;
    } catch {
      return value;
    }
  };

  const pushHistory = useCallback((key: string, prevValue: unknown, forceImmediate = false) => {
    if (!key || prevValue === undefined || prevValue === null) return;
    const now = Date.now();
    const existing = historyRef.current.get(key) || { past: [], future: [], lastPushAt: 0 };
    if (!forceImmediate && now - existing.lastPushAt < 550 && existing.past.length > 0) {
      // Collapse rapid keystrokes into one clean undo step
      existing.lastPushAt = now;
      existing.future = [];
      historyRef.current.set(key, existing);
      return;
    }
    const nextPast = [...existing.past, cloneSnapshot(prevValue)];
    if (nextPast.length > 50) nextPast.shift();
    historyRef.current.set(key, {
      past: nextPast,
      future: [],
      lastPushAt: now,
    });
    setHistoryTick((t) => t + 1);
  }, []);

  const setDocPayload = useCallback(
    (docType: DocType, payload: Record<string, unknown>) => {
      if (activeCourse) {
        const key = `doc:${activeCourse.id}:${docType}`;
        const prev = docsMap[docType] || (getDefaultDocPayload(docType, activeCourse) as unknown as Record<string, unknown>);
        const prevLen = JSON.stringify(prev).length;
        const nextLen = JSON.stringify(payload).length;
        // Always capture a separate undo step for bulk entries or large changes
        const isLargeChange = Math.abs(nextLen - prevLen) > 25;
        pushHistory(key, prev, isLargeChange);
      }
      setDocsMap((prev) => ({ ...prev, [docType]: payload }));
      setDirtyDocs((prev) => {
        const next = new Set(prev);
        next.add(docType);
        return next;
      });
    },
    [activeCourse, docsMap, pushHistory],
  );

  const handleTimetableChange = useCallback(
    (next: FacultyTimetable) => {
      if (timetable) {
        const isLargeChange =
          timetable.courses.length !== next.courses.length || timetable.slots.length !== next.slots.length;
        pushHistory('timetable', timetable, isLargeChange);
      }
      setTimetable(next);
    },
    [timetable, pushHistory],
  );

  const handleCalendarChange = useCallback(
    (next: AllYearAcademicCalendar) => {
      pushHistory('calendar', academicCalendar, false);
      setAcademicCalendar(next);
    },
    [academicCalendar, pushHistory],
  );

  const currentDocType = sectionToDocType(activeSection);
  const currentIsDirty = currentDocType ? dirtyDocs.has(currentDocType) : false;

  const activeHistoryKey =
    activeView === 'timetable'
      ? 'timetable'
      : activeView === 'calendar'
        ? 'calendar'
        : activeView === 'monitor' && activeCourse
          ? `monitor:${activeCourse.id}`
          : activeView === 'binder' && activeCourse && currentDocType
            ? `doc:${activeCourse.id}:${currentDocType}`
            : '';

  const activeHistory = activeHistoryKey ? historyRef.current.get(activeHistoryKey) : undefined;
  const undoCount = activeHistory?.past.length || 0;
  const redoCount = activeHistory?.future.length || 0;
  const canUndo = Boolean(historyTick >= 0 && activeHistoryKey && undoCount > 0 && !previewMode);
  const canRedo = Boolean(historyTick >= 0 && activeHistoryKey && redoCount > 0 && !previewMode);

  const handleUndo = useCallback(() => {
    if (!activeHistoryKey) return;
    const entry = historyRef.current.get(activeHistoryKey);
    if (!entry || entry.past.length === 0) return;
    const prevSnapshot = entry.past[entry.past.length - 1];
    entry.past = entry.past.slice(0, -1);

    if (activeHistoryKey === 'timetable' && timetable) {
      entry.future = [cloneSnapshot(timetable), ...entry.future].slice(0, 50);
      entry.lastPushAt = 0;
      setTimetable(prevSnapshot as FacultyTimetable);
      toast('Undid last timetable change.', 'info');
    } else if (activeHistoryKey === 'calendar') {
      entry.future = [cloneSnapshot(academicCalendar), ...entry.future].slice(0, 50);
      entry.lastPushAt = 0;
      setAcademicCalendar(prevSnapshot as AllYearAcademicCalendar);
      toast('Undid last academic calendar change.', 'info');
    } else if (activeHistoryKey.startsWith('monitor:') && activeCourse) {
      const currentVal = createDefaultStudentMonitor(activeCourse.tocMeta?.studentMonitor);
      entry.future = [cloneSnapshot(currentVal), ...entry.future].slice(0, 50);
      entry.lastPushAt = 0;
      const nextMeta = { ...activeCourse.tocMeta, studentMonitor: prevSnapshot as StudentMonitorData };
      setCourses((prev) => prev.map((c) => (c.id === activeCourse.id ? { ...c, tocMeta: nextMeta } : c)));
      toast('Undid last Student Monitor change.', 'info');
    } else if (activeCourse && currentDocType) {
      const currentVal =
        docsMap[currentDocType] ||
        (getDefaultDocPayload(currentDocType, activeCourse) as unknown as Record<string, unknown>);
      entry.future = [cloneSnapshot(currentVal), ...entry.future].slice(0, 50);
      entry.lastPushAt = 0;
      setDocsMap((prev) => ({ ...prev, [currentDocType]: prevSnapshot as Record<string, unknown> }));
      setDirtyDocs((prev) => {
        const next = new Set(prev);
        next.add(currentDocType);
        return next;
      });
      toast('Undid last edit.', 'info');
    }
    setHistoryTick((t) => t + 1);
  }, [activeHistoryKey, timetable, academicCalendar, activeCourse, currentDocType, docsMap, toast]);

  const handleRedo = useCallback(() => {
    if (!activeHistoryKey) return;
    const entry = historyRef.current.get(activeHistoryKey);
    if (!entry || entry.future.length === 0) return;
    const nextSnapshot = entry.future[0];
    entry.future = entry.future.slice(1);

    if (activeHistoryKey === 'timetable' && timetable) {
      entry.past = [...entry.past, cloneSnapshot(timetable)].slice(-50);
      entry.lastPushAt = 0;
      setTimetable(nextSnapshot as FacultyTimetable);
      toast('Redid timetable change.', 'info');
    } else if (activeHistoryKey === 'calendar') {
      entry.past = [...entry.past, cloneSnapshot(academicCalendar)].slice(-50);
      entry.lastPushAt = 0;
      setAcademicCalendar(nextSnapshot as AllYearAcademicCalendar);
      toast('Redid academic calendar change.', 'info');
    } else if (activeHistoryKey.startsWith('monitor:') && activeCourse) {
      const currentVal = createDefaultStudentMonitor(activeCourse.tocMeta?.studentMonitor);
      entry.past = [...entry.past, cloneSnapshot(currentVal)].slice(-50);
      entry.lastPushAt = 0;
      const nextMeta = { ...activeCourse.tocMeta, studentMonitor: nextSnapshot as StudentMonitorData };
      setCourses((prev) => prev.map((c) => (c.id === activeCourse.id ? { ...c, tocMeta: nextMeta } : c)));
      toast('Redid Student Monitor change.', 'info');
    } else if (activeCourse && currentDocType) {
      const currentVal =
        docsMap[currentDocType] ||
        (getDefaultDocPayload(currentDocType, activeCourse) as unknown as Record<string, unknown>);
      entry.past = [...entry.past, cloneSnapshot(currentVal)].slice(-50);
      entry.lastPushAt = 0;
      setDocsMap((prev) => ({ ...prev, [currentDocType]: nextSnapshot as Record<string, unknown> }));
      setDirtyDocs((prev) => {
        const next = new Set(prev);
        next.add(currentDocType);
        return next;
      });
      toast('Redid edit.', 'info');
    }
    setHistoryTick((t) => t + 1);
  }, [activeHistoryKey, timetable, academicCalendar, activeCourse, currentDocType, docsMap, toast]);

  useEffect(() => {
    if (!user && !isGuest) return;
    if (!activeHistoryKey || previewMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (!isMod || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || target?.isContentEditable) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (canUndo) {
          e.preventDefault();
          handleUndo();
        }
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (canRedo) {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, isGuest, activeHistoryKey, previewMode, canUndo, canRedo, handleUndo, handleRedo]);

  const autoTocStatus = useMemo<Record<string, 'Y' | 'N'>>(() => {
    const attachments = activeCourse?.tocMeta?.attachments || [];
    const hasUpload = (k: string) => attachments.some((a) => a.tocKey === k);
    const has = (k: string) => persistedDocKeys.has(k) || Boolean(docsMap[k]) || hasUpload(k);
    return {
      timetable: (timetable && timetable.courses.length > 0) || hasUpload('timetable') ? 'Y' : 'N',
      nominal_list: students.length > 0 || hasUpload('nominal_list') ? 'Y' : 'N',
      syllabus: has('syllabus') ? 'Y' : 'N',
      lesson_plan: has('lesson_plan') ? 'Y' : 'N',
      lecture_notes: has('lecture_notes') ? 'Y' : 'N',
      tutorial: hasUpload('tutorial') ? 'Y' : 'N',
      committee_minutes: has('committee_minutes') ? 'Y' : 'N',
      innovative_tl: has('lesson_plan') || hasUpload('innovative_tl') ? 'Y' : 'N',
      course_end_survey: hasUpload('course_end_survey') ? 'Y' : 'N',
      faculty_feedback: has('faculty_feedback') ? 'Y' : 'N',
      course_feedback: has('course_feedback') ? 'Y' : 'N',
      consolidated_marks: hasUpload('consolidated_marks') ? 'Y' : 'N',
      course_record: hasUpload('course_record') ? 'Y' : 'N',
      co_attainment: hasUpload('co_attainment') ? 'Y' : 'N',
      co_po_attainment: hasUpload('co_po_attainment') ? 'Y' : 'N',
      iqac_audit: hasUpload('iqac_audit') ? 'Y' : 'N',
    };
  }, [timetable, students.length, persistedDocKeys, docsMap, activeCourse]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    setAuthNotice('');
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const cred = GoogleAuthProvider.credentialFromResult(result);
      if (cred?.accessToken) {
        setDocsAccessToken(cred.accessToken);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-blocked' && !isEmbeddedFrame()) {
        try {
          await signInWithGoogleRedirect();
          return;
        } catch (redirErr) {
          const msg = mapAuthError(redirErr);
          setAuthError(msg);
          toast(msg, 'error');
        }
      } else {
        const msg = mapAuthError(err);
        setAuthError(msg);
        toast(msg, 'error');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleRedirectSignIn = async () => {
    setSigningIn(true);
    setAuthError('');
    setAuthNotice('');
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      const msg = mapAuthError(err);
      setAuthError(msg);
      toast(msg, 'error');
      setSigningIn(false);
    }
  };

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthNotice('');
    const cleanEmail = authEmail.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setAuthError('Please enter a valid email address.');
      return;
    }
    if (authPassword.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }
    if (authMode === 'register' && !authName.trim()) {
      setAuthError('Please enter your faculty name to create an account.');
      return;
    }

    setSigningIn(true);
    try {
      if (authMode === 'register') {
        await registerWithEmail(authName, cleanEmail, authPassword);
        toast('Account created! Please check your email inbox to verify before saving to cloud.', 'info');
      } else {
        await signInWithEmail(cleanEmail, authPassword);
      }
      setAuthPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSigningIn(false);
    }
  };

  const handleForgotPassword = async () => {
    setAuthError('');
    setAuthNotice('');
    try {
      await sendResetEmail(authEmail);
      setAuthNotice(`Password reset link sent to ${authEmail.trim()}. Check your inbox/spam folder.`);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not send password reset email.');
    }
  };

  const handleResendVerification = async () => {
    setVerifyingEmail(true);
    try {
      await resendVerificationEmail();
      toast('Verification email sent. Open the link in your inbox, then click Refresh.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not resend verification email.', 'error');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleRefreshVerification = async () => {
    setVerifyingEmail(true);
    try {
      const ok = await refreshAuthVerification();
      if (ok) {
        setIsEmailVerified(true);
        toast('Email verified! Cloud saving is now enabled.', 'success');
      } else {
        toast('Still not verified yet. Please click the link inside your verification email first.', 'info');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not refresh verification status.', 'error');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleAuditJump = (target: NonNullable<ParameterCheckItem['targetSection']>) => {
    if (target === 'profile') {
      setProfileModalOpen(true);
      return;
    }
    if (target === 'signatures') {
      setTemplateModalTab('signatures');
      setTemplateModalOpen(true);
      return;
    }
    if (target === 'timetable') {
      setActiveView('timetable');
      return;
    }
    if (target === 'calendar') {
      setActiveView('calendar');
      return;
    }
    setActiveView('binder');
    setActiveSection(target);
    setPreviewMode(false);
  };

  const handleSaveTimetable = async (tt: FacultyTimetable) => {
    setSavingTimetable(true);
    try {
      const saved = isGuest && localUid ? saveGuestTimetable(localUid, tt) : await saveTimetable(tt);
      setTimetable(saved);
      toast(isGuest ? 'Timetable saved locally in this browser.' : 'Individual Faculty Timetable saved to cloud.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save timetable.', 'error');
    } finally {
      setSavingTimetable(false);
    }
  };

  const handleSyncCourses = async (tt: FacultyTimetable) => {
    setSyncingCourses(true);
    try {
      const savedTt = isGuest && localUid ? saveGuestTimetable(localUid, tt) : await saveTimetable(tt);
      setTimetable(savedTt);
      const res =
        isGuest && localUid
          ? syncGuestCoursesFromTimetable(localUid, savedTt)
          : await syncCoursesFromTimetable(savedTt, courses);
      setCourses(res.courses);
      if (res.courses.length > 0 && !selectedCourseId) {
        setSelectedCourseId(res.courses[0].id);
      }
      toast(
        `Synced course binders: ${res.created} created, ${res.updated} updated from timetable.`,
        'success',
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not sync courses from timetable.', 'error');
    } finally {
      setSyncingCourses(false);
    }
  };

  const handleCreateManualCourse = async (draft: ManualCourseDraft) => {
    const input = {
      timetableId: timetable?.id || '',
      code: draft.code.trim().toUpperCase(),
      title: draft.title.trim(),
      abbrev: draft.abbrev.trim() || draft.code.trim().toUpperCase(),
      type: draft.type || 'T',
      yearSem: draft.yearSem.trim(),
      department: draft.department.trim() || profile?.department || 'Civil Engineering',
      studentDepartment: draft.studentDepartment.trim() || draft.department.trim() || 'Civil Engineering',
      academicYear: draft.academicYear.trim() || profile?.defaultAcademicYear || '2026-2027 (ODD)',
      facultyName: draft.facultyName.trim() || profile?.displayName || 'Faculty Member',
      designation: draft.designation.trim() || profile?.designation || 'Assistant Professor',
      lectureHall: draft.lectureHall.trim(),
      groupCode: draft.groupCode.trim(),
      credits: draft.credits.trim() || '3',
      ltpc: draft.ltpc.trim() || `${draft.credits.trim() || '3'}-0-0-${draft.credits.trim() || '3'}`,
      weeklyHours: Math.max(1, Math.min(40, Math.round(Number(draft.weeklyHours) || 4))),
      semesterStart: draft.semesterStart.trim(),
      semesterEnd: draft.semesterEnd.trim(),
      excludedDates: [],
      tocMeta: createDefaultTocMeta(),
    };
    const created =
      isGuest && localUid ? createGuestCourseBinder(localUid, input) : await createCourseBinder(input);
    setCourses((prev) => [...prev, created]);
    setSelectedCourseId(created.id);
    setActiveView('binder');
    setActiveSection('toc');
    setNewCourseModalOpen(false);
    toast(`Created course file binder for ${created.code} without a timetable.`, 'success');
  };

  const handleDeleteCourse = async (courseId: string) => {
    try {
      if (isGuest && localUid) {
        deleteGuestCourseBinder(localUid, courseId);
      } else {
        await deleteCourseBinder(courseId);
      }
      setCourses((prev) => prev.filter((c) => c.id !== courseId));
      if (selectedCourseId === courseId) {
        const next = courses.find((c) => c.id !== courseId);
        setSelectedCourseId(next?.id || '');
        if (!next) setActiveView('timetable');
      }
      toast('Course binder deleted.', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not delete course.', 'error');
    }
  };

  const handleCoursePatch = async (patch: Partial<CourseBinder>) => {
    if (!activeCourse) return;
    const updated = { ...activeCourse, ...patch };
    setCourses((prev) => prev.map((c) => (c.id === activeCourse.id ? updated : c)));
    try {
      if (isGuest && localUid) {
        updateGuestCourseDetails(localUid, activeCourse.id, patch);
      } else {
        await updateCourseDetails(activeCourse.id, patch);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save course details.', 'error');
    }
  };

  const handleTocMetaChange = async (tocMeta: CourseBinder['tocMeta']) => {
    if (!activeCourse) return;
    setCourses((prev) => prev.map((c) => (c.id === activeCourse.id ? { ...c, tocMeta } : c)));
    try {
      if (isGuest && localUid) {
        updateGuestCourseTocMeta(localUid, activeCourse.id, tocMeta);
      } else {
        await updateCourseTocMeta(activeCourse.id, tocMeta);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save Table of Contents.', 'error');
    }
  };

  const activeMonitorData = useMemo<StudentMonitorData>(
    () => createDefaultStudentMonitor(activeCourse?.tocMeta?.studentMonitor),
    [activeCourse?.tocMeta?.studentMonitor],
  );

  const activePlannerData = useMemo<AssessmentPlannerData>(
    () => createDefaultAssessmentPlanner(activeCourse?.tocMeta?.assessmentPlanner),
    [activeCourse?.tocMeta?.assessmentPlanner],
  );

  const handleMonitorChange = (next: StudentMonitorData) => {
    if (!activeCourse) return;
    const prev = createDefaultStudentMonitor(activeCourse.tocMeta?.studentMonitor);
    const prevLen = JSON.stringify(prev).length;
    const nextLen = JSON.stringify(next).length;
    const isLargeChange = Math.abs(nextLen - prevLen) > 40;
    pushHistory(`monitor:${activeCourse.id}`, prev, isLargeChange);
    const nextMeta = { ...activeCourse.tocMeta, studentMonitor: next };
    setCourses((prevCourses) => prevCourses.map((c) => (c.id === activeCourse.id ? { ...c, tocMeta: nextMeta } : c)));
  };

  const handleSaveMonitor = async (override?: StudentMonitorData) => {
    if (!activeCourse) return;
    setSavingMonitor(true);
    try {
      const payload = override || createDefaultStudentMonitor(activeCourse.tocMeta?.studentMonitor);
      const savedMeta =
        isGuest && localUid
          ? saveGuestStudentMonitorData(localUid, activeCourse.id, activeCourse.tocMeta, payload)
          : await saveStudentMonitorData(activeCourse.id, activeCourse.tocMeta, payload);
      setCourses((prev) => prev.map((c) => (c.id === activeCourse.id ? { ...c, tocMeta: savedMeta } : c)));
      toast('Student Understanding Monitor saved.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save Student Monitor.', 'error');
    } finally {
      setSavingMonitor(false);
    }
  };

  const handlePlannerChange = (next: AssessmentPlannerData) => {
    if (!activeCourse) return;
    const nextMeta = { ...activeCourse.tocMeta, assessmentPlanner: next };
    setCourses((prev) => prev.map((c) => (c.id === activeCourse.id ? { ...c, tocMeta: nextMeta } : c)));
  };

  const handleSavePlanner = async (override?: AssessmentPlannerData) => {
    if (!activeCourse) return;
    setSavingPlanner(true);
    try {
      const payload = override || createDefaultAssessmentPlanner(activeCourse.tocMeta?.assessmentPlanner);
      const savedMeta =
        isGuest && localUid
          ? saveGuestAssessmentPlannerData(localUid, activeCourse.id, activeCourse.tocMeta, payload)
          : await saveAssessmentPlannerData(activeCourse.id, activeCourse.tocMeta, payload);
      setCourses((prev) => prev.map((c) => (c.id === activeCourse.id ? { ...c, tocMeta: savedMeta } : c)));
      toast('Assessment Planner saved.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save Assessment Planner.', 'error');
    } finally {
      setSavingPlanner(false);
    }
  };

  const persistSingleDocDirect = async (docType: DocType, payload: Record<string, unknown>) => {
    if (!activeCourse) return;
    setDocPayload(docType, payload);
    if (isGuest && localUid) {
      saveGuestCourseDocument(localUid, activeCourse.id, docType, payload);
    } else {
      await saveCourseDocument(activeCourse.id, docType, payload, persistedDocKeys.has(docType));
    }
    setPersistedDocKeys((prev) => new Set(prev).add(docType));
    setDirtyDocs((prev) => {
      const next = new Set(prev);
      next.delete(docType);
      return next;
    });
  };

  const handleSyncAtRiskToRetest = async (flaggedStudentIds: string[], weakTopicSummary: string) => {
    if (!activeCourse) return;
    const flaggedSet = new Set(flaggedStudentIds);
    const updates = students
      .filter((s) => flaggedSet.has(s.id))
      .map((s) => ({
        studentId: s.id,
        isSlowLearner: true,
        retestAttended: true,
        remarks: s.remarks || (weakTopicSummary ? `Needs coaching: ${weakTopicSummary.slice(0, 140)}` : 'Flagged by Student Monitor'),
      }));
    if (updates.length === 0) {
      toast('No students currently flagged as At-Risk.', 'info');
      return;
    }
    try {
      if (isGuest && localUid) {
        bulkUpdateGuestStudentsSlowLearnerFlags(localUid, activeCourse.id, updates);
      } else {
        await bulkUpdateStudentsSlowLearnerFlags(activeCourse.id, updates);
      }
      const updateMap = new Map(updates.map((u) => [u.studentId, u]));
      setStudents((prev) =>
        prev.map((s) => {
          const u = updateMap.get(s.id);
          return u ? { ...s, isSlowLearner: true, retestAttended: true, remarks: u.remarks ?? s.remarks } : s;
        }),
      );
      toast(`Synced ${updates.length} At-Risk student(s) to Section 10 (Retest & Slow Learners).`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to sync At-Risk students.', 'error');
    }
  };

  const handlePushCiatToBinder = async (paper: PlannedCiatPaper) => {
    if (!activeCourse) return;
    const qpDoc: DocType = paper.ciatNumber === '1' ? 'ciat_qp_1' : 'ciat_qp_2';
    const akDoc: DocType = paper.ciatNumber === '1' ? 'ciat_answer_key_1' : 'ciat_answer_key_2';
    const existingQp = getDocPayload<CiatQpPayload>(qpDoc);
    const nextQp = plannedCiatToQpPayload(paper, existingQp);
    const nextAk = plannedCiatToAnswerKeyPayload(paper);
    try {
      await persistSingleDocDirect(qpDoc, nextQp as unknown as Record<string, unknown>);
      await persistSingleDocDirect(akDoc, nextAk as unknown as Record<string, unknown>);
      toast(`Pushed CIAT-${paper.ciatNumber} Question Paper (Sec. 15) & Answer Key (Sec. 14).`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to push CIAT paper to binder.', 'error');
    }
  };

  const handlePushAssignmentToBinder = async (set: PlannedAssignmentSet) => {
    if (!activeCourse) return;
    const existingQp = getDocPayload<AssignmentQpPayload>('assignment_qp');
    const nextQp = plannedAssignmentToQpPayload(set, existingQp);
    const nextAk = plannedAssignmentToAnswerKeyPayload(set);
    try {
      await persistSingleDocDirect('assignment_qp', nextQp as unknown as Record<string, unknown>);
      await persistSingleDocDirect('assignment_answer_key', nextAk as unknown as Record<string, unknown>);
      // Sync assignment submission marks into Section 12 student rubric scores where provided
      const subs = activePlannerData.submissions || {};
      const markKey = set.assignmentNumber === '1' ? 'assignment1Mark' : 'assignment2Mark';
      const subKey = set.assignmentNumber === '1' ? 'assignment1Submitted' : 'assignment2Submitted';
      const nextStudents = [...students];
      for (let i = 0; i < nextStudents.length; i++) {
        const s = nextStudents[i];
        const rec = subs[s.id];
        if (!rec || !rec[subKey]) continue;
        const total = Math.max(0, Math.min(40, Number(rec[markKey]) || 0));
        const content = Math.round(total * 0.5);
        const presentation = Math.round(total * 0.25);
        const timeliness = Math.max(0, Math.min(10, total - content - presentation));
        const updatedStu: StudentRecord = {
          ...s,
          assignmentContent: content,
          assignmentPresentation: presentation,
          assignmentTimeliness: timeliness,
          remarks: rec.remarks || s.remarks,
        };
        if (isGuest && localUid) {
          updateGuestStudentAssessment(localUid, activeCourse.id, s.id, updatedStu);
        } else {
          await updateStudentAssessment(activeCourse.id, s.id, updatedStu);
        }
        nextStudents[i] = updatedStu;
      }
      setStudents(nextStudents);
      toast(`Synced Assignment ${set.assignmentNumber} to Sections 11 (QP), 12 (Eval Sheet) & 13 (Answer Key).`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to sync Assignment to binder.', 'error');
    }
  };

  const handleGenerateRetestAndRemedial = async () => {
    if (!activeCourse) return;
    const lp = getDocPayload<LessonPlanPayload>('lesson_plan');
    const analytics = computeMonitorAnalytics(students, lp, activeMonitorData);
    const flaggedIds = analytics.atRiskStudents.map((s) => s.student.id);
    const weakSummary = analytics.weakPeriods
      .slice(0, 6)
      .map((p) => `${p.row.unit}: ${p.row.topic || `P${p.index + 1}`}`)
      .join('; ');
    try {
      if (flaggedIds.length > 0) {
        await handleSyncAtRiskToRetest(flaggedIds, weakSummary);
      }
      const existingRetest = getDocPayload<RetestSlowLearnersPayload>('retest_slow_learners');
      const nextRetest: RetestSlowLearnersPayload = {
        ...existingRetest,
        retestTitle: existingRetest.retestTitle || 'CONTINUOUS INTERNAL ASSESSMENT RETEST',
      };
      await persistSingleDocDirect('retest_slow_learners', nextRetest as unknown as Record<string, unknown>);
      const existingRem = getDocPayload<RemedialMeasuresPayload>('remedial_measures');
      const nextRem = buildRemedialFromWeakTopics(analytics, existingRem);
      await persistSingleDocDirect('remedial_measures', nextRem as unknown as Record<string, unknown>);
      toast('Generated Retest (Sec. 10) & Remedial Measures (Sec. 17) from weak topics.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to generate Retest & Remedial plan.', 'error');
    }
  };

  const handleExportMonitorSummaryPdf = () => {
    if (!activeCourse) return;
    void downloadMonitorSummaryPdf(monitorSummaryRef.current, activeCourse.code).then((ok) => {
      if (ok) toast('Downloaded Student Understanding Summary PDF.', 'success');
    });
  };

  const handleExportMonitorSummaryWord = () => {
    if (!activeCourse) return;
    void downloadMonitorSummaryWord(monitorSummaryRef.current, activeCourse.code).then((ok) => {
      if (ok) toast('Downloaded Student Understanding Summary (.docx).', 'success');
    });
  };

  const handleExportAssessmentMatrixPdf = () => {
    if (!activeCourse) return;
    void downloadAssessmentMatrixPdf(assessmentMatrixRef.current, activeCourse.code).then((ok) => {
      if (ok) toast('Downloaded Assessment Blueprint & Matrix PDF.', 'success');
    });
  };

  const handleExportAssessmentMatrixWord = () => {
    if (!activeCourse) return;
    void downloadAssessmentMatrixWord(assessmentMatrixRef.current, activeCourse.code).then((ok) => {
      if (ok) toast('Downloaded Assessment Blueprint & Matrix (.docx).', 'success');
    });
  };

  const handleSaveCurrentDoc = async () => {
    if (!activeCourse) return;
    if (activeSection === 'toc') {
      if (!activeCourse.code.trim() || !activeCourse.title.trim()) {
        toast('Course Code and Course Title are required before saving.', 'error');
        return;
      }
      await handleCoursePatch({
        code: activeCourse.code,
        title: activeCourse.title,
        abbrev: activeCourse.abbrev,
        yearSem: activeCourse.yearSem,
        academicYear: activeCourse.academicYear,
        facultyName: activeCourse.facultyName,
        designation: activeCourse.designation,
        department: activeCourse.department,
        studentDepartment: activeCourse.studentDepartment,
        lectureHall: activeCourse.lectureHall,
        groupCode: activeCourse.groupCode,
      });
      await handleTocMetaChange(activeCourse.tocMeta);
      toast('Table of Contents & Master Course Header saved.', 'success');
      return;
    }

    if (isIndexOnlySection(activeSection)) {
      await handleTocMetaChange(activeCourse.tocMeta);
      toast(`${activeSectionDef.shortLabel} remarks saved.`, 'success');
      return;
    }

    const docType = sectionToDocType(activeSection);
    if (!docType) return;

    setSavingDoc(true);
    try {
      const payload = getDocPayload<Record<string, unknown>>(docType);
      if (isGuest && localUid) {
        saveGuestCourseDocument(localUid, activeCourse.id, docType, payload);
      } else {
        const existsInDb = persistedDocKeys.has(docType);
        await saveCourseDocument(activeCourse.id, docType, payload, existsInDb);
      }
      setPersistedDocKeys((prev) => new Set(prev).add(docType));
      setDirtyDocs((prev) => {
        const next = new Set(prev);
        next.delete(docType);
        return next;
      });
      toast(isGuest ? 'Document saved locally in this browser.' : 'Document saved to cloud.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save document.', 'error');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleOpenCourseByCode = (code: string, abbrev: string) => {
    const codeNorm = code.trim().toLowerCase();
    const abbrNorm = abbrev.trim().toLowerCase();
    const match = courses.find(
      (c) =>
        (codeNorm && c.code.trim().toLowerCase() === codeNorm) ||
        (abbrNorm && c.abbrev.trim().toLowerCase() === abbrNorm),
    );
    if (!match) {
      toast('Click "Sync Courses" first to create a binder for this timetable course.', 'info');
      return;
    }
    setSelectedCourseId(match.id);
    setActiveView('binder');
    setActiveSection('toc');
    setPreviewMode(false);
  };

  const handleAttachmentAdded = async (item: UploadedAttachment) => {
    if (!activeCourse) return;
    const prevList = activeCourse.tocMeta?.attachments || [];
    const nextMeta = { ...activeCourse.tocMeta, attachments: [...prevList, item] };
    await handleTocMetaChange(nextMeta);
  };

  const handleAttachmentRemoved = async (id: string) => {
    if (!activeCourse) return;
    const prevList = activeCourse.tocMeta?.attachments || [];
    const nextMeta = { ...activeCourse.tocMeta, attachments: prevList.filter((a) => a.id !== id) };
    await handleTocMetaChange(nextMeta);
  };

  const handleLocalItemNote = (tocKey: string, value: string) => {
    if (!activeCourse) return;
    const nextMeta = {
      ...activeCourse.tocMeta,
      itemNotes: { ...(activeCourse.tocMeta?.itemNotes || {}), [tocKey]: value },
    };
    setCourses((prev) => prev.map((c) => (c.id === activeCourse.id ? { ...c, tocMeta: nextMeta } : c)));
  };

  const handleSaveProfile = async (next: Omit<FacultyProfile, 'createdAt' | 'updatedAt'>) => {
    const saved =
      isGuest && localUid ? saveGuestProfile(localUid, next) : await saveFacultyProfile(next, false);
    setProfile(saved);
    toast('Faculty defaults updated.', 'success');
  };

  const handleSaveCalendar = (next: AllYearAcademicCalendar) => {
    setAcademicCalendar(next);
    persistLocalPrefs({ academicCalendar: next });
    toast('Academic Calendar saved for Years I–IV.', 'success');
  };

  const handleSaveTemplateSettings = async (cfg: TemplateConfig, sigs: DigitalSignaturesMap) => {
    setDefaultTemplateConfig(cfg);
    setDefaultSignatures(sigs);
    persistLocalPrefs({ templateConfig: cfg, signatures: sigs });
    if (activeCourse) {
      const nextMeta = {
        ...activeCourse.tocMeta,
        templateConfig: cfg,
        signatures: sigs,
      };
      await handleTocMetaChange(nextMeta);
    }
    toast('Template formatting & digital signatures saved.', 'success');
  };

  const handleSyncExtractedDocument = async (
    target: string,
    extracted: Record<string, unknown>,
    fileName: string,
  ) => {
    if (!activeCourse || (!user && !isGuest)) return;
    const str = (v: unknown, fallback = '') => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
    const persistSyncedDoc = async (docType: DocType, payload: Record<string, unknown>) => {
      setDocsMap((prev) => ({ ...prev, [docType]: payload }));
      if (isGuest && localUid) {
        saveGuestCourseDocument(localUid, activeCourse.id, docType, payload);
      } else {
        const existsInDb = persistedDocKeys.has(docType);
        await saveCourseDocument(activeCourse.id, docType, payload, existsInDb);
      }
      setPersistedDocKeys((prev) => new Set(prev).add(docType));
      setDirtyDocs((prev) => {
        const next = new Set(prev);
        next.delete(docType);
        return next;
      });
    };

    try {
      if (target === 'timetable') {
        const validDays = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
        const rawSlots = Array.isArray(extracted.slots) ? (extracted.slots as Array<Record<string, unknown>>) : [];
        const rawCourses = Array.isArray(extracted.courses) ? (extracted.courses as Array<Record<string, unknown>>) : [];
        const slots: FacultyTimetable['slots'] = rawSlots
          .filter((s) => validDays.has(String(s.day || '')))
          .map((s) => ({
            day: String(s.day) as FacultyTimetable['slots'][number]['day'],
            period: Number(s.period) || 1,
            code: str(s.code),
            abbrev: str(s.abbrev),
            classLabel: str(s.classLabel),
            room: str(s.room),
            type: str(s.type, 'T'),
          }));
        const ttCourses: FacultyTimetable['courses'] = rawCourses.map((c) => ({
          type: str(c.type, 'T'),
          yearSem: str(c.yearSem),
          code: str(c.code),
          title: str(c.title),
          abbrev: str(c.abbrev),
          credit: str(c.credit),
          hours: Number(c.hours) || 0,
        }));
        const ttInput = {
          id: timetable?.id,
          department: str(extracted.department, timetable?.department || activeCourse.department),
          academicYear: str(extracted.academicYear, timetable?.academicYear || activeCourse.academicYear),
          facultyName: str(extracted.facultyName, timetable?.facultyName || activeCourse.facultyName),
          designation: str(extracted.designation, timetable?.designation || activeCourse.designation),
          workloadPerWeek: str(extracted.workloadPerWeek, timetable?.workloadPerWeek || ''),
          wef: str(extracted.wef, timetable?.wef || ''),
          classesHandled: str(extracted.classesHandled, timetable?.classesHandled || ''),
          slots: slots.length > 0 ? slots : timetable?.slots || [],
          courses: ttCourses.length > 0 ? ttCourses : timetable?.courses || [],
        };
        const savedTt =
          isGuest && localUid ? saveGuestTimetable(localUid, ttInput) : await saveTimetable(ttInput);
        setTimetable(savedTt);
        toast(`Synced ${savedTt.slots.length} slot(s) and ${savedTt.courses.length} course(s) from ${fileName}.`, 'success');
        return;
      }

      if (target === 'nominal_list') {
        const rawStudents = Array.isArray(extracted.students) ? (extracted.students as Array<Record<string, unknown>>) : [];
        const existingRegs = new Set(students.map((s) => s.regNo.trim().toLowerCase()).filter(Boolean));
        const toAdd = rawStudents
          .map((s) => {
            const resRaw = str(s.residence);
            const residence: StudentRecord['residence'] =
              resRaw === 'Day Scholar' || resRaw === 'Hosteller' ? resRaw : '';
            return {
              regNo: str(s.regNo),
              name: str(s.name),
              residence,
              remarks: str(s.remarks),
            };
          })
          .filter((s) => s.regNo && s.name && !existingRegs.has(s.regNo.toLowerCase()));
        if (toAdd.length === 0) {
          toast(`No new student rows found to add from ${fileName}.`, 'info');
          return;
        }
        const created =
          isGuest && localUid
            ? bulkAddGuestStudents(localUid, activeCourse.id, toAdd, students.length)
            : await bulkAddStudents(activeCourse.id, toAdd, students.length);
        setStudents((prev) => [...prev, ...created]);
        toast(`Synced ${created.length} student(s) into Nominal Roll from ${fileName}.`, 'success');
        return;
      }

      if (target === 'syllabus') {
        const current = getDocPayload<SyllabusPayload>('syllabus');
        const unitOrder: SyllabusPayload['units'][number]['unit'][] = [
          'UNIT-I',
          'UNIT-II',
          'UNIT-III',
          'UNIT-IV',
          'UNIT-V',
        ];
        const rawUnits = Array.isArray(extracted.units) ? (extracted.units as Array<Record<string, unknown>>) : [];
        const units: SyllabusPayload['units'] = unitOrder.map((unitName, idx) => {
          const found = rawUnits.find((u) => String(u.unit || '').toUpperCase().replace(/\s+/g, '') === unitName.replace(/\s+/g, ''));
          const fallbackUnit = current.units?.[idx] || createDefaultSyllabus().units[idx];
          return {
            unit: unitName,
            title: found ? str(found.title, fallbackUnit.title) : fallbackUnit.title,
            content: found ? str(found.content, fallbackUnit.content) : fallbackUnit.content,
            hours: found && Number(found.hours) > 0 ? Number(found.hours) : fallbackUnit.hours,
          };
        });
        const next: SyllabusPayload = {
          l: str(extracted.l, current.l || '3'),
          t: str(extracted.t, current.t || '0'),
          p: str(extracted.p, current.p || '0'),
          c: str(extracted.c, current.c || '3'),
          objective: str(extracted.objective, current.objective || ''),
          units,
          outcomes: str(extracted.outcomes, current.outcomes || ''),
          textBooks: str(extracted.textBooks, current.textBooks || ''),
          references: str(extracted.references, current.references || ''),
          totalHours: str(extracted.totalHours, current.totalHours || '45'),
        };
        await persistSyncedDoc('syllabus', next as unknown as Record<string, unknown>);
        const coursePatch: Partial<CourseBinder> = {};
        const extCode = str(extracted.courseCode);
        const extTitle = str(extracted.courseTitle);
        if (!activeCourse.code.trim() && extCode) coursePatch.code = extCode;
        if (!activeCourse.title.trim() && extTitle) coursePatch.title = extTitle;
        if (Object.keys(coursePatch).length > 0) {
          await handleCoursePatch(coursePatch);
        }
        toast(`Syllabus template synced from ${fileName}.`, 'success');
        return;
      }

      if (target === 'lesson_plan') {
        const current = getDocPayload<LessonPlanPayload>('lesson_plan');
        const base = createDefaultLessonPlan();
        const rawOutcomes = Array.isArray(extracted.outcomes) ? (extracted.outcomes as Array<Record<string, unknown>>) : [];
        const outcomes =
          rawOutcomes.length > 0
            ? base.outcomes.map((bo, idx) => {
                const found =
                  rawOutcomes.find((o) => str(o.code).toUpperCase() === bo.code) || rawOutcomes[idx];
                const existing = current.outcomes?.[idx] || bo;
                return {
                  code: bo.code,
                  statement: found ? str(found.statement, existing.statement) : existing.statement,
                  btLevel: found ? str(found.btLevel, existing.btLevel) : existing.btLevel,
                  poMap: existing.poMap || bo.poMap,
                };
              })
            : current.outcomes || base.outcomes;

        const validUnits = new Set(['UNIT-I', 'UNIT-II', 'UNIT-III', 'UNIT-IV', 'UNIT-V']);
        const rawRows = Array.isArray(extracted.rows) ? (extracted.rows as Array<Record<string, unknown>>) : [];
        const stamp = Date.now();
        const rows: LessonPlanPayload['rows'] =
          rawRows.length > 0
            ? rawRows.map((r, idx) => {
                const u = str(r.unit).toUpperCase().replace(/\s+/g, '');
                const unit = (validUnits.has(u) ? u : 'UNIT-I') as LessonPlanPayload['rows'][number]['unit'];
                return {
                  id: `lp_sync_${stamp}_${idx}`,
                  unit,
                  topic: str(r.topic),
                  ilo: str(r.ilo),
                  coMapped: str(r.coMapped, 'CO1'),
                  btLevel: str(r.btLevel, 'K2'),
                  plannedDate: str(r.plannedDate),
                  plannedPeriod: str(r.plannedPeriod),
                  actualDate: str(r.actualDate),
                  actualPeriod: str(r.actualPeriod),
                };
              })
            : current.rows || base.rows;

        const rawMethods = Array.isArray(extracted.methodologies)
          ? (extracted.methodologies as Array<Record<string, unknown>>)
          : [];
        const methodologies: LessonPlanPayload['methodologies'] =
          rawMethods.length > 0
            ? rawMethods.map((m, idx) => ({
                id: `tl_sync_${stamp}_${idx}`,
                co: str(m.co, 'CO1'),
                sessionOutcome: str(m.sessionOutcome),
                learningSpace: str(m.learningSpace, 'Classroom'),
                methodology: str(m.methodology),
                plannedMonthWeek: str(m.plannedMonthWeek),
                actualDate: str(m.actualDate),
                periodDuration: str(m.periodDuration),
              }))
            : current.methodologies || base.methodologies;

        const rawAssess = Array.isArray(extracted.assessments)
          ? (extracted.assessments as Array<Record<string, unknown>>)
          : [];
        const assessments: LessonPlanPayload['assessments'] = (current.assessments || base.assessments).map(
          (existing, idx) => {
            const labelNorm = existing.label.toLowerCase().replace(/[^a-z0-9]/g, '');
            const found =
              rawAssess.find((a) => {
                const aNorm = str(a.label).toLowerCase().replace(/[^a-z0-9]/g, '');
                return aNorm && (aNorm.includes(labelNorm) || labelNorm.includes(aNorm));
              }) || rawAssess[idx];
            if (!found) return existing;
            return {
              ...existing,
              partA: str(found.partA, existing.partA),
              partB: str(found.partB, existing.partB),
              partC: str(found.partC, existing.partC),
              totalMarks: str(found.totalMarks, existing.totalMarks),
              proposedDate: str(found.proposedDate, existing.proposedDate),
            };
          },
        );

        await persistSyncedDoc(
          'lesson_plan',
          { outcomes, rows, methodologies, assessments } as unknown as Record<string, unknown>,
        );
        toast(`Lesson Plan synced (${rows.length} topic rows) from ${fileName}.`, 'success');
        return;
      }

      if (target === 'lecture_notes') {
        const current = getDocPayload<LectureNotesPayload>('lecture_notes');
        const rawItems = Array.isArray(extracted.items) ? (extracted.items as Array<Record<string, unknown>>) : [];
        const items =
          rawItems.length > 0
            ? rawItems.map((it) => ({
                particulars: str(it.particulars),
                link: str(it.link),
              }))
            : current.items || createDefaultLectureNotes().items;
        await persistSyncedDoc('lecture_notes', { items } as unknown as Record<string, unknown>);
        toast(`Lecture Notes synced (${items.length} item(s)) from ${fileName}.`, 'success');
        return;
      }

      if (target === 'course_feedback' || target === 'faculty_feedback') {
        const rawRows = Array.isArray(extracted.rows) ? (extracted.rows as Array<Record<string, unknown>>) : [];
        const rowLen = target === 'course_feedback' ? 7 : 10;
        const mapRows = (existing: CourseFeedbackPayload['rows']) =>
          Array.from({ length: rowLen }, (_, idx) => {
            const r = rawRows[idx] || {};
            const ex = existing[idx] || { excellent: '', veryGood: '', good: '', fair: '', poor: '' };
            return {
              excellent: str(r.excellent, ex.excellent),
              veryGood: str(r.veryGood, ex.veryGood),
              good: str(r.good, ex.good),
              fair: str(r.fair, ex.fair),
              poor: str(r.poor, ex.poor),
            };
          });
        if (target === 'course_feedback') {
          const current = getDocPayload<CourseFeedbackPayload>('course_feedback');
          const next: CourseFeedbackPayload = {
            ...current,
            degreeBranch: str(extracted.degreeBranch, current.degreeBranch),
            studentName: str(extracted.studentName, current.studentName || ''),
            studentRegNo: str(extracted.studentRegNo, current.studentRegNo || ''),
            studentDate: str(extracted.studentDate, current.studentDate || ''),
            rows: mapRows(current.rows || createDefaultCourseFeedback().rows),
          };
          await persistSyncedDoc('course_feedback', next as unknown as Record<string, unknown>);
          toast(`Course Feedback template synced from ${fileName}.`, 'success');
        } else {
          const current = getDocPayload<FacultyFeedbackPayload>('faculty_feedback');
          const next: FacultyFeedbackPayload = {
            ...current,
            degreeBranch: str(extracted.degreeBranch, current.degreeBranch),
            feedbackNumber: str(extracted.feedbackNumber, current.feedbackNumber),
            studentName: str(extracted.studentName, current.studentName || ''),
            studentRegNo: str(extracted.studentRegNo, current.studentRegNo || ''),
            studentDate: str(extracted.studentDate, current.studentDate || ''),
            rows: mapRows(current.rows || createDefaultFacultyFeedback().rows),
          };
          await persistSyncedDoc('faculty_feedback', next as unknown as Record<string, unknown>);
          toast(`Faculty Feedback template synced from ${fileName}.`, 'success');
        }
        return;
      }

      if (target === 'committee_minutes') {
        const current = getDocPayload<CommitteeMinutesPayload>('committee_minutes');
        const base = createDefaultCommitteeMinutes();
        const rawMembers = Array.isArray(extracted.members) ? (extracted.members as Array<Record<string, unknown>>) : [];
        const rawAgenda = Array.isArray(extracted.agenda) ? (extracted.agenda as Array<Record<string, unknown>>) : [];
        const next: CommitteeMinutesPayload = {
          dateTime: str(extracted.dateTime, current.dateTime),
          members:
            rawMembers.length > 0
              ? rawMembers.map((m) => ({
                  className: str(m.className),
                  facultyDesignation: str(m.facultyDesignation),
                }))
              : current.members || base.members,
          agenda: base.agenda.map((ba, idx) => {
            const ex = current.agenda?.[idx] || ba;
            const r = rawAgenda[idx] || {};
            return {
              minutes: str(r.minutes, ex.minutes),
              targetDate: str(r.targetDate, ex.targetDate),
              lectureNote: str(r.lectureNote, ex.lectureNote || ''),
              tutorialNote: str(r.tutorialNote, ex.tutorialNote || ''),
            };
          }),
        };
        await persistSyncedDoc('committee_minutes', next as unknown as Record<string, unknown>);
        toast(`Course Committee Minutes synced from ${fileName}.`, 'success');
        return;
      }

      if (target === 'retest_slow_learners') {
        const current = getDocPayload<RetestSlowLearnersPayload>('retest_slow_learners');
        const next: RetestSlowLearnersPayload = {
          retestTitle: str(extracted.retestTitle, current.retestTitle),
          retestDate: str(extracted.retestDate, current.retestDate),
          academicBanner: str(extracted.academicBanner, current.academicBanner),
        };
        await persistSyncedDoc('retest_slow_learners', next as unknown as Record<string, unknown>);
        const rawStu = Array.isArray(extracted.students) ? (extracted.students as Array<Record<string, unknown>>) : [];
        let updatedCount = 0;
        let addedCount = 0;
        if (rawStu.length > 0) {
          const byReg = new Map(students.map((s) => [s.regNo.trim().toLowerCase(), s]));
          const toAdd: Array<{ regNo: string; name: string; residence?: StudentRecord['residence']; remarks?: string }> = [];
          const nextStudents = [...students];
          for (const rs of rawStu) {
            const regNo = str(rs.regNo);
            if (!regNo) continue;
            const match = byReg.get(regNo.toLowerCase());
            if (match) {
              const patch: StudentRecord = {
                ...match,
                retestAttended: typeof rs.retestAttended === 'boolean' ? rs.retestAttended : match.retestAttended,
                isSlowLearner: typeof rs.isSlowLearner === 'boolean' ? rs.isSlowLearner : match.isSlowLearner,
                remarks: str(rs.remarks, match.remarks),
              };
              if (isGuest && localUid) {
                updateGuestStudentAssessment(localUid, activeCourse.id, match.id, patch);
              } else {
                await updateStudentAssessment(activeCourse.id, match.id, patch);
              }
              const idx = nextStudents.findIndex((s) => s.id === match.id);
              if (idx >= 0) nextStudents[idx] = patch;
              updatedCount += 1;
            } else if (str(rs.name)) {
              const resRaw = str(rs.residence);
              const residence: StudentRecord['residence'] =
                resRaw === 'Day Scholar' || resRaw === 'Hosteller' ? resRaw : '';
              toAdd.push({ regNo, name: str(rs.name), residence, remarks: str(rs.remarks) });
            }
          }
          if (toAdd.length > 0) {
            const created =
              isGuest && localUid
                ? bulkAddGuestStudents(localUid, activeCourse.id, toAdd, nextStudents.length)
                : await bulkAddStudents(activeCourse.id, toAdd, nextStudents.length);
            nextStudents.push(...created);
            addedCount = created.length;
          }
          setStudents(nextStudents);
        }
        toast(
          `Retest & Slow Learners synced${updatedCount ? `, ${updatedCount} updated` : ''}${addedCount ? `, ${addedCount} added` : ''} from ${fileName}.`,
          'success',
        );
        return;
      }

      if (target === 'assignment_qp') {
        const current = getDocPayload<AssignmentQpPayload>('assignment_qp');
        const rawQs = Array.isArray(extracted.questions) ? (extracted.questions as Array<Record<string, unknown>>) : [];
        const questions =
          rawQs.length > 0
            ? rawQs.map((q, idx) => ({
                qNo: Number(q.qNo) || idx + 1,
                question: str(q.question),
                co: str(q.co, 'CO1'),
                blLevel: str(q.blLevel, 'K2'),
              }))
            : current.questions || createDefaultAssignmentQp().questions;
        const next: AssignmentQpPayload = {
          dateOfIssue: str(extracted.dateOfIssue, current.dateOfIssue),
          maxMarks: str(extracted.maxMarks, current.maxMarks),
          dateOfSubmission: str(extracted.dateOfSubmission, current.dateOfSubmission),
          questions,
        };
        await persistSyncedDoc('assignment_qp', next as unknown as Record<string, unknown>);
        toast(`Assignment QP template synced (${questions.length} Qs) from ${fileName}.`, 'success');
        return;
      }

      if (
        target === 'assignment_answer_key' ||
        target === 'ciat_answer_key_1' ||
        target === 'ciat_answer_key_2' ||
        target === 'ciat_answer_key_3'
      ) {
        const current = getDocPayload<AnswerKeyPayload>(target);
        const next: AnswerKeyPayload = {
          title: str(extracted.title, current.title),
          content: str(extracted.content, current.content),
          notes: str(extracted.notes, current.notes),
        };
        await persistSyncedDoc(target, next as unknown as Record<string, unknown>);
        toast(`Answer Key template synced from ${fileName}.`, 'success');
        return;
      }

      if (target === 'ciat_qp_1' || target === 'ciat_qp_2' || target === 'ciat_qp_3') {
        const current = getDocPayload<CiatQpPayload>(target);
        const rawA = Array.isArray(extracted.sectionA) ? (extracted.sectionA as Array<Record<string, unknown>>) : [];
        const rawB = Array.isArray(extracted.sectionB) ? (extracted.sectionB as Array<Record<string, unknown>>) : [];
        const next: CiatQpPayload = {
          ...current,
          yearLabel: str(extracted.yearLabel, current.yearLabel),
          semesterLabel: str(extracted.semesterLabel, current.semesterLabel),
          dateAndSession: str(extracted.dateAndSession, current.dateAndSession),
          duration: str(extracted.duration, current.duration),
          maxMarks: str(extracted.maxMarks, current.maxMarks),
          academicYearLabel: str(extracted.academicYearLabel, current.academicYearLabel),
          sectionA:
            rawA.length > 0
              ? rawA.map((q, idx) => ({
                  qNo: Number(q.qNo) || idx + 1,
                  question: str(q.question),
                  marks: str(q.marks, '2'),
                  bt: str(q.bt, 'K1'),
                  co: str(q.co, 'CO1'),
                }))
              : current.sectionA,
          sectionB:
            rawB.length > 0
              ? rawB.map((q, idx) => ({
                  qNo: Number(q.qNo) || 11 + idx,
                  aQuestion: str(q.aQuestion),
                  aMarks: str(q.aMarks, '13'),
                  aBt: str(q.aBt, 'K3'),
                  aCo: str(q.aCo, 'CO1'),
                  bQuestion: str(q.bQuestion),
                  bMarks: str(q.bMarks, '13'),
                  bBt: str(q.bBt, 'K3'),
                  bCo: str(q.bCo, 'CO1'),
                }))
              : current.sectionB,
        };
        await persistSyncedDoc(target, next as unknown as Record<string, unknown>);
        toast(`CIAT Question Paper synced from ${fileName}.`, 'success');
        return;
      }

      if (target === 'remedial_measures') {
        const current = getDocPayload<RemedialMeasuresPayload>('remedial_measures');
        const rawRows = Array.isArray(extracted.rows) ? (extracted.rows as Array<Record<string, unknown>>) : [];
        const rows =
          rawRows.length > 0
            ? rawRows.map((r) => ({
                testName: str(r.testName),
                failurePercent: str(r.failurePercent),
                remedialMeasures: str(r.remedialMeasures),
                hodRemarks: str(r.hodRemarks),
              }))
            : current.rows || createDefaultRemedialMeasures().rows;
        await persistSyncedDoc('remedial_measures', { rows } as unknown as Record<string, unknown>);
        toast(`Remedial Measures template synced from ${fileName}.`, 'success');
        return;
      }

      if (target === 'index_note') {
        const notes = str(extracted.notes);
        if (notes) {
          const prevNote = activeCourse.tocMeta?.itemNotes?.[activeSectionDef.tocKey] || '';
          const combined = prevNote.trim() ? `${prevNote.trim()}\n\n[From ${fileName}]\n${notes}` : notes;
          const nextMeta = {
            ...activeCourse.tocMeta,
            itemNotes: { ...(activeCourse.tocMeta?.itemNotes || {}), [activeSectionDef.tocKey]: combined },
          };
          await handleTocMetaChange(nextMeta);
          toast(`Summary synced into ${activeSectionDef.shortLabel} remarks.`, 'success');
        }
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to sync extracted content into template.', 'error');
    }
  };

  const handleImportLessonRowsFromDocs = (
    pastedRows: LessonPlanPayload['rows'],
    targetUnit: LessonUnit | 'auto',
    mode: 'append' | 'replace',
  ) => {
    if (!activeCourse || pastedRows.length === 0) return;
    const current = getDocPayload<LessonPlanPayload>('lesson_plan');
    let nextRows: LessonPlanPayload['rows'];
    if (mode === 'append') {
      nextRows = [...current.rows, ...pastedRows];
    } else if (targetUnit === 'auto') {
      const touched = new Set(pastedRows.map((r) => r.unit));
      nextRows = [...current.rows.filter((r) => !touched.has(r.unit)), ...pastedRows];
    } else {
      nextRows = [...current.rows.filter((r) => r.unit !== targetUnit), ...pastedRows];
    }
    const ordered: LessonPlanPayload['rows'] = [];
    for (const u of LESSON_UNITS) {
      ordered.push(...nextRows.filter((r) => r.unit === u));
    }
    const nextDoc: LessonPlanPayload = { ...current, rows: ordered };
    setDocPayload('lesson_plan', nextDoc as unknown as Record<string, unknown>);
    if (isGuest && localUid) {
      saveGuestCourseDocument(
        localUid,
        activeCourse.id,
        'lesson_plan',
        nextDoc as unknown as Record<string, unknown>,
      );
      setPersistedDocKeys((prev) => new Set(prev).add('lesson_plan'));
      setDirtyDocs((prev) => {
        const next = new Set(prev);
        next.delete('lesson_plan');
        return next;
      });
    } else {
      void saveCourseDocument(
        activeCourse.id,
        'lesson_plan',
        nextDoc as unknown as Record<string, unknown>,
        persistedDocKeys.has('lesson_plan'),
      )
        .then(() => {
          setPersistedDocKeys((prev) => new Set(prev).add('lesson_plan'));
          setDirtyDocs((prev) => {
            const next = new Set(prev);
            next.delete('lesson_plan');
            return next;
          });
        })
        .catch((err) => {
          toast(err instanceof Error ? err.message : 'Imported locally — click Save to persist to cloud.', 'error');
        });
    }
    toast(`Synced ${pastedRows.length} Lesson Plan row(s) from Google Docs.`, 'success');
  };

  const handleExportActivePdf = async () => {
    if (!activeCourse) return;
    setExportingPdf(true);
    try {
      const ok = await downloadContainerAsPdf(
        activeExportRef.current,
        `${activeCourse.code}_${activeSectionDef.tocCode.replace(/\./g, '')}_${activeSectionDef.shortLabel}`,
        activeSectionDef.orientation,
      );
      if (ok) {
        toast(`Downloaded "${activeSectionDef.shortLabel}" as PDF.`, 'success');
      } else {
        triggerPrintWithOrientation(activeSectionDef.orientation);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'PDF download failed — opening print dialog instead.', 'error');
      triggerPrintWithOrientation(activeSectionDef.orientation);
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintBatch = (ids: BinderSectionId[], extraReports: ExtraExportReportId[] = []) => {
    if (!activeCourse || (ids.length === 0 && extraReports.length === 0)) return;
    setExportingPdf(true);
    setBatchWordIds(ids);
    setBatchExtraReports(extraReports);
    const total = ids.length + extraReports.length;
    toast(`Generating PDF for ${total} sheet(s)…`, 'info');
    setTimeout(() => {
      void (async () => {
        try {
          const ok = await downloadContainerAsPdf(
            batchWordRef.current,
            `${activeCourse.code}_Course_File_Binder_TOC_1-18`,
            'portrait',
          );
          if (ok) toast(`Downloaded ${total} sheet(s) as PDF in TOC order.`, 'success');
        } catch (err) {
          toast(err instanceof Error ? err.message : 'Could not generate binder PDF — opening print dialog.', 'error');
          setBatchPrintIds(ids);
          setTimeout(() => {
            triggerPrintWithOrientation('portrait');
            setTimeout(() => setBatchPrintIds(null), 1500);
          }, 60);
        } finally {
          setBatchWordIds(null);
          setBatchExtraReports([]);
          setExportingPdf(false);
        }
      })();
    }, 180);
  };

  const handleExportActiveWord = async () => {
    if (!activeCourse) return;
    setExportingWord(true);
    try {
      const ok = await downloadContainerAsWord(
        activeExportRef.current,
        `${activeCourse.code}_${activeSectionDef.tocCode.replace(/\./g, '')}_${activeSectionDef.shortLabel}`,
        activeSectionDef.orientation,
      );
      if (ok) toast(`Downloaded "${activeSectionDef.shortLabel}" as Word (.docx).`, 'success');
    } catch (err) {
      toast(err instanceof Error ? `Word export failed: ${err.message}` : 'Could not generate Word document.', 'error');
    } finally {
      setExportingWord(false);
    }
  };

  const handleExportBatchWord = (ids: BinderSectionId[], extraReports: ExtraExportReportId[] = []) => {
    if (!activeCourse || (ids.length === 0 && extraReports.length === 0)) return;
    setExportingWord(true);
    setBatchWordIds(ids);
    setBatchExtraReports(extraReports);
    const total = ids.length + extraReports.length;
    setTimeout(() => {
      void (async () => {
        try {
          const ok = await downloadContainerAsWord(
            batchWordRef.current,
            `${activeCourse.code}_Course_File_Binder_TOC_1-18`,
            'portrait',
          );
          if (ok) toast(`Downloaded ${total} sheet(s) as Word (.docx) in TOC order.`, 'success');
        } catch (err) {
          toast(err instanceof Error ? `Word binder export failed: ${err.message}` : 'Could not generate Word binder.', 'error');
        } finally {
          setBatchWordIds(null);
          setBatchExtraReports([]);
          setExportingWord(false);
        }
      })();
    }, 180);
  };

  const activeSectionDef = BINDER_SECTIONS.find((s) => s.id === activeSection) || BINDER_SECTIONS[0];

  const renderPrintSheet = (sectionId: BinderSectionId) => {
    if (!activeCourse) return null;
    switch (sectionId) {
      case 'toc':
        return <TocPrintSheet key="toc" course={activeCourse} studentsCount={students.length} autoStatus={autoTocStatus} />;
      case 'timetable':
        return timetable ? <TimetablePrintSheet key="tt" timetable={timetable} /> : null;
      case 'nominal_list':
        return <NominalListPrintSheet key="nom" course={activeCourse} students={students} />;
      case 'syllabus':
        return <SyllabusPrintSheet key="syl" course={activeCourse} data={getDocPayload<SyllabusPayload>('syllabus')} />;
      case 'lesson_plan':
        return <LessonPlanPrintSheet key="lp" course={activeCourse} data={getDocPayload<LessonPlanPayload>('lesson_plan')} />;
      case 'lecture_notes':
        return <LectureNotesPrintSheet key="ln" course={activeCourse} data={getDocPayload<LectureNotesPayload>('lecture_notes')} />;
      case 'course_feedback':
        return (
          <CourseFeedbackPrintSheet
            key="cf"
            course={activeCourse}
            data={getDocPayload<CourseFeedbackPayload>('course_feedback')}
            studentsCount={students.length}
          />
        );
      case 'faculty_feedback':
        return (
          <FacultyFeedbackPrintSheet
            key="ff"
            course={activeCourse}
            data={getDocPayload<FacultyFeedbackPayload>('faculty_feedback')}
            studentsCount={students.length}
          />
        );
      case 'committee_minutes':
        return (
          <CommitteeMeetingPrintSheet
            key="cm"
            course={activeCourse}
            data={getDocPayload<CommitteeMinutesPayload>('committee_minutes')}
          />
        );
      case 'retest_slow_learners':
        return (
          <RetestSlowLearnersPrintSheet
            key="rs"
            course={activeCourse}
            data={getDocPayload<RetestSlowLearnersPayload>('retest_slow_learners')}
            students={students}
          />
        );
      case 'assignment_qp':
        return (
          <AssignmentQpPrintSheet
            key="aqp"
            course={activeCourse}
            data={getDocPayload<AssignmentQpPayload>('assignment_qp')}
          />
        );
      case 'assignment_eval': {
        const stu = students.find((s) => s.id === selectedEvalStudentId) || null;
        return (
          <AssignmentEvalPrintSheet
            key="aeval"
            course={activeCourse}
            assignment={getDocPayload<AssignmentQpPayload>('assignment_qp')}
            student={stu}
          />
        );
      }
      case 'assignment_answer_key':
        return (
          <AnswerKeyPrintSheet
            key="aak"
            course={activeCourse}
            data={getDocPayload<AnswerKeyPayload>('assignment_answer_key')}
            fallbackTitle="ASSIGNMENT ANSWER KEY"
          />
        );
      case 'ciat_qp_1':
        return <CiatQpPrintSheet key="cq1" course={activeCourse} data={getDocPayload<CiatQpPayload>('ciat_qp_1')} />;
      case 'ciat_qp_2':
        return <CiatQpPrintSheet key="cq2" course={activeCourse} data={getDocPayload<CiatQpPayload>('ciat_qp_2')} />;
      case 'ciat_qp_3':
        return <CiatQpPrintSheet key="cq3" course={activeCourse} data={getDocPayload<CiatQpPayload>('ciat_qp_3')} />;
      case 'ciat_answer_key_1':
        return (
          <AnswerKeyPrintSheet
            key="cak1"
            course={activeCourse}
            data={getDocPayload<AnswerKeyPayload>('ciat_answer_key_1')}
            fallbackTitle="CIAT-1 ANSWER KEY"
          />
        );
      case 'ciat_answer_key_2':
        return (
          <AnswerKeyPrintSheet
            key="cak2"
            course={activeCourse}
            data={getDocPayload<AnswerKeyPayload>('ciat_answer_key_2')}
            fallbackTitle="CIAT-2 ANSWER KEY"
          />
        );
      case 'ciat_answer_key_3':
        return (
          <AnswerKeyPrintSheet
            key="cak3"
            course={activeCourse}
            data={getDocPayload<AnswerKeyPayload>('ciat_answer_key_3')}
            fallbackTitle="CIAT-3 ANSWER KEY"
          />
        );
      case 'remedial_measures':
        return (
          <RemedialPrintSheet
            key="rem"
            course={activeCourse}
            data={getDocPayload<RemedialMeasuresPayload>('remedial_measures')}
          />
        );
      case 'tutorial':
      case 'innovative_tl':
      case 'course_end_survey':
      case 'consolidated_marks':
      case 'course_record':
      case 'co_attainment':
      case 'co_po_attainment':
      case 'iqac_audit': {
        const def = BINDER_SECTIONS.find((s) => s.id === sectionId)!;
        const atts = (activeCourse.tocMeta?.attachments || []).filter((a) => a.tocKey === def.tocKey);
        const notes = activeCourse.tocMeta?.itemNotes?.[def.tocKey] || '';
        return (
          <GenericIndexCoverSheet
            key={sectionId}
            course={activeCourse}
            slNo={def.tocCode}
            title={def.label}
            filingNote={def.filingNote}
            notes={notes}
            attachments={atts}
          />
        );
      }
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#1B365D]" />
      </div>
    );
  }

  // Signed-out Sign-In View (Google 1-Click + Direct Entry No Login + Guest Login + Email/Password)
  if (!user && !isGuest) {
    return (
      <div className="min-h-screen app-colorful-canvas flex items-center justify-center p-6 relative">
        <div className="fixed top-4 right-4 z-20">
          <ThemeToggleButton />
        </div>
        <div className="w-full max-w-md bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-sky-200/80 dark:border-slate-700 rounded-xl shadow-xl overflow-hidden">
          <div className="h-[4px] sasurie-accent-bar w-full" />
          <div className="p-7">
          <div className="flex justify-center mb-5">
            <div className="bg-white rounded-md px-3 py-1.5">
              <img
                src="/assets/emblems/sasurie_toc_logo.png"
                alt="Sasurie College of Engineering Autonomous"
                className="h-14 w-auto object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
          <h1 className="text-xl font-semibold text-[#1B365D] dark:text-sky-200 text-center tracking-tight">
            IQAC Course File Manager
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 text-center mt-1.5 leading-relaxed">
            Sign in with Google for cloud save &amp; Docs sync, or jump straight into local manual entry with no credentials.
          </p>

          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleSignIn()}
              className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium text-white bg-gradient-to-r from-[#1B365D] via-[#1D4ED8] to-[#0284C7] rounded-md hover:from-[#102542] hover:via-[#1E40AF] hover:to-[#0369A1] disabled:opacity-60 transition-all shadow-sm"
            >
              {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
              Continue with Google
            </button>
            <button
              type="button"
              onClick={() => {
                setQuickEntryMode(true);
                setShowGuestAuth(false);
                setShowEmailAuth(false);
                setAuthError('');
                setAuthNotice('');
                toast('Entered direct local mode — create a course manually or upload a timetable.', 'info');
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-teal-900 bg-teal-50 border border-teal-400 rounded-md hover:bg-teal-100 transition-colors"
            >
              Enter Directly (No Credentials)
            </button>
            <p className="text-[11px] text-slate-500 text-center">
              Direct mode saves in this browser · No password or timetable required
            </p>
            {!isEmbeddedFrame() && (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleRedirectSignIn()}
                className="w-full text-center text-[11px] font-medium text-[#1B365D] hover:underline disabled:opacity-50"
              >
                Popup blocked? Sign in using full-page redirect
              </button>
            )}
          </div>

          {!showEmailAuth && authError && (
            <div className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2.5 space-y-2">
              <p>{authError}</p>
              {authError.includes('not authorized in Firebase Authentication') && (
                <a
                  href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block px-2.5 py-1 text-[11px] font-medium text-[#1B365D] bg-white border border-slate-300 rounded hover:bg-slate-50"
                >
                  Open Authorized Domains in Firebase Console
                </a>
              )}
            </div>
          )}

          {/* Guest User (Fixed Username & Password) */}
          <div className="mt-5 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setShowGuestAuth((prev) => !prev);
                setShowEmailAuth(false);
                setAuthError('');
                setAuthNotice('');
              }}
              className="w-full inline-flex items-center justify-center px-4 py-2 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-300 rounded-md hover:bg-amber-100 transition-colors"
            >
              {showGuestAuth ? 'Hide Guest Login' : 'Guest Login (Username & Password)'}
            </button>

            {showGuestAuth && (
              <div className="mt-3">
                <GuestLoginPanel
                  onSuccess={(session) => {
                    setGuestSession(session);
                    setShowGuestAuth(false);
                    toast(`Signed in as Guest (${session.user.username}).`, 'success');
                  }}
                />
              </div>
            )}
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setShowEmailAuth((prev) => !prev);
                setShowGuestAuth(false);
                setAuthError('');
                setAuthNotice('');
              }}
              className="w-full text-center text-xs font-medium text-slate-600 hover:text-[#1B365D] transition-colors"
            >
              {showEmailAuth
                ? 'Hide Email & Password Sign-In'
                : 'Use Email & Password instead (requires Firebase Console)'}
            </button>
          </div>

          {showEmailAuth && (
            <div className="mt-4">
              <div className="flex p-0.5 bg-slate-100 rounded-md mb-4 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signin');
                    setAuthError('');
                    setAuthNotice('');
                  }}
                  className={`flex-1 py-1.5 rounded transition-colors ${
                    authMode === 'signin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('register');
                    setAuthError('');
                    setAuthNotice('');
                  }}
                  className={`flex-1 py-1.5 rounded transition-colors ${
                    authMode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleEmailAuthSubmit} className="space-y-3">
                {authMode === 'register' && (
                  <label className="block">
                    <span className="block text-xs font-medium text-slate-600 mb-1">Faculty Name</span>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={authName}
                      placeholder="Dr. / Prof. Full Name"
                      onChange={(e) => setAuthName(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                    />
                  </label>
                )}
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">Email Address</span>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={authEmail}
                    placeholder="faculty@sasurie.edu"
                    onChange={(e) => setAuthEmail(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </label>
                <label className="block">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-slate-600">Password</span>
                    {authMode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => void handleForgotPassword()}
                        className="text-[11px] text-[#1B365D] hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                    value={authPassword}
                    placeholder="Minimum 6 characters"
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </label>

                {authError && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2.5 space-y-2">
                    <p>{authError}</p>
                    {authError.includes('not enabled in Firebase Authentication') && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleSignIn()}
                          className="px-2.5 py-1 text-[11px] font-medium text-white bg-[#1B365D] rounded hover:bg-[#122542]"
                        >
                          Sign in with Google
                        </button>
                        <a
                          href={`https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 text-[11px] font-medium text-[#1B365D] bg-white border border-slate-300 rounded hover:bg-slate-50"
                        >
                          Enable in Firebase Console
                        </a>
                      </div>
                    )}
                  </div>
                )}
                {authNotice && (
                  <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2">
                    {authNotice}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-[#1B365D] bg-white border border-[#1B365D] rounded-md hover:bg-slate-50 disabled:opacity-60 transition-colors"
                >
                  {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
                  {authMode === 'signin' ? 'Sign In with Email' : 'Create Faculty Account'}
                </button>
              </form>
            </div>
          )}

          <p className="text-[11px] text-slate-500 text-center mt-4">
            Private multi-faculty cloud workspace · Department of Civil Engineering
          </p>
          </div>
        </div>
      </div>
    );
  }

  const sectionGroups: BinderSectionGroup[] = [
    'TOC Index (1–16)',
    '17. CIAT and ESE',
    '18. Other Assessments',
  ];

  const historyBridgeValue = {
    hasActiveHistory: Boolean(activeHistoryKey && !previewMode),
    canUndo,
    canRedo,
    undoCount,
    redoCount,
    historyLabel:
      activeView === 'monitor'
        ? 'Student Monitor'
        : activeView === 'timetable'
          ? 'Timetable'
          : activeView === 'calendar'
            ? 'Academic Calendar'
            : activeSectionDef.shortLabel,
    onUndo: handleUndo,
    onRedo: handleRedo,
  };

  return (
    <IqacConfigProvider templateConfig={effectiveTemplateConfig} signatures={effectiveSignatures}>
    <WorkspaceHistoryBridge history={historyBridgeValue}>
    <div className="h-screen flex overflow-hidden app-colorful-canvas text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-[1px] lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (264px) — Rich Sasurie Royal Navy Gradient */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-40 w-[264px] shrink-0 bg-gradient-to-b from-[#0F2544] via-[#1B365D] to-[#134E6F] text-white border-r border-sky-900/40 shadow-lg flex flex-col transition-transform duration-150 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-14 px-3.5 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0 bg-white rounded-md px-2 py-1 shadow-xs">
            <img
              src="/assets/emblems/sasurie_toc_logo.png"
              alt="Sasurie"
              className="h-6 w-auto object-contain shrink-0"
              referrerPolicy="no-referrer"
            />
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1 text-sky-200 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-3 px-3 space-y-5">
          {/* Primary Timetable & Academic Calendar links */}
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveView('timetable');
                setPreviewMode(false);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors ${
                activeView === 'timetable'
                  ? 'bg-sky-500 text-white shadow-xs'
                  : 'text-sky-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span className="truncate">Faculty Timetable</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('calendar');
                setPreviewMode(false);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors ${
                activeView === 'calendar'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'text-amber-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              <CalendarDays className="w-4 h-4 shrink-0" />
              <span className="truncate">Academic Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView('monitor');
                setPreviewMode(false);
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-2.5 py-2 text-xs font-medium rounded-md transition-colors ${
                activeView === 'monitor'
                  ? 'bg-teal-500 text-white shadow-xs'
                  : 'text-teal-100 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span className="truncate">Student Monitor</span>
            </button>
          </div>

          {/* Courses List */}
          <div>
            <div className="px-2.5 mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-sky-200 tracking-wide">My Courses ({courses.length})</span>
              <button
                type="button"
                onClick={() => setNewCourseModalOpen(true)}
                className="text-emerald-300 hover:text-white hover:bg-white/15 p-0.5 rounded transition-colors"
                title="Add course manually"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-0.5">
              {courses.length === 0 ? (
                <div className="px-2.5 py-2 space-y-2">
                  <p className="text-[11px] text-sky-200/80 leading-snug">
                    Enter course details manually without a timetable, or sync from your timetable.
                  </p>
                  <button
                    type="button"
                    onClick={() => setNewCourseModalOpen(true)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-white bg-emerald-500/90 hover:bg-emerald-500 rounded transition-colors shadow-xs"
                  >
                    <Plus className="w-3 h-3" />
                    Add Course Manually
                  </button>
                </div>
              ) : (
                courses.map((c) => {
                  const isActive = activeView === 'binder' && c.id === selectedCourseId;
                  return (
                    <div
                      key={c.id}
                      className={`group flex items-center justify-between rounded-md transition-colors ${
                        isActive ? 'bg-white/18 text-white ring-1 ring-white/25' : 'text-sky-100 hover:bg-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCourseId(c.id);
                          setActiveView('binder');
                          setPreviewMode(false);
                          setSidebarOpen(false);
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2 px-2.5 py-1.5 text-left"
                      >
                        <BookOpen className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-emerald-300' : 'text-teal-300'}`} />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold font-mono truncate">{c.code}</div>
                          <div className="text-[10px] text-sky-200/80 truncate">{c.title}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCourse(c.id)}
                        title="Delete course binder"
                        className="opacity-0 group-hover:opacity-100 p-1.5 text-sky-200 hover:text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Active Course Binder Sections — Strict TOC Index 1–18 */}
          {activeView === 'binder' && activeCourse && (
            <div className="pt-3 border-t border-white/15 space-y-4">
              {sectionGroups.map((group, gIdx) => {
                const groupLabelClass =
                  gIdx === 0 ? 'text-sky-200' : gIdx === 1 ? 'text-amber-200' : 'text-emerald-200';
                return (
                <div key={group}>
                  <div className={`px-2.5 mb-1 text-[10px] font-semibold tracking-wide ${groupLabelClass}`}>
                    {group}
                  </div>
                  <div className="space-y-0.5">
                    {BINDER_SECTIONS.filter((s) => s.group === group).map((sec) => {
                      const docKey = sectionToDocType(sec.id);
                      const uploadCount = (activeCourse.tocMeta?.attachments || []).filter(
                        (a) => a.tocKey === sec.tocKey,
                      ).length;
                      const isSaved =
                        uploadCount > 0 ||
                        (docKey
                          ? persistedDocKeys.has(docKey)
                          : sec.id === 'nominal_list'
                            ? students.length > 0
                            : sec.id === 'timetable'
                              ? Boolean(timetable && timetable.courses.length > 0)
                              : false);
                      const isSel = activeSection === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => {
                            setActiveSection(sec.id);
                            setPreviewMode(false);
                            setSidebarOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 text-[11.5px] rounded-md transition-colors ${
                            isSel
                              ? 'bg-gradient-to-r from-[#0284C7] to-[#0D9488] text-white font-medium shadow-xs'
                              : 'text-sky-100/90 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`font-mono text-[10px] shrink-0 ${
                                isSel ? 'text-white/90' : 'text-sky-300/75'
                              }`}
                            >
                              {sec.tocCode}
                            </span>
                            <span className="truncate">{sec.shortLabel}</span>
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            {uploadCount > 0 && (
                              <span
                                className={`text-[10px] font-mono tabular-nums ${
                                  isSel ? 'text-white/90' : 'text-amber-200'
                                }`}
                              >
                                ({uploadCount})
                              </span>
                            )}
                            {isSaved && !isSel && <Check className="w-3 h-3 text-emerald-300 shrink-0" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Bottom Faculty Account Strip */}
        <div className="p-3 border-t border-white/10 bg-black/20">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {profile?.displayName || user?.displayName || guestSession?.user.displayName || 'Faculty Member'}
              </div>
              <div className="text-[10px] text-sky-200/85 truncate">
                {isGuest
                  ? guestSession
                    ? `Guest (${guestSession.user.username}) · Local`
                    : 'Direct Entry · Local'
                  : profile?.department || 'Civil Engineering'}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                title="Faculty defaults"
                className="p-1.5 text-sky-200 hover:text-white rounded hover:bg-white/15"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  clearDocsAccessToken();
                  clearGuestToken();
                  setGuestSession(null);
                  setQuickEntryMode(false);
                  setSelectedCourseId('');
                  if (user) {
                    void signOut(auth);
                  }
                }}
                title="Sign out"
                className="p-1.5 text-sky-200 hover:text-rose-300 rounded hover:bg-white/15"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div className="no-print h-[3px] sasurie-accent-bar shrink-0" />
        {/* Top Header */}
        <header className="no-print h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-sky-200/80 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-xs text-slate-600 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">Course Files</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            {activeView === 'timetable' ? (
              <span className="truncate font-medium text-slate-700 dark:text-slate-200">Individual Faculty Timetable</span>
            ) : activeView === 'calendar' ? (
              <span className="truncate font-medium text-slate-700 dark:text-slate-200">Academic Calendar (Years I–IV)</span>
            ) : activeView === 'monitor' ? (
              <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                Student Understanding Monitor{activeCourse ? ` · ${activeCourse.code}` : ''}
              </span>
            ) : activeCourse ? (
              <>
                <span className="font-mono font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0">
                  {activeCourse.code}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate text-slate-700 dark:text-slate-200">{activeSectionDef.shortLabel}</span>
              </>
            ) : (
              <span className="truncate">Select a Course</span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {activeHistoryKey && !previewMode && <UndoRedoControls size="sm" showLabels />}
            <ThemeToggleButton />
            <button
              type="button"
              onClick={() => setCheckModalOpen(true)}
              title="Check proper entry for all parameters"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 ${
                parameterAudit.errorCount > 0
                  ? 'text-red-700 bg-red-50 border-red-200 hover:bg-red-100'
                  : 'text-emerald-700 bg-emerald-50 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              {parameterAudit.errorCount > 0 ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <ShieldCheck className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Check Entries</span>
              <span className="font-mono text-[10px] tabular-nums">
                {parameterAudit.errorCount > 0 ? parameterAudit.errorCount : `${parameterAudit.readinessPct}%`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTemplateModalTab('lines');
                setTemplateModalOpen(true);
              }}
              title="Edit original template & bold lines"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-md hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-700" />
              <span className="hidden sm:inline">Template</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTemplateModalTab('signatures');
                setTemplateModalOpen(true);
              }}
              title="Manage digital signatures"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-md hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0"
            >
              <PenTool className="w-3.5 h-3.5 text-amber-700" />
              <span className="hidden sm:inline">Sign</span>
            </button>

            {activeView === 'binder' && activeCourse && (
              <>
                <button
                  type="button"
                  onClick={() => setBatchPrintOpen(true)}
                  className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-violet-900 bg-violet-50 border border-violet-200 rounded-md hover:bg-violet-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <FileStack className="w-3.5 h-3.5 text-violet-700" />
                  Export Binder
                </button>
                <button
                  type="button"
                  disabled={exportingWord}
                  onClick={() => void handleExportActiveWord()}
                  title="Download current section as Word (.docx)"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-300 rounded-md hover:bg-blue-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {exportingWord ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5 text-blue-700" />}
                  <span className="hidden sm:inline">Word</span>
                </button>
                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleExportActivePdf()}
                  title="Download current section as PDF"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-900 bg-rose-50 border border-rose-300 rounded-md hover:bg-rose-100 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {exportingPdf ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Printer className="w-3.5 h-3.5 text-rose-700" />}
                  <span className="hidden sm:inline">PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-teal-900 bg-teal-50 border border-teal-300 rounded-md hover:bg-teal-100 transition-colors whitespace-nowrap shrink-0"
                >
                  {previewMode ? <Pencil className="w-3.5 h-3.5 text-teal-700" /> : <Eye className="w-3.5 h-3.5 text-teal-700" />}
                  {previewMode ? 'Edit' : 'Preview'}
                </button>
                {!previewMode &&
                  activeSection !== 'nominal_list' &&
                  activeSection !== 'timetable' &&
                  activeSection !== 'assignment_eval' &&
                  activeSection !== 'retest_slow_learners' && (
                    <button
                      type="button"
                      disabled={savingDoc}
                      onClick={() => void handleSaveCurrentDoc()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-[#059669] to-[#0D9488] rounded-md hover:from-[#047857] hover:to-[#0F766E] disabled:opacity-50 transition-all shadow-xs whitespace-nowrap shrink-0"
                    >
                      {savingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                      {currentIsDirty ? 'Save*' : 'Save'}
                    </button>
                  )}
              </>
            )}
          </div>
        </header>

        {/* Scrollable Workspace Viewport */}
        <main className="flex-1 overflow-y-auto flex flex-col">
          {isGuest && (
            <div className="bg-gradient-to-r from-sky-50 via-teal-50 to-amber-50 dark:from-slate-900 dark:via-slate-800/90 dark:to-slate-900 border-b border-sky-200 dark:border-slate-700 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-800 dark:text-slate-200 no-print">
              <span>
                <strong className="text-[#1B365D] dark:text-sky-300">{guestSession ? 'Guest Workspace' : 'Direct Local Entry Mode'}</strong> — Saved in this browser with no Google login required.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setNewCourseModalOpen(true)}
                  className="px-2.5 py-1 text-[11px] font-medium text-white bg-gradient-to-r from-[#0284C7] to-[#0D9488] rounded hover:from-[#0369A1] hover:to-[#0F766E] transition-all shadow-xs"
                >
                  + New Course (No Timetable)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearGuestToken();
                    setGuestSession(null);
                    setQuickEntryMode(false);
                    setSelectedCourseId('');
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium text-rose-800 bg-white border border-rose-200 rounded hover:bg-rose-50 transition-colors"
                >
                  Exit Local Mode
                </button>
              </div>
            </div>
          )}
          {!isGuest && !isEmailVerified && user && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 no-print">
              <div className="flex items-center gap-2">
                <MailCheck className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Please verify <strong>{user.email}</strong> via the link in your inbox before saving changes to the cloud database.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={verifyingEmail}
                  onClick={() => void handleResendVerification()}
                  className="px-2.5 py-1 font-medium bg-white border border-amber-300 rounded hover:bg-amber-100 disabled:opacity-50"
                >
                  Resend Email
                </button>
                <button
                  type="button"
                  disabled={verifyingEmail}
                  onClick={() => void handleRefreshVerification()}
                  className="px-2.5 py-1 font-medium text-white bg-amber-700 rounded hover:bg-amber-800 disabled:opacity-50"
                >
                  I&apos;ve Verified
                </button>
              </div>
            </div>
          )}
          {loadingWorkspace || !timetable ? (
            <div className="flex-1 flex items-center justify-center p-10">
              <Loader2 className="w-6 h-6 animate-spin text-[#1B365D]" />
            </div>
          ) : activeView === 'timetable' ? (
            <div className="p-4 lg:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Faculty Timetable Workspace
                </span>
                <UndoRedoControls size="sm" showLabels />
              </div>
              <div className="rounded-xl bg-white text-slate-900 border border-slate-200 dark:border-slate-700 shadow-xs overflow-x-auto">
                <TimetableView
                  timetable={timetable}
                  onChange={handleTimetableChange}
                  onSave={handleSaveTimetable}
                  onSyncCourses={handleSyncCourses}
                  onOpenCourseByCode={handleOpenCourseByCode}
                  onOpenManualCourse={() => setNewCourseModalOpen(true)}
                  saving={savingTimetable}
                  syncing={syncingCourses}
                  onToast={toast}
                />
              </div>
            </div>
          ) : activeView === 'calendar' ? (
            <div className="p-4 lg:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Academic Calendar Workspace (Years I–IV)
                </span>
                <UndoRedoControls size="sm" showLabels />
              </div>
              <div className="rounded-xl bg-white text-slate-900 border border-slate-200 dark:border-slate-700 shadow-xs overflow-x-auto">
                <AcademicCalendarView
                  ownerId={activeUid}
                  calendar={academicCalendar}
                  onChange={handleCalendarChange}
                  onSave={handleSaveCalendar}
                  onToast={toast}
                />
              </div>
            </div>
          ) : !activeCourse ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <div className="max-w-sm">
                <h2 className="text-base font-semibold text-slate-900">No course file selected</h2>
                <p className="text-sm text-slate-500 mt-1">
                  Upload your Faculty Timetable and click Sync Courses, or add a course manually.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveView('timetable')}
                  className="mt-4 px-4 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
                >
                  Open Faculty Timetable
                </button>
              </div>
            </div>
          ) : activeView === 'monitor' ? (
            <StudentMonitorView
              course={activeCourse}
              students={students}
              syllabus={getDocPayload<SyllabusPayload>('syllabus')}
              lessonPlan={getDocPayload<LessonPlanPayload>('lesson_plan')}
              monitorData={activeMonitorData}
              plannerData={activePlannerData}
              saving={savingMonitor}
              onChange={handleMonitorChange}
              onSave={handleSaveMonitor}
              onSyncAtRiskToRetest={handleSyncAtRiskToRetest}
              onJumpToSection={(section) => {
                setActiveSection(section);
                setActiveView('binder');
                setPreviewMode(false);
              }}
              onExportSummaryPdf={handleExportMonitorSummaryPdf}
              onExportSummaryWord={handleExportMonitorSummaryWord}
              onToast={toast}
            />
          ) : loadingCourseData ? (
            <div className="flex-1 flex items-center justify-center p-10">
              <Loader2 className="w-5 h-5 animate-spin text-[#1B365D]" />
            </div>
          ) : previewMode ? (
            <div className="sheet-preview-stage flex-1 overflow-y-auto">
              <div className="no-print max-w-[900px] mx-auto w-full text-center text-xs text-slate-600">
                TOC {activeSectionDef.tocCode} · {activeSectionDef.label} · A4{' '}
                {activeSectionDef.orientation === 'landscape' ? 'Landscape' : 'Portrait'}
              </div>
              <div ref={activeExportRef} className={`${batchPrintIds ? 'no-print' : ''} ${linesClass}`}>
                {renderPrintSheet(activeSection)}
              </div>
            </div>
          ) : (
            <div className="no-print max-w-[1140px] w-full mx-auto px-6 py-5 space-y-5">
              {/* Timetable-Wise Course Switcher Strip */}
              {courses.length > 0 && (
                <div className="overflow-x-auto pb-1">
                  <div className="flex items-stretch gap-2 min-w-max">
                    {courses.map((c) => {
                      const isSel = c.id === activeCourse.id;
                      const slots = timetable ? getCourseWeeklySlots(timetable, c.code, c.abbrev) : [];
                      const slotSummary = slots
                        .slice(0, 4)
                        .map((s) => `${s.day.slice(0, 3)} P${s.period}`)
                        .join(' · ');
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            setSelectedCourseId(c.id);
                            setPreviewMode(false);
                          }}
                          className={`text-left px-3 py-2 rounded-md border transition-colors min-w-[175px] max-w-[230px] ${
                            isSel
                              ? 'bg-[#1B365D] border-[#1B365D] text-white'
                              : 'bg-white border-slate-200 text-slate-800 hover:border-[#1B365D]/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono font-semibold">
                            <span>{c.code}</span>
                            <span className={isSel ? 'text-slate-200' : 'text-slate-500'}>
                              {c.yearSem || `${c.weeklyHours}h`}
                            </span>
                          </div>
                          <div className={`text-[11px] truncate mt-0.5 ${isSel ? 'text-slate-100' : 'text-slate-600'}`}>
                            {c.abbrev || c.title}
                          </div>
                          <div
                            className={`text-[10px] font-mono truncate mt-1 tabular-nums ${
                              isSel ? 'text-slate-200' : 'text-slate-400'
                            }`}
                          >
                            {slotSummary || `${c.weeklyHours || 0} hrs/wk`}
                            {slots.length > 4 ? ` +${slots.length - 4}` : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
                    <span className="font-mono text-[#1B365D] dark:text-sky-400 mr-2">{activeSectionDef.tocCode}</span>
                    {activeSectionDef.label}
                  </h1>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    <span className="font-mono">{activeCourse.code}</span>
                    <span className="mx-1.5">·</span>
                    <span>{activeCourse.title}</span>
                    <span className="mx-1.5">·</span>
                    <span>{activeSectionDef.filingNote || 'Course File'}</span>
                    <span className="mx-1.5">·</span>
                    <span>{activeSectionDef.orientation === 'landscape' ? 'A4 Landscape' : 'A4 Portrait'}</span>
                  </div>
                </div>
                {activeHistoryKey && <UndoRedoControls size="sm" showLabels />}
              </div>

              {activeSection === 'toc' && (
                <TocEditor
                  course={activeCourse}
                  studentsCount={students.length}
                  autoStatus={autoTocStatus}
                  onCourseDetailsChange={(patch) => void handleCoursePatch(patch)}
                  onTocMetaChange={(meta) => void handleTocMetaChange(meta)}
                />
              )}

              {activeSection === 'timetable' && (
                <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Linked Individual Faculty Timetable</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      This sheet mirrors your primary Faculty Timetable automatically. Click Preview Sheet to print.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveView('timetable')}
                    className="px-3.5 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
                  >
                    Edit Master Timetable
                  </button>
                </div>
              )}

              {activeSection === 'nominal_list' && (
                <NominalListEditor
                  students={students}
                  onAdd={async (stu) => {
                    const created =
                      isGuest && localUid
                        ? addGuestStudent(localUid, activeCourse.id, { ...stu, orderIndex: students.length })
                        : await addStudent(activeCourse.id, { ...stu, orderIndex: students.length });
                    setStudents((prev) => [...prev, created]);
                    toast('Student added.', 'success');
                  }}
                  onBulkAdd={async (rows) => {
                    const created =
                      isGuest && localUid
                        ? bulkAddGuestStudents(localUid, activeCourse.id, rows, students.length)
                        : await bulkAddStudents(activeCourse.id, rows, students.length);
                    setStudents((prev) => [...prev, ...created]);
                    toast(`Imported ${created.length} student(s).`, 'success');
                  }}
                  onUpdateProfile={async (stu) => {
                    if (isGuest && localUid) {
                      updateGuestStudentProfile(localUid, activeCourse.id, stu.id, stu);
                    } else {
                      await updateStudentProfile(activeCourse.id, stu.id, stu);
                    }
                    setStudents((prev) => prev.map((s) => (s.id === stu.id ? stu : s)));
                  }}
                  onDelete={async (id) => {
                    if (isGuest && localUid) {
                      deleteGuestStudent(localUid, activeCourse.id, id);
                    } else {
                      await deleteStudent(activeCourse.id, id);
                    }
                    setStudents((prev) => prev.filter((s) => s.id !== id));
                    toast('Student removed.', 'info');
                  }}
                />
              )}

              {activeSection === 'syllabus' && (
                <SyllabusEditor
                  data={getDocPayload<SyllabusPayload>('syllabus')}
                  onChange={(next) => setDocPayload('syllabus', next as unknown as Record<string, unknown>)}
                />
              )}

              {activeSection === 'lesson_plan' && (
                <div className="rounded-xl bg-white text-slate-900 border border-slate-200 dark:border-slate-700 p-3 shadow-xs">
                  <LessonPlanEditor
                    course={activeCourse}
                    timetable={timetable}
                    syllabus={getDocPayload<SyllabusPayload>('syllabus')}
                    data={getDocPayload<LessonPlanPayload>('lesson_plan')}
                    yearCalendar={activeYearCalendar}
                    onCourseChange={handleCoursePatch}
                    onChange={(next) => setDocPayload('lesson_plan', next as unknown as Record<string, unknown>)}
                    onToast={toast}
                  />
                </div>
              )}

              {activeSection === 'lecture_notes' && (
                <LectureNotesEditor
                  data={getDocPayload<LectureNotesPayload>('lecture_notes')}
                  onChange={(next) => setDocPayload('lecture_notes', next as unknown as Record<string, unknown>)}
                />
              )}

              {activeSection === 'course_feedback' && (
                <FeedbackEditor
                  mode="course"
                  courseData={getDocPayload<CourseFeedbackPayload>('course_feedback')}
                  onCourseChange={(next) => setDocPayload('course_feedback', next as unknown as Record<string, unknown>)}
                />
              )}

              {activeSection === 'faculty_feedback' && (
                <FeedbackEditor
                  mode="faculty"
                  facultyData={getDocPayload<FacultyFeedbackPayload>('faculty_feedback')}
                  onFacultyChange={(next) => setDocPayload('faculty_feedback', next as unknown as Record<string, unknown>)}
                />
              )}

              {activeSection === 'committee_minutes' && (
                <CommitteeMinutesEditor
                  data={getDocPayload<CommitteeMinutesPayload>('committee_minutes')}
                  onChange={(next) => setDocPayload('committee_minutes', next as unknown as Record<string, unknown>)}
                />
              )}

              {(activeSection === 'ciat_qp_1' ||
                activeSection === 'ciat_qp_2' ||
                activeSection === 'ciat_answer_key_1' ||
                activeSection === 'ciat_answer_key_2' ||
                activeSection === 'assignment_qp' ||
                activeSection === 'assignment_eval' ||
                activeSection === 'assignment_answer_key' ||
                activeSection === 'retest_slow_learners' ||
                activeSection === 'remedial_measures') && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setPlannerExpanded((v) => !v)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-lg border border-teal-200 bg-gradient-to-r from-sky-50 to-teal-50 hover:from-sky-100 hover:to-teal-100 transition-colors text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ClipboardList className="w-4 h-4 text-teal-700 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#1B365D]">
                          CIAT &amp; Assignment Planner (Auto-Build from Syllabus, Lecture Plan &amp; Weak Topics)
                        </div>
                        <div className="text-[11px] text-slate-600 truncate">
                          Generate CIAT 1/2 Question Papers + Answer Keys, Assignments 1/2, and Retest/Remedial plans in one click
                        </div>
                      </div>
                    </div>
                    {plannerExpanded ? (
                      <ChevronUp className="w-4 h-4 text-teal-800 shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-teal-800 shrink-0" />
                    )}
                  </button>
                  {plannerExpanded && (
                    <AssessmentPlannerPanel
                      course={activeCourse}
                      syllabus={getDocPayload<SyllabusPayload>('syllabus')}
                      lessonPlan={getDocPayload<LessonPlanPayload>('lesson_plan')}
                      students={students}
                      monitorData={activeMonitorData}
                      plannerData={activePlannerData}
                      initialTab={
                        activeSection === 'ciat_qp_2' || activeSection === 'ciat_answer_key_2'
                          ? 'ciat2'
                          : activeSection === 'assignment_qp' ||
                              activeSection === 'assignment_eval' ||
                              activeSection === 'assignment_answer_key'
                            ? 'assignment1'
                            : activeSection === 'retest_slow_learners' || activeSection === 'remedial_measures'
                              ? 'retest'
                              : 'ciat1'
                      }
                      saving={savingPlanner}
                      onChange={handlePlannerChange}
                      onSave={handleSavePlanner}
                      onPushCiatToBinder={handlePushCiatToBinder}
                      onPushAssignmentToBinder={handlePushAssignmentToBinder}
                      onGenerateRetestAndRemedial={handleGenerateRetestAndRemedial}
                      onExportMatrixPdf={handleExportAssessmentMatrixPdf}
                      onExportMatrixWord={handleExportAssessmentMatrixWord}
                    />
                  )}
                </div>
              )}

              {activeSection === 'retest_slow_learners' && (
                <RetestSlowLearnersEditor
                  data={getDocPayload<RetestSlowLearnersPayload>('retest_slow_learners')}
                  students={students}
                  onChange={(next) => setDocPayload('retest_slow_learners', next as unknown as Record<string, unknown>)}
                  onUpdateAssessment={async (stu) => {
                    if (isGuest && localUid) {
                      updateGuestStudentAssessment(localUid, activeCourse.id, stu.id, stu);
                    } else {
                      await updateStudentAssessment(activeCourse.id, stu.id, stu);
                    }
                    setStudents((prev) => prev.map((s) => (s.id === stu.id ? stu : s)));
                  }}
                />
              )}

              {activeSection === 'assignment_qp' && (
                <AssignmentQpEditor
                  data={getDocPayload<AssignmentQpPayload>('assignment_qp')}
                  yearCalendar={activeYearCalendar}
                  onChange={(next) => setDocPayload('assignment_qp', next as unknown as Record<string, unknown>)}
                />
              )}

              {activeSection === 'assignment_eval' && (
                <AssignmentEvalEditor
                  students={students}
                  selectedStudentId={selectedEvalStudentId}
                  onSelectStudentId={setSelectedEvalStudentId}
                  onUpdateAssessment={async (stu) => {
                    if (isGuest && localUid) {
                      updateGuestStudentAssessment(localUid, activeCourse.id, stu.id, stu);
                    } else {
                      await updateStudentAssessment(activeCourse.id, stu.id, stu);
                    }
                    setStudents((prev) => prev.map((s) => (s.id === stu.id ? stu : s)));
                  }}
                />
              )}

              {(activeSection === 'assignment_answer_key' ||
                activeSection === 'ciat_answer_key_1' ||
                activeSection === 'ciat_answer_key_2' ||
                activeSection === 'ciat_answer_key_3') && (
                <AnswerKeyEditor
                  data={getDocPayload<AnswerKeyPayload>(activeSection)}
                  onChange={(next) => setDocPayload(activeSection, next as unknown as Record<string, unknown>)}
                />
              )}

              {(activeSection === 'ciat_qp_1' || activeSection === 'ciat_qp_2' || activeSection === 'ciat_qp_3') && (
                <CiatQpEditor
                  data={getDocPayload<CiatQpPayload>(activeSection)}
                  yearCalendar={activeYearCalendar}
                  onChange={(next) => setDocPayload(activeSection, next as unknown as Record<string, unknown>)}
                />
              )}

              {activeSection === 'remedial_measures' && (
                <RemedialEditor
                  data={getDocPayload<RemedialMeasuresPayload>('remedial_measures')}
                  onChange={(next) => setDocPayload('remedial_measures', next as unknown as Record<string, unknown>)}
                />
              )}

              {isIndexOnlySection(activeSection) && (
                <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Index Divider Summary &amp; Remarks (SL.No. {activeSectionDef.tocCode})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Add concise summary notes to print on the official Sasurie index cover sheet, and upload your signed documents below.
                    </p>
                  </div>
                  <textarea
                    rows={5}
                    value={activeCourse.tocMeta?.itemNotes?.[activeSectionDef.tocKey] || ''}
                    placeholder={`Enter remarks, audit notes, or summary for ${activeSectionDef.label}...`}
                    onChange={(e) => handleLocalItemNote(activeSectionDef.tocKey, e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => void handleSaveCurrentDoc()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Remarks
                    </button>
                  </div>
                </section>
              )}

              {/* Google Docs Live Sync enabled for Google-authenticated faculty */}
              {!isGuest ? (
                <GoogleDocsPanel
                  course={activeCourse}
                  sectionId={activeSection}
                  sectionLabel={`${activeSectionDef.tocCode} ${activeSectionDef.shortLabel}`}
                  lessonPlan={activeSection === 'lesson_plan' ? getDocPayload<LessonPlanPayload>('lesson_plan') : undefined}
                  exportContainerRef={activeExportRef}
                  onImportLessonRows={activeSection === 'lesson_plan' ? handleImportLessonRowsFromDocs : undefined}
                  onSyncExtracted={handleSyncExtractedDocument}
                  onToast={toast}
                />
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-600 no-print">
                  Google Docs live sync is available when signed in with Google. Word (.docx), PDF export, print, and bulk entry work directly in local mode.
                </div>
              )}

              {/* Verbatim Document Upload Panel on every SL.No. 1–18 index section */}
              <DocumentUploadPanel
                ownerId={activeUid}
                courseId={activeCourse.id}
                sectionId={activeSection}
                tocKey={activeSectionDef.tocKey}
                sectionLabel={`${activeSectionDef.tocCode} ${activeSectionDef.shortLabel}`}
                attachments={(activeCourse.tocMeta?.attachments || []).filter(
                  (a) => a.tocKey === activeSectionDef.tocKey,
                )}
                onAdded={handleAttachmentAdded}
                onRemoved={handleAttachmentRemoved}
                onSyncExtracted={handleSyncExtractedDocument}
                onToast={toast}
              />
            </div>
          )}
        </main>
      </div>

      {/* Hidden Single-Section Export & Print Containers (always mounted so Word & PDF work in both Edit & Preview modes) */}
      {activeCourse && !previewMode && !batchPrintIds && (
        <div className={`print-only ${linesClass}`}>
          {renderPrintSheet(activeSection)}
        </div>
      )}
      {activeCourse && (
        <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
          <div ref={activeExportRef} className={linesClass}>{renderPrintSheet(activeSection)}</div>
        </div>
      )}

      {/* Hidden Dedicated Monitor & Assessment Matrix Export Containers */}
      {activeCourse && (
        <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
          <div ref={monitorSummaryRef} className={linesClass}>
            <StudentUnderstandingSummaryPrintSheet
              course={activeCourse}
              students={students}
              lessonPlan={getDocPayload<LessonPlanPayload>('lesson_plan')}
              monitorData={activeMonitorData}
            />
          </div>
          <div ref={assessmentMatrixRef} className={linesClass}>
            <AssessmentMatrixPrintSheet
              course={activeCourse}
              students={students}
              lessonPlan={getDocPayload<LessonPlanPayload>('lesson_plan')}
              monitorData={activeMonitorData}
              plannerData={activePlannerData}
            />
          </div>
        </div>
      )}

      {/* Hidden Batch Print Container */}
      {batchPrintIds && activeCourse && (
        <div className={`print-only ${linesClass}`}>
          {batchPrintIds.map((id) => renderPrintSheet(id))}
          {batchExtraReports.includes('student_understanding_summary') && (
            <StudentUnderstandingSummaryPrintSheet
              course={activeCourse}
              students={students}
              lessonPlan={getDocPayload<LessonPlanPayload>('lesson_plan')}
              monitorData={activeMonitorData}
            />
          )}
          {batchExtraReports.includes('assessment_matrix') && (
            <AssessmentMatrixPrintSheet
              course={activeCourse}
              students={students}
              lessonPlan={getDocPayload<LessonPlanPayload>('lesson_plan')}
              monitorData={activeMonitorData}
              plannerData={activePlannerData}
            />
          )}
        </div>
      )}

      {/* Hidden Batch Word (.docx) Export Container */}
      {batchWordIds && activeCourse && (
        <div className="fixed -left-[9999px] top-0 pointer-events-none" aria-hidden="true">
          <div ref={batchWordRef} className={linesClass}>
            {batchWordIds.map((id) => renderPrintSheet(id))}
            {batchExtraReports.includes('student_understanding_summary') && (
              <StudentUnderstandingSummaryPrintSheet
                course={activeCourse}
                students={students}
                lessonPlan={getDocPayload<LessonPlanPayload>('lesson_plan')}
                monitorData={activeMonitorData}
              />
            )}
            {batchExtraReports.includes('assessment_matrix') && (
              <AssessmentMatrixPrintSheet
                course={activeCourse}
                students={students}
                lessonPlan={getDocPayload<LessonPlanPayload>('lesson_plan')}
                monitorData={activeMonitorData}
                plannerData={activePlannerData}
              />
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      {templateModalOpen && (
        <TemplateSettingsModal
          templateConfig={effectiveTemplateConfig}
          signatures={effectiveSignatures}
          defaultFacultyName={profile?.displayName || user?.displayName || guestSession?.user.displayName || ''}
          initialTab={templateModalTab}
          onClose={() => setTemplateModalOpen(false)}
          onSave={handleSaveTemplateSettings}
        />
      )}

      {profileModalOpen && profile && (
        <ProfileModal profile={profile} onClose={() => setProfileModalOpen(false)} onSave={handleSaveProfile} />
      )}

      {checkModalOpen && (
        <ParameterCheckModal
          courseCode={activeCourse?.code}
          audit={parameterAudit}
          onClose={() => setCheckModalOpen(false)}
          onJump={handleAuditJump}
        />
      )}

      {batchPrintOpen && activeCourse && (
        <BatchPrintModal
          courseCode={activeCourse.code}
          onClose={() => setBatchPrintOpen(false)}
          onPrintSelected={handlePrintBatch}
          onExportWordSelected={handleExportBatchWord}
        />
      )}

      {newCourseModalOpen && (
        <ManualCourseModal
          profile={profile}
          academicCalendar={academicCalendar}
          onClose={() => setNewCourseModalOpen(false)}
          onCreate={handleCreateManualCourse}
        />
      )}

      {/* Toasts */}
      <div className="no-print fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-4 py-2.5 rounded-lg border text-xs font-medium shadow-lg ${
              t.tone === 'success'
                ? 'bg-emerald-600 border-emerald-500 text-white'
                : t.tone === 'error'
                  ? 'bg-rose-600 border-rose-500 text-white'
                  : 'bg-[#1B365D] border-sky-500/60 text-white'
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </div>
    </WorkspaceHistoryBridge>
    </IqacConfigProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CourseFileApp />
    </ErrorBoundary>
  );
}
