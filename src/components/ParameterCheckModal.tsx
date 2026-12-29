import React from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, X, XCircle } from 'lucide-react';
import type { ParameterAuditResult, ParameterCheckItem } from '../lib/validation';

interface ParameterCheckModalProps {
  courseCode?: string;
  audit: ParameterAuditResult;
  onClose: () => void;
  onJump: (target: NonNullable<ParameterCheckItem['targetSection']>) => void;
}

export const ParameterCheckModal: React.FC<ParameterCheckModalProps> = ({
  courseCode,
  audit,
  onClose,
  onJump,
}) => {
  const groups = Array.from(new Set(audit.items.map((i) => i.group)));

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl shadow-xl max-h-[88vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Parameter &amp; Entry Check {courseCode ? `— ${courseCode}` : ''}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Verifies login access, required fields, date order, duplicate register numbers, rubric ranges, and percentages.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="px-5 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-4 gap-3 text-center">
          <div className="bg-white border border-slate-200 rounded-md py-2">
            <div className="text-lg font-bold font-mono text-[#1B365D] tabular-nums">{audit.readinessPct}%</div>
            <div className="text-[10px] text-slate-500 uppercase tracking-wide">Ready</div>
          </div>
          <div className="bg-white border border-emerald-200 rounded-md py-2">
            <div className="text-lg font-bold font-mono text-emerald-700 tabular-nums">{audit.okCount}</div>
            <div className="text-[10px] text-emerald-700 uppercase tracking-wide">Valid</div>
          </div>
          <div className="bg-white border border-amber-200 rounded-md py-2">
            <div className="text-lg font-bold font-mono text-amber-700 tabular-nums">{audit.warnCount}</div>
            <div className="text-[10px] text-amber-700 uppercase tracking-wide">Pending</div>
          </div>
          <div className="bg-white border border-red-200 rounded-md py-2">
            <div className="text-lg font-bold font-mono text-red-700 tabular-nums">{audit.errorCount}</div>
            <div className="text-[10px] text-red-700 uppercase tracking-wide">Errors</div>
          </div>
        </div>

        {/* Detailed Parameter Rows */}
        <div className="p-5 overflow-y-auto space-y-4">
          {groups.map((group) => (
            <div key={group} className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {group}
              </div>
              <div className="border border-slate-200 rounded-md divide-y divide-slate-100 overflow-hidden">
                {audit.items
                  .filter((i) => i.group === group)
                  .map((item) => (
                    <div key={item.id} className="px-3.5 py-2.5 flex items-start justify-between gap-3 bg-white">
                      <div className="flex items-start gap-2.5 min-w-0">
                        {item.severity === 'ok' && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        )}
                        {item.severity === 'warn' && (
                          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        )}
                        {item.severity === 'error' && (
                          <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5 break-words">{item.detail}</div>
                        </div>
                      </div>
                      {item.targetSection && (
                        <button
                          type="button"
                          onClick={() => {
                            onJump(item.targetSection!);
                            onClose();
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1B365D] bg-slate-50 border border-slate-200 rounded hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          Open
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
