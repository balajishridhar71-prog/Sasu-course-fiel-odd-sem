import React, { useState } from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import { BINDER_SECTIONS, type BinderSectionGroup, type BinderSectionId } from '../types/iqac';

const GROUPS: BinderSectionGroup[] = [
  'TOC Index (1–16)',
  '17. CIAT and ESE',
  '18. Other Assessments',
];

export const BatchPrintModal: React.FC<{
  courseCode: string;
  onClose: () => void;
  onPrintSelected: (ids: BinderSectionId[]) => void;
  onExportWordSelected: (ids: BinderSectionId[]) => void;
}> = ({ courseCode, onClose, onPrintSelected, onExportWordSelected }) => {
  const [selected, setSelected] = useState<Set<BinderSectionId>>(
    () => new Set(BINDER_SECTIONS.map((s) => s.id)),
  );

  const toggle = (id: BinderSectionId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => setSelected(new Set(BINDER_SECTIONS.map((s) => s.id)));
  const clearAll = () => setSelected(new Set());

  const getOrdered = () => BINDER_SECTIONS.map((s) => s.id).filter((id) => selected.has(id));

  const handlePrint = () => {
    const ordered = getOrdered();
    if (ordered.length === 0) return;
    onPrintSelected(ordered);
    onClose();
  };

  const handleExportWord = () => {
    const ordered = getOrdered();
    if (ordered.length === 0) return;
    onExportWordSelected(ordered);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl shadow-lg max-h-[86vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Export Course File Binder (TOC Index Order)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {courseCode} — Choose sections SL.No. 1–18 to export in Word (.docx) or PDF
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="text-slate-600 tabular-nums">
            {selected.size} of {BINDER_SECTIONS.length} sections selected
          </span>
          <div className="flex items-center gap-3">
            <button type="button" onClick={selectAll} className="text-[#1B365D] font-medium hover:underline">
              Select all
            </button>
            <button type="button" onClick={clearAll} className="text-slate-600 hover:underline">
              Clear
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {GROUPS.map((group) => (
            <div key={group}>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-2">
                {group}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {BINDER_SECTIONS.filter((s) => s.group === group).map((sec) => (
                  <label
                    key={sec.id}
                    className="flex items-start gap-2.5 p-2 rounded border border-slate-200 hover:bg-slate-50 cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(sec.id)}
                      onChange={() => toggle(sec.id)}
                      className="mt-0.5 rounded border-slate-300 text-[#1B365D] focus:ring-[#1B365D]"
                    />
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 leading-tight">
                        <span className="font-mono text-[#1B365D] mr-1">{sec.tocCode}</span>
                        {sec.shortLabel}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {sec.hasTemplate ? `Template #${sec.templateRef}` : 'Index Cover + Uploads'} ·{' '}
                        {sec.orientation === 'landscape' ? 'Landscape' : 'Portrait'}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-between items-center gap-3">
          <span className="text-[11px] text-slate-500">Preserves official Sasurie borders, emblems &amp; orientation</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={selected.size === 0}
              onClick={handleExportWord}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-[#1B365D] bg-white border border-[#1B365D]/40 rounded-md hover:bg-slate-100 disabled:opacity-50"
            >
              <FileDown className="w-3.5 h-3.5" />
              Download Word (.docx)
            </button>
            <button
              type="button"
              disabled={selected.size === 0}
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              Download PDF ({selected.size})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
