import type {
  BankTransaction,
  BusinessVenture,
  InvestmentAsset,
  Kurus,
  LifeLogEntry,
  SimulationState,
  VentureId,
} from '../../types/index.ts';
import { bernoulli } from '../random/distributions.ts';
import { SeededRNG } from '../random/prng.ts';
import { formatTRY, roundKurus, toKurus } from './money.ts';

const ASSET_NAMES: Record<InvestmentAsset, string> = {
  mevduat: 'Vadeli Mevduat',
  hisse: 'Hisse Senedi',
  altinDoviz: 'Altın / Döviz',
};

/**
 * Tekil yatırım aracını (Mevduat, Hisse veya Altın/Döviz) ayrı ayrı anında alım veya satım yapar.
 */
export function tradeInvestment(
  state: SimulationState,
  asset: InvestmentAsset,
  side: 'buy' | 'sell',
  amountKurus: Kurus
): SimulationState {
  if (state.outcome.status !== 'playing') return state;
  const req = Math.max(0, roundKurus(amountKurus));
  if (req <= 0) return state;

  const inv = { ...state.finance.investments };
  let cash = state.finance.cashKurus;
  let actual = 0;

  if (side === 'buy') {
    actual = Math.min(Math.max(0, cash), req);
    if (actual <= 0) return state;
    cash -= actual;
    if (asset === 'mevduat') inv.mevduatKurus += actual;
    else if (asset === 'hisse') inv.hisseKurus += actual;
    else inv.altinDovizKurus += actual;
  } else {
    const currentHolding =
      asset === 'mevduat'
        ? inv.mevduatKurus
        : asset === 'hisse'
          ? inv.hisseKurus
          : inv.altinDovizKurus;
    actual = Math.min(currentHolding, req);
    if (actual <= 0) return state;
    cash += actual;
    if (asset === 'mevduat') inv.mevduatKurus -= actual;
    else if (asset === 'hisse') inv.hisseKurus -= actual;
    else inv.altinDovizKurus -= actual;
  }

  const label = `${ASSET_NAMES[asset]} ${side === 'buy' ? 'Alımı' : 'Satışı'}`;
  const cashDelta = side === 'buy' ? -actual : actual;

  const tx: BankTransaction = {
    id: `tx-inv-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    type: 'yatirim',
    label,
    amountKurus: cashDelta,
    balanceAfterKurus: cash,
  };

  const log: LifeLogEntry = {
    id: `log-inv-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    ageYears: state.character.ageYears,
    ageMonths: state.character.ageMonths,
    category: 'yatirim',
    title: `${label} (${formatTRY(actual)})`,
    detail:
      side === 'buy'
        ? `Nakit hesabından ${ASSET_NAMES[asset]} hesabına ${formatTRY(actual)} aktarıldı.`
        : `${ASSET_NAMES[asset]} bozdurularak vadesiz nakit hesabına ${formatTRY(actual)} aktarıldı.`,
    tone: 'info',
    cashDeltaKurus: cashDelta,
  };

  return {
    ...state,
    finance: {
      ...state.finance,
      cashKurus: cash,
      investments: inv,
      totalSavedKurus:
        side === 'buy' ? state.finance.totalSavedKurus + actual : state.finance.totalSavedKurus,
    },
    transactions: [tx, ...(state.transactions ?? [])].slice(0, 80),
    lifeLog: [log, ...(state.lifeLog ?? [])].slice(0, 120),
    updatedAtIso: new Date().toISOString(),
  };
}

export interface VentureTemplate {
  id: VentureId;
  name: string;
  description: string;
  capitalKurus: Kurus;
  minLiteracy: number;
  expectedMonthlyMeanTL: number;
  monthlyStdDevTL: number;
}

export const VENTURE_CATALOG: VentureTemplate[] = [
  {
    id: 'eticaret',
    name: 'E-Ticaret / Mikro Mağaza',
    description: 'Düşük sermayeli çevrimiçi satış girişimi. Orta risk, aylık dalgalı ek nakit akışı.',
    capitalKurus: toKurus(35_000),
    minLiteracy: 35,
    expectedMonthlyMeanTL: 4500,
    monthlyStdDevTL: 5500,
  },
  {
    id: 'danismanlik',
    name: 'Dijital / Danışmanlık Stüdyosu',
    description: 'Bilgi ve uzmanlık odaklı girişim (Okuryazarlık 55+). Yüksek marj, orta sermaye.',
    capitalKurus: toKurus(50_000),
    minLiteracy: 55,
    expectedMonthlyMeanTL: 7500,
    monthlyStdDevTL: 6500,
  },
  {
    id: 'kafe',
    name: 'Kafe / Mahalle Büfesi Ortaklığı',
    description: 'Yüksek sermayeli fiziksel işletme. İyi dönemlerde yüksek kâr, durgunlukta zarar riski.',
    capitalKurus: toKurus(90_000),
    minLiteracy: 45,
    expectedMonthlyMeanTL: 10500,
    monthlyStdDevTL: 11000,
  },
];

