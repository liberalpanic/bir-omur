import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonteCarloConfig, MonteCarloResult, SimulationState } from '../types/index.ts';
import { formatTRY, fromKurus } from '../engine/finance/money.ts';
import { runMonteCarloAnalysis } from '../engine/monte-carlo/runner.ts';

interface MonteCarloPanelProps {
  currentSim: SimulationState;
}

export const MonteCarloPanel: React.FC<MonteCarloPanelProps> = ({ currentSim }) => {
  const [runs, setRuns] = useState<number>(500);
  const [strategy, setStrategy] = useState<MonteCarloConfig['strategy']>('dengeli');
  const [sameCharacter, setSameCharacter] = useState<boolean>(true);
  const [result, setResult] = useState<MonteCarloResult | null>(null);

  const handleRun = () => {
    const res = runMonteCarloAnalysis(
      {
        runs,
        seed: currentSim.seed,
        mode: currentSim.mode,
        strategy,
      },
      sameCharacter ? currentSim : undefined
    );
    setResult(res);
  };

  const percentileChartData = result
    ? [
        { name: '%5 (En Kötü)', tl: Math.round(fromKurus(result.percentilesNetWorthKurus.p5)) },
        { name: '%25', tl: Math.round(fromKurus(result.percentilesNetWorthKurus.p25)) },
        { name: '%50 (Medyan)', tl: Math.round(fromKurus(result.percentilesNetWorthKurus.p50)) },
        { name: '%75', tl: Math.round(fromKurus(result.percentilesNetWorthKurus.p75)) },
        { name: '%95 (En İyi)', tl: Math.round(fromKurus(result.percentilesNetWorthKurus.p95)) },
      ]
    : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="pixel-panel-accent p-4 text-xs leading-relaxed text-slate-300 flex flex-col gap-2">
        <h3 className="text-sm font-bold uppercase tracking-wider text-sky-300">
          Monte Carlo Nedir, Ne İşe Yarar?
        </h3>
        <p>
          Oyunda her ay şans devreye girer: işten çıkarılma, araç arızası, enflasyon dalgalanması… Tek bir oyunda
          başarılı olman, kararlarının iyi olduğunu mu yoksa sadece şanslı olduğunu mu gösterir? Monte Carlo bunu
          ölçer: <strong className="text-slate-100">aynı karakteri, aynı başlangıç durumuyla yüzlerce kez farklı
          rastgele olaylarla baştan yaşatır</strong> ve sonuçları toplar.
        </p>
        <ul className="list-disc list-inside flex flex-col gap-1">
          <li><strong className="text-emerald-300">Başarı olasılığı:</strong> 100 paralel hayatın kaçında hedefe ulaşıldı?</li>
          <li><strong className="text-rose-300">İflas olasılığı:</strong> Kaçında iflas/temerrüt yaşandı? Riskin ne kadar yüksek?</li>
          <li><strong className="text-sky-300">Yüzdelikler (%5–%95):</strong> En kötü %5’lik şanssızlıkta ve en iyi %5’te net varlık ne olur?</li>
          <li><strong className="text-amber-300">Duyarlılık:</strong> Tasarruflu veya rahat yaşamak sonucu ne kadar değiştirir?</li>
        </ul>
        <p>
          <strong className="text-slate-100">Nasıl kullanmalı?</strong> Oyun sırasında kritik bir karar öncesi analiz
          çalıştır; yüksek iflas riski görürsen daha tasarruflu bir politika dene. Aynı seed ile sonuçlar her zaman aynıdır.
          Bu bir tahmin değil, varsayımlara dayalı bir olasılık laboratuvarıdır; model parametreleri sentetiktir.
        </p>
      </div>

      <div className="pixel-panel p-4 flex flex-wrap items-end gap-4 text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Senaryo Sayısı</span>
          <select
            value={runs}
            onChange={(e) => setRuns(Number(e.target.value))}
            className="bg-slate-900 border border-slate-600 px-2.5 py-1.5 text-slate-100"
          >
            <option value={200}>200 Senaryo</option>
            <option value={500}>500 Senaryo</option>
            <option value={1000}>1.000 Senaryo</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Karar Politikası</span>
          <select
            value={strategy}
            onChange={(e) => setStrategy(e.target.value as MonteCarloConfig['strategy'])}
            className="bg-slate-900 border border-slate-600 px-2.5 py-1.5 text-slate-100"
          >
            <option value="tasarruflu">Tasarruflu</option>
            <option value="dengeli">Dengeli</option>
            <option value="agresif">Agresif Yatırım / Rahat</option>
          </select>
        </label>

        <label className="flex items-center gap-2 pb-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={sameCharacter}
            onChange={(e) => setSameCharacter(e.target.checked)}
            className="accent-sky-400"
          />
          <span className="text-slate-200">Mevcut Karakteri Simüle Et</span>
        </label>

        <button
          type="button"
          onClick={handleRun}
          className="pixel-btn bg-sky-600 hover:bg-sky-500 border-sky-300 text-slate-950 font-bold px-4 py-1.5 uppercase cursor-pointer"
        >
          Monte Carlo Çalıştır
        </button>
      </div>

      {result && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="pixel-panel p-3">
              <div className="text-slate-400">Başarı Olasılığı</div>
              <div className="text-lg font-bold text-emerald-400 mt-1">
                %{(result.successProbability * 100).toFixed(1)}
              </div>
            </div>
            <div className="pixel-panel p-3">
              <div className="text-slate-400">İflas / Kayıp Olasılığı</div>
              <div className="text-lg font-bold text-rose-400 mt-1">
                %{(result.bankruptcyProbability * 100).toFixed(1)}
              </div>
            </div>
            <div className="pixel-panel p-3">
              <div className="text-slate-400">Ortalama Net Varlık</div>
              <div className="text-base font-bold text-sky-300 mt-1">
                {formatTRY(result.meanFinalNetWorthKurus)}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                %95 GA: [{formatTRY(result.netWorthConfidenceInterval95Kurus.low)} ..{' '}
                {formatTRY(result.netWorthConfidenceInterval95Kurus.high)}]
              </div>
            </div>
            <div className="pixel-panel p-3">
              <div className="text-slate-400">Medyan Net Varlık</div>
              <div className="text-base font-bold text-amber-300 mt-1">
                {formatTRY(result.medianFinalNetWorthKurus)}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                Ort. Kredi Skoru: {result.meanCreditScore}
              </div>
            </div>
            <div className="pixel-panel p-3">
              <div className="text-slate-400">Ort. Final Borç</div>
              <div className="text-sm font-bold text-rose-300 mt-1">
                {formatTRY(result.meanTotalDebtKurus)}
              </div>
            </div>
            <div className="pixel-panel p-3">
              <div className="text-slate-400">Ort. Ödenen Faiz</div>
              <div className="text-sm font-bold text-amber-300 mt-1">
                {formatTRY(result.meanTotalInterestKurus)}
              </div>
            </div>
            <div className="pixel-panel p-3">
              <div className="text-slate-400">Finansal İstikrar Oranı</div>
              <div className="text-sm font-bold text-emerald-300 mt-1">
                %{(result.financialStabilityRate * 100).toFixed(1)}
              </div>
            </div>
            <div className="pixel-panel p-3">
              <div className="text-slate-400">En Kötü / En İyi</div>
              <div className="text-[11px] text-rose-300 mt-1">
                Min: {formatTRY(result.worstRunNetWorthKurus)}
              </div>
              <div className="text-[11px] text-emerald-300">
                Max: {formatTRY(result.bestRunNetWorthKurus)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="pixel-panel p-4">
              <h4 className="text-xs font-bold uppercase text-sky-300 mb-3">
                Final Net Varlık Yüzdelik Dağılımı (TL)
              </h4>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={percentileChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={10} />
                    <YAxis stroke="#94a3b8" fontSize={10} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', fontSize: 11 }}
                    />
                    <Bar dataKey="tl" name="Net Varlık (TL)" fill="#38bdf8" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="pixel-panel p-4 flex flex-col gap-2 text-xs">
              <h4 className="text-xs font-bold uppercase text-amber-300 mb-1">
                Duyarlılık Analizi
              </h4>
              {result.sensitivity.map((s) => (
                <div key={s.parameter} className="bg-slate-900/80 border border-slate-700 p-3">
                  <div className="font-bold text-slate-200">{s.parameter}</div>
                  <div className="flex justify-between mt-2 text-slate-300">
                    <span>{s.lowLabel}:</span>
                    <span className="text-amber-300">{formatTRY(s.lowMeanNetWorthKurus)}</span>
                  </div>
                  <div className="flex justify-between mt-1 text-slate-300">
                    <span>{s.highLabel}:</span>
                    <span className="text-emerald-300">{formatTRY(s.highMeanNetWorthKurus)}</span>
                  </div>
                  <div className="flex justify-between mt-2 pt-1.5 border-t border-slate-700 font-bold">
                    <span>Net Etki Farkı:</span>
                    <span className={s.impactKurus >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {formatTRY(s.impactKurus)}
                    </span>
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-slate-400 mt-1">
                Seed #{result.seed} ile deterministik olarak {result.runs} simülasyon çalıştırıldı.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
