interface SplashProgressBarProps {
  /** Real synchronized progress value between 0 and 100 */
  progress: number;
  /** Subtle status label describing the current startup step */
  label: string;
  /** Whether the bar should animate smoothly into view */
  visible?: boolean;
}

/**
 * Discreet progress bar for the GetFitNow splash screen:
 * - Dark slate translucent track harmonized with #1E2225
 * - Luminous mint fill (#B8ECE4) with subtle glow
 * - Crisp off-white text (#F2F5F5)
 */
export function SplashProgressBar({
  progress,
  label,
  visible = true,
}: SplashProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      className={`w-full max-w-[240px] sm:max-w-[270px] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
      }`}
    >
      <div
        role="progressbar"
        aria-label="Chargement de l'application"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className="relative h-[3px] w-full overflow-hidden rounded-full bg-white/[0.1]"
      >
        <div
          className="relative h-full rounded-full transition-[width] duration-300 ease-out"
          style={{
            width: `${clamped}%`,
            background:
              'linear-gradient(90deg, rgba(184, 236, 228, 0.62) 0%, #B8ECE4 65%, #DAF8F3 100%)',
            boxShadow:
              clamped > 0 ? '0 0 10px rgba(184, 236, 228, 0.45)' : 'none',
          }}
        >
          {clamped > 0 && clamped < 100 && (
            <span
              aria-hidden="true"
              className="splash-progress-sheen pointer-events-none absolute inset-y-0 right-0 w-8"
            />
          )}
        </div>
      </div>

      <div className="mt-2.5 flex items-baseline justify-between gap-3 text-[11px] tracking-[0.02em]">
        <span className="truncate font-light text-[#F2F5F5]/55">{label}</span>
        <span className="shrink-0 font-medium text-[#F2F5F5]/75 tabular-nums">
          {clamped}%
        </span>
      </div>
    </div>
  );
}
