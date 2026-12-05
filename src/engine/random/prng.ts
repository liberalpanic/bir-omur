/**
 * Seed destekli Deterministik Rastgele Sayı Üreteci (Mulberry32).
 * Aynı seed ve aynı çağrı sırası ile her zaman birebir aynı sonuçları üretir.
 */
export class SeededRNG {
  private state: number;

  constructor(seed: number) {
    // 32-bit unsigned integer başlangıç durumu
    this.state = seed >>> 0;
    if (this.state === 0) {
      this.state = 0x6d2b79f5;
    }
  }

  /** Mevcut iç durumu dışa aktarır (kayıt/devam için). */
  public getState(): number {
    return this.state >>> 0;
  }

  /** Kaydedilmiş iç durumu geri yükler. */
  public setState(state: number): void {
    this.state = state >>> 0;
  }

  /** [0, 1) aralığında uniform rastgele sayı üretir. */
  public next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** [min, max] aralığında tam sayı üretir (sınırlar dahil). */
  public intRange(min: number, max: number): number {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    return Math.floor(this.next() * (hi - lo + 1)) + lo;
  }

  /** [min, max) aralığında ondalıklı sayı üretir. */
  public floatRange(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** Diziden eşit olasılıkla bir eleman seçer. */
  public pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Boş diziden eleman seçilemez.');
    }
    const idx = Math.floor(this.next() * items.length);
    const item = items[idx];
    if (item === undefined) {
      throw new Error('Dizi indeksi geçersiz.');
    }
    return item;
  }
}
