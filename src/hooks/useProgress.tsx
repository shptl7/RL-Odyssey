import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

interface Progress {
  completedModules: string[];
  lastVisited: string | null;
  totalTimeSpent: number; // seconds of *visible* time on the page
  startedAt: string;
}

const STORAGE_KEY = 'rl-odyssey-progress';

/** How often visible time is folded into state. Low enough to be accurate, high enough to be cheap. */
const TICK_MS = 15_000;

function defaultProgress(): Progress {
  return {
    completedModules: [],
    lastVisited: null,
    totalTimeSpent: 0,
    startedAt: new Date().toISOString(),
  };
}

/**
 * Saved state comes from localStorage, so it may be any shape — an older schema, or
 * hand-edited junk. Coerce every field instead of trusting the parse.
 */
function sanitize(raw: unknown): Progress {
  const base = defaultProgress();
  if (typeof raw !== 'object' || raw === null) return base;
  const obj = raw as Record<string, unknown>;

  return {
    completedModules: Array.isArray(obj.completedModules)
      ? obj.completedModules.filter((id): id is string => typeof id === 'string')
      : base.completedModules,
    lastVisited: typeof obj.lastVisited === 'string' ? obj.lastVisited : null,
    totalTimeSpent:
      typeof obj.totalTimeSpent === 'number' && Number.isFinite(obj.totalTimeSpent)
        ? Math.max(0, obj.totalTimeSpent)
        : base.totalTimeSpent,
    startedAt: typeof obj.startedAt === 'string' ? obj.startedAt : base.startedAt,
  };
}

function loadProgress(): Progress {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return sanitize(JSON.parse(saved));
  } catch {
    // Corrupt or unavailable storage (private mode, quota) — fall back to a fresh slate.
  }
  return defaultProgress();
}

interface ProgressApi {
  progress: Progress;
  toggleModuleComplete: (moduleId: string) => void;
  setLastVisited: (moduleId: string) => void;
  resetProgress: () => void;
  isModuleComplete: (moduleId: string) => boolean;
  completionPercentage: (totalModules: number) => number;
  formattedTimeSpent: string;
}

const ProgressContext = createContext<ProgressApi | null>(null);

/**
 * Progress lives in exactly one place. Previously each `useProgress()` call site owned its
 * own copy plus its own localStorage writer, so the copies silently overwrote each other.
 */
export function ProgressProvider({ children }: { children: ReactNode }) {
  const [progress, setProgress] = useState<Progress>(loadProgress);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Storage full or blocked — progress stays in memory for this session.
    }
  }, [progress]);

  // Count only time the tab is actually visible, using real elapsed time rather than
  // assuming every tick is a full interval.
  const lastTickRef = useRef(Date.now());
  useEffect(() => {
    const flush = () => {
      const now = Date.now();
      const elapsed = Math.round((now - lastTickRef.current) / 1000);
      lastTickRef.current = now;
      if (elapsed > 0 && document.visibilityState === 'visible') {
        setProgress(prev => ({ ...prev, totalTimeSpent: prev.totalTimeSpent + elapsed }));
      }
    };

    const onVisibilityChange = () => {
      // Flush what we accrued before hiding; restart the clock when we come back.
      flush();
      lastTickRef.current = Date.now();
    };

    const interval = window.setInterval(flush, TICK_MS);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const toggleModuleComplete = useCallback((moduleId: string) => {
    setProgress(prev => ({
      ...prev,
      completedModules: prev.completedModules.includes(moduleId)
        ? prev.completedModules.filter(id => id !== moduleId)
        : [...prev.completedModules, moduleId],
    }));
  }, []);

  const setLastVisited = useCallback((moduleId: string) => {
    setProgress(prev => (prev.lastVisited === moduleId ? prev : { ...prev, lastVisited: moduleId }));
  }, []);

  const resetProgress = useCallback(() => {
    setProgress(defaultProgress());
  }, []);

  const api = useMemo<ProgressApi>(() => {
    const { totalTimeSpent } = progress;
    const hours = Math.floor(totalTimeSpent / 3600);
    const minutes = Math.floor((totalTimeSpent % 3600) / 60);

    return {
      progress,
      toggleModuleComplete,
      setLastVisited,
      resetProgress,
      isModuleComplete: (moduleId: string) => progress.completedModules.includes(moduleId),
      completionPercentage: (totalModules: number) =>
        totalModules > 0
          ? Math.round((progress.completedModules.length / totalModules) * 100)
          : 0,
      formattedTimeSpent: hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`,
    };
  }, [progress, toggleModuleComplete, setLastVisited, resetProgress]);

  return <ProgressContext.Provider value={api}>{children}</ProgressContext.Provider>;
}

export function useProgress(): ProgressApi {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside a <ProgressProvider>');
  return ctx;
}