export function startBusinessVenture(
  state: SimulationState,
  ventureId: VentureId
): SimulationState {
  if (state.outcome.status !== 'playing' || state.business) return state;
  const tpl = VENTURE_CATALOG.find((v) => v.id === ventureId);
  if (!tpl) return state;
  if (state.finance.cashKurus < tpl.capitalKurus) return state;
  if (state.character.financialLiteracy < tpl.minLiteracy) return state;

  const nextCash = state.finance.cashKurus - tpl.capitalKurus;
  const venture: BusinessVenture = {
    id: tpl.id,
    name: tpl.name,
    startedMonth: state.currentMonth,
    initialCapitalKurus: tpl.capitalKurus,
    totalProfitKurus: 0,
    monthsActive: 0,
  };

  const tx: BankTransaction = {
    id: `tx-biz-start-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    type: 'girisim',
    label: `Girişim Sermayesi: ${tpl.name}`,
    amountKurus: -tpl.capitalKurus,
    balanceAfterKurus: nextCash,
  };

  const log: LifeLogEntry = {
    id: `log-biz-start-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    ageYears: state.character.ageYears,
    ageMonths: state.character.ageMonths,
    category: 'karar',
    title: `Kendi İşini Kurdun: ${tpl.name}`,
    detail: `${formatTRY(tpl.capitalKurus)} başlangıç sermayesi yatırdın. Önümüzdeki aydan itibaren işletme kâr/zararı hesabına yansıyacak.`,
    tone: 'info',
    cashDeltaKurus: -tpl.capitalKurus,
  };

  return {
    ...state,
    finance: {
      ...state.finance,
      cashKurus: nextCash,
      totalExpenseKurus: state.finance.totalExpenseKurus + tpl.capitalKurus,
    },
    business: venture,
    transactions: [tx, ...(state.transactions ?? [])].slice(0, 80),
    lifeLog: [log, ...(state.lifeLog ?? [])].slice(0, 120),
    updatedAtIso: new Date().toISOString(),
  };
}

export function closeBusinessVenture(state: SimulationState): SimulationState {
  if (state.outcome.status !== 'playing' || !state.business) return state;
  const salvageKurus = roundKurus(state.business.initialCapitalKurus * 0.45);
  const nextCash = state.finance.cashKurus + salvageKurus;

  const tx: BankTransaction = {
    id: `tx-biz-close-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    type: 'girisim',
    label: `İşletme Devir Bedeli: ${state.business.name}`,
    amountKurus: salvageKurus,
    balanceAfterKurus: nextCash,
  };

  const log: LifeLogEntry = {
    id: `log-biz-close-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    ageYears: state.character.ageYears,
    ageMonths: state.character.ageMonths,
    category: 'karar',
    title: `İşletmeni Devrettin: ${state.business.name}`,
    detail: `Demirbaş ve devir bedeli olarak ${formatTRY(salvageKurus)} nakit hesabına aktarıldı.`,
    tone: 'warn',
    cashDeltaKurus: salvageKurus,
  };

  return {
    ...state,
    finance: {
      ...state.finance,
      cashKurus: nextCash,
    },
    business: null,
    transactions: [tx, ...(state.transactions ?? [])].slice(0, 80),
    lifeLog: [log, ...(state.lifeLog ?? [])].slice(0, 120),
    updatedAtIso: new Date().toISOString(),
  };
}

/**
 * Şans Oyunu / Bahis: Gerçekçi negatif beklenen değerli (E[X] = -%16.4) finansal gerçeklik.
 * %38 kazanma olasılığı ile 2.2x dönüş (net +1.2x), %62 kayıp (-1.0x).
 * Deterministik SeededRNG kullanır.
 */
export function playGamblingRound(
  state: SimulationState,
  stakeKurus: Kurus
): SimulationState {
  if (state.outcome.status !== 'playing') return state;
  const stake = Math.max(0, roundKurus(stakeKurus));
  if (stake <= 0 || state.finance.cashKurus < stake) return state;

  const rng = new SeededRNG(state.seed);
  rng.setState(state.rngState);

  const won = bernoulli(rng, 0.38);
  const netDeltaKurus = won ? roundKurus(stake * 1.2) : -stake;
  const nextCash = state.finance.cashKurus + netDeltaKurus;
  const happyDelta = won ? 6 : -7;

  const nextWb = state.wellbeing
    ? {
        ...state.wellbeing,
        happiness: Math.max(0, Math.min(100, state.wellbeing.happiness + happyDelta)),
      }
    : undefined;

  const tx: BankTransaction = {
    id: `tx-bet-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    type: 'sans',
    label: won ? 'Şans Oyunu Kazancı' : 'Şans Oyunu Kaybı',
    amountKurus: netDeltaKurus,
    balanceAfterKurus: nextCash,
  };

  const log: LifeLogEntry = {
    id: `log-bet-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    ageYears: state.character.ageYears,
    ageMonths: state.character.ageMonths,
    category: 'karar',
    title: won
      ? `Şans Oyunu Tuttu! (+${formatTRY(netDeltaKurus)})`
      : `Şans Oyununda Kaybettin (-${formatTRY(stake)})`,
    detail: won
      ? `Yatırdığın ${formatTRY(stake)} karşılığında net ${formatTRY(netDeltaKurus)} kazandın. Unutma: Kasa avantajı uzun vadede kaybettirir.`
      : `Yatırdığın ${formatTRY(stake)} gitti. Negatif beklenen değer uzun vadede birikimi eritir.`,
    tone: won ? 'warn' : 'bad',
    cashDeltaKurus: netDeltaKurus,
    happinessDelta: happyDelta,
  };

  return {
    ...state,
    rngState: rng.getState(),
    character: {
      ...state.character,
      financialLiteracy: Math.max(1, state.character.financialLiteracy - 1),
    },
    finance: {
      ...state.finance,
      cashKurus: nextCash,
      totalIncomeKurus:
        netDeltaKurus > 0 ? state.finance.totalIncomeKurus + netDeltaKurus : state.finance.totalIncomeKurus,
      totalExpenseKurus:
        netDeltaKurus < 0 ? state.finance.totalExpenseKurus + Math.abs(netDeltaKurus) : state.finance.totalExpenseKurus,
    },
    wellbeing: nextWb,
    transactions: [tx, ...(state.transactions ?? [])].slice(0, 80),
    lifeLog: [log, ...(state.lifeLog ?? [])].slice(0, 120),
    updatedAtIso: new Date().toISOString(),
  };
}
