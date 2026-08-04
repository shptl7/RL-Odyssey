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
  /** A module whose lab demonstrates this section. `note` must not name a control. */
  lab?: { moduleId: string; note: string };
  /** Figures in `body` that the code owns. */
  cites?: readonly TheoryCitation[];
}

export type TheoryRegistry = Record<string, readonly TheorySection[]>;
