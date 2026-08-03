import { seededRng, type Rng } from './random';

/**
 * A genuinely-evaluated multilayer perceptron, small enough to visualise neuron by neuron.
 * Weights are fixed and seeded rather than trained: the point of the DQN lab is to show how
 * a state vector actually propagates to Q-values, so every number drawn is a real
 * activation from a real matrix multiply.
 */

export interface Dense {
  /** weights[out][in] */
  weights: number[][];
  bias: number[];
}

export interface Mlp {
  layers: Dense[];
  sizes: number[];
}

/** He-ish initialisation, scaled by fan-in so activations stay in a legible range. */
function denseLayer(inputs: number, outputs: number, rng: Rng): Dense {
  const scale = Math.sqrt(2 / inputs);
  return {
    weights: Array.from({ length: outputs }, () =>
      Array.from({ length: inputs }, () => (rng() * 2 - 1) * scale)
    ),
    bias: Array.from({ length: outputs }, () => (rng() * 2 - 1) * 0.1),
  };
}

export function createMlp(sizes: number[], seed: number): Mlp {
  const rng = seededRng(seed);
  const layers: Dense[] = [];
  for (let i = 0; i < sizes.length - 1; i++) {
    layers.push(denseLayer(sizes[i], sizes[i + 1], rng));
  }
  return { layers, sizes };
}

function relu(x: number): number {
  return x > 0 ? x : 0;
}

/**
 * Runs the network and returns the activation of every layer, input included, so the
 * visualiser can label each neuron with its actual value.
 * Hidden layers use ReLU; the output layer is linear, as in DQN.
 */
export function forward(net: Mlp, input: readonly number[]): number[][] {
  const activations: number[][] = [[...input]];
  let current = [...input];

  net.layers.forEach((layer, li) => {
    const isOutput = li === net.layers.length - 1;
    const next = layer.weights.map((row, o) => {
      let sum = layer.bias[o];
      for (let i = 0; i < row.length; i++) sum += row[i] * current[i];
      return isOutput ? sum : relu(sum);
    });
    activations.push(next);
    current = next;
  });

  return activations;
}
