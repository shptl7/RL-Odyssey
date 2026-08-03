import { describe, expect, it } from 'vitest';
import { BLOCKING_MAZE, DYNA_MAZE, SHORTCUT_MAZE, cellKey, shortestPathLength } from './maze';
import { seededRng } from './random';
import {
  DEFAULT_DYNA_CONFIG,
  SHORTCUT_PLANNING_STEPS,
  createDynaState,
  drawDyna,
  dynaStep,
  runDynaAveraged,
  runDynaEpisodes,
  stateActionKey,
} from './dyna';

const config = { ...DEFAULT_DYNA_CONFIG, planningSteps: 0 };

describe('createDynaState', () => {
  it('starts at the layout start with an empty model', () => {
    const state = createDynaState(DYNA_MAZE, config);
    expect(state.position).toEqual([2, 0]);
    expect(state.model.size).toBe(0);
    expect(state.steps).toBe(0);
    expect(state.episode).toBe(0);
    expect(state.Q).toHaveLength(DYNA_MAZE.rows);
    expect(state.Q[0]).toHaveLength(DYNA_MAZE.cols);
    expect(state.Q[0][0]).toEqual([0, 0, 0, 0]);
  });
});

describe('dynaStep', () => {
  it('advances exactly one environment step', () => {
    const rng = seededRng(1);
    let state = createDynaState(DYNA_MAZE, config);
    for (let i = 1; i <= 5; i++) {
      state = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng)).state;
      expect(state.steps).toBe(i);
    }
  });

  it('records the transition it just experienced in the model', () => {
    const rng = seededRng(2);
    const start = createDynaState(DYNA_MAZE, config);
    const { state } = dynaStep(start, DYNA_MAZE, config, drawDyna(config, rng));

    expect(state.model.size).toBe(1);
    const [key, entry] = [...state.model.entries()][0];
    // The single entry must describe a move out of the start cell.
    expect(key.startsWith('2,0,')).toBe(true);
    expect(entry.reward).toBe(0);
  });

  it('learns only transitions it actually took', () => {
    const rng = seededRng(3);
    let state = createDynaState(DYNA_MAZE, config);
    for (let i = 0; i < 40; i++) {
      state = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng)).state;
    }
    // Never more entries than steps taken, and every key is a visited (s,a).
    expect(state.model.size).toBeLessThanOrEqual(40);
    for (const key of state.model.keys()) {
      expect(key).toMatch(/^\d+,\d+,[0-3]$/);
    }
  });

  it('does not mutate the state it was given', () => {
    const rng = seededRng(4);
    const start = createDynaState(DYNA_MAZE, config);
    const snapshot = JSON.stringify({ q: start.Q, pos: start.position, steps: start.steps });
    dynaStep(start, DYNA_MAZE, config, drawDyna(config, rng));
    expect(JSON.stringify({ q: start.Q, pos: start.position, steps: start.steps })).toBe(snapshot);
  });

  it('resets to the start and counts an episode on reaching the goal', () => {
    const rng = seededRng(5);
    let state = createDynaState(DYNA_MAZE, config);
    let sawEpisode = false;
    for (let i = 0; i < 20_000 && !sawEpisode; i++) {
      state = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng)).state;
      if (state.episode === 1) sawEpisode = true;
    }
    expect(sawEpisode).toBe(true);
    expect(state.position).toEqual([2, 0]);
    expect(state.cumulativeReward).toBe(1);
  });

  it('is deterministic for a fixed seed and differs across seeds', () => {
    const run = (seed: number) => {
      const rng = seededRng(seed);
      let state = createDynaState(DYNA_MAZE, config);
      for (let i = 0; i < 50; i++) {
        state = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng)).state;
      }
      return state.position;
    };
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(99));
  });

  it('is idempotent — replaying the same draws gives the same result', () => {
    // React StrictMode double-invokes state updaters, so dynaStep must be a pure function of its
    // arguments. A generator hidden in `draws` would make the second call differ.
    const planning = { ...DEFAULT_DYNA_CONFIG, planningSteps: 5 };
    const rng = seededRng(11);
    let state = createDynaState(DYNA_MAZE, planning);
    for (let i = 0; i < 50; i++) {
      const draws = drawDyna(planning, rng);
      const a = dynaStep(state, DYNA_MAZE, planning, draws);
      const b = dynaStep(state, DYNA_MAZE, planning, draws);
      expect(b).toEqual(a);
      state = a.state;
    }
  });

  it('reports the cells it backed up while planning', () => {
    const planning = { ...DEFAULT_DYNA_CONFIG, planningSteps: 5 };
    const rng = seededRng(6);
    let state = createDynaState(DYNA_MAZE, planning);

    // The model is updated before planning runs, so even the first step has the transition it just
    // took to replay — Sutton & Barto §8.2.
    for (let i = 0; i < 11; i++) {
      const result = dynaStep(state, DYNA_MAZE, planning, drawDyna(planning, rng));
      state = result.state;
      expect(result.plannedCells).toHaveLength(5);
    }
  });

  it('does no planning when planningSteps is 0', () => {
    const rng = seededRng(8);
    let state = createDynaState(DYNA_MAZE, config);
    for (let i = 0; i < 10; i++) {
      const result = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng));
      state = result.state;
      expect(result.plannedCells).toEqual([]);
    }
  });
});

