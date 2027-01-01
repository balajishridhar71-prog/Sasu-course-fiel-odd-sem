import React, { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  ExternalLink,
  Mail,
  MessageCircle,
  Plus,
  Send,
  Trash2,
  Users,
} from 'lucide-react';
import {
  type CourseBinder,
  type LessonPlanPayload,
  type LessonPlanRow,
  type StudentMonitorData,
  type StudentProgressTask,
  type StudentRecord,
  type StudentTaskTarget,
  type SyllabusPayload,
} from '../types/iqac';
import {
  ALL_UNITS,
  buildGmailComposeUrl,
  buildProgressBasedTasks,
  buildSyllabusAlignmentReport,
  buildWhatsAppShareUrl,
  type CourseMonitorAnalytics,
  formatTaskShareMessage,
} from '../lib/studentAnalytics';
import { UndoRedoControls } from './UndoRedoControls';

interface StudentTasksOutreachPanelProps {
  course: CourseBinder;
  students: StudentRecord[];
  syllabus: SyllabusPayload;
  lessonPlan: LessonPlanPayload;
  activePeriod: LessonPlanRow | null;
  monitorData: StudentMonitorData;
  analytics: CourseMonitorAnalytics;
  onChange: (next: StudentMonitorData) => void;
  onJumpToSection: (section: 'syllabus' | 'lesson_plan' | 'assignment_qp') => void;
  onToast?: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const TARGET_LABELS: Record<StudentTaskTarget, string> = {
  'at-risk': 'At-Risk / Support',
  progressing: 'Progressing',
  mastered: 'Mastered / Enrichment',
  all: 'All Students',
};

function targetTone(t: StudentTaskTarget): string {
  if (t === 'at-risk') return 'text-rose-800 bg-rose-50 border-rose-200';
  if (t === 'progressing') return 'text-amber-900 bg-amber-50 border-amber-200';
  if (t === 'mastered') return 'text-emerald-800 bg-emerald-50 border-emerald-200';
  return 'text-sky-900 bg-sky-50 border-sky-200';
}

export const StudentTasksOutreachPanel: React.FC<StudentTasksOutreachPanelProps> = ({
  course,
  students,
  syllabus,
  lessonPlan,
  activePeriod,
  monitorData,
  analytics,
  onChange,
  onJumpToSection,
  onToast,
}) => {
  const [contactsOpen, setContactsOpen] = useState(false);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Quick manual task builder state
  const [draftTarget, setDraftTarget] = useState<StudentTaskTarget>('all');
  const [draftTitle, setDraftTitle] = useState('');
  const [draftInstructions, setDraftInstructions] = useState('');
  const [draftDueDate, setDraftDueDate] = useState('');

  const tasks = monitorData.tasks || [];
  const contacts = monitorData.contacts || {};
  const classroomUrl = monitorData.googleClassroomUrl?.trim() || '';
  const safeClassroomHref = /^https?:\/\//i.test(classroomUrl)
    ? classroomUrl
    : 'https://classroom.google.com/';

  const alignment = useMemo(
    () => buildSyllabusAlignmentReport(course, syllabus, lessonPlan, analytics),
    [course, syllabus, lessonPlan, analytics],
  );

  const studentsByTarget = useMemo(() => {
    const atRisk = analytics.studentInsights.filter((s) => s.isAtRisk).map((s) => s.student);
    const progressing = analytics.studentInsights
      .filter((s) => s.overallStatus === 'Progressing')
      .map((s) => s.student);
    const mastered = analytics.studentInsights
      .filter((s) => s.overallStatus === 'Mastered')
      .map((s) => s.student);
    return {
      'at-risk': atRisk,
      progressing,
      mastered,
      all: students,
    } as Record<StudentTaskTarget, StudentRecord[]>;
  }, [analytics.studentInsights, students]);

  const copyText = (text: string, id: string, message: string) => {
    void navigator.clipboard?.writeText(text).then(
      () => {
        setCopiedId(id);
        setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
        onToast?.(message, 'success');
      },
      () => {
        onToast?.('Select and copy the message text manually.', 'info');
      },
    );
  };

  const addTask = (task: Omit<StudentProgressTask, 'id' | 'createdAt' | 'completedStudentIds'>) => {
    const created: StudentProgressTask = {
      ...task,
      id: `task-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toLocaleDateString('en-GB'),
      completedStudentIds: [],
    };
    onChange({
      ...monitorData,
      tasks: [created, ...tasks],
    });
    setExpandedTaskId(created.id);
    onToast?.(`Added task "${created.title}". Save Monitor to persist.`, 'success');
  };

  const handleAutoGenerateFromPeriod = () => {
    if (!activePeriod) {
      onToast?.('Select a Lecture Plan period first.', 'info');
      return;
    }
    const templates = buildProgressBasedTasks(course, activePeriod, syllabus);
    const now = new Date().toLocaleDateString('en-GB');
    const created: StudentProgressTask[] = templates.map((tpl, idx) => ({
      id: `task-${Date.now().toString(36)}-${idx}`,
      ...tpl,
      dueDate: draftDueDate,
      createdAt: now,
      completedStudentIds: [],
    }));
    onChange({
      ...monitorData,
      tasks: [...created, ...tasks],
    });
    setExpandedTaskId(created[0].id);
    onToast?.(`Generated 3 progress-based tasks for ${activePeriod.unit} (${activePeriod.topic || 'Active Period'}).`, 'success');
  };

  const handleCreateCustomTask = () => {
    if (!draftTitle.trim() || !draftInstructions.trim()) return;
    addTask({
      targetGroup: draftTarget,
      unit: activePeriod?.unit || ALL_UNITS[0],
      lessonRowId: activePeriod?.id,
      topic: activePeriod?.topic?.trim() || `${activePeriod?.unit || 'UNIT-I'} Topic`,
      title: draftTitle.trim(),
      instructions: draftInstructions.trim(),
      source: 'custom',
      dueDate: draftDueDate,
    });
    setDraftTitle('');
    setDraftInstructions('');
  };

  const updateTask = (taskId: string, patch: Partial<StudentProgressTask>) => {
    onChange({
      ...monitorData,
      tasks: tasks.map((t) => (t.id === taskId ? { ...t, ...patch } : t)),
    });
  };

  const removeTask = (taskId: string) => {
    onChange({
      ...monitorData,
      tasks: tasks.filter((t) => t.id !== taskId),
    });
  };

  const toggleTaskStudentDone = (task: StudentProgressTask, studentId: string) => {
    const doneSet = new Set(task.completedStudentIds || []);
    if (doneSet.has(studentId)) doneSet.delete(studentId);
    else doneSet.add(studentId);
    updateTask(task.id, { completedStudentIds: Array.from(doneSet) });
  };

  const updateContact = (studentId: string, field: 'email' | 'whatsapp', value: string) => {
    onChange({
      ...monitorData,
      contacts: {
        ...contacts,
        [studentId]: {
          ...(contacts[studentId] || {}),
          [field]: value,
        },
      },
    });
  };

  const emailsWithCount = students.filter((s) => contacts[s.id]?.email?.includes('@')).length;
  const phonesWithCount = students.filter((s) => (contacts[s.id]?.whatsapp || '').replace(/\D/g, '').length >= 10).length;

  return (
    <div className="space-y-5">
      {/* 1. Google Classroom / Gmail / WhatsApp Channels Setup */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Share Channels · Google Classroom, Gmail &amp; WhatsApp
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Connect your course link and student contacts once to share differentiated tasks in one click.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <UndoRedoControls />
            <button
              type="button"
              onClick={() => setContactsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B365D] dark:text-sky-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Users className="w-3.5 h-3.5" />
              Student Contacts ({emailsWithCount} emails · {phonesWithCount} WhatsApp)
              {contactsOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="block">
            <span className="font-medium text-slate-700 dark:text-slate-300 block mb-1">Google Classroom Course URL</span>
            <div className="flex gap-2">
              <input
                type="url"
                value={monitorData.googleClassroomUrl || ''}
                placeholder="https://classroom.google.com/c/..."
                onChange={(e) => onChange({ ...monitorData, googleClassroomUrl: e.target.value })}
                className="flex-1 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              />
              <a
                href={safeClassroomHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-md hover:bg-emerald-100 dark:hover:bg-emerald-900/60 whitespace-nowrap"
              >
                Open
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </label>
          <label className="block">
            <span className="font-medium text-slate-700 dark:text-slate-300 block mb-1">WhatsApp Class Group Label / Link</span>
            <input
              type="text"
              value={monitorData.whatsappGroupLabel || ''}
              placeholder="e.g. III Civil A — Structural Analysis Group"
              onChange={(e) => onChange({ ...monitorData, whatsappGroupLabel: e.target.value })}
              className="w-full px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>

        {contactsOpen && (
          <div className="border-t border-slate-200 dark:border-slate-800 overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-left">
                <tr>
                  <th className="py-2 px-3 w-32">Reg. No.</th>
                  <th className="py-2 px-3">Student Name</th>
                  <th className="py-2 px-3">Email (Gmail BCC)</th>
                  <th className="py-2 px-3 w-48">WhatsApp No. (10 digits)</th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="border-b border-slate-100 dark:border-slate-800 last:border-b-0">
                    <td className="py-1.5 px-3 font-mono dark:text-slate-300">{s.regNo}</td>
                    <td className="py-1.5 px-3 font-medium text-slate-800 dark:text-slate-100">{s.name}</td>
                    <td className="py-1.5 px-3">
                      <input
                        type="email"
                        value={contacts[s.id]?.email || ''}
                        placeholder="student@sasurie.com"
                        onChange={(e) => updateContact(s.id, 'email', e.target.value)}
                        className="w-full px-2 py-1 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-1.5 px-3">
                      <input
                        type="tel"
                        value={contacts[s.id]?.whatsapp || ''}
                        placeholder="9876543210"
                        onChange={(e) => updateContact(s.id, 'whatsapp', e.target.value)}
                        className="w-full px-2 py-1 font-mono border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 2. Progress-Based Task Builder */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Assign Tasks Based on Student Progress
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Active Lecture Plan link:{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {activePeriod ? `${activePeriod.unit} · ${activePeriod.topic || 'Untitled Period'}` : 'None selected'}
              </strong>
              {' · '}
              <span className="tabular-nums">
                {studentsByTarget['at-risk'].length} At-Risk · {studentsByTarget.progressing.length} Progressing · {studentsByTarget.mastered.length} Mastered
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <UndoRedoControls />
            <button
              type="button"
              disabled={!activePeriod}
              onClick={handleAutoGenerateFromPeriod}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-gradient-to-r from-[#1B365D] to-[#0284C7] rounded-md hover:opacity-95 disabled:opacity-45 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Generate 3 Tiered Tasks from Active Period
            </button>
          </div>
        </div>

        {/* Manual Task Form */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 text-xs">
          <select
            value={draftTarget}
            onChange={(e) => setDraftTarget(e.target.value as StudentTaskTarget)}
            className="md:col-span-3 px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
          >
            <option value="all">All Students ({students.length})</option>
            <option value="at-risk">At-Risk / Support ({studentsByTarget['at-risk'].length})</option>
            <option value="progressing">Progressing ({studentsByTarget.progressing.length})</option>
            <option value="mastered">Mastered / Enrichment ({studentsByTarget.mastered.length})</option>
          </select>
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => setDraftTitle(e.target.value)}
            placeholder="Custom task title..."
            className="md:col-span-6 px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
          />
          <input
            type="text"
            value={draftDueDate}
            onChange={(e) => setDraftDueDate(e.target.value)}
            placeholder="Due date (DD.MM.YYYY)"
            className="md:col-span-3 px-2.5 py-1.5 font-mono border border-slate-300 rounded-md bg-white"
          />
          <textarea
            rows={2}
            value={draftInstructions}
            onChange={(e) => setDraftInstructions(e.target.value)}
            placeholder="Task instructions, numerical problem, or Google Classroom note..."
            className="md:col-span-10 px-2.5 py-1.5 border border-slate-300 rounded-md bg-white"
          />
          <button
            type="button"
            disabled={!draftTitle.trim() || !draftInstructions.trim()}
            onClick={handleCreateCustomTask}
            className="md:col-span-2 inline-flex items-center justify-center gap-1 px-3 py-1.5 font-medium text-white bg-[#059669] hover:bg-[#047857] rounded-md disabled:opacity-40"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Task
          </button>
        </div>

        {/* Active Tasks List */}
        <div className="space-y-3 pt-2">
          {tasks.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-md p-6 text-center text-xs text-slate-500">
              No tasks created yet. Click <strong>Generate 3 Tiered Tasks from Active Period</strong> or turn any Syllabus suggestion below into a task.
            </div>
          ) : (
            tasks.map((task) => {
              const targetStudents = studentsByTarget[task.targetGroup] || [];
              const targetEmails = targetStudents
                .map((s) => contacts[s.id]?.email || '')
                .filter((e) => e.includes('@'));
              const doneSet = new Set(task.completedStudentIds || []);
              const shareMsg = formatTaskShareMessage(course, task, classroomUrl);
              const gmailHref = buildGmailComposeUrl(
                `[${course.code}] ${task.title} (${task.unit})`,
                shareMsg,
                targetEmails,
              );
              const waHref = buildWhatsAppShareUrl(shareMsg);
              const isExpanded = expandedTaskId === task.id;

              return (
                <div key={task.id} className="border border-slate-200 rounded-lg p-3.5 space-y-2.5 bg-slate-50/35">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className={`px-2 py-0.5 rounded border font-semibold ${targetTone(task.targetGroup)}`}>
                          {TARGET_LABELS[task.targetGroup]} ({targetStudents.length})
                        </span>
                        <span className="font-mono text-slate-500">{task.unit}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600 truncate max-w-[260px]">{task.topic}</span>
                        {task.dueDate && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono text-slate-600">Due {task.dueDate}</span>
                          </>
                        )}
                      </div>
                      <input
                        type="text"
                        value={task.title}
                        onChange={(e) => updateTask(task.id, { title: e.target.value })}
                        className="w-full font-semibold text-sm text-slate-900 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-sky-500 focus:outline-none py-0.5"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTask(task.id)}
                      className="p-1 text-slate-400 hover:text-rose-600"
                      title="Delete task"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <textarea
                    rows={2}
                    value={task.instructions}
                    onChange={(e) => updateTask(task.id, { instructions: e.target.value })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white"
                  />

                  {/* Outreach Buttons: Copy / Google Classroom / Gmail / WhatsApp */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
                      <button
                        type="button"
                        onClick={() => copyText(shareMsg, task.id, 'Formatted task copied to clipboard.')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
                      >
                        {copiedId === task.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
                        {copiedId === task.id ? 'Copied' : 'Copy Text'}
                      </button>

                      <a
                        href={safeClassroomHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          void navigator.clipboard?.writeText(shareMsg);
                          onToast?.('Task copied — paste into Google Classroom assignment/stream.', 'info');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100"
                      >
                        <BookOpenCheck className="w-3.5 h-3.5 text-emerald-700" />
                        Google Classroom
                      </a>

                      <a
                        href={gmailHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-rose-900 bg-rose-50 border border-rose-200 rounded-md hover:bg-rose-100"
                      >
                        <Mail className="w-3.5 h-3.5 text-rose-700" />
                        Gmail{targetEmails.length > 0 ? ` (${targetEmails.length} BCC)` : ''}
                      </a>

                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 font-medium text-teal-900 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-teal-700" />
                        WhatsApp Group
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                      className="text-xs font-medium text-[#1B365D] hover:underline tabular-nums"
                    >
                      Completion: {doneSet.size}/{targetStudents.length} {isExpanded ? '▴' : '▾'}
                    </button>
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-slate-200 max-h-52 overflow-y-auto">
                      {targetStudents.length === 0 ? (
                        <p className="text-xs text-slate-500">No students currently fall in this progress group.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {targetStudents.map((s) => {
                            const phone = contacts[s.id]?.whatsapp;
                            const hasPhone = Boolean(phone && phone.replace(/\D/g, '').length >= 10);
                            return (
                              <div key={s.id} className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs">
                                <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={doneSet.has(s.id)}
                                    onChange={() => toggleTaskStudentDone(task, s.id)}
                                    className="rounded border-slate-300 text-emerald-600"
                                  />
                                  <span className="truncate font-medium text-slate-800">{s.name}</span>
                                </label>
                                {hasPhone && (
                                  <a
                                    href={buildWhatsAppShareUrl(`Hi ${s.name},\n\n${shareMsg}`, phone)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title={`Send direct WhatsApp to ${s.name}`}
                                    className="text-teal-700 hover:text-teal-900 shrink-0"
                                  >
                                    <MessageCircle className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 3. Check Suggestions from Syllabus & Assignments from Syllabus */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Syllabus Alignment Check · Study Suggestions &amp; Assignment Ideas (Sec. 4 → Sec. 5)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Compares every Syllabus unit against your Lecture Plan coverage and Student Monitor clarity scores.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <UndoRedoControls />
            <button
              type="button"
              onClick={() => onJumpToSection('syllabus')}
              className="px-2.5 py-1.5 text-xs font-medium text-[#1B365D] dark:text-sky-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Open Syllabus (Sec. 4)
            </button>
            <button
              type="button"
              onClick={() => onJumpToSection('assignment_qp')}
              className="px-2.5 py-1.5 text-xs font-medium text-[#1B365D] dark:text-sky-200 bg-sky-50 dark:bg-slate-800 border border-sky-200 dark:border-slate-700 rounded-md hover:bg-sky-100 dark:hover:bg-slate-700"
            >
              Open Assignment QP (Sec. 11)
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {alignment.map((u) => {
            const statusCls =
              u.status === 'Aligned'
                ? 'text-emerald-700'
                : u.status === 'Needs Revision'
                  ? 'text-rose-700'
                  : u.status === 'Missing Lesson Plan'
                    ? 'text-amber-700'
                    : 'text-slate-500';
            return (
              <div key={u.unit} className="p-4 space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#1B365D] mr-2">{u.unit}</span>
                    <span className="text-sm font-semibold text-slate-900">{u.title}</span>
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2 tabular-nums">
                    <span>{u.syllabusHours}h syllabus</span>
                    <span aria-hidden="true">·</span>
                    <span>{u.lessonPlanCount} planned ({u.deliveredCount} delivered)</span>
                    <span aria-hidden="true">·</span>
                    <span>{u.evaluatedCount} evaluated</span>
                    {u.avgClarity > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-slate-800">{u.avgClarity.toFixed(1)}/5 avg</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${statusCls}`}>{u.status}</span>
                  </div>
                </div>

                {u.syllabusTopics.length > 0 && (
                  <div className="text-[11px] text-slate-600">
                    <strong className="text-slate-700">Syllabus topics:</strong>{' '}
                    {u.syllabusTopics.join(' · ')}
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
                  {/* Study Suggestions */}
                  <div className="bg-sky-50/45 border border-sky-200/80 rounded-md p-3 space-y-2">
                    <div className="font-semibold text-sky-950">Suggested Actions from Syllabus</div>
                    <ul className="space-y-1.5 text-slate-700">
                      {u.studySuggestions.map((s, idx) => (
                        <li key={idx} className="flex items-start justify-between gap-2">
                          <span>• {s}</span>
                          <button
                            type="button"
                            onClick={() =>
                              addTask({
                                targetGroup: u.weakCount > 0 ? 'at-risk' : 'all',
                                unit: u.unit,
                                topic: u.title,
                                title: `${u.unit} Syllabus Action: ${s.slice(0, 48)}`,
                                instructions: s,
                                source: 'syllabus',
                                dueDate: draftDueDate,
                              })
                            }
                            className="text-[10.5px] font-medium text-[#1B365D] hover:underline shrink-0"
                          >
                            + Task
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Assignment Suggestions from Syllabus */}
                  <div className="bg-amber-50/40 border border-amber-200/80 rounded-md p-3 space-y-2">
                    <div className="font-semibold text-amber-950">Assignment Ideas from Syllabus</div>
                    <div className="space-y-1.5">
                      {u.assignmentSuggestions.map((a, idx) => (
                        <div key={idx} className="flex items-start justify-between gap-2 text-slate-700">
                          <div className="min-w-0">
                            <span className="font-mono text-[10.5px] text-amber-900 font-semibold">
                              [{a.type} · {a.co}/{a.bt}]
                            </span>{' '}
                            <span>{a.prompt}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              addTask({
                                targetGroup: idx === 0 && u.weakCount > 0 ? 'at-risk' : 'progressing',
                                unit: u.unit,
                                topic: a.topic,
                                title: `${u.unit} ${a.type}: ${a.topic.slice(0, 42)}`,
                                instructions: a.prompt,
                                source: 'syllabus',
                                dueDate: draftDueDate,
                              })
                            }
                            className="text-[10.5px] font-medium text-amber-900 hover:underline shrink-0"
                          >
                            + Assign
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
