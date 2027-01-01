import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_CONTRACTS, INITIAL_DESIGNS, TECH_TREE } from './constants';
import {
  advanceQuarter,
  createInitialSaveState,
  deriveChipSpecs,
  evaluateContract,
  launchPrebuiltSystem,
  launchSku,
  normalizeFloorplan,
  patchSkuDriver,
  runBenchmarkSuite,
  unlockEverything,
  unlockTechNode,
} from './simulation';

const byId = (id: string) => {
  const found = INITIAL_DESIGNS.find((d) => d.id === id);
  assert.ok(found, `Missing preset ${id}`);
  return found;
};

test('floorplan normalization always sums to exactly 100%', () => {
  const norm = normalizeFloorplan({ cpuPct: 60, igpuPct: 50, cachePct: 20, ioPct: 20 }, 'cpuPct');
  assert.equal(norm.cpuPct + norm.igpuPct + norm.cachePct + norm.ioPct, 100);
  assert.ok(norm.cpuPct >= 6 && norm.igpuPct >= 8 && norm.cachePct >= 6 && norm.ioPct >= 10);
});

test('single-channel memory severely chokes iGPU open-world FPS vs dual-channel', () => {
  const base = { ...byId('sku_starter_apu'), memoryType: 'DDR4' as const, memoryMtps: 3200, umaAllocationGb: 4 };
  const single = runBenchmarkSuite({ ...base, channelMode: 'single' }, 2018);
  const dual = runBenchmarkSuite({ ...base, channelMode: 'dual' }, 2018);
  const quad = runBenchmarkSuite({ ...base, channelMode: 'quad' }, 2018);

  assert.ok(dual.specs.peakBandwidthGbs > single.specs.peakBandwidthGbs * 1.9);
  assert.ok(
    single.workloads.open_world.avgFps < dual.workloads.open_world.avgFps * 0.7,
    `Expected single (${single.workloads.open_world.avgFps}) to be severely lower than dual (${dual.workloads.open_world.avgFps})`,
  );
  assert.ok(quad.workloads.open_world.avgFps >= dual.workloads.open_world.avgFps);
  assert.equal(single.workloads.open_world.primaryBottleneck.key, 'memory_bw');
});

test('UMA buffer overflow warns and tanks 1% lows in heavy open-world workload', () => {
  const tight = runBenchmarkSuite({ ...byId('sku_starter_apu'), umaAllocationGb: 0.5, channelMode: 'dual' }, 2018);
  const healthy = runBenchmarkSuite({ ...byId('sku_starter_apu'), umaAllocationGb: 4, channelMode: 'dual' }, 2018);

  assert.equal(tight.specs.umaWarningLevel, 'overflow');
  assert.ok(tight.workloads.open_world.umaOverflowGb > 0);
  assert.ok(tight.workloads.open_world.onePercentLowFps < healthy.workloads.open_world.onePercentLowFps * 0.6);
});

test('fanless cooler thermally throttles a 65W chip compared to desktop tower', () => {
  const hot = deriveChipSpecs({ ...byId('sku_starter_apu'), tdpWatts: 65, coolerTier: 'fanless' });
  const cool = deriveChipSpecs({ ...byId('sku_starter_apu'), tdpWatts: 65, coolerTier: 'desktop_tower' });

  assert.ok(hot.throttlePct > cool.throttlePct);
  assert.ok(hot.peakTempC >= cool.peakTempC);
  assert.equal(hot.fanNoiseDba, 0);
});

test('L3 cache scales dynamically with cores, clusters, and stacked 3D V-Cache', () => {
  const small = deriveChipSpecs({ ...byId('sku_starter_apu'), cpuCores: 4, eCores: 0, coreClusters: 1, vCacheStacks: 0 });
  const big = deriveChipSpecs({ ...byId('sku_starter_apu'), cpuCores: 12, eCores: 8, coreClusters: 3, vCacheStacks: 0 });
  const vcache = deriveChipSpecs({ ...byId('sku_starter_apu'), cpuCores: 12, eCores: 8, coreClusters: 3, vCacheStacks: 1 });
  const dualVcache = deriveChipSpecs({ ...byId('sku_starter_apu'), cpuCores: 12, eCores: 8, coreClusters: 3, vCacheStacks: 2 });

  assert.ok(big.baseL3CacheMb > small.baseL3CacheMb, `Expected big L3 (${big.baseL3CacheMb}) > small L3 (${small.baseL3CacheMb})`);
  assert.equal(vcache.vCacheMb, 64);
  assert.equal(vcache.l3CacheMb, big.baseL3CacheMb + 64);
  assert.equal(dualVcache.l3CacheMb, big.baseL3CacheMb + 128);
});

