import { describe, expect, it } from 'vitest';
import { applyConsumerLoan, quoteConsumerLoan } from '../src/engine/finance/loans.ts';
import { toKurus } from '../src/engine/finance/money.ts';
import {
  advanceMonth,
  createNewSimulation,
  defaultDecisions,
} from '../src/engine/simulation/engine.ts';

describe('İhtiyaç Kredisi ve Hayat Günlüğü', () => {
  it('Uygun karakter için ihtiyaç kredisi nakdi ve borcu artırır, kazanılmış geliri şişirmez', () => {
    const sim = createNewSimulation(2026, 'fast');
    sim.finance.creditScore = 1450;
    sim.finance.loans = [];
    const prevCash = sim.finance.cashKurus;
    const prevIncome = sim.finance.totalIncomeKurus;

    const principal = toKurus(30_000);
    const quote = quoteConsumerLoan(sim, principal, 12);
    expect(quote.eligible).toBe(true);
    expect(quote.monthlyPaymentKurus).toBeGreaterThan(0);
    expect(quote.totalInterestKurus).toBeGreaterThan(0);

    const updated = applyConsumerLoan(sim, principal, 12);
    expect(updated.finance.cashKurus).toBe(prevCash + principal);
    expect(updated.finance.loans).toHaveLength(1);
    expect(updated.finance.loans[0]?.remainingPrincipalKurus).toBe(principal);
    expect(updated.finance.totalIncomeKurus).toBe(prevIncome);
    expect(updated.lifeLog?.[0]?.category).toBe('kredi');
  });

  it('Kredi skoru 650 altındaysa kredi başvurusu reddedilir', () => {
    const sim = createNewSimulation(2026, 'fast');
    sim.finance.creditScore = 500;
    const quote = quoteConsumerLoan(sim, toKurus(20_000), 12);
    expect(quote.eligible).toBe(false);
    expect(quote.rejectionReason).toBeTruthy();
  });

  it('Ay ilerletildiğinde hayat günlüğü ve olay akışı canlı şekilde dolar', () => {
    let sim = createNewSimulation(1234, 'fast');
    expect(sim.pendingEvents.length).toBeGreaterThanOrEqual(1);

    sim = advanceMonth(sim, {
      ...defaultDecisions(),
      lifestyleLevel: 'tasarruflu',
      studyFinance: true,
    });

    expect((sim.lifeLog ?? []).length).toBeGreaterThanOrEqual(3);
    expect(sim.history[0]?.entries?.length).toBeGreaterThanOrEqual(2);
    if (sim.outcome.status === 'playing') {
      expect(sim.pendingEvents.length).toBeGreaterThanOrEqual(1);
    }
  });
});
