import type {
  MonteCarloConfig,
  MonteCarloResult,
  MonthlyDecisions,
  SimulationState,
} from '../../types/index.ts';
import { calculateNetWorth } from '../finance/math.ts';
import { roundKurus, toKurus } from '../finance/money.ts';
import {
  advanceMonth,
  createNewSimulation,
  defaultDecisions,
  resolveEventChoice,
} from '../simulation/engine.ts';

function buildAutomatedDecisions(
  state: SimulationState,
  strategy: MonteCarloConfig['strategy']
): MonthlyDecisions {
  const base = defaultDecisions();
  const cash = state.finance.cashKurus;

  if (strategy === 'tasarruflu') {
    base.lifestyleLevel = 'tasarruflu';
    base.cardPaymentStrategy = 'tam';
    base.workOvertime = cash < toKurus(25000);
    if (cash > toKurus(40000)) {
      const investable = roundKurus((cash - toKurus(30000)) * 0.6);
      base.depositAddKurus = roundKurus(investable * 0.6);
      base.goldAddKurus = roundKurus(investable * 0.4);
    }
  } else if (strategy === 'agresif') {
    base.lifestyleLevel = 'rahat';
    base.cardPaymentStrategy = cash > state.finance.creditCard.balanceKurus ? 'tam' : 'asgari';
    if (cash > toKurus(25000)) {
      const investable = roundKurus((cash - toKurus(20000)) * 0.75);
      base.stockAddKurus = roundKurus(investable * 0.7);
      base.goldAddKurus = roundKurus(investable * 0.3);
    }
  } else {
    // dengeli
    base.lifestyleLevel = 'standart';
    base.cardPaymentStrategy = 'tam';
    base.workOvertime = cash < toKurus(15000);
    if (cash > toKurus(35000)) {
      const investable = roundKurus((cash - toKurus(25000)) * 0.5);
      base.depositAddKurus = roundKurus(investable * 0.4);
      base.stockAddKurus = roundKurus(investable * 0.3);
      base.goldAddKurus = roundKurus(investable * 0.3);
    }
  }

  return base;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const loVal = sorted[lo] ?? 0;
  const hiVal = sorted[hi] ?? loVal;
  if (lo === hi) return loVal;
  return roundKurus(loVal + (hiVal - loVal) * (idx - lo));
}

function runSingleBatch(
  config: MonteCarloConfig,
  baseState?: SimulationState,
  overrideLifestyle?: MonthlyDecisions['lifestyleLevel']
) {
  const finalNetWorths: number[] = [];
  const finalDebts: number[] = [];
  const totalInterests: number[] = [];
  const finalScores: number[] = [];
  let wonCount = 0;
  let bankruptCount = 0;
  let stableCount = 0;

  for (let i = 0; i < config.runs; i++) {
    const runSeed = (config.seed + i * 7919) >>> 0;
    let sim = baseState
      ? {
          ...structuredClone(baseState),
          seed: runSeed,
          rngState: runSeed || 1,
        }
      : createNewSimulation(runSeed, config.mode);

    let safety = 0;
    while (sim.outcome.status === 'playing' && safety < sim.maxMonths + 2) {
      for (const ev of sim.pendingEvents) {
        if (ev.choices.length > 0 && !ev.chosenChoiceId) {
          const firstChoice = ev.choices[0];
          if (firstChoice) {
            sim = resolveEventChoice(sim, ev.id, firstChoice.id);
          }
        }
      }
      const dec = buildAutomatedDecisions(sim, config.strategy);
      if (overrideLifestyle) {
        dec.lifestyleLevel = overrideLifestyle;
      }
      sim = advanceMonth(sim, dec);
      safety += 1;
    }

    const totalDebt =
      sim.finance.loans.reduce((s, l) => s + l.remainingPrincipalKurus, 0) +
      sim.finance.creditCard.balanceKurus;
    const totalInv =
      sim.finance.investments.mevduatKurus +
      sim.finance.investments.hisseKurus +
      sim.finance.investments.altinDovizKurus;
    const nw = calculateNetWorth(sim.finance.cashKurus, totalInv, totalDebt);

    finalNetWorths.push(nw);
    finalDebts.push(totalDebt);
    totalInterests.push(sim.finance.totalInterestPaidKurus);
    finalScores.push(sim.finance.creditScore);

    if (sim.outcome.status === 'won') {
      wonCount += 1;
    } else if (
      sim.outcome.reason.startsWith('İflas') ||
      sim.outcome.reason.startsWith('Yasal Takip') ||
      sim.outcome.reason.startsWith('Yüksek Temerrüt')
    ) {
      bankruptCount += 1;
    }

    if (nw > sim.finance.initialNetWorthKurus && sim.finance.consecutiveNegativeCashMonths === 0) {
      stableCount += 1;
    }
  }

  return {
    finalNetWorths,
    finalDebts,
    totalInterests,
    finalScores,
    wonCount,
    bankruptCount,
    stableCount,
  };
}

