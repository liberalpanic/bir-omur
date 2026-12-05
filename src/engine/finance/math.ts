import type { Kurus, Loan } from '../../types/index.ts';
import { roundKurus } from './money.ts';

/**
 * Bileşik getiri formülü: FV = PV * (1 + i)^n
 * Amaç: Tasarruf ve yatırımların n dönem sonundaki nominal gelecek değerini hesaplamak.
 */
export function compoundFutureValue(
  presentValueKurus: Kurus,
  periodicRate: number,
  periods: number
): Kurus {
  if (periods <= 0) return roundKurus(presentValueKurus);
  return roundKurus(presentValueKurus * Math.pow(1 + periodicRate, periods));
}

/**
 * Fisher denklemi ile reel getiri: r_reel = (1 + r_nominal) / (1 + enflasyon) - 1
 * Amaç: Enflasyonun satın alma gücü üzerindeki etkisini arındırarak gerçek getiriyi ölçmek.
 */
export function fisherRealReturn(nominalRate: number, inflationRate: number): number {
  if (1 + inflationRate <= 0) {
    return nominalRate;
  }
  return (1 + nominalRate) / (1 + inflationRate) - 1;
}

/**
 * Enflasyon düzeltmesi: Nominal tutarı kümülatif enflasyon endeksine bölerek bugünkü reel değerini bulur.
 */
export function adjustForInflation(
  nominalKurus: Kurus,
  cumulativeInflationIndex: number
): Kurus {
  if (cumulativeInflationIndex <= 0) return roundKurus(nominalKurus);
  return roundKurus(nominalKurus / cumulativeInflationIndex);
}

/**
 * Kredi aylık sabit taksit formülü (Anüite):
 * PMT = P * i / [1 - (1 + i)^(-n)]
 * Not: Bu model standart sabit taksitli amortisman kullanır; Türkiye'deki KKDF/BSMV vergileri
 * basitleştirilmiş olarak efektif faiz oranına dahil edilmiş kabul edilir.
 */
export function calculateMonthlyLoanPayment(
  principalKurus: Kurus,
  monthlyInterestRate: number,
  termMonths: number
): Kurus {
  if (principalKurus <= 0 || termMonths <= 0) return 0;
  if (monthlyInterestRate <= 0) {
    return roundKurus(principalKurus / termMonths);
  }
  const factor = 1 - Math.pow(1 + monthlyInterestRate, -termMonths);
  return roundKurus((principalKurus * monthlyInterestRate) / factor);
}

export interface AmortizationStepResult {
  paymentKurus: Kurus;
  interestKurus: Kurus;
  principalPaidKurus: Kurus;
  remainingPrincipalKurus: Kurus;
  remainingMonths: number;
}

/**
 * Kredi amortismanı tek aylık adım hesaplaması.
 * Kalan anapara üzerinden aylık faiz hesaplanır, taksitten düşülerek anapara ödemesi bulunur.
 * Borç bakiyesi hiçbir zaman negatif olamaz.
 */
export function stepLoanAmortization(
  loan: Loan,
  extraPrincipalPaymentKurus: Kurus = 0
): AmortizationStepResult {
  if (loan.remainingPrincipalKurus <= 0 || loan.remainingMonths <= 0) {
    return {
      paymentKurus: 0,
      interestKurus: 0,
      principalPaidKurus: 0,
      remainingPrincipalKurus: 0,
      remainingMonths: 0,
    };
  }

  const interestKurus = roundKurus(loan.remainingPrincipalKurus * loan.monthlyInterestRate);
  const scheduledPayment =
    loan.remainingMonths === 1
      ? loan.remainingPrincipalKurus + interestKurus
      : Math.min(loan.monthlyPaymentKurus, loan.remainingPrincipalKurus + interestKurus);

  const regularPrincipal = Math.max(0, scheduledPayment - interestKurus);
  const actualExtra = Math.min(
    Math.max(0, roundKurus(extraPrincipalPaymentKurus)),
    Math.max(0, loan.remainingPrincipalKurus - regularPrincipal)
  );

  const totalPrincipalPaid = Math.min(
    loan.remainingPrincipalKurus,
    regularPrincipal + actualExtra
  );
  const remainingPrincipalKurus = Math.max(0, loan.remainingPrincipalKurus - totalPrincipalPaid);
  const totalPayment = interestKurus + totalPrincipalPaid;

  return {
    paymentKurus: totalPayment,
    interestKurus,
    principalPaidKurus: totalPrincipalPaid,
    remainingPrincipalKurus,
    remainingMonths: remainingPrincipalKurus === 0 ? 0 : Math.max(0, loan.remainingMonths - 1),
  };
}

/**
 * Tam amortisman tablosu üretir (test ve doğrulama amaçlı).
 */
export function generateAmortizationSchedule(
  principalKurus: Kurus,
  monthlyInterestRate: number,
  termMonths: number
): AmortizationStepResult[] {
  const pmt = calculateMonthlyLoanPayment(principalKurus, monthlyInterestRate, termMonths);
  let currentLoan: Loan = {
    id: 'sim',
    name: 'Simülasyon Kredisi',
    principalKurus,
    remainingPrincipalKurus: principalKurus,
    monthlyInterestRate,
    termMonths,
    remainingMonths: termMonths,
    monthlyPaymentKurus: pmt,
    missedPayments: 0,
  };

  const schedule: AmortizationStepResult[] = [];
  while (currentLoan.remainingPrincipalKurus > 0 && currentLoan.remainingMonths > 0) {
    const step = stepLoanAmortization(currentLoan, 0);
    schedule.push(step);
    currentLoan = {
      ...currentLoan,
      remainingPrincipalKurus: step.remainingPrincipalKurus,
      remainingMonths: step.remainingMonths,
    };
  }
  return schedule;
}

/**
 * Net Nakit Akışı = Toplam Gelir - Toplam Gider
 */
export function calculateNetCashFlow(totalIncomeKurus: Kurus, totalExpenseKurus: Kurus): Kurus {
  return roundKurus(totalIncomeKurus - totalExpenseKurus);
}

/**
 * Net Varlık = Nakit + Yatırımlar - Toplam Borç (Krediler + Kredi Kartı Borcu)
 */
export function calculateNetWorth(
  cashKurus: Kurus,
  totalInvestmentsKurus: Kurus,
  totalDebtKurus: Kurus
): Kurus {
  return roundKurus(cashKurus + totalInvestmentsKurus - totalDebtKurus);
}

/**
 * Borç / Gelir Oranı (DTI): Aylık Borç Ödemeleri / Aylık Brüt Gelir.
 * Brüt gelir verilmezse net gelirden yaklaşık brüt tahmini (net / 0.78) yapılır.
 */
export function calculateDTI(
  monthlyDebtPaymentsKurus: Kurus,
  monthlyGrossIncomeKurus: Kurus
): number {
  if (monthlyGrossIncomeKurus <= 0) {
    return monthlyDebtPaymentsKurus > 0 ? 1 : 0;
  }
  return Math.max(0, monthlyDebtPaymentsKurus / monthlyGrossIncomeKurus);
}

/**
 * Net gelirden yaklaşık brüt gelir tahmini (varsayımsal %22 ortalama vergi+SGK kesintisi).
 */
export function estimateGrossFromNet(monthlyNetIncomeKurus: Kurus): Kurus {
  if (monthlyNetIncomeKurus <= 0) return 0;
  return roundKurus(monthlyNetIncomeKurus / 0.78);
}
