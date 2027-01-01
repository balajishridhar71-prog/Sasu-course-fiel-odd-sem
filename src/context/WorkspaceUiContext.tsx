import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type AppTheme = 'light' | 'dark';

export interface HistoryBridgeValue {
  hasActiveHistory: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  historyLabel: string;
  onUndo: () => void;
  onRedo: () => void;
}

export interface WorkspaceUiContextValue extends HistoryBridgeValue {
  theme: AppTheme;
  isDark: boolean;
  setTheme: (theme: AppTheme) => void;
  toggleTheme: () => void;
}

const THEME_STORAGE_KEY = 'sasurie_iqac_theme';

function readInitialTheme(): AppTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // Ignore storage read errors
  }
  return 'light';
}

const noop = () => {};

const WorkspaceUiContext = createContext<WorkspaceUiContextValue>({
  theme: 'light',
  isDark: false,
  setTheme: noop,
  toggleTheme: noop,
  hasActiveHistory: false,
  canUndo: false,
  canRedo: false,
  undoCount: 0,
  redoCount: 0,
  historyLabel: '',
  onUndo: noop,
  onRedo: noop,
});

export const WorkspaceThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<AppTheme>(readInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => setThemeState(next), []);
  const toggleTheme = useCallback(() => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark')), []);

  const value = useMemo<WorkspaceUiContextValue>(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme,
      hasActiveHistory: false,
      canUndo: false,
      canRedo: false,
      undoCount: 0,
      redoCount: 0,
      historyLabel: '',
      onUndo: noop,
      onRedo: noop,
    }),
    [theme, setTheme, toggleTheme],
  );

  return <WorkspaceUiContext.Provider value={value}>{children}</WorkspaceUiContext.Provider>;
};

export const WorkspaceHistoryBridge: React.FC<{
  history: HistoryBridgeValue;
  children: React.ReactNode;
}> = ({ history, children }) => {
  const outer = useContext(WorkspaceUiContext);
  const value = useMemo<WorkspaceUiContextValue>(
    () => ({
      ...outer,
      ...history,
    }),
    [outer, history],
  );
  return <WorkspaceUiContext.Provider value={value}>{children}</WorkspaceUiContext.Provider>;
};

export function useWorkspaceUi(): WorkspaceUiContextValue {
  return useContext(WorkspaceUiContext);
}
