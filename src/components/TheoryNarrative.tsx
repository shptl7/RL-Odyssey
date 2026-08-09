import MathBlock from './MathBlock';
import { EndMark } from './PrintFurniture';
import type { TheorySection } from '../data/theory/types';

interface TheoryNarrativeProps {
  sections: readonly TheorySection[];
}

/**
 * Renders one chapter's narrative. Presentational only: the caller decides whether a chapter
 * has theory at all, so this component never has to represent "missing".
 *
 * The prose sets at 720px because that is where a 16px line lands around 70 characters, and these
 * narratives run 875-1312 words — long enough that a full-width measure genuinely costs the reader.
 *
 * The "Theory" label is deliberately not an eyebrow. Eyebrows are lowercased in CSS, and Chrome
 * computes an accessible name from rendered text, so `text-transform` there would rename this
 * heading to "theory" for a screen reader and for the e2e test that looks for it. A mono caption
 * gets the same quiet treatment without touching the name.
 */
export default function TheoryNarrative({ sections }: TheoryNarrativeProps) {
  return (
    <div className="t-prose measure mb-16">
      <h3 className="t-caption border-b border-rule pb-3 mb-8">Theory</h3>

      <div className="space-y-11">
        {sections.map((section, i) => (
          <section key={i}>
            <h4 className="t-h3 mb-4">{section.heading}</h4>

            {section.body.split(/\n\s*\n/).map((paragraph, p, all) => {
              /* The end-mark goes on the last paragraph of the last section, and nowhere else — it
                 closes the argument, so one per chapter. A formula or a lab link may follow it,
                 which is correct: those are apparatus, not more argument. */
              const closes = i === sections.length - 1 && p === all.length - 1;

              return (
                <p key={p} className="t-body">
                  {paragraph.trim()}
                  {closes && <EndMark />}
                </p>
              );
            })}

            {section.formula && (
              <figure className="bg-paper-sunk rounded-lg p-5 mt-5">
                <figcaption className="t-caption mb-3">{section.formula.name}</figcaption>
                <div className="overflow-x-auto py-1" tabIndex={0}>
                  <MathBlock latex={section.formula.latex} display />
                </div>
              </figure>
            )}

            {section.lab && (
              <a
                href={`#/module/${section.lab.moduleId}`}
                className="inline-flex items-baseline gap-2 mt-5 group"
              >
                <span className="t-caption">lab</span>
                <span className="t-label text-ink-soft group-hover:text-accent-deep transition-colors">
                  {section.lab.note}
                </span>
              </a>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
