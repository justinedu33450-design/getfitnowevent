import { useId } from 'react';

/**
 * Exact stylized geometric "G" path shared 1:1 with /public/icon.svg
 * and all rasterized PWA / favicon assets (viewBox 0 0 512 512).
 */
export const GETFITNOW_G_PATH =
  'M 370.44 152.95 A 154 154 0 1 0 408.42 234 L 264 234 L 244 290 L 341.49 290 A 92 92 0 1 1 324.37 194.44 Z';

export interface BrandIconProps {
  /** Pixel dimension for width & height (square rounded icon) */
  size?: number;
  /** Optional extra CSS classes for positioning/rounding */
  className?: string;
  /** Optional accessible label (defaults to decorative when omitted) */
  label?: string;
}

/**
 * Official GetFitNow rounded-square app icon:
 * - Slate background (#1E2225)
 * - Stylized mint "G" symbol (#B8ECE4)
 * - Light glass/metallic 1px translucent border + discreet inner highlight (no heavy drop shadow)
 */
export function BrandIcon({ size = 36, className = '', label }: BrandIconProps) {
  const uid = useId().replace(/:/g, '');
  const radius = Math.round(size * 0.23);

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden bg-[#1E2225] border border-white/[0.16] ${className}`}
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundImage:
          'linear-gradient(145deg, rgba(232,248,245,0.09) 0%, rgba(184,236,228,0.025) 46%, rgba(30,34,37,0) 100%)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.14)',
      }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg
        viewBox="0 0 512 512"
        className="h-full w-full"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`gfn-glow-${uid}`} cx="50%" cy="50%" r="44%">
            <stop offset="0%" stopColor="#B8ECE4" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#B8ECE4" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`gfn-fill-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#CEF6F0" />
            <stop offset="100%" stopColor="#B8ECE4" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="512" height="512" fill={`url(#gfn-glow-${uid})`} />
        <path
          d={GETFITNOW_G_PATH}
          fill={`url(#gfn-fill-${uid})`}
          transform="translate(256 256) scale(0.98) translate(-256 -256)"
        />
      </svg>
    </span>
  );
}

export interface BrandLockupProps {
  /** Size variant for header, auth cards, or compact footer */
  variant?: 'header' | 'compact' | 'hero';
  /** Force crisp white text on dark surfaces regardless of theme */
  onDark?: boolean;
  className?: string;
}

/**
 * Primary GetFitNow brand lockup:
 * Rounded-square icon + "GetFitNow" + "events & running" in thin font weight.
 */
export function BrandLockup({
  variant = 'header',
  onDark = false,
  className = '',
}: BrandLockupProps) {
  const iconSize = variant === 'hero' ? 48 : variant === 'compact' ? 28 : 34;
  const titleClass =
    variant === 'hero'
      ? 'text-[22px] leading-[1.08]'
      : variant === 'compact'
        ? 'text-[15px] leading-[1.08]'
        : 'text-[17px] leading-[1.05]';
  const subtitleClass =
    variant === 'hero'
      ? 'text-[13px] tracking-[0.04em]'
      : variant === 'compact'
        ? 'text-[11px] tracking-[0.03em]'
        : 'text-[11px] tracking-[0.04em]';

  const primaryColor = onDark
    ? 'text-[#F2F5F5]'
    : 'text-[#14181A] dark:text-[#F2F5F5]';
  const secondaryColor = onDark
    ? 'text-[#F2F5F5]/70'
    : 'text-[#546062] dark:text-[#F2F5F5]/68';

  return (
    <span className={`inline-flex items-center gap-2.5 text-left ${className}`}>
      <BrandIcon size={iconSize} />
      <span className="flex flex-col">
        <span
          className={`font-display font-semibold tracking-[-0.02em] ${titleClass} ${primaryColor}`}
        >
          GetFitNow
        </span>
        <span
          className={`font-sans font-light ${subtitleClass} ${secondaryColor}`}
        >
          events &amp; running
        </span>
      </span>
    </span>
  );
}
