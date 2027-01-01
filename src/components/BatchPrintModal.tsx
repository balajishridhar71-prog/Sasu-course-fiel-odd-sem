import React, { useState } from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import { BINDER_SECTIONS, type BinderSectionGroup, type BinderSectionId, type ExtraExportReportId } from '../types/iqac';

const GROUPS: BinderSectionGroup[] = [
  'TOC Index (1–16)',
  '17. CIAT and ESE',
  '18. Other Assessments',
];

const EXTRA_REPORTS: Array<{ id: ExtraExportReportId; label: string; desc: string }> = [
  {
    id: 'student_understanding_summary',
    label: 'Student Understanding Summary',
    desc: 'Two-way heatmap, weak topics & At-Risk roster · Landscape',
  },
  {
    id: 'assessment_matrix',
    label: 'Assessment Blueprint & Matrix',
    desc: 'CIAT 1/2 CO-BT map, Assignments 1/2 & remedial readiness · Portrait',
  },
];

export const BatchPrintModal: React.FC<{
  courseCode: string;
  onClose: () => void;
  onPrintSelected: (ids: BinderSectionId[], extraReports: ExtraExportReportId[]) => void;
  onExportWordSelected: (ids: BinderSectionId[], extraReports: ExtraExportReportId[]) => void;
}> = ({ courseCode, onClose, onPrintSelected, onExportWordSelected }) => {
  const [selected, setSelected] = useState<Set<BinderSectionId>>(
    () => new Set(BINDER_SECTIONS.map((s) => s.id)),
  );
  const [selectedExtras, setSelectedExtras] = useState<Set<ExtraExportReportId>>(
    () => new Set(['student_understanding_summary', 'assessment_matrix']),
  );

  const toggle = (id: BinderSectionId) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleExtra = (id: ExtraExportReportId) => {
    setSelectedExtras((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelected(new Set(BINDER_SECTIONS.map((s) => s.id)));
    setSelectedExtras(new Set(['student_understanding_summary', 'assessment_matrix']));
  };
  const clearAll = () => {
    setSelected(new Set());
    setSelectedExtras(new Set());
  };

  const getOrdered = () => BINDER_SECTIONS.map((s) => s.id).filter((id) => selected.has(id));
  const getExtras = () => EXTRA_REPORTS.map((r) => r.id).filter((id) => selectedExtras.has(id));
  const totalCount = selected.size + selectedExtras.size;

  const handlePrint = () => {
    const ordered = getOrdered();
    const extras = getExtras();
    if (ordered.length === 0 && extras.length === 0) return;
    onPrintSelected(ordered, extras);
    onClose();
  };

  const handleExportWord = () => {
    const ordered = getOrdered();
    const extras = getExtras();
    if (ordered.length === 0 && extras.length === 0) return;
    onExportWordSelected(ordered, extras);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl shadow-lg max-h-[86vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Export Course File Binder (TOC Index Order)</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {courseCode} — Choose sections SL.No. 1–18 plus Monitoring &amp; Assessment summaries
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
          <span className="text-slate-600 tabular-nums">
            {totalCount} of {BINDER_SECTIONS.length + EXTRA_REPORTS.length} sheets selected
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

          <div>
            <div className="text-[11px] font-semibold text-teal-700 uppercase tracking-wide mb-2">
              Student Monitor &amp; Assessment Summaries
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {EXTRA_REPORTS.map((rep) => (
                <label
                  key={rep.id}
                  className="flex items-start gap-2.5 p-2 rounded border border-teal-200 bg-teal-50/40 hover:bg-teal-50 cursor-pointer text-xs"
                >
                  <input
                    type="checkbox"
                    checked={selectedExtras.has(rep.id)}
                    onChange={() => toggleExtra(rep.id)}
                    className="mt-0.5 rounded border-teal-400 text-teal-700 focus:ring-teal-600"
                  />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 leading-tight">{rep.label}</div>
                    <div className="text-[10px] text-slate-600 mt-0.5">{rep.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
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
