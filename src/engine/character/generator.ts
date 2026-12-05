import type {
  CharacterProfile,
  CityId,
  EducationLevel,
  FinancialState,
  GameMode,
  HousingStatus,
  Loan,
  MainGoal,
  MaritalStatus,
  OccupationId,
  RiskTolerance,
} from '../../types/index.ts';
import { ECONOMIC_SNAPSHOT, getCityConfig } from '../../data/economicSnapshot.ts';
import { calculateCreditScore } from '../credit/creditScore.ts';
import { calculateMonthlyLoanPayment, calculateNetWorth } from '../finance/math.ts';
import { roundKurus, toKurus } from '../finance/money.ts';
import { bernoulli, categorical, lognormal } from '../random/distributions.ts';
import { SeededRNG } from '../random/prng.ts';

const FIRST_NAMES = [
  'Deniz', 'Ege', 'Mert', 'Zeynep', 'Elif', 'Emre', 'Can', 'Selin',
  'Burak', 'Defne', 'Kerem', 'Aslı', 'Tolga', 'İrem', 'Arda', 'Ece',
];

const LAST_NAMES = [
  'Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız', 'Aydın', 'Öztürk',
  'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt',
];

interface OccupationTemplate {
  id: OccupationId;
  title: string;
  baseSalaryTL: number;
  minEducation: EducationLevel;
  weight: number;
}

const OCCUPATIONS: OccupationTemplate[] = [
  { id: 'ogrenci', title: 'Üniversite Öğrencisi', baseSalaryTL: 10500, minEducation: 'lise', weight: 10 },
  { id: 'issiz', title: 'İş Arayan', baseSalaryTL: 0, minEducation: 'lise', weight: 8 },
  { id: 'hizmet_personeli', title: 'Hizmet / Perakende Personeli', baseSalaryTL: 24500, minEducation: 'lise', weight: 18 },
  { id: 'teknisyen', title: 'Tekniker / Teknisyen', baseSalaryTL: 34000, minEducation: 'onlisans', weight: 15 },
  { id: 'ofis_calisani', title: 'İdari / Ofis Uzmanı', baseSalaryTL: 38000, minEducation: 'lisans', weight: 16 },
  { id: 'ogretmen', title: 'Öğretmen', baseSalaryTL: 44000, minEducation: 'lisans', weight: 10 },
  { id: 'esnaf', title: 'Serbest Esnaf', baseSalaryTL: 42000, minEducation: 'lise', weight: 8 },
  { id: 'muhendis', title: 'Mühendis', baseSalaryTL: 58000, minEducation: 'lisans', weight: 7 },
  { id: 'yazilimci', title: 'Yazılım Geliştirici', baseSalaryTL: 68000, minEducation: 'lisans', weight: 5 },
  { id: 'doktor', title: 'Doktor', baseSalaryTL: 88000, minEducation: 'yukseklisans', weight: 3 },
];

const EDUCATION_RANK: Record<EducationLevel, number> = {
  lise: 1,
  onlisans: 2,
  lisans: 3,
  yukseklisans: 4,
};

export interface GeneratedCharacterBundle {
  character: CharacterProfile;
  finance: FinancialState;
  goal: MainGoal;
}

