/**
 * Para birimi: Kuruş cinsinden tam sayı (1 TL = 100 Kuruş).
 * Kayan nokta yuvarlama hatalarını önlemek için tüm parasal değerler kuruş cinsinden tutulur.
 */
export type Kurus = number;

export type GameMode = 'fast' | 'realistic';

export type DifficultyLevel = 'kolay' | 'normal' | 'zor';

export type SocialActivityLevel = 'evde_kal' | 'arkadaslarla_takil' | 'hediye_jest';

export interface WellbeingState {
  /** Mutluluk endeksi (0 - 100) */
  happiness: number;
  /** Sosyal çevre ve ilişki skoru (0 - 100) */
  socialScore: number;
  /** Altında kalınmaması gereken minimum mutluluk eşiği */
  minHappinessThreshold: number;
  /** Altında kalınmaması gereken minimum sosyal skor eşiği */
  minSocialThreshold: number;
  /** Eşik altında geçirilen ardışık ay sayısı (3 ayda tükenmişlik/izolasyon kaybı) */
  consecutiveLowWellbeingMonths: number;
}

export type CityId =
  | 'istanbul'
  | 'ankara'
  | 'izmir'
  | 'bursa'
  | 'antalya'
  | 'eskisehir'
  | 'zonguldak';

export type EducationLevel =
  | 'lise'
  | 'onlisans'
  | 'lisans'
  | 'yukseklisans';

export type OccupationId =
  | 'ogrenci'
  | 'issiz'
  | 'hizmet_personeli'
  | 'teknisyen'
  | 'ofis_calisani'
  | 'ogretmen'
  | 'muhendis'
  | 'yazilimci'
  | 'doktor'
  | 'esnaf';

export type MaritalStatus = 'bekar' | 'evli';

export type HousingStatus = 'kira' | 'ev_sahibi' | 'aile_yani';

export type RiskTolerance = 'dusuk' | 'orta' | 'yuksek';

export type GoalType =
  | 'kredi_skoru_1500'
  | 'borc_sifirla'
  | 'ev_pesinati'
  | 'yatirim_birikimi'
  | 'finansal_bagimsizlik'
  | 'finansal_istikrar';

export interface MainGoal {
  type: GoalType;
  title: string;
  description: string;
  targetAmountKurus?: Kurus;
  targetScore?: number;
  targetAgeMonths?: number;
  targetStabilityMonths?: number;
}

export interface Loan {
  id: string;
  name: string;
  principalKurus: Kurus;
  remainingPrincipalKurus: Kurus;
  monthlyInterestRate: number; // örn: 0.03 (%3 aylık)
  termMonths: number;
  remainingMonths: number;
  monthlyPaymentKurus: Kurus;
  missedPayments: number;
}

export interface CreditCard {
  hasCard: boolean;
  limitKurus: Kurus;
  balanceKurus: Kurus; // Dönem sonu toplam borç
  monthlyInterestRate: number; // Akdi faiz oranı (örn: 0.0425)
  lateInterestRate: number; // Gecikme faizi (örn: 0.0455)
  minPaymentRatio: number; // Asgari ödeme oranı (örn: 0.20 veya 0.40)
  consecutiveMinOrMissed: number;
  isDelinquent: boolean;
}

export interface InvestmentPortfolio {
  /** Vadeli mevduat / likit TL */
  mevduatKurus: Kurus;
  /** Borsa / Hisse senedi fonu */
  hisseKurus: Kurus;
  /** Altın / Döviz sepeti */
  altinDovizKurus: Kurus;
}

export interface CharacterProfile {
  id: string;
  name: string;
  ageYears: number;
  ageMonths: number;
  city: CityId;
  cityName: string;
  education: EducationLevel;
  occupation: OccupationId;
  occupationTitle: string;
  maritalStatus: MaritalStatus;
  hasPartner?: boolean;
  childrenCount: number;
  housingStatus: HousingStatus;
  hasCar: boolean;
  riskTolerance: RiskTolerance;
  financialLiteracy: number; // 1-100
  spendingDiscipline: number; // 1-100
  avatarSeed: number;
}

