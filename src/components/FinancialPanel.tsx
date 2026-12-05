import React from 'react';
import type { FinancialState, MonthlyAuditRecord } from '../types/index.ts';
import { calculateDefaultProbability } from '../engine/credit/creditScore.ts';
import { calculateCreditUtilization } from '../engine/finance/creditCard.ts';
import { calculateNetWorth } from '../engine/finance/math.ts';
import { formatTRY } from '../engine/finance/money.ts';

interface FinancialPanelProps {
  finance: FinancialState;
  history: MonthlyAuditRecord[];
  isPlaying: boolean;
  onOpenLoanModal: () => void;
}

export const FinancialPanel: React.FC<FinancialPanelProps> = ({
  finance,
  history,
  isPlaying,
  onOpenLoanModal,
}) => {
  const loanDebt = finance.loans.reduce((s, l) => s + l.remainingPrincipalKurus, 0);
  const totalDebt = loanDebt + finance.creditCard.balanceKurus;
  const totalInvestments =
    finance.investments.mevduatKurus +
    finance.investments.hisseKurus +
    finance.investments.altinDovizKurus;
  const netWorth = calculateNetWorth(finance.cashKurus, totalInvestments, totalDebt);
  const regularIncome =
    finance.monthlyNetSalaryKurus + finance.monthlySideIncomeKurus + finance.monthlyRentIncomeKurus;
  const regularExpense =
    finance.baseMonthlyExpensesKurus +
    finance.rentKurus +
    finance.loans.reduce((s, l) => s + l.monthlyPaymentKurus, 0);
  const utilization = calculateCreditUtilization(finance.creditCard);
  const pd = calculateDefaultProbability(finance);

  // Önceki aya göre değişimler
  const lastRecord = history[history.length - 1];
  const prevRecord = history[history.length - 2];
  const prevNetWorth = prevRecord ? prevRecord.netWorthKurus : finance.initialNetWorthKurus;
  const prevScore = prevRecord ? prevRecord.creditScore : finance.initialCreditScore;
  const netWorthDelta = lastRecord ? netWorth - prevNetWorth : 0;
  const scoreDelta = lastRecord ? finance.creditScore - prevScore : 0;
  const isLiquidityTight = finance.cashKurus < regularExpense;

  const scoreColor =
    finance.creditScore >= 1500
      ? 'text-emerald-400'
      : finance.creditScore >= 1100
        ? 'text-amber-300'
        : 'text-rose-400';

  return (
    <section className="pixel-panel p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2">
        <h3 className="text-sm font-bold uppercase tracking-wider text-sky-300">
          Finansal Durum
        </h3>
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold ${scoreColor}`}>
            Skor: {finance.creditScore} / 1900
            {scoreDelta !== 0 && (
              <span className={`ml-1 text-[10px] ${scoreDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                ({scoreDelta > 0 ? `+${scoreDelta}▲` : `${scoreDelta}▼`})
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Likidite Sıkışıklığı Uyarısı */}
      {isPlaying && isLiquidityTight && (
        <div className="bg-rose-950/60 border-2 border-rose-500/80 p-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
          <span className="text-rose-200">
            <strong>Likidite Sıkışıklığı:</strong> Nakit bakiyen aylık sabit giderlerin altında!
          </span>
          <button
            type="button"
            onClick={onOpenLoanModal}
            className="pixel-btn bg-amber-500 hover:bg-amber-400 border-amber-200 text-slate-950 font-extrabold px-2.5 py-1 text-[11px] uppercase cursor-pointer"
          >
            Acil Kredi Çek
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="bg-slate-900/80 border border-slate-700 p-2">
          <div className="text-slate-400">Nakit</div>
          <div
            className={`text-sm font-bold mt-0.5 ${
              finance.cashKurus >= 0 ? 'text-emerald-300' : 'text-rose-400'
            }`}
          >
            {formatTRY(finance.cashKurus)}
          </div>
          {lastRecord && (
            <div
              className={`text-[10px] mt-0.5 ${
                lastRecord.netCashFlowKurus >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              Son ay: {lastRecord.netCashFlowKurus >= 0 ? '+' : ''}
              {formatTRY(lastRecord.netCashFlowKurus)}
            </div>
          )}
        </div>

        <div className="bg-slate-900/80 border border-slate-700 p-2">
          <div className="text-slate-400">Net Varlık</div>
          <div
            className={`text-sm font-bold mt-0.5 ${
              netWorth >= 0 ? 'text-sky-300' : 'text-rose-400'
            }`}
          >
            {formatTRY(netWorth)}
          </div>
          {netWorthDelta !== 0 && (
            <div
              className={`text-[10px] mt-0.5 ${
                netWorthDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {netWorthDelta > 0 ? `+${formatTRY(netWorthDelta)} ▲` : `${formatTRY(netWorthDelta)} ▼`}
            </div>
          )}
        </div>

        <div className="bg-slate-900/80 border border-slate-700 p-2">
          <div className="text-slate-400">Toplam Borç</div>
          <div className="text-sm font-bold mt-0.5 text-rose-300">
            {formatTRY(totalDebt)}
          </div>
          <div className="text-[10px] text-slate-500 mt-0.5">
            {finance.loans.length} kredi
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-700 p-2">
          <div className="text-slate-400">Aylık Gelir</div>
          <div className="text-sm font-bold mt-0.5 text-emerald-300">
            {formatTRY(regularIncome)}
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-700 p-2">
          <div className="text-slate-400">Sabit Gider + Taksit</div>
          <div className="text-sm font-bold mt-0.5 text-amber-300">
            {formatTRY(regularExpense)}
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-700 p-2">
          <div className="text-slate-400">Temerrüt Riski (PD)</div>
          <div
            className={`text-sm font-bold mt-0.5 ${
              pd > 0.4 ? 'text-rose-400' : pd > 0.15 ? 'text-amber-300' : 'text-emerald-300'
            }`}
          >
            %{(pd * 100).toFixed(1)}
          </div>
        </div>
      </div>

      {/* Yatırımlar */}
      <div className="bg-slate-900/60 border border-slate-700/80 p-2.5 text-xs">
        <div className="flex justify-between text-slate-300 font-semibold mb-1">
          <span>Yatırım Portföyü</span>
          <span className="text-sky-300">{formatTRY(totalInvestments)}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-slate-400">
          <div>Mevduat: <span className="text-slate-200">{formatTRY(finance.investments.mevduatKurus)}</span></div>
          <div>Hisse: <span className="text-slate-200">{formatTRY(finance.investments.hisseKurus)}</span></div>
          <div>Altın/Döviz: <span className="text-slate-200">{formatTRY(finance.investments.altinDovizKurus)}</span></div>
        </div>
      </div>

      {/* Kredi Kartı ve Krediler */}
      <div className="bg-slate-900/60 border border-slate-700/80 p-2.5 text-xs flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <span className="text-slate-300 font-semibold">Bankacılık & Krediler</span>
          <button
            type="button"
            disabled={!isPlaying}
            onClick={onOpenLoanModal}
            className="pixel-btn bg-slate-800 hover:bg-slate-700 border-amber-400/70 text-amber-300 font-bold px-2.5 py-1 text-[11px] cursor-pointer"
          >
            + İhtiyaç Kredisi Çek
          </button>
        </div>

        {finance.creditCard.hasCard && (
          <div className="flex justify-between pt-1">
            <span className="text-slate-400">
              Kredi Kartı ({Math.round(utilization * 100)}% kullanım):
            </span>
            <span className="text-rose-300">
              {formatTRY(finance.creditCard.balanceKurus)} / {formatTRY(finance.creditCard.limitKurus)}
            </span>
          </div>
        )}
        {finance.loans.map((l) => (
          <div key={l.id} className="flex justify-between">
            <span className="text-slate-400">
              {l.name} ({l.remainingMonths} ay):
            </span>
            <span className="text-amber-300">
              {formatTRY(l.remainingPrincipalKurus)} (Taksit: {formatTRY(l.monthlyPaymentKurus)})
            </span>
          </div>
        ))}
        {!finance.creditCard.hasCard && finance.loans.length === 0 && (
          <div className="text-slate-500">Aktif kredi veya kredi kartın yok.</div>
        )}
      </div>
    </section>
  );
};