/**
 * Monte Carlo Analiz Sistemi:
 * Aynı karakteri (veya farklı rastgele karakterleri) N kez simüle ederek
 * başarı olasılığı, iflas olasılığı, yüzdelikler, %95 güven aralığı ve duyarlılık analizi üretir.
 */
export function runMonteCarloAnalysis(
  config: MonteCarloConfig,
  baseCharacterState?: SimulationState
): MonteCarloResult {
  const n = Math.max(10, config.runs);
  const batch = runSingleBatch({ ...config, runs: n }, baseCharacterState);

  const sortedNw = [...batch.finalNetWorths].sort((a, b) => a - b);
  const meanNw = roundKurus(batch.finalNetWorths.reduce((s, v) => s + v, 0) / n);
  const variance =
    batch.finalNetWorths.reduce((s, v) => s + Math.pow(v - meanNw, 2), 0) / Math.max(1, n - 1);
  const stdErr = Math.sqrt(variance / n);
  const ciMargin = roundKurus(1.96 * stdErr);

  // Duyarlılık analizi (küçük örneklem ile hızlı karşılaştırma)
  const sensRuns = Math.min(100, Math.max(25, Math.floor(n / 5)));
  const frugalBatch = runSingleBatch(
    { ...config, runs: sensRuns },
    baseCharacterState,
    'tasarruflu'
  );
  const comfortBatch = runSingleBatch(
    { ...config, runs: sensRuns },
    baseCharacterState,
    'rahat'
  );
  const frugalMean = roundKurus(
    frugalBatch.finalNetWorths.reduce((s, v) => s + v, 0) / sensRuns
  );
  const comfortMean = roundKurus(
    comfortBatch.finalNetWorths.reduce((s, v) => s + v, 0) / sensRuns
  );

  return {
    runs: n,
    seed: config.seed,
    successProbability: batch.wonCount / n,
    bankruptcyProbability: batch.bankruptCount / n,
    meanFinalNetWorthKurus: meanNw,
    medianFinalNetWorthKurus: percentile(sortedNw, 50),
    meanTotalDebtKurus: roundKurus(batch.finalDebts.reduce((s, v) => s + v, 0) / n),
    meanTotalInterestKurus: roundKurus(batch.totalInterests.reduce((s, v) => s + v, 0) / n),
    meanCreditScore: Math.round(batch.finalScores.reduce((s, v) => s + v, 0) / n),
    financialStabilityRate: batch.stableCount / n,
    percentilesNetWorthKurus: {
      p5: percentile(sortedNw, 5),
      p25: percentile(sortedNw, 25),
      p50: percentile(sortedNw, 50),
      p75: percentile(sortedNw, 75),
      p95: percentile(sortedNw, 95),
    },
    netWorthConfidenceInterval95Kurus: {
      low: meanNw - ciMargin,
      high: meanNw + ciMargin,
    },
    bestRunNetWorthKurus: sortedNw[sortedNw.length - 1] ?? 0,
    worstRunNetWorthKurus: sortedNw[0] ?? 0,
    sensitivity: [
      {
        parameter: 'Yaşam Tarzı Harcama Düzeyi',
        lowLabel: 'Rahat Harcama',
        highLabel: 'Tasarruflu Yaşam',
        lowMeanNetWorthKurus: comfortMean,
        highMeanNetWorthKurus: frugalMean,
        impactKurus: frugalMean - comfortMean,
      },
    ],
  };
}
