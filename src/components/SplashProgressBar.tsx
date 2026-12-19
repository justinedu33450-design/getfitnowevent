interface SplashProgressBarProps {
  /** Real synchronized progress value between 0 and 100 */
  progress: number;
  /** Subtle status label describing the current startup step */
  label: string;
  /** Whether the bar should animate smoothly into view */
  visible?: boolean;
}

/**
 * Native-style progress bar integrated into the GET FIT NOW EVENT Splash Screen.
 * Colors sampled directly from the official transparent PNG logo:
 * - Anthracite track (#262629)
 * - Track red-orange gradient (#C84030 -> #E86040 -> #F06848)
 */
export function SplashProgressBar({
  progress,
  label,
  visible = true,
}: SplashProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      className={`w-full max-w-[290px] sm:max-w-[340px] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
      }`}
    >
      <div className="mb-2.5 flex items-baseline justify-between gap-3 text-[12px] tracking-[0.02em]">
        <span className="truncate font-medium text-white/60">{label}</span>
        <span className="shrink-0 font-semibold text-white/90 tabular-nums">
          {clamped}%
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Chargement de l'application"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        className="relative h-[5px] w-full overflow-hidden rounded-[6px] bg-[#262629] shadow-[inset_0_1px_1px_rgba(0,0,0,0.65)]"
      >
        <div
          className="relative h-full rounded-[6px] transition-[width] duration-300 ease-out"
          style={{
            width: `${clamped}%`,
            background:
              'linear-gradient(90deg, #C84030 0%, #E86040 58%, #F06848 100%)',
            boxShadow:
              clamped > 0 ? '0 0 14px rgba(240, 104, 72, 0.55)' : 'none',
          }}
        >
          {clamped > 0 && clamped < 100 && (
            <span
              aria-hidden="true"
              className="splash-progress-sheen pointer-events-none absolute inset-y-0 right-0 w-10"
            />
          )}
        </div>
      </div>
    </div>
  );
}
