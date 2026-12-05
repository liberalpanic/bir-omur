import { describe, expect, it } from 'vitest';
import { toKurus } from '../src/engine/finance/money.ts';
import {
  advanceMonth,
  createNewSimulation,
  defaultDecisions,
} from '../src/engine/simulation/engine.ts';

describe('Zorluk, Mutluluk, Sosyal Skor ve Yatırım Takibi', () => {
  it('Kolay ve Zor modlar başlangıç nakdini ve eşik değerlerini doğru ayarlar', () => {
    const easy = createNewSimulation(888, 'fast', 'kolay');
    const hard = createNewSimulation(888, 'fast', 'zor');

    expect(easy.finance.cashKurus).toBeGreaterThan(hard.finance.cashKurus);
    expect(easy.wellbeing?.minHappinessThreshold).toBeLessThan(
      hard.wellbeing?.minHappinessThreshold ?? 100
    );
    expect(easy.wellbeing?.minSocialThreshold).toBeLessThan(
      hard.wellbeing?.minSocialThreshold ?? 100
    );
  });

  it('Tasarruflu harcama ve evde kalma mutluluk/sosyal skoru düşürür, 3 ay eşik altında kalınırsa tükenmişlik kaybı olur', () => {
    let sim = createNewSimulation(999, 'fast', 'normal');
    sim.pendingEvents = [];
    if (sim.wellbeing) {
      sim.wellbeing.happiness = 20;
      sim.wellbeing.socialScore = 20;
    }

    for (let i = 0; i < 3; i++) {
      sim.pendingEvents = [];
      sim = advanceMonth(sim, {
        ...defaultDecisions(),
        lifestyleLevel: 'tasarruflu',
        socialActivity: 'evde_kal',
      });
    }

    expect(sim.outcome.status).toBe('lost');
    expect(sim.outcome.reason).toContain('Tükenmişlik');
  });

  it('Yatırım ekleme ve aylık getiriler denetim kaydına varlık bazlı işlenir', () => {
    let sim = createNewSimulation(456, 'fast', 'kolay');
    sim.pendingEvents = [];
    sim.finance.cashKurus = toKurus(100_000);

    sim = advanceMonth(sim, {
      ...defaultDecisions(),
      depositAddKurus: toKurus(20_000),
      stockAddKurus: toKurus(10_000),
      goldAddKurus: toKurus(10_000),
    });

    const rec = sim.history[0];
    expect(rec).toBeDefined();
    expect(rec?.mevduatKurus).toBeGreaterThan(toKurus(20_000));
    expect(rec?.hisseKurus).toBeGreaterThan(0);
    expect(rec?.altinDovizKurus).toBeGreaterThan(0);
    expect(rec?.depositGainKurus).toBeGreaterThan(0);
    expect(rec?.happiness).toBeGreaterThanOrEqual(0);
    expect(rec?.socialScore).toBeGreaterThanOrEqual(0);
  });
});
