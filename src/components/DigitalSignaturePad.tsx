import React, { useEffect, useRef, useState } from 'react';
import { Eraser, PenTool, Trash2, Upload } from 'lucide-react';
import type { DigitalSignatureEntry, DigitalSignaturesMap, SignatureRole } from '../types/iqac';

const ROLE_DEFS: Array<{ role: SignatureRole; label: string; hint: string }> = [
  { role: 'faculty', label: 'Course Faculty / Course In-charge', hint: 'Appears on TOC, Lesson Plan, Feedback, CIAT & Assignment sheets' },
  { role: 'hod', label: 'HoD / Department Head', hint: 'Appears on all right-side HoD approval blocks' },
  { role: 'coordinator', label: 'Course Coordinator', hint: 'Appears on Lesson Plan Page 3 & Remedial sheet' },
  { role: 'timetable_coordinator', label: 'Time-Table Co-Ordinator', hint: 'Appears on Individual Faculty Timetable' },
  { role: 'chief_mentor', label: 'Chief Mentor', hint: 'Appears on Remedial Measures sheet' },
];

export const DigitalSignaturePad: React.FC<{
  signatures: DigitalSignaturesMap;
  onChange: (next: DigitalSignaturesMap) => void;
  defaultFacultyName?: string;
}> = ({ signatures, onChange, defaultFacultyName = '' }) => {
  const [activeRole, setActiveRole] = useState<SignatureRole>('faculty');
  const [signerName, setSignerName] = useState(signatures.faculty?.signerName || defaultFacultyName);
  const [showDate, setShowDate] = useState(Boolean(signatures.faculty?.showDate));
  const [isDrawing, setIsDrawing] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const existing = signatures[activeRole];
    setSignerName(existing?.signerName || (activeRole === 'faculty' ? defaultFacultyName : ''));
    setShowDate(Boolean(existing?.showDate));
  }, [activeRole, signatures, defaultFacultyName]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    canvasRef.current?.setPointerCapture(e.pointerId);
    const { x, y } = getCoords(e);
    ctx.strokeStyle = '#0f2557';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveDrawnSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const roleMeta = ROLE_DEFS.find((r) => r.role === activeRole)!;
    const entry: DigitalSignatureEntry = {
      role: activeRole,
      label: roleMeta.label,
      signerName: signerName.trim(),
      dataUrl,
      showDate,
      updatedAt: new Date().toISOString(),
    };
    onChange({ ...signatures, [activeRole]: entry });
  };

  const handleUploadImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 340;
        const maxH = 110;
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = off.toDataURL('image/png');
        const roleMeta = ROLE_DEFS.find((r) => r.role === activeRole)!;
        onChange({
          ...signatures,
          [activeRole]: {
            role: activeRole,
            label: roleMeta.label,
            signerName: signerName.trim(),
            dataUrl,
            showDate,
            updatedAt: new Date().toISOString(),
          },
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const removeSignature = (role: SignatureRole) => {
    const next = { ...signatures };
    delete next[role];
    onChange(next);
  };

  const activeEntry = signatures[activeRole];
  const activeDef = ROLE_DEFS.find((r) => r.role === activeRole)!;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5">
        {ROLE_DEFS.map((r) => {
          const hasSig = Boolean(signatures[r.role]?.dataUrl);
          return (
            <button
              key={r.role}
              type="button"
              onClick={() => {
                setActiveRole(r.role);
                clearCanvas();
              }}
              className={`px-3 py-1.5 text-xs rounded-md border transition-colors ${
                activeRole === r.role
                  ? 'bg-[#1B365D] border-[#1B365D] text-white font-medium'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {r.label.split(' / ')[0]}
              {hasSig ? ' ✓' : ''}
            </button>
          );
        })}
      </div>

      <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-slate-900">{activeDef.label}</div>
            <div className="text-[11px] text-slate-500">{activeDef.hint}</div>
          </div>
          {activeEntry?.dataUrl && (
            <button
              type="button"
              onClick={() => removeSignature(activeRole)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-600 border border-red-200 bg-white rounded hover:bg-red-50"
            >
              <Trash2 className="w-3 h-3" />
              Remove
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <label className="block">
            <span className="block text-[11px] font-medium text-slate-600 mb-1">Printed Signer Name (Optional)</span>
            <input
              type="text"
              value={signerName}
              placeholder="e.g., Dr. S. Balaji"
              onChange={(e) => {
                setSignerName(e.target.value);
                if (activeEntry) {
                  onChange({
                    ...signatures,
                    [activeRole]: { ...activeEntry, signerName: e.target.value },
                  });
                }
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 pt-4">
            <input
              type="checkbox"
              checked={showDate}
              onChange={(e) => {
                setShowDate(e.target.checked);
                if (activeEntry) {
                  onChange({
                    ...signatures,
                    [activeRole]: { ...activeEntry, showDate: e.target.checked },
                  });
                }
              }}
              className="rounded border-slate-300 text-[#1B365D]"
            />
            Show signed date below signature
          </label>
        </div>

        {activeEntry?.dataUrl && (
          <div className="bg-white border border-slate-200 rounded-md p-3 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] font-medium text-slate-500 uppercase tracking-wide mb-1">Saved Signature Preview</div>
              <img src={activeEntry.dataUrl} alt="Saved digital signature" className="h-12 w-auto object-contain" />
            </div>
            <div className="text-[11px] text-slate-500 text-right">
              <div>{activeEntry.signerName || activeDef.label.split(' / ')[0]}</div>
              <div>{new Date(activeEntry.updatedAt).toLocaleDateString('en-GB')}</div>
            </div>
          </div>
        )}

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium text-slate-600 inline-flex items-center gap-1">
              <PenTool className="w-3 h-3" />
              Draw Signature Below (mouse / touch / stylus)
            </span>
            <div className="flex items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadImage(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50"
              >
                <Upload className="w-3 h-3" />
                Upload Image
              </button>
              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-300 rounded hover:bg-slate-50"
              >
                <Eraser className="w-3 h-3" />
                Clear
              </button>
            </div>
          </div>
          <canvas
            ref={canvasRef}
            width={520}
            height={140}
            onPointerDown={startDraw}
            onPointerMove={moveDraw}
            onPointerUp={endDraw}
            onPointerCancel={endDraw}
            className="w-full h-[120px] bg-white border-2 border-dashed border-slate-300 rounded-md cursor-crosshair touch-none"
          />
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={saveDrawnSignature}
              className="px-3.5 py-1.5 text-xs font-medium text-white bg-[#1B365D] rounded-md hover:bg-[#122542]"
            >
              Use Drawn Signature for {activeDef.label.split(' / ')[0]}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
