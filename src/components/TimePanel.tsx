import React from 'react';
import type { DifficultyLevel, GameMode, MacroEconomyState } from '../types/index.ts';

interface TimePanelProps {
  currentMonth: number;
  maxMonths: number;
  mode: GameMode;
  difficulty: DifficultyLevel;
  economy: MacroEconomyState;
  seed: number;
}

const REGIME_LABELS: Record<MacroEconomyState['regime'], { label: string; color: string }> = {
  istikrar: { label: 'İstikrarlı', color: 'text-emerald-300' },
  enflasyonist: { label: 'Enflasyonist', color: 'text-rose-300' },
  durgunluk: { label: 'Durgunluk', color: 'text-amber-300' },
  toparlanma: { label: 'Toparlanma', color: 'text-sky-300' },
};

const DIFF_BADGES: Record<DifficultyLevel, { label: string; cls: string }> = {
  kolay: { label: 'KOLAY', cls: 'bg-emerald-900/70 border-emerald-500 text-emerald-200' },
  normal: { label: 'NORMAL', cls: 'bg-amber-900/70 border-amber-500 text-amber-200' },
  zor: { label: 'ZOR', cls: 'bg-rose-900/70 border-rose-500 text-rose-200' },
};

export const TimePanel: React.FC<TimePanelProps> = ({
  currentMonth,
  maxMonths,
  mode,
  difficulty,
  economy,
  seed,
}) => {
  const year = Math.floor((currentMonth - 1) / 12) + 1;
  const monthInYear = ((currentMonth - 1) % 12) + 1;
  const progressPct = Math.min(100, Math.round((currentMonth / maxMonths) * 100));
  const regimeInfo = REGIME_LABELS[economy.regime];
  const diffInfo = DIFF_BADGES[difficulty];

  return (
    <section className="pixel-panel p-3.5 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="px-2 py-0.5 bg-sky-900/70 border border-sky-500 text-sky-200 font-bold">
            {mode === 'fast' ? 'HIZLI YAŞAM' : 'GERÇEKÇİ YAŞAM'}
          </span>
          <span className={`px-2 py-0.5 border font-bold ${diffInfo.cls}`}>
            {diffInfo.label}
          </span>
          <span className="text-slate-400">Seed: #{seed}</span>
        </div>
        <div className="text-slate-200 font-bold">
          Yıl {year} • Ay {monthInYear} ({currentMonth}/{maxMonths})
        </div>
      </div>

      <div className="w-full h-2.5 bg-slate-900 border border-slate-700 overflow-hidden">
        <div
          className="h-full bg-emerald-500 transition-all duration-200"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-300 pt-0.5">
        <span>
          Rejim: <strong className={regimeInfo.color}>{regimeInfo.label}</strong>
        </span>
        <span>
          Enflasyon: <strong className="text-amber-300">%{(economy.monthlyInflation * 100).toFixed(1)}/ay</strong>
        </span>
        <span>
          Mevduat: <strong className="text-emerald-300">%{(economy.monthlyDepositRate * 100).toFixed(1)}/ay</strong>
        </span>
      </div>
    </section>
  );
};
