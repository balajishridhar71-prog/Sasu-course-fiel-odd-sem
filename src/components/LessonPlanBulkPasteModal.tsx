import React, { useMemo, useRef, useState } from 'react';
import { ClipboardPaste, FileUp, Loader2, Trash2, X } from 'lucide-react';
import type { LessonPlanRow } from '../types/iqac';
import {
  buildLessonRowsFromGrid,
  LESSON_UNITS,
  type LessonUnit,
  parseClipboardGrid,
  parseDocxFileToGrid,
  parsePlainGrid,
} from '../lib/tablePaste';

type ModalTab = LessonUnit | 'auto';

interface UnitDraft {
  rawGrid: string[][];
  rawText: string;
  sourceKind: 'none' | 'table' | 'text' | 'docx';
  fileName?: string;
  defaultCo: string;
  defaultBtLevel: string;
  mode: 'append' | 'replace';
  stripSerialCol: 'auto' | 'yes' | 'no';
  skipHeaderRows: boolean;
  stripBullets: boolean;
}

const DEFAULT_BT_BY_UNIT: Record<LessonUnit, string> = {
  'UNIT-I': 'K2',
  'UNIT-II': 'K2',
  'UNIT-III': 'K3',
  'UNIT-IV': 'K3',
  'UNIT-V': 'K4',
};

function createEmptyDraft(tab: ModalTab): UnitDraft {
  const unitIdx = tab === 'auto' ? -1 : LESSON_UNITS.indexOf(tab);
  return {
    rawGrid: [],
    rawText: '',
    sourceKind: 'none',
    defaultCo: unitIdx >= 0 ? `CO${unitIdx + 1}` : '',
    defaultBtLevel: tab === 'auto' ? 'K2' : DEFAULT_BT_BY_UNIT[tab],
    mode: 'replace',
    stripSerialCol: 'auto',
    skipHeaderRows: true,
    stripBullets: true,
  };
}

function createInitialDrafts(): Record<ModalTab, UnitDraft> {
  return {
    'UNIT-I': createEmptyDraft('UNIT-I'),
    'UNIT-II': createEmptyDraft('UNIT-II'),
    'UNIT-III': createEmptyDraft('UNIT-III'),
    'UNIT-IV': createEmptyDraft('UNIT-IV'),
    'UNIT-V': createEmptyDraft('UNIT-V'),
    auto: createEmptyDraft('auto'),
  };
}

export interface StagedUnitApply {
  targetUnit: ModalTab;
  mode: 'append' | 'replace';
  rows: LessonPlanRow[];
}

interface LessonPlanBulkPasteModalProps {
  initialUnit: ModalTab;
  existingRows: LessonPlanRow[];
  onClose: () => void;
  onApplyBatch: (batches: StagedUnitApply[]) => void;
}

const TAB_ORDER: ModalTab[] = [...LESSON_UNITS, 'auto'];

