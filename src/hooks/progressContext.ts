import { createContext, useContext } from 'react';

export interface Progress {
  completedModules: string[];
  lastVisited: string | null;
  totalTimeSpent: number; // seconds of *visible* time on the page
  startedAt: string;
}

export interface ProgressApi {
  progress: Progress;
  toggleModuleComplete: (moduleId: string) => void;
  setLastVisited: (moduleId: string) => void;
  resetProgress: () => void;
  isModuleComplete: (moduleId: string) => boolean;
  completionPercentage: (totalModules: number) => number;
  formattedTimeSpent: string;
}

/**
 * Kept in its own module (no component exports) so editing the provider doesn't force a full
 * reload — Fast Refresh only hot-updates files that export components exclusively.
 */
export const ProgressContext = createContext<ProgressApi | null>(null);

export function useProgress(): ProgressApi {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used inside a <ProgressProvider>');
  return ctx;
}
