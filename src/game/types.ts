export type GameScreen = 'title' | 'playing' | 'paused' | 'gameover';

export type WorkspaceTab = 'lab' | 'benchmark' | 'market' | 'lineup' | 'bundles' | 'tech';

export type ProductSegment =
  | 'budget_office'
  | 'thin_light'
  | 'handheld_soc'
  | 'desktop_apu'
  | 'workstation'
  | 'discrete_gpu';

export type ChipCategory = 'CPU' | 'APU' | 'dGPU';

export type ChannelMode = 'single' | 'dual' | 'quad' | 'on_package_hbm';

export type MemoryType = 'DDR4' | 'DDR5' | 'LPDDR5X' | 'GDDR6' | 'HBM2E';

export type CoolerTier = 'fanless' | 'single_heatpipe' | 'dual_fan' | 'desktop_tower' | 'aio_240';

export type MediaEngineTier = 'basic_h264' | 'modern_hevc' | 'full_av1' | 'creator_dual_av1';

export type UpscalingTier = 'none' | 'spatial_basic' | 'temporal_fsr' | 'neural_ai';

export type MarketingClaim = 'honest' | 'optimistic' | 'overhyped_8k';

export type PackagingMode = 'monolithic' | 'chiplet_ccd' | 'interposer_25d';

export type InterconnectTier = 'standard' | 'infinity_link' | 'silicon_bridge';

export type BinningTier = 'budget' | 'mainstream' | 'golden';

export type BoostCurveMode = 'efficiency' | 'balanced' | 'aggressive';

export type BadgeStyle = 'hex' | 'prism' | 'wafer' | 'bolt';

export type RigViewMode = 'die' | 'laptop_thin' | 'laptop_gaming' | 'desktop';

export type SystemBundleForm = 'ultrabook' | 'gaming_laptop' | 'mini_pc' | 'creator_tower';

export type WorkloadId = 'office' | 'esports' | 'open_world' | 'ai_compute';

export type BottleneckKey =
  | 'memory_bw'
  | 'uma_overflow'
  | 'thermal'
  | 'power_limit'
  | 'cpu_bound'
  | 'gpu_bound'
  | 'driver_overhead'
  | 'media_decode';

export interface ProcessNode {
  id: string;
  label: string;
  nm: number;
  densityIndex: number; // relative transistors/mm2
  leakageFactor: number; // static power penalty
  waferCostUsd: number; // 300mm wafer price
  defectDensity: number; // D0 defects per cm2 for yield calc
  maxClockGhz: number;
  unlockTechId?: string;
}

export interface MemorySpec {
  id: MemoryType;
  label: string;
  minMtps: number;
  maxMtps: number;
  defaultMtps: number;
  bytesPerTransferPerChannel: number; // bus width bytes per channel (e.g., 8 = 64-bit)
  controllerCostUsd: number;
  energyPerGbJ: number;
  dedicatedVramCapable: boolean;
  unlockTechId?: string;
}

export interface CoolerSpec {
  id: CoolerTier;
  label: string;
  maxSustainedWatts: number;
  thermalResistance: number; // C per Watt
  noiseMaxDba: number;
  chassisWeightNote: string;
  extraBomUsd: number;
}

export interface EraDefinition {
  id: string;
  name: string;
  startYear: number;
  endYear: number;
  baselineOpenWorldFps: number;
  baselineEsportsFps: number;
  baselineBatteryHours: number;
  expectsAv1: boolean;
  expectsUpscaling: boolean;
  expectsAiTops: number;
  dramPriceMultiplier: number;
  demandMultiplier: number;
  summary: string;
}

export type TechTrack =
  | 'lithography'
  | 'packaging'
  | 'cpu_arch'
  | 'gpu_compute'
  | 'memory_io'
  | 'power_val';

export interface TechNode {
  id: string;
  name: string;
  track: TechTrack;
  tier: 1 | 2 | 3 | 4;
  rdCost: number;
  cashCostM: number;
  summary: string;
  effectLabel: string;
  tradeoffNote: string;
  requiresAll?: string[]; // cross-track + same-track hard prerequisites
  riskDeltaPct?: number; // positive adds tape-out risk, negative reduces it
}

export interface DieFloorplanAllocation {
  cpuPct: number;
  igpuPct: number;
  cachePct: number;
  ioPct: number; // Memory controller, PHY, PCIe, Media/Display, RT/AI NPU
}

export interface ChipDesign {
  id: string;
  name: string;
  segment: ProductSegment;
  category: ChipCategory;
  processNodeId: string;
  targetDieAreaMm2: number;
  floorplan: DieFloorplanAllocation;

