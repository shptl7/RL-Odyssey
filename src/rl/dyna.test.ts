import { describe, expect, it } from 'vitest';
import { DYNA_MAZE, cellKey } from './maze';
import { seededRng } from './random';
import {
  DEFAULT_DYNA_CONFIG,
  createDynaState,
  drawDyna,
  dynaStep,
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
