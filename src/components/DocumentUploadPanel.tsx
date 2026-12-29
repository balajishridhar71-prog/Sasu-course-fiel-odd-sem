import React, { useRef, useState } from 'react';
import { Download, ExternalLink, FileText, Loader2, RefreshCw, Sparkles, Trash2, Upload } from 'lucide-react';
import type { UploadedAttachment } from '../types/iqac';

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isExtractableFile(fileName: string, mimeType: string): boolean {
  const lowerMime = (mimeType || '').toLowerCase();
  const lowerName = (fileName || '').toLowerCase();
  return (
    lowerMime === 'application/pdf' ||
    lowerMime === 'image/png' ||
    lowerMime === 'image/jpeg' ||
    lowerMime === 'image/webp' ||
    lowerMime === 'text/plain' ||
    lowerMime === 'text/csv' ||
    lowerName.endsWith('.pdf') ||
    lowerName.endsWith('.png') ||
    lowerName.endsWith('.jpg') ||
    lowerName.endsWith('.jpeg') ||
    lowerName.endsWith('.webp') ||
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.csv')
  );
}

export const DocumentUploadPanel: React.FC<{
  ownerId: string;
  courseId: string;
  sectionId: string;
  tocKey: string;
  sectionLabel: string;
  attachments: UploadedAttachment[];
  onAdded: (item: UploadedAttachment) => Promise<void>;
  onRemoved: (id: string) => Promise<void>;
  onSyncExtracted?: (target: string, extracted: Record<string, unknown>, fileName: string) => Promise<void>;
  onToast: (msg: string, tone?: 'success' | 'error' | 'info') => void;
}> = ({
  ownerId,
  courseId,
  sectionId,
  tocKey,
  sectionLabel,
  attachments,
  onAdded,
  onRemoved,
  onSyncExtracted,
  onToast,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const runExtraction = async (payload: {
    uploadId?: string;
    fileBase64?: string;
    mimeType?: string;
    fileName: string;
    syncKey: string;
  }) => {
    if (!onSyncExtracted) return;
    setSyncingId(payload.syncKey);
    try {
      const res = await fetch('/api/extract-course-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId,
          sectionId,
          tocKey,
          uploadId: payload.uploadId,
          fileBase64: payload.fileBase64,
          mimeType: payload.mimeType,
          fileName: payload.fileName,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Sync failed (${res.status})`);
      const target = String(json?.data?.target || sectionId);
      const extracted = (json?.data?.extracted || {}) as Record<string, unknown>;
      await onSyncExtracted(target, extracted, payload.fileName);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not auto-sync document content.', 'error');
    } finally {
      setSyncingId(null);
    }
  };

  const handleUpload = async (file: File) => {
    if (file.size > 15 * 1024 * 1024) {
      onToast('File must be under 15 MB.', 'error');
      return;
    }

    setUploading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const comma = result.indexOf(',');
          resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.onerror = () => reject(new Error('Could not read file.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/uploads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId,
          courseId,
          tocKey,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          fileBase64: base64,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error || `Upload failed (${res.status})`);

      const item = json.data as UploadedAttachment;
      await onAdded(item);
      onToast(`Uploaded "${item.fileName}" preserving original format.`, 'success');

      if (autoSync && onSyncExtracted && sectionId !== 'toc') {
        if (isExtractableFile(item.fileName, item.mimeType)) {
          await runExtraction({
            uploadId: item.id,
            fileBase64: base64,
            mimeType: file.type || item.mimeType,
            fileName: item.fileName,
            syncKey: item.id,
          });
        } else {
          onToast(
            'Saved verbatim. To auto-fill template fields from Word/Excel, export it as PDF and upload or click Sync.',
            'info',
          );
        }
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (att: UploadedAttachment) => {
    try {
      await fetch(`/api/uploads/${encodeURIComponent(att.id)}?ownerId=${encodeURIComponent(ownerId)}`, {
        method: 'DELETE',
      });
      await onRemoved(att.id);
      onToast(`Removed "${att.fileName}".`, 'info');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to remove file.', 'error');
    }
  };

  const canPreviewInline = (mime: string) =>
    mime === 'application/pdf' || mime.startsWith('image/') || mime.startsWith('text/');

  return (
    <section className="bg-white border border-slate-200 rounded-lg p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-xs font-semibold text-slate-900">
            Uploaded Official Documents — {sectionLabel}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Upload your PDF, Word, Excel, PPT, CSV, TXT, or scan. Original file is kept verbatim and synced into the editable template automatically.
          </p>
          {onSyncExtracted && sectionId !== 'toc' && (
            <label className="inline-flex items-center gap-1.5 mt-2 text-[11px] text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSync}
                onChange={(e) => setAutoSync(e.target.checked)}
                className="rounded border-slate-300 text-[#1B365D]"
              />
              <Sparkles className="w-3 h-3 text-[#1B365D]" />
              Auto-sync content from uploaded PDF / image / CSV / TXT into template
            </label>
          )}
        </div>
        <div className="shrink-0">
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp,.csv,.txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleUpload(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={uploading || Boolean(syncingId)}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B365D] bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {uploading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : syncingId ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {uploading ? 'Uploading...' : syncingId ? 'Syncing Template...' : 'Upload & Sync Document'}
          </button>
        </div>
      </div>

      {attachments.length > 0 && (
        <div className="mt-3 pt-3 border-t border-slate-100 divide-y divide-slate-100">
          {attachments.map((att) => {
            const extractable = isExtractableFile(att.fileName, att.mimeType);
            const isSyncing = syncingId === att.id;
            return (
              <div key={att.id} className="py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#1B365D] shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">{att.fileName}</div>
                    <div className="text-[10px] text-slate-500 tabular-nums">
                      {formatBytes(att.size)} · {new Date(att.uploadedAt).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onSyncExtracted && sectionId !== 'toc' && extractable && (
                    <button
                      type="button"
                      disabled={Boolean(syncingId)}
                      onClick={() =>
                        void runExtraction({
                          uploadId: att.id,
                          fileName: att.fileName,
                          mimeType: att.mimeType,
                          syncKey: att.id,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-white bg-[#1B365D] rounded hover:bg-[#122542] disabled:opacity-50"
                    >
                      {isSyncing ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                      {isSyncing ? 'Syncing...' : 'Sync to Template'}
                    </button>
                  )}
                  {canPreviewInline(att.mimeType) && (
                    <a
                      href={att.viewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open
                    </a>
                  )}
                  <a
                    href={att.downloadUrl}
                    download={att.fileName}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-[#1B365D] border border-slate-200 rounded hover:bg-slate-50"
                  >
                    <Download className="w-3 h-3" />
                    Download
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDelete(att)}
                    title="Delete uploaded file"
                    className="p-1 text-slate-400 hover:text-red-600 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
