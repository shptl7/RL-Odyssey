import { gauss, type Rng } from './random';

/**
 * Linear function approximation on x ∈ [0,1]: v̂(x,w) = wᵀφ(x), fitted by SGD.
 * Pure so the SGD step can be unit-tested and run inside a state updater.
 */

export type BasisType = 'polynomial' | 'fourier' | 'rbf';

/** The target the approximator is chasing. */
export function trueFn(x: number): number {
  return (
    Math.sin(2 * Math.PI * x) * 0.5 +
    Math.sin(4 * Math.PI * x) * 0.3 +
    0.1 * Math.cos(6 * Math.PI * x)
  );
}

function polynomialBasis(x: number, degree: number): number[] {
  const features: number[] = [];
  for (let d = 0; d <= degree; d++) features.push(Math.pow(x, d));
  return features;
}

function fourierBasis(x: number, terms: number): number[] {
  const features: number[] = [1];
  for (let k = 1; k <= terms; k++) {
    features.push(Math.cos(2 * Math.PI * k * x));
    features.push(Math.sin(2 * Math.PI * k * x));
  }
  return features;
}

function rbfBasis(x: number, centers: number, width: number): number[] {
  const features: number[] = [1];
  for (let i = 0; i < centers; i++) {
    // Guard the single-centre case so the spacing never divides by zero.
    const center = centers === 1 ? 0.5 : i / (centers - 1);
    const dist = x - center;
    features.push(Math.exp((-dist * dist) / (2 * width * width)));
  }
  return features;
}

export function rbfCenters(complexity: number): number {
  return complexity + 3;
}

/**
 * RBF width tracks the centre spacing, so changing complexity doesn't silently change how
 * well the bumps tile the input range.
 */
export function rbfWidth(complexity: number): number {
  const centers = rbfCenters(complexity);
  return centers > 1 ? 0.6 / (centers - 1) : 0.3;
}

export function getFeatures(x: number, basis: BasisType, complexity: number): number[] {
  switch (basis) {
    case 'polynomial':
      return polynomialBasis(x, complexity);
    case 'fourier':
      return fourierBasis(x, complexity);
    case 'rbf':
      return rbfBasis(x, rbfCenters(complexity), rbfWidth(complexity));
  }
}

export function featureCount(basis: BasisType, complexity: number): number {
  return getFeatures(0.5, basis, complexity).length;
}

export function predict(
  x: number,
  weights: readonly number[],
  basis: BasisType,
  complexity: number
): number {
  const features = getFeatures(x, basis, complexity);
  let sum = 0;
  const n = Math.min(features.length, weights.length);
  for (let i = 0; i < n; i++) sum += weights[i] * features[i];
  return sum;
}

export function initWeights(
  basis: BasisType,
  complexity: number,
  rng: Rng = Math.random
): number[] {
  return Array.from({ length: featureCount(basis, complexity) }, () => (rng() - 0.5) * 0.1);
}

export interface Sample {
  x: number;
  y: number;
}

export function drawSample(rng: Rng = Math.random, noise = 0.1): Sample {
  const x = rng();
  return { x, y: trueFn(x) + gauss(rng) * noise };
}

/**
 * One semi-gradient SGD step: w ← w + α(y − v̂(x,w))∇_w v̂(x,w), where the gradient of a
 * linear approximator is just the feature vector.
 */
export function sgdStep(
  weights: readonly number[],
  sample: Sample,
  basis: BasisType,
  complexity: number,
  alpha: number
): number[] {
  const features = getFeatures(sample.x, basis, complexity);
  const error = sample.y - predict(sample.x, weights, basis, complexity);
  const next = [...weights];
  const n = Math.min(features.length, next.length);
  for (let i = 0; i < n; i++) next[i] += alpha * error * features[i];
  return next;
}

export function meanSquaredError(
  weights: readonly number[],
  samples: readonly Sample[],
  basis: BasisType,
  complexity: number
): number {
  if (samples.length === 0) return 0;
  let total = 0;
  for (const s of samples) {
    const diff = s.y - predict(s.x, weights, basis, complexity);
    total += diff * diff;
  }
  return total / samples.length;
}

/** True error against the target function on a fixed grid, independent of sampling luck. */
export function gridError(
  weights: readonly number[],
  basis: BasisType,
  complexity: number,
  points = 101
): number {
  let total = 0;
  for (let i = 0; i < points; i++) {
    const x = i / (points - 1);
    const diff = trueFn(x) - predict(x, weights, basis, complexity);
    total += diff * diff;
  }
  return total / points;
}

/**
 * Whether the fit has actually blown up, as opposed to merely being bad.
 *
 * Deliberately strict. Tempting alternatives don't work: thresholding the *current* grid error
 * or peak prediction latches onto transients — a polynomial basis at a large step size spikes
 * to a grid error of ~1.6e3 early on and then settles to a legitimate (if poor) 0.8, which is
 * a *higher* peak than a genuinely broken Fourier run ever reaches. Since a bad-but-finite fit
 * is already legible from the "True error" readout and a curve that visibly leaves the frame,
 * this flag is reserved for runs that have gone non-finite.
 */
export function hasDiverged(weights: readonly number[]): boolean {
  return weights.some(w => !Number.isFinite(w) || Math.abs(w) > 1e4);
}
