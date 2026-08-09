import { useState } from 'react';
import { useProgress } from '../hooks/progressContext';
import { modules } from '../data/curriculum';
import { chapterNumber } from '../data/grid';

interface Props {
  onSelectModule: (id: string) => void;
}

/**
 * What the reader has read, kept in this browser.
 *
 * The last section still speaking the old vocabulary — three gradient stat cards, a pill progress
 * bar, ten emoji, and a celebration panel. It says the same things now in the page's own voice:
 * a mono figure row, one hairline bar, and a numbered list under a rule.
 *
 * The three figures stay because they are three different questions — how far through, how many
 * chapters, how long — and answering only one of them would be a deletion.
 */
export default function ProgressDashboard({ onSelectModule }: Props) {
  const { progress, toggleModuleComplete, resetProgress, completionPercentage, formattedTimeSpent } =
    useProgress();
  const [confirmingReset, setConfirmingReset] = useState(false);

  const percentage = completionPercentage(modules.length);

  return (
    <section className="defer-layout px-6 pb-24 scroll-mt-8" id="progress">
      <div className="max-w-[960px] mx-auto">
        <div className="border-b border-rule pb-3 mb-8 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
          <h2 className="t-caption">your progress, in this browser</h2>
          <p className="t-caption">nothing leaves the tab</p>
        </div>

        {/* Three figures, mono, because a machine counted all three. */}
        <dl className="flex flex-wrap gap-x-16 gap-y-6 mb-8">
          {[
            { label: 'complete', value: `${percentage}%` },
            { label: 'chapters', value: `${progress.completedModules.length} / ${modules.length}` },
            { label: 'time in the tab', value: formattedTimeSpent },
          ].map(stat => (
            <div key={stat.label}>
              {/* A readout, and now the scale's readout: 20/28 rather than 30px on `leading-none`,
                  which was the one figure on the landing page not sitting on the baseline. */}
              <dd className="t-readout">{stat.value}</dd>
              <dt className="t-caption mt-2">{stat.label}</dt>
            </div>
          ))}
        </dl>

        <div
          className="h-1.5 bg-paper-sunk rounded-full overflow-hidden mb-11 border border-rule"
          role="progressbar"
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Chapters completed"
        >
          <div
            className="h-full bg-accent transition-[width] duration-500"
            style={{ width: `${percentage}%` }}
          />
        </div>

        <ol className="list-none border-t border-rule">
          {modules.map(mod => {
            const isComplete = progress.completedModules.includes(mod.id);

            return (
              <li
                key={mod.id}
                className="flex items-baseline gap-2 py-3 border-b border-rule"
              >
                <button
                  onClick={() => toggleModuleComplete(mod.id)}
                  role="checkbox"
                  aria-checked={isComplete}
                  aria-label={`Mark ${mod.title} complete`}
                  /* 44px of button around a 14px mark. An invisible overlay would have been tidier
                     and would have covered the title sitting beside it. */
                  className="w-11 h-11 -my-3 flex items-center justify-center shrink-0 self-center cursor-pointer"
                >
                  {/* A filled square rather than a tick: the design has no icon set, and a box that
                      is either ink or paper says the same thing at 14px. */}
                  <span
                    className={`block w-3.5 h-3.5 rounded-[4px] border transition-colors ${
                      isComplete ? 'bg-ink border-ink' : 'border-rule hover:border-ink'
                    }`}
                  />
                </button>
                <span className="t-caption w-6 shrink-0">
                  {String(chapterNumber(mod.id)).padStart(2, '0')}
                </span>
                <button
                  onClick={() => onSelectModule(mod.id)}
                  className="tap flex-1 text-left cursor-pointer group min-w-0"
                >
                  <span
                    className={`t-body group-hover:text-accent-deep transition-colors ${
                      isComplete ? 'text-ink-soft' : 'text-ink'
                    }`}
                  >
                    {mod.title}
                  </span>
                </button>
                <span className="t-caption shrink-0">{mod.chapter.toLowerCase()}</span>
              </li>
            );
          })}
        </ol>

        <div className="mt-8 flex flex-wrap items-baseline gap-x-5 gap-y-2">
          {confirmingReset ? (
            <>
              <span className="t-body text-ink-soft">Reset all progress? This can't be undone.</span>
              <button
                onClick={() => {
                  resetProgress();
                  setConfirmingReset(false);
                }}
                className="t-label text-accent-deep underline underline-offset-4 decoration-rule hover:decoration-current transition-colors cursor-pointer"
              >
                Yes, reset
              </button>
              <button
                onClick={() => setConfirmingReset(false)}
                className="tap t-label text-ink-soft hover:text-ink transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              onClick={() => setConfirmingReset(true)}
              className="tap t-label text-ink-soft hover:text-ink transition-colors cursor-pointer"
            >
              Reset all progress
            </button>
          )}
        </div>

        {percentage === 100 && (
          <p className="mt-8 t-body text-ink-soft max-w-[720px] border-t border-rule pt-5">
            That is all ten chapters. The labs keep running, and the deep RL chapters — DQN, PPO,
            actor-critic — are the ones worth re-reading with the theory behind you.
          </p>
        )}
      </div>
    </section>
  );
}