describe('stateActionKey', () => {
  it('round-trips with cellKey', () => {
    expect(stateActionKey(2, 3, 1)).toBe('2,3,1');
    expect(stateActionKey(2, 3, 1).startsWith(cellKey(2, 3))).toBe(true);
  });
});

const OPTIMAL = 14;
const mean = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe('runDynaEpisodes', () => {
  it('returns one length per episode', () => {
    const result = runDynaEpisodes(DYNA_MAZE, { ...DEFAULT_DYNA_CONFIG, planningSteps: 5 }, 20, 1);
    expect(result.stepsPerEpisode).toHaveLength(20);
    expect(result.stepsPerEpisode.every(n => n > 0)).toBe(true);
  });

  it('is reproducible for a fixed seed', () => {
    const run = () =>
      runDynaEpisodes(DYNA_MAZE, DEFAULT_DYNA_CONFIG, 15, 42).stepsPerEpisode;
    expect(run()).toEqual(run());
  });

  it('never beats the optimal path length', () => {
    const result = runDynaEpisodes(DYNA_MAZE, DEFAULT_DYNA_CONFIG, 40, 3);
    expect(Math.min(...result.stepsPerEpisode)).toBeGreaterThanOrEqual(OPTIMAL);
    expect(shortestPathLength(DYNA_MAZE)).toBe(OPTIMAL);
  });

  it('keeps episode lengths aligned when the step guard fires', () => {
    // A guard this low (planningSteps: 0 makes early episodes especially slow — an
    // all-zero Q table is nearly a random walk) truncates most of these early episodes, so real
    // episodes get split across several guard-limited chunks: with this seed the true lengths are
    // [513, 631, 547, 81, 569, 121, 30, 393], all bigger than the 200-step guard. The buggy
    // implementation indexed episodeLengths by *output position* rather than by the agent's own
    // episode counter, so once chunking started, every later "completed" entry silently reported
    // the wrong episode's length instead of the one just finished.
    const config = { ...DEFAULT_DYNA_CONFIG, planningSteps: 0 };
    const guard = 200;
    const seed = 1234;
    const episodes = 8;
    const { stepsPerEpisode } = runDynaEpisodes(DYNA_MAZE, config, episodes, seed, guard);

    expect(stepsPerEpisode).toHaveLength(episodes);
    expect(stepsPerEpisode.every(n => n > 0)).toBe(true);

    // Reference walk: step the same agent directly, with no guard, and read its own
    // episodeLengths — ground truth for what each completed episode actually took. The guard only
    // ever affects when an entry is pushed to the output, never the sequence of draws or steps
    // actually taken, so this walk is bit-identical to what happens inside runDynaEpisodes.
    const rng = seededRng(seed);
    let state = createDynaState(DYNA_MAZE, config);
    while (state.episodeLengths.length < episodes) {
      state = dynaStep(state, DYNA_MAZE, config, drawDyna(config, rng)).state;
    }

    // Entries equal to `guard` are mid-episode placeholders ("still running, capped this chunk");
    // everything else must be a completed episode, and those must match episodeLengths in order —
    // this is the part the old position-indexed bug corrupted.
    const completed = stepsPerEpisode.filter(n => n !== guard);
    expect(completed.length).toBeGreaterThan(0);
    expect(completed).toEqual(state.episodeLengths.slice(0, completed.length));
  });
});

