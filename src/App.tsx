/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { soundEngine } from './game/audio';
import {
  SANDBOX_CASH_M,
  SANDBOX_RD_POINTS,
  advanceQuarter,
  createInitialSaveState,
  launchPrebuiltSystem,
  launchSku,
  patchSkuDriver,
  pitchContract,
  runBenchmarkSuite,
  togglePrebuiltActive,
  unlockEverything,
  unlockTechNode,
} from './game/simulation';
import { hasSavedGame, loadGameState, saveGameState } from './game/storage';
import { ChipDesign, GameScreen, SaveState, SystemBundleForm, WorkspaceTab } from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { HudBar } from './components/HudBar';
import { ArchitectureLab } from './components/ArchitectureLab';
import { BenchmarkLab } from './components/BenchmarkLab';
import { ContractsMarket } from './components/ContractsMarket';
import { LineupDrivers } from './components/LineupDrivers';
import { PrebuiltBundles } from './components/PrebuiltBundles';
import { TechTreeView } from './components/TechTreeView';
import { EndGameModal, PauseModal } from './components/Modals';

function getInitialScreen(): GameScreen {
  if (
    typeof window !== 'undefined' &&
    (window.location.search.includes('autostart=1') ||
      window.location.search.includes('sandbox=1') ||
      window.location.search.includes('everything=1'))
  ) {
    return 'playing';
  }
  return 'title';
}