  // Compute configuration
  cpuCores: number;
  eCores?: number; // hybrid efficiency cores (0..16)
  coreClusters?: number; // CCD / cluster slices (1..4) — each brings L3 slice
  vCacheStacks?: number; // 0 = none, 1 = +64MB 3D V-Cache, 2 = +128MB dual-stack
  smtEnabled: boolean;
  igpuUnits: number; // EUs / CUs / SMs
  shaderClockBoostPct: number; // 70..120
  rtAiBlockLevel: number; // 0..3

  // Chiplet, Packaging & Binning
  packagingMode?: PackagingMode;
  interconnectTier?: InterconnectTier;
  ioDieNodeId?: string;
  binningTier?: BinningTier;
  waferLotId?: number;

  // Custom Branding & Rebrand Trap
  seriesName?: string;
  skuNumber?: string;
  socketName?: string;
  badgeStyle?: BadgeStyle;
  isBudgetRebrand?: boolean;

  // Shared memory & I/O
  channelMode: ChannelMode;
  memoryType: MemoryType;
  memoryMtps: number;
  memoryCompressionPct: number; // 0..45 (delta color compression efficiency)
  umaAllocationGb: number; // 0.5, 1, 2, 4, 8, 12, 16 (shared system RAM or dedicated VRAM for dGPU)
  mediaEngine: MediaEngineTier;
  upscalingTier: UpscalingTier;
  maxDisplayOutput: '1080p60' | '1440p120' | '4k60' | '4k144' | '8k60';
  vrrSupport: boolean;

  // Power, Voltage & Thermals
  tdpWatts: number; // single unified package TDP target (W)
  smartShiftBias: number; // -40 (favor CPU) to +60 (favor iGPU)
  undervoltMv?: number; // -120..+60 mV
  boostCurve?: BoostCurveMode;
  coolerTier: CoolerTier;
  ambientTempC: number;

  // Market positioning
  msrpUsd: number;
  marketingClaim: MarketingClaim;
  driverMaturity: number; // 0.35 (Day-1 rough) .. 1.0 (Mature)
}

export interface DerivedChipSpecs {
  dieAreaMm2: number;
  minDieAreaMm2: number;
  cpuAreaMm2: number;
  igpuAreaMm2: number;
  cacheAreaMm2: number;
  ioAreaMm2: number;
  baseL3CacheMb: number;
  vCacheMb: number;
  l3CacheMb: number;
  totalCores: number;
  totalThreads: number;
  crossDieLatencyNs: number;
  interconnectBonusLabel: string;
  chipletCount: number;
  crashRiskPct: number;
  tapeOutRiskPct: number;
  tapeOutRiskNote: string;
  gpuSagRisk: 'none' | 'mild' | 'severe';
  thinLaptopFitOk: boolean;
  thinLaptopWarning: string;
  estimatedRigCostUsd: number;
  estimatedPackageWatts: number;
  transistorBillions: number;
  yieldPct: number;
  diesPerWafer: number;
  siliconCostUsd: number;
  memoryControllerCostUsd: number;
  packagingAndIoCostUsd: number;
  coolerCostUsd: number;
  bomCostUsd: number;
  grossMarginUsd: number;
  grossMarginPct: number;
  peakBandwidthGbs: number;
  effectiveBandwidthGbs: number;
  bandwidthEfficiencyNote: string;
  cpuMaxClockGhz: number;
  igpuClockMhz: number;
  sustainedWatts: number;
  peakTempC: number;
  throttlePct: number;
  fanNoiseDba: number;
  batteryLifeHours: number;
  aiTops: number;
  av1Decode: boolean;
  av1Encode: boolean;
  umaWarningLevel: 'ok' | 'tight' | 'overflow';
  umaWarningMessage: string;
}

export interface BottleneckSlice {
  key: BottleneckKey;
  label: string;
  pct: number;
  color: string;
  explanation: string;
}

export interface WorkloadResult {
  id: WorkloadId;
  label: string;
  subtitle: string;
  avgFps: number;
  onePercentLowFps: number;
  frameTimeMs: number;
  score: number; // normalized 0..100 for bar visual / efficiency
  metricUnit: 'FPS' | 'TOPS' | 'Score';
  metricValue: number;
  wattsUsed: number;
  cpuWatts: number;
  igpuWatts: number;
  cpuUtilPct: number;
  igpuUtilPct: number;
  cacheUtilPct: number;
  ioUtilPct: number;
  tempC: number;
  umaRequiredGb: number;
  umaAllocatedGb: number;
  umaOverflowGb: number;
  bottlenecks: BottleneckSlice[];
  primaryBottleneck: BottleneckSlice;
  thermalCurve: { second: number; clockPct: number; tempC: number; watts: number }[];
  verdict: string;
}

