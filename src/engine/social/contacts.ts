import type {
  BankTransaction,
  CharacterProfile,
  Kurus,
  LifeLogEntry,
  SimulationState,
  SocialContact,
} from '../../types/index.ts';
import { formatTRY, roundKurus, toKurus } from '../finance/money.ts';
import { SeededRNG } from '../random/prng.ts';

const CONTACT_NAMES = [
  'Kaan', 'Melis', 'Oğuz', 'Derya', 'Barış', 'Ceren',
  'Serkan', 'Pınar', 'Umut', 'Buse', 'Volkan', 'Seda',
  'Murat', 'Gizem', 'Alper', 'Berna',
];

export function generateInitialContacts(
  rng: SeededRNG,
  character: CharacterProfile
): SocialContact[] {
  const pool = [...CONTACT_NAMES];
  const pickUnique = (): string => {
    const idx = rng.intRange(0, pool.length - 1);
    const [name] = pool.splice(idx, 1);
    return name ?? 'Arkadaş';
  };

  const contacts: SocialContact[] = [];

  if (character.maritalStatus === 'evli') {
    contacts.push({
      id: 'contact-1',
      name: pickUnique(),
      relation: 'es',
      affinity: rng.intRange(68, 86),
      owedToThemKurus: 0,
    });
  } else if (character.hasPartner) {
    contacts.push({
      id: 'contact-1',
      name: pickUnique(),
      relation: 'sevgili',
      affinity: rng.intRange(62, 82),
      owedToThemKurus: 0,
    });
  } else {
    contacts.push({
      id: 'contact-1',
      name: pickUnique(),
      relation: 'arkadas',
      affinity: rng.intRange(58, 80),
      owedToThemKurus: 0,
    });
  }

  contacts.push(
    {
      id: 'contact-2',
      name: pickUnique(),
      relation: 'arkadas',
      affinity: rng.intRange(54, 78),
      owedToThemKurus: 0,
    },
    {
      id: 'contact-3',
      name: pickUnique(),
      relation: 'arkadas',
      affinity: rng.intRange(48, 74),
      owedToThemKurus: 0,
    }
  );

  return contacts;
}

/**
 * İlişki puanına göre bu kişiden borç istenebilecek maksimum tutar.
 */
export function getMaxBorrowFromContact(contact: SocialContact): Kurus {
  if (contact.owedToThemKurus > 0) return 0;
  if (contact.affinity >= 80) return toKurus(25_000);
  if (contact.affinity >= 65) return toKurus(15_000);
  if (contact.affinity >= 55) return toKurus(8_000);
  return 0;
}

export function interactWithContact(
  state: SimulationState,
  contactId: string,
  action: 'kahve' | 'hediye'
): SimulationState {
  if (state.outcome.status !== 'playing') return state;
  const contacts = state.contacts ?? [];
  const target = contacts.find((c) => c.id === contactId);
  if (!target) return state;

  const costKurus = action === 'hediye' ? toKurus(2000) : toKurus(750);
  const affinityGain = action === 'hediye' ? 14 : 7;
  const socialGain = action === 'hediye' ? 6 : 3;
  const happyGain = action === 'hediye' ? 5 : 2;

  if (state.finance.cashKurus < costKurus) return state;

  const nextCash = state.finance.cashKurus - costKurus;
  const nextContacts = contacts.map((c) =>
    c.id === contactId
      ? { ...c, affinity: Math.min(100, c.affinity + affinityGain) }
      : c
  );

  const nextWb = state.wellbeing
    ? {
        ...state.wellbeing,
        happiness: Math.min(100, state.wellbeing.happiness + happyGain),
        socialScore: Math.min(100, state.wellbeing.socialScore + socialGain),
      }
    : undefined;

  const label =
    action === 'hediye'
      ? `${target.name} için hediye aldın`
      : `${target.name} ile kahve / buluşma`;

  const tx: BankTransaction = {
    id: `tx-soc-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    type: 'sosyal',
    label,
    amountKurus: -costKurus,
    balanceAfterKurus: nextCash,
  };

  const log: LifeLogEntry = {
    id: `log-soc-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    ageYears: state.character.ageYears,
    ageMonths: state.character.ageMonths,
    category: 'sosyal',
    title: label,
    detail: `${target.name} ile ilişkin +${affinityGain} güçlendi (Yeni puan: ${Math.min(100, target.affinity + affinityGain)}/100).`,
    tone: 'good',
    cashDeltaKurus: -costKurus,
    happinessDelta: happyGain,
    socialDelta: socialGain,
  };

  return {
    ...state,
    finance: {
      ...state.finance,
      cashKurus: nextCash,
      totalExpenseKurus: state.finance.totalExpenseKurus + costKurus,
    },
    wellbeing: nextWb,
    contacts: nextContacts,
    transactions: [tx, ...(state.transactions ?? [])].slice(0, 80),
    lifeLog: [log, ...(state.lifeLog ?? [])].slice(0, 120),
    updatedAtIso: new Date().toISOString(),
  };
}