export interface FinancialState {
  cashKurus: Kurus;
  monthlyNetSalaryKurus: Kurus;
  monthlySideIncomeKurus: Kurus;
  monthlyRentIncomeKurus: Kurus;
  baseMonthlyExpensesKurus: Kurus; // Kira + gıda + ulaşım + fatura + çocuk vb.
  rentKurus: Kurus;
  loans: Loan[];
  creditCard: CreditCard;
  investments: InvestmentPortfolio;
  creditScore: number; // 1-1900
  paymentHistoryScore: number; // 0-100 arası dahili bileşen
  newCreditOpeningsLast12M: number;
  consecutiveNegativeCashMonths: number;
  totalIncomeKurus: Kurus;
  totalExpenseKurus: Kurus;
  totalInterestPaidKurus: Kurus;
  totalSavedKurus: Kurus;
  initialNetWorthKurus: Kurus;
  initialDebtKurus: Kurus;
  initialCreditScore: number;
}

export interface MacroEconomyState {
  /** Aylık enflasyon oranı (örn: 0.032 = %3.2) */
  monthlyInflation: number;
  /** Yıllıklandırılmış politika faizi (örn: 0.45 = %45) */
  policyRateAnnual: number;
  /** Aylık mevduat getirisi */
  monthlyDepositRate: number;
  /** Aylık ihtiyaç kredisi faizi */
  monthlyConsumerLoanRate: number;
  /** Ekonomik rejim (Markov zinciri durumu) */
  regime: 'durgunluk' | 'istikrar' | 'enflasyonist' | 'toparlanma';
  /** Kümülatif enflasyon çarpanı (başlangıç = 1.0) */
  cumulativeInflationIndex: number;
}

export interface EventChoice {
  id: string;
  label: string;
  description: string;
  cashDeltaKurus?: Kurus;
  addCardSpendKurus?: Kurus;
  takeLoan?: {
    name: string;
    principalKurus: Kurus;
    monthlyRate: number;
    termMonths: number;
  };
  salaryMultiplier?: number;
  monthlyExpenseDeltaKurus?: Kurus;
  creditScoreDelta?: number;
  financialLiteracyDelta?: number;
  happinessDelta?: number;
  socialDelta?: number;
  setPartner?: boolean;
  occupationChange?: {
    occupation: OccupationId;
    title: string;
    newSalaryKurus: Kurus;
  };
}

export interface GameEvent {
  id: string;
  title: string;
  description: string;
  category: 'kariyer' | 'saglik' | 'aile' | 'ekonomi' | 'ulasim' | 'yatirim' | 'firsat' | 'sosyal';
  /** Doğrudan nakit veya borç etkisi (seçenek yoksa veya temel etki olarak) */
  immediateCashDeltaKurus: Kurus;
  durationMonths: number;
  monthlyExpenseDeltaKurus?: Kurus;
  choices: EventChoice[];
  chosenChoiceId?: string;
}

export interface ActiveEffect {
  id: string;
  sourceEventId: string;
  description: string;
  remainingMonths: number;
  monthlyCashDeltaKurus: Kurus;
}

export interface MonthlyDecisions {
  /** Sosyal/isteğe bağlı harcama seviyesi */
  lifestyleLevel: 'tasarruflu' | 'standart' | 'rahat';
  /** Sosyal çevre ve ilişki aktivitesi */
  socialActivity?: SocialActivityLevel;
  /** Kredi kartı ödeme tercihi */
  cardPaymentStrategy: 'tam' | 'asgari' | 'ekstra';
  cardExtraPaymentKurus: Kurus;
  /** Yatırım / tasarruf dağıtımı (mevcut nakitten ayrılan tutarlar) */
  depositAddKurus: Kurus;
  stockAddKurus: Kurus;
  goldAddKurus: Kurus;
  /** Yatırımdan nakde çekme */
  withdrawDepositKurus: Kurus;
  withdrawStockKurus: Kurus;
  withdrawGoldKurus: Kurus;
  /** Ek kredi anapara ödemesi */
  extraLoanPaymentKurus: Kurus;
  /** Ek iş / mesai yapma */
  workOvertime: boolean;
  /** Kişisel gelişim / finansal eğitim çalışması */
  studyFinance: boolean;
}

export interface LifeLogEntry {
  id: string;
  monthIndex: number;
  ageYears: number;
  ageMonths: number;
  category: 'olay' | 'karar' | 'kredi' | 'yatirim' | 'ekonomi' | 'uyari' | 'sosyal';
  title: string;
  detail: string;
  tone: 'good' | 'bad' | 'warn' | 'info';
  cashDeltaKurus?: Kurus;
  scoreDelta?: number;
  happinessDelta?: number;
  socialDelta?: number;
}

