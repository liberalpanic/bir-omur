import React, { useMemo, useState } from 'react';
import type { Kurus, SimulationState } from '../types/index.ts';
import { quoteConsumerLoan } from '../engine/finance/loans.ts';
import { formatTRY, fromKurus, toKurus } from '../engine/finance/money.ts';

interface LoanModalProps {
  sim: SimulationState;
  onConfirmLoan: (principalKurus: Kurus, termMonths: number) => void;
  onClose: () => void;
}

const PRESET_AMOUNTS_TL = [15_000, 30_000, 50_000, 100_000] as const;
const TERM_OPTIONS = [6, 12, 18, 24] as const;

export const LoanModal: React.FC<LoanModalProps> = ({ sim, onConfirmLoan, onClose }) => {
  const [amountTL, setAmountTL] = useState<number>(30_000);
  const [termMonths, setTermMonths] = useState<number>(12);

  const quote = useMemo(
    () => quoteConsumerLoan(sim, toKurus(amountTL), termMonths),
    [sim, amountTL, termMonths]
  );

  const maxTL = Math.max(5_000, Math.floor(fromKurus(quote.maxPrincipalKurus) / 1000) * 1000);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
      <div className="pixel-panel-accent max-w-lg w-full p-5 flex flex-col gap-4 text-xs">
        <div className="flex items-start justify-between border-b border-slate-700 pb-3">
          <div>
            <h2 className="text-base font-extrabold text-amber-300 uppercase">
              Banka — İhtiyaç Kredisi
            </h2>
            <p className="text-slate-400 mt-0.5">
              Likidite sıkışıklığını aşmak veya nakit tamponu oluşturmak için kredi kullanabilirsin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-100 font-bold px-2 py-0.5 cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Hızlı tutar seçimi */}
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-slate-300 font-semibold">
            <span>Kredi Tutarı</span>
            <span className="text-sky-300">Üst Limitin: {formatTRY(quote.maxPrincipalKurus)}</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {PRESET_AMOUNTS_TL.map((tl) => (
              <button
                key={tl}
                type="button"
                onClick={() => setAmountTL(tl)}
                className={`pixel-btn py-1.5 px-2 cursor-pointer ${
                  amountTL === tl
                    ? 'bg-sky-700 border-sky-300 text-white font-bold'
                    : 'bg-slate-800 border-slate-600 text-slate-300'
                }`}
              >
                {(tl / 1000).toLocaleString('tr-TR')}B ₺
              </button>
            ))}
          </div>
          <input
            type="range"
            min={5_000}
            max={Math.max(15_000, maxTL)}
            step={1_000}
            value={Math.min(amountTL, Math.max(15_000, maxTL))}
            onChange={(e) => setAmountTL(Number(e.target.value))}
            className="w-full accent-amber-400 mt-1"
          />
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>5.000 ₺</span>
            <span className="text-amber-300 font-bold text-xs">
              Seçilen: {amountTL.toLocaleString('tr-TR')} ₺
            </span>
            <span>{Math.max(15_000, maxTL).toLocaleString('tr-TR')} ₺</span>
          </div>
        </div>

        {/* Vade seçimi */}
        <div className="flex flex-col gap-1.5">
          <span className="text-slate-300 font-semibold">Vade Seçimi</span>
          <div className="grid grid-cols-4 gap-2">
            {TERM_OPTIONS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setTermMonths(m)}
                className={`pixel-btn py-1.5 px-2 cursor-pointer ${
                  termMonths === m
                    ? 'bg-emerald-800 border-emerald-400 text-emerald-100 font-bold'
                    : 'bg-slate-800 border-slate-600 text-slate-300'
                }`}
              >
                {m} Ay
              </button>
            ))}
          </div>
        </div>

        {/* Teklif Özeti */}
        <div className="bg-slate-900 border-2 border-slate-700 p-3 flex flex-col gap-1.5">
          <div className="flex justify-between">
            <span className="text-slate-400">Aylık Efektif Faiz Oranı:</span>
            <span className="text-amber-300 font-bold">
              %{(quote.monthlyInterestRate * 100).toFixed(2)} / ay
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Aylık Sabit Taksit (PMT):</span>
            <span className="text-rose-300 font-bold">
              {formatTRY(quote.monthlyPaymentKurus)} / ay
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Toplam Geri Ödeme:</span>
            <span className="text-slate-200 font-semibold">
              {formatTRY(quote.totalRepaymentKurus)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">Toplam Faiz Maliyeti:</span>
            <span className="text-amber-400 font-semibold">
              {formatTRY(quote.totalInterestKurus)}
            </span>
          </div>
        </div>

        {!quote.eligible && quote.rejectionReason ? (
          <div className="bg-rose-950/70 border border-rose-500 p-2.5 text-rose-200">
            <strong>Kredi Onaylanmadı:</strong> {quote.rejectionReason}
          </div>
        ) : (
          <div className="bg-amber-950/40 border border-amber-500/60 p-2.5 text-amber-200 text-[11px]">
            Not: Yeni kredi açılışı kredi skorunu kısa vadede bir miktar düşürür ve her ay sabit taksit yükü getirir.
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn bg-slate-800 border-slate-600 text-slate-300 px-3 py-2 cursor-pointer"
          >
            Vazgeç
          </button>
          <button
            type="button"
            disabled={!quote.eligible}
            onClick={() => {
              onConfirmLoan(quote.requestedPrincipalKurus, quote.termMonths);
              onClose();
            }}
            className="pixel-btn bg-amber-500 hover:bg-amber-400 border-amber-200 text-slate-950 font-extrabold px-4 py-2 uppercase cursor-pointer"
          >
            Krediyi Çek (+{formatTRY(quote.requestedPrincipalKurus)})
          </button>
        </div>
      </div>
    </div>
  );
};
