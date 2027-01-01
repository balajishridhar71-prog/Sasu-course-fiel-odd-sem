import React, { useMemo, useRef, useState } from 'react';
import { ClipboardPaste, FileUp, Loader2, Trash2, X } from 'lucide-react';
import {
  normalizeSectionGrid,
  parseClipboardGrid,
  parseDocxFileToGrid,
  parsePlainGrid,
  stripListBullet,
} from '../lib/tablePaste';

export interface SectionBulkEntryModalProps {
  title: string;
  subtitle?: string;
  columns: string[];
  placeholder?: string;
  hint?: string;
  allowAppend?: boolean;
  defaultMode?: 'replace' | 'append';
  /** Custom leading label/index regex for auto-skip (defaults to S.No. 1, 2., 3.) */
  leadingLabelPattern?: RegExp;
  leadingLabelName?: string;
  /** Default value for stripBullets toggle (defaults to true) */
  defaultStripBullets?: boolean;
  /** Default value for skipHeaderRows toggle (defaults to true) */
  defaultSkipHeaderRows?: boolean;
  /** Default value for stripSerialCol dropdown (defaults to 'auto') */
  defaultStripSerialCol?: 'auto' | 'yes' | 'no';
  /** Optional mapper returning normalized preview rows matching `columns` */
  formatPreviewRows?: (grid: string[][]) => string[][];
  onClose: () => void;
  onApply: (grid: string[][], mode: 'replace' | 'append', rawText: string) => void;
}