export interface LoanQuote {
  eligible: boolean;
  rejectionReason?: string;
  maxPrincipalKurus: Kurus;
  monthlyInterestRate: number;
  requestedPrincipalKurus: Kurus;
  termMonths: number;
  monthlyPaymentKurus: Kurus;
  totalRepaymentKurus: Kurus;
  totalInterestKurus: Kurus;
}

export interface MonthlyAuditRecord {
  monthIndex: number;
  ageYears: number;
  ageMonths: number;
  incomeKurus: Kurus;
  expenseKurus: Kurus;
  interestPaidKurus: Kurus;
  netCashFlowKurus: Kurus;
  endingCashKurus: Kurus;
  totalDebtKurus: Kurus;
  totalInvestmentsKurus: Kurus;
  mevduatKurus?: Kurus;
  hisseKurus?: Kurus;
  altinDovizKurus?: Kurus;
  depositGainKurus?: Kurus;
  stockGainKurus?: Kurus;
  goldGainKurus?: Kurus;
  netWorthKurus: Kurus;
  creditScore: number;
  defaultProbability: number;
  monthlyInflation: number;
  happiness?: number;
  socialScore?: number;
  eventsTriggered: string[];
  note: string;
  entries?: LifeLogEntry[];
}

export type GameOutcomeStatus = 'playing' | 'won' | 'lost';

export interface GameOutcome {
  status: GameOutcomeStatus;
  reason: string;
}

export type InvestmentAsset = 'mevduat' | 'hisse' | 'altinDoviz';

export interface SocialContact {
  id: string;
  name: string;
  relation: 'arkadas' | 'sevgili' | 'es';
  /** İlişki puanı (0 - 100) */
  affinity: number;
  /** Bu kişiye olan mevcut borcumuz (kuruş) */
  owedToThemKurus: Kurus;
  /** Borcun geri ödenmesi gereken hedef ay */
  debtDueMonth?: number;
}

export interface BankTransaction {
  id: string;
  monthIndex: number;
  type: 'gelir' | 'gider' | 'yatirim' | 'kredi' | 'sosyal' | 'girisim' | 'sans';
  label: string;
  amountKurus: Kurus; // + giriş, - çıkış
  balanceAfterKurus: Kurus;
}

export type VentureId = 'eticaret' | 'kafe' | 'danismanlik';

export interface BusinessVenture {
  id: VentureId;
  name: string;
  startedMonth: number;
  initialCapitalKurus: Kurus;
  totalProfitKurus: Kurus;
  monthsActive: number;
}

export interface SimulationState {
  version: number;
  id: string;
  seed: number;
  rngState: number;
  mode: GameMode;
  difficulty?: DifficultyLevel;
  currentMonth: number;
  maxMonths: number;
  character: CharacterProfile;
  finance: FinancialState;
  wellbeing?: WellbeingState;
  contacts?: SocialContact[];
  transactions?: BankTransaction[];
  business?: BusinessVenture | null;
  economy: MacroEconomyState;
  goal: MainGoal;
  stabilityMonthsCount: number;
  pendingEvents: GameEvent[];
  activeEffects: ActiveEffect[];
  history: MonthlyAuditRecord[];
  lifeLog?: LifeLogEntry[];
  outcome: GameOutcome;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MonteCarloConfig {
  runs: number;
  seed: number;
  mode: GameMode;
  strategy: 'tasarruflu' | 'dengeli' | 'agresif';
}

export interface MonteCarloResult {
  runs: number;
  seed: number;
  successProbability: number;
  bankruptcyProbability: number;
  meanFinalNetWorthKurus: Kurus;
  medianFinalNetWorthKurus: Kurus;
  meanTotalDebtKurus: Kurus;
  meanTotalInterestKurus: Kurus;
  meanCreditScore: number;
  financialStabilityRate: number;
  percentilesNetWorthKurus: {
    p5: Kurus;
    p25: Kurus;
    p50: Kurus;
    p75: Kurus;
    p95: Kurus;
  };
  netWorthConfidenceInterval95Kurus: {
    low: Kurus;
    high: Kurus;
  };
  bestRunNetWorthKurus: Kurus;
  worstRunNetWorthKurus: Kurus;
  sensitivity: Array<{
    parameter: string;
    lowLabel: string;
    highLabel: string;
    lowMeanNetWorthKurus: Kurus;
    highMeanNetWorthKurus: Kurus;
    impactKurus: Kurus;
  }>;
}
