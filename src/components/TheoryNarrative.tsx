import MathBlock from './MathBlock';
import type { TheorySection } from '../data/theory/types';

interface TheoryNarrativeProps {
  sections: readonly TheorySection[];
  accent: string;
}

/**
 * Renders one chapter's narrative. Presentational only: the caller decides whether a chapter
 * has theory at all, so this component never has to represent "missing".
 */
export default function TheoryNarrative({ sections, accent }: TheoryNarrativeProps) {
  return (
    <div className="glass-card rounded-2xl p-6 mb-8">
      <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: accent }} />
        Theory
      </h3>

      <div className="space-y-8">
        {sections.map((section, i) => (
          <section key={i}>
            <h4 className="text-base font-semibold text-white mb-3">{section.heading}</h4>

            {section.body.split(/\n\s*\n/).map((paragraph, p) => (
              <p key={p} className="text-sm text-slate-300 leading-relaxed mb-3">
                {paragraph.trim()}
              </p>
            ))}

            {section.formula && (
              <div className="bg-dark-800 rounded-xl p-4 border border-white/5 mt-4">
                <div className="text-xs font-mono text-slate-500 mb-2">{section.formula.name}</div>
                <div className="text-center overflow-x-auto py-2">
                  <MathBlock latex={section.formula.latex} display />
                </div>
              </div>
            )}

            {section.lab && (
              <a
                href={`#/module/${section.lab.moduleId}`}
                className="inline-flex items-center gap-2 mt-4 text-sm text-slate-400 hover:text-white transition-colors group"
              >
                <span className="text-xs px-1.5 py-0.5 rounded bg-dark-600 text-slate-500 group-hover:text-slate-300">
                  lab
                </span>
                <span className="group-hover:underline">{section.lab.note}</span>
              </a>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
