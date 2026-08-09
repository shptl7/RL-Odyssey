/**
 * A figure the prose states that the code owns. Declaring it here lets a test check the
 * written value against the live constant, so retuning a lab cannot silently falsify a
 * paragraph.
 */
export interface TheoryCitation {
  /** Key into the CITABLE map in theory.test.ts. */
  name: string;
  /** The value as written in the body: ASCII digits, ASCII hyphen for negatives. */
  value: string;
}

/** One step of a chapter's narrative. Sections render in array order. */
export interface TheorySection {
  /** Sentence case, no trailing period. */
  heading: string;
  /**
   * The explanation: one to three paragraphs separated by a blank line. Plain text only —
   * math goes in `formula`, because the body is rendered as text and raw LaTeX would reach
   * the reader as source.
   */
  body: string;
  /** The formula this section motivates, rendered in display mode below the body. */
  formula?: { name: string; latex: string };
  /**
   * A lab that demonstrates this section. `note` must not name a control.
   *
   * `figure` is the plate's number within that chapter — 1 is the primary simulation, 2 onwards are
   * the extra labs in the order the labs tab lists them. It defaults to 1, which is right for a
   * chapter with one lab and wrong for the two chapters where a section points at a later plate, so
   * `theory.test.ts` checks every number against the registry rather than trusting the default.
   */
  lab?: { moduleId: string; note: string; figure?: number };
  /**
   * A margin note: a term the body has just defined, pulled out into the gutter as a gloss.
   *
   * It must restate something the prose already says, never add a claim — the margin is where a
   * reader looks to be reminded, not to be taught something the argument skipped. Kept under about
   * 90 characters, because the gutter is 176px wide.
   */
  note?: string;
  /**
   * The phrase in `body` the note annotates, so the gloss can sit beside the line it is about.
   *
   * Defaults to the term before the em dash in `note`, which is where nine of the thirteen glosses
   * land on their own. The other four define a term the prose states rather than names — chapter 5
   * glosses "bootstrapping" over a sentence that says "Dynamic programming bootstrapped" — and a
   * stemmer guessing at that would be a worse thing to own than four declarations.
   *
   * `theory.test.ts` requires every gloss to resolve to a phrase actually in its body, so a note
   * cannot quietly come loose from the text it annotates.
   */
  noteAnchor?: string;
  /** Figures in `body` that the code owns. */
  cites?: readonly TheoryCitation[];
}

export type TheoryRegistry = Record<string, readonly TheorySection[]>;
