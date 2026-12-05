import type { Kurus, SimulationState } from '../types/index.ts';

const ACTIVE_SAVE_KEY = 'bir_omur_active_save_v1';
const PAST_GAMES_KEY = 'bir_omur_past_games_v1';

export interface CompletedGameSummary {
  id: string;
  characterName: string;
  cityName: string;
  occupationTitle: string;
  mode: 'fast' | 'realistic';
  seed: number;
  status: 'won' | 'lost';
  reason: string;
  monthsPlayed: number;
  initialNetWorthKurus: Kurus;
  finalNetWorthKurus: Kurus;
  totalIncomeKurus: Kurus;
  totalExpenseKurus: Kurus;
  totalInterestPaidKurus: Kurus;
  initialCreditScore: number;
  finalCreditScore: number;
  finishedAtIso: string;
}

export function saveActiveGame(state: SimulationState): void {
  try {
    localStorage.setItem(ACTIVE_SAVE_KEY, JSON.stringify(state));
  } catch {
    // Depolama kotası aşılırsa sessizce geç
  }
}

export function loadActiveGame(): SimulationState | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SimulationState;
    if (!parsed || parsed.version !== 1 || !parsed.character || !parsed.finance) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearActiveGame(): void {
  try {
    localStorage.removeItem(ACTIVE_SAVE_KEY);
  } catch {
    // ignore
  }
}

export function saveCompletedGame(summary: CompletedGameSummary): void {
  try {
    const existing = loadCompletedGames();
    if (existing.some((g) => g.id === summary.id && g.finishedAtIso === summary.finishedAtIso)) {
      return;
    }
    const updated = [summary, ...existing].slice(0, 20);
    localStorage.setItem(PAST_GAMES_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
}

export function loadCompletedGames(): CompletedGameSummary[] {
  try {
    const raw = localStorage.getItem(PAST_GAMES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CompletedGameSummary[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
