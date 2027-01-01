import React, { useState } from 'react';
import { Check, FileSignature, Newspaper, TrendingUp, X } from 'lucide-react';
import { SaveState } from '../game/types';
import { evaluateContract, runBenchmarkSuite } from '../game/simulation';
import { SEGMENT_META } from '../game/constants';

interface ContractsMarketProps {
  state: SaveState;
  onPitchContract: (contractId: string, skuId: string) => void;
  onPlayClick: () => void;
}

export const ContractsMarket: React.FC<ContractsMarketProps> = ({
  state,
  onPitchContract,
  onPlayClick,
}) => {
  const [selectedSkuId, setSelectedSkuId] = useState<string>(
    state.launchedSkus[0]?.skuId ?? '',
  );

  const mods = {
    dramPriceMultiplier: state.dramPriceMultiplier,
    waferPriceMultiplier: state.waferPriceMultiplier,
    unlockedTechIds: state.unlockedTechIds,
  };

  const activeSku =
    state.launchedSkus.find((s) => s.skuId === selectedSkuId) ?? state.launchedSkus[0];
  const activeBench = activeSku
    ? runBenchmarkSuite(activeSku.design, state.year, mods)
    : null;

  // Compare best player chip against rivals
  const playerChartChips: { name: string; company: string; openWorldFps: number; esportsFps: number; isPlayer: boolean }[] =
    state.launchedSkus.slice(0, 3).map((sku) => {
      const b = runBenchmarkSuite(sku.design, state.year, mods);
      return {
        name: sku.design.name,
        company: 'DieWorks',
        openWorldFps: b.workloads.open_world.avgFps,
        esportsFps: b.workloads.esports.avgFps,
        isPlayer: true,
      };
    });

  const comparison = [
    ...playerChartChips,
    ...state.rivals.slice(0, 4).map((r) => ({
      name: r.name,
      company: r.company,
      openWorldFps: r.openWorldFps,
      esportsFps: r.esportsFps,
      isPlayer: false,
    })),
  ].sort((a, b) => b.openWorldFps - a.openWorldFps);

  const maxOw = Math.max(60, ...comparison.map((c) => c.openWorldFps));

  return (
    <div className="panel-enter grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* LEFT: OEM Contracts (7 cols) */}
      <section className="flex flex-col gap-4 lg:col-span-7">
        <div className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileSignature className="h-4 w-4 text-[#E09F3E]" />
              <h2 className="font-display text-lg font-semibold text-[#F1F5F9]">
                OEM &amp; Retail Contracts
              </h2>
            </div>

            {state.launchedSkus.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <label htmlFor="pitch-sku" className="text-[#9BB0C4]">Pitching SKU:</label>
                <select
                  id="pitch-sku"
                  value={activeSku?.skuId ?? ''}
                  onChange={(e) => {
                    onPlayClick();
                    setSelectedSkuId(e.target.value);
                  }}
                  className="rounded border border-[#2B3A4A] bg-[#0B0F14] px-2.5 py-1 font-mono-spec text-xs text-[#F1F5F9]"
                >
                  {state.launchedSkus.map((s) => (
                    <option key={s.skuId} value={s.skuId}>
                      {s.design.name} ({SEGMENT_META[s.design.segment].shortLabel})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <p className="mt-1 text-xs text-[#7E94AB]">
            Meet every thermal, battery, BOM, codec, and FPS requirement using a launched SKU to win upfront cash and quarterly royalties.
          </p>

          <div className="mt-4 flex flex-col gap-3">
            {state.contracts.map((contract) => {
              const won = Boolean(contract.wonBySkuId);
              const evalRes =
                activeSku && activeBench
                  ? evaluateContract(contract, activeSku.design, activeBench)
                  : null;
              const wonSkuName = state.launchedSkus.find((s) => s.skuId === contract.wonBySkuId)?.design.name;

              return (
                <div
                  key={contract.id}
                  className={`rounded-md border p-4 ${
                    won
                      ? 'border-[#34D399]/35 bg-[#10201C]/60'
                      : 'border-[#263443] bg-[#0D131A]'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs text-[#9BB0C4]">
                        {contract.partner} · {SEGMENT_META[contract.segment].label} ·{' '}
                        {won ? `Signed (${wonSkuName})` : `${contract.expiresInQuarters}q left`}
                      </div>
                      <h3 className="font-display mt-0.5 text-base font-semibold text-[#F1F5F9]">
                        {contract.title}
                      </h3>
                    </div>

                    <div className="text-right">
                      <div className="font-mono-spec text-sm font-semibold text-[#34D399]">
                        ${contract.payoutM}M upfront
                      </div>
                      <div className="font-mono-spec text-[11px] text-[#7E94AB]">
                        +${contract.royaltyPerUnitUsd}/unit royalty
                      </div>
                    </div>
                  </div>

                  {evalRes && !won && (
                    <div className="mt-3 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {evalRes.checks.map((c) => (
                        <div
                          key={c.label}
                          className="flex items-center justify-between gap-2 rounded bg-[#111820] px-2.5 py-1.5 text-xs"
                        >
                          <span className="flex items-center gap-1.5 text-[#9BB0C4]">
                            {c.ok ? (
                              <Check className="h-3.5 w-3.5 text-[#34D399]" />
                            ) : (
                              <X className="h-3.5 w-3.5 text-[#F87171]" />
                            )}
                            {c.label}
                          </span>
                          <span className={`font-mono-spec ${c.ok ? 'text-[#6EE7B7]' : 'text-[#FCA5A5]'}`}>
                            {c.actual} / {c.required}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {!won && activeSku && (
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        disabled={!evalRes?.passed}
                        onClick={() => onPitchContract(contract.id, activeSku.skuId)}
                        className="rounded bg-[#E09F3E] px-4 py-1.5 text-xs font-semibold text-[#0B0F14] transition-colors hover:bg-[#F3C471] disabled:bg-[#1E2A36] disabled:text-[#6C8096] cursor-pointer disabled:cursor-not-allowed"
                      >
                        {evalRes?.passed ? `Sign ${activeSku.design.name}` : 'Requirements Not Met'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Market Modifiers & News */}
        <div className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Newspaper className="h-4 w-4 text-[#E09F3E]" />
              <h3 className="font-display text-base font-semibold text-[#F1F5F9]">
                Industry Events &amp; Supply Chain
              </h3>
            </div>
            <div className="font-mono-spec text-xs text-[#9BB0C4]">
              DRAM {Math.round(state.dramPriceMultiplier * 100)}% · Wafer {Math.round(state.waferPriceMultiplier * 100)}%
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2">
            {state.newsFeed.slice(0, 4).map((ev) => (
              <div key={ev.id} className="rounded border border-[#1D2835] bg-[#0D131A] px-3 py-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#F1F5F9]">{ev.title}</span>
                  <span className="font-mono-spec text-[#E09F3E]">
                    {ev.year} Q{ev.quarter} · {ev.impactLabel}
                  </span>
                </div>
                <p className="mt-1 text-[#9BB0C4]">{ev.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* RIGHT: Rivals Comparison & Press / Forum Feed (5 cols) */}
      <div className="flex flex-col gap-4 lg:col-span-5">
        <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#38BDF8]" />
            <h3 className="font-display text-base font-semibold text-[#F1F5F9]">
              Open-World 3D Benchmark Chart
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-[#7E94AB]">
            Your launched silicon compared directly against active competitor releases.
          </p>

          <div className="mt-4 flex flex-col gap-2.5">
            {comparison.map((row) => (
              <div key={`${row.company}-${row.name}`} className="text-xs">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className={row.isPlayer ? 'font-semibold text-[#F3C471]' : 'text-[#C7D6E5]'}>
                    {row.name} <span className="text-[#6C8096]">· {row.company}</span>
                  </span>
                  <span className="font-mono-spec text-[#F1F5F9]">{row.openWorldFps} FPS</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded bg-[#0B0F14]">
                  <div
                    className="h-full rounded"
                    style={{
                      width: `${Math.max(4, (row.openWorldFps / maxOw) * 100)}%`,
                      backgroundColor: row.isPlayer ? '#E09F3E' : '#3B5066',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-[#23303E] bg-[#111820] p-4">
          <h3 className="font-display text-base font-semibold text-[#F1F5F9]">
            Reviews &amp; Hardware Forums
          </h3>
          <div className="mt-3 flex flex-col gap-2.5">
            {state.communityFeed.slice(0, 6).map((post) => {
              const color =
                post.sentiment === 'positive'
                  ? 'text-[#34D399]'
                  : post.sentiment === 'negative'
                  ? 'text-[#F87171]'
                  : 'text-[#E09F3E]';
              return (
                <article key={post.id} className="rounded border border-[#1D2835] bg-[#0D131A] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`font-medium ${color}`}>
                      {post.source} · {post.author}
                    </span>
                    <span className="font-mono-spec text-[#6C8096]">
                      {post.year} Q{post.quarter}
                    </span>
                  </div>
                  <h4 className="mt-1 font-semibold text-[#F1F5F9]">{post.headline}</h4>
                  <p className="mt-0.5 leading-relaxed text-[#9BB0C4]">{post.body}</p>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