export default function App() {
  const [screen, setScreen] = useState<GameScreen>(getInitialScreen);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('lab');
  const [muted, setMuted] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: 'ok' | 'warn' | 'info' } | null>(null);

  const [state, setState] = useState<SaveState>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('everything=1')) {
      return createInitialSaveState({ everythingMode: true });
    }
    if (typeof window !== 'undefined' && window.location.search.includes('sandbox=1')) {
      return createInitialSaveState({ sandboxMode: true });
    }
    if (typeof window !== 'undefined' && window.location.search.includes('autostart=1')) {
      return loadGameState() ?? createInitialSaveState();
    }
    return createInitialSaveState();
  });

  const [saveAvailable, setSaveAvailable] = useState<boolean>(() => hasSavedGame());

  // Sync game state to body[data-state] for clean automation & accessibility
  useEffect(() => {
    const mapped = screen === 'title' ? 'title' : screen === 'paused' ? 'paused' : screen === 'gameover' ? 'gameover' : 'playing';
    document.body.dataset.state = mapped;
  }, [screen]);

  const showToast = useCallback((text: string, tone: 'ok' | 'warn' | 'info' = 'info') => {
    setToast({ text, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  const persistState = useCallback((next: SaveState) => {
    if (saveGameState(next)) {
      setSaveAvailable(true);
    }
  }, []);

  // Compute live benchmark suite for the active draft chip
  const draftBench = useMemo(
    () =>
      runBenchmarkSuite(state.activeDraft, state.year, {
        dramPriceMultiplier: state.dramPriceMultiplier,
        waferPriceMultiplier: state.waferPriceMultiplier,
        unlockedTechIds: state.unlockedTechIds,
      }),
    [state.activeDraft, state.year, state.dramPriceMultiplier, state.waferPriceMultiplier, state.unlockedTechIds],
  );

  const handleStartNew = useCallback(() => {
    soundEngine.launch();
    const fresh = createInitialSaveState({ sandboxMode: false });
    setState(fresh);
    persistState(fresh);
    setActiveTab('lab');
    setScreen('playing');
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, [persistState]);

  const handleStartSandbox = useCallback(() => {
    soundEngine.launch();
    const fresh = createInitialSaveState({ sandboxMode: true });
    setState(fresh);
    persistState(fresh);
    setActiveTab('lab');
    setScreen('playing');
    showToast('Sandbox Mode active — infinite cash & R&D enabled.', 'info');
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, [persistState, showToast]);

  const handleStartEverything = useCallback(() => {
    soundEngine.launch();
    const fresh = createInitialSaveState({ everythingMode: true });
    setState(fresh);
    persistState(fresh);
    setActiveTab('lab');
    setScreen('playing');
    showToast('Everything Mode active — all 24 R&D techs, nodes & presets unlocked.', 'ok');
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, [persistState, showToast]);

  const handleToggleSandbox = useCallback(() => {
    soundEngine.click(660);
    setState((prev) => {
      const nextSandbox = !prev.sandboxMode;
      const next: SaveState = {
        ...prev,
        sandboxMode: nextSandbox,
        everythingMode: nextSandbox ? prev.everythingMode : false,
        cashM: nextSandbox ? SANDBOX_CASH_M : Math.min(prev.cashM, 250),
        rdPoints: nextSandbox ? SANDBOX_RD_POINTS : Math.min(prev.rdPoints, 60),
      };
      persistState(next);
      return next;
    });
    showToast(
      !state.sandboxMode
        ? 'Sandbox Mode enabled — infinite cash & R&D.'
        : 'Sandbox Mode disabled — standard budget restored.',
      'info',
    );
  }, [persistState, showToast, state.sandboxMode]);

  const handleUnlockEverything = useCallback(() => {
    soundEngine.patch();
    setState((prev) => {
      const next = unlockEverything(prev);
      persistState(next);
      return next;
    });
    showToast('Unlocked everything — all 24 R&D techs, nodes, memory & presets ready.', 'ok');
  }, [persistState, showToast]);

  const handleContinue = useCallback(() => {
    soundEngine.click(680);
    const saved = loadGameState();
    if (saved) {
      setState(saved);
      setActiveTab('lab');
      setScreen(saved.endOutcome ? 'gameover' : 'playing');
    } else {
      handleStartNew();
    }
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, [handleStartNew]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
    if (!nextMuted) soundEngine.click(720);
  }, []);

  const handleSaveManual = useCallback(() => {
    soundEngine.click(700);
    if (saveGameState(state)) {
      setSaveAvailable(true);
      showToast('Run saved to browser storage.', 'ok');
    } else {
      showToast('Could not write save data.', 'warn');
    }
  }, [state, showToast]);

  const handleChangeDraft = useCallback((nextDraft: ChipDesign) => {
    setState((prev) => ({ ...prev, activeDraft: nextDraft }));
  }, []);

  const handleLaunchSku = useCallback(
    (design: ChipDesign) => {
      const next = launchSku(state, design);
      setState(next);
      persistState(next);
      const launched = next.launchedSkus[0];
      if (launched) {
        soundEngine.launch();
        showToast(
          `Launched ${launched.design.name} — Review Score ${launched.reviewScore}/100`,
          launched.reviewScore >= 65 ? 'ok' : 'warn',
        );
      }
      setActiveTab('lineup');
    },
    [state, persistState, showToast],
  );

  const handlePatchDriver = useCallback(
    (skuId: string, mode: 'driver' | 'shader_cache') => {
      const next = patchSkuDriver(state, skuId, mode);
      if (next === state) {
        soundEngine.warn();
        showToast('Insufficient cash for driver engineering.', 'warn');
        return;
      }
      soundEngine.patch();
      setState(next);
      persistState(next);
      showToast(
        mode === 'shader_cache'
          ? 'Pre-built shader cache deployed — 1% lows boosted.'
          : 'Driver patch shipped — frame pacing improved.',
        'ok',
      );
    },
    [state, persistState, showToast],
  );

  const handleToggleSkuActive = useCallback(
    (skuId: string) => {
      soundEngine.click(540);
      setState((prev) => {
        const next = {
          ...prev,
          launchedSkus: prev.launchedSkus.map((s) =>
            s.skuId === skuId ? { ...s, active: !s.active } : s,
          ),
        };
        persistState(next);
        return next;
      });
    },
    [persistState],
  );

  const handleLoadToDraft = useCallback(
    (skuId: string) => {
      soundEngine.click(640);
      const sku = state.launchedSkus.find((s) => s.skuId === skuId);
      if (!sku) return;
      setState((prev) => ({
        ...prev,
        activeDraft: {
          ...sku.design,
          id: `draft_${Date.now()}`,
          name: `${sku.design.name} v2`,
        },
      }));
      setActiveTab('lab');
      showToast(`Loaded ${sku.design.name} into Architecture Lab.`, 'info');
    },
    [state.launchedSkus, showToast],
  );

  const handlePitchContract = useCallback(
    (contractId: string, skuId: string) => {
      const next = pitchContract(state, contractId, skuId);
      if (next === state) {
        soundEngine.warn();
        return;
      }
      soundEngine.launch();
      setState(next);
      persistState(next);
      const ctr = next.contracts.find((c) => c.id === contractId);
      showToast(`Signed ${ctr?.partner ?? 'OEM'} contract (+$${ctr?.payoutM ?? 0}M)!`, 'ok');
    },
    [state, persistState, showToast],
  );

  const handleUnlockTech = useCallback(
    (techId: string) => {
      const next = unlockTechNode(state, techId);
      if (next === state) {
        soundEngine.warn();
        return;
      }
      soundEngine.patch();
      setState(next);
      persistState(next);
      showToast('R&D breakthrough unlocked!', 'ok');
    },
    [state, persistState, showToast],
  );

  const handleLaunchPrebuilt = useCallback(
    (input: {
      name: string;
      formFactor: SystemBundleForm;
      cpuSkuId: string;
      gpuSkuId?: string;
      ramGb: number;
      msrpUsd: number;
    }) => {
      const next = launchPrebuiltSystem(state, input);
      if (next === state) {
        soundEngine.warn();
        showToast('Could not launch prebuilt system — check cash or CPU selection.', 'warn');
        return;
      }
      soundEngine.launch();
      setState(next);
      persistState(next);
      showToast(`Launched prebuilt system: ${input.name || 'OEM Rig'}!`, 'ok');
    },
    [state, persistState, showToast],
  );

  const handleTogglePrebuiltActive = useCallback(
    (systemId: string) => {
      soundEngine.click(560);
      setState((prev) => {
        const next = togglePrebuiltActive(prev, systemId);
        persistState(next);
        return next;
      });
    },
    [persistState],
  );

  const handleAdvanceQuarter = useCallback(() => {
    const next = advanceQuarter(state);
    soundEngine.quarterTick();
    setState(next);
    persistState(next);
    if (next.endOutcome) {
      setScreen('gameover');
    } else {
      const latestNews = next.newsFeed[0];
      const delta = next.quarterHistory[next.quarterHistory.length - 1]?.profitM ?? 0;
      const sign = delta >= 0 ? '+' : '';
      showToast(
        `${next.year} Q${next.quarter}: Net ${sign}$${delta.toFixed(1)}M · ${latestNews?.impactLabel ?? 'Steady Market'}`,
        delta >= 0 ? 'ok' : 'warn',
      );
    }
  }, [state, persistState, showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (screen === 'title') {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleStartNew();
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (screen === 'playing') setScreen('paused');
        else if (screen === 'paused') setScreen('playing');
        return;
      }

      if (screen !== 'playing' || isTyping) return;

      if (e.key.toLowerCase() === 'm') {
        handleToggleMute();
      } else if (e.key === ' ') {
        e.preventDefault();
        handleAdvanceQuarter();
      } else if (e.key === '1') {
        soundEngine.click(560);
        setActiveTab('lab');
      } else if (e.key === '2') {
        soundEngine.click(590);
        setActiveTab('benchmark');
      } else if (e.key === '3') {
        soundEngine.click(620);
        setActiveTab('market');
      } else if (e.key === '4') {
        soundEngine.click(650);
        setActiveTab('lineup');
      } else if (e.key === '5') {
        soundEngine.click(680);
        setActiveTab('bundles');
      } else if (e.key === '6') {
        soundEngine.click(710);
        setActiveTab('tech');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen, handleStartNew, handleToggleMute, handleAdvanceQuarter]);

  if (screen === 'title') {
    return (
      <TitleScreen
        hasSave={saveAvailable}
        onStartNew={handleStartNew}
        onStartSandbox={handleStartSandbox}
        onStartEverything={handleStartEverything}
        onContinue={handleContinue}
      />
    );
  }

  return (
    <div className="lab-grid-bg min-h-screen w-full text-[#E6ECF2]">
      <HudBar
        state={state}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          soundEngine.click(600);
          setActiveTab(tab);
        }}
        muted={muted}
        onToggleMute={handleToggleMute}
        onSave={handleSaveManual}
        onPause={() => {
          soundEngine.click(480);
          setScreen('paused');
        }}
        onAdvanceQuarter={handleAdvanceQuarter}
      />

      {/* Non-blocking live notification strip */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-40 max-w-sm rounded-md border px-4 py-2.5 text-xs font-medium shadow-xl ${
            toast.tone === 'ok'
              ? 'border-[#34D399]/50 bg-[#0F1F1B] text-[#A7F3D0]'
              : toast.tone === 'warn'
              ? 'border-[#F87171]/50 bg-[#221214] text-[#FECACA]'
              : 'border-[#38BDF8]/50 bg-[#101C26] text-[#BAE6FD]'
          }`}
        >
          {toast.text}
        </div>
      )}

      <main className="mx-auto max-w-[1440px] px-4 py-5 pb-14 sm:px-6">
        {activeTab === 'lab' && (
          <ArchitectureLab
            state={state}
            draft={state.activeDraft}
            bench={draftBench}
            onChangeDraft={handleChangeDraft}
            onLaunchSku={handleLaunchSku}
            onOpenBenchmarks={() => {
              soundEngine.click(610);
              setActiveTab('benchmark');
            }}
            onPlayClick={() => soundEngine.click(580)}
          />
        )}

        {activeTab === 'benchmark' && (
          <BenchmarkLab
            state={state}
            draft={state.activeDraft}
            bench={draftBench}
            onChangeDraft={handleChangeDraft}
            onPlayClick={() => soundEngine.click(580)}
          />
        )}

        {activeTab === 'market' && (
          <ContractsMarket
            state={state}
            onPitchContract={handlePitchContract}
            onPlayClick={() => soundEngine.click(580)}
          />
        )}

        {activeTab === 'lineup' && (
          <LineupDrivers
            state={state}
            onPatchDriver={handlePatchDriver}
            onToggleSkuActive={handleToggleSkuActive}
            onLoadToDraft={handleLoadToDraft}
          />
        )}

        {activeTab === 'bundles' && (
          <PrebuiltBundles
            state={state}
            onLaunchBundle={handleLaunchPrebuilt}
            onToggleBundleActive={handleTogglePrebuiltActive}
            onPlayClick={() => soundEngine.click(580)}
          />
        )}

        {activeTab === 'tech' && (
          <TechTreeView
            state={state}
            onUnlockTech={handleUnlockTech}
            onUnlockEverything={handleUnlockEverything}
          />
        )}
      </main>

      {screen === 'paused' && (
        <PauseModal
          sandboxMode={Boolean(state.sandboxMode)}
          everythingMode={Boolean(state.everythingMode)}
          onToggleSandbox={handleToggleSandbox}
          onUnlockEverything={handleUnlockEverything}
          onResume={() => {
            soundEngine.click(640);
            setScreen('playing');
          }}
          onSave={handleSaveManual}
          onLoad={handleContinue}
          hasSave={saveAvailable}
          onRestart={handleStartNew}
          onTitle={() => {
            soundEngine.click(480);
            setScreen('title');
          }}
        />
      )}

      {screen === 'gameover' && state.endOutcome && (
        <EndGameModal
          outcome={state.endOutcome}
          onPlayAgain={handleStartNew}
        />
      )}
    </div>
  );
}
