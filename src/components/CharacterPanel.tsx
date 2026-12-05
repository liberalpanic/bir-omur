import React from 'react';
import type { CharacterProfile, MainGoal, WellbeingState } from '../types/index.ts';
import { PixelAvatar } from './PixelAvatar.tsx';

interface CharacterPanelProps {
  character: CharacterProfile;
  goal: MainGoal;
  wellbeing: WellbeingState;
  stabilityMonthsCount: number;
}

const EDUCATION_LABELS: Record<CharacterProfile['education'], string> = {
  lise: 'Lise',
  onlisans: 'Ön Lisans',
  lisans: 'Lisans',
  yukseklisans: 'Yüksek Lisans',
};

const HOUSING_LABELS: Record<CharacterProfile['housingStatus'], string> = {
  kira: 'Kiracı',
  ev_sahibi: 'Ev Sahibi',
  aile_yani: 'Aile Yanı',
};

const RISK_LABELS: Record<CharacterProfile['riskTolerance'], string> = {
  dusuk: 'Düşük',
  orta: 'Orta',
  yuksek: 'Yüksek',
};

export const CharacterPanel: React.FC<CharacterPanelProps> = ({
  character,
  goal,
  wellbeing,
  stabilityMonthsCount,
}) => {
  const happyLow = wellbeing.happiness < wellbeing.minHappinessThreshold;
  const socialLow = wellbeing.socialScore < wellbeing.minSocialThreshold;
  const relationshipLabel =
    character.maritalStatus === 'evli'
      ? 'Evli'
      : character.hasPartner
        ? 'İlişkisi Var'
        : 'Bekar';

  return (
    <section className="pixel-panel p-4 flex flex-col gap-3">
      <div className="flex items-start gap-3">
        <PixelAvatar
          seed={character.avatarSeed}
          occupation={character.occupation}
          ageYears={character.ageYears}
        />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-amber-300 truncate">{character.name}</h2>
          <p className="text-xs text-sky-300">{character.occupationTitle}</p>
          <p className="text-xs text-slate-300 mt-1">
            {character.ageYears} yaş {character.ageMonths} ay • {character.cityName}
          </p>
          <p className="text-xs text-slate-400">
            {relationshipLabel}
            {character.childrenCount > 0 ? ` • ${character.childrenCount} çocuk` : ''} •{' '}
            {HOUSING_LABELS[character.housingStatus]}
          </p>
        </div>
      </div>

      {/* Mutluluk & Sosyal Skor Çubukları */}
      <div className="grid grid-cols-2 gap-2.5 bg-slate-900/80 border border-slate-700 p-2.5 text-xs">
        <div className="flex flex-col gap-1">
          <div className="flex justify-between">
            <span className="text-slate-300 font-semibold">Mutluluk</span>
            <span className={happyLow ? 'text-rose-400 font-bold' : 'text-emerald-300 font-bold'}>
              {wellbeing.happiness}/100
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-950 border border-slate-700 relative overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                happyLow
                  ? 'bg-rose-500'
                  : wellbeing.happiness < 45
                    ? 'bg-amber-400'
                    : 'bg-emerald-500'
              }`}
              style={{ width: `${wellbeing.happiness}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-rose-300"
              style={{ left: `${wellbeing.minHappinessThreshold}%` }}
              title={`Minimum eşik: ${wellbeing.minHappinessThreshold}`}
            />
          </div>
          <span className="text-[10px] text-slate-500">
            Min eşik: {wellbeing.minHappinessThreshold}+
          </span>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between">
            <span className="text-slate-300 font-semibold">Sosyal Skor</span>
            <span className={socialLow ? 'text-rose-400 font-bold' : 'text-fuchsia-300 font-bold'}>
              {wellbeing.socialScore}/100
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-950 border border-slate-700 relative overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                socialLow
                  ? 'bg-rose-500'
                  : wellbeing.socialScore < 45
                    ? 'bg-amber-400'
                    : 'bg-fuchsia-500'
              }`}
              style={{ width: `${wellbeing.socialScore}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-rose-300"
              style={{ left: `${wellbeing.minSocialThreshold}%` }}
              title={`Minimum eşik: ${wellbeing.minSocialThreshold}`}
            />
          </div>
          <span className="text-[10px] text-slate-500">
            Min eşik: {wellbeing.minSocialThreshold}+
          </span>
        </div>

        {(happyLow || socialLow) && (
          <div className="col-span-2 text-[11px] text-rose-300 bg-rose-950/60 border border-rose-500/70 px-2 py-1">
            Dikkat: Kritik eşiğin altındasın ({wellbeing.consecutiveLowWellbeingMonths}/3 ay). Sosyal aktivite veya rahat harcama ile dengele!
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs border-t border-slate-700 pt-2">
        <div>
          <span className="text-slate-400">Eğitim:</span>{' '}
          <span className="text-slate-200">{EDUCATION_LABELS[character.education]}</span>
        </div>
        <div>
          <span className="text-slate-400">Araç:</span>{' '}
          <span className="text-slate-200">{character.hasCar ? 'Var' : 'Yok'}</span>
        </div>
        <div>
          <span className="text-slate-400">Risk İştahı:</span>{' '}
          <span className="text-slate-200">{RISK_LABELS[character.riskTolerance]}</span>
        </div>
        <div>
          <span className="text-slate-400">Okuryazarlık:</span>{' '}
          <span className="text-emerald-300 font-bold">{character.financialLiteracy}/100</span>
        </div>
      </div>

      <div className="bg-slate-900/90 border-2 border-amber-500/60 p-2.5 text-xs">
        <div className="text-amber-300 font-bold uppercase tracking-wider mb-1">
          Ana Hedef: {goal.title}
        </div>
        <p className="text-slate-300 leading-relaxed">{goal.description}</p>
        {goal.type === 'finansal_istikrar' && goal.targetStabilityMonths && (
          <div className="mt-1.5 text-emerald-300 font-semibold">
            İstikrar Sayacı: {stabilityMonthsCount} / {goal.targetStabilityMonths} ay
          </div>
        )}
      </div>
    </section>
  );
};
