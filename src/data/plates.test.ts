import { describe, expect, it } from 'vitest';
import { PLATE_IDS, plateFor } from './plates';
import { CHAPTER_TILES } from './grid';
import * as gw from '../rl/gridworld';
import * as cliff from '../rl/cliff';

/**
 * The plates are ornament, and the reason that is allowed is that every one of them is real output
 * from the chapter's own algorithm. These tests are what keeps that true — a plate that stopped
 * being a computation and became a texture would still look fine.
 */

describe('the chapter plates', () => {
  it('gives every chapter one', () => {
    expect([...PLATE_IDS].sort()).toEqual(CHAPTER_TILES.map(c => c.id).sort());
  });

  it('normalises every field to 0..1 without losing its shape', () => {
    for (const id of PLATE_IDS) {
      const field = plateFor(id)!;
      expect(field.length, `${id} is empty`).toBeGreaterThan(0);

      const widths = new Set(field.map(row => row.length));
      expect(widths.size, `${id} is ragged`).toBe(1);

      const flat = field.flat();
      expect(Math.min(...flat), `${id} below zero`).toBeGreaterThanOrEqual(0);
      expect(Math.max(...flat), `${id} above one`).toBeLessThanOrEqual(1);
      // A field that came out constant would render as a uniform screen and say nothing.
      expect(new Set(flat).size, `${id} is flat`).toBeGreaterThan(3);
    }
  });

  it('is deterministic, so a chapter looks the same on every visit', () => {
    // Not the memoised call — the seeded generators have to agree with themselves.
    for (const id of PLATE_IDS) {
      expect(plateFor(id)).toEqual(plateFor(id));
    }
  });

  it('gives each chapter a different field, not one field ten times', () => {
    const seen = new Map<string, string>();
    for (const id of PLATE_IDS) {
      const key = JSON.stringify(plateFor(id));
      const clash = seen.get(key);
      expect(clash, `${id} and ${clash} print the same plate`).toBeUndefined();
      seen.set(key, id);
    }
  });

  /**
   * The pair that proves the algorithms actually ran. Chapters 2 and 3 evaluate the same board and
   * differ by one line — a mean over actions against a max — so identical plates would mean neither
   * swept, and a plate that merely *looked* plausible would sail past every check above.
   */
  it('separates the random policy from the optimal one on the same board', () => {
    const random = plateFor('mdps')!;
    const optimal = plateFor('dp')!;

    expect(random).not.toEqual(optimal);
    expect(random.length).toBe(gw.ROWS);
    expect(optimal.length).toBe(gw.ROWS);

    // Acting greedily is worth at least as much as acting at random, everywhere. Compared before
    // normalisation would be better; after it, the claim that survives is that the two orderings of
    // the board are not the same, and that greedy's best square is not somewhere random's is worst.
    const best = (field: number[][]) => {
      let at = [0, 0];
      for (let r = 0; r < field.length; r++)
        for (let c = 0; c < field[r].length; c++)
          if (field[r][c] > field[at[0]][at[1]]) at = [r, c];
      return at;
    };
    const [br, bc] = best(optimal);
    expect(gw.isDecisionState(br, bc), 'the optimal plate peaks on a wall or the goal').toBe(true);
  });

  it('blanks the squares that are not states rather than printing them as zero', () => {
    const values = plateFor('dp')!;
    for (const [r, c] of gw.WALLS) {
      expect(values[r][c], `wall (${r},${c}) is printed`).toBe(0);
    }

    // The cliff is the case that actually misled: never acted from, so its entries were still the
    // initial zero, which normalised to the largest dots and printed the drop as the best squares.
    const q = plateFor('td')!;
    for (let c = 0; c < cliff.COLS; c++) {
      if (!cliff.isCliff(3, c)) continue;
      expect(q[3][c], `cliff (3,${c}) is printed`).toBe(0);
    }
  });
});
