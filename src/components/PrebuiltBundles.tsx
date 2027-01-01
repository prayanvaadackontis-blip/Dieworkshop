import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Laptop, Monitor, Package, Power } from 'lucide-react';
import { SYSTEM_FORMS } from '../game/constants';
import { previewSystemBundle } from '../game/simulation';
import { SaveState, SystemBundleForm } from '../game/types';

interface PrebuiltBundlesProps {
  state: SaveState;
  onLaunchBundle: (input: {
    name: string;
    formFactor: SystemBundleForm;
    cpuSkuId: string;
    gpuSkuId?: string;
    ramGb: number;
    msrpUsd: number;
  }) => void;
  onToggleBundleActive: (systemId: string) => void;
  onPlayClick: () => void;
}

const RAM_OPTIONS = [16, 32, 64];

export const PrebuiltBundles: React.FC<PrebuiltBundlesProps> = ({
  state,
  onLaunchBundle,
  onToggleBundleActive,
  onPlayClick,
}) => {
  const cpuSkus = state.launchedSkus.filter((s) => s.design.category !== 'dGPU');
  const gpuSkus = state.launchedSkus.filter((s) => s.design.category === 'dGPU');

  const [formFactor, setFormFactor] = useState<SystemBundleForm>('gaming_laptop');
  const [cpuSkuId, setCpuSkuId] = useState<string>(cpuSkus[0]?.skuId ?? '');
  const [gpuSkuId, setGpuSkuId] = useState<string>(gpuSkus[0]?.skuId ?? '');
  const [ramGb, setRamGb] = useState<number>(32);
  const [systemName, setSystemName] = useState<string>('DieWorks Forge 16');
  const [msrpUsd, setMsrpUsd] = useState<number>(1299);

  const effectiveCpuId = cpuSkus.some((s) => s.skuId === cpuSkuId) ? cpuSkuId : cpuSkus[0]?.skuId ?? '';
  const form = SYSTEM_FORMS[formFactor];
  const effectiveGpuId = form.requireGpu || gpuSkuId ? (gpuSkus.some((s) => s.skuId === gpuSkuId) ? gpuSkuId : '') : '';

  const preview = useMemo(
    () =>
      previewSystemBundle(state, {
        formFactor,
        cpuSkuId: effectiveCpuId,
        gpuSkuId: effectiveGpuId || undefined,
        ramGb,
        msrpUsd,
      }),
    [state, formFactor, effectiveCpuId, effectiveGpuId, ramGb, msrpUsd],
  );

  const systems = state.prebuiltSystems ?? [];
  const toolingCostM = 8;

  return (
    <div className="panel-enter grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Bundle Builder */}
      <section className="rounded-lg border border-[#23303E] bg-[#111820] p-5 lg:col-span-7">
        <div className="flex items-center gap-2.5">
          <Package className="h-5 w-5 text-[#E09F3E]" />
          <div>
            <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
              Prebuilt PC &amp; OEM System Bundles
            </h2>
            <p className="text-xs text-[#7E94AB]">
              Pair your launched CPUs/APUs and discrete GPUs into complete laptops, mini-PCs, and creator towers.
            </p>
          </div>
        </div>

        {/* Form Factor Selector */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(SYSTEM_FORMS) as SystemBundleForm[]).map((key) => {
            const info = SYSTEM_FORMS[key];
            const active = formFactor === key;
            const Icon = key === 'ultrabook' || key === 'gaming_laptop' ? Laptop : Monitor;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  onPlayClick();
                  setFormFactor(key);
                  setRamGb(info.defaultRamGb);
                  if (!info.requireGpu) setGpuSkuId('');
                  else if (gpuSkus[0]) setGpuSkuId(gpuSkus[0].skuId);
                }}
                className={`rounded border p-2.5 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#E09F3E] bg-[#E09F3E]/12 text-[#F3C471]'
                    : 'border-[#263443] bg-[#161F29] text-[#C7D6E5] hover:border-[#3A4D62]'
                }`}
              >
                <Icon className="mb-1 h-4 w-4 opacity-85" />
                <div className="text-xs font-semibold">{info.label}</div>
                <div className="mt-0.5 font-mono-spec text-[10px] opacity-75">
                  ≤{info.maxWatts}W · ${info.baseChassisUsd} chassis
                </div>
              </button>
            );
          })}
        </div>

        {/* Component Pairing Controls */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="bundle-name" className="block text-xs text-[#9BB0C4]">System Name</label>
            <input
              id="bundle-name"
              type="text"
              maxLength={32}
              value={systemName}
              onChange={(e) => setSystemName(e.target.value)}
              className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-3 py-1.5 font-mono-spec text-sm text-[#F1F5F9]"
            />
          </div>

          <div>
            <label htmlFor="bundle-cpu" className="block text-xs text-[#9BB0C4]">CPU / APU Silicon</label>
            <select
              id="bundle-cpu"
              value={effectiveCpuId}
              onChange={(e) => setCpuSkuId(e.target.value)}
              className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-sm text-[#F1F5F9]"
            >
              {cpuSkus.map((s) => (
                <option key={s.skuId} value={s.skuId}>
                  {s.design.name} ({s.design.tdpWatts}W · Score {s.reviewScore})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="bundle-gpu" className="block text-xs text-[#9BB0C4]">
              Discrete GPU {form.requireGpu ? '(Recommended)' : '(Optional)'}
            </label>
            <select
              id="bundle-gpu"
              value={effectiveGpuId}
              onChange={(e) => setGpuSkuId(e.target.value)}
              className="mt-1 w-full rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1.5 text-sm text-[#F1F5F9]"
            >
              <option value="">Integrated Graphics Only</option>
              {gpuSkus.map((s) => (
                <option key={s.skuId} value={s.skuId}>
                  {s.design.name} ({s.design.tdpWatts}W · {s.design.umaAllocationGb}GB VRAM)
                </option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs text-[#9BB0C4]">System Memory (RAM)</span>
            <div className="mt-1 grid grid-cols-3 gap-1.5">
              {RAM_OPTIONS.map((gb) => (
                <button
                  key={gb}
                  type="button"
                  onClick={() => setRamGb(gb)}
                  className={`rounded border py-1.5 font-mono-spec text-xs font-medium cursor-pointer ${
                    ramGb === gb
                      ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#BAE6FD]'
                      : 'border-[#263443] bg-[#0B0F14] text-[#8EA3B8]'
                  }`}
                >
                  {gb} GB
                </button>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2">
            <div className="flex justify-between text-xs">
              <label htmlFor="bundle-msrp" className="text-[#9BB0C4]">Retail System MSRP</label>
              <span className={`font-mono-spec ${preview && preview.marginUsd < 0 ? 'text-[#F87171]' : 'text-[#34D399]'}`}>
                ${msrpUsd} {preview ? `(Margin $${preview.marginUsd})` : ''}
              </span>
            </div>
            <input
              id="bundle-msrp"
              type="range"
              min={499}
              max={3999}
              step={50}
              value={msrpUsd}
              onChange={(e) => setMsrpUsd(Number(e.target.value))}
              className="lab-slider mt-1.5"
            />
          </div>
        </div>

        {/* Live Bundle Readout */}
        {preview && (
          <div className="mt-5 rounded-md border border-[#1E2A36] bg-[#0B0F14] p-4">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 text-xs">
              <div>
                <div className="text-[#7E94AB]">Est. Open-World</div>
                <div className="font-mono-spec mt-0.5 text-base font-bold text-[#F1F5F9]">
                  {preview.estOpenWorldFps} FPS
                </div>
              </div>
              <div>
                <div className="text-[#7E94AB]">System Power</div>
                <div className={`font-mono-spec mt-0.5 text-base font-bold ${preview.thermalWarning ? 'text-[#F87171]' : 'text-[#38BDF8]'}`}>
                  {preview.totalWatts}W / {preview.form.maxWatts}W
                </div>
              </div>
              <div>
                <div className="text-[#7E94AB]">Total Build BOM</div>
                <div className="font-mono-spec mt-0.5 text-base font-bold text-[#F1F5F9]">
                  ${preview.bomCostUsd}
                </div>
              </div>
              <div>
                <div className="text-[#7E94AB]">Battery Life</div>
                <div className="font-mono-spec mt-0.5 text-base font-bold text-[#34D399]">
                  {preview.estBatteryHours > 0 ? `${preview.estBatteryHours} hrs` : 'AC Tower'}
                </div>
              </div>
            </div>

            {preview.thermalWarning ? (
              <div className="mt-3 flex items-start gap-2 rounded border border-[#F87171]/40 bg-[#F87171]/10 px-3 py-2 text-xs text-[#FECACA]">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F87171]" />
                <span>{preview.thermalWarning}</span>
              </div>
            ) : (
              <div className="mt-3 flex items-center gap-2 text-xs text-[#A7F3D0]">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#34D399]" />
                <span>Thermal and PSU headroom verified for {preview.form.label}.</span>
              </div>
            )}

            <button
              type="button"
              disabled={!effectiveCpuId}
              onClick={() =>
                onLaunchBundle({
                  name: systemName,
                  formFactor,
                  cpuSkuId: effectiveCpuId,
                  gpuSkuId: effectiveGpuId || undefined,
                  ramGb,
                  msrpUsd,
                })
              }
              className="mt-4 w-full rounded bg-[#E09F3E] px-4 py-2.5 text-sm font-semibold text-[#0B0F14] transition-colors hover:bg-[#F3C471] cursor-pointer disabled:opacity-45"
            >
              Launch Prebuilt System ({state.sandboxMode ? 'Free' : `$${toolingCostM}M tooling`})
            </button>
          </div>
        )}
      </section>

      {/* Right: Shipped Prebuilt Lineup */}
      <section className="rounded-lg border border-[#23303E] bg-[#111820] p-5 lg:col-span-5">
        <h3 className="font-display text-base font-semibold text-[#F1F5F9]">
          Active System Lineup ({systems.length})
        </h3>
        <p className="mt-1 text-xs text-[#7E94AB]">
          Whole-system bundles sell alongside bare chips and report quarterly unit profits.
        </p>

        <div className="mt-4 space-y-3">
          {systems.length === 0 ? (
            <div className="rounded border border-dashed border-[#263443] bg-[#0B0F14] p-6 text-center text-xs text-[#7E94AB]">
              No prebuilt systems shipped yet. Configure a laptop, mini-PC, or creator tower on the left to launch.
            </div>
          ) : (
            systems.map((sys) => {
              const cpuName = state.launchedSkus.find((s) => s.skuId === sys.cpuSkuId)?.design.name ?? 'CPU';
              const gpuName = sys.gpuSkuId
                ? state.launchedSkus.find((s) => s.skuId === sys.gpuSkuId)?.design.name
                : null;
              return (
                <div
                  key={sys.id}
                  className="rounded-md border border-[#23303E] bg-[#0E141B] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-display text-sm font-semibold text-[#F1F5F9]">
                        {sys.name}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#7E94AB]">
                        {SYSTEM_FORMS[sys.formFactor].label} · {cpuName}{gpuName ? ` + ${gpuName}` : ''} · {sys.ramGb}GB RAM
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleBundleActive(sys.id)}
                      className={`flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                        sys.active
                          ? 'border-[#34D399]/50 bg-[#34D399]/10 text-[#6EE7B7]'
                          : 'border-[#2B3A4A] bg-[#161F29] text-[#7E94AB]'
                      }`}
                    >
                      <Power className="h-3 w-3" />
                      <span>{sys.active ? 'Selling' : 'Paused'}</span>
                    </button>
                  </div>

                  <div className="mt-2.5 grid grid-cols-3 gap-2 border-t border-[#1D2835] pt-2 text-[11px]">
                    <div>
                      <span className="text-[#7E94AB]">MSRP / BOM</span>
                      <div className="font-mono-spec text-[#E6ECF2]">
                        ${sys.msrpUsd} / ${sys.bomCostUsd}
                      </div>
                    </div>
                    <div>
                      <span className="text-[#7E94AB]">Perf / Draw</span>
                      <div className="font-mono-spec text-[#E6ECF2]">
                        {sys.estOpenWorldFps} FPS · {sys.totalWatts}W
                      </div>
                    </div>
                    <div>
                      <span className="text-[#7E94AB]">Qtr Net</span>
                      <div className={`font-mono-spec ${sys.lastQuarterProfitM >= 0 ? 'text-[#34D399]' : 'text-[#F87171]'}`}>
                        {sys.lastQuarterUnits}k · ${sys.lastQuarterProfitM.toFixed(1)}M
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
