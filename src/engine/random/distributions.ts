import { SeededRNG } from './prng.ts';

/**
 * Bernoulli dağılımı: p olasılıkla true, (1-p) olasılıkla false döner.
 */
export function bernoulli(rng: SeededRNG, p: number): boolean {
  const clamped = Math.max(0, Math.min(1, p));
  return rng.next() < clamped;
}

/**
 * Poisson dağılımı (Knuth algoritması): beklenen olay sayısı lambda için tam sayı üretir.
 * Örn: Bir ayda gerçekleşen beklenmedik küçük masraf sayısı.
 */
export function poisson(rng: SeededRNG, lambda: number): number {
  if (lambda <= 0) return 0;
  const l = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rng.next();
  } while (p > l);
  return k - 1;
}

/**
 * Normal (Gauss) dağılımı (Box-Muller dönüşümü).
 */
export function normal(rng: SeededRNG, mean: number, stdDev: number): number {
  let u1 = rng.next();
  let u2 = rng.next();
  if (u1 < 1e-12) u1 = 1e-12;
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z0 * stdDev;
}

/**
 * Lognormal dağılım: X = exp(mu + sigma * Z).
 * Gelir, varlık getirisi veya sağa çarpık harcama şokları için kullanılır.
 */
export function lognormal(rng: SeededRNG, mu: number, sigma: number): number {
  return Math.exp(normal(rng, mu, sigma));
}

/**
 * Kategorik (Categorical) dağılım: Ağırlıklara göre bir seçenek seçer.
 */
export function categorical<T>(
  rng: SeededRNG,
  items: ReadonlyArray<{ value: T; weight: number }>
): T {
  if (items.length === 0) {
    throw new Error('Kategorik dağılım için en az bir öğe gereklidir.');
  }
  const totalWeight = items.reduce((acc, item) => acc + Math.max(0, item.weight), 0);
  if (totalWeight <= 0) {
    const first = items[0];
    if (!first) throw new Error('Öğe bulunamadı.');
    return first.value;
  }
  let threshold = rng.next() * totalWeight;
  for (const item of items) {
    const w = Math.max(0, item.weight);
    if (threshold < w) {
      return item.value;
    }
    threshold -= w;
  }
  const last = items[items.length - 1];
  if (!last) throw new Error('Öğe bulunamadı.');
  return last.value;
}

/**
 * Markov Zinciri adımı: Mevcut duruma ve geçiş olasılıkları matrisine göre bir sonraki durumu seçer.
 */
export function markovStep<S extends string>(
  rng: SeededRNG,
  currentState: S,
  transitionMatrix: Record<S, Record<S, number>>
): S {
  const row = transitionMatrix[currentState];
  const entries = (Object.entries(row) as Array<[S, number]>).map(([state, weight]) => ({
    value: state,
    weight,
  }));
  return categorical(rng, entries);
}
