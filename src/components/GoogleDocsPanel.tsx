import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FilePlus2,
  FileText,
  Loader2,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import type { BinderSectionId, CourseBinder, LessonPlanPayload, LessonPlanRow } from '../types/iqac';
import { clearDocsAccessToken, connectGoogleDocs, getDocsAccessToken } from '../lib/firebase';
import {
  buildGoogleDocUrl,
  createLessonPlanGoogleDoc,
  createSectionGoogleDoc,
  extractContainerSnapshotForDocs,
  extractGoogleDocId,
  extractGridFromGoogleDoc,
  extractPlainTextFromGoogleDoc,
  fetchGoogleDoc,
  GoogleDocsAuthError,
  updateLessonPlanGoogleDoc,
  updateSectionGoogleDoc,
} from '../lib/googleDocs';
import { buildLessonRowsFromGrid, LESSON_UNITS, type LessonUnit } from '../lib/tablePaste';

interface GoogleDocsPanelProps {
  course: CourseBinder;
  sectionId: BinderSectionId;
  sectionLabel: string;
  lessonPlan?: LessonPlanPayload;
  exportContainerRef?: React.RefObject<HTMLDivElement | null>;
  onImportLessonRows?: (rows: LessonPlanRow[], targetUnit: LessonUnit | 'auto', mode: 'append' | 'replace') => void;
  onSyncExtracted?: (target: string, extracted: Record<string, unknown>, fileName: string) => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}

