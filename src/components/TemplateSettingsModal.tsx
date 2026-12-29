import React, { useState } from 'react';
import { RotateCcw, Save, X } from 'lucide-react';
import {
  createDefaultTemplateConfig,
  type DigitalSignaturesMap,
  type TemplateConfig,
  TOC_STATIC_ITEMS,
} from '../types/iqac';
import { DigitalSignaturePad } from './DigitalSignaturePad';

const EDITABLE_SHEET_TITLES = [
  'STUDENT NOMINAL NAME LIST',
  'INDIVIDUAL FACULTY TIMETABLE',
  'COURSE SYLLABUS',
  'COURSE PLAN – THEORY COURSE (T)',
  'COURSE FEEDBACK',
  'STUDENTS FEEDBACK FORM',
  'MINUTES OF COURSE COMMITTEE MEETING',
  'ASSIGNMENT QUESTION PAPER',
  'ASSIGNMENT EVALUATION SHEET',
  'LECTURE NOTES IN GOOGLE CLASS ROOM',
  'REMEDIAL MEASURES FOR WEAK / FAILED CANDIDATES',
];

const EDITABLE_SIG_LABELS = [
  'Course Faculty',
  'Course In-charge',
  'Course Coordinator',
  'Time-Table Co-Ordinator',
  'HoD/Civil',
  'HoD /CIVIL',
  'Faculty Signature',
  'Name and Signature of the Faculty',
];

