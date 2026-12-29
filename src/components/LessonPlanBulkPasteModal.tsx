import React, { useMemo, useState } from 'react';
import { ClipboardPaste, X } from 'lucide-react';
import type { LessonPlanRow } from '../types/iqac';
import {
  buildLessonRowsFromGrid,
  LESSON_UNITS,
  type LessonUnit,
  parseClipboardGrid,
  parsePlainGrid,
} from '../lib/tablePaste';

interface LessonPlanBulkPasteModalProps {
  initialUnit: LessonUnit | 'auto';
  onClose: () => void;
  onApply: (rows: LessonPlanRow[], targetUnit: LessonUnit | 'auto', mode: 'append' | 'replace') => void;
}

export const LessonPlanBulkPasteModal: React.FC<LessonPlanBulkPasteModalProps> = ({
  initialUnit,
  onClose,
  onApply,
}) => {
  const [rawGrid, setRawGrid] = useState<string[][]>([]);
  const [rawText, setRawText] = useState('');
  const [targetUnit, setTargetUnit] = useState<LessonUnit | 'auto'>(initialUnit);
  const [mode, setMode] = useState<'append' | 'replace'>('replace');
  const [stripSerialCol, setStripSerialCol] = useState<'auto' | 'yes' | 'no'>('auto');
  const [skipHeaderRows, setSkipHeaderRows] = useState(true);
  const [sourceKind, setSourceKind] = useState<'none' | 'table' | 'text'>('none');

  const parsed = useMemo(() => {
    if (rawGrid.length === 0) {
      return { rows: [], hasSerialColumn: false, detectedUnitMarkers: 0, skippedHeaders: 0 };
    }
    return buildLessonRowsFromGrid(rawGrid, { targetUnit, stripSerialCol, skipHeaderRows });
  }, [rawGrid, targetUnit, stripSerialCol, skipHeaderRows]);

  const unitCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of parsed.rows) {
      counts[r.unit] = (counts[r.unit] || 0) + 1;
    }
    return counts;
  }, [parsed.rows]);

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const html = e.clipboardData.getData('text/html');
    const plain = e.clipboardData.getData('text/plain');
    const grid = parseClipboardGrid(e.clipboardData);

    if (grid.length > 0) {
      e.preventDefault();
      setRawGrid(grid);
      setRawText(plain || grid.map((r) => r.join('\t')).join('\n'));
      setSourceKind(html && /<table[\s>]/i.test(html) ? 'table' : 'text');
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setRawText(val);
    setRawGrid(parsePlainGrid(val));
    setSourceKind(val.trim() ? 'text' : 'none');
  };

  const handleClear = () => {
    setRawGrid([]);
    setRawText('');
    setSourceKind('none');
  };

  const handleConfirm = () => {
    if (parsed.rows.length === 0) return;
    onApply(parsed.rows, targetUnit, mode);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-paste-title"
    >
      <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ClipboardPaste className="w-4 h-4 text-[#1B365D] shrink-0" />
            <div>
              <h2 id="bulk-paste-title" className="text-sm font-semibold text-slate-900">
                Bulk Paste Lesson Plan (Word / Excel / Google Docs)
              </h2>
              <p className="text-xs text-slate-500">
                Copy an entire table, multiple rows, or a topic list from Word/Excel and press Ctrl+V once below.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-100"
            aria-label="Close bulk paste dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">Target Unit</span>
              <select
                value={targetUnit}
                onChange={(e) => setTargetUnit(e.target.value as LessonUnit | 'auto')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="auto">Auto-detect UNIT-I to V</option>
                {LESSON_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u} only
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">Paste Mode</span>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as 'append' | 'replace')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="replace">
                  {targetUnit === 'auto' ? 'Replace All Units / Matched Units' : `Replace ${targetUnit} rows`}
                </option>
                <option value="append">Append to existing rows</option>
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">First Column (S.No.)</span>
              <select
                value={stripSerialCol}
                onChange={(e) => setStripSerialCol(e.target.value as 'auto' | 'yes' | 'no')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="auto">Auto-skip if S.No. ({parsed.hasSerialColumn ? 'detected' : 'none'})</option>
                <option value="yes">Always skip col 1 (S.No.)</option>
                <option value="no">Keep col 1 as Topic</option>
              </select>
            </label>

            <label className="flex items-end pb-1.5 gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={skipHeaderRows}
                onChange={(e) => setSkipHeaderRows(e.target.checked)}
                className="rounded border-slate-300"
              />
              Skip copied table header rows
            </label>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium text-slate-700">
                Paste area{' '}
                {sourceKind === 'table' && (
                  <span className="ml-1.5 text-[11px] font-normal text-emerald-700">
                    Rich Word/Excel table detected
                  </span>
                )}
              </span>
              {rawText && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="text-[11px] text-slate-500 hover:text-red-600"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              value={rawText}
              onPaste={handlePaste}
              onChange={handleTextChange}
              rows={5}
              autoFocus
              placeholder="Select rows in Microsoft Word, Excel, or Google Docs, press Ctrl+C, then click here and press Ctrl+V.&#10;&#10;Works with:&#10;• Full 8–9 column Course Plan tables (with or without S.No. and UNIT-I…UNIT-V headings)&#10;• Partial columns (Topic + ILO, or Topic + ILO + CO + BT)&#10;• Single-column numbered or bulleted topic lists"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D] whitespace-pre"
            />
          </div>

          {parsed.rows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-semibold text-slate-800">
                  Preview: {parsed.rows.length} session row(s) ready
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 font-mono">
                  {LESSON_UNITS.filter((u) => unitCounts[u]).map((u) => (
                    <span key={u}>
                      {u}: {unitCounts[u]}
                    </span>
                  ))}
                  {parsed.skippedHeaders > 0 && (
                    <span className="text-slate-500">Skipped {parsed.skippedHeaders} header row(s)</span>
                  )}
                </div>
              </div>

              <div className="border border-slate-200 rounded-md overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-[11px] border-collapse min-w-[760px]">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-1.5 px-2 text-left w-10">#</th>
                      <th className="py-1.5 px-2 text-left w-16">Unit</th>
                      <th className="py-1.5 px-2 text-left">Topic</th>
                      <th className="py-1.5 px-2 text-left">ILO</th>
                      <th className="py-1.5 px-1 text-center w-12">CO</th>
                      <th className="py-1.5 px-1 text-center w-12">BT</th>
                      <th className="py-1.5 px-1 text-center w-20">Plan Date</th>
                      <th className="py-1.5 px-1 text-center w-16">Plan Per.</th>
                      <th className="py-1.5 px-1 text-center w-20">Act. Date</th>
                      <th className="py-1.5 px-1 text-center w-14">Act. P</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsed.rows.map((r, i) => (
                      <tr key={r.id} className="border-b border-slate-100 last:border-b-0">
                        <td className="py-1 px-2 font-mono text-slate-400">{i + 1}</td>
                        <td className="py-1 px-2 font-mono font-medium text-[#1B365D]">{r.unit}</td>
                        <td className="py-1 px-2 text-slate-900">{r.topic}</td>
                        <td className="py-1 px-2 text-slate-600">{r.ilo}</td>
                        <td className="py-1 px-1 text-center font-mono">{r.coMapped}</td>
                        <td className="py-1 px-1 text-center font-mono">{r.btLevel}</td>
                        <td className="py-1 px-1 text-center font-mono">{r.plannedDate}</td>
                        <td className="py-1 px-1 text-center">{r.plannedPeriod}</td>
                        <td className="py-1 px-1 text-center font-mono">{r.actualDate}</td>
                        <td className="py-1 px-1 text-center">{r.actualPeriod}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <p className="text-[11px] text-slate-500">
            Tip: You can also press Ctrl+V directly inside any Lesson Plan table cell to fill across columns &amp; rows automatically.
          </p>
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
              disabled={parsed.rows.length === 0}
              onClick={handleConfirm}
              className="px-4 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-40"
            >
              Apply {parsed.rows.length > 0 ? `${parsed.rows.length} Row(s)` : 'Rows'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
