import React from 'react';
import type { SimulationState } from '../types/index.ts';
import { calculateNetWorth } from '../engine/finance/math.ts';
import { formatTRY } from '../engine/finance/money.ts';

interface GameOverModalProps {
  sim: SimulationState;
  onStartNewGame: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({ sim, onStartNewGame }) => {
  if (sim.outcome.status === 'playing') return null;

  const isWon = sim.outcome.status === 'won';
  const fin = sim.finance;
  const finalDebt =
    fin.loans.reduce((s, l) => s + l.remainingPrincipalKurus, 0) + fin.creditCard.balanceKurus;
  const totalInv =
    fin.investments.mevduatKurus + fin.investments.hisseKurus + fin.investments.altinDovizKurus;
  const finalNetWorth = calculateNetWorth(fin.cashKurus, totalInv, finalDebt);
  const netWorthDelta = finalNetWorth - fin.initialNetWorthKurus;
  const debtDelta = finalDebt - fin.initialDebtKurus;
  const scoreDelta = fin.creditScore - fin.initialCreditScore;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
      <div className="pixel-panel-accent max-w-lg w-full p-5 flex flex-col gap-4">
        <div className="border-b border-slate-700 pb-3">
          <span
            className={`inline-block text-xs font-bold px-2 py-0.5 border mb-2 ${
              isWon
                ? 'bg-emerald-900 border-emerald-400 text-emerald-200'
                : 'bg-rose-900 border-rose-400 text-rose-200'
            }`}
          >
            {isWon ? 'HEDEF TAMAMLANDI' : 'OYUN SONA ERDİ'}
          </span>
          <h2 className="text-lg font-extrabold text-slate-100">
            {sim.character.name} — Ömür Özeti
          </h2>
          <p className="text-xs text-slate-300 mt-1">{sim.outcome.reason}</p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="bg-slate-900 border border-slate-700 p-2.5">
            <div className="text-slate-400">Başlangıç → Bitiş Net Varlık</div>
            <div className="font-bold text-sky-300 mt-1">
              {formatTRY(fin.initialNetWorthKurus)} → {formatTRY(finalNetWorth)}
            </div>
            <div className="text-[11px] text-slate-400">
              Fark: {netWorthDelta >= 0 ? '+' : ''}{formatTRY(netWorthDelta)}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-700 p-2.5">
            <div className="text-slate-400">Kredi Skoru Değişimi</div>
            <div className="font-bold text-amber-300 mt-1">
              {fin.initialCreditScore} → {fin.creditScore}
            </div>
            <div className="text-[11px] text-slate-400">
              Fark: {scoreDelta >= 0 ? '+' : ''}{scoreDelta} puan
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-700 p-2.5">
            <div className="text-slate-400">Toplam Gelir / Gider</div>
            <div className="text-emerald-300 font-semibold mt-1">
              +{formatTRY(fin.totalIncomeKurus)}
            </div>
            <div className="text-rose-300 font-semibold">
              -{formatTRY(fin.totalExpenseKurus)}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-700 p-2.5">
            <div className="text-slate-400">Ödenen Faiz & Borç Değişimi</div>
            <div className="text-amber-300 font-semibold mt-1">
              Faiz: {formatTRY(fin.totalInterestPaidKurus)}
            </div>
            <div className="text-slate-300">
              Borç Farkı: {debtDelta >= 0 ? '+' : ''}{formatTRY(debtDelta)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onStartNewGame}
          className="pixel-btn bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-slate-950 font-extrabold py-2.5 text-sm uppercase cursor-pointer"
        >
          Yeni Hayat Başlat
        </button>
      </div>
    </div>
  );
};
