import React from 'react';
import type { GameEvent } from '../types/index.ts';

interface EventPanelProps {
  events: GameEvent[];
  onSelectChoice: (eventId: string, choiceId: string) => void;
}

const CATEGORY_BADGES: Record<GameEvent['category'], string> = {
  kariyer: 'bg-indigo-900 text-indigo-200 border-indigo-500',
  saglik: 'bg-rose-900 text-rose-200 border-rose-500',
  aile: 'bg-amber-900 text-amber-200 border-amber-500',
  ekonomi: 'bg-emerald-900 text-emerald-200 border-emerald-500',
  ulasim: 'bg-orange-900 text-orange-200 border-orange-500',
  yatirim: 'bg-sky-900 text-sky-200 border-sky-500',
  firsat: 'bg-teal-900 text-teal-200 border-teal-500',
  sosyal: 'bg-fuchsia-900 text-fuchsia-200 border-fuchsia-500',
};

export const EventPanel: React.FC<EventPanelProps> = ({ events, onSelectChoice }) => {
  return (
    <section className="pixel-panel p-4 flex flex-col gap-3">
      <h3 className="text-sm font-bold uppercase tracking-wider text-amber-300 border-b border-slate-700 pb-2">
        Bu Ayın Olayları ({events.length})
      </h3>

      {events.length === 0 ? (
        <div className="text-xs text-slate-400 py-4 text-center bg-slate-900/50 border border-slate-800">
          Bu ay olağan dışı bir olay yaşanmadı. Finansal kararlarını verip ayı ilerletebilirsin.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="bg-slate-900/90 border-2 border-slate-700 p-3 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-100">{ev.title}</span>
                <span
                  className={`text-[10px] uppercase px-1.5 py-0.5 border ${CATEGORY_BADGES[ev.category]}`}
                >
                  {ev.category}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{ev.description}</p>

              {ev.choices.length > 0 && (
                <div className="flex flex-col gap-1.5 mt-1">
                  {ev.choices.map((ch) => {
                    const isSelected =
                      ev.chosenChoiceId === ch.id ||
                      (!ev.chosenChoiceId && ev.choices[0]?.id === ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onSelectChoice(ev.id, ch.id)}
                        className={`pixel-btn text-left p-2 text-xs cursor-pointer ${
                          isSelected
                            ? 'bg-sky-900/80 border-sky-400 text-sky-100'
                            : 'bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <div className="font-bold">
                          {isSelected ? '▶ ' : '○ '}
                          {ch.label}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{ch.description}</div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