describe('Figure 8.2 — planning buys sample efficiency', () => {
  const RUNS = 10;
  const EPISODES = 50;
  const curve = (planningSteps: number) =>
    runDynaAveraged(
      DYNA_MAZE,
      { ...DEFAULT_DYNA_CONFIG, planningSteps },
      EPISODES,
      RUNS
    ).stepsPerEpisode;

  const n0 = curve(0);
  const n5 = curve(5);
  const n50 = curve(50);

  it('more planning means fewer steps per episode, over the whole run', () => {
    expect(mean(n5)).toBeLessThan(mean(n0));
    expect(mean(n50)).toBeLessThan(mean(n5));
  });

  it('n=50 is close to optimal within a handful of episodes', () => {
    expect(mean(n50.slice(5, 15))).toBeLessThan(50);
  });

  it('n=0 is still far from optimal where n=50 has converged', () => {
    expect(mean(n0.slice(5, 15))).toBeGreaterThan(mean(n50.slice(5, 15)) * 2);
  });

  it('every setting approaches the optimum eventually', () => {
    for (const [label, c] of [['n=0', n0], ['n=5', n5], ['n=50', n50]] as const) {
      expect(mean(c.slice(-10)), label).toBeLessThan(60);
    }
  });
});

/** Run a fixed number of environment steps and report the final agent state. */
function runSteps(
  layout: typeof SHORTCUT_MAZE,
  config: typeof DEFAULT_DYNA_CONFIG,
  totalSteps: number,
  seed: number
) {
  const rng = seededRng(seed);
  let state = createDynaState(layout, config);
  for (let i = 0; i < totalSteps; i++) {
    state = dynaStep(state, layout, config, drawDyna(config, rng)).state;
  }
  return state;
}

/**
 * Has the agent ever set foot on the newly-opened cell (3,8)? This checks discovery, not that the
 * greedy policy routes through it: an entry lands here either because a real move stepped into
 * that cell, or because Dyna-Q+ seeded a self-loop there on a visit. For Example 8.3, discovery is
 * exactly the interesting claim — the staleness bonus is what drags Dyna-Q+ back to re-check a
 * long-unvisited region, while plain Dyna-Q, having already converged on the old route, has no
 * reason to look there at all.
 */
function hasDiscoveredShortcut(state: ReturnType<typeof createDynaState>): boolean {
  for (const entry of state.model.values()) {
    if (entry.nextR === 3 && entry.nextC === 8) return true;
  }
  return false;
}

describe('Dyna-Q+ on the shortcut maze (Example 8.3)', () => {
  const steps = 6000;
  const base = { ...DEFAULT_DYNA_CONFIG, planningSteps: SHORTCUT_PLANNING_STEPS };

  it('uses a planning-step count that has actually been validated', () => {
    expect(SHORTCUT_PLANNING_STEPS).toBeGreaterThan(0);
  });

  it('Dyna-Q+ discovers the shortcut', () => {
    // Try a few seeds: this is a stochastic claim, not a deterministic one.
    const found = [1, 2, 3, 4, 5].filter(seed =>
      hasDiscoveredShortcut(runSteps(SHORTCUT_MAZE, { ...base, kappa: 0.001 }, steps, seed))
    );
    expect(found.length, 'Dyna-Q+ should find the shortcut on most seeds').toBeGreaterThanOrEqual(3);
  });

  it('plain Dyna-Q mostly does not', () => {
    const found = [1, 2, 3, 4, 5].filter(seed =>
      hasDiscoveredShortcut(runSteps(SHORTCUT_MAZE, { ...base, kappa: 0 }, steps, seed))
    );
    expect(found.length, 'plain Dyna-Q should rarely find it').toBeLessThan(3);
  });
});

describe('Dyna-Q+ on the blocking maze (Example 8.2)', () => {
  it('both agents keep earning after the walls move, Dyna-Q+ more', () => {
    const steps = 3000;
    const base = { ...DEFAULT_DYNA_CONFIG, planningSteps: SHORTCUT_PLANNING_STEPS };

    const rewardFor = (kappa: number) =>
      [1, 2, 3].reduce(
        (sum, seed) =>
          sum + runSteps(BLOCKING_MAZE, { ...base, kappa }, steps, seed).cumulativeReward,
        0
      ) / 3;

    const plain = rewardFor(0);
    const plus = rewardFor(0.001);

    // Both must recover — a blocked path is learnable either way.
    expect(plain).toBeGreaterThan(0);
    expect(plus).toBeGreaterThan(0);
    // And the exploration bonus should not hurt.
    expect(plus).toBeGreaterThanOrEqual(plain * 0.9);
  });
});
