import type {
  ActiveEffect,
  BankTransaction,
  BusinessVenture,
  DifficultyLevel,
  GameEvent,
  GameMode,
  Kurus,
  LifeLogEntry,
  MacroEconomyState,
  MonthlyAuditRecord,
  MonthlyDecisions,
  SimulationState,
  SocialActivityLevel,
  WellbeingState,
} from '../../types/index.ts';
import { ECONOMIC_SNAPSHOT } from '../../data/economicSnapshot.ts';
import { generateCharacter } from '../character/generator.ts';
import { calculateCreditScore, calculateDefaultProbability } from '../credit/creditScore.ts';
import { generateMonthlyEvents } from '../events/eventCatalog.ts';
import { VENTURE_CATALOG } from '../finance/banking.ts';
import {
  calculateCardMinimumPayment,
  processCreditCardPayment,
} from '../finance/creditCard.ts';
import {
  calculateNetCashFlow,
  calculateNetWorth,
  stepLoanAmortization,
} from '../finance/math.ts';
import { formatTRY, roundKurus, toKurus } from '../finance/money.ts';
import { markovStep, normal } from '../random/distributions.ts';
import { SeededRNG } from '../random/prng.ts';
import { generateInitialContacts } from '../social/contacts.ts';

export const SIMULATION_VERSION = 1;

export const DIFFICULTY_CONFIG: Record<
  DifficultyLevel,
  {
    label: string;
    cashMultiplier: number;
    inflationMultiplier: number;
    minHappiness: number;
    minSocial: number;
    startingWellbeing: number;
  }
> = {
  kolay: {
    label: 'Kolay',
    cashMultiplier: 1.25,
    inflationMultiplier: 0.85,
    minHappiness: 20,
    minSocial: 20,
    startingWellbeing: 74,
  },
  normal: {
    label: 'Normal',
    cashMultiplier: 1.0,
    inflationMultiplier: 1.0,
    minHappiness: 25,
    minSocial: 25,
    startingWellbeing: 68,
  },
  zor: {
    label: 'Zor',
    cashMultiplier: 0.82,
    inflationMultiplier: 1.18,
    minHappiness: 30,
    minSocial: 30,
    startingWellbeing: 62,
  },
};

export const SOCIAL_ACTIVITY_CONFIG: Record<
  SocialActivityLevel,
  { label: string; costKurus: Kurus; socialDelta: number; happinessDelta: number }
> = {
  evde_kal: {
    label: 'Evde Kal (0 ₺)',
    costKurus: 0,
    socialDelta: -5,
    happinessDelta: -1,
  },
  arkadaslarla_takil: {
    label: 'Arkadaşlarla Takıl (2.000 ₺)',
    costKurus: toKurus(2000),
    socialDelta: 7,
    happinessDelta: 4,
  },
  hediye_jest: {
    label: 'Hediye / Özel Buluşma (3.500 ₺)',
    costKurus: toKurus(3500),
    socialDelta: 11,
    happinessDelta: 7,
  },
};

export function createInitialWellbeing(difficulty: DifficultyLevel = 'normal'): WellbeingState {
  const cfg = DIFFICULTY_CONFIG[difficulty];
  return {
    happiness: cfg.startingWellbeing,
    socialScore: cfg.startingWellbeing,
    minHappinessThreshold: cfg.minHappiness,
    minSocialThreshold: cfg.minSocial,
    consecutiveLowWellbeingMonths: 0,
  };
}

const MACRO_TRANSITION_MATRIX: Record<
  MacroEconomyState['regime'],
  Record<MacroEconomyState['regime'], number>
> = {
  istikrar: { istikrar: 0.72, enflasyonist: 0.14, durgunluk: 0.10, toparlanma: 0.04 },
  enflasyonist: { enflasyonist: 0.65, istikrar: 0.15, durgunluk: 0.15, toparlanma: 0.05 },
  durgunluk: { durgunluk: 0.55, toparlanma: 0.30, istikrar: 0.10, enflasyonist: 0.05 },
  toparlanma: { toparlanma: 0.50, istikrar: 0.38, enflasyonist: 0.08, durgunluk: 0.04 },
};

export function createInitialMacroEconomy(): MacroEconomyState {
  return {
    monthlyInflation: ECONOMIC_SNAPSHOT.macroDefaults.monthlyInflation,
    policyRateAnnual: ECONOMIC_SNAPSHOT.macroDefaults.policyRateAnnual,
    monthlyDepositRate: ECONOMIC_SNAPSHOT.macroDefaults.monthlyDepositRate,
    monthlyConsumerLoanRate: ECONOMIC_SNAPSHOT.macroDefaults.monthlyConsumerLoanRate,
    regime: 'istikrar',
    cumulativeInflationIndex: 1.0,
  };
}

export function createNewSimulation(
  seed: number,
  mode: GameMode,
  difficulty: DifficultyLevel = 'normal'
): SimulationState {
  const rng = new SeededRNG(seed);
  const { character, finance, goal } = generateCharacter(rng, mode);
  const diffCfg = DIFFICULTY_CONFIG[difficulty];
  finance.cashKurus = roundKurus(finance.cashKurus * diffCfg.cashMultiplier);
  const totalDebt =
    finance.loans.reduce((s, l) => s + l.remainingPrincipalKurus, 0) +
    finance.creditCard.balanceKurus;
  const totalInv =
    finance.investments.mevduatKurus +
    finance.investments.hisseKurus +
    finance.investments.altinDovizKurus;
  finance.initialNetWorthKurus = calculateNetWorth(finance.cashKurus, totalInv, totalDebt);

  const economy = createInitialMacroEconomy();
  const wellbeing = createInitialWellbeing(difficulty);
  const contacts = generateInitialContacts(rng, character);
  const maxMonths = mode === 'fast' ? 36 : 96;
  const firstMonthEvents = generateMonthlyEvents(rng, character, finance, economy, mode);
  const now = new Date().toISOString();

  return {
    version: SIMULATION_VERSION,
    id: `sim-${seed}-${mode}-${difficulty}`,
    seed,
    rngState: rng.getState(),
    mode,
    difficulty,
    currentMonth: 1,
    maxMonths,
    character,
    finance,
    wellbeing,
    contacts,
    transactions: [],
    business: null,
    economy,
    goal,
    stabilityMonthsCount: 0,
    pendingEvents: firstMonthEvents,
    activeEffects: [],
    history: [],
    lifeLog: [
      {
        id: `log-start-${seed}`,
        monthIndex: 1,
        ageYears: character.ageYears,
        ageMonths: character.ageMonths,
        category: 'ekonomi',
        title: `${character.name} için yeni bir sayfa açıldı (${diffCfg.label})`,
        detail: `${character.cityName} şehrinde ${character.occupationTitle} olarak başlıyorsun. Ana hedefin: ${goal.title}. Mutluluk ve Sosyal skorunu ${diffCfg.minHappiness}+ tutmayı unutma!`,
        tone: 'info',
      },
    ],
    outcome: { status: 'playing', reason: '' },
    createdAtIso: now,
    updatedAtIso: now,
  };
}

