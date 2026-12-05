import { describe, expect, it } from 'vitest';
import {
  closeBusinessVenture,
  playGamblingRound,
  startBusinessVenture,
  tradeInvestment,
} from '../src/engine/finance/banking.ts';
import { toKurus } from '../src/engine/finance/money.ts';
import {
  advanceMonth,
  createNewSimulation,
  defaultDecisions,
} from '../src/engine/simulation/engine.ts';
import {
  borrowFromContact,
  interactWithContact,
  repayContactDebt,
} from '../src/engine/social/contacts.ts';

describe('Sosyal Çevre, Ayrı Yatırım Al/Sat, Girişimcilik ve Şans Oyunu', () => {
  it('Her karakter 3 yakın çevre kişisiyle başlar; borç alma ve zamanında ödeme ilişkiyi doğru yönetir', () => {
    let sim = createNewSimulation(2026, 'fast', 'normal');
    expect(sim.contacts).toHaveLength(3);

    const contact = sim.contacts![0]!;
    contact.affinity = 75;
    const prevCash = sim.finance.cashKurus;

    sim = borrowFromContact(sim, contact.id, toKurus(10_000));
    expect(sim.finance.cashKurus).toBe(prevCash + toKurus(10_000));
    expect(sim.contacts![0]!.owedToThemKurus).toBe(toKurus(10_000));
    expect(sim.contacts![0]!.affinity).toBe(69);

    sim = repayContactDebt(sim, contact.id, toKurus(10_000));
    expect(sim.contacts![0]!.owedToThemKurus).toBe(0);
    expect(sim.contacts![0]!.affinity).toBe(79);

    sim = interactWithContact(sim, contact.id, 'kahve');
    expect(sim.contacts![0]!.affinity).toBe(86);
  });

  it('Mevduat, Hisse ve Altın ayrı ayrı alınıp satılabilir ve hesap hareketlerine işlenir', () => {
    let sim = createNewSimulation(1010, 'fast', 'kolay');
    sim.finance.cashKurus = toKurus(60_000);
    sim.finance.investments = { mevduatKurus: 0, hisseKurus: 0, altinDovizKurus: 0 };

    sim = tradeInvestment(sim, 'hisse', 'buy', toKurus(15_000));
    sim = tradeInvestment(sim, 'altinDoviz', 'buy', toKurus(10_000));
    expect(sim.finance.investments.hisseKurus).toBe(toKurus(15_000));
    expect(sim.finance.investments.altinDovizKurus).toBe(toKurus(10_000));
    expect(sim.finance.cashKurus).toBe(toKurus(35_000));

    // Sadece hissenin yarısını sat, altına dokunma
    sim = tradeInvestment(sim, 'hisse', 'sell', toKurus(7_500));
    expect(sim.finance.investments.hisseKurus).toBe(toKurus(7_500));
    expect(sim.finance.investments.altinDovizKurus).toBe(toKurus(10_000));
    expect(sim.finance.cashKurus).toBe(toKurus(42_500));
    expect((sim.transactions ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it('Kendi işini kurma aylık kâr/zarar üretir ve devredildiğinde sermayenin %45i iade edilir', () => {
    let sim = createNewSimulation(707, 'fast', 'kolay');
    sim.finance.cashKurus = toKurus(80_000);
    sim.character.financialLiteracy = 65;

    sim = startBusinessVenture(sim, 'eticaret');
    expect(sim.business?.id).toBe('eticaret');
    expect(sim.finance.cashKurus).toBe(toKurus(45_000));

    sim.pendingEvents = [];
    sim = advanceMonth(sim, defaultDecisions());
    expect(sim.business?.monthsActive).toBe(1);

    const cashBeforeClose = sim.finance.cashKurus;
    sim = closeBusinessVenture(sim);
    expect(sim.business).toBeNull();
    expect(sim.finance.cashKurus).toBe(cashBeforeClose + Math.round(toKurus(35_000) * 0.45));
  });

  it('Şans oyunu deterministiktir ve hesap hareketine kaydedilir', () => {
    const simA = createNewSimulation(333, 'fast', 'kolay');
    const simB = createNewSimulation(333, 'fast', 'kolay');
    simA.finance.cashKurus = toKurus(20_000);
    simB.finance.cashKurus = toKurus(20_000);

    const resA = playGamblingRound(simA, toKurus(2_500));
    const resB = playGamblingRound(simB, toKurus(2_500));

    expect(resA.finance.cashKurus).toBe(resB.finance.cashKurus);
    expect(resA.transactions?.[0]?.type).toBe('sans');
  });
});