export const SectionBulkEntryModal: React.FC<SectionBulkEntryModalProps> = ({
  title,
  subtitle = 'Copy rows from Word, Excel, or Google Docs and press Ctrl+V below, or upload a .docx file.',
  columns,
  placeholder,
  hint,
  allowAppend = false,
  defaultMode = 'replace',
  leadingLabelPattern,
  leadingLabelName = 'S.No.',
  defaultStripBullets = true,
  defaultSkipHeaderRows = true,
  defaultStripSerialCol = 'auto',
  formatPreviewRows,
  onClose,
  onApply,
}) => {
  const [rawGrid, setRawGrid] = useState<string[][]>([]);
  const [rawText, setRawText] = useState('');
  const [mode, setMode] = useState<'replace' | 'append'>(defaultMode);
  const [stripSerialCol, setStripSerialCol] = useState<'auto' | 'yes' | 'no'>(defaultStripSerialCol);
  const [skipHeaderRows, setSkipHeaderRows] = useState(defaultSkipHeaderRows);
  const [stripBullets, setStripBullets] = useState(defaultStripBullets);
  const [excludedIdx, setExcludedIdx] = useState<Record<number, boolean>>({});
  const [sourceKind, setSourceKind] = useState<'none' | 'table' | 'text' | 'docx'>('none');
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const normalizedResult = useMemo(() => {
    if (rawGrid.length === 0) {
      return { rows: [] as string[][], hasSerialColumn: false, skippedHeaders: 0 };
    }
    return normalizeSectionGrid(rawGrid, {
      columns,
      stripSerialCol,
      skipHeaderRows,
      stripBullets,
      leadingLabelPattern,
    });
  }, [rawGrid, columns, stripSerialCol, skipHeaderRows, stripBullets, leadingLabelPattern]);

  const activeRows = useMemo(
    () => normalizedResult.rows.filter((_, idx) => !excludedIdx[idx]),
    [normalizedResult.rows, excludedIdx],
  );

  const previewRows = useMemo(() => {
    if (normalizedResult.rows.length === 0) return [];
    if (formatPreviewRows) return formatPreviewRows(normalizedResult.rows);
    return normalizedResult.rows;
  }, [normalizedResult.rows, formatPreviewRows]);

  const removedCount = normalizedResult.rows.length - activeRows.length;

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    setError('');
    const html = e.clipboardData.getData('text/html');
    const plain = e.clipboardData.getData('text/plain');
    const grid = parseClipboardGrid(e.clipboardData);
    if (grid.length > 0) {
      e.preventDefault();
      setExcludedIdx({});
      setRawGrid(grid);
      setRawText(plain || grid.map((r) => r.join('\t')).join('\n'));
      setSourceKind(html && /<table[\s>]/i.test(html) ? 'table' : 'text');
      setFileName('');
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setError('');
    const val = e.target.value;
    setExcludedIdx({});
    setRawText(val);
    setRawGrid(parsePlainGrid(val));
    setSourceKind(val.trim() ? 'text' : 'none');
    setFileName('');
  };

  const handleDocxUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.docx$/i.test(file.name)) {
      setError('Please choose a Word .docx file (save old .doc files as .docx first).');
      return;
    }
    setError('');
    setImporting(true);
    try {
      const { grid } = await parseDocxFileToGrid(file);
      if (grid.length === 0) {
        setError(`No readable rows or text found in "${file.name}".`);
        return;
      }
      setExcludedIdx({});
      setRawGrid(grid);
      setRawText(grid.map((r) => r.join('\t')).join('\n'));
      setSourceKind('docx');
      setFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read Word (.docx) file.');
    } finally {
      setImporting(false);
    }
  };

  const handleClear = () => {
    setExcludedIdx({});
    setRawGrid([]);
    setRawText('');
    setSourceKind('none');
    setFileName('');
    setError('');
  };

  const handleApply = () => {
    const finalGrid = activeRows;
    const finalRawText =
      finalGrid.length > 0
        ? finalGrid.map((r) => r.join('\t')).join('\n')
        : rawText
            .split(/\r?\n/)
            .map((l) => (stripBullets ? stripListBullet(l) : l))
            .join('\n')
            .trim();
    onApply(finalGrid, mode, finalRawText);
    onClose();
  };

  const canApply = activeRows.length > 0 || (rawGrid.length === 0 && rawText.trim().length > 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="section-bulk-entry-title"
    >
      <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="h-[3px] sasurie-accent-bar shrink-0" />
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#102542] via-[#1B365D] to-[#0284C7] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <ClipboardPaste className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 id="section-bulk-entry-title" className="text-sm font-semibold text-white truncate">
                Bulk Entry — {title}
              </h2>
              <p className="text-xs text-sky-100">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-sky-100 hover:text-white rounded-md hover:bg-white/15 shrink-0"
            aria-label="Close bulk entry dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          {/* Full Lecture-Plan-Parity Copy-Paste Parameters Toolbar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-50/80 border border-slate-200 rounded-lg p-3">
            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">Apply Mode</span>
              {allowAppend ? (
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'replace' | 'append')}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="replace">Replace existing content</option>
                  <option value="append">Append to existing rows</option>
                </select>
              ) : (
                <div className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-slate-100 text-slate-600">
                  {defaultMode === 'append' ? 'Append new valid rows' : 'Replace section rows'}
                </div>
              )}
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-slate-600 mb-1">
                First Column ({leadingLabelName})
              </span>
              <select
                value={stripSerialCol}
                onChange={(e) => setStripSerialCol(e.target.value as 'auto' | 'yes' | 'no')}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="auto">
                  Auto-skip {leadingLabelName} ({normalizedResult.hasSerialColumn ? 'detected' : 'none'})
                </option>
                <option value="yes">Always skip col 1</option>
                <option value="no">Keep col 1 as data</option>
              </select>
            </label>

            <label className="flex items-end pb-1.5 gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={skipHeaderRows}
                onChange={(e) => setSkipHeaderRows(e.target.checked)}
                className="rounded border-slate-300 text-[#1B365D]"
              />
              <span>Skip header rows</span>
            </label>

            <label className="flex items-end pb-1.5 gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={stripBullets}
                onChange={(e) => setStripBullets(e.target.checked)}
                className="rounded border-slate-300 text-[#1B365D]"
              />
              <span>Strip bullets / numbering</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-medium text-slate-600">Expected Columns:</span>
            <span className="font-mono text-sky-900 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
              {columns.join('  |  ')}
            </span>
          </div>

          {hint && (
            <p className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              {hint}
            </p>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-medium text-slate-700">
                Paste area
                {sourceKind === 'table' && (
                  <span className="ml-2 text-[11px] font-normal text-emerald-700">
                    Word / Excel table detected
                  </span>
                )}
                {sourceKind === 'docx' && fileName && (
                  <span className="ml-2 text-[11px] font-normal text-emerald-700">
                    Loaded from {fileName}
                  </span>
                )}
                {normalizedResult.skippedHeaders > 0 && (
                  <span className="ml-2 text-[11px] font-normal text-sky-700">
                    ({normalizedResult.skippedHeaders} header row{normalizedResult.skippedHeaders === 1 ? '' : 's'} skipped)
                  </span>
                )}
                {normalizedResult.hasSerialColumn && (
                  <span className="ml-2 text-[11px] font-normal text-indigo-700">
                    ({leadingLabelName} col skipped)
                  </span>
                )}
              </span>
              <div className="flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => void handleDocxUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={importing}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded hover:bg-indigo-100 disabled:opacity-50 transition-colors"
                >
                  {importing ? <Loader2 className="w-3 h-3 animate-spin" /> : <FileUp className="w-3 h-3" />}
                  Upload .docx
                </button>
                {rawText && (
                  <button
                    type="button"
                    onClick={handleClear}
                    className="text-[11px] text-slate-500 hover:text-red-600 px-1.5 py-1"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="mb-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-1.5">
                {error}
              </div>
            )}

            <textarea
              value={rawText}
              onPaste={handlePaste}
              onChange={handleTextChange}
              rows={6}
              autoFocus
              placeholder={
                placeholder ||
                `Copy content from Word, Excel, or Google Docs and press Ctrl+V here.\nColumns expected: ${columns.join(' | ')}`
              }
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-500/30 focus:border-sky-500 whitespace-pre"
            />
          </div>

          {previewRows.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="font-semibold text-slate-800">
                  Preview: {activeRows.length} row{activeRows.length === 1 ? '' : 's'} will be applied
                  {removedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setExcludedIdx({})}
                      className="ml-2 text-[11px] font-normal text-sky-700 hover:underline"
                    >
                      Restore {removedCount} removed
                    </button>
                  )}
                </div>
                <span className="text-[11px] text-slate-500">
                  Click trash icon on any row to exclude before applying
                </span>
              </div>
              <div className="border border-slate-200 rounded-md overflow-x-auto max-h-60 overflow-y-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-sky-50 border-b border-sky-200 text-sky-950">
                    <tr>
                      <th className="py-1.5 px-2 text-left w-9">#</th>
                      {columns.map((col, idx) => (
                        <th key={idx} className="py-1.5 px-2 text-left whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                      <th className="py-1.5 px-1 w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.slice(0, 100).map((row, rIdx) => {
                      if (excludedIdx[rIdx]) return null;
                      return (
                        <tr key={rIdx} className="border-b border-slate-100 last:border-b-0 hover:bg-sky-50/40">
                          <td className="py-1 px-2 font-mono text-slate-400">{rIdx + 1}</td>
                          {columns.map((_, cIdx) => (
                            <td key={cIdx} className="py-1 px-2 text-slate-800 max-w-xs truncate" title={row[cIdx] || ''}>
                              {row[cIdx] || ''}
                            </td>
                          ))}
                          <td className="py-1 px-1 text-center">
                            <button
                              type="button"
                              title="Exclude this row"
                              onClick={() => setExcludedIdx((prev) => ({ ...prev, [rIdx]: true }))}
                              className="p-0.5 text-slate-400 hover:text-rose-600 rounded"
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
              {previewRows.length > 100 && (
                <p className="text-[11px] text-slate-500">Showing first 100 of {previewRows.length} rows.</p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[11px] text-slate-600">
            {activeRows.length > 0 ? (
              <span className="font-medium text-emerald-800">
                Ready: {activeRows.length} row{activeRows.length === 1 ? '' : 's'} ({mode === 'append' ? 'append' : 'replace'})
              </span>
            ) : (
              'Supports Word/Excel tables, tab-separated text, bulleted lists, and .docx uploads.'
            )}
          </span>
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
              disabled={!canApply}
              onClick={handleApply}
              className="px-4 py-1.5 text-xs font-medium text-white bg-gradient-to-r from-[#059669] to-[#0D9488] rounded-md hover:from-[#047857] hover:to-[#0F766E] disabled:opacity-40 shadow-xs transition-all"
            >
              Apply {activeRows.length > 0 ? `${activeRows.length} Row${activeRows.length === 1 ? '' : 's'}` : 'Content'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/** Small consistent button used on every heading and subheading across editors */
export const BulkEntryButton: React.FC<{
  onClick: () => void;
  label?: string;
  compact?: boolean;
}> = ({ onClick, label = 'Bulk Entry', compact = false }) => (
  <button
    type="button"
    onClick={onClick}
    className={
      compact
        ? 'inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-sky-900 bg-sky-50 border border-sky-300 rounded hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0'
        : 'inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-sky-900 bg-sky-50 border border-sky-300 rounded-md hover:bg-sky-100 transition-colors whitespace-nowrap shrink-0'
    }
  >
    <ClipboardPaste className={compact ? 'w-3 h-3 text-sky-700' : 'w-3.5 h-3.5 text-sky-700'} />
    {label}
  </button>
);
