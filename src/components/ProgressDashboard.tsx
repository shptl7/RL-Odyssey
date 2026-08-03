import { useState } from 'react';
import { useProgress } from '../hooks/progressContext';
import { modules } from '../data/curriculum';

interface Props {
  onSelectModule: (id: string) => void;
}

export default function ProgressDashboard({ onSelectModule }: Props) {
  const { progress, toggleModuleComplete, resetProgress, completionPercentage, formattedTimeSpent } =
    useProgress();
  const [confirmingReset, setConfirmingReset] = useState(false);

  const percentage = completionPercentage(modules.length);

  return (
    <section className="py-24 px-6 scroll-mt-20" id="progress">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-12">
          <h2 className="text-4xl sm:text-5xl font-black mb-4">
            <span className="gradient-text">Your Progress</span>
          </h2>
          <p className="text-slate-400 text-lg max-w-2xl mx-auto">
            Track your journey through the RL curriculum. Check off modules as you complete them —
            progress is saved in this browser.
          </p>
        </div>

        {/* Stats Overview */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          <div className="glass-card rounded-2xl p-5 text-center">
            <div className="text-3xl font-black text-accent-cyan">{percentage}%</div>
            <div className="text-xs text-slate-500 mt-1">Complete</div>
          </div>
          <div className="glass-card rounded-2xl p-5 text-center">
            <div className="text-3xl font-black text-accent-purple">
              {progress.completedModules.length}/{modules.length}
            </div>
            <div className="text-xs text-slate-500 mt-1">Modules</div>
          </div>
          <div className="glass-card rounded-2xl p-5 text-center">
            <div className="text-3xl font-black text-accent-pink">{formattedTimeSpent}</div>
            <div className="text-xs text-slate-500 mt-1">Time Spent</div>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="glass-card rounded-2xl p-6 mb-8">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-medium text-white">Overall Progress</span>
            <span className="text-sm font-mono text-slate-400">{percentage}%</span>
          </div>
          <div
            className="h-4 bg-dark-700 rounded-full overflow-hidden"
            role="progressbar"
            aria-valuenow={percentage}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Curriculum completion"
          >
            <div
              className="h-full bg-gradient-to-r from-accent-cyan via-accent-purple to-accent-pink transition-all duration-500 rounded-full"
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>

        {/* Modules */}
        <div className="glass-card rounded-2xl p-6 space-y-2">
          {modules.map(mod => {
            const isComplete = progress.completedModules.includes(mod.id);

            return (
              <div
                key={mod.id}
                className={`flex items-center gap-3 p-3 rounded-xl transition-colors ${
                  isComplete ? 'bg-accent-teal/10' : 'bg-dark-700/50 hover:bg-dark-700'
                }`}
              >
                <button
                  onClick={() => toggleModuleComplete(mod.id)}
                  role="checkbox"
                  aria-checked={isComplete}
                  aria-label={`Mark ${mod.title} complete`}
                  className={`w-6 h-6 rounded-lg flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                    isComplete
                      ? 'bg-accent-teal text-dark-900'
                      : 'bg-dark-600 text-slate-500 hover:bg-dark-500'
                  }`}
                >
                  <span aria-hidden="true">{isComplete ? '✓' : ''}</span>
                </button>
                <span className="text-lg" aria-hidden="true">{mod.icon}</span>
                <button
                  onClick={() => onSelectModule(mod.id)}
                  className="flex-1 text-left cursor-pointer group"
                >
                  <span
                    className={`block text-sm font-medium group-hover:underline ${
                      isComplete ? 'text-accent-teal' : 'text-white'
                    }`}
                  >
                    {mod.title}
                  </span>
                  <span className="block text-xs text-slate-500">{mod.chapter}</span>
                </button>
              </div>
            );
          })}
        </div>

        {/* Reset */}
        <div className="mt-8 text-center">
          {confirmingReset ? (
            <div className="inline-flex items-center gap-3 text-sm">
              <span className="text-slate-400">Reset all progress? This can't be undone.</span>
              <button
                onClick={() => {
                  resetProgress();
                  setConfirmingReset(false);
                }}
                className="px-3 py-1.5 rounded-lg font-medium bg-accent-rose/20 text-accent-rose hover:bg-accent-rose/30 transition-colors cursor-pointer"
              >
                Yes, reset
              </button>
              <button
                onClick={() => setConfirmingReset(false)}
                className="px-3 py-1.5 rounded-lg font-medium text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmingReset(true)}
              className="px-4 py-2 rounded-xl text-sm font-medium text-slate-500 hover:text-accent-rose transition-colors cursor-pointer"
            >
              ↻ Reset All Progress
            </button>
          )}
        </div>

        {percentage === 100 && (
          <div className="mt-8 glass-card rounded-2xl p-8 text-center border border-accent-teal/30">
            <div className="text-5xl mb-4" aria-hidden="true">🎉</div>
            <h3 className="text-2xl font-black text-white mb-2">Congratulations!</h3>
            <p className="text-slate-400">
              You've completed all modules! You now have a solid foundation in Reinforcement Learning.
              Consider diving into deep RL with DQN, PPO, and beyond!
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
