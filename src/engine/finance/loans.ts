import type { Kurus, LifeLogEntry, Loan, LoanQuote, SimulationState } from '../../types/index.ts';
import { calculateCreditScore } from '../credit/creditScore.ts';
import { calculateDTI, calculateMonthlyLoanPayment, estimateGrossFromNet } from './math.ts';
import { formatTRY, roundKurus, toKurus } from './money.ts';

const MAX_ACTIVE_LOANS = 3;
const MIN_CREDIT_SCORE_FOR_LOAN = 650;

/**
 * Karakterin mevcut kredi skoru, gelir düzeyi ve makro faiz ortamına göre
 * ihtiyaç kredisi teklifi (uygunluk, üst limit, aylık faiz ve taksit) hesaplar.
 */
export function quoteConsumerLoan(
  state: SimulationState,
  requestedPrincipalKurus: Kurus,
  termMonths: number
): LoanQuote {
  const { finance, economy } = state;
  const clampedTerm = Math.max(3, Math.min(36, Math.round(termMonths)));
  const reqKurus = Math.max(toKurus(5000), roundKurus(requestedPrincipalKurus));

  // Kredi skoruna göre faiz makası ve üst limit çarpanı
  let rateSpread = 0;
  let incomeMult = 3.0;
  let floorMaxTL = 35_000;

  if (finance.creditScore >= 1500) {
    rateSpread = -0.004;
    incomeMult = 5.0;
    floorMaxTL = 75_000;
  } else if (finance.creditScore >= 1150) {
    rateSpread = 0;
    incomeMult = 3.5;
    floorMaxTL = 50_000;
  } else if (finance.creditScore >= 850) {
    rateSpread = 0.006;
    incomeMult = 2.2;
    floorMaxTL = 30_000;
  } else {
    rateSpread = 0.012;
    incomeMult = 1.5;
    floorMaxTL = 20_000;
  }

  const monthlyInterestRate = Math.max(0.018, economy.monthlyConsumerLoanRate + rateSpread);
  const monthlyIncome =
    finance.monthlyNetSalaryKurus + finance.monthlySideIncomeKurus + finance.monthlyRentIncomeKurus;
  const maxPrincipalKurus = roundKurus(
    Math.max(toKurus(floorMaxTL), Math.min(toKurus(300_000), monthlyIncome * incomeMult))
  );

  const monthlyPaymentKurus = calculateMonthlyLoanPayment(reqKurus, monthlyInterestRate, clampedTerm);
  const totalRepaymentKurus = monthlyPaymentKurus * clampedTerm;
  const totalInterestKurus = Math.max(0, totalRepaymentKurus - reqKurus);

  if (state.outcome.status !== 'playing') {
    return {
      eligible: false,
      rejectionReason: 'Oyun sona erdiği için yeni kredi çekilemez.',
      maxPrincipalKurus,
      monthlyInterestRate,
      requestedPrincipalKurus: reqKurus,
      termMonths: clampedTerm,
      monthlyPaymentKurus,
      totalRepaymentKurus,
      totalInterestKurus,
    };
  }

  if (finance.loans.length >= MAX_ACTIVE_LOANS) {
    return {
      eligible: false,
      rejectionReason: `Aynı anda en fazla ${MAX_ACTIVE_LOANS} aktif kredin olabilir. Önce mevcut kredilerden birini kapatmalısın.`,
      maxPrincipalKurus,
      monthlyInterestRate,
      requestedPrincipalKurus: reqKurus,
      termMonths: clampedTerm,
      monthlyPaymentKurus,
      totalRepaymentKurus,
      totalInterestKurus,
    };
  }

  if (finance.creditScore < MIN_CREDIT_SCORE_FOR_LOAN) {
    return {
      eligible: false,
      rejectionReason: `Kredi skorun (${finance.creditScore}) banka alt sınırı olan ${MIN_CREDIT_SCORE_FOR_LOAN} puanın altında.`,
      maxPrincipalKurus: 0,
      monthlyInterestRate,
      requestedPrincipalKurus: reqKurus,
      termMonths: clampedTerm,
      monthlyPaymentKurus,
      totalRepaymentKurus,
      totalInterestKurus,
    };
  }

  if (reqKurus > maxPrincipalKurus) {
    return {
      eligible: false,
      rejectionReason: `Talep edilen tutar üst limitin olan ${formatTRY(maxPrincipalKurus)} tutarını aşıyor.`,
      maxPrincipalKurus,
      monthlyInterestRate,
      requestedPrincipalKurus: reqKurus,
      termMonths: clampedTerm,
      monthlyPaymentKurus,
      totalRepaymentKurus,
      totalInterestKurus,
    };
  }

  // DTI kontrolü (25.000 TL altındaki acil likidite kredileri hariç)
  const existingDebtPayments =
    finance.loans.reduce((s, l) => s + l.monthlyPaymentKurus, 0) +
    roundKurus(finance.creditCard.balanceKurus * finance.creditCard.minPaymentRatio);
  const gross = estimateGrossFromNet(monthlyIncome);
  const projectedDti = calculateDTI(existingDebtPayments + monthlyPaymentKurus, gross);

  if (gross > 0 && projectedDti > 0.75 && reqKurus > toKurus(25_000)) {
    return {
      eligible: false,
      rejectionReason: `Yeni taksit ile borç/gelir oranın (DTI) %${Math.round(projectedDti * 100)} seviyesine çıkıyor. Daha düşük tutar veya daha uzun vade seç.`,
      maxPrincipalKurus,
      monthlyInterestRate,
      requestedPrincipalKurus: reqKurus,
      termMonths: clampedTerm,
      monthlyPaymentKurus,
      totalRepaymentKurus,
      totalInterestKurus,
    };
  }

  return {
    eligible: true,
    maxPrincipalKurus,
    monthlyInterestRate,
    requestedPrincipalKurus: reqKurus,
    termMonths: clampedTerm,
    monthlyPaymentKurus,
    totalRepaymentKurus,
    totalInterestKurus,
  };
}

