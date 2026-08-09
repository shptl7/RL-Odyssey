import MathBlock from './MathBlock';
import { EndMark } from './PrintFurniture';
import type { TheorySection } from '../data/theory/types';

interface TheoryNarrativeProps {
  sections: readonly TheorySection[];
  /** The chapter number, so a section can be cited as §5.2 the way the book cites one. */
  chapter: number;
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
export default function TheoryNarrative({ sections, chapter }: TheoryNarrativeProps) {
  return (
    <div className="t-prose measure mb-16">
      <h3 className="t-caption border-b border-rule pb-3 mb-8">Theory</h3>

      <div className="space-y-11">
        {sections.map((section, i) => (
          <section key={i}>
            {/**
             * The margin note, first in the section so the float lands beside the heading rather
             * than beside whatever paragraph happens to follow it.
             *
             * It carries the section number always, and the lab pointer when there is one. The
             * pointer used to be set inline beneath the prose, where it interrupted the argument to
             * suggest an errand — which is the definition of something that belongs in a margin.
             */}
            <aside className="margin-note">
              <span className="margin-note-number">
                §{chapter}.{i + 1}
              </span>

              {section.note && <span className="margin-note-body block mb-3">{section.note}</span>}

              {section.lab && (
                <a
                  href={`#/module/${section.lab.moduleId}`}
                  className="margin-note-body block underline underline-offset-4 decoration-rule hover:decoration-current transition-colors"
                >
                  {section.lab.note}
                </a>
              )}
            </aside>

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

          </section>
        ))}
      </div>
    </div>
  );
}
