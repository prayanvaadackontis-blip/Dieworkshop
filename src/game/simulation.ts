import {
  BINNING_TIERS,
  BOOST_CURVES,
  CHANNEL_MODES,
  COOLER_TIERS,
  ERAS,
  INITIAL_CONTRACTS,
  INITIAL_DESIGNS,
  INITIAL_RIVALS,
  INTERCONNECT_TIERS,
  MARKET_EVENT_DECK,
  MEDIA_ENGINES,
  MEMORY_SPECS,
  PACKAGING_MODES,
  PROCESS_NODES,
  SEGMENT_META,
  SYSTEM_FORMS,
  TECH_TREE,
  UPSCALING_TIERS,
} from './constants';
import {
  BenchmarkSuiteResult,
  BinningTier,
  BottleneckKey,
  BottleneckSlice,
  ChipDesign,
  CommunityPost,
  DerivedChipSpecs,
  DieFloorplanAllocation,
  EraDefinition,
  LaunchedSku,
  NewsEvent,
  OemContract,
  PrebuiltSystem,
  ProcessNode,
  RivalChip,
  SaveState,
  SystemBundleForm,
  WorkloadId,
  WorkloadResult,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getProcessNode(id: string): ProcessNode {
  return PROCESS_NODES.find((p) => p.id === id) ?? PROCESS_NODES[1];
}

export function getCurrentEra(year: number): EraDefinition {
  for (let i = ERAS.length - 1; i >= 0; i--) {
    if (year >= ERAS[i].startYear) return ERAS[i];
  }
  return ERAS[0];
}

/**
 * Normalizes die floorplan allocation sliders so cpu + igpu + cache + io === 100.
 * Preserves minimum realistic silicon footprints for each block.
 */
export function normalizeFloorplan(
  alloc: DieFloorplanAllocation,
  changedKey?: keyof DieFloorplanAllocation,
): DieFloorplanAllocation {
  const mins: Record<keyof DieFloorplanAllocation, number> = {
    cpuPct: 6,
    igpuPct: 8,
    cachePct: 6,
    ioPct: 10,
  };
  const keys: (keyof DieFloorplanAllocation)[] = ['cpuPct', 'igpuPct', 'cachePct', 'ioPct'];
  const next = { ...alloc };

  for (const k of keys) {
    next[k] = clamp(Math.round(next[k]), mins[k], 76);
  }

  const total = keys.reduce((acc, k) => acc + next[k], 0);
  if (total === 100) return next;

  const otherKeys = changedKey ? keys.filter((k) => k !== changedKey) : keys;
  let diff = total - 100;

  // Iteratively redistribute excess/deficit across unlocked keys
  let guard = 0;
  while (diff !== 0 && guard < 120) {
    guard++;
    const candidates = otherKeys.filter((k) => (diff > 0 ? next[k] > mins[k] : next[k] < 76));
    if (candidates.length === 0) break;
    const step = diff > 0 ? 1 : -1;
    // pick largest when subtracting, smallest when adding
    candidates.sort((a, b) => (diff > 0 ? next[b] - next[a] : next[a] - next[b]));
    const target = candidates[0];
    next[target] -= step;
    diff -= step;
  }

  return next;
}

/**
 * Murphy-inspired wafer die yield model: good dies on a 300mm wafer.
 */
export function calculateWaferYield(dieAreaMm2: number, defectDensityCm2: number): {
  diesPerWafer: number;
  yieldPct: number;
} {
  const waferRadius = 148; // 300mm usable radius
  const grossDies =
    (Math.PI * waferRadius * waferRadius) / dieAreaMm2 -
    (Math.PI * 2 * waferRadius) / Math.sqrt(2 * dieAreaMm2);
  const diesPerWafer = Math.max(8, Math.floor(grossDies));
  const areaCm2 = dieAreaMm2 / 100;
  const x = Math.max(0.01, defectDensityCm2 * areaCm2);
  const yieldRatio = Math.pow((1 - Math.exp(-x)) / x, 2);
  const yieldPct = clamp(yieldRatio * 100, 14, 96);
  return { diesPerWafer, yieldPct };
}

export interface MarketModifiers {
  dramPriceMultiplier?: number;
  waferPriceMultiplier?: number;
  unlockedTechIds?: string[];
}

export function deriveChipSpecs(design: ChipDesign, mods: MarketModifiers = {}): DerivedChipSpecs {
  const node = getProcessNode(design.processNodeId);
  const ioDieNode = getProcessNode(design.ioDieNodeId ?? design.processNodeId);
  const mem = MEMORY_SPECS[design.memoryType];
  const ch = CHANNEL_MODES[design.channelMode];
  const cooler = COOLER_TIERS[design.coolerTier];
  const media = MEDIA_ENGINES[design.mediaEngine];
  const pkg = PACKAGING_MODES[design.packagingMode ?? 'monolithic'];
  const ic = INTERCONNECT_TIERS[design.interconnectTier ?? 'standard'];
  const bin = BINNING_TIERS[design.binningTier ?? 'mainstream'];
  const boost = BOOST_CURVES[design.boostCurve ?? 'balanced'];
  const unlocked = new Set(mods.unlockedTechIds ?? []);

  const has = (id: string) => unlocked.has(id);
  const hasHybridTensorSynergy = has('pkg_hybrid_3d') && has('gpu_matrix_tensor');

  const waferMult =
    (mods.waferPriceMultiplier ?? 1.0) *
    (has('litho_high_na') ? 0.92 : 1.0) *
    (has('pkg_chiplet_ucie') && (design.packagingMode ?? 'monolithic') !== 'monolithic' ? 0.88 : 1.0);
  const dramMult = mods.dramPriceMultiplier ?? 1.0;
  const defectMult =
    (has('pwr_wafer_sort') ? 0.76 : 1.0) *
    (has('litho_euv') && (design.processNodeId === '5nm' || design.processNodeId === '3nm') ? 0.9 : 1.0) *
    (has('litho_duv_mp') && design.targetDieAreaMm2 > 260 ? 1.08 : 1.0);
  const densityTechBonus = has('litho_high_na') ? 1.14 : 1.0;
  const leakageTechMult =
    (has('litho_gaa_bspd') ? 0.82 : 1.0) * (has('pwr_dvfs_telem') ? 0.94 : 1.0);
  const cacheBwBonus =
    (has('cpu_cache_hier') ? 1.22 : 1.0) * (has('pkg_hybrid_3d') && (design.vCacheStacks ?? 0) > 0 ? 1.15 : 1.0);
  const compressionBonus = has('mem_dcc') ? 15 : 0;
  const fabricBwBonus = has('mem_on_die_fabric') ? 1.15 : 1.0;
  const monoClockBonus = has('pkg_mono_reticle') && (design.packagingMode ?? 'monolithic') === 'monolithic' ? 1.08 : 1.0;
  const vrmBoostBonus = has('pwr_ivr_vrm') ? 1.1 : 1.0;
  const heteroEffBonus = has('cpu_hetero_pe') ? ((design.eCores ?? 0) > 0 ? 1.18 : 1.06) : 1.0;
  const dvfsBatteryBonus = has('pwr_dvfs_telem') ? 1.12 : 1.0;
  const oooPowerSpike = has('cpu_ooo_sched') ? 1.05 : 1.0;
  const pcieCxlMarginBonus = has('mem_pcie_cxl') && (design.segment === 'workstation' || design.segment === 'discrete_gpu') ? 1.2 : 1.0;

  const floor = normalizeFloorplan(design.floorplan);
  const eCores = clamp(design.eCores ?? 0, 0, 16);
  const coreClusters = clamp(design.coreClusters ?? Math.max(1, Math.ceil((design.cpuCores + eCores * 0.5) / 8)), 1, 4);
  const vCacheStacks = clamp(design.vCacheStacks ?? 0, 0, 2);
  const undervoltMv = clamp(design.undervoltMv ?? 0, -120, 60);

  const totalCores = design.cpuCores + eCores;
  const totalThreads = (design.smtEnabled ? design.cpuCores * 2 : design.cpuCores) + eCores;

  // Dynamic minimum die footprint reacts to core count, E-cores, CCDs, EUs, AI/RT blocks, media, and node shrink
  const rawBlockFootprint =
    design.cpuCores * 10.2 +
    eCores * 3.8 +
    design.igpuUnits * 4.4 +
    design.rtAiBlockLevel * 12 +
    coreClusters * 6 +
    media.areaMm2 +
    ch.channelMultiplier * 8;
  const minDieAreaMm2 = Math.round(
    clamp(rawBlockFootprint / Math.pow(node.densityIndex / 0.85, 0.58), 40, 440),
  );

  // Node shrink naturally reduces effective die size relative to 14nm baseline while respecting min footprint
  const nodeShrinkScale = Math.pow(0.85 / (node.densityIndex * densityTechBonus), 0.34);
  const scaledTargetMm2 = design.targetDieAreaMm2 * nodeShrinkScale;
  const dieAreaMm2 = Math.round(clamp(Math.max(minDieAreaMm2, scaledTargetMm2), 42, 460));

  const cpuAreaMm2 = Number(((dieAreaMm2 * floor.cpuPct) / 100).toFixed(1));
  const igpuAreaMm2 = Number(((dieAreaMm2 * floor.igpuPct) / 100).toFixed(1));
  const cacheAreaMm2 = Number(((dieAreaMm2 * floor.cachePct) / 100).toFixed(1));
  const ioAreaMm2 = Number(((dieAreaMm2 * floor.ioPct) / 100).toFixed(1));

  // L3/SLC Cache scales naturally with clusters/CCDs, P-cores, E-cores, cache floorplan %, and node density
  // PLUS optional Stacked 3D V-Cache (+64MB per stack)
  const baseL3CacheMb = Math.max(
    4,
    Math.round(
      coreClusters * 12 +
        design.cpuCores * 1.5 +
        eCores * 0.75 +
        cacheAreaMm2 * node.densityIndex * densityTechBonus * 0.52,
    ),
  );
  const vCacheMb = vCacheStacks * 64;
  const l3CacheMb = baseL3CacheMb + vCacheMb;
  const transistorBillions = Number(
    (dieAreaMm2 * node.densityIndex * densityTechBonus * 0.095 + vCacheMb * 0.072).toFixed(1),
  );

  // Packaging & chiplet yield model
  const chipletCount = pkg.id === 'monolithic' ? 1 : coreClusters;
  const effectiveDefectDensity = node.defectDensity * defectMult;
  let diesPerWafer = 0;
  let yieldPct = 0;
  let siliconCostUsd = 0;

  if (chipletCount > 1) {
    // Compute dies split into smaller CCDs -> dramatically better yield on high-core/high-EU chips!
    const computeDieArea = Math.max(24, (cpuAreaMm2 + igpuAreaMm2 + cacheAreaMm2) / chipletCount);
    const ccdYield = calculateWaferYield(computeDieArea, effectiveDefectDensity);
    const ccdGood = Math.max(1, ccdYield.diesPerWafer * (ccdYield.yieldPct / 100));
    const allCcdCost = ((node.waferCostUsd * waferMult) / ccdGood) * chipletCount;

    // Separate I/O die on ioDieNodeId (cheaper mature node option!)
    const iodArea = Math.max(26, ioAreaMm2 * 1.15);
    const iodYield = calculateWaferYield(iodArea, ioDieNode.defectDensity * defectMult);
    const iodGood = Math.max(1, iodYield.diesPerWafer * (iodYield.yieldPct / 100));
    const iodCost = (ioDieNode.waferCostUsd * waferMult) / iodGood;

    diesPerWafer = Math.round(ccdYield.diesPerWafer / chipletCount);
    yieldPct = ccdYield.yieldPct;
    siliconCostUsd = Number(((allCcdCost + iodCost) * bin.costMult).toFixed(2));
  } else {
    const mono = calculateWaferYield(dieAreaMm2, effectiveDefectDensity);
    diesPerWafer = mono.diesPerWafer;
    yieldPct = mono.yieldPct;
    const goodDies = Math.max(1, mono.diesPerWafer * (mono.yieldPct / 100));
    siliconCostUsd = Number((((node.waferCostUsd * waferMult) / goodDies) * bin.costMult).toFixed(2));
  }

  // Cross-die interconnect latency (UCIe link tech cuts cross-die penalty by 25%)
  const ucieLatencyMult = has('pkg_chiplet_ucie') ? 0.75 : 1.0;
  const rawLatency =
    pkg.id === 'monolithic'
      ? 0
      : pkg.latencyNs *
        (1 - ic.latencyReductionPct / 100) *
        (1 + Math.max(0, chipletCount - 2) * 0.14) *
        ucieLatencyMult;
  const crossDieLatencyNs = Number(Math.max(0, rawLatency).toFixed(1));
  const interconnectBonusLabel =
    pkg.id === 'monolithic'
      ? has('pkg_mono_reticle')
        ? 'Monolithic Reticle Ring (0 ns · +8% clocks)'
        : 'Monolithic On-Die Ring (0 ns)'
      : `${ic.label}${has('pkg_chiplet_ucie') ? ' + UCIe' : ''} · ${crossDieLatencyNs} ns hop`;

  // Memory controller & PHY / DRAM cost scaling
  const effectiveCompressionPct = clamp(design.memoryCompressionPct + compressionBonus, 0, 58);
  const rawChannels = ch.channelMultiplier;
  const memoryControllerCostUsd = Number(
    (
      (mem.controllerCostUsd + ch.controllerCostExtra) * dramMult +
      (mem.dedicatedVramCapable ? design.umaAllocationGb * 4.5 * dramMult : 0)
    ).toFixed(2),
  );
  const packagingAndIoCostUsd = Number(
    (
      pkg.costUsd +
      (pkg.id === 'monolithic' ? 0 : ic.costUsd) +
      vCacheStacks * 18 +
      media.costUsd +
      design.rtAiBlockLevel * 5.2 +
      (design.vrrSupport ? 1.8 : 0) +
      ioAreaMm2 * 0.08
    ).toFixed(2),
  );
  const coolerCostUsd = cooler.extraBomUsd;
  const bomCostUsd = Number(
    (siliconCostUsd + memoryControllerCostUsd + packagingAndIoCostUsd + coolerCostUsd).toFixed(2),
  );
  const grossMarginUsd = Number(
    ((design.msrpUsd - bomCostUsd) * (design.msrpUsd > bomCostUsd ? pcieCxlMarginBonus : 1)).toFixed(2),
  );
  const grossMarginPct = design.msrpUsd > 0 ? Number(((grossMarginUsd / design.msrpUsd) * 100).toFixed(1)) : 0;

  // Bandwidth math (GB/s)
  const effectiveMtps = clamp(design.memoryMtps, mem.minMtps, mem.maxMtps);
  const peakBandwidthGbs = Number(
    ((effectiveMtps * mem.bytesPerTransferPerChannel * rawChannels) / 1000).toFixed(1),
  );

  // Cache hit rate reduces off-chip RAM pressure (V-Cache & Cache Hierarchy tech shine here!)
  const cacheShield = 1 + Math.min(0.68, l3CacheMb / 190) * (cacheBwBonus - 1 + 0.58);
  const compressionMult = 1 / (1 - effectiveCompressionPct / 120);
  const effectiveBandwidthGbs = Number(
    (peakBandwidthGbs * ch.efficiencyFactor * fabricBwBonus * cacheShield * compressionMult).toFixed(1),
  );

  let bandwidthEfficiencyNote = 'Balanced shared-memory feed.';
  if (design.category !== 'dGPU' && design.channelMode === 'single') {
    bandwidthEfficiencyNote = 'Single-channel 64-bit bus cuts iGPU throughput ~40–50%.';
  } else if (design.channelMode === 'on_package_hbm' || mem.id === 'HBM2E') {
    bandwidthEfficiencyNote = 'On-package high-width stack eliminates standard RAM bottlenecks.';
  } else if (vCacheStacks > 0) {
    bandwidthEfficiencyNote = `3D V-Cache (+${vCacheMb}MB stacked) drastically reduces off-chip DRAM misses.`;
  } else if (design.channelMode === 'quad' || mem.id === 'GDDR6') {
    bandwidthEfficiencyNote = 'Wide bus feeds high-EU graphics cleanly.';
  } else if (l3CacheMb >= 48) {
    bandwidthEfficiencyNote = `Large ${l3CacheMb}MB L3/SLC cache softens off-chip memory fetches.`;
  }

  // Power, voltage tuning, boost curve & thermal equilibrium (single unified Target TDP)
  const tdpWatts = clamp(design.tdpWatts, 7, 360);
  const uvPowerMult = clamp(1 + undervoltMv / 380, 0.72, 1.18);
  const interconnectPowerW = pkg.id === 'monolithic' ? 0 : ic.powerW + (chipletCount - 1) * 1.5;
  const activeDynamicDemandW =
    tdpWatts *
    boost.powerMult *
    uvPowerMult *
    oooPowerSpike *
    (0.85 + node.leakageFactor * leakageTechMult * 0.14);
  const nominalSustainedWatts = Number(clamp(activeDynamicDemandW + interconnectPowerW * 0.35, 5, 480).toFixed(1));
  const coolerCeiling = cooler.maxSustainedWatts;
  const ambientPenalty = Math.max(0, (design.ambientTempC - 22) * 0.85);
  const rawTempC = design.ambientTempC + nominalSustainedWatts * cooler.thermalResistance;
  const tjMax = 95;
  let peakTempC = Math.min(102, rawTempC + (node.leakageFactor * leakageTechMult * bin.leakageMult - 0.9) * 8);
  let throttlePct = 0;
  let sustainedWatts = nominalSustainedWatts;

  if (peakTempC > tjMax) {
    const excessW = (peakTempC - tjMax) / Math.max(0.25, cooler.thermalResistance);
    sustainedWatts = Math.max(6, nominalSustainedWatts - excessW * 0.82);
    throttlePct = clamp(((nominalSustainedWatts - sustainedWatts) / nominalSustainedWatts) * 100, 0, 62);
    peakTempC = clamp(tjMax + Math.min(6, excessW * 0.12), 88, 101);
  } else if (nominalSustainedWatts > coolerCeiling) {
    throttlePct = clamp(((nominalSustainedWatts - coolerCeiling) / nominalSustainedWatts) * 45, 0, 38);
    sustainedWatts = nominalSustainedWatts * (1 - throttlePct / 120);
  }

  const estimatedPackageWatts = Number((sustainedWatts + interconnectPowerW).toFixed(1));

  const fanLoadRatio = clamp((sustainedWatts + ambientPenalty) / Math.max(8, coolerCeiling), 0.1, 1.35);
  const fanNoiseDba =
    cooler.noiseMaxDba === 0 ? 0 : Math.round(clamp(16 + (cooler.noiseMaxDba - 16) * Math.pow(fanLoadRatio, 0.85), 14, 52));

  // Instability / crash risk from aggressive undervolting, boost curves, heat, or weak binning
  const uvRisk = undervoltMv < -45 ? Math.round((Math.abs(undervoltMv) - 45) * 0.42) : 0;
  const ocRisk = design.shaderClockBoostPct > 110 ? Math.round((design.shaderClockBoostPct - 110) * 0.5) : 0;
  const heatRisk = peakTempC >= 95 ? 8 : peakTempC >= 90 ? 3 : 0;
  const crashRiskPct = clamp(
    Math.round(uvRisk + ocRisk + boost.crashDelta + heatRisk - bin.stabilityBonus),
    0,
    48,
  );

  // Tape-Out Risk calculation (process complexity, oversized dies, chiplets/3D, & R&D tech modifiers)
  const nodeRisk =
    design.processNodeId === '3nm'
      ? 22
      : design.processNodeId === '5nm'
      ? 14
      : design.processNodeId === '7nm'
      ? 8
      : design.processNodeId === '14nm'
      ? 4
      : 0;
  const sizeRisk = dieAreaMm2 > 290 ? 12 : dieAreaMm2 > 220 ? 5 : 0;
  const pkgRisk = pkg.id === 'interposer_25d' ? 10 : pkg.id === 'chiplet_ccd' ? 5 : 0;
  const stackRisk = vCacheStacks * 4;
  const techRiskDelta = TECH_TREE.reduce(
    (sum, t) => (unlocked.has(t.id) ? sum + (t.riskDeltaPct ?? 0) : sum),
    0,
  );
  const tapeOutRiskPct = clamp(Math.round(6 + nodeRisk + sizeRisk + pkgRisk + stackRisk + techRiskDelta * 0.65), 3, 62);
  let tapeOutRiskNote = 'Low mask risk — clean first-pass silicon expected.';
  if (has('pwr_errata_ucode')) {
    tapeOutRiskNote =
      tapeOutRiskPct >= 28
        ? 'High complexity, but Microcode Patching rescues errata without mask respins (~6% clock tax).'
        : 'Microcode rescue active — firmware can absorb rare tape-out bugs with $0 respin fee.';
  } else if (tapeOutRiskPct >= 34) {
    tapeOutRiskNote = 'High mask respin hazard! Unlock Wafer Sort or Errata Patching in Power & Validation.';
  } else if (tapeOutRiskPct >= 18) {
    tapeOutRiskNote = 'Moderate silicon complexity — consider validation techs before leading-edge tape-outs.';
  }

  // Clocks respond to process node, area density headroom, power budget, SmartShift, binning & boost curve
  const powerPerCoreRatio = clamp(
    (sustainedWatts * (1 - design.smartShiftBias / 180)) / Math.max(4, (design.cpuCores + eCores * 0.45) * 5.0),
    0.45,
    1.28,
  );
  const cpuMaxClockGhz = Number(
    clamp(
      node.maxClockGhz *
        (0.72 + 0.28 * Math.sqrt(powerPerCoreRatio)) *
        monoClockBonus *
        vrmBoostBonus *
        bin.clockMult *
        boost.clockMult,
      1.5,
      node.maxClockGhz + 0.72,
    ).toFixed(2),
  );

  const igpuPowerShare = clamp(0.45 + design.smartShiftBias / 130, 0.2, 0.85);
  const igpuBudgetW = sustainedWatts * igpuPowerShare;
  const igpuBaseClockMhz = 950 + node.densityIndex * 420 + (design.shaderClockBoostPct - 90) * 14;
  const igpuClockFactor = clamp(Math.pow(igpuBudgetW / Math.max(6, design.igpuUnits * 1.4), 0.28), 0.48, 1.25);
  const igpuClockMhz = Math.round(
    clamp(
      igpuBaseClockMhz * igpuClockFactor * monoClockBonus * vrmBoostBonus * bin.clockMult * boost.clockMult,
      600,
      3350,
    ),
  );

  // Battery life estimate (typical 58Wh ultrabook / 45Wh handheld battery)
  const batteryWh = design.segment === 'handheld_soc' ? 45 : 58;
  const idlePlatformW = Math.max(
    2.4,
    (4.3 * node.leakageFactor * leakageTechMult * bin.leakageMult + mem.energyPerGbJ * 1.35 - media.officePowerSaveW * 0.6) *
      uvPowerMult +
      interconnectPowerW * 0.25,
  );
  const mixedOfficeLoadW = idlePlatformW + Math.min(sustainedWatts, tdpWatts) * 0.13;
  const batteryLifeHours =
    design.segment === 'discrete_gpu'
      ? 0
      : Number(clamp((batteryWh / Math.max(2.6, mixedOfficeLoadW)) * dvfsBatteryBonus * (eCores > 0 ? heteroEffBonus : 1), 1.8, 22.0).toFixed(1));

  // AI / Tensor TOPS (boosted by Matrix/Tensor tech & Hybrid Bonding + Tensor cross-link synergy!)
  const tensorTechMult = has('gpu_matrix_tensor') ? 1.45 : 1.0;
  const synergyAiMult = hasHybridTensorSynergy ? 1.22 : 1.0;
  const aiTops = Number(
    (
      (design.rtAiBlockLevel * 9.5 * node.densityIndex * densityTechBonus +
        design.igpuUnits * 0.45 * (design.rtAiBlockLevel >= 1 ? 1.4 : 0.7) * Math.min(1.4, effectiveBandwidthGbs / 80)) *
      tensorTechMult *
      synergyAiMult
    ).toFixed(1),
  );

  // Rig Viewer Fit & GPU Sag Checks
  let thinLaptopFitOk = true;
  let thinLaptopWarning = 'Thermal & power envelope fits cleanly inside a slim 13–14" chassis.';
  if (design.category === 'dGPU' && tdpWatts > 75) {
    thinLaptopFitOk = false;
    thinLaptopWarning = `Discrete card (${tdpWatts}W) physically requires a thick gaming laptop or ATX desktop tower.`;
  } else if (tdpWatts > 38 || peakTempC > 91) {
    thinLaptopFitOk = false;
    thinLaptopWarning = `Overheat alert: ${estimatedPackageWatts}W / ${Math.round(peakTempC)}°C exceeds thin-and-light laptop copper heatpipe limits.`;
  } else if (tdpWatts > 28) {
    thinLaptopWarning = `Warm for ultrabook (${tdpWatts}W) — dual-fan chassis strongly advised.`;
  }

  let gpuSagRisk: DerivedChipSpecs['gpuSagRisk'] = 'none';
  if (design.category === 'dGPU') {
    if (tdpWatts >= 240 || dieAreaMm2 >= 300) gpuSagRisk = 'severe';
    else if (tdpWatts >= 130 || dieAreaMm2 >= 200) gpuSagRisk = 'mild';
  }

  const estimatedRigCostUsd = Math.round(
    design.msrpUsd +
      (design.category === 'dGPU' ? 620 : 350) +
      design.umaAllocationGb * 12 +
      (design.coolerTier === 'aio_240' ? 95 : design.coolerTier === 'desktop_tower' ? 45 : 0),
  );

  // UMA VRAM allocation warning relative to target segment/open-world need
  const targetNeedGb =
    design.segment === 'discrete_gpu' ? 8 : design.segment === 'workstation' ? 8 : design.segment === 'handheld_soc' ? 4 : 3.5;
  let umaWarningLevel: DerivedChipSpecs['umaWarningLevel'] = 'ok';
  let umaWarningMessage = `UMA pool (${design.umaAllocationGb} GB) clears baseline texture residency.`;
  if (design.umaAllocationGb < targetNeedGb * 0.5) {
    umaWarningLevel = 'overflow';
    umaWarningMessage = `Severe UMA overflow risk: ${design.umaAllocationGb} GB is far below ${targetNeedGb.toFixed(1)} GB typical game footprint — expect stutter & PCIe/RAM thrashing.`;
  } else if (design.umaAllocationGb < targetNeedGb) {
    umaWarningLevel = 'tight';
    umaWarningMessage = `Tight UMA buffer: ${design.umaAllocationGb} GB may spill textures in modern open-world titles.`;
  }

  return {
    dieAreaMm2,
    minDieAreaMm2,
    cpuAreaMm2,
    igpuAreaMm2,
    cacheAreaMm2,
    ioAreaMm2,
    baseL3CacheMb,
    vCacheMb,
    l3CacheMb,
    totalCores,
    totalThreads,
    crossDieLatencyNs,
    interconnectBonusLabel,
    chipletCount,
    crashRiskPct,
    tapeOutRiskPct,
    tapeOutRiskNote,
    gpuSagRisk,
    thinLaptopFitOk,
    thinLaptopWarning,
    estimatedRigCostUsd,
    estimatedPackageWatts,
    transistorBillions,
    yieldPct: Number(yieldPct.toFixed(1)),
    diesPerWafer,
    siliconCostUsd,
    memoryControllerCostUsd,
    packagingAndIoCostUsd,
    coolerCostUsd,
    bomCostUsd,
    grossMarginUsd,
    grossMarginPct,
    peakBandwidthGbs,
    effectiveBandwidthGbs,
    bandwidthEfficiencyNote,
    cpuMaxClockGhz,
    igpuClockMhz,
    sustainedWatts: Number(sustainedWatts.toFixed(1)),
    peakTempC: Number(peakTempC.toFixed(1)),
    throttlePct: Number(throttlePct.toFixed(1)),
    fanNoiseDba,
    batteryLifeHours,
    aiTops,
    av1Decode: media.av1Decode,
    av1Encode: media.av1Encode,
    umaWarningLevel,
    umaWarningMessage,
  };
}

const BOTTLENECK_META: Record<BottleneckKey, { label: string; color: string }> = {
  memory_bw: { label: 'Memory Bandwidth Starved', color: '#38BDF8' },
  uma_overflow: { label: 'UMA Buffer Overflow', color: '#F472B6' },
  thermal: { label: 'Thermal Throttled', color: '#F87171' },
  power_limit: { label: 'Power Budget Capped', color: '#FB923C' },
  cpu_bound: { label: 'CPU / Cache Bound', color: '#34D399' },
  gpu_bound: { label: 'Shader / EU Limited', color: '#F59E0B' },
  driver_overhead: { label: 'Driver Shader Stutter', color: '#A78BFA' },
  media_decode: { label: 'Software Codec Decode', color: '#94A3B8' },
};

function buildBottlenecks(
  rawWeights: Partial<Record<BottleneckKey, { weight: number; explanation: string }>>,
): { bottlenecks: BottleneckSlice[]; primaryBottleneck: BottleneckSlice } {
  const entries = (Object.entries(rawWeights) as [BottleneckKey, { weight: number; explanation: string }][])
    .filter(([, v]) => v && v.weight > 0.5)
    .sort((a, b) => b[1].weight - a[1].weight);

  const total = entries.reduce((sum, [, v]) => sum + v.weight, 0) || 1;
  const bottlenecks: BottleneckSlice[] = entries.slice(0, 4).map(([key, val]) => ({
    key,
    label: BOTTLENECK_META[key].label,
    color: BOTTLENECK_META[key].color,
    pct: Math.max(4, Math.round((val.weight / total) * 100)),
    explanation: val.explanation,
  }));

  // Normalize exact sum to 100%
  const sumPct = bottlenecks.reduce((a, b) => a + b.pct, 0);
  if (bottlenecks.length > 0 && sumPct !== 100) {
    bottlenecks[0].pct = Math.max(1, bottlenecks[0].pct + (100 - sumPct));
  }

  return {
    bottlenecks,
    primaryBottleneck: bottlenecks[0] ?? {
      key: 'gpu_bound',
      label: 'Balanced Compute',
      color: '#F59E0B',
      pct: 100,
      explanation: 'No single subsystem is severely starving this workload.',
    },
  };
}

function generateThermalCurve(
  design: ChipDesign,
  specs: DerivedChipSpecs,
  loadWatts: number,
): { second: number; clockPct: number; tempC: number; watts: number }[] {
  const cooler = COOLER_TIERS[design.coolerTier];
  const points: { second: number; clockPct: number; tempC: number; watts: number }[] = [];
  const timeConst = design.coolerTier === 'aio_240' ? 28 : design.coolerTier === 'desktop_tower' ? 18 : 10;
  const transientCapW = design.tdpWatts * 1.18;
  const boostW = Math.min(transientCapW, loadWatts * 1.18);

  for (let s = 0; s <= 60; s += 10) {
    // Brief thermal headroom burst settles into sustained Target TDP after ~20s
    const burstBlend = Math.exp(-s / 18);
    const desiredW = loadWatts + (boostW - loadWatts) * burstBlend;
    const eqTemp = design.ambientTempC + desiredW * cooler.thermalResistance;
    const tempProgress = 1 - Math.exp(-s / timeConst);
    const rawTemp = design.ambientTempC + (eqTemp - design.ambientTempC) * tempProgress;
    const clampedTemp = Math.min(101, Math.max(design.ambientTempC + 6, rawTemp));
    let clockPct = 98 + burstBlend * 8;
    if (clampedTemp > 92) {
      clockPct -= (clampedTemp - 92) * 3.8 + specs.throttlePct * 0.25;
    } else if (desiredW > cooler.maxSustainedWatts) {
      clockPct -= ((desiredW - cooler.maxSustainedWatts) / desiredW) * 28;
    }
    clockPct = clamp(clockPct, 48, 108);
    const watts = Number(clamp(desiredW * (clockPct / 100), 5, transientCapW).toFixed(1));
    points.push({
      second: s,
      clockPct: Math.round(clockPct),
      tempC: Math.round(clampedTemp),
      watts,
    });
  }
  return points;
}

export function runBenchmarkSuite(
  design: ChipDesign,
  eraYear = 2018,
  mods: MarketModifiers = {},
): BenchmarkSuiteResult {
  const era = getCurrentEra(eraYear);
  const specs = deriveChipSpecs(design, mods);
  const node = getProcessNode(design.processNodeId);
  const media = MEDIA_ENGINES[design.mediaEngine];
  const upscaler = UPSCALING_TIERS[design.upscalingTier];
  const driver = clamp(design.driverMaturity, 0.35, 1.0);
  const driverPerfFactor = 0.72 + driver * 0.28;
  const driverOnePctPenalty = 1 - (1 - driver) * 0.56; // Day-1 drivers hammer 1% lows!

  // Floorplan synergy & R&D microarchitecture multipliers
  const unlocked = new Set(mods.unlockedTechIds ?? []);
  const cpuFrontendMult = unlocked.has('cpu_frontend_bp') ? 1.1 : 1.0;
  const cpuOooMult = unlocked.has('cpu_ooo_sched') ? 1.14 : 1.0;
  const gpuShaderMult = unlocked.has('gpu_shader_warp') ? 1.12 : 1.0;
  const gpuRtMult = unlocked.has('gpu_rt_bvh') ? 1.24 : 1.0;
  const hybridTensorSynergyMult =
    unlocked.has('pkg_hybrid_3d') && unlocked.has('gpu_matrix_tensor') ? 1.1 : 1.0;

  const floor = normalizeFloorplan(design.floorplan);
  const cpuDieFactor = clamp(0.6 + floor.cpuPct / 45, 0.5, 1.65);
  const igpuDieFactor = clamp(0.45 + floor.igpuPct / 38, 0.4, 2.05);
  const eCores = design.eCores ?? 0;
  const vCacheStacks = design.vCacheStacks ?? 0;
  const cpuThreads = design.cpuCores * (design.smtEnabled ? 1.24 : 1.0) + eCores * 0.62;
  const latencyTax = 1 - Math.min(0.14, specs.crossDieLatencyNs * 0.0045);
  const vCacheGamingBoost = 1 + vCacheStacks * (unlocked.has('pkg_hybrid_3d') ? 0.165 : 0.14);
  const cpuPower =
    cpuThreads *
    specs.cpuMaxClockGhz *
    cpuDieFactor *
    Math.sqrt(node.densityIndex) *
    latencyTax *
    cpuFrontendMult *
    cpuOooMult;
  const gpuRaw =
    design.igpuUnits *
    (specs.igpuClockMhz / 1000) *
    igpuDieFactor *
    Math.pow(node.densityIndex, 0.32) *
    gpuShaderMult *
    hybridTensorSynergyMult;

  // Upscaler eases bandwidth pressure slightly
  const effBwOpenWorld = specs.effectiveBandwidthGbs * (1 + upscaler.bandwidthReliefPct / 100);

  // ------------------------------------------------------------------
  // 1. OFFICE / WEB / VIDEO PLAYBACK
  // ------------------------------------------------------------------
  const officeDecodeBonus = media.av1Decode ? 1.22 : media.id === 'modern_hevc' ? 1.1 : 0.88;
  const officeRaw = (cpuPower * 3.1 + specs.l3CacheMb * 0.32) * officeDecodeBonus * (design.category === 'dGPU' ? 0.65 : 1);
  const officeScore = Math.round(clamp(officeRaw * 1.45, 18, 100));
  const officeWatts = Number(clamp(specs.sustainedWatts * 0.22 + (media.av1Decode ? -1.4 : 1.6), 3.5, 28).toFixed(1));
  const officeBottlenecks = buildBottlenecks({
    media_decode: {
      weight: media.av1Decode ? 4 : media.id === 'basic_h264' ? 42 : 18,
      explanation: media.av1Decode
        ? 'Dedicated AV1 silicon handles high-bitrate video effortlessly.'
        : 'Missing AV1 decode shifts 4K streaming onto CPU cores, draining battery.',
    },
    cpu_bound: {
      weight: Math.max(8, 55 - cpuPower * 1.2),
      explanation: 'Single-thread responsiveness and hybrid P+E core count govern snappy multitasking.',
    },
    power_limit: {
      weight: design.tdpWatts < 15 ? 24 : 8,
      explanation: 'Low Target TDP ceiling trades burst speed for longer idle battery runtime.',
    },
  });
  const officeResult: WorkloadResult = {
    id: 'office',
    label: 'Office / Web / Video',
    subtitle: 'Efficiency, media engine & battery life',
    avgFps: 60,
    onePercentLowFps: media.av1Decode ? 60 : 54,
    frameTimeMs: 16.7,
    score: officeScore,
    metricUnit: 'Score',
    metricValue: officeScore,
    wattsUsed: officeWatts,
    cpuWatts: Number((officeWatts * 0.62).toFixed(1)),
    igpuWatts: Number((officeWatts * 0.18).toFixed(1)),
    cpuUtilPct: Math.round(clamp(48 + (media.av1Decode ? -14 : 18), 18, 92)),
    igpuUtilPct: 16,
    cacheUtilPct: 44,
    ioUtilPct: media.av1Decode ? 76 : 42,
    tempC: Math.round(clamp(design.ambientTempC + officeWatts * 1.15, 28, 72)),
    umaRequiredGb: 0.5,
    umaAllocatedGb: design.umaAllocationGb,
    umaOverflowGb: 0,
    ...officeBottlenecks,
    thermalCurve: generateThermalCurve(design, specs, officeWatts),
    verdict: media.av1Decode
      ? `Cool, quiet office performer with ${specs.batteryLifeHours || 'AC'}h battery runtime.`
      : 'Handles everyday tabs, but software video decode hurts efficiency.',
  };

  // ------------------------------------------------------------------
  // 2. ESPORTS 1080P LOW/MED (CPU + Cache + Baseline iGPU)
  // ------------------------------------------------------------------
  const espBwDemand = gpuRaw * 2.15;
  const espBwRatio = clamp(specs.effectiveBandwidthGbs / Math.max(12, espBwDemand), 0.36, 1.35);
  const espCpuLimit = (cpuPower * 7.8 + specs.l3CacheMb * 0.72) * vCacheGamingBoost;
  const espGpuLimit = gpuRaw * 4.9 * Math.pow(Math.min(1.05, espBwRatio), 0.72) * (1 + vCacheStacks * 0.08);
  const espThrottleMult = 1 - specs.throttlePct / 145;
  const espBaseFps = Math.min(espCpuLimit, espGpuLimit * 1.12) * driverPerfFactor * espThrottleMult;
  const espAvgFps = Math.round(clamp(espBaseFps, 12, 360));
  const espOnePct = Math.round(
    clamp(
      espAvgFps *
        (0.64 + Math.min(0.22, specs.l3CacheMb / 210)) *
        driverOnePctPenalty *
        (design.channelMode === 'single' ? 0.8 : 1),
      7,
      espAvgFps,
    ),
  );
  const espWatts = Number(clamp(specs.sustainedWatts * 0.84, 6, specs.sustainedWatts).toFixed(1));
  const espBottlenecks = buildBottlenecks({
    memory_bw: {
      weight: Math.max(0, (1.08 - espBwRatio) * 95),
      explanation:
        design.channelMode === 'single'
          ? 'Single-channel RAM cuts esports texture streaming bandwidth in half.'
          : 'Memory throughput is holding back shader utilization in fast teamfights.',
    },
    cpu_bound: {
      weight: Math.max(8, (espGpuLimit / Math.max(1, espCpuLimit)) * 34),
      explanation: 'High-FPS esports rely heavily on single-core clocks and L3 cache hit rate.',
    },
    thermal: {
      weight: specs.throttlePct * 1.65,
      explanation: 'Cooling saturation forces downclocks, dragging down sustained frame rates.',
    },
    driver_overhead: {
      weight: Math.max(0, (1 - driver) * 65),
      explanation: 'Uncompiled shaders & young drivers create microstutter spikes (poor 1% lows).',
    },
    gpu_bound: {
      weight: Math.max(10, (espCpuLimit / Math.max(1, espGpuLimit)) * 28),
      explanation: 'Compute units/EUs are running near saturation at 1080p.',
    },
  });
  const esportsResult: WorkloadResult = {
    id: 'esports',
    label: 'Esports 1080p',
    subtitle: 'CPU clocks, L3 cache & baseline iGPU',
    avgFps: espAvgFps,
    onePercentLowFps: espOnePct,
    frameTimeMs: Number((1000 / Math.max(1, espAvgFps)).toFixed(1)),
    score: Math.round(clamp((espAvgFps / Math.max(30, era.baselineEsportsFps)) * 75, 10, 100)),
    metricUnit: 'FPS',
    metricValue: espAvgFps,
    wattsUsed: espWatts,
    cpuWatts: Number((espWatts * clamp(0.55 - design.smartShiftBias / 160, 0.25, 0.72)).toFixed(1)),
    igpuWatts: Number((espWatts * clamp(0.45 + design.smartShiftBias / 160, 0.28, 0.75)).toFixed(1)),
    cpuUtilPct: Math.round(clamp(78 * (espGpuLimit / Math.max(1, espCpuLimit)), 36, 98)),
    igpuUtilPct: Math.round(clamp(82 * Math.min(1, espBwRatio), 32, 99)),
    cacheUtilPct: Math.round(clamp(84, 40, 96)),
    ioUtilPct: Math.round(clamp(88 / Math.max(0.5, espBwRatio), 35, 99)),
    tempC: Math.round(clamp(specs.peakTempC * 0.94, design.ambientTempC + 10, 100)),
    umaRequiredGb: 2.0,
    umaAllocatedGb: design.umaAllocationGb,
    umaOverflowGb: Math.max(0, Number((2.0 - design.umaAllocationGb).toFixed(1))),
    ...espBottlenecks,
    thermalCurve: generateThermalCurve(design, specs, espWatts),
    verdict:
      espAvgFps >= era.baselineEsportsFps && espOnePct >= era.baselineEsportsFps * 0.62
        ? 'Fluid competitive frame pacing.'
        : design.channelMode === 'single'
        ? 'Playable averages, but single-channel RAM cripples frame pacing.'
        : 'Drops below target refresh rate during heavy smoke/ability fights.',
  };

  // ------------------------------------------------------------------
  // 3. HEAVY OPEN-WORLD 3D (EXPOSES BW STARVATION & UMA OVERFLOW!)
  // ------------------------------------------------------------------
  const owUmaRequiredGb = design.segment === 'discrete_gpu' ? 6.5 : 3.8;
  const owUmaOverflowGb = Math.max(0, Number((owUmaRequiredGb - design.umaAllocationGb).toFixed(1)));
  const owUmaPenalty = owUmaOverflowGb > 0 ? clamp(1 - owUmaOverflowGb * 0.19, 0.34, 1) : 1.0;

  // Heavy bandwidth appetite
  const owBwDemand = gpuRaw * 4.9;
  const owBwRatio = clamp(effBwOpenWorld / Math.max(14, owBwDemand), 0.25, 1.25);
  // Single-channel explicitly hammers iGPU bandwidth scaling
  const singleChPenalty = design.category !== 'dGPU' && design.channelMode === 'single' ? 0.56 : 1.0;
  const owGpuCore = gpuRaw * 2.95 * Math.pow(Math.min(1.02, owBwRatio), 0.85) * singleChPenalty;
  const owAvgRaw =
    owGpuCore *
    gpuRtMult *
    upscaler.fpsBoostOpenWorld *
    owUmaPenalty *
    driverPerfFactor *
    (1 - specs.throttlePct / 135);
  const owAvgFps = Math.round(clamp(owAvgRaw, 6, 220));
  const owOnePct = Math.round(
    clamp(
      owAvgFps *
        (0.66 - (owUmaOverflowGb > 0 ? 0.24 : 0) - (design.channelMode === 'single' ? 0.12 : 0)) *
        driverOnePctPenalty,
      3,
      owAvgFps,
    ),
  );
  const owWatts = Number(clamp(specs.sustainedWatts * 0.98, 8, specs.sustainedWatts).toFixed(1));
  const owBottlenecks = buildBottlenecks({
    memory_bw: {
      weight:
        (1.18 - Math.min(1.1, owBwRatio)) * 120 +
        (design.category !== 'dGPU' && design.channelMode === 'single' ? 52 : 0),
      explanation:
        design.category !== 'dGPU' && design.channelMode === 'single'
          ? 'Single-channel system RAM starves the iGPU (~44% FPS loss). Switch to Dual-Channel or LPDDR5X.'
          : 'Large open-world textures saturate peak memory bandwidth; raise MT/s, channels, or SLC cache.',
    },
    uma_overflow: {
      weight: owUmaOverflowGb > 0 ? owUmaOverflowGb * 34 : 0,
      explanation: `Game assets need ~${owUmaRequiredGb} GB VRAM, overflowing the ${design.umaAllocationGb} GB UMA pool and causing heavy traversal hitching.`,
    },
    thermal: {
      weight: specs.throttlePct * 1.9,
      explanation: `Sustained ${owWatts}W load hits cooler limits (${specs.peakTempC}°C), throttling shader clocks.`,
    },
    driver_overhead: {
      weight: Math.max(0, (1 - driver) * 58),
      explanation: 'Early drivers trigger shader compilation stutters when entering new biomes.',
    },
    power_limit: {
      weight: design.tdpWatts < 22 && design.segment !== 'budget_office' ? 28 : 10,
      explanation: 'Tight Target TDP forces conservative shader voltages.',
    },
    gpu_bound: {
      weight: owBwRatio > 0.9 && owUmaOverflowGb === 0 ? 45 : 14,
      explanation: 'Shaders are well-fed and operating near theoretical ALU peak.',
    },
  });
  const openWorldResult: WorkloadResult = {
    id: 'open_world',
    label: 'Heavy Open-World 3D',
    subtitle: 'Memory bandwidth, UMA VRAM & thermals',
    avgFps: owAvgFps,
    onePercentLowFps: owOnePct,
    frameTimeMs: Number((1000 / Math.max(1, owAvgFps)).toFixed(1)),
    score: Math.round(clamp((owAvgFps / Math.max(20, era.baselineOpenWorldFps)) * 75, 8, 100)),
    metricUnit: 'FPS',
    metricValue: owAvgFps,
    wattsUsed: owWatts,
    cpuWatts: Number((owWatts * clamp(0.32 - design.smartShiftBias / 180, 0.16, 0.5)).toFixed(1)),
    igpuWatts: Number((owWatts * clamp(0.68 + design.smartShiftBias / 180, 0.5, 0.84)).toFixed(1)),
    cpuUtilPct: Math.round(clamp(54, 24, 92)),
    igpuUtilPct: Math.round(clamp(96 * Math.min(1, owBwRatio * 1.05), 35, 99)),
    cacheUtilPct: Math.round(clamp(94, 52, 99)),
    ioUtilPct: Math.round(clamp(98 / Math.max(0.45, owBwRatio), 40, 100)),
    tempC: Math.round(specs.peakTempC),
    umaRequiredGb: owUmaRequiredGb,
    umaAllocatedGb: design.umaAllocationGb,
    umaOverflowGb: owUmaOverflowGb,
    ...owBottlenecks,
    thermalCurve: generateThermalCurve(design, specs, owWatts),
    verdict:
      owUmaOverflowGb > 0
        ? `UMA overflow (${owUmaOverflowGb} GB short) causes severe stuttering.`
        : design.category !== 'dGPU' && design.channelMode === 'single'
        ? 'Memory bandwidth starved — upgrading to Dual-Channel nearly doubles playability.'
        : owAvgFps >= era.baselineOpenWorldFps
        ? 'Clears era 1080p open-world expectations cleanly.'
        : 'Struggles in demanding 3D scenes; add EUs, bandwidth, or upscaling.',
  };

  // ------------------------------------------------------------------
  // 4. AI / UPSCALING / COMPUTE
  // ------------------------------------------------------------------
  const aiWatts = Number(clamp(specs.sustainedWatts * 0.9, 6, specs.sustainedWatts).toFixed(1));
  const aiScore = Math.round(clamp((specs.aiTops / Math.max(8, era.expectsAiTops * 1.4)) * 82, 8, 100));
  const aiBottlenecks = buildBottlenecks({
    memory_bw: {
      weight: Math.max(8, (140 - specs.effectiveBandwidthGbs) * 0.45),
      explanation: 'Local LLM and diffusion models are heavily constrained by RAM transfer speed.',
    },
    power_limit: {
      weight: design.tdpWatts < 30 ? 32 : 12,
      explanation: 'Sustained wattage bounds peak tensor matrix throughput.',
    },
    gpu_bound: {
      weight: design.rtAiBlockLevel === 0 ? 52 : 20,
      explanation: design.rtAiBlockLevel === 0
        ? 'No dedicated matrix/RT blocks — workloads fall back to general shaders.'
        : 'Tensor blocks running steadily at target clocks.',
    },
    thermal: {
      weight: specs.throttlePct * 1.2,
      explanation: 'Extended compute bursts trigger thermal downclocking.',
    },
  });
  const aiResult: WorkloadResult = {
    id: 'ai_compute',
    label: 'AI / Upscaling / Compute',
    subtitle: 'Matrix blocks, bus width & power limits',
    avgFps: Math.round(specs.aiTops),
    onePercentLowFps: Math.round(specs.aiTops * 0.88),
    frameTimeMs: Number((1000 / Math.max(1, specs.aiTops)).toFixed(1)),
    score: aiScore,
    metricUnit: 'TOPS',
    metricValue: specs.aiTops,
    wattsUsed: aiWatts,
    cpuWatts: Number((aiWatts * 0.25).toFixed(1)),
    igpuWatts: Number((aiWatts * 0.52).toFixed(1)),
    cpuUtilPct: 42,
    igpuUtilPct: Math.round(clamp(76, 30, 99)),
    cacheUtilPct: 86,
    ioUtilPct: Math.round(clamp(82, 35, 99)),
    tempC: Math.round(clamp(specs.peakTempC * 0.96, design.ambientTempC + 10, 100)),
    umaRequiredGb: 4.0,
    umaAllocatedGb: design.umaAllocationGb,
    umaOverflowGb: Math.max(0, Number((4.0 - design.umaAllocationGb).toFixed(1))),
    ...aiBottlenecks,
    thermalCurve: generateThermalCurve(design, specs, aiWatts),
    verdict:
      specs.aiTops >= era.expectsAiTops
        ? 'Meets modern AI acceleration and upscaling requirements.'
        : 'Modest matrix throughput — allocate RT/AI blocks or wider memory.',
  };

  // ------------------------------------------------------------------
  // OVERALL RATING, HONESTY PENALTY & REVIEWER VERDICT
  // ------------------------------------------------------------------
  const seg = SEGMENT_META[design.segment];
  const batteryScore =
    seg.batteryWeight === 0
      ? 100
      : clamp((specs.batteryLifeHours / era.baselineBatteryHours) * 84, 15, 100);
  const priceScore = clamp((seg.targetPrice / Math.max(40, design.msrpUsd)) * 78, 22, 100);

  let rawRating =
    officeResult.score * seg.officeWeight +
    esportsResult.score * seg.esportsWeight +
    openWorldResult.score * seg.openWorldWeight +
    aiResult.score * seg.aiWeight;
  rawRating = rawRating * 0.72 + batteryScore * seg.batteryWeight * 0.28 + priceScore * 0.16;

  // Era penalties for missing expected hardware features
  if (era.expectsAv1 && !specs.av1Decode && design.segment !== 'discrete_gpu') rawRating -= 10;
  if (era.expectsUpscaling && design.upscalingTier === 'none') rawRating -= 8;
  if (design.category === 'dGPU' && design.memoryType === 'DDR4') rawRating -= 14;
  if (openWorldResult.umaOverflowGb > 0 && design.segment !== 'budget_office') {
    rawRating -= Math.min(12, Math.round(openWorldResult.umaOverflowGb * 4.5));
  }
  if (specs.grossMarginUsd < 0) rawRating -= 8;

  // Marketing lie & Budget Rebrand Trap detection
  let honestyPenalty = 0;
  if (design.marketingClaim === 'overhyped_8k' && openWorldResult.avgFps < 55) {
    honestyPenalty = 24;
  } else if (design.marketingClaim === 'optimistic' && openWorldResult.avgFps < 32 && design.segment !== 'budget_office') {
    honestyPenalty = 9;
  }
  if (design.isBudgetRebrand) {
    honestyPenalty += 18;
  }
  if (specs.crashRiskPct >= 18) {
    rawRating -= Math.round((specs.crashRiskPct - 15) * 0.45);
  }

  // Obsolescence & Software Target checks based on current era year
  const obsolescenceNotes: string[] = [];
  let rawObsPenalty = 0;
  if (eraYear >= 2020) {
    if (!unlocked.has('cpu_frontend_bp')) {
      rawObsPenalty += 4;
      obsolescenceNotes.push('Legacy branch predictor trails 2020+ OS & browser responsiveness.');
    }
    if (!unlocked.has('gpu_async_cmd')) {
      rawObsPenalty += 5;
      obsolescenceNotes.push('Missing Async Compute increases DX12/Vulkan shader compile stutter.');
    }
  }
  if (eraYear >= 2022) {
    if (!unlocked.has('cpu_hetero_pe') && (design.segment === 'thin_light' || design.segment === 'handheld_soc' || design.segment === 'budget_office')) {
      rawObsPenalty += 4;
      obsolescenceNotes.push('Missing P+E Heterogeneous Scheduling holds back modern laptop battery efficiency.');
    }
    if (!unlocked.has('gpu_rt_bvh') && (design.segment === 'discrete_gpu' || design.segment === 'desktop_apu' || design.segment === 'workstation')) {
      rawObsPenalty += 5;
      obsolescenceNotes.push('Missing hardware BVH ray-tracing units penalizes modern 3D rendering.');
    }
  }
  if (eraYear >= 2024) {
    if (!unlocked.has('gpu_matrix_tensor')) {
      rawObsPenalty += 6;
      obsolescenceNotes.push('No Matrix/Tensor engines — fails 2024+ neural upscaling & local AI expectations.');
    }
    if (!unlocked.has('mem_pcie_cxl') && (design.segment === 'workstation' || design.segment === 'discrete_gpu')) {
      rawObsPenalty += 4;
      obsolescenceNotes.push('Legacy host interconnect bottlenecks workstation & AI accelerators.');
    }
    if (design.processNodeId === '28nm' || design.processNodeId === '14nm') {
      rawObsPenalty += 8;
      obsolescenceNotes.push(`Legacy ${node.label} suffers severe efficiency obsolescence in ${eraYear}.`);
    }
  }
  const obsolescencePenalty = clamp(rawObsPenalty, 0, 28);

  const overallRating = Math.round(clamp(rawRating - honestyPenalty * 0.65 - obsolescencePenalty * 0.72, 8, 99));

  const reviewerGrade: BenchmarkSuiteResult['reviewerGrade'] =
    overallRating >= 88 ? 'S' : overallRating >= 78 ? 'A' : overallRating >= 66 ? 'B' : overallRating >= 52 ? 'C' : overallRating >= 38 ? 'D' : 'F';

  let reviewerHeadline = `${design.name}: Solid Engineering Effort`;
  let reviewerQuote = 'Respectable balance between die cost, thermals, and real-world frame times.';
  let forumMeme = `"${design.name} is honestly fine if you don't pay scalp pricing."`;

  if (design.isBudgetRebrand) {
    reviewerHeadline = `Teardown Catches ${design.name} Recycling Old Silicon`;
    reviewerQuote = `Marketing slapped a new badge on an older die. Enthusiasts immediately spotted the rebrand in die-shot teardowns.`;
    forumMeme = `"New box, same silicon, bold strategy."`;
  } else if (honestyPenalty >= 20) {
    reviewerHeadline = `Reviewers Roast ${design.name}'s "8K Ready" Claim`;
    reviewerQuote = `Slide decks promised 8K gaming, yet it averages ${owAvgFps} FPS at 1080p open-world. Trust takes a serious hit.`;
    forumMeme = `"8K at 4 frames per minute — basically a high-res PowerPoint GPU."`;
  } else if (specs.crashRiskPct >= 20) {
    reviewerHeadline = `${design.name} Fails Stability Torture Tests (${specs.crashRiskPct}% Crash Risk)`;
    reviewerQuote = `Aggressive voltage/boost curve causes WHEA errors under sustained load. Back off the undervolt or raise binning.`;
    forumMeme = `"Unstable at stock settings? Bold overclocking from the factory."`;
  } else if (design.category !== 'dGPU' && design.channelMode === 'single') {
    reviewerHeadline = `${design.name} Choked by Single-Channel RAM`;
    reviewerQuote = `Silicon looks capable on paper, but a 64-bit single-channel bus leaves nearly half the iGPU idle (${owAvgFps} FPS).`;
    forumMeme = `"OEMs shipping ${design.name} with one stick of RAM deserves a prison sentence."`;
  } else if (openWorldResult.umaOverflowGb > 0) {
    reviewerHeadline = `${design.name} Stutters Under ${design.umaAllocationGb} GB UMA Cap`;
    reviewerQuote = `1% lows cratered to ${owOnePct} FPS because the framebuffer ran dry. Bump UMA reservation immediately.`;
    forumMeme = `"When the game asks for 4GB VRAM and your APU nervously hides behind ${design.umaAllocationGb}GB."`;
  } else if (specs.throttlePct >= 22) {
    reviewerHeadline = `${design.name} Runs Hot & Loud Under ${COOLER_TIERS[design.coolerTier].label}`;
    reviewerQuote = `Peak ${specs.peakTempC}°C forces ${specs.throttlePct}% thermal throttling. Pair a better cooler or trim Target TDP.`;
    forumMeme = `"Cooler screams like a miniature jet engine trying to hold boost clocks."`;
  } else if (driver < 0.55) {
    reviewerHeadline = `${design.name} Has Great Hardware, Rough Day-1 Drivers`;
    reviewerQuote = `Strong ${owAvgFps} FPS average, marred by ${owOnePct} FPS 1% lows. Expect big gains after patch cycles.`;
    forumMeme = `"FineWine™ edition — buy it now, enjoy playable frame times next quarter."`;
  } else if (overallRating >= 85) {
    reviewerHeadline = `${design.name} Sets a New Efficiency Benchmark`;
    reviewerQuote = `Smart floorplan sizing, clean ${specs.effectiveBandwidthGbs} GB/s memory feed, and strong 1% lows earn an Editor's Choice.`;
    forumMeme = `"Finally an APU that makes budget discrete cards sweat."`;
  }

  return {
    specs,
    workloads: {
      office: officeResult,
      esports: esportsResult,
      open_world: openWorldResult,
      ai_compute: aiResult,
    },
    overallRating,
    reviewerGrade,
    reviewerHeadline,
    reviewerQuote,
    honestyPenalty,
    obsolescencePenalty,
    obsolescenceNotes,
    forumMeme,
  };
}

export function evaluateContract(
  contract: OemContract,
  design: ChipDesign,
  bench: BenchmarkSuiteResult,
): { passed: boolean; checks: { label: string; required: string; actual: string; ok: boolean }[] } {
  const r = contract.requirements;
  const checks: { label: string; required: string; actual: string; ok: boolean }[] = [];

  if (r.category) {
    checks.push({
      label: 'Chip Type',
      required: r.category.join(' / '),
      actual: design.category,
      ok: r.category.includes(design.category),
    });
  }
  if (r.maxTdpWatts !== undefined) {
    checks.push({
      label: 'Target TDP',
      required: `≤ ${r.maxTdpWatts}W`,
      actual: `${design.tdpWatts}W`,
      ok: design.tdpWatts <= r.maxTdpWatts,
    });
  }
  if (r.minBatteryHours !== undefined) {
    checks.push({
      label: 'Battery Life',
      required: `≥ ${r.minBatteryHours}h`,
      actual: `${bench.specs.batteryLifeHours}h`,
      ok: bench.specs.batteryLifeHours >= r.minBatteryHours,
    });
  }
  if (r.maxBomUsd !== undefined) {
    checks.push({
      label: 'Total BOM Cost',
      required: `≤ $${r.maxBomUsd}`,
      actual: `$${bench.specs.bomCostUsd.toFixed(0)}`,
      ok: bench.specs.bomCostUsd <= r.maxBomUsd,
    });
  }
  if (r.requireAv1Decode) {
    checks.push({
      label: 'AV1 Hardware Decode',
      required: 'Required',
      actual: bench.specs.av1Decode ? 'Included' : 'Missing',
      ok: bench.specs.av1Decode,
    });
  }
  if (r.minEsportsFps !== undefined) {
    checks.push({
      label: 'Esports 1080p',
      required: `≥ ${r.minEsportsFps} FPS`,
      actual: `${bench.workloads.esports.avgFps} FPS`,
      ok: bench.workloads.esports.avgFps >= r.minEsportsFps,
    });
  }
  if (r.minOpenWorldFps !== undefined) {
    checks.push({
      label: 'Open-World 3D',
      required: `≥ ${r.minOpenWorldFps} FPS`,
      actual: `${bench.workloads.open_world.avgFps} FPS`,
      ok: bench.workloads.open_world.avgFps >= r.minOpenWorldFps,
    });
  }
  if (r.minAiTops !== undefined) {
    checks.push({
      label: 'AI / Matrix TOPS',
      required: `≥ ${r.minAiTops} TOPS`,
      actual: `${bench.specs.aiTops} TOPS`,
      ok: bench.specs.aiTops >= r.minAiTops,
    });
  }
  if (r.maxNoiseDba !== undefined) {
    checks.push({
      label: 'Fan Acoustics',
      required: `≤ ${r.maxNoiseDba} dBA`,
      actual: `${bench.specs.fanNoiseDba} dBA`,
      ok: bench.specs.fanNoiseDba <= r.maxNoiseDba,
    });
  }

  return {
    passed: checks.every((c) => c.ok),
    checks,
  };
}

export const SANDBOX_CASH_M = 999999;
export const SANDBOX_RD_POINTS = 9999;

export function createInitialSaveState(
  options: { sandboxMode?: boolean; everythingMode?: boolean } = {},
): SaveState {
  const isEverything = Boolean(options.everythingMode);
  const isSandbox = Boolean(options.sandboxMode || isEverything);
  const unlockedTechIds = isEverything ? TECH_TREE.map((t) => t.id) : [];
  const mods: MarketModifiers = {
    dramPriceMultiplier: 1.0,
    waferPriceMultiplier: 1.0,
    unlockedTechIds,
  };
  const starterIds = ['sku_starter_apu', 'sku_starter_thin', 'sku_starter_dgpu'];
  const starterDesigns = isEverything
    ? INITIAL_DESIGNS
    : starterIds
        .map((id) => INITIAL_DESIGNS.find((d) => d.id === id))
        .filter((d): d is ChipDesign => Boolean(d));

  const launchedSkus: LaunchedSku[] = starterDesigns.map((design, idx) => {
    const bench = runBenchmarkSuite(design, 2018, mods);
    const units = isEverything ? 420 + (idx % 4) * 90 : idx === 0 ? 420 : idx === 1 ? 280 : 190;
    return {
      skuId: design.id,
      design: { ...design },
      launchedYear: 2018,
      launchedQuarter: 1,
      driverPatchesReleased: idx === 0 || isEverything ? 1 : 0,
      shaderCacheOptimized: isEverything,
      unitsSoldTotal: units,
      lastQuarterUnits: units,
      lastQuarterRevenueM: Number(((units * design.msrpUsd) / 1000).toFixed(1)),
      lastQuarterProfitM: Number(((units * Math.max(8, bench.specs.grossMarginUsd)) / 1000).toFixed(1)),
      reviewScore: bench.overallRating,
      reviewHeadline: bench.reviewerHeadline,
      active: true,
      contractIdsWon: [],
      tapeOutStatus: 'clean',
      respinCostM: 0,
    };
  });

  const starterApu = INITIAL_DESIGNS.find((d) => d.id === 'sku_starter_apu') ?? INITIAL_DESIGNS[0];

  const starterPost: CommunityPost = {
    id: 'post_boot',
    source: 'TechPress',
    author: 'SiliconBench Weekly',
    headline: isEverything
      ? 'Everything Mode Activated — All 24 R&D Technologies Online'
      : 'Kestrel 440G Dual-Channel APU Shows Promise',
    body: isEverything
      ? 'All 6 R&D tracks, 3nm GAA/High-NA lithography, HBM2E interposers, neural upscaling, and every reference CPU/GPU preset are ready to customize.'
      : 'DieWorks enters the market with competent 14nm silicon. Enthusiasts warn not to choke the Vesper 15U with single-channel RAM.',
    sentiment: isEverything ? 'positive' : 'mixed',
    year: 2018,
    quarter: 1,
  };

  return {
    version: 1,
    sandboxMode: isSandbox,
    everythingMode: isEverything,
    companyName: 'DieWorks Labs',
    year: 2018,
    quarter: 1,
    cashM: isSandbox ? SANDBOX_CASH_M : 145,
    rdPoints: isSandbox ? SANDBOX_RD_POINTS : 26,
    reputation: isEverything ? 100 : 58,
    dramPriceMultiplier: 1.0,
    waferPriceMultiplier: 1.0,
    demandBoostSegment: null,
    demandBoostQuarters: 0,
    unlockedTechIds,
    activeDraft: {
      ...starterApu,
      id: 'draft_new',
      name: isEverything ? 'Apex 9900X' : 'Kestrel 560G',
      seriesName: isEverything ? 'Apex' : 'Kestrel',
      skuNumber: isEverything ? '9900X' : '560G',
      processNodeId: isEverything ? '3nm' : starterApu.processNodeId,
      memoryType: isEverything ? 'HBM2E' : starterApu.memoryType,
      memoryMtps: isEverything ? MEMORY_SPECS.HBM2E.defaultMtps : starterApu.memoryMtps,
      channelMode: isEverything ? 'on_package_hbm' : starterApu.channelMode,
      upscalingTier: isEverything ? 'neural_ai' : starterApu.upscalingTier,
      mediaEngine: isEverything ? 'creator_dual_av1' : starterApu.mediaEngine,
      driverMaturity: isEverything ? 0.95 : starterApu.driverMaturity,
    },
    launchedSkus,
    prebuiltSystems: [],
    contracts: INITIAL_CONTRACTS.map((c) => ({ ...c })),
    rivals: INITIAL_RIVALS.map((r) => ({ ...r })),
    newsFeed: [
      {
        id: 'news_init',
        year: 2018,
        quarter: 1,
        title: isEverything ? 'Full Silicon Lab Unlocked' : 'Foundry Allocation Open for 2018',
        body: isEverything
          ? 'Every process node, memory standard, packaging bridge, upscaler, and R&D breakthrough is unlocked with infinite resources.'
          : '14nm FinFET wafers remain steady while DDR4 dual-channel kits offer the best FPS-per-dollar for integrated graphics.',
        impactLabel: isEverything ? 'Everything Mode' : 'Baseline Market',
      },
    ],
    communityFeed: [starterPost],
    quarterHistory: [
      {
        label: '2018 Q1',
        revenueM: Number(launchedSkus.reduce((s, k) => s + k.lastQuarterRevenueM, 0).toFixed(1)),
        profitM: Number(launchedSkus.reduce((s, k) => s + k.lastQuarterProfitM, 0).toFixed(1)),
        cashM: isSandbox ? SANDBOX_CASH_M : 145,
      },
    ],
    endOutcome: null,
  };
}

export function unlockEverything(state: SaveState): SaveState {
  const allTechIds = TECH_TREE.map((t) => t.id);
  const existingIds = new Set(state.launchedSkus.map((s) => s.skuId));
  const mods: MarketModifiers = {
    dramPriceMultiplier: state.dramPriceMultiplier,
    waferPriceMultiplier: state.waferPriceMultiplier,
    unlockedTechIds: allTechIds,
  };
  const missingSkus: LaunchedSku[] = INITIAL_DESIGNS.filter((d) => !existingIds.has(d.id)).map(
    (design) => {
      const bench = runBenchmarkSuite(design, state.year, mods);
      return {
        skuId: design.id,
        design: { ...design },
        launchedYear: state.year,
        launchedQuarter: state.quarter,
        driverPatchesReleased: 1,
        shaderCacheOptimized: true,
        unitsSoldTotal: 0,
        lastQuarterUnits: 0,
        lastQuarterRevenueM: 0,
        lastQuarterProfitM: 0,
        reviewScore: bench.overallRating,
        reviewHeadline: bench.reviewerHeadline,
        active: true,
        contractIdsWon: [],
        tapeOutStatus: 'clean',
        respinCostM: 0,
      };
    },
  );

  return {
    ...state,
    sandboxMode: true,
    everythingMode: true,
    cashM: SANDBOX_CASH_M,
    rdPoints: SANDBOX_RD_POINTS,
    reputation: 100,
    unlockedTechIds: allTechIds,
    launchedSkus: [...state.launchedSkus, ...missingSkus],
    communityFeed: [
      {
        id: `post_everything_${Date.now()}`,
        source: 'OEM Memo' as const,
        author: 'Lab Director',
        headline: 'Everything Mode Enabled — Full Tech Tree & Fleet Unlocked',
        body: 'All 24 R&D nodes, leading-edge process nodes, memory standards, and reference presets are now available.',
        sentiment: 'positive' as const,
        year: state.year,
        quarter: state.quarter,
      },
      ...state.communityFeed,
    ].slice(0, 14),
  };
}

export function rollWaferBatch(design: ChipDesign): ChipDesign {
  const r = Math.random();
  let binningTier: BinningTier = 'mainstream';
  if (r < 0.28) binningTier = 'budget';
  else if (r > 0.8) binningTier = 'golden';
  return {
    ...design,
    binningTier,
    waferLotId: Math.floor(100 + Math.random() * 899),
  };
}

export interface BundlePreviewInput {
  formFactor: SystemBundleForm;
  cpuSkuId: string;
  gpuSkuId?: string;
  ramGb: number;
  msrpUsd: number;
}

export function previewSystemBundle(state: SaveState, input: BundlePreviewInput) {
  const form = SYSTEM_FORMS[input.formFactor];
  const cpuSku = state.launchedSkus.find((s) => s.skuId === input.cpuSkuId);
  const gpuSku = input.gpuSkuId ? state.launchedSkus.find((s) => s.skuId === input.gpuSkuId) : undefined;
  const mods: MarketModifiers = {
    dramPriceMultiplier: state.dramPriceMultiplier,
    waferPriceMultiplier: state.waferPriceMultiplier,
    unlockedTechIds: state.unlockedTechIds,
  };
  if (!cpuSku) {
    return null;
  }
  const cpuBench = runBenchmarkSuite(cpuSku.design, state.year, mods);
  const gpuBench = gpuSku ? runBenchmarkSuite(gpuSku.design, state.year, mods) : null;
  const ramCostUsd = Math.round(input.ramGb * 2.8 * state.dramPriceMultiplier);
  const bomCostUsd = Math.round(
    form.baseChassisUsd + cpuBench.specs.bomCostUsd + (gpuBench ? gpuBench.specs.bomCostUsd : 0) + ramCostUsd,
  );
  const totalWatts = Math.round(
    cpuBench.specs.estimatedPackageWatts + (gpuBench ? gpuBench.specs.estimatedPackageWatts : 0) + 14,
  );
  const estOpenWorldFps = Math.round(
    gpuBench
      ? gpuBench.workloads.open_world.avgFps * (0.78 + Math.min(0.28, cpuBench.workloads.esports.avgFps / 420))
      : cpuBench.workloads.open_world.avgFps,
  );
  const estBatteryHours =
    form.batteryWh === 0
      ? 0
      : Number(
          clamp(
            form.batteryWh / Math.max(4.5, (totalWatts * 0.14) + (gpuBench ? 4.2 : 1.5)),
            2.2,
            18,
          ).toFixed(1),
        );
  const thermalWarning =
    totalWatts > form.maxWatts
      ? `Total draw (${totalWatts}W) exceeds ${form.label} cooling/PSU limit (${form.maxWatts}W).`
      : null;
  const marginUsd = input.msrpUsd - bomCostUsd;
  return {
    form,
    cpuSku,
    gpuSku,
    bomCostUsd,
    marginUsd,
    totalWatts,
    estOpenWorldFps,
    estBatteryHours,
    thermalWarning,
  };
}

export function launchPrebuiltSystem(
  state: SaveState,
  input: BundlePreviewInput & { name: string },
): SaveState {
  const preview = previewSystemBundle(state, input);
  if (!preview) return state;
  const toolingCostM = 8;
  if (!state.sandboxMode && state.cashM < toolingCostM - 30) return state;

  const newSystem: PrebuiltSystem = {
    id: `sys_${state.year}_${state.quarter}_${Math.floor(Math.random() * 9999)}`,
    name: input.name.trim() || `${preview.cpuSku.design.name} ${preview.form.label}`,
    formFactor: input.formFactor,
    cpuSkuId: preview.cpuSku.skuId,
    gpuSkuId: preview.gpuSku?.skuId,
    ramGb: input.ramGb,
    msrpUsd: input.msrpUsd,
    bomCostUsd: preview.bomCostUsd,
    totalWatts: preview.totalWatts,
    estOpenWorldFps: preview.estOpenWorldFps,
    estBatteryHours: preview.estBatteryHours,
    unitsSoldTotal: 0,
    lastQuarterUnits: 0,
    lastQuarterProfitM: 0,
    launchedYear: state.year,
    launchedQuarter: state.quarter,
    active: true,
  };

  return {
    ...state,
    cashM: state.sandboxMode ? SANDBOX_CASH_M : Number((state.cashM - toolingCostM).toFixed(1)),
    prebuiltSystems: [newSystem, ...(state.prebuiltSystems ?? [])],
    communityFeed: [
      {
        id: `post_sys_${Date.now()}`,
        source: 'TechPress' as const,
        author: 'OEM System Lab',
        headline: `Launched Prebuilt System: ${newSystem.name}`,
        body: `Combines ${preview.cpuSku.design.name}${preview.gpuSku ? ` + ${preview.gpuSku.design.name}` : ''} at $${newSystem.msrpUsd} (${newSystem.estOpenWorldFps} FPS est.).`,
        sentiment: preview.thermalWarning || preview.marginUsd < 0 ? ('mixed' as const) : ('positive' as const),
        year: state.year,
        quarter: state.quarter,
      },
      ...state.communityFeed,
    ].slice(0, 14),
  };
}

export function togglePrebuiltActive(state: SaveState, systemId: string): SaveState {
  return {
    ...state,
    prebuiltSystems: (state.prebuiltSystems ?? []).map((s) =>
      s.id === systemId ? { ...s, active: !s.active } : s,
    ),
  };
}

export function launchSku(
  state: SaveState,
  designInput: ChipDesign,
  opts?: { tapeOutRoll?: number },
): SaveState {
  const mods: MarketModifiers = {
    dramPriceMultiplier: state.dramPriceMultiplier,
    waferPriceMultiplier: state.waferPriceMultiplier,
    unlockedTechIds: state.unlockedTechIds,
  };
  const unlockedDay1Bonus = state.unlockedTechIds.includes('gpu_async_cmd') ? 0.18 : 0;
  const design: ChipDesign = {
    ...designInput,
    id: `sku_${state.year}_${state.quarter}_${Math.floor(Math.random() * 9999)}`,
    driverMaturity: clamp(designInput.driverMaturity + unlockedDay1Bonus, 0.35, 0.98),
  };

  // Tape-out / masking fee proportional to die area & node (Budget Rebrand slashes 60% cost!)
  const node = getProcessNode(design.processNodeId);
  const rawTapeOutM = clamp((design.targetDieAreaMm2 / 140) * (10 + (28 - node.nm) * 0.55), 8, 42);
  const tapeOutCostM = Number((design.isBudgetRebrand ? rawTapeOutM * 0.4 : rawTapeOutM).toFixed(1));
  const bench = runBenchmarkSuite(design, state.year, mods);

  // Tape-out validation roll: errata patching rescues silicon flaws without a costly mask respin
  const roll = opts?.tapeOutRoll ?? Math.random() * 100;
  let tapeOutStatus: LaunchedSku['tapeOutStatus'] = 'clean';
  let respinCostM = 0;
  let errataNote: string | undefined;
  let finalReviewScore = bench.overallRating;
  let finalHeadline = bench.reviewerHeadline;

  if (roll < bench.specs.tapeOutRiskPct) {
    if (state.unlockedTechIds.includes('pwr_errata_ucode')) {
      tapeOutStatus = 'errata_patched';
      respinCostM = 0;
      errataNote = 'Errata rescued via microcode patch (~6% clock/score compromise, $0 respin fee).';
      finalReviewScore = clamp(Math.round(bench.overallRating * 0.94), 8, 99);
      finalHeadline = `${design.name} Ships With Microcode Errata Fix`;
    } else {
      tapeOutStatus = 'respin_delayed';
      respinCostM = Number((tapeOutCostM * 0.65).toFixed(1));
      errataNote = state.sandboxMode
        ? 'Silicon bug required a mask respin (waived in Sandbox Mode).'
        : `Silicon bug forced a mask respin (+$${respinCostM}M rework fee).`;
      finalReviewScore = clamp(bench.overallRating - 4, 8, 99);
      finalHeadline = `${design.name} Hit by Tape-Out Respin (+$${respinCostM}M)`;
    }
  }

  const newSku: LaunchedSku = {
    skuId: design.id,
    design,
    launchedYear: state.year,
    launchedQuarter: state.quarter,
    driverPatchesReleased: 0,
    shaderCacheOptimized: false,
    unitsSoldTotal: 0,
    lastQuarterUnits: 0,
    lastQuarterRevenueM: 0,
    lastQuarterProfitM: 0,
    reviewScore: finalReviewScore,
    reviewHeadline: finalHeadline,
    active: true,
    contractIdsWon: [],
    tapeOutStatus,
    respinCostM,
    errataNote,
  };

  const repDelta =
    bench.honestyPenalty > 0
      ? -Math.round(bench.honestyPenalty * 0.45)
      : tapeOutStatus === 'respin_delayed'
      ? -3
      : finalReviewScore >= 80
      ? 6
      : finalReviewScore >= 65
      ? 3
      : -2;

  const newPost: CommunityPost = {
    id: `post_${Date.now()}_${Math.random()}`,
    source: 'TechPress',
    author: bench.honestyPenalty > 0 ? 'FrameTime Watch' : 'SiliconBench Weekly',
    headline: finalHeadline,
    body: `${errataNote ? `${errataNote} ` : ''}${bench.reviewerQuote} Forum thread: ${bench.forumMeme}`,
    sentiment:
      tapeOutStatus === 'respin_delayed' || finalReviewScore < 50 || bench.honestyPenalty > 15
        ? 'negative'
        : finalReviewScore >= 74 && bench.honestyPenalty === 0
        ? 'positive'
        : 'mixed',
    year: state.year,
    quarter: state.quarter,
  };

  const totalLaunchCostM = tapeOutCostM + respinCostM;
  return {
    ...state,
    cashM: state.sandboxMode ? SANDBOX_CASH_M : Number((state.cashM - totalLaunchCostM).toFixed(1)),
    reputation: clamp(state.reputation + repDelta, 5, 100),
    launchedSkus: [newSku, ...state.launchedSkus],
    communityFeed: [newPost, ...state.communityFeed].slice(0, 14),
    activeDraft: {
      ...design,
      id: `draft_${Date.now()}`,
      name: `${design.name} Rev B`,
    },
  };
}

export function patchSkuDriver(
  state: SaveState,
  skuId: string,
  mode: 'driver' | 'shader_cache',
): SaveState {
  const costM = mode === 'shader_cache' ? 6 : 3.5;
  if (!state.sandboxMode && state.cashM < costM) return state;

  const mods: MarketModifiers = {
    dramPriceMultiplier: state.dramPriceMultiplier,
    waferPriceMultiplier: state.waferPriceMultiplier,
    unlockedTechIds: state.unlockedTechIds,
  };

  let patchedName = '';
  let deltaScore = 0;

  const updatedSkus = state.launchedSkus.map((sku) => {
    if (sku.skuId !== skuId) return sku;
    const boost = mode === 'shader_cache' ? 0.16 : 0.12;
    const nextMaturity = clamp(sku.design.driverMaturity + boost, 0.35, 1.0);
    const nextDesign = { ...sku.design, driverMaturity: Number(nextMaturity.toFixed(2)) };
    const bench = runBenchmarkSuite(nextDesign, state.year, mods);
    patchedName = sku.design.name;
    deltaScore = bench.overallRating - sku.reviewScore;
    return {
      ...sku,
      design: nextDesign,
      driverPatchesReleased: sku.driverPatchesReleased + 1,
      shaderCacheOptimized: sku.shaderCacheOptimized || mode === 'shader_cache',
      reviewScore: bench.overallRating,
      reviewHeadline: bench.reviewerHeadline,
    };
  });

  if (!patchedName) return state;

  const post: CommunityPost = {
    id: `post_patch_${Date.now()}`,
    source: 'Forum',
    author: 'r/HardwareLab',
    headline: `${patchedName} ${mode === 'shader_cache' ? 'Shader Cache Update' : 'Driver Patch'} Improves 1% Lows`,
    body: `Users report noticeably smoother frame pacing and fewer traversal hitches${deltaScore > 0 ? ` (+${deltaScore} review score)` : ''}.`,
    sentiment: 'positive',
    year: state.year,
    quarter: state.quarter,
  };

  return {
    ...state,
    cashM: state.sandboxMode ? SANDBOX_CASH_M : Number((state.cashM - costM).toFixed(1)),
    reputation: clamp(state.reputation + (mode === 'shader_cache' ? 2 : 1), 5, 100),
    launchedSkus: updatedSkus,
    communityFeed: [post, ...state.communityFeed].slice(0, 14),
  };
}

export function unlockTechNode(state: SaveState, techId: string): SaveState {
  if (state.unlockedTechIds.includes(techId)) return state;
  const node = TECH_TREE.find((t) => t.id === techId);
  if (!node) return state;
  const prereqs = node.requiresAll ?? [];
  if (prereqs.some((id) => !state.unlockedTechIds.includes(id))) return state;
  if (!state.sandboxMode && (state.rdPoints < node.rdCost || state.cashM < node.cashCostM)) return state;

  return {
    ...state,
    rdPoints: state.sandboxMode ? SANDBOX_RD_POINTS : state.rdPoints - node.rdCost,
    cashM: state.sandboxMode ? SANDBOX_CASH_M : Number((state.cashM - node.cashCostM).toFixed(1)),
    unlockedTechIds: [...state.unlockedTechIds, techId],
    communityFeed: [
      {
        id: `post_tech_${Date.now()}`,
        source: 'OEM Memo' as const,
        author: 'Engineering Brief',
        headline: `Unlocked ${node.name}`,
        body: node.summary,
        sentiment: 'positive' as const,
        year: state.year,
        quarter: state.quarter,
      },
      ...state.communityFeed,
    ].slice(0, 14),
  };
}

function generateQuarterlyContract(year: number, quarter: number): OemContract {
  const era = getCurrentEra(year);
  const partners = ['AetherBooks', 'Veloce PC', 'Kumo Mobile', 'NordicBook', 'Strata Systems', 'PocketArc'];
  const partner = partners[(year * 3 + quarter) % partners.length];
  const segments: OemContract['segment'][] = ['thin_light', 'handheld_soc', 'desktop_apu', 'workstation', 'discrete_gpu'];
  const segment = segments[(year + quarter * 2) % segments.length];
  const basePayout = Math.round(28 + (year - 2018) * 6 + (segment === 'discrete_gpu' ? 18 : 0));

  return {
    id: `ctr_${year}_${quarter}_${Math.floor(Math.random() * 999)}`,
    partner,
    title: `${year} Q${quarter} ${SEGMENT_META[segment].shortLabel} Design Win`,
    segment,
    payoutM: basePayout,
    royaltyPerUnitUsd: Math.round(14 + (year - 2018) * 2.5),
    volumeUnits: 1000 + ((year - 2018) * 250),
    expiresInQuarters: 5,
    requirements: {
      maxTdpWatts: segment === 'thin_light' ? 28 : segment === 'handheld_soc' ? 25 : segment === 'desktop_apu' ? 65 : segment === 'workstation' ? 110 : 260,
      minBatteryHours: segment === 'thin_light' ? era.baselineBatteryHours - 0.5 : segment === 'handheld_soc' ? 5.2 : undefined,
      maxBomUsd: segment === 'thin_light' ? 145 : segment === 'desktop_apu' ? 155 : undefined,
      requireAv1Decode: era.expectsAv1 && segment !== 'discrete_gpu',
      minEsportsFps: Math.round(era.baselineEsportsFps * (segment === 'discrete_gpu' ? 1.15 : 0.72)),
      minOpenWorldFps: Math.round(era.baselineOpenWorldFps * (segment === 'discrete_gpu' ? 1.35 : segment === 'handheld_soc' ? 0.72 : 0.6)),
      minAiTops: era.expectsAiTops > 10 && segment === 'workstation' ? era.expectsAiTops : undefined,
      category: segment === 'discrete_gpu' ? ['dGPU'] : ['APU'],
    },
  };
}

function generateRivalForYear(year: number): RivalChip | null {
  const catalog: Record<number, RivalChip> = {
    2019: {
      id: 'riv_2019_ap',
      company: 'Helios Semi',
      name: 'Helios 4700U',
      category: 'APU',
      segment: 'thin_light',
      year: 2019,
      msrpUsd: 229,
      tdpWatts: 15,
      esportsFps: 58,
      openWorldFps: 27,
      batteryHours: 8.4,
      aiTops: 5,
      angle: '7nm ultrabook efficiency disruptor.',
    },
    2021: {
      id: 'riv_2021_hand',
      company: 'Vanguard Corp',
      name: 'Vanguard X-Air',
      category: 'APU',
      segment: 'handheld_soc',
      year: 2021,
      msrpUsd: 279,
      tdpWatts: 20,
      esportsFps: 88,
      openWorldFps: 38,
      batteryHours: 8.9,
      aiTops: 11,
      angle: 'Aggressive AV1 media block + LPDDR5X controller.',
    },
    2023: {
      id: 'riv_2023_gpu',
      company: 'TitanFX',
      name: 'TitanFX 4070',
      category: 'dGPU',
      segment: 'discrete_gpu',
      year: 2023,
      msrpUsd: 549,
      tdpWatts: 200,
      esportsFps: 205,
      openWorldFps: 98,
      batteryHours: 0,
      aiTops: 54,
      angle: 'Neural upscaling dominates high-refresh charts.',
    },
    2025: {
      id: 'riv_2025_halo',
      company: 'Helios Semi',
      name: 'Helios Strix-M',
      category: 'APU',
      segment: 'workstation',
      year: 2025,
      msrpUsd: 499,
      tdpWatts: 65,
      esportsFps: 175,
      openWorldFps: 82,
      batteryHours: 10.6,
      aiTops: 50,
      angle: 'Wide 256-bit unified bus blurs APU vs discrete GPU.',
    },
  };
  return catalog[year] ?? null;
}

export function pitchContract(state: SaveState, contractId: string, skuId: string): SaveState {
  const contract = state.contracts.find((c) => c.id === contractId);
  const sku = state.launchedSkus.find((s) => s.skuId === skuId);
  if (!contract || !sku || contract.wonBySkuId) return state;

  const mods: MarketModifiers = {
    dramPriceMultiplier: state.dramPriceMultiplier,
    waferPriceMultiplier: state.waferPriceMultiplier,
    unlockedTechIds: state.unlockedTechIds,
  };
  const bench = runBenchmarkSuite(sku.design, state.year, mods);
  const check = evaluateContract(contract, sku.design, bench);
  if (!check.passed) return state;

  return {
    ...state,
    cashM: state.sandboxMode ? SANDBOX_CASH_M : Number((state.cashM + contract.payoutM).toFixed(1)),
    reputation: clamp(state.reputation + 5, 5, 100),
    contracts: state.contracts.map((c) => (c.id === contractId ? { ...c, wonBySkuId: skuId } : c)),
    launchedSkus: state.launchedSkus.map((s) =>
      s.skuId === skuId ? { ...s, contractIdsWon: [...s.contractIdsWon, contractId] } : s,
    ),
    communityFeed: [
      {
        id: `post_ctr_${Date.now()}`,
        source: 'OEM Memo' as const,
        author: contract.partner,
        headline: `Signed ${sku.design.name} for ${contract.title}`,
        body: `Upfront engineering payout of $${contract.payoutM}M secured. Quarterly royalties active.`,
        sentiment: 'positive' as const,
        year: state.year,
        quarter: state.quarter,
      },
      ...state.communityFeed,
    ].slice(0, 14),
  };
}

export function advanceQuarter(state: SaveState): SaveState {
  if (state.endOutcome) return state;

  let nextQuarter = state.quarter + 1;
  let nextYear = state.year;
  if (nextQuarter > 4) {
    nextQuarter = 1;
    nextYear += 1;
  }

  const prevEra = getCurrentEra(state.year);
  const nextEra = getCurrentEra(nextYear);
  const mods: MarketModifiers = {
    dramPriceMultiplier: state.dramPriceMultiplier,
    waferPriceMultiplier: state.waferPriceMultiplier,
    unlockedTechIds: state.unlockedTechIds,
  };

  let quarterRevenueM = 0;
  let quarterProfitM = 0;

  const updatedSkus = state.launchedSkus.map((sku) => {
    if (!sku.active) {
      return { ...sku, lastQuarterUnits: 0, lastQuarterRevenueM: 0, lastQuarterProfitM: 0 };
    }
    const bench = runBenchmarkSuite(sku.design, nextYear, mods);
    const ageQuarters = (nextYear - sku.launchedYear) * 4 + (nextQuarter - sku.launchedQuarter);
    const ageDecay = clamp(1 - ageQuarters * 0.08, 0.25, 1.0);
    const demandBoost =
      state.demandBoostSegment === sku.design.segment && state.demandBoostQuarters > 0 ? 1.32 : 1.0;

    // Units in thousands
    const qualityFactor = Math.pow(bench.overallRating / 62, 1.45);
    const repFactor = 0.65 + (state.reputation / 100) * 0.75;
    const contractBonusK = sku.contractIdsWon.length * 165;
    const unitsK = Math.max(
      40,
      Math.round((280 * qualityFactor * repFactor * ageDecay * nextEra.demandMultiplier * demandBoost) + contractBonusK),
    );
    const revM = Number(((unitsK * sku.design.msrpUsd) / 1000).toFixed(1));
    // Margin reflects live BOM (wafer & DRAM events matter!)
    const unitMargin = Math.max(-20, bench.specs.grossMarginUsd);
    const royaltyM = sku.contractIdsWon.length * 11;
    const profM = Number(((unitsK * unitMargin) / 1000 + royaltyM).toFixed(1));

    quarterRevenueM += revM;
    quarterProfitM += profM;

    return {
      ...sku,
      reviewScore: bench.overallRating,
      lastQuarterUnits: unitsK,
      unitsSoldTotal: sku.unitsSoldTotal + unitsK,
      lastQuarterRevenueM: revM,
      lastQuarterProfitM: profM,
    };
  });

  // Prebuilt & OEM System Bundle quarterly revenue
  const updatedPrebuilts = (state.prebuiltSystems ?? []).map((sys) => {
    if (!sys.active) return { ...sys, lastQuarterUnits: 0, lastQuarterProfitM: 0 };
    const form = SYSTEM_FORMS[sys.formFactor];
    const ageQ = (nextYear - sys.launchedYear) * 4 + (nextQuarter - sys.launchedQuarter);
    const decay = clamp(1 - ageQ * 0.07, 0.3, 1.0);
    const thermalMult = sys.totalWatts > form.maxWatts ? 0.58 : 1.0;
    const valueScore = clamp((sys.bomCostUsd * 1.42) / Math.max(250, sys.msrpUsd), 0.4, 1.35);
    const perfScore = clamp(sys.estOpenWorldFps / Math.max(25, nextEra.baselineOpenWorldFps), 0.5, 1.5);
    const unitsK = Math.max(8, Math.round(42 * valueScore * perfScore * thermalMult * decay * nextEra.demandMultiplier));
    const unitMargin = Math.max(-45, sys.msrpUsd - sys.bomCostUsd);
    const revM = Number(((unitsK * sys.msrpUsd) / 1000).toFixed(1));
    const profM = Number(((unitsK * unitMargin) / 1000).toFixed(1));
    quarterRevenueM += revM;
    quarterProfitM += profM;
    return {
      ...sys,
      unitsSoldTotal: sys.unitsSoldTotal + unitsK,
      lastQuarterUnits: unitsK,
      lastQuarterProfitM: profM,
    };
  });

  // Operating overhead scales modestly with company maturity
  const overheadM = Number((12 + updatedSkus.filter((s) => s.active).length * 3.5 + (nextYear - 2018) * 2).toFixed(1));
  const netCashDeltaM = Number((quarterProfitM - overheadM).toFixed(1));
  const nextCashM = state.sandboxMode ? SANDBOX_CASH_M : Number((state.cashM + netCashDeltaM).toFixed(1));
  const nextRdPoints = state.sandboxMode ? SANDBOX_RD_POINTS : state.rdPoints + 12 + Math.round(state.reputation / 16);

  // Market news event every other quarter or on era change
  const nextNewsFeed = [...state.newsFeed];
  let nextDram = state.dramPriceMultiplier;
  let nextWafer = state.waferPriceMultiplier;
  let nextBoostSeg = state.demandBoostQuarters > 1 ? state.demandBoostSegment : null;
  let nextBoostQ = Math.max(0, state.demandBoostQuarters - 1);

  if (prevEra.id !== nextEra.id) {
    nextNewsFeed.unshift({
      id: `era_${nextEra.id}`,
      year: nextYear,
      quarter: nextQuarter,
      title: `Era Shift: ${nextEra.name}`,
      body: nextEra.summary,
      impactLabel: `New Baseline`,
    });
  } else if ((nextYear * 4 + nextQuarter) % 2 === 0) {
    const pick = MARKET_EVENT_DECK[(nextYear * 7 + nextQuarter * 3) % MARKET_EVENT_DECK.length];
    if (pick.dramMultiplierDelta) nextDram = Number(clamp(nextDram + pick.dramMultiplierDelta, 0.78, 1.55).toFixed(2));
    if (pick.waferMultiplierDelta) nextWafer = Number(clamp(nextWafer + pick.waferMultiplierDelta, 0.8, 1.5).toFixed(2));
    if (pick.demandBiasSegment) {
      nextBoostSeg = pick.demandBiasSegment;
      nextBoostQ = 3;
    }
    nextNewsFeed.unshift({
      id: `news_${nextYear}_${nextQuarter}`,
      year: nextYear,
      quarter: nextQuarter,
      title: pick.title,
      body: pick.body,
      impactLabel: pick.impactLabel,
    });
  }

  // Update contracts
  let nextContracts = state.contracts
    .map((c) => ({ ...c, expiresInQuarters: c.wonBySkuId ? c.expiresInQuarters : c.expiresInQuarters - 1 }))
    .filter((c) => c.wonBySkuId || c.expiresInQuarters > 0);
  if (nextContracts.filter((c) => !c.wonBySkuId).length < 3) {
    nextContracts.push(generateQuarterlyContract(nextYear, nextQuarter));
  }

  // New rival arrival on key years Q1
  const nextRivals = [...state.rivals];
  if (nextQuarter === 1) {
    const rival = generateRivalForYear(nextYear);
    if (rival && !nextRivals.some((r) => r.id === rival.id)) {
      nextRivals.unshift(rival);
    }
  }

  const nextHistory = [
    ...state.quarterHistory,
    {
      label: `${nextYear} Q${nextQuarter}`,
      revenueM: Number(quarterRevenueM.toFixed(1)),
      profitM: Number(netCashDeltaM.toFixed(1)),
      cashM: nextCashM,
    },
  ].slice(-12);

  // Reachable Victory or Bankruptcy conditions
  let endOutcome: SaveState['endOutcome'] = null;
  const totalUnitsK = updatedSkus.reduce((s, k) => s + k.unitsSoldTotal, 0);
  const contractsWon = nextContracts.filter((c) => Boolean(c.wonBySkuId)).length;

  if (!state.sandboxMode && nextCashM < -120) {
    endOutcome = {
      type: 'bankruptcy',
      title: 'Insolvent Foundry Accounts',
      summary: 'Wafer bills and operating overhead outpaced silicon margins. Investors liquidated the lab.',
      finalScore: Math.max(0, Math.round(totalUnitsK * 0.2 + state.reputation * 8 + contractsWon * 250)),
      totalUnitsK,
      skusShipped: updatedSkus.length,
      contractsWon,
    };
  } else if (nextYear >= 2026 && nextQuarter >= 4) {
    endOutcome = {
      type: 'victory',
      title: 'Silicon Architecture Leader',
      summary: 'Your company guided integrated graphics, handheld SoCs, and discrete GPUs through four demanding hardware eras.',
      finalScore: Math.round(nextCashM * 2 + totalUnitsK * 0.4 + state.reputation * 20 + contractsWon * 400 + state.unlockedTechIds.length * 180),
      totalUnitsK,
      skusShipped: updatedSkus.length,
      contractsWon,
    };
  }

  return {
    ...state,
    year: nextYear,
    quarter: nextQuarter,
    cashM: nextCashM,
    rdPoints: nextRdPoints,
    dramPriceMultiplier: nextDram,
    waferPriceMultiplier: nextWafer,
    demandBoostSegment: nextBoostSeg,
    demandBoostQuarters: nextBoostQ,
    launchedSkus: updatedSkus,
    prebuiltSystems: updatedPrebuilts,
    contracts: nextContracts,
    rivals: nextRivals,
    newsFeed: nextNewsFeed.slice(0, 12),
    quarterHistory: nextHistory,
    endOutcome,
  };
}
