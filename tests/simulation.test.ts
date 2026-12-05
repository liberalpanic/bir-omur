import { describe, expect, it } from 'vitest';
import { generateCharacter } from '../src/engine/character/generator.ts';
import { generateMonthlyEvents } from '../src/engine/events/eventCatalog.ts';
import { runMonteCarloAnalysis } from '../src/engine/monte-carlo/runner.ts';
import { SeededRNG } from '../src/engine/random/prng.ts';
import {
  advanceMonth,
  createInitialMacroEconomy,
  createNewSimulation,
  defaultDecisions,
  resolveEventChoice,
} from '../src/engine/simulation/engine.ts';

describe('Simülasyon Motoru, Karakter Tutarlılığı ve Monte Carlo', () => {
  it('Karakter üretimi tutarlılık kurallarına uyar', () => {
    for (let s = 1; s <= 40; s++) {
      const rng = new SeededRNG(s * 101);
      const { character, finance } = generateCharacter(rng, 'fast');

      if (character.occupation === 'ogrenci') {
        expect(character.ageYears).toBeLessThanOrEqual(24);
        expect(character.childrenCount).toBe(0);
      }
      if (character.occupation === 'issiz') {
        expect(finance.monthlyNetSalaryKurus).toBe(0);
      }
      if (character.housingStatus !== 'kira') {
        expect(finance.rentKurus).toBe(0);
      }
      if (!finance.creditCard.hasCard) {
        expect(finance.creditCard.limitKurus).toBe(0);
        expect(finance.creditCard.balanceKurus).toBe(0);
      }
      expect(finance.creditScore).toBeGreaterThanOrEqual(1);
      expect(finance.creditScore).toBeLessThanOrEqual(1900);
    }
  });

  it('Olaylar karakter ön koşullarına göre filtrelenir', () => {
    const rng = new SeededRNG(777);
    const { character, finance } = generateCharacter(rng, 'realistic');
    character.hasCar = false;
    character.housingStatus = 'ev_sahibi';
    character.childrenCount = 0;
    character.occupation = 'issiz';
    finance.monthlyNetSalaryKurus = 0;
    finance.creditCard.hasCard = false;

    const econ = createInitialMacroEconomy();
    for (let i = 0; i < 50; i++) {
      const events = generateMonthlyEvents(rng, character, finance, econ, 'realistic');
      for (const ev of events) {
        expect(ev.id.startsWith('arac_arizasi')).toBe(false);
        expect(ev.id.startsWith('kira_artisi')).toBe(false);
        expect(ev.id.startsWith('cocuk_masrafi')).toBe(false);
        expect(ev.id.startsWith('maas_zammi')).toBe(false);
        expect(ev.id.startsWith('kredi_karti_limit')).toBe(false);
      }
    }
  });

  it('Aynı seed ile iki simülasyon birebir aynı sonuçları üretir', () => {
    let sim1 = createNewSimulation(2026, 'fast');
    let sim2 = createNewSimulation(2026, 'fast');

    for (let m = 0; m < 6; m++) {
      for (const ev of sim1.pendingEvents) {
        if (ev.choices[0]) sim1 = resolveEventChoice(sim1, ev.id, ev.choices[0].id);
      }
      for (const ev of sim2.pendingEvents) {
        if (ev.choices[0]) sim2 = resolveEventChoice(sim2, ev.id, ev.choices[0].id);
      }
      sim1 = advanceMonth(sim1, defaultDecisions());
      sim2 = advanceMonth(sim2, defaultDecisions());
    }

    expect(sim1.finance.cashKurus).toBe(sim2.finance.cashKurus);
    expect(sim1.finance.creditScore).toBe(sim2.finance.creditScore);
    expect(sim1.history.length).toBe(sim2.history.length);
  });

  it('Farklı seed değerleri farklı senaryolar üretir', () => {
    const sim1 = createNewSimulation(1001, 'fast');
    const sim2 = createNewSimulation(9999, 'fast');
    expect(sim1.character.name + sim1.character.city).not.toBe(
      sim2.character.name + sim2.character.city
    );
  });

  it('Monte Carlo analizi yüzdelik, olasılık ve duyarlılık metriklerini hesaplar', () => {
    const base = createNewSimulation(555, 'fast');
    const result = runMonteCarloAnalysis(
      { runs: 60, seed: 555, mode: 'fast', strategy: 'dengeli' },
      base
    );

    expect(result.runs).toBe(60);
    expect(result.successProbability).toBeGreaterThanOrEqual(0);
    expect(result.successProbability).toBeLessThanOrEqual(1);
    expect(result.bankruptcyProbability).toBeGreaterThanOrEqual(0);
    expect(result.bankruptcyProbability).toBeLessThanOrEqual(1);
    expect(result.percentilesNetWorthKurus.p5).toBeLessThanOrEqual(
      result.percentilesNetWorthKurus.p50
    );
    expect(result.percentilesNetWorthKurus.p50).toBeLessThanOrEqual(
      result.percentilesNetWorthKurus.p95
    );
    expect(result.sensitivity.length).toBeGreaterThan(0);
  });
});