export const LessonPlanBulkPasteModal: React.FC<LessonPlanBulkPasteModalProps> = ({
  initialUnit,
  existingRows,
  onClose,
  onApplyBatch,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>(initialUnit);
  const [drafts, setDrafts] = useState<Record<ModalTab, UnitDraft>>(() => createInitialDrafts());
  const [excludedRowKeys, setExcludedRowKeys] = useState<Record<string, boolean>>({});
  const [importingDocx, setImportingDocx] = useState(false);
  const [docxError, setDocxError] = useState('');
  const docxInputRef = useRef<HTMLInputElement | null>(null);

  const currentDraft = drafts[activeTab];

  const updateDraft = (tab: ModalTab, patch: Partial<UnitDraft>) => {
    setDrafts((prev) => ({
      ...prev,
      [tab]: { ...prev[tab], ...patch },
    }));
  };

  // Parse every tab independently so faculty can stage UNIT-I through UNIT-V in one session
  const parsedByTab = useMemo(() => {
    const map = {} as Record<
      ModalTab,
      { rows: LessonPlanRow[]; hasSerialColumn: boolean; detectedUnitMarkers: number; skippedHeaders: number }
    >;
    for (const tab of TAB_ORDER) {
      const d = drafts[tab];
      if (d.rawGrid.length === 0) {
        map[tab] = { rows: [], hasSerialColumn: false, detectedUnitMarkers: 0, skippedHeaders: 0 };
        continue;
      }
      const built = buildLessonRowsFromGrid(d.rawGrid, {
        targetUnit: tab,
        stripSerialCol: d.stripSerialCol,
        skipHeaderRows: d.skipHeaderRows,
        stripBullets: d.stripBullets,
        defaultCo: tab === 'auto' ? undefined : d.defaultCo,
        defaultBtLevel: d.defaultBtLevel,
      });
      map[tab] = {
        ...built,
        rows: built.rows.filter((_, idx) => !excludedRowKeys[`${tab}:${idx}`]),
      };
    }
    return map;
  }, [drafts, excludedRowKeys]);

  // Also keep unfiltered preview list for row exclusion indexing
  const rawParsedActive = useMemo(() => {
    if (currentDraft.rawGrid.length === 0) {
      return { rows: [], hasSerialColumn: false, detectedUnitMarkers: 0, skippedHeaders: 0 };
    }
    return buildLessonRowsFromGrid(currentDraft.rawGrid, {
      targetUnit: activeTab,
      stripSerialCol: currentDraft.stripSerialCol,
      skipHeaderRows: currentDraft.skipHeaderRows,
      stripBullets: currentDraft.stripBullets,
      defaultCo: activeTab === 'auto' ? undefined : currentDraft.defaultCo,
      defaultBtLevel: currentDraft.defaultBtLevel,
    });
  }, [currentDraft, activeTab]);

  const activeRows = parsedByTab[activeTab].rows;

  const existingCountByUnit = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of existingRows) {
      counts[r.unit] = (counts[r.unit] || 0) + 1;
    }
    return counts;
  }, [existingRows]);

  const stagedBatches = useMemo<StagedUnitApply[]>(() => {
    const list: StagedUnitApply[] = [];
    for (const tab of TAB_ORDER) {
      const rows = parsedByTab[tab].rows;
      if (rows.length > 0) {
        list.push({ targetUnit: tab, mode: drafts[tab].mode, rows });
      }
    }
    return list;
  }, [parsedByTab, drafts]);

  const totalStagedRows = useMemo(
    () => stagedBatches.reduce((sum, b) => sum + b.rows.length, 0),
    [stagedBatches],
  );

  const unitBreakdownForAuto = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of parsedByTab.auto.rows) {
      counts[r.unit] = (counts[r.unit] || 0) + 1;
    }
    return counts;
  }, [parsedByTab.auto.rows]);

  const clearTabExclusions = (tab: ModalTab) => {
    setExcludedRowKeys((prev) => {
      const next = { ...prev };
      for (const k of Object.keys(next)) {
        if (k.startsWith(`${tab}:`)) delete next[k];
      }
      return next;
    });
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    setDocxError('');
    const html = e.clipboardData.getData('text/html');
    const plain = e.clipboardData.getData('text/plain');
    const grid = parseClipboardGrid(e.clipboardData);

    if (grid.length > 0) {
      e.preventDefault();
      clearTabExclusions(activeTab);
      updateDraft(activeTab, {
        rawGrid: grid,
        rawText: plain || grid.map((r) => r.join('\t')).join('\n'),
        sourceKind: html && /<table[\s>]/i.test(html) ? 'table' : 'text',
        fileName: undefined,
      });
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setDocxError('');
    const val = e.target.value;
    clearTabExclusions(activeTab);
    updateDraft(activeTab, {
      rawText: val,
      rawGrid: parsePlainGrid(val),
      sourceKind: val.trim() ? 'text' : 'none',
      fileName: undefined,
    });
  };

  const handleDocxUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.docx$/i.test(file.name)) {
      setDocxError('Please choose a Word .docx file (save old .doc files as .docx first).');
      return;
    }
    setDocxError('');
    setImportingDocx(true);
    try {
      const { grid } = await parseDocxFileToGrid(file);
      if (grid.length === 0) {
        setDocxError(`No readable rows or text found in "${file.name}".`);
        return;
      }
      clearTabExclusions(activeTab);
      updateDraft(activeTab, {
        rawGrid: grid,
        rawText: grid.map((r) => r.join('\t')).join('\n'),
        sourceKind: 'docx',
        fileName: file.name,
      });
    } catch (err) {
      setDocxError(err instanceof Error ? err.message : 'Could not read Word (.docx) file.');
    } finally {
      setImportingDocx(false);
    }
  };

  const handleClearActiveTab = () => {
    setDocxError('');
    clearTabExclusions(activeTab);
    updateDraft(activeTab, {
      rawGrid: [],
      rawText: '',
      sourceKind: 'none',
      fileName: undefined,
    });
  };

  const handleRemovePreviewRow = (rawIdx: number) => {
    setExcludedRowKeys((prev) => ({
      ...prev,
      [`${activeTab}:${rawIdx}`]: true,
    }));
  };

  const handleRestoreRemovedRows = () => {
    clearTabExclusions(activeTab);
  };

  const removedCountActive = rawParsedActive.rows.length - activeRows.length;

  const handleConfirm = () => {
    if (stagedBatches.length === 0) return;
    onApplyBatch(stagedBatches);
    onClose();
  };

  const tabLabel = (tab: ModalTab) => (tab === 'auto' ? 'All Units (Auto)' : tab);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-paste-title"
    >
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-[3px] sasurie-accent-bar shrink-0" />
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#102542] via-[#1B365D] to-[#0284C7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <ClipboardPaste className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 id="bulk-paste-title" className="text-sm font-semibold text-white">
                Unit-Wise Bulk Entry — Lecture Plan
              </h2>
              <p className="text-xs text-sky-100">
                Paste rows from Word/Excel or upload a .docx per unit (UNIT-I to UNIT-V), then apply once.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-sky-100 hover:text-white rounded-md hover:bg-white/15"
            aria-label="Close unit-wise bulk entry dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Unit Tabs */}
        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {TAB_ORDER.map((tab, tIdx) => {
            const isActive = activeTab === tab;
            const stagedCount = parsedByTab[tab].rows.length;
            const savedCount = tab === 'auto' ? existingRows.length : existingCountByUnit[tab] || 0;
            const activeColors = [
              'bg-[#0284C7] text-white border-[#0284C7]',
              'bg-[#0D9488] text-white border-[#0D9488]',
              'bg-[#4F46E5] text-white border-[#4F46E5]',
              'bg-[#D97706] text-white border-[#D97706]',
              'bg-[#BE123C] text-white border-[#BE123C]',
              'bg-[#1B365D] text-white border-[#1B365D]',
            ];
            return (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setActiveTab(tab);
                  setDocxError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? `${activeColors[tIdx % activeColors.length]} shadow-xs`
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-sky-50'
                }`}
              >
                <span>{tabLabel(tab)}</span>
                {stagedCount > 0 ? (
                  <span
                    className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-semibold ${
                      isActive ? 'bg-white text-slate-900' : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    +{stagedCount}
                  </span>
                ) : (
                  <span className={`text-[10px] font-mono ${isActive ? 'text-white/80' : 'text-slate-400'}`}>
                    {savedCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 bg-slate-50/80 border border-slate-200 rounded-lg p-3">
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">Apply Mode ({tabLabel(activeTab)})</span>
              <select
                value={currentDraft.mode}
                onChange={(e) => updateDraft(activeTab, { mode: e.target.value as 'append' | 'replace' })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="replace">
                  {activeTab === 'auto' ? 'Replace matched units' : `Replace ${activeTab} rows`}
                </option>
                <option value="append">
                  {activeTab === 'auto' ? 'Append to existing rows' : `Append to ${activeTab}`}
                </option>
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">Default CO (if blank)</span>
              <input
                type="text"
                value={currentDraft.defaultCo}
                disabled={activeTab === 'auto'}
                placeholder={activeTab === 'auto' ? 'Auto CO1–CO5' : 'e.g. CO1'}
                onChange={(e) => updateDraft(activeTab, { defaultCo: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white disabled:bg-slate-100 disabled:text-slate-400"
              />
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">Default BT (if blank)</span>
              <select
                value={currentDraft.defaultBtLevel}
                onChange={(e) => updateDraft(activeTab, { defaultBtLevel: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white"
              >
                {['K1', 'K2', 'K3', 'K4', 'K5', 'K6'].map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">First Column (S.No.)</span>
              <select
                value={currentDraft.stripSerialCol}
                onChange={(e) => updateDraft(activeTab, { stripSerialCol: e.target.value as 'auto' | 'yes' | 'no' })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="auto">
                  Auto-skip S.No. ({rawParsedActive.hasSerialColumn ? 'detected' : 'none'})
                </option>
                <option value="yes">Always skip col 1</option>
                <option value="no">Keep col 1 as Topic</option>
              </select>
            </label>

            <label className="flex items-end pb-1.5 gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={currentDraft.skipHeaderRows}
                onChange={(e) => updateDraft(activeTab, { skipHeaderRows: e.target.checked })}
                className="rounded border-slate-300 text-[#1B365D]"
              />
              Skip header rows
            </label>

            <label className="flex items-end pb-1.5 gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={currentDraft.stripBullets}
                onChange={(e) => updateDraft(activeTab, { stripBullets: e.target.checked })}
                className="rounded border-slate-300 text-[#1B365D]"
              />
              Strip bullets
            </label>
          </div>

          {/* Paste area + per-unit .docx import */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-medium text-slate-700">
                {tabLabel(activeTab)} input
                {currentDraft.sourceKind === 'table' && (
                  <span className="ml-2 text-[11px] font-normal text-emerald-700">
                    Word/Excel table detected
                  </span>
                )}
                {currentDraft.sourceKind === 'docx' && currentDraft.fileName && (
                  <span className="ml-2 text-[11px] font-normal text-emerald-700">
                    Loaded from {currentDraft.fileName}
                  </span>
                )}
              </span>

              <div className="flex items-center gap-2">
                <input
                  ref={docxInputRef}
                  type="file"
                  accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => void handleDocxUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={importingDocx}
                  onClick={() => docxInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded hover:bg-indigo-100 disabled:opacity-50"
                >
                  {importingDocx ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileUp className="w-3 h-3" />}
                  Upload .docx for {activeTab === 'auto' ? 'All Units' : activeTab}
                </button>
                {currentDraft.rawText && (
                  <button
                    type="button"
                    onClick={handleClearActiveTab}
                    className="text-[11px] text-slate-500 hover:text-red-600 px-1.5 py-1"
                  >
                    Clear {tabLabel(activeTab)}
                  </button>
                )}
              </div>
            </div>

            {docxError && (
              <div className="mb-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-1.5">
                {docxError}
              </div>
            )}

            <textarea
              key={activeTab}
              value={currentDraft.rawText}
              onPaste={handlePaste}
              onChange={handleTextChange}
              rows={5}
              autoFocus
              placeholder={
                activeTab === 'auto'
                  ? 'Paste a multi-unit Word/Excel table (containing UNIT-I … UNIT-V headings) once here, or switch to individual UNIT-I … UNIT-V tabs above to enter each unit separately.'
                  : `Paste or type ${activeTab} sessions here (Ctrl+V).\n\nAccepted formats:\n• Full table copied from Word/Excel (Topic | ILO | CO | BT | Dates…)\n• Topic + ILO tab-separated rows\n• One topic per line (numbered or bulleted lists auto-cleaned)`
              }
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D] whitespace-pre"
            />
          </div>

          {/* Live Preview */}
          {rawParsedActive.rows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-semibold text-slate-800">
                  Preview ({tabLabel(activeTab)}): {activeRows.length} row(s) will be applied
                  {removedCountActive > 0 && (
                    <button
                      type="button"
                      onClick={handleRestoreRemovedRows}
                      className="ml-2 text-[11px] font-normal text-[#1B365D] hover:underline"
                    >
                      Restore {removedCountActive} removed
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 font-mono">
                  {activeTab === 'auto' &&
                    LESSON_UNITS.filter((u) => unitBreakdownForAuto[u]).map((u) => (
                      <span key={u}>
                        {u}: {unitBreakdownForAuto[u]}
                      </span>
                    ))}
                  {rawParsedActive.skippedHeaders > 0 && (
                    <span className="text-slate-500">Skipped {rawParsedActive.skippedHeaders} header(s)</span>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-md overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-[11px] border-collapse min-w-[760px]">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-1.5 px-2 text-left w-9">#</th>
                      <th className="py-1.5 px-2 text-left w-16">Unit</th>
                      <th className="py-1.5 px-2 text-left">Topic</th>
                      <th className="py-1.5 px-2 text-left">ILO</th>
                      <th className="py-1.5 px-1 text-center w-12">CO</th>
                      <th className="py-1.5 px-1 text-center w-12">BT</th>
                      <th className="py-1.5 px-1 text-center w-20">Plan Date</th>
                      <th className="py-1.5 px-1 text-center w-14">Plan P</th>
                      <th className="py-1.5 px-1 text-center w-20">Act. Date</th>
                      <th className="py-1.5 px-1 text-center w-14">Act. P</th>
                      <th className="py-1.5 px-1 w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {rawParsedActive.rows.map((r, rawIdx) => {
                      if (excludedRowKeys[`${activeTab}:${rawIdx}`]) return null;
                      return (
                        <tr key={r.id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/70">
                          <td className="py-1 px-2 font-mono text-slate-400">{rawIdx + 1}</td>
                          <td className="py-1 px-2 font-mono font-medium text-[#1B365D]">{r.unit}</td>
                          <td className="py-1 px-2 text-slate-900">{r.topic}</td>
                          <td className="py-1 px-2 text-slate-600">{r.ilo}</td>
                          <td className="py-1 px-1 text-center font-mono">{r.coMapped}</td>
                          <td className="py-1 px-1 text-center font-mono">{r.btLevel}</td>
                          <td className="py-1 px-1 text-center font-mono">{r.plannedDate}</td>
                          <td className="py-1 px-1 text-center">{r.plannedPeriod}</td>
                          <td className="py-1 px-1 text-center font-mono">{r.actualDate}</td>
                          <td className="py-1 px-1 text-center">{r.actualPeriod}</td>
                          <td className="py-1 px-1 text-center">
                            <button
                              type="button"
                              title="Exclude this row"
                              onClick={() => handleRemovePreviewRow(rawIdx)}
                              className="p-0.5 text-slate-400 hover:text-red-600 rounded"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] text-slate-600">
            {stagedBatches.length > 0 ? (
              <span className="font-medium text-emerald-800">
                Ready:{' '}
                {stagedBatches
                  .map((b) => `${tabLabel(b.targetUnit)} (${b.rows.length} ${b.mode === 'replace' ? 'replace' : 'append'})`)
                  .join(' · ')}
              </span>
            ) : (
              'Switch between UNIT-I … UNIT-V tabs to stage multiple units before applying.'
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={totalStagedRows === 0}
              onClick={handleConfirm}
              className="px-4 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-[#059669] to-[#0D9488] rounded-md hover:from-[#047857] hover:to-[#0F766E] disabled:opacity-40 shadow-xs transition-all"
            >
              {totalStagedRows > 0
                ? stagedBatches.length > 1
                  ? `Apply All (${totalStagedRows} rows across ${stagedBatches.length} units)`
                  : `Apply ${tabLabel(stagedBatches[0].targetUnit)} (${totalStagedRows} row${totalStagedRows === 1 ? '' : 's'})`
                : 'Apply Rows'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
