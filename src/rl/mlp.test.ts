import { describe, expect, it } from 'vitest';
import { createMlp, forward } from './mlp';

const SIZES = [4, 8, 8, 4];

describe('createMlp', () => {
  it('builds one dense layer per gap in the size list, with correct shapes', () => {
    const net = createMlp(SIZES, 1);
    expect(net.layers).toHaveLength(SIZES.length - 1);

    net.layers.forEach((layer, i) => {
      expect(layer.weights).toHaveLength(SIZES[i + 1]);
      expect(layer.bias).toHaveLength(SIZES[i + 1]);
      for (const row of layer.weights) {
        expect(row).toHaveLength(SIZES[i]);
      }
    });
  });

  it('is reproducible for a given seed and different across seeds', () => {
    expect(createMlp(SIZES, 7)).toEqual(createMlp(SIZES, 7));
    expect(createMlp(SIZES, 7)).not.toEqual(createMlp(SIZES, 8));
  });

  it('produces finite weights of a sane magnitude', () => {
    const net = createMlp(SIZES, 42);
    for (const layer of net.layers) {
      for (const w of layer.weights.flat()) {
        expect(Number.isFinite(w)).toBe(true);
        expect(Math.abs(w)).toBeLessThan(2);
      }
    }
  });
});

describe('forward', () => {
  const net = createMlp(SIZES, 20240517);

  it('returns an activation array per layer, input included', () => {
    const acts = forward(net, [0.1, -0.2, 0.3, 0.4]);
    expect(acts).toHaveLength(SIZES.length);
    acts.forEach((layer, i) => expect(layer).toHaveLength(SIZES[i]));
  });

  it('echoes the input as the first activation layer', () => {
    const input = [0.1, -0.2, 0.3, 0.4];
    expect(forward(net, input)[0]).toEqual(input);
  });

  it('applies ReLU to the hidden layers (never negative)', () => {
    const acts = forward(net, [0.9, -0.9, 0.5, -0.5]);
    for (const layer of acts.slice(1, -1)) {
      for (const v of layer) expect(v).toBeGreaterThanOrEqual(0);
    }
  });

  it('leaves the output layer linear, so Q-values may be negative', () => {
    // Scan a few inputs; a linear head should produce negatives somewhere.
    const anyNegative = [0.9, -0.9, 0.4, 0, -0.3].some(v => {
      const out = forward(net, [v, v, v, v]);
      return out[out.length - 1].some(q => q < 0);
    });
    expect(anyNegative).toBe(true);
  });

  it('is deterministic and side-effect free', () => {
    const input = [0.2, 0.3, -0.4, 0.1];
    const before = JSON.stringify(net);
    expect(forward(net, input)).toEqual(forward(net, input));
    expect(JSON.stringify(net)).toBe(before);
  });

  it('responds to its input — different states give different Q-values', () => {
    const a = forward(net, [0.2, 0, 0, 0]).at(-1)!;
    const b = forward(net, [0.9, 0, 0, 0]).at(-1)!;
    expect(a).not.toEqual(b);
  });

  it('computes the output layer as a genuine weighted sum', () => {
    const input = [0.3, -0.1, 0.5, 0.2];
    const acts = forward(net, input);
    const lastHidden = acts[acts.length - 2];
    const outLayer = net.layers[net.layers.length - 1];

    const expected = outLayer.weights.map((row, o) => {
      let sum = outLayer.bias[o];
      for (let i = 0; i < row.length; i++) sum += row[i] * lastHidden[i];
      return sum;
    });

    expect(acts[acts.length - 1]).toEqual(expected);
  });

  it('produces four distinct Q-values for a typical input', () => {
    const q = forward(net, [0.2, -0.1, 0.05, 0.3]).at(-1)!;
    expect(new Set(q).size).toBe(4);
  });
});
