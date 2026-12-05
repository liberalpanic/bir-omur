import type { Kurus } from '../../types/index.ts';

/**
 * TL tutarını kuruş cinsinden tam sayıya çevirir.
 * Örn: 125.45 TL -> 12545 kuruş.
 */
export function toKurus(tl: number): Kurus {
  return Math.round(tl * 100);
}

/**
 * Kuruş tutarını TL'ye çevirir.
 */
export function fromKurus(kurus: Kurus): number {
  return kurus / 100;
}

/**
 * Kayan nokta ara hesaplama sonucunu en yakın kuruşa yuvarlar.
 */
export function roundKurus(value: number): Kurus {
  return Math.round(value);
}

/**
 * Kuruş değerini Türkçe para formatında okunabilir metne çevirir.
 */
export function formatTRY(kurus: Kurus, showDecimals = false): string {
  const tl = fromKurus(kurus);
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(tl);
}
