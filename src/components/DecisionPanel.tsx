import React, { useState } from 'react';
import type { FinancialState, MonthlyDecisions, SocialActivityLevel } from '../types/index.ts';
import { calculateCardMinimumPayment } from '../engine/finance/creditCard.ts';
import { formatTRY, toKurus } from '../engine/finance/money.ts';
import { defaultDecisions, SOCIAL_ACTIVITY_CONFIG } from '../engine/simulation/engine.ts';

interface DecisionPanelProps {
  finance: FinancialState;
  isPlaying: boolean;
  isUnemployed: boolean;
  onAdvanceMonth: (decisions: MonthlyDecisions) => void;
}

export const DecisionPanel: React.FC<DecisionPanelProps> = ({
  finance,
  isPlaying,
  isUnemployed,
  onAdvanceMonth,
}) => {
  const [lifestyle, setLifestyle] = useState<MonthlyDecisions['lifestyleLevel']>('standart');
  const [socialActivity, setSocialActivity] = useState<SocialActivityLevel>('arkadaslarla_takil');
  const [cardStrategy, setCardStrategy] = useState<MonthlyDecisions['cardPaymentStrategy']>('tam');
  const [depositTL, setDepositTL] = useState<number>(0);
  const [stockTL, setStockTL] = useState<number>(0);
  const [goldTL, setGoldTL] = useState<number>(0);
  const [withdrawTL, setWithdrawTL] = useState<number>(0);
  const [extraLoanTL, setExtraLoanTL] = useState<number>(0);
  const [workOvertime, setWorkOvertime] = useState<boolean>(false);
  const [studyFinance, setStudyFinance] = useState<boolean>(false);

  const minCardPay = calculateCardMinimumPayment(finance.creditCard);
  const totalInvKurus =
    finance.investments.mevduatKurus +
    finance.investments.hisseKurus +
    finance.investments.altinDovizKurus;

  // Anlık etki önizlemesi
  const socialCfg = SOCIAL_ACTIVITY_CONFIG[socialActivity];
  const estHappiness =
    (lifestyle === 'tasarruflu' ? -4 : lifestyle === 'rahat' ? 6 : 1) +
    socialCfg.happinessDelta +
    (workOvertime && !isUnemployed ? -5 : 0) +
    (studyFinance ? -1 : 0);
  const estSocial =
    (lifestyle === 'rahat' ? 2 : 0) +
    socialCfg.socialDelta +
    (workOvertime && !isUnemployed ? -3 : 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    let remainingWithdraw = toKurus(Math.max(0, withdrawTL));
    const wDep = Math.min(finance.investments.mevduatKurus, remainingWithdraw);
    remainingWithdraw -= wDep;
    const wGld = Math.min(finance.investments.altinDovizKurus, remainingWithdraw);
    remainingWithdraw -= wGld;
    const wStk = Math.min(finance.investments.hisseKurus, remainingWithdraw);

    const decisions: MonthlyDecisions = {
      ...defaultDecisions(),
      lifestyleLevel: lifestyle,
      socialActivity,
      cardPaymentStrategy: cardStrategy,
      depositAddKurus: toKurus(Math.max(0, depositTL)),
      stockAddKurus: toKurus(Math.max(0, stockTL)),
      goldAddKurus: toKurus(Math.max(0, goldTL)),
      withdrawDepositKurus: wDep,
      withdrawGoldKurus: wGld,
      withdrawStockKurus: wStk,
      extraLoanPaymentKurus: toKurus(Math.max(0, extraLoanTL)),
      workOvertime,
      studyFinance,
    };
    onAdvanceMonth(decisions);
    setDepositTL(0);
    setStockTL(0);
    setGoldTL(0);
    setWithdrawTL(0);
    setExtraLoanTL(0);
  };

  return (
    <form onSubmit={handleSubmit} className="pixel-panel-accent p-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700 pb-2">
        <h3 className="text-sm font-bold uppercase tracking-wider text-sky-300">
          Aylık Finansal & Sosyal Kararlar
        </h3>
        <div className="flex items-center gap-2 text-[11px] font-semibold">
          <span className={estHappiness >= 0 ? 'text-emerald-300' : 'text-rose-400'}>
            Mutluluk {estHappiness >= 0 ? `+${estHappiness}` : estHappiness}
          </span>
          <span className="text-slate-600">•</span>
          <span className={estSocial >= 0 ? 'text-fuchsia-300' : 'text-rose-400'}>
            Sosyal {estSocial >= 0 ? `+${estSocial}` : estSocial}
          </span>
        </div>
      </div>

      {/* Harcama / Yaşam Tarzı */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs text-slate-300 font-semibold">Harcama Düzeyi (Mutluluğu Etkiler)</label>
        <div className="grid grid-cols-3 gap-2 text-xs">
          {(
            [
              { id: 'tasarruflu', label: 'Tasarruflu (%85)', sub: 'Mutluluk -4' },
              { id: 'standart', label: 'Standart (%100)', sub: 'Mutluluk +1' },
              { id: 'rahat', label: 'Rahat (%125)', sub: 'Mutluluk +6' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setLifestyle(opt.id)}
              className={`pixel-btn py-1.5 px-2 text-left cursor-pointer ${
                lifestyle === opt.id
                  ? 'bg-emerald-800 border-emerald-400 text-emerald-100 font-bold'
                  : 'bg-slate-800 border-slate-600 text-slate-300'
              }`}
            >
              <div>{opt.label}</div>
              <div className="text-[10px] opacity-80">{opt.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Sosyal Çevre & İlişki Aktivitesi */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs text-slate-300 font-semibold">Sosyal Çevre & İlişki Planı</label>
        <div className="grid grid-cols-3 gap-2 text-xs">
          {(
            [
              { id: 'evde_kal', label: 'Evde Kal', sub: '0 ₺ • Sosyal -5' },
              { id: 'arkadaslarla_takil', label: 'Arkadaşlarla Takıl', sub: '2.000 ₺ • Sosyal +7' },
              { id: 'hediye_jest', label: 'Hediye / Özel Jest', sub: '3.500 ₺ • Sosyal +11' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSocialActivity(opt.id)}
              className={`pixel-btn py-1.5 px-2 text-left cursor-pointer ${
                socialActivity === opt.id
                  ? 'bg-fuchsia-900 border-fuchsia-400 text-fuchsia-100 font-bold'
                  : 'bg-slate-800 border-slate-600 text-slate-300'
              }`}
            >
              <div>{opt.label}</div>
              <div className="text-[10px] opacity-80">{opt.sub}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Kredi Kartı Ödeme Stratejisi */}
      {finance.creditCard.hasCard && finance.creditCard.balanceKurus > 0 && (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs text-slate-300 font-semibold">
            Kredi Kartı Ödemesi (Borç: {formatTRY(finance.creditCard.balanceKurus)}, Asgari:{' '}
            {formatTRY(minCardPay)})
          </label>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setCardStrategy('tam')}
              className={`pixel-btn py-1.5 px-2 cursor-pointer ${
                cardStrategy === 'tam'
                  ? 'bg-sky-800 border-sky-400 text-sky-100 font-bold'
                  : 'bg-slate-800 border-slate-600 text-slate-300'
              }`}
            >
              Tamamını Öde (Faizsiz)
            </button>
            <button
              type="button"
              onClick={() => setCardStrategy('asgari')}
              className={`pixel-btn py-1.5 px-2 cursor-pointer ${
                cardStrategy === 'asgari'
                  ? 'bg-amber-800 border-amber-400 text-amber-100 font-bold'
                  : 'bg-slate-800 border-slate-600 text-slate-300'
              }`}
            >
              Asgari Öde (Faiz İşler)
            </button>
          </div>
        </div>
      )}

      {/* Hızlı Yatırım Kısayolları */}
      <div className="flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-300 font-semibold">Yatırım & Ek Borç Ödemesi</span>
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            <button
              type="button"
              onClick={() => setDepositTL((v) => v + 2500)}
              className="pixel-btn bg-slate-800 border-emerald-600/70 text-emerald-300 px-2 py-0.5 cursor-pointer"
            >
              +2.5B Mevduat
            </button>
            <button
              type="button"
              onClick={() => setStockTL((v) => v + 2500)}
              className="pixel-btn bg-slate-800 border-sky-600/70 text-sky-300 px-2 py-0.5 cursor-pointer"
            >
              +2.5B Hisse
            </button>
            <button
              type="button"
              onClick={() => setGoldTL((v) => v + 2500)}
              className="pixel-btn bg-slate-800 border-amber-600/70 text-amber-300 px-2 py-0.5 cursor-pointer"
            >
              +2.5B Altın
            </button>
            {(depositTL > 0 || stockTL > 0 || goldTL > 0) && (
              <button
                type="button"
                onClick={() => {
                  setDepositTL(0);
                  setStockTL(0);
                  setGoldTL(0);
                }}
                className="pixel-btn bg-slate-900 border-slate-600 text-slate-400 px-2 py-0.5 cursor-pointer"
              >
                Sıfırla
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Mevduata Ekle (TL)</span>
            <input
              type="number"
              min={0}
              step={500}
              value={depositTL}
              onChange={(e) => setDepositTL(Number(e.target.value) || 0)}
              className="bg-slate-900 border border-slate-600 px-2 py-1 text-slate-100"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Hisseye Ekle (TL)</span>
            <input
              type="number"
              min={0}
              step={500}
              value={stockTL}
              onChange={(e) => setStockTL(Number(e.target.value) || 0)}
              className="bg-slate-900 border border-slate-600 px-2 py-1 text-slate-100"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Altın/Döviz (TL)</span>
            <input
              type="number"
              min={0}
              step={500}
              value={goldTL}
              onChange={(e) => setGoldTL(Number(e.target.value) || 0)}
              className="bg-slate-900 border border-slate-600 px-2 py-1 text-slate-100"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-400">Ek Kredi Öde (TL)</span>
            <input
              type="number"
              min={0}
              step={500}
              disabled={finance.loans.length === 0}
              value={extraLoanTL}
              onChange={(e) => setExtraLoanTL(Number(e.target.value) || 0)}
              className="bg-slate-900 border border-slate-600 px-2 py-1 text-slate-100 disabled:opacity-40"
            />
          </label>
        </div>
      </div>

      {/* Yatırımdan Nakit Bozdurma (Likidite için) */}
      {totalInvKurus > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-slate-900/70 border border-slate-700 p-2 text-xs">
          <span className="text-slate-300 font-semibold">Yatırımdan Nakit Çek (TL):</span>
          <input
            type="number"
            min={0}
            step={1000}
            value={withdrawTL}
            onChange={(e) => setWithdrawTL(Number(e.target.value) || 0)}
            className="bg-slate-950 border border-slate-600 px-2 py-1 w-28 text-slate-100"
          />
          <button
            type="button"
            onClick={() => setWithdrawTL(Math.floor(totalInvKurus / 100))}
            className="pixel-btn bg-slate-800 border-slate-600 text-sky-300 px-2 py-1 text-[11px] cursor-pointer"
          >
            Tümünü Çek ({formatTRY(totalInvKurus)})
          </button>
        </div>
      )}

      {/* Kariyer ve Gelişim Seçenekleri */}
      <div className="flex flex-wrap gap-4 text-xs pt-0.5">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            disabled={isUnemployed}
            checked={workOvertime}
            onChange={(e) => setWorkOvertime(e.target.checked)}
            className="accent-emerald-400"
          />
          <span className={isUnemployed ? 'text-slate-500' : 'text-slate-200'}>
            Ek Mesai Yap (Gelir +, Mutluluk -5, Sosyal -3)
          </span>
        </label>

        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={studyFinance}
            onChange={(e) => setStudyFinance(e.target.checked)}
            className="accent-sky-400"
          />
          <span className="text-slate-200">Finansal Eğitim (+2 Okuryazarlık)</span>
        </label>
      </div>

      <button
        type="submit"
        disabled={!isPlaying}
        className="pixel-btn bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-slate-950 font-extrabold py-2.5 px-4 text-sm uppercase tracking-wider cursor-pointer mt-1"
      >
        Ayı İlerlet ▶
      </button>
    </form>
  );
};
