import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useWorkspaceUi } from '../context/WorkspaceUiContext';

interface ThemeToggleButtonProps {
  compact?: boolean;
  className?: string;
}

export const ThemeToggleButton: React.FC<ThemeToggleButtonProps> = ({ compact = false, className = '' }) => {
  const { isDark, toggleTheme } = useWorkspaceUi();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      title={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
      aria-label={isDark ? 'Switch to Light theme' : 'Switch to Dark theme'}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
        isDark
          ? 'text-amber-200 bg-slate-800 border-slate-700 hover:bg-slate-700'
          : 'text-slate-700 bg-slate-100 border-slate-300 hover:bg-slate-200'
      } ${className}`}
    >
      {isDark ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5 text-[#1B365D]" />}
      {!compact && <span className="hidden sm:inline">{isDark ? 'Light' : 'Dark'}</span>}
    </button>
  );
};
