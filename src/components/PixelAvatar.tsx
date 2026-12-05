import React from 'react';
import type { OccupationId } from '../types/index.ts';

interface PixelAvatarProps {
  seed: number;
  occupation: OccupationId;
  ageYears: number;
}

const SKIN_TONES = ['#f5cba7', '#e5b887', '#d4a373', '#c68642'] as const;
const HAIR_COLORS = ['#1e293b', '#451a03', '#78350f', '#92400e', '#64748b'] as const;
const SHIRT_COLORS: Record<OccupationId, string> = {
  ogrenci: '#38bdf8',
  issiz: '#64748b',
  hizmet_personeli: '#f59e0b',
  teknisyen: '#ea580c',
  ofis_calisani: '#3b82f6',
  ogretmen: '#10b981',
  muhendis: '#6366f1',
  yazilimci: '#8b5cf6',
  doktor: '#f8fafc',
  esnaf: '#14b8a6',
};

export const PixelAvatar: React.FC<PixelAvatarProps> = ({ seed, occupation, ageYears }) => {
  const skin = SKIN_TONES[seed % SKIN_TONES.length] ?? '#e5b887';
  const hair = ageYears >= 44 ? '#94a3b8' : (HAIR_COLORS[(seed >> 2) % HAIR_COLORS.length] ?? '#1e293b');
  const shirt = SHIRT_COLORS[occupation] ?? '#3b82f6';
  const hasGlasses = (seed % 3) === 0;

  return (
    <svg
      viewBox="0 0 16 16"
      className="w-20 h-20 border-2 border-slate-600 bg-slate-900 shrink-0"
      shapeRendering="crispEdges"
      aria-label="Karakter Pixel Avatar"
    >
      {/* Arka plan piksel ızgarası */}
      <rect width="16" height="16" fill="#0f172a" />
      <rect x="1" y="1" width="14" height="14" fill="#1e293b" />

      {/* Saç */}
      <rect x="5" y="2" width="6" height="2" fill={hair} />
      <rect x="4" y="3" width="8" height="2" fill={hair} />

      {/* Yüz */}
      <rect x="5" y="4" width="6" height="5" fill={skin} />
      <rect x="4" y="5" width="1" height="3" fill={skin} />
      <rect x="11" y="5" width="1" height="3" fill={skin} />

      {/* Gözler */}
      <rect x="6" y="6" width="1" height="1" fill="#0f172a" />
      <rect x="9" y="6" width="1" height="1" fill="#0f172a" />

      {/* Gözlük (opsiyonel) */}
      {hasGlasses && (
        <>
          <rect x="5" y="6" width="3" height="1" fill="#38bdf8" fillOpacity="0.45" />
          <rect x="8" y="6" width="3" height="1" fill="#38bdf8" fillOpacity="0.45" />
        </>
      )}

      {/* Ağız */}
      <rect x="7" y="8" width="2" height="1" fill="#9a3412" />

      {/* Boyun ve Kıyafet */}
      <rect x="7" y="9" width="2" height="1" fill={skin} />
      <rect x="4" y="10" width="8" height="5" fill={shirt} />
      <rect x="3" y="11" width="1" height="4" fill={shirt} />
      <rect x="12" y="11" width="1" height="4" fill={shirt} />

      {/* Yaka detayı */}
      <rect x="7" y="10" width="2" height="2" fill="#e2e8f0" />
    </svg>
  );
};