export function generateCharacter(rng: SeededRNG, mode: GameMode): GeneratedCharacterBundle {
  const firstName = rng.pick(FIRST_NAMES);
  const lastName = rng.pick(LAST_NAMES);

  const city = categorical<CityId>(rng, [
    { value: 'istanbul', weight: 28 },
    { value: 'ankara', weight: 18 },
    { value: 'izmir', weight: 15 },
    { value: 'bursa', weight: 12 },
    { value: 'antalya', weight: 11 },
    { value: 'eskisehir', weight: 9 },
    { value: 'zonguldak', weight: 7 },
  ]);
  const cityConfig = getCityConfig(city);

  const occupationTpl = categorical(
    rng,
    OCCUPATIONS.map((o) => ({ value: o, weight: o.weight }))
  );

  // Yaş ve eğitim uyumu
  const ageYears =
    occupationTpl.id === 'ogrenci'
      ? rng.intRange(19, 24)
      : rng.intRange(23, 46);
  const ageMonths = rng.intRange(0, 11);

  const possibleEducations: EducationLevel[] = (['lise', 'onlisans', 'lisans', 'yukseklisans'] as const).filter(
    (edu) => EDUCATION_RANK[edu] >= EDUCATION_RANK[occupationTpl.minEducation]
  );
  const education =
    occupationTpl.id === 'ogrenci' ? 'lise' : rng.pick(possibleEducations);

  const maritalStatus: MaritalStatus =
    ageYears >= 26 && bernoulli(rng, 0.48) ? 'evli' : 'bekar';

  const hasPartner =
    maritalStatus === 'evli' ? true : bernoulli(rng, 0.32);

  const childrenCount =
    maritalStatus === 'evli' && ageYears >= 27 && bernoulli(rng, 0.55)
      ? rng.intRange(1, 2)
      : 0;

  // Konut durumu
  let housingStatus: HousingStatus = 'kira';
  if (occupationTpl.id === 'ogrenci' || (ageYears <= 25 && bernoulli(rng, 0.45))) {
    housingStatus = 'aile_yani';
  } else if (ageYears >= 32 && bernoulli(rng, 0.25)) {
    housingStatus = 'ev_sahibi';
  }

  // Araç sahipliği (öğrenci ve işsizde düşük ihtimal)
  const hasCar =
    occupationTpl.id === 'ogrenci' || occupationTpl.id === 'issiz'
      ? bernoulli(rng, 0.08)
      : bernoulli(rng, 0.35);

  const riskTolerance = categorical<RiskTolerance>(rng, [
    { value: 'dusuk', weight: 35 },
    { value: 'orta', weight: 45 },
    { value: 'yuksek', weight: 20 },
  ]);

  const financialLiteracy = rng.intRange(25, 80);
  const spendingDiscipline = rng.intRange(30, 85);

  const character: CharacterProfile = {
    id: `char-${rng.intRange(100000, 999999)}`,
    name: `${firstName} ${lastName}`,
    ageYears,
    ageMonths,
    city,
    cityName: cityConfig.name,
    education,
    occupation: occupationTpl.id,
    occupationTitle: occupationTpl.title,
    maritalStatus,
    hasPartner,
    childrenCount,
    housingStatus,
    hasCar,
    riskTolerance,
    financialLiteracy,
    spendingDiscipline,
    avatarSeed: rng.intRange(1, 999999),
  };

  // Gelir hesabı (Lognormal varyasyon + şehir + eğitim çarpanı)
  const eduMultiplier =
    education === 'yukseklisans' ? 1.15 : education === 'lisans' ? 1.05 : 1.0;
  const rawSalaryTL =
    occupationTpl.baseSalaryTL === 0
      ? 0
      : occupationTpl.baseSalaryTL *
        cityConfig.salaryMultiplier *
        eduMultiplier *
        Math.max(0.75, Math.min(1.45, lognormal(rng, 0, 0.14)));

  const monthlyNetSalaryKurus = roundKurus(toKurus(rawSalaryTL) / 100) * 100; // 1 TL hassasiyet

  // Düzenli giderler (kira + yaşam giderleri + çocuk gideri + araç bakım)
  const rentKurus =
    housingStatus === 'kira'
      ? toKurus(Math.round(cityConfig.baseRentTL * rng.floatRange(0.85, 1.15)))
      : 0;

  const baseLivingTL =
    (occupationTpl.id === 'ogrenci' ? 7500 : 12500) * cityConfig.costMultiplier;
  const childCostTL = childrenCount * 6500 * cityConfig.costMultiplier;
  const carBaseCostTL = hasCar ? 3800 : 0;
  const baseMonthlyExpensesKurus = toKurus(
    Math.round(baseLivingTL + childCostTL + carBaseCostTL)
  );

  // Kredi kartı tutarlılığı
  const hasCard =
    occupationTpl.id === 'ogrenci'
      ? bernoulli(rng, 0.4)
      : occupationTpl.id === 'issiz'
        ? bernoulli(rng, 0.5)
        : bernoulli(rng, 0.85);

  const cardLimitTL = hasCard
    ? occupationTpl.id === 'ogrenci'
      ? rng.intRange(5000, 15000)
      : Math.max(15000, Math.round((rawSalaryTL || 20000) * rng.floatRange(1.2, 2.5)))
    : 0;

  const cardBalanceTL = hasCard && bernoulli(rng, 0.6)
    ? Math.round(cardLimitTL * rng.floatRange(0.1, 0.55))
    : 0;

  // Mevcut ihtiyaç kredisi (öğrenci/işsiz hariç olasılıklı)
  const loans: Loan[] = [];
  if (occupationTpl.id !== 'ogrenci' && occupationTpl.id !== 'issiz' && bernoulli(rng, 0.38)) {
    const loanPrincipalTL = Math.round(Math.max(25000, rawSalaryTL * rng.floatRange(1.2, 3.0)));
    const termMonths = rng.pick([12, 18, 24] as const);
    const remainingMonths = rng.intRange(Math.floor(termMonths * 0.4), termMonths);
    const monthlyRate = ECONOMIC_SNAPSHOT.macroDefaults.monthlyConsumerLoanRate;
    const principalKurus = toKurus(loanPrincipalTL);
    const pmt = calculateMonthlyLoanPayment(principalKurus, monthlyRate, termMonths);
    const remainingPrincipalKurus = roundKurus(principalKurus * (remainingMonths / termMonths));
    loans.push({
      id: 'loan-initial',
      name: 'İhtiyaç Kredisi',
      principalKurus,
      remainingPrincipalKurus,
      monthlyInterestRate: monthlyRate,
      termMonths,
      remainingMonths,
      monthlyPaymentKurus: pmt,
      missedPayments: 0,
    });
  }

  // Başlangıç nakit ve birikim
  const startingCashTL =
    occupationTpl.id === 'issiz'
      ? rng.intRange(12000, 45000)
      : occupationTpl.id === 'ogrenci'
        ? rng.intRange(3000, 15000)
        : Math.round(rawSalaryTL * rng.floatRange(0.4, 2.2));

  const startingDepositTL =
    occupationTpl.id === 'ogrenci' || occupationTpl.id === 'issiz'
      ? 0
      : bernoulli(rng, 0.45)
        ? Math.round(rawSalaryTL * rng.floatRange(0.5, 3.0))
        : 0;

  const cashKurus = toKurus(startingCashTL);
  const mevduatKurus = toKurus(startingDepositTL);
  const paymentHistoryScore = rng.intRange(68, 96);

  const finance: FinancialState = {
    cashKurus,
    monthlyNetSalaryKurus,
    monthlySideIncomeKurus: 0,
    monthlyRentIncomeKurus: 0,
    baseMonthlyExpensesKurus,
    rentKurus,
    loans,
    creditCard: {
      hasCard,
      limitKurus: toKurus(cardLimitTL),
      balanceKurus: toKurus(cardBalanceTL),
      monthlyInterestRate: ECONOMIC_SNAPSHOT.macroDefaults.creditCardMonthlyRate,
      lateInterestRate: ECONOMIC_SNAPSHOT.macroDefaults.creditCardLateRate,
      minPaymentRatio: 0.2,
      consecutiveMinOrMissed: 0,
      isDelinquent: false,
    },
    investments: {
      mevduatKurus,
      hisseKurus: 0,
      altinDovizKurus: 0,
    },
    creditScore: 1200,
    paymentHistoryScore,
    newCreditOpeningsLast12M: loans.length,
    consecutiveNegativeCashMonths: 0,
    totalIncomeKurus: 0,
    totalExpenseKurus: 0,
    totalInterestPaidKurus: 0,
    totalSavedKurus: 0,
    initialNetWorthKurus: 0,
    initialDebtKurus: 0,
    initialCreditScore: 1200,
  };

  finance.creditScore = calculateCreditScore(finance);
  finance.initialCreditScore = finance.creditScore;
  const totalDebt =
    finance.loans.reduce((s, l) => s + l.remainingPrincipalKurus, 0) +
    finance.creditCard.balanceKurus;
  finance.initialDebtKurus = totalDebt;
  finance.initialNetWorthKurus = calculateNetWorth(
    finance.cashKurus,
    finance.investments.mevduatKurus + finance.investments.hisseKurus + finance.investments.altinDovizKurus,
    totalDebt
  );

  const goal = selectAppropriateGoal(rng, character, finance, mode);

  return { character, finance, goal };
}

