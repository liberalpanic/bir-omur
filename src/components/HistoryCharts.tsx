import React from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonthlyAuditRecord } from '../types/index.ts';
import { formatTRY, fromKurus } from '../engine/finance/money.ts';

interface HistoryChartsProps {
  history: MonthlyAuditRecord[];
}

export const HistoryCharts: React.FC<HistoryChartsProps> = ({ history }) => {
  if (history.length === 0) {
    return (
      <div className="pixel-panel p-6 text-center text-xs text-slate-400">
        Henüz aylık kayıt yok. İlk ayı ilerlettiğinde gelir/gider, borç, kredi skoru ve net varlık grafikleri burada görünecek.
      </div>
    );
  }

  const chartData = history.map((h) => ({
    ay: `Ay ${h.monthIndex}`,
    netVarlik: Math.round(fromKurus(h.netWorthKurus)),
    borc: Math.round(fromKurus(h.totalDebtKurus)),
    gelir: Math.round(fromKurus(h.incomeKurus)),
    gider: Math.round(fromKurus(h.expenseKurus)),
    krediSkoru: h.creditScore,
  }));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="pixel-panel p-4">
          <h4 className="text-xs font-bold uppercase text-sky-300 mb-3">
            Net Varlık ve Borç Değişimi (TL)
          </h4>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="ay" stroke="#94a3b8" fontSize={10} />
                <YAxis stroke="#94a3b8" fontSize={10} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', fontSize: 11 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="netVarlik" name="Net Varlık" stroke="#38bdf8" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="borc" name="Toplam Borç" stroke="#fb7185" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="pixel-panel p-4">
          <h4 className="text-xs font-bold uppercase text-emerald-300 mb-3">
            Aylık Gelir / Gider ve Kredi Skoru
          </h4>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="ay" stroke="#94a3b8" fontSize={10} />
                <YAxis yAxisId="left" stroke="#94a3b8" fontSize={10} />
                <YAxis yAxisId="right" orientation="right" domain={[1, 1900]} stroke="#fbbf24" fontSize={10} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #334155', fontSize: 11 }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line yAxisId="left" type="monotone" dataKey="gelir" name="Gelir (TL)" stroke="#34d399" strokeWidth={2} dot={false} />
                <Line yAxisId="left" type="monotone" dataKey="gider" name="Gider (TL)" stroke="#f59e0b" strokeWidth={2} dot={false} />
                <Line yAxisId="right" type="monotone" dataKey="krediSkoru" name="Kredi Skoru" stroke="#fbbf24" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Denetlenebilir Aylık Kayıt Tablosu */}
      <div className="pixel-panel p-4 overflow-x-auto">
        <h4 className="text-xs font-bold uppercase text-amber-300 mb-3">
          Denetim Kaydı (Son 12 Ay)
        </h4>
        <table className="w-full text-xs text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-700 text-slate-400">
              <th className="py-1.5 pr-3">Ay</th>
              <th className="py-1.5 pr-3">Gelir</th>
              <th className="py-1.5 pr-3">Gider</th>
              <th className="py-1.5 pr-3">Faiz</th>
              <th className="py-1.5 pr-3">Net Akış</th>
              <th className="py-1.5 pr-3">Net Varlık</th>
              <th className="py-1.5 pr-3">Skor</th>
              <th className="py-1.5">Olaylar</th>
            </tr>
          </thead>
          <tbody>
            {[...history]
              .reverse()
              .slice(0, 12)
              .map((row) => (
                <tr key={row.monthIndex} className="border-b border-slate-800/80">
                  <td className="py-1.5 pr-3 text-slate-300">#{row.monthIndex}</td>
                  <td className="py-1.5 pr-3 text-emerald-300">{formatTRY(row.incomeKurus)}</td>
                  <td className="py-1.5 pr-3 text-amber-300">{formatTRY(row.expenseKurus)}</td>
                  <td className="py-1.5 pr-3 text-rose-300">{formatTRY(row.interestPaidKurus)}</td>
                  <td
                    className={`py-1.5 pr-3 font-semibold ${
                      row.netCashFlowKurus >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatTRY(row.netCashFlowKurus)}
                  </td>
                  <td className="py-1.5 pr-3 text-sky-300">{formatTRY(row.netWorthKurus)}</td>
                  <td className="py-1.5 pr-3 text-amber-200">{row.creditScore}</td>
                  <td className="py-1.5 text-slate-400">
                    {row.eventsTriggered.length > 0 ? row.eventsTriggered.join(', ') : '-'}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