export const TemplateSettingsModal: React.FC<{
  templateConfig: TemplateConfig;
  signatures: DigitalSignaturesMap;
  defaultFacultyName?: string;
  initialTab?: 'lines' | 'titles' | 'signatures';
  onClose: () => void;
  onSave: (cfg: TemplateConfig, sigs: DigitalSignaturesMap) => Promise<void>;
}> = ({
  templateConfig,
  signatures,
  defaultFacultyName = '',
  initialTab = 'lines',
  onClose,
  onSave,
}) => {
  const [tab, setTab] = useState<'lines' | 'titles' | 'signatures'>(initialTab);
  const [cfg, setCfg] = useState<TemplateConfig>({
    ...createDefaultTemplateConfig(),
    ...templateConfig,
    titleOverrides: { ...(templateConfig.titleOverrides || {}) },
    tocLabelOverrides: { ...(templateConfig.tocLabelOverrides || {}) },
    signatureLabelOverrides: { ...(templateConfig.signatureLabelOverrides || {}) },
  });
  const [sigs, setSigs] = useState<DigitalSignaturesMap>({ ...signatures });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(cfg, sigs);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const resetDefaults = () => {
    setCfg(createDefaultTemplateConfig());
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl shadow-lg max-h-[88vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Edit Original Template &amp; Digital Signatures</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Update official headers, sheet titles, bold lines, feedback sign block, and signatory images.
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-slate-200 flex items-center gap-2">
          {[
            { id: 'lines', label: 'Format, Bold Lines & Header' },
            { id: 'titles', label: 'Sheet Titles & Sign Labels' },
            { id: 'signatures', label: 'Digital Signatures' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                tab === t.id
                  ? 'border-[#1B365D] text-[#1B365D]'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {tab === 'lines' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-md cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={cfg.boldLines}
                    onChange={(e) => setCfg({ ...cfg, boldLines: e.target.checked })}
                    className="mt-0.5 rounded border-slate-300 text-[#1B365D]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Bold Lines on All Sheets</div>
                    <div className="text-[11px] text-slate-500">Applies crisp bold black borders in Preview, PDF &amp; Word (.doc).</div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-md cursor-pointer hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={cfg.showDigitalSignatures}
                    onChange={(e) => setCfg({ ...cfg, showDigitalSignatures: e.target.checked })}
                    className="mt-0.5 rounded border-slate-300 text-[#1B365D]"
                  />
                  <div>
                    <div className="text-xs font-semibold text-slate-900">Show Digital Signatures</div>
                    <div className="text-[11px] text-slate-500">Embed saved signatures above signatory labels automatically.</div>
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="block sm:col-span-2">
                  <span className="block text-xs font-medium text-slate-600 mb-1">IQAC Banner Line</span>
                  <input
                    type="text"
                    value={cfg.institutionCellText}
                    onChange={(e) => setCfg({ ...cfg, institutionCellText: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="block text-xs font-medium text-slate-600 mb-1">
                    Department Header Override (leave blank to use course department)
                  </span>
                  <input
                    type="text"
                    value={cfg.departmentLineOverride}
                    placeholder="e.g., DEPARTMENT OF CIVIL ENGINEERING"
                    onChange={(e) => setCfg({ ...cfg, departmentLineOverride: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">TOC Heading Line 1</span>
                  <input
                    type="text"
                    value={cfg.tocHeadingLine1}
                    onChange={(e) => setCfg({ ...cfg, tocHeadingLine1: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-medium text-slate-600 mb-1">TOC Heading Line 2</span>
                  <input
                    type="text"
                    value={cfg.tocHeadingLine2}
                    onChange={(e) => setCfg({ ...cfg, tocHeadingLine2: e.target.value })}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={cfg.feedbackShowStudentSign}
                    onChange={(e) => setCfg({ ...cfg, feedbackShowStudentSign: e.target.checked })}
                    className="rounded border-slate-300 text-[#1B365D]"
                  />
                  Include Student Name &amp; Sign Box on Feedback Forms
                </label>
                <label className="block">
                  <span className="block text-[11px] font-medium text-slate-600 mb-1">Default Blank Student Sign Rows</span>
                  <select
                    value={cfg.feedbackStudentSignRows}
                    onChange={(e) => setCfg({ ...cfg, feedbackStudentSignRows: Number(e.target.value) || 1 })}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    <option value={1}>1 Row (Single Student Form)</option>
                    <option value={2}>2 Rows</option>
                    <option value={3}>3 Rows</option>
                    <option value={5}>5 Rows (Group / CR Sign-off)</option>
                  </select>
                </label>
              </div>
            </>
          )}

          {tab === 'titles' && (
            <div className="space-y-5">
              <div>
                <h4 className="text-xs font-semibold text-slate-900 mb-2">Override Official Sheet Titles</h4>
                <div className="space-y-2">
                  {EDITABLE_SHEET_TITLES.map((t) => (
                    <div key={t} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                      <span className="text-[11px] text-slate-600 truncate" title={t}>
                        {t}
                      </span>
                      <input
                        type="text"
                        value={cfg.titleOverrides[t] || ''}
                        placeholder={t}
                        onChange={(e) =>
                          setCfg({
                            ...cfg,
                            titleOverrides: { ...cfg.titleOverrides, [t]: e.target.value },
                          })
                        }
                        className="px-2.5 py-1 text-xs border border-slate-300 rounded-md"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200">
                <h4 className="text-xs font-semibold text-slate-900 mb-2">Override Signatory Labels</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {EDITABLE_SIG_LABELS.map((lbl) => (
                    <label key={lbl} className="block">
                      <span className="block text-[10px] text-slate-500 mb-0.5">{lbl}</span>
                      <input
                        type="text"
                        value={cfg.signatureLabelOverrides[lbl] || ''}
                        placeholder={lbl}
                        onChange={(e) =>
                          setCfg({
                            ...cfg,
                            signatureLabelOverrides: { ...cfg.signatureLabelOverrides, [lbl]: e.target.value },
                          })
                        }
                        className="w-full px-2.5 py-1 text-xs border border-slate-300 rounded-md"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200">
                <h4 className="text-xs font-semibold text-slate-900 mb-2">
                  Override Table of Contents Item Labels (SL.No. 1–16)
                </h4>
                <div className="space-y-1.5">
                  {TOC_STATIC_ITEMS.map((item) => (
                    <div key={item.key} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <span className="sm:col-span-5 text-[11px] text-slate-600 truncate" title={item.label}>
                        <span className="font-mono font-semibold text-[#1B365D] mr-1">{item.slNo}.</span>
                        {item.label}
                      </span>
                      <input
                        type="text"
                        value={cfg.tocLabelOverrides[item.key] || ''}
                        placeholder={item.label}
                        onChange={(e) =>
                          setCfg({
                            ...cfg,
                            tocLabelOverrides: { ...cfg.tocLabelOverrides, [item.key]: e.target.value },
                          })
                        }
                        className="sm:col-span-7 px-2.5 py-1 text-xs border border-slate-300 rounded-md"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'signatures' && (
            <DigitalSignaturePad
              signatures={sigs}
              onChange={setSigs}
              defaultFacultyName={defaultFacultyName}
            />
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap justify-between items-center gap-2">
          <button
            type="button"
            onClick={resetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Template Text
          </button>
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
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              Save Template &amp; Signatures
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
