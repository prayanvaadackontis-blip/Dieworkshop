import React from 'react';

interface TitleScreenProps {
  hasSave: boolean;
  onStartNew: () => void;
  onStartSandbox: () => void;
  onStartEverything: () => void;
  onContinue: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSave,
  onStartNew,
  onStartSandbox,
  onStartEverything,
  onContinue,
}) => {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#0B0F14] text-[#E6ECF2]">
      {/* Macro wafer / microprocessor key-art backdrop */}
      <img
        src="/src/assets/images/title_bg_1798799424574.jpg"
        alt="Macro photograph of an unpackaged silicon microprocessor die over a dark semiconductor wafer"
        referrerPolicy="no-referrer"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right"
      />

      {/* Measured contrast scrim across left negative-space column */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B0F14] via-[#0B0F14]/82 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0B0F14]/80 via-transparent to-[#0B0F14]/35"
      />

      {/* Left-third negative-space lockup */}
      <main className="relative z-10 flex min-h-screen flex-col justify-between px-8 py-10 sm:px-14 lg:px-20">
        <div className="h-6" aria-hidden="true" />

        <div className="max-w-lg">
          {/* Bespoke inline SVG DieWorks Title Emblem */}
          <div className="mb-6 flex items-center gap-4">
            <svg
              viewBox="0 0 56 56"
              className="h-14 w-14 shrink-0"
              aria-hidden="true"
            >
              <rect
                x="4"
                y="4"
                width="48"
                height="48"
                rx="6"
                fill="#121A23"
                stroke="#E09F3E"
                strokeWidth="2"
              />
              {/* Edge contact pads */}
              <path
                d="M14 4v5M22 4v5M34 4v5M42 4v5M14 47v5M22 47v5M34 47v5M42 47v5M4 14h5M4 22h5M4 34h5M4 42h5M47 14h5M47 22h5M47 34h5M47 42h5"
                stroke="#9BB0C4"
                strokeWidth="1.5"
                strokeLinecap="square"
              />
              {/* Silicon die blocks */}
              <rect x="12" y="12" width="15" height="15" rx="1.5" fill="#1F3B36" stroke="#34D399" strokeWidth="1.2" />
              <rect x="29" y="12" width="15" height="22" rx="1.5" fill="#3B2B15" stroke="#E09F3E" strokeWidth="1.2" />
              <rect x="12" y="29" width="15" height="15" rx="1.5" fill="#1B2C3E" stroke="#38BDF8" strokeWidth="1.2" />
              <rect x="29" y="36" width="15" height="8" rx="1.5" fill="#2A213B" stroke="#A78BFA" strokeWidth="1.2" />
            </svg>

            <div>
              <h1 className="font-display text-5xl font-bold tracking-tight text-[#F1F5F9] sm:text-6xl">
                DieWorks
              </h1>
            </div>
          </div>

          <p className="mb-9 max-w-md text-base leading-relaxed text-[#A8BACD]">
            Architect CPUs, shared-memory APUs, and discrete GPUs. Balance silicon area,
            memory bandwidth, thermals, and launch drivers across four hardware eras.
          </p>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              data-start="true"
              onClick={onStartNew}
              className="rounded-md bg-[#E09F3E] px-7 py-3 text-sm font-semibold text-[#0B0F14] transition-colors hover:bg-[#F3C471] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3C471] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {hasSave ? 'New Company' : 'Start Game'}
            </button>

            <button
              type="button"
              data-start-sandbox="true"
              onClick={onStartSandbox}
              className="rounded-md border border-[#38BDF8]/55 bg-[#122230]/90 px-6 py-3 text-sm font-semibold text-[#BAE6FD] transition-colors hover:border-[#38BDF8] hover:bg-[#193044] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sandbox Mode
            </button>

            <button
              type="button"
              data-start-everything="true"
              onClick={onStartEverything}
              className="rounded-md border border-[#A78BFA]/60 bg-[#211834]/90 px-6 py-3 text-sm font-semibold text-[#DDD6FE] transition-colors hover:border-[#A78BFA] hover:bg-[#2E2148] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A78BFA] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Everything Mode
            </button>

            {hasSave && (
              <button
                type="button"
                onClick={onContinue}
                className="rounded-md border border-[#324457] bg-[#161F29]/90 px-6 py-3 text-sm font-semibold text-[#E6ECF2] transition-colors hover:border-[#E09F3E]/70 hover:bg-[#1C2733] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E09F3E] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Continue Saved Run
              </button>
            )}
          </div>
        </div>

        {/* Single flat borderless control hint line */}
        <p className="font-mono-spec text-xs text-[#7E94AB]">
          Enter Start · 1–6 Switch Lab Views · Space Advance Quarter · M Mute · Esc Pause
        </p>
      </main>
    </div>
  );
};