export function defaultDecisions(): MonthlyDecisions {
  return {
    lifestyleLevel: 'standart',
    socialActivity: 'arkadaslarla_takil',
    cardPaymentStrategy: 'tam',
    cardExtraPaymentKurus: 0,
    depositAddKurus: 0,
    stockAddKurus: 0,
    goldAddKurus: 0,
    withdrawDepositKurus: 0,
    withdrawStockKurus: 0,
    withdrawGoldKurus: 0,
    extraLoanPaymentKurus: 0,
    workOvertime: false,
    studyFinance: false,
  };
}

function stepMacroEconomy(
  rng: SeededRNG,
  prev: MacroEconomyState,
  difficulty: DifficultyLevel = 'normal'
): MacroEconomyState {
  const nextRegime = markovStep<MacroEconomyState['regime']>(
    rng,
    prev.regime,
    MACRO_TRANSITION_MATRIX
  );

  let baseInf = 0.024;
  let policyAnnual = 0.38;
  if (nextRegime === 'enflasyonist') {
    baseInf = 0.038;
    policyAnnual = 0.48;
  } else if (nextRegime === 'durgunluk') {
    baseInf = 0.022;
    policyAnnual = 0.35;
  } else if (nextRegime === 'toparlanma') {
    baseInf = 0.021;
    policyAnnual = 0.32;
  }

  const diffMult = DIFFICULTY_CONFIG[difficulty].inflationMultiplier;
  const monthlyInflation = Math.max(0.008, Math.min(0.085, normal(rng, baseInf * diffMult, 0.005)));
  const monthlyDepositRate = Math.max(0.012, policyAnnual / 12 - 0.003);
  const monthlyConsumerLoanRate = Math.max(0.022, policyAnnual / 12 + 0.008);

  return {
    regime: nextRegime,
    monthlyInflation,
    policyRateAnnual: policyAnnual,
    monthlyDepositRate,
    monthlyConsumerLoanRate,
    cumulativeInflationIndex: prev.cumulativeInflationIndex * (1 + monthlyInflation),
  };
}

export function resolveEventChoice(
  state: SimulationState,
  eventId: string,
  choiceId: string
): SimulationState {
  if (state.outcome.status !== 'playing') return state;

  const updatedEvents = state.pendingEvents.map((ev) =>
    ev.id === eventId ? { ...ev, chosenChoiceId: choiceId } : ev
  );

  return {
    ...state,
    pendingEvents: updatedEvents,
    updatedAtIso: new Date().toISOString(),
  };
}