test('process node shrink changes die area, yield, and cost naturally', () => {
  const n14 = deriveChipSpecs({ ...byId('sku_desktop_gaming'), processNodeId: '14nm' });
  const n7 = deriveChipSpecs({ ...byId('sku_desktop_gaming'), processNodeId: '7nm' });
  const n3 = deriveChipSpecs({ ...byId('sku_desktop_gaming'), processNodeId: '3nm' });

  assert.ok(n7.dieAreaMm2 < n14.dieAreaMm2, '7nm die should shrink vs 14nm');
  assert.ok(n3.dieAreaMm2 < n7.dieAreaMm2, '3nm die should shrink vs 7nm');
  assert.ok(n3.transistorBillions > n14.transistorBillions);
  assert.notEqual(n3.siliconCostUsd, n14.siliconCostUsd);
});

test('chiplet packaging boosts yield on large dies and interconnect lowers latency', () => {
  const base = { ...byId('sku_workstation_beast'), coreClusters: 4 };
  const mono = deriveChipSpecs({ ...base, packagingMode: 'monolithic' });
  const chipletStd = deriveChipSpecs({ ...base, packagingMode: 'chiplet_ccd', interconnectTier: 'standard' });
  const chipletBridge = deriveChipSpecs({ ...base, packagingMode: 'chiplet_ccd', interconnectTier: 'silicon_bridge' });

  assert.ok(chipletStd.yieldPct > mono.yieldPct, 'Chiplet CCDs should yield higher than huge monolithic die');
  assert.equal(mono.crossDieLatencyNs, 0);
  assert.ok(chipletStd.crossDieLatencyNs > chipletBridge.crossDieLatencyNs);
});

test('undervolting cuts power while extreme offsets raise crash risk, and golden bin improves clocks', () => {
  const stock = deriveChipSpecs({ ...byId('sku_desktop_gaming'), undervoltMv: 0, binningTier: 'mainstream' });
  const uv = deriveChipSpecs({ ...byId('sku_desktop_gaming'), undervoltMv: -110, binningTier: 'budget' });
  const golden = deriveChipSpecs({ ...byId('sku_desktop_gaming'), undervoltMv: -30, binningTier: 'golden' });

  assert.ok(uv.crashRiskPct > stock.crashRiskPct);
  assert.ok(golden.cpuMaxClockGhz > stock.cpuMaxClockGhz);
});

test('thin laptop fit warning and GPU sag check diagnose hot/heavy hardware', () => {
  const ultrabook = deriveChipSpecs(byId('sku_starter_thin'));
  const hotWorkstation = deriveChipSpecs(byId('sku_workstation_beast'));
  const flagshipGpu = deriveChipSpecs(byId('sku_flagship_rt'));

  assert.equal(ultrabook.thinLaptopFitOk, true);
  assert.equal(hotWorkstation.thinLaptopFitOk, false);
  assert.equal(flagshipGpu.gpuSagRisk, 'severe');
});

test('budget rebrand trap cuts tape-out cost but hits reviewer honesty score', () => {
  const state = createInitialSaveState();
  const honestLaunch = launchSku(state, { ...byId('sku_starter_apu'), name: 'Honest 500', isBudgetRebrand: false }, { tapeOutRoll: 99 });
  const rebrandLaunch = launchSku(state, { ...byId('sku_starter_apu'), name: 'Rebrand 500', isBudgetRebrand: true }, { tapeOutRoll: 99 });

  assert.ok(rebrandLaunch.cashM > honestLaunch.cashM, 'Rebrand should save tape-out cash');
  assert.ok(rebrandLaunch.launchedSkus[0].reviewScore < honestLaunch.launchedSkus[0].reviewScore);
});

