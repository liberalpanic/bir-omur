import { describe, expect, it } from 'vitest';
import { toKurus, fromKurus } from '../src/engine/finance/money.ts';
import {
  adjustForInflation,
  calculateDTI,
  calculateMonthlyLoanPayment,
  calculateNetCashFlow,
  calculateNetWorth,
  compoundFutureValue,
  fisherRealReturn,
  generateAmortizationSchedule,
  stepLoanAmortization,
} from '../src/engine/finance/math.ts';
import {
  calculateCardMinimumPayment,
  calculateCreditUtilization,
  processCreditCardPayment,
} from '../src/engine/finance/creditCard.ts';
import {
  calculateCreditScore,
  calculateDefaultProbability,
} from '../src/engine/credit/creditScore.ts';
import type { CreditCard, FinancialState, Loan } from '../src/types/index.ts';

describe('Finansal Matematik Motoru', () => {
  it('100.000 TL kredi, aylık %3 faiz ve 12 ay vade için taksit formülüyle uyuşur', () => {
    const principal = toKurus(100_000);
    const rate = 0.03;
    const term = 12;

    const pmtKurus = calculateMonthlyLoanPayment(principal, rate, term);
    // Matematiksel formül: 100000 * 0.03 / (1 - 1.03^-12) = 10046.2085... TL
    expect(fromKurus(pmtKurus)).toBeCloseTo(10046.21, 2);
  });

  it('Amortisman tablosu 12 ay sonunda kalan anaparayı sıfırlar ve negatif bakiye üretmez', () => {
    const principal = toKurus(100_000);
    const schedule = generateAmortizationSchedule(principal, 0.03, 12);

    expect(schedule).toHaveLength(12);
    let totalPrincipalPaid = 0;
    for (const row of schedule) {
      expect(row.remainingPrincipalKurus).toBeGreaterThanOrEqual(0);
      expect(row.interestKurus).toBeGreaterThanOrEqual(0);
      totalPrincipalPaid += row.principalPaidKurus;
    }
    expect(totalPrincipalPaid).toBe(principal);
    expect(schedule[11]?.remainingPrincipalKurus).toBe(0);
    expect(schedule[11]?.remainingMonths).toBe(0);
  });

  it('Ekstra anapara ödemesi borç bakiyesini düşürür ve negatif yapmaz', () => {
    const loan: Loan = {
      id: 'l1',
      name: 'İhtiyaç Kredisi',
      principalKurus: toKurus(10_000),
      remainingPrincipalKurus: toKurus(5_000),
      monthlyInterestRate: 0.03,
      termMonths: 12,
      remainingMonths: 6,
      monthlyPaymentKurus: calculateMonthlyLoanPayment(toKurus(10_000), 0.03, 12),
      missedPayments: 0,
    };

    const step = stepLoanAmortization(loan, toKurus(50_000));
    expect(step.remainingPrincipalKurus).toBe(0);
    expect(step.remainingMonths).toBe(0);
  });

  it('Bileşik getiri FV = PV * (1 + i)^n formülünü doğru hesaplar', () => {
    const pv = toKurus(10_000);
    const fv = compoundFutureValue(pv, 0.04, 3);
    // 10000 * 1.04^3 = 11248.64 TL
    expect(fromKurus(fv)).toBeCloseTo(11248.64, 2);
  });

  it('Fisher denklemi ile reel getiri doğru hesaplanır', () => {
    // Nominal %50, enflasyon %40 -> (1.5 / 1.4) - 1 = 0.071428...
    const real = fisherRealReturn(0.5, 0.4);
    expect(real).toBeCloseTo(1.5 / 1.4 - 1, 6);
  });

  it('Enflasyon düzeltmesi nominal değeri endekse böler', () => {
    const nominal = toKurus(20_000);
    const real = adjustForInflation(nominal, 1.25);
    expect(real).toBe(toKurus(16_000));
  });

  it('Nakit akışı ve net varlık hesaplamaları tutarlıdır', () => {
    const cf = calculateNetCashFlow(toKurus(45_000), toKurus(32_500));
    expect(cf).toBe(toKurus(12_500));

    const nw = calculateNetWorth(toKurus(50_000), toKurus(100_000), toKurus(40_000));
    expect(nw).toBe(toKurus(110_000));
  });

  it('DTI ve kredi kartı kullanım oranı doğru hesaplanır', () => {
    const dti = calculateDTI(toKurus(15_000), toKurus(50_000));
    expect(dti).toBeCloseTo(0.3, 4);

    const card: CreditCard = {
      hasCard: true,
      limitKurus: toKurus(40_000),
      balanceKurus: toKurus(10_000),
      monthlyInterestRate: 0.0425,
      lateInterestRate: 0.0455,
      minPaymentRatio: 0.2,
      consecutiveMinOrMissed: 0,
      isDelinquent: false,
    };

    expect(calculateCreditUtilization(card)).toBeCloseTo(0.25, 4);
    expect(calculateCardMinimumPayment(card)).toBe(toKurus(2_000));
  });

  it('Kredi kartı tam ödemede faiz işletmez, asgari ödemede akdi faiz işletir', () => {
    const card: CreditCard = {
      hasCard: true,
      limitKurus: toKurus(40_000),
      balanceKurus: toKurus(10_000),
      monthlyInterestRate: 0.04,
      lateInterestRate: 0.045,
      minPaymentRatio: 0.2,
      consecutiveMinOrMissed: 0,
      isDelinquent: false,
    };

    const fullPay = processCreditCardPayment(card, toKurus(10_000));
    expect(fullPay.interestChargedKurus).toBe(0);
    expect(fullPay.newBalanceKurus).toBe(0);
    expect(fullPay.isMinPaid).toBe(true);

    const minPay = processCreditCardPayment(card, toKurus(2_000));
    expect(minPay.isMinPaid).toBe(true);
    // Kalan 8000 TL * %4 = 320 TL faiz
    expect(minPay.interestChargedKurus).toBe(toKurus(320));
    expect(minPay.newBalanceKurus).toBe(toKurus(8_320));
  });

  it('Kredi skoru 1-1900 sınırları içinde kalır ve PD [0,1] aralığındadır', () => {
    const healthyState: FinancialState = {
      cashKurus: toKurus(100_000),
      monthlyNetSalaryKurus: toKurus(50_000),
      monthlySideIncomeKurus: 0,
      monthlyRentIncomeKurus: 0,
      baseMonthlyExpensesKurus: toKurus(25_000),
      rentKurus: toKurus(12_000),
      loans: [],
      creditCard: {
        hasCard: true,
        limitKurus: toKurus(50_000),
        balanceKurus: toKurus(2_000),
        monthlyInterestRate: 0.0425,
        lateInterestRate: 0.0455,
        minPaymentRatio: 0.2,
        consecutiveMinOrMissed: 0,
        isDelinquent: false,
      },
      investments: { mevduatKurus: toKurus(50_000), hisseKurus: 0, altinDovizKurus: 0 },
      creditScore: 1500,
      paymentHistoryScore: 95,
      newCreditOpeningsLast12M: 0,
      consecutiveNegativeCashMonths: 0,
      totalIncomeKurus: 0,
      totalExpenseKurus: 0,
      totalInterestPaidKurus: 0,
      totalSavedKurus: 0,
      initialNetWorthKurus: toKurus(148_000),
      initialDebtKurus: toKurus(2_000),
      initialCreditScore: 1500,
    };

    const score = calculateCreditScore(healthyState);
    expect(score).toBeGreaterThanOrEqual(1);
    expect(score).toBeLessThanOrEqual(1900);
    expect(score).toBeGreaterThan(1400);

    const pd = calculateDefaultProbability(healthyState);
    expect(pd).toBeGreaterThanOrEqual(0);
    expect(pd).toBeLessThanOrEqual(1);
    expect(pd).toBeLessThan(0.1);
  });
});
