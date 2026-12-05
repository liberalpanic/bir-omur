import React, { useEffect, useMemo, useState } from 'react';
import type { SimulationState } from '../types/index.ts';
import { generateCharacterStory } from '../engine/character/story.ts';
import { formatTRY } from '../engine/finance/money.ts';
import { calculateNetWorth } from '../engine/finance/math.ts';
import { PixelAvatar } from './PixelAvatar.tsx';

interface IntroScreenProps {
  sim: SimulationState;
  onStart: () => void;
  onReroll: () => void;
}

const SLOT_NAMES = ['Deniz Kaya', 'Elif Demir', 'Mert Çelik', 'Zeynep Aydın', 'Can Öztürk', 'Selin Yıldız', 'Burak Koç', 'Ece Arslan'];
const SLOT_CITIES = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Eskişehir', 'Zonguldak'];
const SLOT_JOBS = ['Öğretmen', 'Mühendis', 'Tekniker', 'Esnaf', 'Doktor', 'Öğrenci', 'Ofis Uzmanı', 'Yazılımcı'];

const TONE_CLASS = {
  good: 'bg-emerald-900/70 border-emerald-500 text-emerald-200',
  warn: 'bg-amber-900/60 border-amber-500 text-amber-200',
  bad: 'bg-rose-900/70 border-rose-500 text-rose-200',
  neutral: 'bg-slate-800 border-slate-500 text-slate-200',
} as const;

