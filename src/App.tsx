import React, { useEffect, useState } from 'react';
import { CharacterPanel } from './components/CharacterPanel.tsx';
import { DecisionPanel } from './components/DecisionPanel.tsx';
import { EventPanel } from './components/EventPanel.tsx';
import { FinancialPanel } from './components/FinancialPanel.tsx';
import { GameOverModal } from './components/GameOverModal.tsx';
import { HistoryCharts } from './components/HistoryCharts.tsx';
import { IntroScreen } from './components/IntroScreen.tsx';
import { InvestmentPortfolioPanel } from './components/InvestmentPortfolioPanel.tsx';
import { LifeFeedPanel } from './components/LifeFeedPanel.tsx';
import { LoanModal } from './components/LoanModal.tsx';
import { MonteCarloPanel } from './components/MonteCarloPanel.tsx';
import { SocialContactsPanel } from './components/SocialContactsPanel.tsx';
import { TimePanel } from './components/TimePanel.tsx';
import {
  closeBusinessVenture,
  playGamblingRound,
  startBusinessVenture,
  tradeInvestment,
} from './engine/finance/banking.ts';
import { applyConsumerLoan } from './engine/finance/loans.ts';
import { calculateNetWorth } from './engine/finance/math.ts';
import { formatTRY } from './engine/finance/money.ts';
import {
  advanceMonth,
  createInitialWellbeing,
  createNewSimulation,
  resolveEventChoice,
} from './engine/simulation/engine.ts';
import {
  borrowFromContact,
  interactWithContact,
  repayContactDebt,
} from './engine/social/contacts.ts';
import type {
  DifficultyLevel,
  GameMode,
  InvestmentAsset,
  Kurus,
  MonthlyDecisions,
  SimulationState,
  VentureId,
} from './types/index.ts';
import {
  type CompletedGameSummary,
  clearActiveGame,
  loadActiveGame,
  loadCompletedGames,
  saveActiveGame,
  saveCompletedGame,
} from './utils/storage.ts';

type ActiveTab = 'oyun' | 'yatirim' | 'gecmis' | 'montecarlo' | 'arsiv';

