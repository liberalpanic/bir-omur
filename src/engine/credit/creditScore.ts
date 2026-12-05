import type { FinancialState } from '../../types/index.ts';
import { calculateCreditUtilization } from '../finance/creditCard.ts';
import { calculateDTI, estimateGrossFromNet } from '../finance/math.ts';

/**
 * OYUN İÇİ KREDİ SKORU MODELİ (1 - 1900 aralığı)
 *
 * ÖNEMLİ NOT: Bu model Findeks'in gerçek algoritması değildir.
 * Kamuya açık Findeks bilgilendirmelerindeki 4 ana faktör ağırlığı başlangıç referansı
 * olarak alınmış, puan değişimleri oyun mekaniğine uygun şekilde modellenmiştir:
 * - Ödeme alışkanlıkları: %45
 * - Mevcut hesap ve borç durumu: %32
 * - Kredi kullanım yoğunluğu: %18
 * - Yeni kredili ürün açılışları: %5
 */
export function calculateCreditScore(finance: FinancialState): number {
  const totalLoanDebt = finance.loans.reduce((sum, l) => sum + l.remainingPrincipalKurus, 0);
  const totalDebt = totalLoanDebt + finance.creditCard.balanceKurus;
  const monthlyGross = estimateGrossFromNet(
    finance.monthlyNetSalaryKurus + finance.monthlySideIncomeKurus + finance.monthlyRentIncomeKurus
  );
  const monthlyDebtService =
    finance.loans.reduce((sum, l) => sum + l.monthlyPaymentKurus, 0) +
    Math.round(finance.creditCard.balanceKurus * 0.2);

  // 1. Ödeme Alışkanlıkları (%45) -> 0..1 normalize
  const paymentHabitFactor = Math.max(0, Math.min(1, finance.paymentHistoryScore / 100));

  // 2. Mevcut Hesap ve Borç Durumu (%32) -> DTI ve toplam borç/yıllık gelir oranına göre
  const dti = calculateDTI(monthlyDebtService, monthlyGross);
  const annualGross = Math.max(1, monthlyGross * 12);
  const debtToAnnualIncome = totalDebt / annualGross;
  const debtHealthFactor = Math.max(
    0,
    Math.min(1, 1 - 0.55 * Math.min(1.5, dti) - 0.25 * Math.min(2, debtToAnnualIncome))
  );

  // 3. Kredi Kullanım Yoğunluğu (%18) -> Kredi kartı kullanım oranı
  const utilization = calculateCreditUtilization(finance.creditCard);
  const utilizationFactor = finance.creditCard.hasCard
    ? Math.max(0, Math.min(1, 1 - Math.pow(Math.min(1.2, utilization), 1.3) * 0.85))
    : 0.65; // Kart yoksa nötr-orta seviye

  // 4. Yeni Kredili Ürün Açılışları (%5) -> Son 12 ayda açılan yeni kredi sayısı
  const newCreditFactor = Math.max(0, 1 - finance.newCreditOpeningsLast12M * 0.25);

  const weightedScore =
    0.45 * paymentHabitFactor +
    0.32 * debtHealthFactor +
    0.18 * utilizationFactor +
    0.05 * newCreditFactor;

  const rawScore = Math.round(1 + weightedScore * 1899);
  return Math.max(1, Math.min(1900, rawScore));
}

/**
 * İFLAS VE TEMERRÜT RİSKİ (Lojistik Regresyon Modeli)
 *
 * PD = 1 / (1 + e^(-z))
 * z = β0 + β1*DTI + β2*Utilization + β3*NegCashMonths + β4*MissedPayments + β5*CreditScoreNorm
 *
 * NOT: Katsayılar (β0..β5) gerçek banka verisi değil, simülasyon dengesi için belirlenmiş
 * varsayımsal katsayılardır.
 */
export function calculateDefaultProbability(finance: FinancialState): number {
  const monthlyGross = estimateGrossFromNet(
    finance.monthlyNetSalaryKurus + finance.monthlySideIncomeKurus + finance.monthlyRentIncomeKurus
  );
  const monthlyDebtService =
    finance.loans.reduce((sum, l) => sum + l.monthlyPaymentKurus, 0) +
    Math.round(finance.creditCard.balanceKurus * finance.creditCard.minPaymentRatio);

  const dti = calculateDTI(monthlyDebtService, monthlyGross);
  const utilization = calculateCreditUtilization(finance.creditCard);
  const negMonths = finance.consecutiveNegativeCashMonths;
  const missedCount =
    finance.loans.reduce((sum, l) => sum + l.missedPayments, 0) +
    finance.creditCard.consecutiveMinOrMissed;
  const creditScoreNorm = finance.creditScore / 1900;

  // Varsayımsal lojistik regresyon katsayıları
  const beta0 = -3.4; // Baz log-odds (düşük baz risk)
  const beta1 = 2.6; // DTI etkisi
  const beta2 = 1.4; // Kredi kartı kullanım oranı etkisi
  const beta3 = 0.85; // Ardışık negatif nakit akışı ayları
  const beta4 = 1.1; // Gecikmiş/ödenmemiş taksit sayısı
  const beta5 = -2.0; // Yüksek kredi skoru riski azaltır

  const z =
    beta0 +
    beta1 * Math.min(2.5, dti) +
    beta2 * Math.min(1.5, utilization) +
    beta3 * Math.min(6, negMonths) +
    beta4 * Math.min(5, missedCount) +
    beta5 * creditScoreNorm;

  const pd = 1 / (1 + Math.exp(-z));
  return Math.max(0, Math.min(1, pd));
}
