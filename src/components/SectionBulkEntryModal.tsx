import React, { useMemo, useRef, useState } from 'react';
import { ClipboardPaste, FileUp, Loader2, X } from 'lucide-react';
import { parseClipboardGrid, parseDocxFileToGrid, parsePlainGrid } from '../lib/tablePaste';

export interface SectionBulkEntryModalProps {
  title: string;
  subtitle?: string;
  columns: string[];
  placeholder?: string;
  hint?: string;
  allowAppend?: boolean;
  defaultMode?: 'replace' | 'append';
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
  formatPreviewRows,
  onClose,
  onApply,
}) => {
  const [rawGrid, setRawGrid] = useState<string[][]>([]);
  const [rawText, setRawText] = useState('');
  const [mode, setMode] = useState<'replace' | 'append'>(defaultMode);
  const [sourceKind, setSourceKind] = useState<'none' | 'table' | 'text' | 'docx'>('none');
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const previewRows = useMemo(() => {
    if (rawGrid.length === 0) return [];
    if (formatPreviewRows) return formatPreviewRows(rawGrid);
    return rawGrid;
  }, [rawGrid, formatPreviewRows]);

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    setError('');
    const html = e.clipboardData.getData('text/html');
    const plain = e.clipboardData.getData('text/plain');
    const grid = parseClipboardGrid(e.clipboardData);
    if (grid.length > 0) {
      e.preventDefault();
      setRawGrid(grid);
      setRawText(plain || grid.map((r) => r.join('\t')).join('\n'));
      setSourceKind(html && /<table[\s>]/i.test(html) ? 'table' : 'text');
      setFileName('');
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setError('');
    const val = e.target.value;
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
    setRawGrid([]);
    setRawText('');
    setSourceKind('none');
    setFileName('');
    setError('');
  };

  const canApply = rawGrid.length > 0 || rawText.trim().length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="section-bulk-entry-title"
    >
      <div className="bg-white rounded-lg shadow-xl border border-slate-200 w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <ClipboardPaste className="w-4 h-4 text-[#1B365D] shrink-0" />
            <div className="min-w-0">
              <h2 id="section-bulk-entry-title" className="text-sm font-semibold text-slate-900 truncate">
                Bulk Entry — {title}
              </h2>
              <p className="text-xs text-slate-500">{subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-100 shrink-0"
            aria-label="Close bulk entry dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="font-medium text-slate-600">Columns:</span>
              <span className="font-mono text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-200">
                {columns.join('  |  ')}
              </span>
            </div>
            {allowAppend && (
              <div className="flex p-0.5 bg-slate-100 rounded-md text-xs font-medium shrink-0">
                <button
                  type="button"
                  onClick={() => setMode('replace')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    mode === 'replace' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Replace
                </button>
                <button
                  type="button"
                  onClick={() => setMode('append')}
                  className={`px-2.5 py-1 rounded transition-colors ${
                    mode === 'append' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Append
                </button>
              </div>
            )}
          </div>

          {hint && (
            <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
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
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#1B365D] bg-white border border-slate-300 rounded hover:bg-slate-50 disabled:opacity-50"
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
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D] whitespace-pre"
            />
          </div>

          {previewRows.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-800">
                Preview: {previewRows.length} row{previewRows.length === 1 ? '' : 's'} ready
              </div>
              <div className="border border-slate-200 rounded-md overflow-x-auto max-h-56 overflow-y-auto">
                <table className="w-full text-[11px] border-collapse">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-1.5 px-2 text-left w-9">#</th>
                      {columns.map((col, idx) => (
                        <th key={idx} className="py-1.5 px-2 text-left whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {previewRows.slice(0, 100).map((row, rIdx) => (
                      <tr key={rIdx} className="border-b border-slate-100 last:border-b-0">
                        <td className="py-1 px-2 font-mono text-slate-400">{rIdx + 1}</td>
                        {columns.map((_, cIdx) => (
                          <td key={cIdx} className="py-1 px-2 text-slate-800 max-w-xs truncate" title={row[cIdx] || ''}>
                            {row[cIdx] || ''}
                          </td>
                        ))}
                      </tr>
                    ))}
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
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2 shrink-0">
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
            onClick={() => {
              onApply(rawGrid, mode, rawText);
              onClose();
            }}
            className="px-4 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-40"
          >
            Apply {previewRows.length > 0 ? `${previewRows.length} Row${previewRows.length === 1 ? '' : 's'}` : 'Content'}
          </button>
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
        ? 'inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-[#1B365D] bg-white border border-[#1B365D]/40 rounded hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0'
        : 'inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-[#1B365D] bg-white border border-[#1B365D]/40 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0'
    }
  >
    <ClipboardPaste className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
    {label}
  </button>
);