test('driver patches improve 1% lows and review scores over Day-1 state', () => {
  const state = createInitialSaveState();
  const launched = launchSku(state, { ...byId('sku_starter_apu'), name: 'DayOneAPU', driverMaturity: 0.35 });
  const skuId = launched.launchedSkus[0].skuId;
  const beforeBench = runBenchmarkSuite(launched.launchedSkus[0].design, launched.year);

  const patched = patchSkuDriver(launched, skuId, 'shader_cache');
  const afterBench = runBenchmarkSuite(patched.launchedSkus[0].design, patched.year);

  assert.ok(afterBench.workloads.open_world.onePercentLowFps > beforeBench.workloads.open_world.onePercentLowFps);
  assert.ok(patched.launchedSkus[0].design.driverMaturity > launched.launchedSkus[0].design.driverMaturity);
  assert.equal(patched.launchedSkus[0].shaderCacheOptimized, true);
});

test('fake 8K marketing claim triggers honesty penalty & reviewer backlash', () => {
  const honest = runBenchmarkSuite({ ...byId('sku_starter_thin'), marketingClaim: 'honest' }, 2018);
  const hyped = runBenchmarkSuite({ ...byId('sku_starter_thin'), marketingClaim: 'overhyped_8k' }, 2018);

  assert.equal(honest.honestyPenalty, 0);
  assert.ok(hyped.honestyPenalty >= 20);
  assert.ok(hyped.overallRating < honest.overallRating);
});

test('6-track tech tree enforces cross-track requiresAll prerequisites', () => {
  let state = createInitialSaveState({ sandboxMode: true });
  // EUV requires litho_duv_mp
  assert.equal(unlockTechNode(state, 'litho_euv').unlockedTechIds.length, 0);

  // High-NA EUV requires BOTH litho_euv AND pwr_wafer_sort (cross-track!)
  state = unlockTechNode(state, 'litho_duv_mp');
  state = unlockTechNode(state, 'litho_euv');
  assert.ok(state.unlockedTechIds.includes('litho_euv'));
  assert.equal(unlockTechNode(state, 'litho_high_na').unlockedTechIds.includes('litho_high_na'), false);

  state = unlockTechNode(state, 'pwr_dvfs_telem');
  state = unlockTechNode(state, 'pwr_wafer_sort');
  state = unlockTechNode(state, 'litho_high_na');
  assert.ok(state.unlockedTechIds.includes('litho_high_na'));

  // Non-sandbox spending check
  const career = createInitialSaveState();
  const unlocked = unlockTechNode(career, 'litho_duv_mp');
  assert.ok(unlocked.unlockedTechIds.includes('litho_duv_mp'));
  assert.ok(unlocked.cashM < career.cashM);
  assert.ok(unlocked.rdPoints < career.rdPoints);
});

test('tape-out risk triggers mask respin unless Errata Patching rescues the launch', () => {
  const baseState = createInitialSaveState();
  const respin = launchSku(baseState, { ...byId('sku_flagship_rt'), name: 'Risky 900' }, { tapeOutRoll: 0 });
  assert.equal(respin.launchedSkus[0].tapeOutStatus, 'respin_delayed');
  assert.ok((respin.launchedSkus[0].respinCostM ?? 0) > 0);

  const rescuedState = {
    ...baseState,
    unlockedTechIds: ['pwr_dvfs_telem', 'pwr_wafer_sort', 'pwr_errata_ucode'],
  };
  const rescued = launchSku(rescuedState, { ...byId('sku_flagship_rt'), name: 'Rescued 900' }, { tapeOutRoll: 0 });
  assert.equal(rescued.launchedSkus[0].tapeOutStatus, 'errata_patched');
  assert.equal(rescued.launchedSkus[0].respinCostM, 0);
  assert.ok(rescued.cashM > respin.cashM, 'Errata patching should avoid costly mask respin fee');

  const highRisk = deriveChipSpecs({ ...byId('sku_flagship_rt'), processNodeId: '3nm' });
  const lowRisk = deriveChipSpecs(
    { ...byId('sku_starter_apu'), processNodeId: '28nm' },
    { unlockedTechIds: ['pwr_dvfs_telem', 'pwr_wafer_sort', 'pwr_errata_ucode'] },
  );
  assert.ok(highRisk.tapeOutRiskPct > lowRisk.tapeOutRiskPct);
});