function selectAppropriateGoal(
  rng: SeededRNG,
  character: CharacterProfile,
  finance: FinancialState,
  mode: GameMode
): MainGoal {
  const totalDebt = finance.initialDebtKurus;
  const candidates: MainGoal[] = [];

  if (totalDebt > toKurus(15000)) {
    candidates.push({
      type: 'borc_sifirla',
      title: 'Borçsuz Bir Hayat',
      description: 'Tüm kredi ve kredi kartı borçlarını tamamen kapat ve nakit pozisyonunu koru.',
      targetAmountKurus: 0,
    });
  }

  if (finance.creditScore < 1420) {
    candidates.push({
      type: 'kredi_skoru_1500',
      title: 'Kredi Skorunu 1500+ Yap',
      description: 'Düzenli ödemeler ve düşük kredi kullanımıyla kredi skorunu 1500 seviyesine çıkar.',
      targetScore: 1500,
    });
  }

  if (character.housingStatus === 'kira') {
    const downPaymentTL = mode === 'fast' ? 350_000 : 750_000;
    candidates.push({
      type: 'ev_pesinati',
      title: 'Ev Peşinatı Biriktir',
      description: `Kendi evin için ${downPaymentTL.toLocaleString('tr-TR')} TL net likit/yatırım birikimine ulaş.`,
      targetAmountKurus: toKurus(downPaymentTL),
    });
  }

  const investTargetTL = mode === 'fast' ? 300_000 : 800_000;
  candidates.push({
    type: 'yatirim_birikimi',
    title: 'Yatırım Portföyü Kur',
    description: `Toplam yatırım portföyünü ${investTargetTL.toLocaleString('tr-TR')} TL seviyesine taşı.`,
    targetAmountKurus: toKurus(investTargetTL),
  });

  const stabilityRequired = mode === 'fast' ? 12 : 24;
  candidates.push({
    type: 'finansal_istikrar',
    title: 'Finansal İstikrar Sağla',
    description: `${stabilityRequired} ay boyunca kesintisiz pozitif net nakit akışı ve acil durum fonu koru.`,
    targetStabilityMonths: stabilityRequired,
  });

  return rng.pick(candidates);
}
