import type { CreditCard, Kurus } from '../../types/index.ts';
import { roundKurus } from './money.ts';

/**
 * Kredi kartı kullanım oranı:
 * Credit Utilization Ratio = Kart Borcu / Kart Limiti
 */
export function calculateCreditUtilization(card: CreditCard): number {
  if (!card.hasCard || card.limitKurus <= 0) return 0;
  return Math.max(0, card.balanceKurus / card.limitKurus);
}

/**
 * Kredi kartı asgari ödeme tutarı:
 * Dönem borcunun asgari ödeme oranı kadarı (borçtan fazla olamaz).
 */
export function calculateCardMinimumPayment(card: CreditCard): Kurus {
  if (!card.hasCard || card.balanceKurus <= 0) return 0;
  return Math.min(card.balanceKurus, roundKurus(card.balanceKurus * card.minPaymentRatio));
}

export interface CreditCardCycleResult {
  paidKurus: Kurus;
  interestChargedKurus: Kurus;
  newBalanceKurus: Kurus;
  isMinPaid: boolean;
  isDelinquent: boolean;
  consecutiveMinOrMissed: number;
}

/**
 * Kredi kartı aylık hesap kesim ve ödeme işlemi.
 * Muhasebe ayrımı: Kart harcaması dönem içinde bakiyeye eklenir, nakit çıkışı yalnızca
 * kart borcu ödemesi yapıldığında gerçekleşir.
 * - Tam ödeme yapılırsa faiz işlemez.
 * - Asgari ödeme veya üzeri (ancak tam değil) ödenirse kalan bakiyeye akdi faiz işler.
 * - Asgariden az ödenirse ödenmeyen asgari kısma gecikme faizi, kalan anaparaya akdi faiz işler.
 */
export function processCreditCardPayment(
  card: CreditCard,
  paymentAmountKurus: Kurus
): CreditCardCycleResult {
  if (!card.hasCard || card.balanceKurus <= 0) {
    return {
      paidKurus: 0,
      interestChargedKurus: 0,
      newBalanceKurus: 0,
      isMinPaid: true,
      isDelinquent: false,
      consecutiveMinOrMissed: 0,
    };
  }

  const minPayment = calculateCardMinimumPayment(card);
  const actualPayment = Math.min(card.balanceKurus, Math.max(0, roundKurus(paymentAmountKurus)));
  const remainingAfterPayment = Math.max(0, card.balanceKurus - actualPayment);

  if (remainingAfterPayment === 0) {
    return {
      paidKurus: actualPayment,
      interestChargedKurus: 0,
      newBalanceKurus: 0,
      isMinPaid: true,
      isDelinquent: false,
      consecutiveMinOrMissed: 0,
    };
  }

  const isMinPaid = actualPayment >= minPayment;
  let interestChargedKurus = 0;

  if (isMinPaid) {
    // Kalan bakiye üzerine akdi faiz
    interestChargedKurus = roundKurus(remainingAfterPayment * card.monthlyInterestRate);
  } else {
    // Ödenmeyen asgari kısım için gecikme faizi + kalan kısım için akdi faiz
    const unpaidMin = Math.max(0, minPayment - actualPayment);
    const regularRemaining = Math.max(0, remainingAfterPayment - unpaidMin);
    const lateInterest = roundKurus(unpaidMin * card.lateInterestRate);
    const regularInterest = roundKurus(regularRemaining * card.monthlyInterestRate);
    interestChargedKurus = lateInterest + regularInterest;
  }

  const newBalanceKurus = Math.max(0, remainingAfterPayment + interestChargedKurus);
  const consecutiveMinOrMissed = isMinPaid ? 0 : card.consecutiveMinOrMissed + 1;
  const isDelinquent = consecutiveMinOrMissed >= 2;

  return {
    paidKurus: actualPayment,
    interestChargedKurus,
    newBalanceKurus,
    isMinPaid,
    isDelinquent,
    consecutiveMinOrMissed,
  };
}