test('hybrid bonding and matrix/tensor cross-link synergy boosts AI TOPS and era obsolescence hits legacy silicon', () => {
  const flagship = byId('sku_ai_hbm');
  const solo = runBenchmarkSuite(flagship, 2024, { unlockedTechIds: ['gpu_matrix_tensor'] });
  const synergy = runBenchmarkSuite(flagship, 2024, {
    unlockedTechIds: ['gpu_matrix_tensor', 'pkg_hybrid_3d'],
  });
  assert.ok(synergy.specs.aiTops > solo.specs.aiTops * 1.15);

  const legacy2018 = runBenchmarkSuite(byId('sku_starter_apu'), 2018, { unlockedTechIds: [] });
  const legacy2024 = runBenchmarkSuite(byId('sku_starter_apu'), 2024, { unlockedTechIds: [] });
  assert.equal(legacy2018.obsolescencePenalty, 0);
  assert.ok(legacy2024.obsolescencePenalty >= 14);
  assert.ok(legacy2024.obsolescenceNotes.length >= 3);
});

test('OEM contract evaluation flags pass/fail accurately', () => {
  const contract = INITIAL_CONTRACTS[0];
  const desktopApu = byId('sku_starter_apu');
  const failRes = evaluateContract(contract, desktopApu, runBenchmarkSuite(desktopApu, 2018));
  assert.equal(failRes.passed, false);
  assert.ok(failRes.checks.some((c) => !c.ok));
});

test('prebuilt system bundles launch and generate quarterly sales', () => {
  let state = createInitialSaveState();
  const cpu = state.launchedSkus.find((s) => s.design.category !== 'dGPU')!;
  const gpu = state.launchedSkus.find((s) => s.design.category === 'dGPU')!;

  state = launchPrebuiltSystem(state, {
    name: 'Forge 16 Rig',
    formFactor: 'creator_tower',
    cpuSkuId: cpu.skuId,
    gpuSkuId: gpu.skuId,
    ramGb: 32,
    msrpUsd: 1699,
  });
  assert.equal(state.prebuiltSystems?.length, 1);

  state = advanceQuarter(state);
  assert.ok((state.prebuiltSystems?.[0].unitsSoldTotal ?? 0) > 0);
});

test('sandbox mode maintains infinite cash across launches, patches, tech unlocks, bundles, and quarters', () => {
  let state = createInitialSaveState({ sandboxMode: true });
  const initialCash = state.cashM;
  const initialRd = state.rdPoints;

  state = launchSku(state, { ...byId('sku_starter_dgpu'), name: 'Sandbox Titan' });
  assert.equal(state.cashM, initialCash);

  state = patchSkuDriver(state, state.launchedSkus[0].skuId, 'shader_cache');
  assert.equal(state.cashM, initialCash);

  state = unlockTechNode(state, 'litho_duv_mp');
  assert.ok(state.unlockedTechIds.includes('litho_duv_mp'));
  assert.equal(state.cashM, initialCash);
  assert.equal(state.rdPoints, initialRd);

  state = advanceQuarter(state);
  assert.equal(state.cashM, initialCash);
  assert.equal(state.endOutcome, null);
});

test('everything mode unlocks all 24 tech nodes, all reference presets, and enables sandbox resources', () => {
  const everything = createInitialSaveState({ everythingMode: true });
  assert.equal(everything.sandboxMode, true);
  assert.equal(everything.everythingMode, true);
  assert.equal(everything.unlockedTechIds.length, TECH_TREE.length);
  assert.equal(everything.launchedSkus.length, INITIAL_DESIGNS.length);
  assert.equal(everything.reputation, 100);
  assert.equal(everything.activeDraft.processNodeId, '3nm');
  assert.equal(everything.activeDraft.memoryType, 'HBM2E');
  assert.equal(everything.activeDraft.upscalingTier, 'neural_ai');

  const upgraded = unlockEverything(createInitialSaveState());
  assert.equal(upgraded.everythingMode, true);
  assert.equal(upgraded.sandboxMode, true);
  assert.equal(upgraded.unlockedTechIds.length, TECH_TREE.length);
  assert.equal(upgraded.launchedSkus.length, INITIAL_DESIGNS.length);
});