/**
 * İhtiyaç kredisini onaylar ve simülasyon durumuna uygular.
 * Muhasebe kuralı: Kredi anaparası nakde eklenir ancak kazanılmış gelir (totalIncomeKurus) sayılmaz;
 * borç olarak loans dizisine işlenir.
 */
export function applyConsumerLoan(
  state: SimulationState,
  requestedPrincipalKurus: Kurus,
  termMonths: number,
  loanName = 'İhtiyaç Kredisi'
): SimulationState {
  const quote = quoteConsumerLoan(state, requestedPrincipalKurus, termMonths);
  if (!quote.eligible) {
    return state;
  }

  const prevScore = state.finance.creditScore;
  const newLoan: Loan = {
    id: `loan-${state.currentMonth}-${state.finance.loans.length + 1}`,
    name: loanName,
    principalKurus: quote.requestedPrincipalKurus,
    remainingPrincipalKurus: quote.requestedPrincipalKurus,
    monthlyInterestRate: quote.monthlyInterestRate,
    termMonths: quote.termMonths,
    remainingMonths: quote.termMonths,
    monthlyPaymentKurus: quote.monthlyPaymentKurus,
    missedPayments: 0,
  };

  const nextFinance = {
    ...state.finance,
    cashKurus: state.finance.cashKurus + quote.requestedPrincipalKurus,
    loans: [...state.finance.loans, newLoan],
    newCreditOpeningsLast12M: state.finance.newCreditOpeningsLast12M + 1,
  };
  nextFinance.creditScore = calculateCreditScore(nextFinance);
  const scoreDelta = nextFinance.creditScore - prevScore;

  const logEntry: LifeLogEntry = {
    id: `log-loan-${state.currentMonth}-${Date.now()}-${nextFinance.loans.length}`,
    monthIndex: state.currentMonth,
    ageYears: state.character.ageYears,
    ageMonths: state.character.ageMonths,
    category: 'kredi',
    title: `${loanName} Çekildi (${formatTRY(quote.requestedPrincipalKurus)})`,
    detail: `${quote.termMonths} ay vade, aylık %${(quote.monthlyInterestRate * 100).toFixed(2)} faiz ile ${formatTRY(quote.monthlyPaymentKurus)}/ay taksitli kredi hesabına aktarıldı.`,
    tone: 'warn',
    cashDeltaKurus: quote.requestedPrincipalKurus,
    scoreDelta,
  };

  return {
    ...state,
    finance: nextFinance,
    lifeLog: [logEntry, ...(state.lifeLog ?? [])].slice(0, 120),
    updatedAtIso: new Date().toISOString(),
  };
}
