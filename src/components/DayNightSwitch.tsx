import { useMemo } from 'react';

export type DayNightMode = 'DAY' | 'NIGHT';

export interface DayNightSwitchProps {
  /** Current visual theme mode: 'DAY' (light) or 'NIGHT' (dark) */
  mode: DayNightMode;
  /** Called with the next mode when toggled via click or keyboard */
  onChange: (nextMode: DayNightMode) => void;
  /** Optional width in pixels (height scales automatically at exact 2.15:1 ratio) */
  width?: number;
  /** Accessible label for screen readers */
  ariaLabel?: string;
  /** Optional extra class names for layout positioning */
  className?: string;
  /** Disable interactions */
  disabled?: boolean;
}

const ASPECT_RATIO = 2.15;
const TRANSITION_TIMING = '400ms cubic-bezier(0.4, 0, 0.2, 1)';

/**
 * Exact 12-ray sunburst ring SVG faithfully reproduced from the reference Day/Night switch.
 * Color: #BFC0CA (light gray)
 */
function SunSymbol({ size, visible }: { size: number; visible: boolean }) {
  // Build exact 12 crisp triangular rays around the hollow ring (viewBox 40x40, center 20,20)
  const raysPath = useMemo(() => {
    const cx = 20;
    const cy = 20;
    const rBase = 12.2;
    const rTip = 17.6;
    const rayCount = 12;
    const halfSpread = 0.16; // radians
    const parts: string[] = [];

    for (let i = 0; i < rayCount; i++) {
      const angle = (i * 2 * Math.PI) / rayCount - Math.PI / 2;
      const x1 = cx + rBase * Math.cos(angle - halfSpread);
      const y1 = cy + rBase * Math.sin(angle - halfSpread);
      const xt = cx + rTip * Math.cos(angle);
      const yt = cy + rTip * Math.sin(angle);
      const x2 = cx + rBase * Math.cos(angle + halfSpread);
      const y2 = cy + rBase * Math.sin(angle + halfSpread);
      parts.push(
        `M ${x1.toFixed(2)} ${y1.toFixed(2)} L ${xt.toFixed(2)} ${yt.toFixed(2)} L ${x2.toFixed(2)} ${y2.toFixed(2)} Z`
      );
    }
    return parts.join(' ');
  }, []);

  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className="motion-reduce:!transition-none"
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'scale(1) rotate(0deg)' : 'scale(0.6) rotate(-30deg)',
        transition: `opacity ${TRANSITION_TIMING}, transform ${TRANSITION_TIMING}`,
      }}
    >
      <circle
        cx="20"
        cy="20"
        r="10.2"
        stroke="#BFC0CA"
        strokeWidth="2.9"
      />
      <path d={raysPath} fill="#BFC0CA" />
    </svg>
  );
}

/**
 * Exact crescent moon + 4-point sparkle stars SVG faithfully reproduced from the reference Day/Night switch.
 * Color: #B9BAC5 (silver gray)
 */
function MoonStarsSymbol({ size, visible }: { size: number; visible: boolean }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className="motion-reduce:!transition-none"
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'scale(1) rotate(0deg)' : 'scale(0.6) rotate(20deg)',
        transition: `opacity ${TRANSITION_TIMING}, transform ${TRANSITION_TIMING}`,
      }}
    >
      {/* Crescent moon facing right */}
      <path
        d="M 24.4 13.4 A 11.4 11.4 0 1 0 24.4 34.6 A 9.1 9.1 0 1 1 24.4 13.4 Z"
        fill="#B9BAC5"
      />
      {/* Main 4-point star tucked inside crescent opening */}
      <path
        d="M 33.8 18.2 L 35.1 21.8 L 38.7 23.1 L 35.1 24.4 L 33.8 28.0 L 32.5 24.4 L 28.9 23.1 L 32.5 21.8 Z"
        fill="#B9BAC5"
      />
      {/* Upper small 4-point star */}
      <path
        d="M 19.2 5.4 L 19.9 7.6 L 22.1 8.3 L 19.9 9.0 L 19.2 11.2 L 18.5 9.0 L 16.3 8.3 L 18.5 7.6 Z"
        fill="#B9BAC5"
      />
      {/* Bottom small 4-point star */}
      <path
        d="M 19.0 37.0 L 19.7 39.2 L 21.9 39.9 L 19.7 40.6 L 19.0 42.8 L 18.3 40.6 L 16.1 39.9 L 18.3 39.2 Z"
        fill="#B9BAC5"
      />
      {/* Far-left tiny 4-point star */}
      <path
        d="M 7.1 20.6 L 7.6 22.3 L 9.3 22.8 L 7.6 23.3 L 7.1 25.0 L 6.6 23.3 L 4.9 22.8 L 6.6 22.3 Z"
        fill="#B9BAC5"
      />
      {/* Right-lower tiny 4-point star */}
      <path
        d="M 40.2 29.8 L 40.7 31.3 L 42.2 31.8 L 40.7 32.3 L 40.2 33.8 L 39.7 32.3 L 38.2 31.8 L 39.7 31.3 Z"
        fill="#B9BAC5"
      />
    </svg>
  );
}

