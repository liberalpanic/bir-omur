import React from 'react';
import type { Kurus, SocialContact } from '../types/index.ts';
import { formatTRY, toKurus } from '../engine/finance/money.ts';
import { getMaxBorrowFromContact } from '../engine/social/contacts.ts';

interface SocialContactsPanelProps {
  contacts: SocialContact[];
  cashKurus: Kurus;
  currentMonth: number;
  isPlaying: boolean;
  onInteract: (contactId: string, action: 'kahve' | 'hediye') => void;
  onBorrow: (contactId: string, amountKurus: Kurus) => void;
  onRepay: (contactId: string, amountKurus: Kurus) => void;
}

const RELATION_BADGES: Record<SocialContact['relation'], { label: string; cls: string }> = {
  es: { label: 'Eş', cls: 'bg-rose-900/80 border-rose-400 text-rose-200' },
  sevgili: { label: 'Sevgili', cls: 'bg-fuchsia-900/80 border-fuchsia-400 text-fuchsia-200' },
  arkadas: { label: 'Arkadaş', cls: 'bg-sky-900/70 border-sky-500 text-sky-200' },
};

export const SocialContactsPanel: React.FC<SocialContactsPanelProps> = ({
  contacts,
  cashKurus,
  currentMonth,
  isPlaying,
  onInteract,
  onBorrow,
  onRepay,
}) => {
  if (contacts.length === 0) return null;

  return (
    <section className="pixel-panel p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between border-b border-slate-700 pb-2">
        <h3 className="text-sm font-bold uppercase tracking-wider text-fuchsia-300">
          Yakın Çevre & İlişkiler ({contacts.length})
        </h3>
        <span className="text-[10px] text-slate-400">
          İlişki 55+ ise sıkışınca faizsiz borç isteyebilirsin
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        {contacts.map((c) => {
          const badge = RELATION_BADGES[c.relation];
          const maxBorrow = getMaxBorrowFromContact(c);
          const borrowStep = Math.min(maxBorrow, toKurus(10_000));
          const isOverdue =
            c.owedToThemKurus > 0 && c.debtDueMonth !== undefined && currentMonth >= c.debtDueMonth;

          return (
            <div
              key={c.id}
              className="bg-slate-900/85 border border-slate-700 p-2.5 text-xs flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-100">{c.name}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 border ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
                <span
                  className={`font-bold ${
                    c.affinity >= 65
                      ? 'text-emerald-300'
                      : c.affinity >= 45
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  İlişki: {c.affinity}/100
                </span>
              </div>

              <div className="w-full h-2 bg-slate-950 border border-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    c.affinity >= 65
                      ? 'bg-emerald-500'
                      : c.affinity >= 45
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                  }`}
                  style={{ width: `${c.affinity}%` }}
                />
              </div>

              {c.owedToThemKurus > 0 && (
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-2 py-1 border text-[11px] ${
                    isOverdue
                      ? 'bg-rose-950/70 border-rose-500 text-rose-200'
                      : 'bg-amber-950/50 border-amber-500/70 text-amber-200'
                  }`}
                >
                  <span>
                    Borcun: <strong>{formatTRY(c.owedToThemKurus)}</strong>
                    {c.debtDueMonth !== undefined ? ` (Vade: Ay #${c.debtDueMonth})` : ''}
                  </span>
                  <button
                    type="button"
                    disabled={!isPlaying || cashKurus <= 0}
                    onClick={() => onRepay(c.id, c.owedToThemKurus)}
                    className="pixel-btn bg-emerald-700 hover:bg-emerald-600 border-emerald-400 text-white px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                  >
                    Borcu Öde
                  </button>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <button
                  type="button"
                  disabled={!isPlaying || cashKurus < toKurus(750)}
                  onClick={() => onInteract(c.id, 'kahve')}
                  className="pixel-btn bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200 px-2 py-1 cursor-pointer"
                >
                  Kahve (750 ₺)
                </button>
                <button
                  type="button"
                  disabled={!isPlaying || cashKurus < toKurus(2000)}
                  onClick={() => onInteract(c.id, 'hediye')}
                  className="pixel-btn bg-slate-800 hover:bg-slate-700 border-fuchsia-600/70 text-fuchsia-200 px-2 py-1 cursor-pointer"
                >
                  Hediye (2.000 ₺)
                </button>
                {c.owedToThemKurus === 0 && (
                  <button
                    type="button"
                    disabled={!isPlaying || maxBorrow <= 0}
                    onClick={() => onBorrow(c.id, borrowStep)}
                    className="pixel-btn bg-slate-800 hover:bg-slate-700 border-amber-500/70 text-amber-300 px-2 py-1 cursor-pointer"
                    title={
                      maxBorrow > 0
                        ? `Maksimum ${formatTRY(maxBorrow)} borç isteyebilirsin`
                        : 'Borç istemek için ilişki puanı en az 55 olmalı'
                    }
                  >
                    {maxBorrow > 0 ? `Borç İste (+${formatTRY(borrowStep)})` : 'Borç (55+ İlişki)'}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
