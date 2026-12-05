import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { InvestmentAsset, Kurus, SimulationState, VentureId } from '../types/index.ts';
import { VENTURE_CATALOG } from '../engine/finance/banking.ts';
import { adjustForInflation, fisherRealReturn } from '../engine/finance/math.ts';
import { formatTRY, fromKurus, toKurus } from '../engine/finance/money.ts';

interface InvestmentPortfolioPanelProps {
  sim: SimulationState;
  onTrade: (asset: InvestmentAsset, side: 'buy' | 'sell', amountKurus: Kurus) => void;
  onStartBusiness: (ventureId: VentureId) => void;
  onCloseBusiness: () => void;
  onPlayGambling: (stakeKurus: Kurus) => void;
  onOpenLoanModal: () => void;
}

export const InvestmentPortfolioPanel: React.FC<InvestmentPortfolioPanelProps> = ({
  sim,
  onTrade,
  onStartBusiness,
  onCloseBusiness,
  onPlayGambling,
  onOpenLoanModal,
}) => {
  const isPlaying = sim.outcome.status === 'playing';
  const inv = sim.finance.investments;
  const cash = sim.finance.cashKurus;
  const totalInv = inv.mevduatKurus + inv.hisseKurus + inv.altinDovizKurus;
  const realTotalInv = adjustForInflation(totalInv, sim.economy.cumulativeInflationIndex);

  const mevduatPct = totalInv > 0 ? Math.round((inv.mevduatKurus / totalInv) * 100) : 0;
  const hissePct = totalInv > 0 ? Math.round((inv.hisseKurus / totalInv) * 100) : 0;
  const altinPct = totalInv > 0 ? Math.max(0, 100 - mevduatPct - hissePct) : 0;

  const totalGains = sim.history.reduce(
    (acc, h) => ({
      deposit: acc.deposit + (h.depositGainKurus ?? 0),
      stock: acc.stock + (h.stockGainKurus ?? 0),
      gold: acc.gold + (h.goldGainKurus ?? 0),
    }),
    { deposit: 0, stock: 0, gold: 0 }
  );
  const netTotalGain = totalGains.deposit + totalGains.stock + totalGains.gold;
  const realDepositMonthly = fisherRealReturn(
    sim.economy.monthlyDepositRate,
    sim.economy.monthlyInflation
  );

  const balanceChartData = sim.history.map((h) => ({
    ay: `Ay ${h.monthIndex}`,
    mevduat: Math.round(fromKurus(h.mevduatKurus ?? 0)),
    hisse: Math.round(fromKurus(h.hisseKurus ?? 0)),
    altin: Math.round(fromKurus(h.altinDovizKurus ?? 0)),
  }));

  const returnChartData = sim.history.slice(-18).map((h) => ({
    ay: `Ay ${h.monthIndex}`,
    mevduatGetiri: Math.round(fromKurus(h.depositGainKurus ?? 0)),
    hisseGetiri: Math.round(fromKurus(h.stockGainKurus ?? 0)),
    altinGetiri: Math.round(fromKurus(h.goldGainKurus ?? 0)),
  }));

  const assets: Array<{
    id: InvestmentAsset;
    name: string;
    balance: Kurus;
    gain: Kurus;
    pct: number;
    accent: string;
    desc: string;
  }> = [
    {
      id: 'mevduat',
      name: 'Vadeli Mevduat',
      balance: inv.mevduatKurus,
      gain: totalGains.deposit,
      pct: mevduatPct,
      accent: 'text-emerald-300',
      desc: `Aylık %${(sim.economy.monthlyDepositRate * 100).toFixed(1)} sabit getiri (Reel: %${(realDepositMonthly * 100).toFixed(2)})`,
    },
    {
      id: 'hisse',
      name: 'Hisse Senedi Fonu',
      balance: inv.hisseKurus,
      gain: totalGains.stock,
      pct: hissePct,
      accent: 'text-sky-300',
      desc: 'Yüksek getiri potansiyeli, yüksek aylık volatilite',
    },
    {
      id: 'altinDoviz',
      name: 'Altın / Döviz Sepeti',
      balance: inv.altinDovizKurus,
      gain: totalGains.gold,
      pct: altinPct,
      accent: 'text-amber-300',
      desc: 'Enflasyona karşı koruma odaklı orta riskli varlık',
    },
  ];

  const txs = sim.transactions ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* Banka Hesap Başlığı */}
      <div className="pixel-panel-accent p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex flex-wrap gap-6">
          <div>
            <div className="text-slate-400">Vadesiz Nakit Hesabı</div>
            <div className={`text-lg font-extrabold mt-0.5 ${cash >= 0 ? 'text-emerald-300' : 'text-rose-400'}`}>
              {formatTRY(cash)}
            </div>
          </div>
          <div>
            <div className="text-slate-400">Toplam Yatırım Portföyü</div>
            <div className="text-lg font-extrabold text-sky-300 mt-0.5">{formatTRY(totalInv)}</div>
            <div className="text-[10px] text-slate-400">Reel Değer: {formatTRY(realTotalInv)}</div>
          </div>
          <div>
            <div className="text-slate-400">Toplam Yatırım Kârı</div>
            <div className={`text-base font-bold mt-0.5 ${netTotalGain >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {netTotalGain >= 0 ? '+' : ''}
              {formatTRY(netTotalGain)}
            </div>
          </div>
        </div>
        <button
          type="button"
          disabled={!isPlaying}
          onClick={onOpenLoanModal}
          className="pixel-btn bg-amber-500 hover:bg-amber-400 border-amber-200 text-slate-950 font-extrabold px-4 py-2 uppercase cursor-pointer"
        >
          + İhtiyaç Kredisi Başvurusu
        </button>
      </div>

      {/* Ayrı Ayrı Yatırım Al / Sat Kartları */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
        {assets.map((a) => (
          <div key={a.id} className="pixel-panel p-3.5 flex flex-col gap-2.5">
            <div className="flex items-start justify-between">
              <div>
                <div className={`font-bold text-sm ${a.accent}`}>{a.name}</div>
                <div className="text-[10px] text-slate-400 mt-0.5">{a.desc}</div>
              </div>
              <span className="text-[11px] bg-slate-900 border border-slate-700 px-1.5 py-0.5 text-slate-300">
                %{a.pct}
              </span>
            </div>

            <div className="flex justify-between items-baseline border-y border-slate-800 py-2">
              <span className="text-base font-extrabold text-slate-100">{formatTRY(a.balance)}</span>
              <span className={a.gain >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                Kâr: {a.gain >= 0 ? '+' : ''}
                {formatTRY(a.gain)}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <button
                type="button"
                disabled={!isPlaying || cash < toKurus(2500)}
                onClick={() => onTrade(a.id, 'buy', toKurus(2500))}
                className="pixel-btn bg-emerald-900/70 hover:bg-emerald-800 border-emerald-500 text-emerald-100 px-2 py-1 cursor-pointer"
              >
                +2.5B Al
              </button>
              <button
                type="button"
                disabled={!isPlaying || cash < toKurus(10_000)}
                onClick={() => onTrade(a.id, 'buy', toKurus(10_000))}
                className="pixel-btn bg-emerald-900/70 hover:bg-emerald-800 border-emerald-500 text-emerald-100 px-2 py-1 cursor-pointer"
              >
                +10B Al
              </button>
              <button
                type="button"
                disabled={!isPlaying || a.balance <= 0}
                onClick={() => onTrade(a.id, 'sell', Math.max(toKurus(2500), Math.round(a.balance * 0.5)))}
                className="pixel-btn bg-amber-900/70 hover:bg-amber-800 border-amber-500 text-amber-100 px-2 py-1 cursor-pointer"
              >
                %50 Sat
              </button>
              <button
                type="button"
                disabled={!isPlaying || a.balance <= 0}
                onClick={() => onTrade(a.id, 'sell', a.balance)}
                className="pixel-btn bg-rose-900/70 hover:bg-rose-800 border-rose-500 text-rose-100 px-2 py-1 cursor-pointer"
              >
                Tümünü Sat
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Portföy Grafikleri */}
      {balanceChartData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="pixel-panel p-4">
            <h4 className="text-xs font-bold uppercase text-sky-300 mb-3">
              Portföy Büyümesi — Varlık Bazlı (TL)
            </h4>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={balanceChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="ay" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      fontSize: 11,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="mevduat" stackId="1" name="Mevduat" stroke="#10b981" fill="#10b981" fillOpacity={0.5} />
                  <Area type="monotone" dataKey="hisse" stackId="1" name="Hisse" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.5} />
                  <Area type="monotone" dataKey="altin" stackId="1" name="Altın/Döviz" stroke="#fbbf24" fill="#fbbf24" fillOpacity={0.5} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="pixel-panel p-4">
            <h4 className="text-xs font-bold uppercase text-emerald-300 mb-3">
              Aylık Getiri / Dalgalanma (TL)
            </h4>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={returnChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="ay" stroke="#94a3b8" fontSize={10} />
                  <YAxis stroke="#94a3b8" fontSize={10} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      border: '1px solid #334155',
                      fontSize: 11,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="mevduatGetiri" name="Mevduat" fill="#10b981" />
                  <Bar dataKey="hisseGetiri" name="Hisse" fill="#38bdf8" />
                  <Bar dataKey="altinGetiri" name="Altın/Döviz" fill="#fbbf24" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Kendi İşini Kurma (Girişimcilik) & Şans Oyunu */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
        <div className="lg:col-span-8 pixel-panel p-4 flex flex-col gap-3">
          <h4 className="text-sm font-bold uppercase text-amber-300 border-b border-slate-700 pb-2">
            Girişimcilik — Kendi İşini Kur
          </h4>
          {sim.business ? (
            <div className="bg-slate-900 border-2 border-emerald-500/70 p-3.5 flex flex-col gap-2">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span className="font-bold text-sm text-emerald-300">{sim.business.name}</span>
                <span className="text-slate-400">Aktif Süre: {sim.business.monthsActive} ay</span>
              </div>
              <div className="flex flex-wrap gap-6 text-slate-300">
                <span>Sermaye: {formatTRY(sim.business.initialCapitalKurus)}</span>
                <span>
                  Kümülatif Kâr/Zarar:{' '}
                  <strong
                    className={
                      sim.business.totalProfitKurus >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }
                  >
                    {sim.business.totalProfitKurus >= 0 ? '+' : ''}
                    {formatTRY(sim.business.totalProfitKurus)}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                disabled={!isPlaying}
                onClick={onCloseBusiness}
                className="pixel-btn self-start bg-rose-900/80 hover:bg-rose-800 border-rose-500 text-rose-100 px-3 py-1.5 mt-1 cursor-pointer"
              >
                İşletmeyi Devret (+{formatTRY(Math.round(sim.business.initialCapitalKurus * 0.45))} İade)
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {VENTURE_CATALOG.map((v) => {
                const canAfford = cash >= v.capitalKurus;
                const litOk = sim.character.financialLiteracy >= v.minLiteracy;
                return (
                  <div
                    key={v.id}
                    className="bg-slate-900/90 border border-slate-700 p-3 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold text-slate-100">{v.name}</div>
                      <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                        {v.description}
                      </p>
                    </div>
                    <div className="flex flex-col gap-1 pt-2 border-t border-slate-800">
                      <div className="text-amber-300 font-semibold">
                        Sermaye: {formatTRY(v.capitalKurus)}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        Min. Okuryazarlık: {v.minLiteracy} (Sen: {sim.character.financialLiteracy})
                      </div>
                      <button
                        type="button"
                        disabled={!isPlaying || !canAfford || !litOk}
                        onClick={() => onStartBusiness(v.id)}
                        className="pixel-btn bg-sky-700 hover:bg-sky-600 border-sky-400 text-white font-bold py-1.5 mt-1 cursor-pointer"
                      >
                        İşletmeyi Kur
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Şans Oyunu / Riskli Bahis */}
        <div className="lg:col-span-4 pixel-panel p-4 flex flex-col gap-2.5">
          <h4 className="text-sm font-bold uppercase text-rose-300 border-b border-slate-700 pb-2">
            Şans Oyunu / Bahis
          </h4>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Finansal gerçeklik simülasyonu: %38 ihtimalle 2.2x dönüş, %62 ihtimalle kayıp.
            <strong className="text-rose-300"> Beklenen değer negatiftir (-%16.4 kasa avantajı).</strong>
          </p>
          <div className="flex flex-col gap-2 mt-1">
            {[1000, 2500, 5000].map((tl) => (
              <button
                key={tl}
                type="button"
                disabled={!isPlaying || cash < toKurus(tl)}
                onClick={() => onPlayGambling(toKurus(tl))}
                className="pixel-btn bg-rose-950/70 hover:bg-rose-900 border-rose-500/80 text-rose-200 font-bold py-1.5 px-3 cursor-pointer"
              >
                {tl.toLocaleString('tr-TR')} ₺ Risk Al
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Banka Hesap Hareketleri (Harcama & İşlem Geçmişi) */}
      <div className="pixel-panel p-4 overflow-x-auto text-xs">
        <h4 className="text-sm font-bold uppercase text-sky-300 border-b border-slate-700 pb-2 mb-2">
          Banka Hesap Hareketleri (Son İşlemler)
        </h4>
        {txs.length === 0 ? (
          <p className="text-slate-400 py-3 text-center">Henüz hesap hareketi yok.</p>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-700 text-slate-400">
                <th className="py-1.5 pr-3">Ay</th>
                <th className="py-1.5 pr-3">İşlem</th>
                <th className="py-1.5 pr-3 text-right">Tutar</th>
                <th className="py-1.5 text-right">Bakiye</th>
              </tr>
            </thead>
            <tbody>
              {txs.slice(0, 20).map((t) => (
                <tr key={t.id} className="border-b border-slate-800/80">
                  <td className="py-1.5 pr-3 text-slate-400">#{t.monthIndex}</td>
                  <td className="py-1.5 pr-3 text-slate-200">{t.label}</td>
                  <td
                    className={`py-1.5 pr-3 text-right font-bold ${
                      t.amountKurus >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {t.amountKurus >= 0 ? '+' : ''}
                    {formatTRY(t.amountKurus)}
                  </td>
                  <td className="py-1.5 text-right text-slate-300">
                    {formatTRY(t.balanceAfterKurus)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