export function advanceMonth(
  state: SimulationState,
  decisions: MonthlyDecisions
): SimulationState {
  if (state.outcome.status !== 'playing') {
    return state;
  }

  const rng = new SeededRNG(state.seed);
  rng.setState(state.rngState);

  const difficulty: DifficultyLevel = state.difficulty ?? 'normal';
  let char = { ...state.character };
  let fin = {
    ...state.finance,
    loans: state.finance.loans.map((l) => ({ ...l })),
    creditCard: { ...state.finance.creditCard },
    investments: { ...state.finance.investments },
  };
  const wb: WellbeingState = state.wellbeing
    ? { ...state.wellbeing }
    : createInitialWellbeing(difficulty);
  const prevHappiness = wb.happiness;
  const prevSocial = wb.socialScore;
  const clampWellbeing = (val: number) => Math.max(0, Math.min(100, Math.round(val)));

  let monthIncomeKurus: Kurus = 0;
  let monthExpenseKurus: Kurus = 0;
  let monthInterestPaidKurus: Kurus = 0;
  const triggeredTitles: string[] = [];
  const monthEntries: LifeLogEntry[] = [];
  const monthTxs: BankTransaction[] = [];
  const prevCreditScore = fin.creditScore;
  let entrySeq = 0;

  const pushTx = (
    type: BankTransaction['type'],
    label: string,
    amountKurus: Kurus
  ) => {
    if (amountKurus === 0) return;
    entrySeq += 1;
    monthTxs.unshift({
      id: `tx-m${state.currentMonth}-${entrySeq}`,
      monthIndex: state.currentMonth,
      type,
      label,
      amountKurus,
      balanceAfterKurus: fin.cashKurus,
    });
  };

  const pushLog = (
    category: LifeLogEntry['category'],
    title: string,
    detail: string,
    tone: LifeLogEntry['tone'],
    cashDeltaKurus?: Kurus,
    scoreDelta?: number
  ) => {
    entrySeq += 1;
    monthEntries.push({
      id: `m${state.currentMonth}-${entrySeq}`,
      monthIndex: state.currentMonth,
      ageYears: char.ageYears,
      ageMonths: char.ageMonths,
      category,
      title,
      detail,
      tone,
      cashDeltaKurus,
      scoreDelta,
    });
  };

  // 1. Yatırım çekme işlemleri (nakit akışından önce likidite ayarı)
  const wDep = Math.min(fin.investments.mevduatKurus, Math.max(0, roundKurus(decisions.withdrawDepositKurus)));
  const wStk = Math.min(fin.investments.hisseKurus, Math.max(0, roundKurus(decisions.withdrawStockKurus)));
  const wGld = Math.min(fin.investments.altinDovizKurus, Math.max(0, roundKurus(decisions.withdrawGoldKurus)));
  fin.investments.mevduatKurus -= wDep;
  fin.investments.hisseKurus -= wStk;
  fin.investments.altinDovizKurus -= wGld;
  const totalWithdrawn = wDep + wStk + wGld;
  fin.cashKurus += totalWithdrawn;
  if (totalWithdrawn > 0) {
    pushLog(
      'yatirim',
      `Yatırımdan Nakit Çekildi (${formatTRY(totalWithdrawn)})`,
      'Likidite ihtiyacın için portföyünden nakit hesabına aktarım yaptın.',
      'info',
      totalWithdrawn
    );
  }

  // 2. Olayların ve oyuncu seçimlerinin uygulanması
  for (const ev of state.pendingEvents) {
    triggeredTitles.push(ev.title);
    if (ev.immediateCashDeltaKurus !== 0) {
      if (ev.immediateCashDeltaKurus > 0) {
        monthIncomeKurus += ev.immediateCashDeltaKurus;
      } else {
        monthExpenseKurus += Math.abs(ev.immediateCashDeltaKurus);
      }
      fin.cashKurus += ev.immediateCashDeltaKurus;
      pushLog(
        'olay',
        ev.title,
        ev.description,
        ev.immediateCashDeltaKurus > 0 ? 'good' : 'bad',
        ev.immediateCashDeltaKurus
      );
    }

    if (ev.choices.length > 0) {
      const chosen =
        ev.choices.find((c) => c.id === ev.chosenChoiceId) ?? ev.choices[0];
      if (chosen) {
        const effectsText: string[] = [];
        let choiceTone: LifeLogEntry['tone'] = 'info';

        if (chosen.cashDeltaKurus) {
          if (chosen.cashDeltaKurus > 0) {
            monthIncomeKurus += chosen.cashDeltaKurus;
            effectsText.push(`+${formatTRY(chosen.cashDeltaKurus)} nakit`);
            choiceTone = 'good';
          } else {
            monthExpenseKurus += Math.abs(chosen.cashDeltaKurus);
            effectsText.push(`${formatTRY(chosen.cashDeltaKurus)} nakit`);
            choiceTone = 'bad';
          }
          fin.cashKurus += chosen.cashDeltaKurus;
        }
        if (chosen.addCardSpendKurus && fin.creditCard.hasCard) {
          // Muhasebe: Kart harcaması sadece kart bakiyesini artırır, nakitten düşülmez.
          fin.creditCard.balanceKurus += chosen.addCardSpendKurus;
          effectsText.push(`kart borcuna +${formatTRY(chosen.addCardSpendKurus)} eklendi`);
          choiceTone = 'warn';
        }
        if (chosen.salaryMultiplier) {
          fin.monthlyNetSalaryKurus = roundKurus(
            fin.monthlyNetSalaryKurus * chosen.salaryMultiplier
          );
          effectsText.push(`yeni maaş ${formatTRY(fin.monthlyNetSalaryKurus)}/ay`);
          choiceTone = 'good';
        }
        if (chosen.monthlyExpenseDeltaKurus) {
          if (ev.id.startsWith('kira_artisi') && char.housingStatus === 'kira') {
            fin.rentKurus = Math.max(0, fin.rentKurus + chosen.monthlyExpenseDeltaKurus);
            effectsText.push(`yeni kira ${formatTRY(fin.rentKurus)}/ay`);
          } else {
            fin.baseMonthlyExpensesKurus = Math.max(
              0,
              fin.baseMonthlyExpensesKurus + chosen.monthlyExpenseDeltaKurus
            );
            effectsText.push(
              chosen.monthlyExpenseDeltaKurus > 0
                ? `aylık gider +${formatTRY(chosen.monthlyExpenseDeltaKurus)}`
                : `aylık gider ${formatTRY(chosen.monthlyExpenseDeltaKurus)}`
            );
          }
        }
        if (chosen.financialLiteracyDelta) {
          char.financialLiteracy = Math.max(
            1,
            Math.min(100, char.financialLiteracy + chosen.financialLiteracyDelta)
          );
          effectsText.push(`okuryazarlık +${chosen.financialLiteracyDelta}`);
          if (choiceTone === 'info') choiceTone = 'good';
        }
        if (chosen.happinessDelta) {
          wb.happiness = clampWellbeing(wb.happiness + chosen.happinessDelta);
          effectsText.push(
            `mutluluk ${chosen.happinessDelta > 0 ? '+' : ''}${chosen.happinessDelta}`
          );
          if (chosen.happinessDelta > 0 && choiceTone === 'info') choiceTone = 'good';
          if (chosen.happinessDelta < 0 && choiceTone === 'info') choiceTone = 'warn';
        }
        if (chosen.socialDelta) {
          wb.socialScore = clampWellbeing(wb.socialScore + chosen.socialDelta);
          effectsText.push(
            `sosyal ${chosen.socialDelta > 0 ? '+' : ''}${chosen.socialDelta}`
          );
          if (chosen.socialDelta > 0 && choiceTone === 'info') choiceTone = 'good';
          if (chosen.socialDelta < 0 && choiceTone === 'info') choiceTone = 'warn';
        }
        if (chosen.setPartner !== undefined) {
          char.hasPartner = chosen.setPartner;
          effectsText.push(chosen.setPartner ? 'yeni bir ilişkiye başladın!' : 'ilişki sona erdi');
          choiceTone = chosen.setPartner ? 'good' : 'warn';
        }
        if (chosen.occupationChange) {
          char.occupation = chosen.occupationChange.occupation;
          char.occupationTitle = chosen.occupationChange.title;
          fin.monthlyNetSalaryKurus = chosen.occupationChange.newSalaryKurus;
          effectsText.push(
            chosen.occupationChange.occupation === 'issiz'
              ? 'işsiz kaldın'
              : `yeni iş: ${chosen.occupationChange.title} (${formatTRY(chosen.occupationChange.newSalaryKurus)}/ay)`
          );
          choiceTone = chosen.occupationChange.occupation === 'issiz' ? 'bad' : 'good';
        }
        if (chosen.id === 'onayla' && ev.id.startsWith('kk_limit_')) {
          fin.creditCard.limitKurus = roundKurus(fin.creditCard.limitKurus * 1.25);
          effectsText.push(`yeni kart limiti ${formatTRY(fin.creditCard.limitKurus)}`);
          choiceTone = 'good';
        }

        pushLog(
          'olay',
          `${ev.title} → ${chosen.label}`,
          effectsText.length > 0 ? `Sonuç: ${effectsText.join(', ')}.` : chosen.description,
          choiceTone,
          chosen.cashDeltaKurus
        );
      }
    }
  }

  // 3. Aylık Düzenli Gelirler (Maaş + Ek İş + Kira Geliri + Mesai)
  const overtimeBonusKurus =
    decisions.workOvertime && char.occupation !== 'issiz'
      ? toKurus(char.occupation === 'ogrenci' ? 3500 : 6500)
      : 0;

  const regularIncomeKurus =
    fin.monthlyNetSalaryKurus +
    fin.monthlySideIncomeKurus +
    fin.monthlyRentIncomeKurus +
    overtimeBonusKurus;

  monthIncomeKurus += regularIncomeKurus;
  fin.cashKurus += regularIncomeKurus;
  if (regularIncomeKurus > 0) {
    pushTx('gelir', 'Aylık Maaş & Düzenli Gelir', regularIncomeKurus);
  }

  // 3b. Kendi İşin / Girişim Aylık Kâr/Zarar Hesabı
  let nextBusiness: BusinessVenture | null = state.business ? { ...state.business } : null;
  if (nextBusiness) {
    const tpl = VENTURE_CATALOG.find((v) => v.id === nextBusiness?.id);
    if (tpl) {
      const regimeMult =
        state.economy.regime === 'durgunluk'
          ? 0.55
          : state.economy.regime === 'toparlanma'
            ? 1.25
            : 1.0;
      const litMult = 0.8 + (char.financialLiteracy / 100) * 0.45;
      const bizPnlTL = Math.round(
        normal(rng, tpl.expectedMonthlyMeanTL * regimeMult * litMult, tpl.monthlyStdDevTL)
      );
      const bizPnlKurus = toKurus(bizPnlTL);
      fin.cashKurus += bizPnlKurus;
      if (bizPnlKurus >= 0) {
        monthIncomeKurus += bizPnlKurus;
      } else {
        monthExpenseKurus += Math.abs(bizPnlKurus);
      }
      nextBusiness.totalProfitKurus += bizPnlKurus;
      nextBusiness.monthsActive += 1;
      pushTx('girisim', `${nextBusiness.name} Aylık ${bizPnlKurus >= 0 ? 'Kârı' : 'Zararı'}`, bizPnlKurus);
      pushLog(
        'karar',
        `${nextBusiness.name}: ${bizPnlKurus >= 0 ? `+${formatTRY(bizPnlKurus)} Kâr` : `${formatTRY(bizPnlKurus)} Zarar`}`,
        bizPnlKurus >= 0
          ? `İşletmen bu ay pozitif nakit üretti (Kümülatif: ${formatTRY(nextBusiness.totalProfitKurus)}).`
          : `Piyasa koşulları nedeniyle işletmen bu ay zarar yazdı (Kümülatif: ${formatTRY(nextBusiness.totalProfitKurus)}).`,
        bizPnlKurus >= 0 ? 'good' : 'bad',
        bizPnlKurus
      );
    }
  }

  if (overtimeBonusKurus > 0) {
    wb.happiness = clampWellbeing(wb.happiness - 5);
    wb.socialScore = clampWellbeing(wb.socialScore - 3);
    pushLog(
      'karar',
      'Ek Mesai / Ek Gelir',
      `Bu ay ekstra çalışarak ${formatTRY(overtimeBonusKurus)} ek gelir elde ettin (Mutluluk -5, Sosyal -3).`,
      'good',
      overtimeBonusKurus
    );
  }

  if (decisions.studyFinance) {
    const prevLit = char.financialLiteracy;
    char.financialLiteracy = Math.min(100, char.financialLiteracy + 2);
    wb.happiness = clampWellbeing(wb.happiness - 1);
    if (char.financialLiteracy > prevLit) {
      pushLog(
        'karar',
        'Finansal Okuryazarlık Çalışması',
        `Finansal bilincin ${prevLit} → ${char.financialLiteracy} seviyesine yükseldi.`,
        'good'
      );
    }
  }

  // 4. Aylık Düzenli Giderler, Yaşam Tarzı ve Sosyal Aktivite Seçimi
  const lifestyleMultiplier =
    decisions.lifestyleLevel === 'tasarruflu'
      ? 0.85
      : decisions.lifestyleLevel === 'rahat'
        ? 1.25
        : 1.0;

  const livingExpenseKurus = roundKurus(fin.baseMonthlyExpensesKurus * lifestyleMultiplier);
  const socialChoice: SocialActivityLevel = decisions.socialActivity ?? 'arkadaslarla_takil';
  const socialCfg = SOCIAL_ACTIVITY_CONFIG[socialChoice];
  const totalLivingAndRent = livingExpenseKurus + fin.rentKurus + socialCfg.costKurus;
  monthExpenseKurus += totalLivingAndRent;
  fin.cashKurus -= totalLivingAndRent;
  pushTx('gider', 'Yaşam, Kira & Sosyal Giderler', -totalLivingAndRent);

  // Sosyal çevre kişilerinin ilişki puanı güncellemesi & vadesi geçen arkadaş borcu kontrolü
  const affinityNudge =
    socialChoice === 'evde_kal' ? -2 : socialChoice === 'hediye_jest' ? 6 : 3;
  const nextContacts = (state.contacts ?? []).map((c) => {
    let nextAff = Math.max(0, Math.min(100, c.affinity + affinityNudge));
    if (c.owedToThemKurus > 0 && c.debtDueMonth !== undefined && state.currentMonth >= c.debtDueMonth) {
      nextAff = Math.max(0, nextAff - 12);
      wb.socialScore = clampWellbeing(wb.socialScore - 5);
      pushLog(
        'uyari',
        `${c.name}'a Olan Borcun Vadesi Geçti!`,
        `${formatTRY(c.owedToThemKurus)} tutarındaki borcunu zamanında ödemediğin için ${c.name} ile ilişkin -12 düştü.`,
        'bad'
      );
    }
    return { ...c, affinity: nextAff };
  });

  wb.socialScore = clampWellbeing(wb.socialScore + socialCfg.socialDelta);
  wb.happiness = clampWellbeing(wb.happiness + socialCfg.happinessDelta);
  if (socialChoice === 'evde_kal' && char.hasPartner) {
    wb.socialScore = clampWellbeing(wb.socialScore - 2);
  }

  if (socialChoice === 'evde_kal') {
    pushLog(
      'sosyal',
      'Sosyal Hayat: Evde Kaldın',
      `Sosyal harcama yapmadın ama çevrenden uzaklaştın (Sosyal ${socialCfg.socialDelta}, Mutluluk ${socialCfg.happinessDelta}).`,
      'warn'
    );
  } else if (socialChoice === 'hediye_jest') {
    pushLog(
      'sosyal',
      'Sosyal Hayat: Hediye & Özel Buluşma',
      `Sevdiklerine vakit ve bütçe ayırdın (${formatTRY(socialCfg.costKurus)} → Sosyal +${socialCfg.socialDelta}, Mutluluk +${socialCfg.happinessDelta}).`,
      'good',
      -socialCfg.costKurus
    );
  }

  if (decisions.lifestyleLevel === 'tasarruflu') {
    wb.happiness = clampWellbeing(wb.happiness - 4);
    const savedVsStd = fin.baseMonthlyExpensesKurus - livingExpenseKurus;
    pushLog(
      'karar',
      'Tasarruflu Ay Geçirdin',
      `Harcamalarını kısarak ${formatTRY(savedVsStd)} tasarruf ettin ancak kısıtlı yaşam mutluluğunu -4 düşürdü.`,
      'info'
    );
  } else if (decisions.lifestyleLevel === 'rahat') {
    wb.happiness = clampWellbeing(wb.happiness + 6);
    wb.socialScore = clampWellbeing(wb.socialScore + 2);
    const extraSpent = livingExpenseKurus - fin.baseMonthlyExpensesKurus;
    pushLog(
      'karar',
      'Rahat Harcama Düzeyi',
      `Konforlu yaşam bütçene +${formatTRY(extraSpent)} ekledi ama mutluluğun +6, sosyal skorun +2 arttı.`,
      'warn'
    );
  } else {
    wb.happiness = clampWellbeing(wb.happiness + 1);
  }

  // Aktif süreli etkiler
  const nextActiveEffects: ActiveEffect[] = [];
  for (const eff of state.activeEffects) {
    if (eff.monthlyCashDeltaKurus >= 0) {
      monthIncomeKurus += eff.monthlyCashDeltaKurus;
    } else {
      monthExpenseKurus += Math.abs(eff.monthlyCashDeltaKurus);
    }
    fin.cashKurus += eff.monthlyCashDeltaKurus;
    if (eff.remainingMonths > 1) {
      nextActiveEffects.push({ ...eff, remainingMonths: eff.remainingMonths - 1 });
    }
  }

  // 5. Kredi Amortismanı ve Ekstra Borç Ödemesi
  let extraLoanPool = Math.max(0, roundKurus(decisions.extraLoanPaymentKurus));
  const updatedLoans = [];
  for (const loan of fin.loans) {
    if (loan.remainingPrincipalKurus <= 0 || loan.remainingMonths <= 0) continue;
    const step = stepLoanAmortization(loan, extraLoanPool);
    const extraUsed = Math.max(
      0,
      step.principalPaidKurus -
        Math.max(0, Math.min(loan.monthlyPaymentKurus, loan.remainingPrincipalKurus + step.interestKurus) - step.interestKurus)
    );
    extraLoanPool = Math.max(0, extraLoanPool - extraUsed);

    if (fin.cashKurus >= step.paymentKurus) {
      fin.cashKurus -= step.paymentKurus;
      monthExpenseKurus += step.paymentKurus;
      monthInterestPaidKurus += step.interestKurus;
      fin.paymentHistoryScore = Math.min(100, fin.paymentHistoryScore + 0.6);

      if (step.remainingPrincipalKurus > 0) {
        updatedLoans.push({
          ...loan,
          remainingPrincipalKurus: step.remainingPrincipalKurus,
          remainingMonths: step.remainingMonths,
        });
      } else {
        pushLog(
          'kredi',
          `${loan.name} Tamamen Kapandı!`,
          `Son taksit (${formatTRY(step.paymentKurus)}) ödendi ve bu kredi borcu sıfırlandı.`,
          'good',
          -step.paymentKurus
        );
      }
    } else {
      // Yetersiz nakit: Taksit ödenemedi -> gecikme cezası ve kredi skoru düşüşü
      const penaltyInterest = step.interestKurus;
      monthInterestPaidKurus += penaltyInterest;
      fin.paymentHistoryScore = Math.max(0, fin.paymentHistoryScore - 10);
      updatedLoans.push({
        ...loan,
        remainingPrincipalKurus: loan.remainingPrincipalKurus + penaltyInterest,
        missedPayments: loan.missedPayments + 1,
      });
      pushLog(
        'uyari',
        `${loan.name} Taksiti Ödenemedi!`,
        `Yetersiz nakit nedeniyle ${formatTRY(step.paymentKurus)} tutarındaki taksit gecikti. +${formatTRY(penaltyInterest)} gecikme faizi eklendi.`,
        'bad'
      );
    }
  }
  fin.loans = updatedLoans;

  // 6. Kredi Kartı Ödemesi
  if (fin.creditCard.hasCard && fin.creditCard.balanceKurus > 0) {
    let intendedCardPay = 0;
    const minPay = calculateCardMinimumPayment(fin.creditCard);
    if (decisions.cardPaymentStrategy === 'tam') {
      intendedCardPay = fin.creditCard.balanceKurus;
    } else if (decisions.cardPaymentStrategy === 'asgari') {
      intendedCardPay = minPay;
    } else {
      intendedCardPay = Math.max(minPay, roundKurus(decisions.cardExtraPaymentKurus));
    }
    const affordableCardPay = Math.max(0, Math.min(intendedCardPay, Math.max(0, fin.cashKurus)));
    const cardResult = processCreditCardPayment(fin.creditCard, affordableCardPay);

    fin.cashKurus -= cardResult.paidKurus;
    monthExpenseKurus += cardResult.paidKurus;
    monthInterestPaidKurus += cardResult.interestChargedKurus;
    fin.creditCard = {
      ...fin.creditCard,
      balanceKurus: cardResult.newBalanceKurus,
      consecutiveMinOrMissed: cardResult.consecutiveMinOrMissed,
      isDelinquent: cardResult.isDelinquent,
    };

    if (cardResult.isMinPaid) {
      fin.paymentHistoryScore = Math.min(100, fin.paymentHistoryScore + 0.4);
      if (cardResult.interestChargedKurus === 0) {
        pushLog(
          'kredi',
          'Kredi Kartı Tam Ödendi',
          `${formatTRY(cardResult.paidKurus)} ödendi; hiç kart faizi ödemedin.`,
          'good',
          -cardResult.paidKurus
        );
      } else {
        pushLog(
          'kredi',
          'Kredi Kartı Kısmi / Asgari Ödeme',
          `${formatTRY(cardResult.paidKurus)} ödendi; kalan bakiyeye ${formatTRY(cardResult.interestChargedKurus)} faiz işledi.`,
          'warn',
          -cardResult.paidKurus
        );
      }
    } else {
      fin.paymentHistoryScore = Math.max(0, fin.paymentHistoryScore - 8);
      pushLog(
        'uyari',
        'Kredi Kartı Asgari Ödeme Yapılamadı!',
        `Nakit yetersizliği nedeniyle kart ödemesi eksik kaldı (${formatTRY(cardResult.interestChargedKurus)} gecikme/akdi faiz).`,
        'bad'
      );
    }
  }

  // 7. Yeni Yatırım Ekleme (Mevcut pozitif nakitten)
  const totalAddRequested =
    Math.max(0, roundKurus(decisions.depositAddKurus)) +
    Math.max(0, roundKurus(decisions.stockAddKurus)) +
    Math.max(0, roundKurus(decisions.goldAddKurus));
  if (totalAddRequested > 0 && fin.cashKurus > 0) {
    const scale = Math.min(1, fin.cashKurus / totalAddRequested);
    const addDep = roundKurus(Math.max(0, decisions.depositAddKurus) * scale);
    const addStk = roundKurus(Math.max(0, decisions.stockAddKurus) * scale);
    const addGld = roundKurus(Math.max(0, decisions.goldAddKurus) * scale);
    const actualAdded = addDep + addStk + addGld;
    fin.cashKurus -= actualAdded;
    fin.investments.mevduatKurus += addDep;
    fin.investments.hisseKurus += addStk;
    fin.investments.altinDovizKurus += addGld;
    fin.totalSavedKurus += actualAdded;
    if (actualAdded > 0) {
      pushLog(
        'yatirim',
        `Portföye Yatırım Yapıldı (${formatTRY(actualAdded)})`,
        `Mevduat +${formatTRY(addDep)}, Hisse +${formatTRY(addStk)}, Altın/Döviz +${formatTRY(addGld)}.`,
        'info',
        -actualAdded
      );
    }
  }

  // 8. Yatırım Getirileri (Bileşik Aylık Getiri)
  const stockReturnRate = normal(
    rng,
    state.economy.regime === 'durgunluk' ? -0.005 : 0.032,
    0.055
  );
  const goldReturnRate = normal(rng, state.economy.monthlyInflation + 0.003, 0.022);
  const depositGain = roundKurus(fin.investments.mevduatKurus * state.economy.monthlyDepositRate);
  const stockGain = roundKurus(fin.investments.hisseKurus * stockReturnRate);
  const goldGain = roundKurus(fin.investments.altinDovizKurus * goldReturnRate);

  fin.investments.mevduatKurus = Math.max(0, fin.investments.mevduatKurus + depositGain);
  fin.investments.hisseKurus = Math.max(0, fin.investments.hisseKurus + stockGain);
  fin.investments.altinDovizKurus = Math.max(0, fin.investments.altinDovizKurus + goldGain);

  const investmentReturnTotal = depositGain + stockGain + goldGain;
  if (investmentReturnTotal > 0) {
    monthIncomeKurus += investmentReturnTotal;
  }
  if (depositGain !== 0 || stockGain !== 0 || goldGain !== 0) {
    const parts: string[] = [];
    if (depositGain !== 0) parts.push(`Mevduat ${depositGain >= 0 ? '+' : ''}${formatTRY(depositGain)}`);
    if (stockGain !== 0) parts.push(`Hisse ${stockGain >= 0 ? '+' : ''}${formatTRY(stockGain)}`);
    if (goldGain !== 0) parts.push(`Altın/Döviz ${goldGain >= 0 ? '+' : ''}${formatTRY(goldGain)}`);
    pushLog(
      'yatirim',
      `Yatırım Getirileri (${investmentReturnTotal >= 0 ? '+' : ''}${formatTRY(investmentReturnTotal)})`,
      parts.join(' • '),
      investmentReturnTotal >= 0 ? 'good' : 'warn'
    );
  }

  // 9. Makro Ekonomi Adımı & Enflasyon Güncellemesi
  const nextEconomy = stepMacroEconomy(rng, state.economy, difficulty);
  if (nextEconomy.regime !== state.economy.regime) {
    const regimeNames: Record<MacroEconomyState['regime'], string> = {
      istikrar: 'İstikrarlı',
      enflasyonist: 'Enflasyonist',
      durgunluk: 'Durgunluk',
      toparlanma: 'Toparlanma',
    };
    pushLog(
      'ekonomi',
      `Ekonomik Rejim Değişti: ${regimeNames[nextEconomy.regime]}`,
      `Ekonomi ${regimeNames[state.economy.regime]} dönemden ${regimeNames[nextEconomy.regime]} döneme geçti. Aylık enflasyon %${(nextEconomy.monthlyInflation * 100).toFixed(1)}.`,
      nextEconomy.regime === 'enflasyonist' || nextEconomy.regime === 'durgunluk' ? 'warn' : 'info'
    );
  }
  // Yaşam giderleri aylık enflasyon oranında artar
  fin.baseMonthlyExpensesKurus = roundKurus(
    fin.baseMonthlyExpensesKurus * (1 + nextEconomy.monthlyInflation)
  );
  // Her 6 ayda bir kısmi enflasyon maaş düzeltmesi (işsiz hariç)
  if (state.currentMonth % 6 === 0 && fin.monthlyNetSalaryKurus > 0) {
    const semiAnnualAdj = 1 + nextEconomy.monthlyInflation * 4.2;
    fin.monthlyNetSalaryKurus = roundKurus(fin.monthlyNetSalaryKurus * semiAnnualAdj);
    pushLog(
      'ekonomi',
      '6 Aylık Enflasyon Maaş Güncellemesi',
      `Maaşın enflasyon düzeltmesiyle ${formatTRY(fin.monthlyNetSalaryKurus)}/ay seviyesine güncellendi.`,
      'good'
    );
  }

  // 10. Toplamlar, Nakit Akışı, Kredi Skoru ve Temerrüt Riski
  const netCashFlowKurus = calculateNetCashFlow(monthIncomeKurus, monthExpenseKurus);
  fin.totalIncomeKurus += monthIncomeKurus;
  fin.totalExpenseKurus += monthExpenseKurus;
  fin.totalInterestPaidKurus += monthInterestPaidKurus;

  if (fin.cashKurus < 0) {
    fin.consecutiveNegativeCashMonths += 1;
    wb.happiness = clampWellbeing(wb.happiness - 3);
    pushLog(
      'uyari',
      `Likidite Uyarısı (${fin.consecutiveNegativeCashMonths}. Ay Negatif Nakit)`,
      `Nakit bakiyen ${formatTRY(fin.cashKurus)}. Acil durum için İhtiyaç Kredisi çekebilir veya yatırımlarından nakit bozdurabilirsin.`,
      'bad'
    );
  } else {
    fin.consecutiveNegativeCashMonths = 0;
  }

  // Mutluluk ve Sosyal Skor eşik kontrolü
  if (wb.happiness < wb.minHappinessThreshold || wb.socialScore < wb.minSocialThreshold) {
    wb.consecutiveLowWellbeingMonths += 1;
    pushLog(
      'uyari',
      `Tükenmişlik / Sosyal Risk (${wb.consecutiveLowWellbeingMonths}/3 Ay)`,
      `Mutluluk (${wb.happiness}/${wb.minHappinessThreshold}) veya Sosyal Skor (${wb.socialScore}/${wb.minSocialThreshold}) kritik eşiğin altında! 3 ay üst üste sürerse oyunu kaybedersin.`,
      'bad'
    );
  } else {
    wb.consecutiveLowWellbeingMonths = 0;
  }

  const happinessDeltaTotal = wb.happiness - prevHappiness;
  const socialDeltaTotal = wb.socialScore - prevSocial;

  const contactDebtKurus = nextContacts.reduce((s, c) => s + c.owedToThemKurus, 0);
  const totalDebtKurus =
    fin.loans.reduce((s, l) => s + l.remainingPrincipalKurus, 0) +
    fin.creditCard.balanceKurus +
    contactDebtKurus;
  const totalInvestmentsKurus =
    fin.investments.mevduatKurus +
    fin.investments.hisseKurus +
    fin.investments.altinDovizKurus;
  const netWorthKurus = calculateNetWorth(fin.cashKurus, totalInvestmentsKurus, totalDebtKurus);

  fin.creditScore = calculateCreditScore(fin);
  const scoreDelta = fin.creditScore - prevCreditScore;
  const pd = calculateDefaultProbability(fin);

  // Ay sonu özet satırı (günlükte en üstte görünür)
  monthEntries.unshift({
    id: `m${state.currentMonth}-summary`,
    monthIndex: state.currentMonth,
    ageYears: char.ageYears,
    ageMonths: char.ageMonths,
    category: 'ekonomi',
    title: `Ay ${state.currentMonth} Kapandı — Net Akış: ${netCashFlowKurus >= 0 ? '+' : ''}${formatTRY(netCashFlowKurus)}`,
    detail: `Gelir ${formatTRY(monthIncomeKurus)} • Gider ${formatTRY(monthExpenseKurus)} • Skor ${fin.creditScore} (${scoreDelta >= 0 ? '+' : ''}${scoreDelta}) • Mutluluk ${wb.happiness} • Sosyal ${wb.socialScore}.`,
    tone: netCashFlowKurus >= 0 ? 'good' : 'bad',
    cashDeltaKurus: netCashFlowKurus,
    scoreDelta,
    happinessDelta: happinessDeltaTotal,
    socialDelta: socialDeltaTotal,
  });

  // Yaş ilerlemesi
  let nextAgeMonths = char.ageMonths + 1;
  let nextAgeYears = char.ageYears;
  if (nextAgeMonths >= 12) {
    nextAgeMonths = 0;
    nextAgeYears += 1;
  }
  char.ageMonths = nextAgeMonths;
  char.ageYears = nextAgeYears;

  // Finansal istikrar sayacı
  const nextStabilityCount =
    netCashFlowKurus >= 0 && fin.cashKurus >= toKurus(5000)
      ? state.stabilityMonthsCount + 1
      : 0;

  const auditRecord: MonthlyAuditRecord = {
    monthIndex: state.currentMonth,
    ageYears: char.ageYears,
    ageMonths: char.ageMonths,
    incomeKurus: monthIncomeKurus,
    expenseKurus: monthExpenseKurus,
    interestPaidKurus: monthInterestPaidKurus,
    netCashFlowKurus,
    endingCashKurus: fin.cashKurus,
    totalDebtKurus,
    totalInvestmentsKurus,
    mevduatKurus: fin.investments.mevduatKurus,
    hisseKurus: fin.investments.hisseKurus,
    altinDovizKurus: fin.investments.altinDovizKurus,
    depositGainKurus: depositGain,
    stockGainKurus: stockGain,
    goldGainKurus: goldGain,
    netWorthKurus,
    creditScore: fin.creditScore,
    defaultProbability: pd,
    monthlyInflation: nextEconomy.monthlyInflation,
    happiness: wb.happiness,
    socialScore: wb.socialScore,
    eventsTriggered: triggeredTitles,
    note: netCashFlowKurus >= 0 ? 'Pozitif nakit akışı' : 'Negatif nakit akışı',
    entries: monthEntries,
  };

  // 11. Kazanma / Kaybetme Koşulları Kontrolü
  const outcome = evaluateOutcome(
    state,
    fin,
    wb,
    totalDebtKurus,
    totalInvestmentsKurus,
    nextStabilityCount,
    pd
  );

  const nextMonth = state.currentMonth + 1;
  const nextEvents: GameEvent[] =
    outcome.status === 'playing'
      ? generateMonthlyEvents(rng, char, fin, nextEconomy, state.mode)
      : [];

  return {
    ...state,
    difficulty,
    rngState: rng.getState(),
    currentMonth: nextMonth,
    character: char,
    finance: fin,
    wellbeing: wb,
    contacts: nextContacts,
    business: nextBusiness,
    transactions: [...monthTxs, ...(state.transactions ?? [])].slice(0, 80),
    economy: nextEconomy,
    stabilityMonthsCount: nextStabilityCount,
    pendingEvents: nextEvents,
    activeEffects: nextActiveEffects,
    history: [...state.history, auditRecord],
    lifeLog: [...monthEntries, ...(state.lifeLog ?? [])].slice(0, 120),
    outcome,
    updatedAtIso: new Date().toISOString(),
  };
}

