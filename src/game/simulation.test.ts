import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_CONTRACTS, INITIAL_DESIGNS } from './constants';
import {
  advanceQuarter,
  createInitialSaveState,
  deriveChipSpecs,
  evaluateContract,
  launchSku,
  normalizeFloorplan,
  patchSkuDriver,
  runBenchmarkSuite,
  unlockTechNode,
} from './simulation';

test('floorplan normalization always sums to exactly 100%', () => {
  const norm = normalizeFloorplan({ cpuPct: 60, igpuPct: 50, cachePct: 20, ioPct: 20 }, 'cpuPct');
  assert.equal(norm.cpuPct + norm.igpuPct + norm.cachePct + norm.ioPct, 100);
  assert.ok(norm.cpuPct >= 6 && norm.igpuPct >= 8 && norm.cachePct >= 6 && norm.ioPct >= 10);
});

test('single-channel memory severely chokes iGPU open-world FPS vs dual-channel', () => {
  const base = { ...INITIAL_DESIGNS[0], memoryType: 'DDR4' as const, memoryMtps: 3200, umaAllocationGb: 4 };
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
  const tight = runBenchmarkSuite({ ...INITIAL_DESIGNS[0], umaAllocationGb: 0.5, channelMode: 'dual' }, 2018);
  const healthy = runBenchmarkSuite({ ...INITIAL_DESIGNS[0], umaAllocationGb: 4, channelMode: 'dual' }, 2018);

  assert.equal(tight.specs.umaWarningLevel, 'overflow');
  assert.ok(tight.workloads.open_world.umaOverflowGb > 0);
  assert.ok(tight.workloads.open_world.onePercentLowFps < healthy.workloads.open_world.onePercentLowFps * 0.6);
});

test('fanless cooler thermally throttles a 65W chip compared to desktop tower', () => {
  const hot = deriveChipSpecs({ ...INITIAL_DESIGNS[0], pl1Watts: 65, coolerTier: 'fanless' });
  const cool = deriveChipSpecs({ ...INITIAL_DESIGNS[0], pl1Watts: 65, coolerTier: 'desktop_tower' });

  assert.ok(hot.throttlePct > cool.throttlePct);
  assert.ok(hot.peakTempC >= cool.peakTempC);
  assert.equal(hot.fanNoiseDba, 0);
});

test('driver patches improve 1% lows and review scores over Day-1 state', () => {
  const state = createInitialSaveState();
  const launched = launchSku(state, { ...INITIAL_DESIGNS[0], name: 'DayOneAPU', driverMaturity: 0.35 });
  const skuId = launched.launchedSkus[0].skuId;
  const beforeBench = runBenchmarkSuite(launched.launchedSkus[0].design, launched.year);

  const patched = patchSkuDriver(launched, skuId, 'shader_cache');
  const afterBench = runBenchmarkSuite(patched.launchedSkus[0].design, patched.year);

  assert.ok(afterBench.workloads.open_world.onePercentLowFps > beforeBench.workloads.open_world.onePercentLowFps);
  assert.ok(patched.launchedSkus[0].design.driverMaturity > launched.launchedSkus[0].design.driverMaturity);
  assert.equal(patched.launchedSkus[0].shaderCacheOptimized, true);
});

test('fake 8K marketing claim triggers honesty penalty & reviewer backlash', () => {
  const honest = runBenchmarkSuite({ ...INITIAL_DESIGNS[1], marketingClaim: 'honest' }, 2018);
  const hyped = runBenchmarkSuite({ ...INITIAL_DESIGNS[1], marketingClaim: 'overhyped_8k' }, 2018);

  assert.equal(honest.honestyPenalty, 0);
  assert.ok(hyped.honestyPenalty >= 20);
  assert.ok(hyped.overallRating < honest.overallRating);
});

test('tech tree unlock spends R&D points & cash and guards prerequisites', () => {
  const state = createInitialSaveState();
  // Try unlocking tier 2 without tier 1 prerequisite
  const blocked = unlockTechNode(state, 'node_5nm');
  assert.equal(blocked.unlockedTechIds.length, 0);

  // Unlock tier 1
  const unlocked = unlockTechNode(state, 'node_7nm');
  assert.ok(unlocked.unlockedTechIds.includes('node_7nm'));
  assert.ok(unlocked.cashM < state.cashM);
  assert.ok(unlocked.rdPoints < state.rdPoints);
});

test('OEM contract evaluation flags pass/fail accurately', () => {
  const contract = INITIAL_CONTRACTS[0]; // Ultrabook: maxTdp 25W, minBattery 6.5h, maxBom 115
  const desktopApu = INITIAL_DESIGNS[0]; // 65W desktop APU should fail
  const failRes = evaluateContract(contract, desktopApu, runBenchmarkSuite(desktopApu, 2018));
  assert.equal(failRes.passed, false);
  assert.ok(failRes.checks.some((c) => !c.ok));
});

test('advancing quarters rolls year, grants R&D points, and logs history', () => {
  let state = createInitialSaveState();
  for (let i = 0; i < 4; i++) {
    state = advanceQuarter(state);
  }
  assert.equal(state.year, 2019);
  assert.equal(state.quarter, 1);
  assert.ok(state.quarterHistory.length >= 5);
  assert.ok(state.rdPoints > 26);
});

test('sandbox mode maintains infinite cash across launches, patches, tech unlocks, and quarters', () => {
  let state = createInitialSaveState({ sandboxMode: true });
  const initialCash = state.cashM;
  const initialRd = state.rdPoints;

  state = launchSku(state, { ...INITIAL_DESIGNS[2], name: 'Sandbox Titan' });
  assert.equal(state.cashM, initialCash);

  state = patchSkuDriver(state, state.launchedSkus[0].skuId, 'shader_cache');
  assert.equal(state.cashM, initialCash);

  state = unlockTechNode(state, 'node_7nm');
  assert.ok(state.unlockedTechIds.includes('node_7nm'));
  assert.equal(state.cashM, initialCash);
  assert.equal(state.rdPoints, initialRd);

  state = advanceQuarter(state);
  assert.equal(state.cashM, initialCash);
  assert.equal(state.endOutcome, null);
});