/**
 * Interactive Day / Night capsule toggle switch faithfully implementing the reference design:
 * - Exact 2.15:1 capsule aspect ratio
 * - DAY: #F1F1F3 track, #FFFFFF circular thumb left, #BFC0CA sunburst right, soft diffuse shadows
 * - NIGHT: #171717 track, #414141 circular thumb right, #B9BAC5 moon & stars left, deeper shadows
 * - 400ms cubic-bezier(0.4, 0, 0.2, 1) transitions with prefers-reduced-motion compliance
 * - Full keyboard & screen-reader accessibility (role="switch", aria-checked, visible mint focus ring)
 */
export function DayNightSwitch({
  mode,
  onChange,
  width = 64,
  ariaLabel,
  className = '',
  disabled = false,
}: DayNightSwitchProps) {
  const isNight = mode === 'NIGHT';

  // Exact proportional geometry from the 2.15:1 capsule reference
  const trackW = Math.round(width);
  const trackH = Math.round(trackW / ASPECT_RATIO);
  const padding = Math.max(2, Math.round(trackH * 0.11));
  const thumbSize = trackH - padding * 2;
  const maxTranslate = trackW - thumbSize - padding * 2;
  const iconSize = Math.round(trackH * 0.68);
  const iconInset = Math.round(trackH * 0.16);

  const handleToggle = () => {
    if (disabled) return;
    onChange(isNight ? 'DAY' : 'NIGHT');
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isNight}
      aria-label={
        ariaLabel ??
        (isNight
          ? 'Mode nuit activé, passer en mode jour'
          : 'Mode jour activé, passer en mode nuit')
      }
      disabled={disabled}
      onClick={handleToggle}
      className={`relative inline-flex shrink-0 items-center overflow-hidden rounded-full cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] focus-visible:ring-offset-2 focus-visible:ring-offset-white dark:focus-visible:ring-[#B8ECE4] dark:focus-visible:ring-offset-[#252A2E] disabled:opacity-55 disabled:cursor-not-allowed motion-reduce:!transition-none ${className}`}
      style={{
        width: trackW,
        height: trackH,
        backgroundColor: isNight ? '#171717' : '#F1F1F3',
        boxShadow: isNight
          ? 'inset 0 2px 5px rgba(0, 0, 0, 0.72), inset 0 -1px 1px rgba(255, 255, 255, 0.05), 0 0 0 1px rgba(242, 245, 245, 0.1)'
          : 'inset 0 2px 5px rgba(0, 0, 0, 0.14), inset 0 -1px 2px rgba(255, 255, 255, 0.9), 0 0 0 1px rgba(20, 26, 25, 0.06)',
        transition: `background-color ${TRANSITION_TIMING}, box-shadow ${TRANSITION_TIMING}`,
      }}
    >
      {/* Left slot: Moon & Stars (visible in NIGHT mode) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute flex items-center justify-center"
        style={{
          left: iconInset,
          top: '50%',
          width: iconSize,
          height: iconSize,
          transform: 'translateY(-50%)',
        }}
      >
        <MoonStarsSymbol size={iconSize} visible={isNight} />
      </span>

      {/* Right slot: Sunburst (visible in DAY mode) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute flex items-center justify-center"
        style={{
          right: iconInset,
          top: '50%',
          width: iconSize,
          height: iconSize,
          transform: 'translateY(-50%)',
        }}
      >
        <SunSymbol size={iconSize} visible={!isNight} />
      </span>

      {/* Circular sliding thumb */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full motion-reduce:!transition-none"
        style={{
          left: padding,
          top: '50%',
          width: thumbSize,
          height: thumbSize,
          backgroundColor: isNight ? '#414141' : '#FFFFFF',
          transform: `translate3d(${isNight ? maxTranslate : 0}px, -50%, 0)`,
          boxShadow: isNight
            ? '-2px 3px 6px rgba(0, 0, 0, 0.58), 0 1px 2px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.1)'
            : '2px 3px 6px rgba(0, 0, 0, 0.13), 0 1px 2px rgba(0, 0, 0, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
          transition: `transform ${TRANSITION_TIMING}, background-color ${TRANSITION_TIMING}, box-shadow ${TRANSITION_TIMING}`,
        }}
      />
    </button>
  );
}