const storageKey = (courseId: string, sectionId: string) => `sasurie_gdoc_${courseId}_${sectionId}`;

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function GoogleLogoIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export const GoogleDocsPanel: React.FC<GoogleDocsPanelProps> = ({
  course,
  sectionId,
  sectionLabel,
  lessonPlan,
  exportContainerRef,
  onImportLessonRows,
  onSyncExtracted,
  onToast,
}) => {
  const isLessonPlan = sectionId === 'lesson_plan';
  const [connected, setConnected] = useState(() => Boolean(getDocsAccessToken()));
  const [connecting, setConnecting] = useState(false);
  const [docInput, setDocInput] = useState('');
  const [linkedDocTitle, setLinkedDocTitle] = useState('');
  const [linkedDocId, setLinkedDocId] = useState('');
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [updatingDoc, setUpdatingDoc] = useState(false);
  const [authError, setAuthError] = useState('');
  const [confirmOverwriteOpen, setConfirmOverwriteOpen] = useState(false);

  // Loaded Google Doc preview state (for Lesson Plan deterministic table preview)
  const [previewGrid, setPreviewGrid] = useState<string[][] | null>(null);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewTables, setPreviewTables] = useState(0);
  const [targetUnit, setTargetUnit] = useState<LessonUnit | 'auto'>('auto');
  const [mode, setMode] = useState<'replace' | 'append'>('replace');

  useEffect(() => {
    setConnected(Boolean(getDocsAccessToken()));
    try {
      const key = storageKey(course.id, sectionId);
      const legacyKey = isLessonPlan ? `sasurie_gdoc_lesson_${course.id}` : '';
      const raw = localStorage.getItem(key) || (legacyKey ? localStorage.getItem(legacyKey) : null);
      if (raw) {
        const parsed = JSON.parse(raw) as { id?: string; title?: string; url?: string };
        setLinkedDocId(parsed.id || '');
        setLinkedDocTitle(parsed.title || '');
        setDocInput(parsed.url || (parsed.id ? buildGoogleDocUrl(parsed.id) : ''));
      } else {
        setLinkedDocId('');
        setLinkedDocTitle('');
        setDocInput('');
      }
    } catch {
      setLinkedDocId('');
      setLinkedDocTitle('');
      setDocInput('');
    }
    setPreviewGrid(null);
    setAuthError('');
  }, [course.id, sectionId, isLessonPlan]);

  const rememberDoc = (id: string, title: string) => {
    const url = buildGoogleDocUrl(id);
    setLinkedDocId(id);
    setLinkedDocTitle(title);
    setDocInput(url);
    try {
      localStorage.setItem(storageKey(course.id, sectionId), JSON.stringify({ id, title, url }));
    } catch {
      // Ignore storage quota errors
    }
  };

  const parsedPreview = useMemo(() => {
    if (!previewGrid || previewGrid.length === 0) return null;
    return buildLessonRowsFromGrid(previewGrid, {
      targetUnit,
      stripSerialCol: 'auto',
      skipHeaderRows: true,
    });
  }, [previewGrid, targetUnit]);

  const unitCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of parsedPreview?.rows || []) {
      counts[r.unit] = (counts[r.unit] || 0) + 1;
    }
    return counts;
  }, [parsedPreview]);

  const handleConnect = async () => {
    setConnecting(true);
    setAuthError('');
    try {
      await connectGoogleDocs();
      setConnected(true);
      onToast('Connected to Google Docs.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Docs connection was cancelled.';
      setAuthError(msg);
      onToast(msg, 'error');
    } finally {
      setConnecting(false);
    }
  };

  const handleAuthExpired = (err: GoogleDocsAuthError) => {
    clearDocsAccessToken();
    setConnected(false);
    setAuthError(err.message);
    onToast(err.message, 'error');
  };

  const handleLoadAndSyncDoc = async () => {
    const docId = extractGoogleDocId(docInput);
    if (!docId) {
      onToast('Please paste a valid Google Docs URL or document ID.', 'error');
      return;
    }
    const token = getDocsAccessToken();
    if (!token) {
      setConnected(false);
      setAuthError('Please connect Google Docs first.');
      return;
    }

    setLoadingDoc(true);
    setAuthError('');
    try {
      const doc = await fetchGoogleDoc(docId, token);
      rememberDoc(doc.documentId, doc.title);

      if (isLessonPlan && onImportLessonRows) {
        const extracted = extractGridFromGoogleDoc(doc);
        setPreviewTitle(doc.title);
        setPreviewTables(extracted.tableCount);
        setPreviewGrid(extracted.grid);
        if (extracted.grid.length === 0) {
          onToast('This Google Doc appears to be empty.', 'info');
        } else {
          onToast(
            `Loaded "${doc.title}" (${extracted.tableCount} table(s)). Review preview and click Import.`,
            'success',
          );
        }
        return;
      }

      // Universal sync for ALL other Course File sections (SL.No. 1–18)
      const fullText = extractPlainTextFromGoogleDoc(doc);
      if (!fullText) {
        onToast('This Google Doc appears to be empty.', 'info');
        return;
      }

      if (!onSyncExtracted) {
        onToast('Loaded Google Doc, but no template sync handler is attached.', 'info');
        return;
      }

      const res = await fetch('/api/extract-course-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sectionId,
          fileName: `${doc.title}.txt`,
          mimeType: 'text/plain',
          fileBase64: utf8ToBase64(fullText.slice(0, 60000)),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || `Failed to sync Google Doc into ${sectionLabel} (${res.status})`);
      }

      const data = json?.data;
      if (data?.target && data?.extracted) {
        await onSyncExtracted(data.target, data.extracted, doc.title);
      } else {
        onToast(`No structured content detected in "${doc.title}".`, 'info');
      }
    } catch (err) {
      if (err instanceof GoogleDocsAuthError) {
        handleAuthExpired(err);
      } else {
        const msg = err instanceof Error ? err.message : 'Could not read Google Doc.';
        setAuthError(msg);
        onToast(msg, 'error');
      }
    } finally {
      setLoadingDoc(false);
    }
  };

  const handleCreateDoc = async () => {
    const token = getDocsAccessToken();
    if (!token) {
      setConnected(false);
      setAuthError('Please connect Google Docs first.');
      return;
    }
    setCreatingDoc(true);
    setAuthError('');
    try {
      if (isLessonPlan && lessonPlan) {
        const created = await createLessonPlanGoogleDoc(course, lessonPlan, token);
        rememberDoc(created.documentId, created.title);
        onToast(`Created Google Doc "${created.title}" with ${lessonPlan.rows.length} row(s).`, 'success');
      } else {
        const snap = extractContainerSnapshotForDocs(exportContainerRef?.current || null, sectionLabel);
        const created = await createSectionGoogleDoc(course, sectionLabel, snap.intro, token);
        rememberDoc(created.documentId, created.title);
        onToast(`Created Google Doc "${created.title}".`, 'success');
      }
    } catch (err) {
      if (err instanceof GoogleDocsAuthError) {
        handleAuthExpired(err);
      } else {
        const msg = err instanceof Error ? err.message : 'Could not create Google Doc.';
        setAuthError(msg);
        onToast(msg, 'error');
      }
    } finally {
      setCreatingDoc(false);
    }
  };

  const handleConfirmOverwriteDoc = async () => {
    const docId = extractGoogleDocId(docInput) || linkedDocId;
    const token = getDocsAccessToken();
    setConfirmOverwriteOpen(false);
    if (!docId || !token) {
      if (!token) {
        setConnected(false);
        setAuthError('Please reconnect Google Docs first.');
      }
      return;
    }

    setUpdatingDoc(true);
    setAuthError('');
    try {
      if (isLessonPlan && lessonPlan) {
        await updateLessonPlanGoogleDoc(docId, course, lessonPlan, token);
        onToast(`Updated Google Doc "${linkedDocTitle || docId}" with ${lessonPlan.rows.length} row(s).`, 'success');
      } else {
        const snap = extractContainerSnapshotForDocs(exportContainerRef?.current || null, sectionLabel);
        await updateSectionGoogleDoc(docId, course, sectionLabel, snap.intro, token);
        onToast(`Updated Google Doc "${linkedDocTitle || docId}" with current ${sectionLabel} content.`, 'success');
      }
    } catch (err) {
      if (err instanceof GoogleDocsAuthError) {
        handleAuthExpired(err);
      } else {
        const msg = err instanceof Error ? err.message : 'Could not update Google Doc.';
        setAuthError(msg);
        onToast(msg, 'error');
      }
    } finally {
      setUpdatingDoc(false);
    }
  };

  const handleApplyImport = () => {
    if (!parsedPreview || parsedPreview.rows.length === 0 || !onImportLessonRows) return;
    onImportLessonRows(parsedPreview.rows, targetUnit, mode);
    setPreviewGrid(null);
  };

  return (
    <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-[#1B365D] shrink-0" />
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              Google Docs Live Sync — {sectionLabel}
            </h3>
            <p className="text-[11px] text-slate-500">
              {isLessonPlan
                ? 'Load 45–100+ rows directly from any Google Doc—no copy-pasting row by row.'
                : 'Import content straight from a Google Doc into this editable template, or push this section to Google Docs.'}
            </p>
          </div>
        </div>

        {!connected ? (
          <button
            type="button"
            disabled={connecting}
            onClick={() => void handleConnect()}
            className="inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 shadow-sm disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            {connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <GoogleLogoIcon />}
            Connect Google Docs
          </button>
        ) : (
          <div className="flex items-center gap-2 shrink-0">
            {linkedDocId && (
              <a
                href={buildGoogleDocUrl(linkedDocId)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-[#1B365D] bg-white border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap"
              >
                <ExternalLink className="w-3 h-3" />
                Open in Google Docs
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleConnect()}
              className="text-[11px] text-slate-500 hover:text-slate-800 px-2 py-1"
            >
              Reconnect
            </button>
          </div>
        )}
      </div>

      <div className="p-4 space-y-3">
        {authError && (
          <div className="px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md flex items-center justify-between gap-2">
            <span>{authError}</span>
            <button
              type="button"
              onClick={() => void handleConnect()}
              className="text-xs font-medium underline shrink-0"
            >
              Reconnect
            </button>
          </div>
        )}

        {!connected ? (
          <p className="text-xs text-slate-600">
            Click <strong>Connect Google Docs</strong> above to grant permission, then paste any Google Doc URL to import content directly into this template or create a linked Google Doc.
          </p>
        ) : (
          <>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={docInput}
                onChange={(e) => setDocInput(e.target.value)}
                placeholder="Paste Google Docs URL (https://docs.google.com/document/d/.../edit) or Document ID"
                className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
              />
              <button
                type="button"
                disabled={loadingDoc || !docInput.trim()}
                onClick={() => void handleLoadAndSyncDoc()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {loadingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                {isLessonPlan ? 'Load from Google Doc' : 'Import & Sync from Doc'}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="text-[11px] text-slate-500 truncate">
                {linkedDocTitle ? (
                  <>
                    Linked: <span className="font-medium text-slate-700">{linkedDocTitle}</span>
                  </>
                ) : (
                  `Or create a new Google Doc pre-filled with ${sectionLabel}:`
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={creatingDoc}
                  onClick={() => void handleCreateDoc()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  {creatingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FilePlus2 className="w-3.5 h-3.5" />}
                  Create New Google Doc
                </button>
                {linkedDocId && (
                  <button
                    type="button"
                    disabled={updatingDoc}
                    onClick={() => setConfirmOverwriteOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#1B365D] bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    {updatingDoc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                    Push to Linked Doc
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {/* Live Preview of Loaded Lesson Plan Google Doc */}
        {isLessonPlan && previewGrid && parsedPreview && (
          <div className="mt-2 border border-slate-200 rounded-md bg-slate-50/70 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-slate-900">
                  Preview: {previewTitle} ({parsedPreview.rows.length} session row(s) from {previewTables} table(s))
                </div>
                <div className="text-[11px] text-slate-600 font-mono mt-0.5 flex flex-wrap gap-x-3">
                  {LESSON_UNITS.filter((u) => unitCounts[u]).map((u) => (
                    <span key={u}>
                      {u}: {unitCounts[u]}
                    </span>
                  ))}
                  {parsedPreview.skippedHeaders > 0 && (
                    <span>Skipped {parsedPreview.skippedHeaders} header(s)</span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewGrid(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="Dismiss preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={targetUnit}
                onChange={(e) => setTargetUnit(e.target.value as LessonUnit | 'auto')}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="auto">Auto-detect UNIT-I to V</option>
                {LESSON_UNITS.map((u) => (
                  <option key={u} value={u}>
                    Import all into {u}
                  </option>
                ))}
              </select>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'replace' | 'append')}
                className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white"
              >
                <option value="replace">Replace matched units</option>
                <option value="append">Append to existing rows</option>
              </select>
              <button
                type="button"
                disabled={parsedPreview.rows.length === 0}
                onClick={handleApplyImport}
                className="ml-auto px-3.5 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-40"
              >
                Import {parsedPreview.rows.length} Row(s) into Lesson Plan
              </button>
            </div>

            <div className="border border-slate-200 rounded bg-white overflow-x-auto max-h-56 overflow-y-auto">
              <table className="w-full text-[11px] border-collapse min-w-[740px]">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-1 px-2 text-left w-10">#</th>
                    <th className="py-1 px-2 text-left w-16">Unit</th>
                    <th className="py-1 px-2 text-left">Topic</th>
                    <th className="py-1 px-2 text-left">ILO</th>
                    <th className="py-1 px-1 text-center w-12">CO</th>
                    <th className="py-1 px-1 text-center w-12">BT</th>
                    <th className="py-1 px-1 text-center w-20">Plan Date</th>
                    <th className="py-1 px-1 text-center w-16">Plan Per.</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedPreview.rows.map((r, i) => (
                    <tr key={r.id} className="border-b border-slate-100 last:border-b-0">
                      <td className="py-1 px-2 font-mono text-slate-400">{i + 1}</td>
                      <td className="py-1 px-2 font-mono font-medium text-[#1B365D]">{r.unit}</td>
                      <td className="py-1 px-2 text-slate-900">{r.topic}</td>
                      <td className="py-1 px-2 text-slate-600">{r.ilo}</td>
                      <td className="py-1 px-1 text-center font-mono">{r.coMapped}</td>
                      <td className="py-1 px-1 text-center font-mono">{r.btLevel}</td>
                      <td className="py-1 px-1 text-center font-mono">{r.plannedDate}</td>
                      <td className="py-1 px-1 text-center">{r.plannedPeriod}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Explicit Confirmation Modal Before Overwriting User's Google Doc */}
      {confirmOverwriteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-lg shadow-xl border border-slate-200 max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h4 className="text-sm font-semibold text-slate-900">
                  Update Linked Google Doc?
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  This will replace the current contents of{' '}
                  <strong>{linkedDocTitle || 'your linked Google Doc'}</strong> with the current{' '}
                  <strong>{sectionLabel}</strong> content
                  {isLessonPlan && lessonPlan ? ` (${lessonPlan.rows.length} row(s))` : ''}.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOverwriteOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmOverwriteDoc()}
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
              >
                Confirm &amp; Update Doc
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
