import React, { useState } from 'react';
import { Loader2, X } from 'lucide-react';
import type { FacultyProfile } from '../types/iqac';

export const ProfileModal: React.FC<{
  profile: FacultyProfile;
  onClose: () => void;
  onSave: (next: Omit<FacultyProfile, 'createdAt' | 'updatedAt'>) => Promise<void>;
}> = ({ profile, onClose, onSave }) => {
  const [draft, setDraft] = useState(profile);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4 no-print">
      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-lg">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Faculty Profile Defaults</h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3.5">
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Faculty Name</span>
            <input
              type="text"
              required
              value={draft.displayName}
              onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Designation</span>
            <input
              type="text"
              value={draft.designation}
              placeholder="Assistant Professor"
              onChange={(e) => setDraft({ ...draft, designation: e.target.value })}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-slate-600 mb-1">Department</span>
            <input
              type="text"
              value={draft.department}
              placeholder="Civil Engineering"
              onChange={(e) => setDraft({ ...draft, department: e.target.value })}
              className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">Default Academic Year</span>
              <input
                type="text"
                value={draft.defaultAcademicYear}
                placeholder="2026-2027 (ODD)"
                onChange={(e) => setDraft({ ...draft, defaultAcademicYear: e.target.value })}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-600 mb-1">HoD Signatory Label</span>
              <input
                type="text"
                value={draft.hodTitle}
                placeholder="HoD/Civil"
                onChange={(e) => setDraft({ ...draft, hodTitle: e.target.value })}
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-md"
              />
            </label>
          </div>
          <div className="text-[11px] text-slate-500 pt-1">
            Signed in as <span className="font-mono">{draft.email}</span>
          </div>
        </div>
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542] disabled:opacity-50"
          >
            {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Defaults
          </button>
        </div>
      </form>
    </div>
  );
};
