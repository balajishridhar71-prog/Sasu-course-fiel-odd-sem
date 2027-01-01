import React from 'react';
import { Redo2, Undo2 } from 'lucide-react';
import { useWorkspaceUi } from '../context/WorkspaceUiContext';

interface UndoRedoControlsProps {
  size?: 'xs' | 'sm';
  showLabels?: boolean;
  /** Optional explicit overrides if a specific panel supplies local history */
  canUndo?: boolean;
  canRedo?: boolean;
  undoCount?: number;
  redoCount?: number;
  onUndo?: () => void;
  onRedo?: () => void;
  className?: string;
}

export const UndoRedoControls: React.FC<UndoRedoControlsProps> = ({
  size = 'xs',
  showLabels = false,
  canUndo: canUndoProp,
  canRedo: canRedoProp,
  undoCount: undoCountProp,
  redoCount: redoCountProp,
  onUndo: onUndoProp,
  onRedo: onRedoProp,
  className = '',
}) => {
  const ctx = useWorkspaceUi();

  const canUndo = canUndoProp ?? ctx.canUndo;
  const canRedo = canRedoProp ?? ctx.canRedo;
  const undoCount = undoCountProp ?? ctx.undoCount;
  const redoCount = redoCountProp ?? ctx.redoCount;
  const onUndo = onUndoProp ?? ctx.onUndo;
  const onRedo = onRedoProp ?? ctx.onRedo;

  const pad = size === 'sm' ? 'px-2 py-1.5 text-xs' : 'px-1.5 py-1 text-[11px]';
  const iconCls = size === 'sm' ? 'w-3.5 h-3.5' : 'w-3 h-3';

  return (
    <div
      className={`inline-flex items-center rounded-md border border-sky-200 dark:border-slate-700 bg-sky-50/80 dark:bg-slate-800/90 overflow-hidden shrink-0 ${className}`}
      role="group"
      aria-label="Undo and Redo controls"
    >
      <button
        type="button"
        disabled={!canUndo}
        onClick={onUndo}
        title={canUndo ? `Undo (Ctrl+Z) · ${undoCount} step${undoCount === 1 ? '' : 's'}` : 'Nothing to undo'}
        aria-label="Undo"
        className={`inline-flex items-center gap-1 ${pad} font-medium text-sky-900 dark:text-slate-100 hover:bg-sky-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:hover:bg-transparent transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed`}
      >
        <Undo2 className={iconCls} />
        {showLabels && <span className="hidden xl:inline">Undo</span>}
      </button>
      <div className="w-px h-3.5 bg-sky-200 dark:bg-slate-700" aria-hidden="true" />
      <button
        type="button"
        disabled={!canRedo}
        onClick={onRedo}
        title={canRedo ? `Redo (Ctrl+Y) · ${redoCount} step${redoCount === 1 ? '' : 's'}` : 'Nothing to redo'}
        aria-label="Redo"
        className={`inline-flex items-center gap-1 ${pad} font-medium text-sky-900 dark:text-slate-100 hover:bg-sky-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:hover:bg-transparent transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed`}
      >
        <Redo2 className={iconCls} />
        {showLabels && <span className="hidden xl:inline">Redo</span>}
      </button>
    </div>
  );
};