function evaluateOutcome(
  state: SimulationState,
  fin: SimulationState['finance'],
  wb: WellbeingState,
  totalDebtKurus: Kurus,
  totalInvestmentsKurus: Kurus,
  stabilityMonthsCount: number,
  pd: number
): SimulationState['outcome'] {
  // Kaybetme koşulları
  if (wb.consecutiveLowWellbeingMonths >= 3) {
    return {
      status: 'lost',
      reason: `Tükenmişlik / Sosyal İzolasyon: Mutluluk (${wb.happiness}) veya Sosyal Skor (${wb.socialScore}) 3 ay üst üste kritik eşiğin altında kaldı.`,
    };
  }
  if (fin.consecutiveNegativeCashMonths >= 4 && fin.cashKurus < -toKurus(15000)) {
    return {
      status: 'lost',
      reason: 'İflas: 4 ay üst üste sürdürülemeyen negatif nakit akışı ve karşılanamayan nakit açığı.',
    };
  }
  if (fin.creditCard.isDelinquent && fin.loans.some((l) => l.missedPayments >= 3)) {
    return {
      status: 'lost',
      reason: 'Yasal Takip / Temerrüt: Kredi taksitleri ve kredi kartı borcu ödenemedi.',
    };
  }
  if (pd >= 0.88 && fin.cashKurus < 0) {
    return {
      status: 'lost',
      reason: 'Yüksek Temerrüt Riski: Borç/gelir dengesi sürdürülemez seviyeye ulaştı.',
    };
  }

  // Kazanma koşulları (ana hedefe ulaşma + mutluluk ve sosyal skor eşiklerinin üstünde olma)
  const wellbeingHealthy =
    wb.happiness >= wb.minHappinessThreshold && wb.socialScore >= wb.minSocialThreshold;
  const goal = state.goal;
  if (wellbeingHealthy && goal.type === 'borc_sifirla' && totalDebtKurus === 0 && fin.cashKurus >= 0) {
    return {
      status: 'won',
      reason: 'Tebrikler! Tüm borçlarını sıfırladın ve sağlıklı bir hayat dengesiyle borçsuzluğa ulaştın.',
    };
  }
  if (wellbeingHealthy && goal.type === 'kredi_skoru_1500' && fin.creditScore >= (goal.targetScore ?? 1500)) {
    return {
      status: 'won',
      reason: `Tebrikler! Kredi skorunu ${fin.creditScore} seviyesine çıkararak hedefini başardın.`,
    };
  }
  if (
    wellbeingHealthy &&
    goal.type === 'ev_pesinati' &&
    fin.cashKurus + totalInvestmentsKurus - totalDebtKurus >= (goal.targetAmountKurus ?? toKurus(350000))
  ) {
    return {
      status: 'won',
      reason: 'Tebrikler! Ev peşinatı için gereken net birikim hedefine ulaştın.',
    };
  }
  if (
    wellbeingHealthy &&
    goal.type === 'yatirim_birikimi' &&
    totalInvestmentsKurus >= (goal.targetAmountKurus ?? toKurus(300000))
  ) {
    return {
      status: 'won',
      reason: 'Tebrikler! Hedeflenen yatırım portföyü büyüklüğüne ulaştın.',
    };
  }
  if (
    wellbeingHealthy &&
    goal.type === 'finansal_istikrar' &&
    stabilityMonthsCount >= (goal.targetStabilityMonths ?? 12)
  ) {
    return {
      status: 'won',
      reason: `Tebrikler! ${stabilityMonthsCount} ay kesintisiz finansal istikrar sağladın.`,
    };
  }

  // Süre dolduysa hedef tamamlanamadı
  if (state.currentMonth >= state.maxMonths) {
    return {
      status: 'lost',
      reason: `Süre Doldu: ${state.maxMonths} aylık simülasyon süresinde ana hedefe (${goal.title}) ulaşılamadı.`,
    };
  }

  return { status: 'playing', reason: '' };
}
