import { describe, expect, it } from 'vitest';
import { SeededRNG } from '../src/engine/random/prng.ts';
import {
  bernoulli,
  categorical,
  markovStep,
  normal,
  poisson,
} from '../src/engine/random/distributions.ts';

describe('SeededRNG ve İstatistiksel Dağılımlar', () => {
  it('Aynı seed ile birebir aynı sayı dizisini üretir', () => {
    const rng1 = new SeededRNG(42);
    const rng2 = new SeededRNG(42);

    const seq1 = Array.from({ length: 20 }, () => rng1.next());
    const seq2 = Array.from({ length: 20 }, () => rng2.next());

    expect(seq1).toEqual(seq2);
  });

  it('Farklı seed değerleri farklı diziler üretir', () => {
    const rng1 = new SeededRNG(42);
    const rng2 = new SeededRNG(43);

    expect(rng1.next()).not.toBe(rng2.next());
  });

  it('Bernoulli, Poisson, Normal, Categorical ve Markov dağılımları beklenen sınırlar içinde çalışır', () => {
    const rng = new SeededRNG(12345);
    expect(typeof bernoulli(rng, 0.5)).toBe('boolean');
    expect(poisson(rng, 2.0)).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(normal(rng, 0, 1))).toBe(true);

    const picked = categorical(rng, [
      { value: 'a', weight: 1 },
      { value: 'b', weight: 3 },
    ]);
    expect(['a', 'b']).toContain(picked);

    const nextState = markovStep<'istikrar' | 'enflasyonist'>(rng, 'istikrar', {
      istikrar: { istikrar: 0.8, enflasyonist: 0.2 },
      enflasyonist: { istikrar: 0.3, enflasyonist: 0.7 },
    });
    expect(['istikrar', 'enflasyonist']).toContain(nextState);
  });
});