/**
 * Arkadaş / Sevgili / Eşten faizsiz ama 3 ay vadeli güvene dayalı borç isteme.
 * Muhasebe: Nakit ve borç artar, kazanılmış gelir (totalIncomeKurus) artmaz.
 */
export function borrowFromContact(
  state: SimulationState,
  contactId: string,
  amountKurus: Kurus
): SimulationState {
  if (state.outcome.status !== 'playing') return state;
  const contacts = state.contacts ?? [];
  const target = contacts.find((c) => c.id === contactId);
  if (!target) return state;

  const maxAllowed = getMaxBorrowFromContact(target);
  const req = roundKurus(amountKurus);
  if (maxAllowed <= 0 || req <= 0 || req > maxAllowed) return state;

  const nextCash = state.finance.cashKurus + req;
  const dueMonth = state.currentMonth + 3;
  const nextContacts = contacts.map((c) =>
    c.id === contactId
      ? {
          ...c,
          affinity: Math.max(0, c.affinity - 6),
          owedToThemKurus: c.owedToThemKurus + req,
          debtDueMonth: dueMonth,
        }
      : c
  );

  const tx: BankTransaction = {
    id: `tx-borrow-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    type: 'kredi',
    label: `${target.name}'dan Borç Alındı`,
    amountKurus: req,
    balanceAfterKurus: nextCash,
  };

  const log: LifeLogEntry = {
    id: `log-borrow-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    ageYears: state.character.ageYears,
    ageMonths: state.character.ageMonths,
    category: 'sosyal',
    title: `${target.name} Sana ${formatTRY(req)} Borç Verdi`,
    detail: `Faizsiz ama Ay #${dueMonth} sonuna kadar geri ödemen gerekiyor. Geciktirirsen ilişkin ciddi zarar görür.`,
    tone: 'warn',
    cashDeltaKurus: req,
  };

  return {
    ...state,
    finance: {
      ...state.finance,
      cashKurus: nextCash,
    },
    contacts: nextContacts,
    transactions: [tx, ...(state.transactions ?? [])].slice(0, 80),
    lifeLog: [log, ...(state.lifeLog ?? [])].slice(0, 120),
    updatedAtIso: new Date().toISOString(),
  };
}

/**
 * Arkadaş / Sevgili / Eşe olan borcu geri ödeme.
 */
export function repayContactDebt(
  state: SimulationState,
  contactId: string,
  amountKurus: Kurus
): SimulationState {
  if (state.outcome.status !== 'playing') return state;
  const contacts = state.contacts ?? [];
  const target = contacts.find((c) => c.id === contactId);
  if (!target || target.owedToThemKurus <= 0) return state;

  const pay = Math.min(
    target.owedToThemKurus,
    Math.min(Math.max(0, state.finance.cashKurus), Math.max(0, roundKurus(amountKurus)))
  );
  if (pay <= 0) return state;

  const remaining = target.owedToThemKurus - pay;
  const paidOnTime = remaining === 0 && (target.debtDueMonth === undefined || state.currentMonth <= target.debtDueMonth);
  const affinityBonus = paidOnTime ? 10 : remaining === 0 ? 4 : 2;
  const nextCash = state.finance.cashKurus - pay;

  const nextContacts = contacts.map((c) =>
    c.id === contactId
      ? {
          ...c,
          affinity: Math.min(100, c.affinity + affinityBonus),
          owedToThemKurus: remaining,
          debtDueMonth: remaining === 0 ? undefined : c.debtDueMonth,
        }
      : c
  );

  const tx: BankTransaction = {
    id: `tx-repay-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    type: 'kredi',
    label: `${target.name}'a Borç Ödemesi`,
    amountKurus: -pay,
    balanceAfterKurus: nextCash,
  };

  const log: LifeLogEntry = {
    id: `log-repay-${state.currentMonth}-${Date.now()}`,
    monthIndex: state.currentMonth,
    ageYears: state.character.ageYears,
    ageMonths: state.character.ageMonths,
    category: 'sosyal',
    title: remaining === 0 ? `${target.name}'a Borcun Tamamen Kapandı!` : `${target.name}'a Kısmi Borç Ödemesi`,
    detail:
      remaining === 0
        ? `${formatTRY(pay)} ödeyerek sözünü tuttun; güven tazelendi (+${affinityBonus} ilişki).`
        : `${formatTRY(pay)} ödendi, kalan borç ${formatTRY(remaining)}.`,
    tone: 'good',
    cashDeltaKurus: -pay,
  };

  return {
    ...state,
    finance: {
      ...state.finance,
      cashKurus: nextCash,
    },
    contacts: nextContacts,
    transactions: [tx, ...(state.transactions ?? [])].slice(0, 80),
    lifeLog: [log, ...(state.lifeLog ?? [])].slice(0, 120),
    updatedAtIso: new Date().toISOString(),
  };
}
