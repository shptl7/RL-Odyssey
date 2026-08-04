import { useState, useMemo } from 'react';
import { modules } from '../data/curriculum';

interface Props {
  onSelectModule: (id: string) => void;
  onOpenCheatSheet: () => void;
}

export default function CurriculumRoadmap({ onSelectModule, onOpenCheatSheet }: Props) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredModules = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (query === '') return modules;

    return modules.filter(
      mod =>
        mod.title.toLowerCase().includes(query) ||
        mod.subtitle.toLowerCase().includes(query) ||
        mod.chapter.toLowerCase().includes(query) ||
        mod.concepts.some(c => c.toLowerCase().includes(query)) ||
        mod.algorithms.some(a => a.toLowerCase().includes(query))
    );
  }, [searchQuery]);

  return (
    <section className="py-24 px-6 relative scroll-mt-20" id="curriculum">
      <div className="absolute inset-0 bg-grid-pattern opacity-30" aria-hidden="true" />
      <div className="relative z-10 max-w-7xl mx-auto">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent-cyan/10 border border-accent-cyan/20 text-accent-cyan text-xs font-mono mb-4">
            Sutton & Barto 2nd Edition Curriculum
          </div>
          <h2 className="text-4xl sm:text-5xl font-black mb-4">
            <span className="gradient-text">Interactive Curriculum Map</span>
          </h2>
          <p className="text-slate-400 text-lg max-w-2xl mx-auto">
            Explore the theory, mathematical derivations, and 20 live simulation playgrounds, chapter by chapter.
          </p>
        </div>

        {/* Action Header: Search & Cheat Sheet Button */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-8">
          <div className="text-xs font-mono text-slate-500">
            {searchQuery.trim() === ''
              ? `${modules.length} modules`
              : `${filteredModules.length} of ${modules.length} modules`}
          </div>

          {/* Search & Quick Tools */}
          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <input
                type="search"
                aria-label="Search modules by algorithm or concept"
                placeholder="Search algorithms, concepts..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-dark-800/80 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-accent-cyan transition-colors"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1.5 text-xs text-slate-500 hover:text-white cursor-pointer"
                >
                  <span aria-hidden="true">✕</span>
                </button>
              )}
            </div>

            <button
              onClick={onOpenCheatSheet}
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-dark-800 hover:bg-dark-700 border border-white/10 text-slate-300 hover:text-white transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <span aria-hidden="true">⚡</span>
              <span>Cheat Sheet</span>
            </button>
          </div>
        </div>

        {/* Module Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredModules.map((mod, index) => (
            <article
              key={mod.id}
              className="group glass-card rounded-2xl p-6 hover:scale-[1.02] transition-all duration-300 relative overflow-hidden border border-white/5 hover:border-white/15 focus-within:border-accent-cyan/40"
            >
              {/* Radial glow background */}
              <div
                className="absolute top-0 right-0 w-36 h-36 rounded-full blur-3xl opacity-10 group-hover:opacity-30 transition-opacity"
                style={{ backgroundColor: mod.colorAccent }}
                aria-hidden="true"
              />

              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-4">
                  <span className="text-3xl" aria-hidden="true">{mod.icon}</span>
                  <div>
                    <div className="text-xs font-mono text-slate-500">{mod.chapter}</div>
                    {/* The title button is the card's single interactive element; the stretched
                        ::after overlay keeps the whole card clickable. */}
                    <h3 className="text-lg font-bold text-white">
                      <button
                        onClick={() => onSelectModule(mod.id)}
                        /* The stretched ::after is what the pointer hits, so the focus ring goes
                           there too — a ring around the title alone would not show which card is
                           selected. Suppressing the button's own outline avoids drawing both. */
                        className="text-left cursor-pointer after:absolute after:inset-0 after:rounded-2xl focus:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent-cyan"
                      >
                        {mod.title}
                        <span className="sr-only"> — open module</span>
                      </button>
                    </h3>
                  </div>
                </div>

                <p className="text-sm text-slate-400 mb-4 italic line-clamp-1">{mod.subtitle}</p>

                {/* Algorithm Tags */}
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {mod.algorithms.slice(0, 4).map((algo) => (
                    <span
                      key={algo}
                      className="px-2 py-0.5 rounded-md text-xs font-mono"
                      style={{ backgroundColor: mod.colorAccent + '15', color: mod.colorAccent }}
                    >
                      {algo}
                    </span>
                  ))}
                  {mod.algorithms.length > 4 && (
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] text-slate-500 font-mono">
                      +{mod.algorithms.length - 4}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500 border-t border-white/5 pt-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: mod.colorAccent }} />
                    <span>{mod.concepts.length} concepts</span>
                  </div>
                  <span className="text-slate-400 group-hover:text-white transition-colors">
                    Launch Labs →
                  </span>
                </div>

                {/* Number Watermark */}
                <div className="absolute top-4 right-4 text-5xl font-black opacity-5 group-hover:opacity-10 transition-opacity select-none" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </div>
              </div>
            </article>
          ))}
        </div>

        {filteredModules.length === 0 && (
          <div className="glass-card rounded-2xl p-12 text-center text-slate-400">
            <div className="text-4xl mb-2">🔍</div>
            <p className="text-base text-white font-medium mb-1">No modules found matching "{searchQuery}"</p>
            <p className="text-xs text-slate-500">Try searching for "Q-Learning", "MDP", "Policy", or "Bandits".</p>
          </div>
        )}
      </div>
    </section>
  );
}
