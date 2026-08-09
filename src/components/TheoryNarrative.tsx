import { Fragment, type ReactNode } from 'react';
import MathBlock from './MathBlock';
import { EndMark } from './PrintFurniture';
import { figureHref } from '../hooks/useModuleRoute';
import { sectionDomId } from '../utils/anchors';
import { anchorFor, findAnchor } from '../data/theory';
import type { TheorySection } from '../data/theory/types';

/** The paragraph, with the anchor set in the structure ink the note beside it is set in. */
function markAnchor(text: string, anchor: string | undefined): ReactNode {
  if (!anchor) return text;
  const at = findAnchor(text, anchor);
  if (at === -1) return text;

  return (
    <>
      {text.slice(0, at)}
      <span className="gloss-anchor">{text.slice(at, at + anchor.length)}</span>
      {text.slice(at + anchor.length)}
    </>
  );
}

interface TheoryNarrativeProps {
  sections: readonly TheorySection[];
  /** The chapter number, so a section can be cited as §5.2 the way the book cites one. */
  chapter: number;
  /**
   * Show a plate in this chapter. Returns whether it handled the request — false means the target
   * is another chapter, and the link should navigate the way any link does.
   */
  onOpenFigure: (moduleId: string, figure: number) => boolean;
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
export default function TheoryNarrative({
  sections,
  chapter,
  onOpenFigure,
}: TheoryNarrativeProps) {
  return (
    <div className="t-prose measure mb-16">
      <h3 className="t-caption border-b border-rule pb-3 mb-8">Theory</h3>

      <div className="space-y-11">
        {sections.map((section, i) => {
          const lab = section.lab;
          const href = lab ? figureHref(lab.moduleId, lab.figure ?? 1) : undefined;

          const paragraphs = section.body.split(/\n\s*\n/);
          const anchor = anchorFor(section);
          const anchorAt = anchor ? paragraphs.findIndex(p => findAnchor(p, anchor) !== -1) : -1;

          return (
          /* Addressable, because the equation summary at the foot of the chapter cites these by
             number and a citation you cannot follow is a decoration. */
          <section key={i} id={sectionDomId(chapter, i + 1)} className="scroll-mt-6">
            {/**
             * The section's own margin: the number, and the lab pointer when there is one.
             *
             * Both are about the section as a whole, so both belong at its head. The gloss used to
             * be here too and is not any more — a gloss is about a word, and a marginal note that
             * defines a word belongs beside the line the word is on. See below.
             *
             * The pointer used to be set inline beneath the prose, where it interrupted the argument
             * to suggest an errand — which is the definition of something that belongs in a margin.
             */}
            <aside className="margin-note">
              <span className="margin-note-number">
                §{chapter}.{i + 1}
              </span>

              {/**
               * The pointer names a plate, not a chapter.
               *
               * It used to be `#/module/<its own id>` — the chapter the reader was already in — so
               * twelve of the fourteen pointers changed nothing at all when followed. They looked
               * right because the two that cross chapters worked. A figure route sends the reader to
               * the labs tab and to the plate the sentence is about, which is what the sentence was
               * always promising.
               */}
              {lab && (
                <a
                  href={href}
                  /* The href is the whole behaviour for a pointer to another chapter, and it is
                     what makes every pointer copyable and middle-clickable. The handler exists for
                     the one case a hash cannot cover: a reader already at this figure's route who
                     has since switched back to the theory tab. Setting an unchanged hash fires no
                     `hashchange`, so without this the link would be dead again — in exactly the
                     situation someone re-reads a section and follows its pointer a second time. */
                  onClick={event => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                    if (!onOpenFigure(lab.moduleId, lab.figure ?? 1)) return;
                    event.preventDefault();
                    /* Replace rather than push: the jump is within a chapter already in the
                       history, and an extra entry would make the Close button unwind to the same
                       chapter instead of leaving it. Guarded because the History API is unavailable
                       under `file://`, which is a way this build is meant to be openable. */
                    try {
                      window.history.replaceState(null, '', href);
                    } catch {
                      /* The address bar keeps the chapter without the plate. The reader is looking
                         at the right plate either way. */
                    }
                  }}
                  className="margin-note-body block underline underline-offset-4 decoration-rule hover:decoration-current transition-colors"
                >
                  {lab.note}
                </a>
              )}
            </aside>

            <h4 className="t-h3 mb-4">{section.heading}</h4>

            {paragraphs.map((paragraph, p, all) => {
              /* The end-mark goes on the last paragraph of the last section, and nowhere else — it
                 closes the argument, so one per chapter. A formula or a lab link may follow it,
                 which is correct: those are apparatus, not more argument. */
              const closes = i === sections.length - 1 && p === all.length - 1;

              return (
                <Fragment key={p}>
                  {/**
                   * The gloss, beside the line it is about.
                   *
                   * It used to sit at the head of the section with nothing in the text marking where
                   * it belonged: chapter 5's note defines "bootstrapping" and the word it defines is
                   * three paragraphs further down. A marginal note in print is tied to a point, so
                   * this one is — the float starts at the paragraph containing the term, and the
                   * term itself is set in the same structure ink the note is, which is the whole of
                   * the marking. No superscript, no rule, no marker glyph: two blue things on one
                   * screen is enough, and the alternative is apparatus about apparatus.
                   */}
                  {section.note && p === anchorAt && (
                    <aside className="margin-note margin-note--gloss">
                      <span className="margin-note-body">{section.note}</span>
                    </aside>
                  )}
                  <p className="t-body">
                    {p === anchorAt ? markAnchor(paragraph.trim(), anchor) : paragraph.trim()}
                    {closes && <EndMark />}
                  </p>
                </Fragment>
              );
            })}

            {section.formula && (
              <figure className="equation mt-5">
                <figcaption className="t-caption mb-3">{section.formula.name}</figcaption>
                <div className="equation-body" tabIndex={0}>
                  <MathBlock latex={section.formula.latex} display />
                </div>
              </figure>
            )}

          </section>
          );
        })}
      </div>
    </div>
  );
}
