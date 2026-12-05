import React from 'react';
import type { LifeLogEntry } from '../types/index.ts';
import { formatTRY } from '../engine/finance/money.ts';

interface LifeFeedPanelProps {
  entries: LifeLogEntry[];
  lastCompletedMonth: number;
}

const TONE_STYLES: Record<LifeLogEntry['tone'], { border: string; title: string; badge: string }> = {
  good: {
    border: 'border-emerald-500/70 bg-emerald-950/30',
    title: 'text-emerald-300',
    badge: 'bg-emerald-900/80 text-emerald-200 border-emerald-500',
  },
  bad: {
    border: 'border-rose-500/70 bg-rose-950/30',
    title: 'text-rose-300',
    badge: 'bg-rose-900/80 text-rose-200 border-rose-500',
  },
  warn: {
    border: 'border-amber-500/70 bg-amber-950/30',
    title: 'text-amber-300',
    badge: 'bg-amber-900/80 text-amber-200 border-amber-500',
  },
  info: {
    border: 'border-sky-500/50 bg-slate-900/80',
    title: 'text-sky-300',
    badge: 'bg-sky-900/70 text-sky-200 border-sky-500',
  },
};

const CATEGORY_LABELS: Record<LifeLogEntry['category'], string> = {
  olay: 'OLAY',
  karar: 'KARAR',
  kredi: 'KREDİ',
  yatirim: 'YATIRIM',
  ekonomi: 'EKONOMİ',
  uyari: 'UYARI',
  sosyal: 'SOSYAL',
};

export const LifeFeedPanel: React.FC<LifeFeedPanelProps> = ({
  entries,
  lastCompletedMonth,
}) => {
  return (
    <section className="pixel-panel p-4 flex flex-col gap-2.5">
      <div className="flex items-center justify-between border-b border-slate-700 pb-2">
        <h3 className="text-sm font-bold uppercase tracking-wider text-emerald-300">
          Hayat Günlüğü & Karar Sonuçları
        </h3>
        <span className="text-[11px] text-slate-400">
          {lastCompletedMonth > 0 ? `Son Tamamlanan: Ay #${lastCompletedMonth}` : 'Başlangıç'}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="text-xs text-slate-400 py-4 text-center bg-slate-900/50 border border-slate-800">
          İlk kararlarını verip ayı ilerlettiğinde karakterinin başından geçenler ve kararlarının sonuçları burada akacak.
        </div>
      ) : (
        <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
          {entries.slice(0, 30).map((entry) => {
            const style = TONE_STYLES[entry.tone];
            const isLatest = lastCompletedMonth > 0 && entry.monthIndex === lastCompletedMonth;
            return (
              <div
                key={entry.id}
                className={`border-l-4 border border-slate-800 p-2.5 text-xs flex flex-col gap-1 ${style.border} ${
                  isLatest ? 'ring-1 ring-slate-600/70' : 'opacity-85'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 border ${style.badge}`}>
                      {CATEGORY_LABELS[entry.category]}
                    </span>
                    <span className={`font-bold truncate ${style.title}`}>{entry.title}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    Ay {entry.monthIndex} • {entry.ageYears}y {entry.ageMonths}a
                  </span>
                </div>

                <p className="text-slate-300 leading-relaxed">{entry.detail}</p>

                {(entry.cashDeltaKurus !== undefined && entry.cashDeltaKurus !== 0) ||
                (entry.scoreDelta !== undefined && entry.scoreDelta !== 0) ||
                (entry.happinessDelta !== undefined && entry.happinessDelta !== 0) ||
                (entry.socialDelta !== undefined && entry.socialDelta !== 0) ? (
                  <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] font-semibold">
                    {entry.cashDeltaKurus !== undefined && entry.cashDeltaKurus !== 0 && (
                      <span
                        className={
                          entry.cashDeltaKurus > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        {entry.cashDeltaKurus > 0 ? '+' : ''}
                        {formatTRY(entry.cashDeltaKurus)}
                      </span>
                    )}
                    {entry.scoreDelta !== undefined && entry.scoreDelta !== 0 && (
                      <span
                        className={entry.scoreDelta > 0 ? 'text-amber-300' : 'text-rose-400'}
                      >
                        Skor {entry.scoreDelta > 0 ? `+${entry.scoreDelta} ▲` : `${entry.scoreDelta} ▼`}
                      </span>
                    )}
                    {entry.happinessDelta !== undefined && entry.happinessDelta !== 0 && (
                      <span
                        className={entry.happinessDelta > 0 ? 'text-emerald-300' : 'text-rose-400'}
                      >
                        Mutluluk {entry.happinessDelta > 0 ? `+${entry.happinessDelta}` : entry.happinessDelta}
                      </span>
                    )}
                    {entry.socialDelta !== undefined && entry.socialDelta !== 0 && (
                      <span
                        className={entry.socialDelta > 0 ? 'text-fuchsia-300' : 'text-rose-400'}
                      >
                        Sosyal {entry.socialDelta > 0 ? `+${entry.socialDelta}` : entry.socialDelta}
                      </span>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