export interface BenchmarkSuiteResult {
  specs: DerivedChipSpecs;
  workloads: Record<WorkloadId, WorkloadResult>;
  overallRating: number; // 0..100 internal market score
  reviewerGrade: 'S' | 'A' | 'B' | 'C' | 'D' | 'F';
  reviewerHeadline: string;
  reviewerQuote: string;
  honestyPenalty: number; // 0..35
  obsolescencePenalty: number; // penalty from missing modern era software/arch targets
  obsolescenceNotes: string[];
  forumMeme: string;
}

export interface LaunchedSku {
  skuId: string;
  design: ChipDesign;
  launchedYear: number;
  launchedQuarter: number;
  driverPatchesReleased: number;
  shaderCacheOptimized: boolean;
  unitsSoldTotal: number;
  lastQuarterUnits: number;
  lastQuarterRevenueM: number;
  lastQuarterProfitM: number;
  reviewScore: number;
  reviewHeadline: string;
  active: boolean;
  contractIdsWon: string[];
  tapeOutStatus?: 'clean' | 'errata_patched' | 'respin_delayed';
  respinCostM?: number;
  errataNote?: string;
}

export interface OemContract {
  id: string;
  partner: string;
  title: string;
  segment: ProductSegment;
  payoutM: number; // upfront engineering fee in $M
  royaltyPerUnitUsd: number;
  volumeUnits: number; // in thousands
  expiresInQuarters: number;
  requirements: {
    maxTdpWatts?: number;
    minBatteryHours?: number;
    maxBomUsd?: number;
    requireAv1Decode?: boolean;
    minEsportsFps?: number;
    minOpenWorldFps?: number;
    minAiTops?: number;
    category?: ChipCategory[];
    maxNoiseDba?: number;
  };
  wonBySkuId?: string;
}

export interface RivalChip {
  id: string;
  company: string;
  name: string;
  category: ChipCategory;
  segment: ProductSegment;
  year: number;
  msrpUsd: number;
  tdpWatts: number;
  esportsFps: number;
  openWorldFps: number;
  batteryHours: number;
  aiTops: number;
  angle: string;
}

export interface NewsEvent {
  id: string;
  year: number;
  quarter: number;
  title: string;
  body: string;
  impactLabel: string;
  dramMultiplierDelta?: number;
  waferMultiplierDelta?: number;
  demandBiasSegment?: ProductSegment;
  demandMultiplier?: number;
  reputationDelta?: number;
}

export interface CommunityPost {
  id: string;
  source: 'TechPress' | 'Forum' | 'OEM Memo';
  author: string;
  headline: string;
  body: string;
  sentiment: 'positive' | 'mixed' | 'negative';
  year: number;
  quarter: number;
}

export interface SaveState {
  version: number;
  sandboxMode?: boolean;
  everythingMode?: boolean;
  companyName: string;
  year: number;
  quarter: number;
  cashM: number; // $ Millions
  rdPoints: number;
  reputation: number; // 0..100
  dramPriceMultiplier: number;
  waferPriceMultiplier: number;
  demandBoostSegment: ProductSegment | null;
  demandBoostQuarters: number;
  unlockedTechIds: string[];
  activeDraft: ChipDesign;
  launchedSkus: LaunchedSku[];
  prebuiltSystems?: PrebuiltSystem[];
  contracts: OemContract[];
  rivals: RivalChip[];
  newsFeed: NewsEvent[];
  communityFeed: CommunityPost[];
  quarterHistory: { label: string; revenueM: number; profitM: number; cashM: number }[];
  endOutcome: null | {
    type: 'victory' | 'bankruptcy';
    title: string;
    summary: string;
    finalScore: number;
    totalUnitsK: number;
    skusShipped: number;
    contractsWon: number;
  };
}

export interface PrebuiltSystem {
  id: string;
  name: string;
  formFactor: SystemBundleForm;
  cpuSkuId: string;
  gpuSkuId?: string;
  ramGb: number;
  msrpUsd: number;
  bomCostUsd: number;
  totalWatts: number;
  estOpenWorldFps: number;
  estBatteryHours: number;
  unitsSoldTotal: number;
  lastQuarterUnits: number;
  lastQuarterProfitM: number;
  launchedYear: number;
  launchedQuarter: number;
  active: boolean;
}