export const App: React.FC = () => {
  const [sim, setSim] = useState<SimulationState>(() => {
    const saved = loadActiveGame();
    if (saved) return saved;
    const initialSeed = Math.floor(Date.now() % 1000000) || 424242;
    return createNewSimulation(initialSeed, 'fast', 'normal');
  });

  // Kayıtlı ve ilerlemiş bir oyun varsa doğrudan oyuna, yoksa karakter tanıtımına gir.
  const [showIntro, setShowIntro] = useState<boolean>(() => sim.history.length === 0);
  const [activeTab, setActiveTab] = useState<ActiveTab>('oyun');
  const [showNewGameModal, setShowNewGameModal] = useState<boolean>(false);
  const [showLoanModal, setShowLoanModal] = useState<boolean>(false);
  const [newMode, setNewMode] = useState<GameMode>('fast');
  const [newDifficulty, setNewDifficulty] = useState<DifficultyLevel>('normal');
  const [newSeedInput, setNewSeedInput] = useState<string>('');
  const [pastGames, setPastGames] = useState<CompletedGameSummary[]>(() => loadCompletedGames());

  useEffect(() => {
    saveActiveGame(sim);
  }, [sim]);

  useEffect(() => {
    if (sim.outcome.status !== 'playing') {
      const fin = sim.finance;
      const finalDebt =
        fin.loans.reduce((s, l) => s + l.remainingPrincipalKurus, 0) +
        fin.creditCard.balanceKurus;
      const totalInv =
        fin.investments.mevduatKurus +
        fin.investments.hisseKurus +
        fin.investments.altinDovizKurus;
      const finalNw = calculateNetWorth(fin.cashKurus, totalInv, finalDebt);

      saveCompletedGame({
        id: sim.id,
        characterName: sim.character.name,
        cityName: sim.character.cityName,
        occupationTitle: sim.character.occupationTitle,
        mode: sim.mode,
        seed: sim.seed,
        status: sim.outcome.status,
        reason: sim.outcome.reason,
        monthsPlayed: sim.history.length,
        initialNetWorthKurus: fin.initialNetWorthKurus,
        finalNetWorthKurus: finalNw,
        totalIncomeKurus: fin.totalIncomeKurus,
        totalExpenseKurus: fin.totalExpenseKurus,
        totalInterestPaidKurus: fin.totalInterestPaidKurus,
        initialCreditScore: fin.initialCreditScore,
        finalCreditScore: fin.creditScore,
        finishedAtIso: sim.updatedAtIso,
      });
      setPastGames(loadCompletedGames());
    }
  }, [sim]);

  const handleSelectEventChoice = (eventId: string, choiceId: string) => {
    setSim((prev) => resolveEventChoice(prev, eventId, choiceId));
  };

  const handleAdvanceMonth = (decisions: MonthlyDecisions) => {
    setSim((prev) => advanceMonth(prev, decisions));
  };

  const handleConfirmLoan = (principalKurus: Kurus, termMonths: number) => {
    setSim((prev) => applyConsumerLoan(prev, principalKurus, termMonths));
  };

  const handleInteractContact = (contactId: string, action: 'kahve' | 'hediye') => {
    setSim((prev) => interactWithContact(prev, contactId, action));
  };

  const handleBorrowContact = (contactId: string, amountKurus: Kurus) => {
    setSim((prev) => borrowFromContact(prev, contactId, amountKurus));
  };

  const handleRepayContact = (contactId: string, amountKurus: Kurus) => {
    setSim((prev) => repayContactDebt(prev, contactId, amountKurus));
  };

  const handleTradeInvestment = (
    asset: InvestmentAsset,
    side: 'buy' | 'sell',
    amountKurus: Kurus
  ) => {
    setSim((prev) => tradeInvestment(prev, asset, side, amountKurus));
  };

  const handleStartBusiness = (ventureId: VentureId) => {
    setSim((prev) => startBusinessVenture(prev, ventureId));
  };

  const handleCloseBusiness = () => {
    setSim((prev) => closeBusinessVenture(prev));
  };

  const handlePlayGambling = (stakeKurus: Kurus) => {
    setSim((prev) => playGamblingRound(prev, stakeKurus));
  };

  const handleCreateNewGame = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedSeed = Number(newSeedInput.trim());
    const seed =
      Number.isFinite(parsedSeed) && parsedSeed > 0
        ? Math.floor(parsedSeed)
        : Math.floor(Math.random() * 900000) + 100000;
    clearActiveGame();
    setSim(createNewSimulation(seed, newMode, newDifficulty));
    setShowNewGameModal(false);
    setActiveTab('oyun');
    setShowIntro(true);
  };

  const handleReroll = () => {
    const seed = Math.floor(Math.random() * 900000) + 100000;
    setSim(createNewSimulation(seed, sim.mode, sim.difficulty ?? 'normal'));
  };

  if (showIntro && sim.outcome.status === 'playing') {
    return (
      <IntroScreen sim={sim} onStart={() => setShowIntro(false)} onReroll={handleReroll} />
    );
  }

  return (
    <div className="min-h-screen bg-[#0b1020] text-slate-100 flex flex-col">
      {/* Üst Başlık ve Menü */}
      <header className="border-b-2 border-slate-800 bg-[#0f172a] px-4 py-3">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-amber-400 border-2 border-amber-200 text-slate-950 font-black flex items-center justify-center text-sm shadow-[2px_2px_0px_#020617]">
              ₺
            </div>
            <div>
              <h1 className="text-base font-extrabold tracking-wider text-amber-300 uppercase">
                Bir Ömür
              </h1>
              <p className="text-[11px] text-slate-400">
                Ücretsiz & Çevrimdışı Finansal Hayat Simülasyonu
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                { id: 'oyun', label: 'Oyun' },
                { id: 'yatirim', label: 'Banka & Yatırım' },
                { id: 'gecmis', label: 'Finansal Geçmiş' },
                { id: 'montecarlo', label: 'Monte Carlo' },
                { id: 'arsiv', label: `Geçmiş (${pastGames.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`pixel-btn px-3 py-1.5 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-sky-600 border-sky-300 text-slate-950 font-bold'
                    : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowNewGameModal(true)}
              className="pixel-btn bg-amber-500 hover:bg-amber-400 border-amber-200 text-slate-950 font-bold px-3 py-1.5 cursor-pointer"
            >
              + Yeni Oyun
            </button>
          </nav>
        </div>
      </header>

      {/* Ana İçerik */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 flex flex-col gap-4">
        {activeTab === 'oyun' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 flex flex-col gap-4">
              <CharacterPanel
                character={sim.character}
                goal={sim.goal}
                wellbeing={sim.wellbeing ?? createInitialWellbeing(sim.difficulty ?? 'normal')}
                stabilityMonthsCount={sim.stabilityMonthsCount}
              />
              <FinancialPanel
                finance={sim.finance}
                history={sim.history}
                isPlaying={sim.outcome.status === 'playing'}
                onOpenLoanModal={() => setShowLoanModal(true)}
              />
              <SocialContactsPanel
                contacts={sim.contacts ?? []}
                cashKurus={sim.finance.cashKurus}
                currentMonth={sim.currentMonth}
                isPlaying={sim.outcome.status === 'playing'}
                onInteract={handleInteractContact}
                onBorrow={handleBorrowContact}
                onRepay={handleRepayContact}
              />
            </div>

            <div className="lg:col-span-7 flex flex-col gap-4">
              <TimePanel
                currentMonth={sim.currentMonth}
                maxMonths={sim.maxMonths}
                mode={sim.mode}
                difficulty={sim.difficulty ?? 'normal'}
                economy={sim.economy}
                seed={sim.seed}
              />
              {sim.lifeLog && sim.lifeLog[0] && sim.history.length > 0 && (
                <div className="bg-slate-900/95 border-l-4 border-emerald-400 border border-slate-700 px-3.5 py-2.5 text-xs flex flex-col gap-0.5">
                  <div className="font-bold text-emerald-300">{sim.lifeLog[0].title}</div>
                  <div className="text-slate-300">{sim.lifeLog[0].detail}</div>
                </div>
              )}
              <EventPanel
                events={sim.pendingEvents}
                onSelectChoice={handleSelectEventChoice}
              />
              <DecisionPanel
                finance={sim.finance}
                isPlaying={sim.outcome.status === 'playing'}
                isUnemployed={sim.character.occupation === 'issiz'}
                onAdvanceMonth={handleAdvanceMonth}
              />
              <LifeFeedPanel
                entries={sim.lifeLog ?? []}
                lastCompletedMonth={sim.history.length}
              />
            </div>
          </div>
        )}

        {activeTab === 'yatirim' && (
          <InvestmentPortfolioPanel
            sim={sim}
            onTrade={handleTradeInvestment}
            onStartBusiness={handleStartBusiness}
            onCloseBusiness={handleCloseBusiness}
            onPlayGambling={handlePlayGambling}
            onOpenLoanModal={() => setShowLoanModal(true)}
          />
        )}

        {activeTab === 'gecmis' && <HistoryCharts history={sim.history} />}

        {activeTab === 'montecarlo' && <MonteCarloPanel currentSim={sim} />}

        {activeTab === 'arsiv' && (
          <div className="pixel-panel p-4 flex flex-col gap-3">
            <h3 className="text-sm font-bold uppercase text-amber-300 border-b border-slate-700 pb-2">
              Tamamlanan Oyunlar
            </h3>
            {pastGames.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                Henüz tamamlanmış bir oyun yok.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {pastGames.map((g, idx) => (
                  <div
                    key={`${g.id}-${idx}`}
                    className="bg-slate-900 border border-slate-700 p-3 flex flex-col gap-1"
                  >
                    <div className="flex justify-between font-bold">
                      <span className="text-slate-100">
                        {g.characterName} ({g.cityName})
                      </span>
                      <span className={g.status === 'won' ? 'text-emerald-400' : 'text-rose-400'}>
                        {g.status === 'won' ? 'KAZANDI' : 'KAYBETTİ'}
                      </span>
                    </div>
                    <div className="text-slate-400">
                      {g.occupationTitle} • {g.monthsPlayed} ay • Seed #{g.seed}
                    </div>
                    <div className="text-sky-300 mt-1">
                      Net Varlık: {formatTRY(g.initialNetWorthKurus)} → {formatTRY(g.finalNetWorthKurus)}
                    </div>
                    <div className="text-amber-300">
                      Kredi Skoru: {g.initialCreditScore} → {g.finalCreditScore}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Alt Bilgi */}
      <footer className="border-t border-slate-800 px-4 py-2 text-[11px] text-slate-500 text-center">
        Bir Ömür v0.1.0 • %100 Yerel & Ücretsiz • Harici ağ isteği veya ücretli servis içermez • Ekonomik parametreler kalibre edilmiş sentetik referans verileridir.
      </footer>

      {/* Oyun Sonu Modal */}
      <GameOverModal sim={sim} onStartNewGame={() => setShowNewGameModal(true)} />

      {/* İhtiyaç Kredisi Modal */}
      {showLoanModal && (
        <LoanModal
          sim={sim}
          onConfirmLoan={handleConfirmLoan}
          onClose={() => setShowLoanModal(false)}
        />
      )}

      {/* Yeni Oyun Modal */}
      {showNewGameModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateNewGame}
            className="pixel-panel-accent max-w-md w-full p-5 flex flex-col gap-4 text-xs"
          >
            <h2 className="text-base font-extrabold text-amber-300 uppercase">
              Yeni Hayat Başlat
            </h2>

            <div className="flex flex-col gap-1.5">
              <span className="text-slate-300 font-semibold">Oyun Modu</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewMode('fast')}
                  className={`pixel-btn p-2.5 text-left cursor-pointer ${
                    newMode === 'fast'
                      ? 'bg-sky-800 border-sky-400 text-sky-100'
                      : 'bg-slate-800 border-slate-600 text-slate-300'
                  }`}
                >
                  <div className="font-bold">Hızlı Yaşam</div>
                  <div className="text-[10px] text-slate-300 mt-0.5">36 ay • 10–15 dk</div>
                </button>
                <button
                  type="button"
                  onClick={() => setNewMode('realistic')}
                  className={`pixel-btn p-2.5 text-left cursor-pointer ${
                    newMode === 'realistic'
                      ? 'bg-sky-800 border-sky-400 text-sky-100'
                      : 'bg-slate-800 border-slate-600 text-slate-300'
                  }`}
                >
                  <div className="font-bold">Gerçekçi Yaşam</div>
                  <div className="text-[10px] text-slate-300 mt-0.5">96 ay • 30–45 dk</div>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-slate-300 font-semibold">Zorluk Seviyesi</span>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'kolay', label: 'Kolay', sub: 'Nakit +25% • Eşik 20' },
                    { id: 'normal', label: 'Normal', sub: 'Dengeli • Eşik 25' },
                    { id: 'zor', label: 'Zor', sub: 'Sıkı Enflasyon • Eşik 30' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setNewDifficulty(d.id)}
                    className={`pixel-btn p-2 text-left cursor-pointer ${
                      newDifficulty === d.id
                        ? 'bg-amber-700 border-amber-300 text-amber-50'
                        : 'bg-slate-800 border-slate-600 text-slate-300'
                    }`}
                  >
                    <div className="font-bold">{d.label}</div>
                    <div className="text-[10px] opacity-80 mt-0.5">{d.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-slate-300 font-semibold">
                Seed (İsteğe bağlı — tekrarlanabilirlik için)
              </span>
              <input
                type="number"
                placeholder="Boş bırakılırsa rastgele üretilir"
                value={newSeedInput}
                onChange={(e) => setNewSeedInput(e.target.value)}
                className="bg-slate-900 border border-slate-600 px-2.5 py-2 text-slate-100"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewGameModal(false)}
                className="pixel-btn bg-slate-800 border-slate-600 text-slate-300 px-3 py-2 cursor-pointer"
              >
                İptal
              </button>
              <button
                type="submit"
                className="pixel-btn bg-emerald-600 hover:bg-emerald-500 border-emerald-300 text-slate-950 font-extrabold px-4 py-2 uppercase cursor-pointer"
              >
                Başlat
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
