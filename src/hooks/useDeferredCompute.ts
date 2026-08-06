import { useCallback, useEffect, useRef, useState } from 'react';

export interface DeferredCompute<Config, Result> {
  /** The most recent computed result, or `null` if `compute` has never resolved. */
  result: Result | null;
  /** The config `result` was actually computed with — not necessarily today's `config`, so
   * callers can tell whether the displayed result is stale. `null` until the first result lands. */
  resultConfig: Config | null;
  /** `true` from the synchronous moment `compute` is called until the deferred work finishes. */
  isComputing: boolean;
  /** Kick off a (re)computation: sets `isComputing` synchronously, then runs `runCompute` on a
   * deferred timer so the "computing" state has a chance to paint before the main thread blocks. */
  compute: () => void;
  /** `true` once a result exists and `config` has diverged from `resultConfig`, per `isStale`. */
  stale: boolean;
}

/**
 * DynaMaze's Figure 8.2 comparison, SarsaLambda's learning curves, and BairdCounterexample's
 * weight trajectories all share one shape: the underlying simulation is too slow (measured at
 * 100ms-2.5s depending on the lab) to run on mount or on every control change without visibly
 * freezing the module dialog, so it only ever runs from an explicit button press — and even then
 * the heavy work is deferred one tick via `setTimeout` so React commits the "Computing…" frame
 * before the synchronous simulation blocks the thread. This hook is that pattern, generalised.
 *
 * `runCompute` and `isStale` are expected to be stable (e.g. `useCallback` with the narrowest
 * dependency array that is actually correct) — the same way each lab previously only recreated
 * its compute callback when the values the simulation actually reads changed, not on every
 * unrelated control tick.
 *
 * `config` is deliberately whatever the caller wants staleness measured against, not necessarily
 * every value read during computation: DynaMaze's Figure 8.2 curves are computed from (alpha,
 * epsilon) alone — planningSteps is overridden per curve — so its `config` omits planningSteps
 * and a slider move there never marks the chart stale.
 */
export function useDeferredCompute<Config, Result>(
  config: Config,
  runCompute: (config: Config) => Result,
  isStale: (resultConfig: Config, currentConfig: Config) => boolean,
  delayMs = 0
): DeferredCompute<Config, Result> {
  const [result, setResult] = useState<Result | null>(null);
  const [resultConfig, setResultConfig] = useState<Config | null>(null);
  const [isComputing, setIsComputing] = useState(false);
  const computeTimeoutRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (computeTimeoutRef.current !== null) window.clearTimeout(computeTimeoutRef.current);
    },
    []
  );

  const compute = useCallback(() => {
    setIsComputing(true);
    if (computeTimeoutRef.current !== null) window.clearTimeout(computeTimeoutRef.current);
    // Deferred, even at delayMs = 0: without this, "Computing…" and the result below would commit
    // to the DOM in the same paint, and the browser would never actually show the pending state.
    computeTimeoutRef.current = window.setTimeout(() => {
      const next = runCompute(config);
      setResult(next);
      setResultConfig(config);
      setIsComputing(false);
      computeTimeoutRef.current = null;
    }, delayMs);
  }, [config, runCompute, delayMs]);

  const stale = result !== null && resultConfig !== null && isStale(resultConfig, config);

  return { result, resultConfig, isComputing, compute, stale };
}