export const IntroScreen: React.FC<IntroScreenProps> = ({ sim, onStart, onReroll }) => {
  const [rolling, setRolling] = useState(true);
  const [tick, setTick] = useState(0);

  // Zar atma animasyonu: yalnızca görsel, oyun rastgeleliğini etkilemez.
  useEffect(() => {
    setRolling(true);
    const iv = window.setInterval(() => setTick((t) => t + 1), 90);
    const to = window.setTimeout(() => {
      setRolling(false);
      window.clearInterval(iv);
    }, 2200);
    return () => {
      window.clearInterval(iv);
      window.clearTimeout(to);
    };
  }, [sim.seed]);

  const story = useMemo(() => generateCharacterStory(sim), [sim]);
  const f = sim.finance;
  const debt = f.loans.reduce((s, l) => s + l.remainingPrincipalKurus, 0) + f.creditCard.balanceKurus;
  const inv = f.investments.mevduatKurus + f.investments.hisseKurus + f.investments.altinDovizKurus;
  const netWorth = calculateNetWorth(f.cashKurus, inv, debt);
  const c = sim.character;

  if (rolling) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0b1020]">
        <div className="pixel-panel-accent p-8 max-w-md w-full text-center flex flex-col gap-4">
          <div className="text-5xl animate-bounce" aria-hidden>🎲</div>
          <p className="text-xs text-slate-400 uppercase tracking-widest">
            Türkiye’de rastgele bir hayat seçiliyor…
          </p>
          <div className="bg-slate-900 border-2 border-slate-600 p-3 text-sm font-bold text-amber-300">
            {SLOT_NAMES[tick % SLOT_NAMES.length]}
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-slate-900 border border-slate-700 p-2 text-sky-300">
              {SLOT_CITIES[(tick * 3) % SLOT_CITIES.length]}
            </div>
            <div className="bg-slate-900 border border-slate-700 p-2 text-emerald-300">
              {SLOT_JOBS[(tick * 5) % SLOT_JOBS.length]}
            </div>
          </div>
          <p className="text-[11px] text-slate-500">Seed #{sim.seed} • Tamamen yerel, internetsiz</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b1020] p-4 flex items-start justify-center">
      <div className="max-w-3xl w-full flex flex-col gap-4 intro-fade">
        <div className="text-center pt-2">
          <p className="text-[11px] uppercase tracking-[0.3em] text-slate-500">Bir Ömür</p>
          <h1 className="text-xl font-extrabold text-amber-300 mt-1">Zarlar atıldı. Hayatın bu:</h1>
          <p className="text-xs text-slate-400 mt-1">
            Bu karakter tamamen sentetiktir ve seed #{sim.seed} ile rastgele üretildi.
          </p>
        </div>

        <section className="pixel-panel-accent p-5 flex flex-col gap-4">
          <div className="flex items-start gap-4">
            <PixelAvatar seed={c.avatarSeed} occupation={c.occupation} ageYears={c.ageYears} />
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-slate-100">{c.name}</h2>
              <p className="text-sm text-sky-300">{c.occupationTitle}</p>
              <p className="text-xs text-slate-300 mt-1">
                {c.ageYears} yaş • {c.cityName} • {c.maritalStatus === 'evli' ? 'Evli' : 'Bekar'}
                {c.childrenCount > 0 ? ` • ${c.childrenCount} çocuk` : ''}
              </p>
              <div className="mt-2 flex items-center gap-2 text-xs">
                <span className="text-slate-400">Zorluk:</span>
                <span className="flex gap-0.5">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <span
                      key={i}
                      className={`w-3 h-3 border border-slate-600 ${
                        i <= story.difficulty.level ? 'bg-rose-500' : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </span>
                <span className="font-bold text-rose-300">{story.difficulty.label}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2 text-sm text-slate-200 leading-relaxed border-l-4 border-amber-500 pl-3">
            {story.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {story.traits.map((t) => (
              <span key={t.label} className={`text-[11px] px-2 py-0.5 border ${TONE_CLASS[t.tone]}`}>
                {t.label}
              </span>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          {[
            ['Nakit', formatTRY(f.cashKurus), 'text-emerald-300'],
            ['Yatırım', formatTRY(inv), 'text-sky-300'],
            ['Toplam Borç', formatTRY(debt), 'text-rose-300'],
            ['Net Varlık', formatTRY(netWorth), netWorth >= 0 ? 'text-sky-300' : 'text-rose-400'],
            ['Aylık Net Gelir', formatTRY(f.monthlyNetSalaryKurus), 'text-emerald-300'],
            ['Kira', c.housingStatus === 'kira' ? formatTRY(f.rentKurus) : 'Yok', 'text-amber-300'],
            ['Kart Limiti', f.creditCard.hasCard ? formatTRY(f.creditCard.limitKurus) : 'Kartı yok', 'text-slate-200'],
            ['Kredi Skoru', `${f.creditScore} / 1900`, 'text-amber-300'],
          ].map(([label, value, color]) => (
            <div key={label} className="pixel-panel p-3">
              <div className="text-slate-400">{label}</div>
              <div className={`font-bold mt-1 ${color}`}>{value}</div>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="pixel-panel p-4">
            <h3 className="font-bold text-amber-300 uppercase tracking-wider mb-2">Ana Hedefin</h3>
            <p className="text-slate-100 font-semibold">{sim.goal.title}</p>
            <p className="text-slate-300 mt-1 leading-relaxed">{sim.goal.description}</p>
            <p className="text-slate-500 mt-2">
              Süre: {sim.maxMonths} ay ({sim.mode === 'fast' ? 'Hızlı Yaşam' : 'Gerçekçi Yaşam'})
            </p>
          </div>
          <div className="pixel-panel p-4">
            <h3 className="font-bold text-rose-300 uppercase tracking-wider mb-2">Seni Neler Bekliyor?</h3>
            <ul className="list-disc list-inside text-slate-300 flex flex-col gap-1">
              {story.challenges.map((ch) => (
                <li key={ch}>{ch}</li>
              ))}
            </ul>
          </div>
        </section>

        <div className="pixel-panel p-3 text-[11px] text-slate-400 leading-relaxed">
          <strong className="text-slate-300">Nasıl oynanır?</strong> Her tur bir aydır. Olaylara karşılık seçim yap,
          harcama/borç/yatırım kararlarını ver, “Ayı İlerlet”e bas. Hedefe süre dolmadan ulaş; iflas veya
          temerrüde düşme.
        </div>

        <div className="flex flex-wrap justify-center gap-3 pb-6">
          <button
            type="button"
            onClick={onReroll}
            className="pixel-btn bg-slate-800 border-slate-500 text-slate-200 px-4 py-2.5 text-sm cursor-pointer"
          >
            🎲 Başka Bir Hayat Çek
          </button>
          <button
            type="button"
            onClick={onStart}
            className="pixel-btn bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-slate-950 font-extrabold px-6 py-2.5 text-sm uppercase tracking-wider cursor-pointer"
          >
            Bu Hayatı Yaşa ▶
          </button>
        </div>
      </div>
    </div>
  );
};
