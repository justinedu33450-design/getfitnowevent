/**
 * Single source of truth for the official GetFitNow brand assets
 * extracted faithfully from the user's reference logo.
 */
export const BRAND_ICON_SRC = '/brand-icon.png';
export const BRAND_G_SRC = '/brand-g.png';

export interface BrandIconProps {
  /** Pixel dimension for width & height (square rounded icon) */
  size?: number;
  /** Optional extra CSS classes for positioning */
  className?: string;
  /** Optional accessible label (defaults to decorative when omitted) */
  label?: string;
}

/**
 * Official GetFitNow app icon:
 * Renders the exact rounded-square #1E2225 metallic/glass icon with the
 * mint diamond-flame "G" symbol directly from /brand-icon.png.
 */
export function BrandIcon({ size = 36, className = '', label }: BrandIconProps) {
  return (
    <img
      src={BRAND_ICON_SRC}
      alt={label ?? ''}
      aria-hidden={label ? undefined : true}
      width={size}
      height={size}
      draggable={false}
      className={`inline-block shrink-0 select-none object-contain ${className}`}
      style={{ width: size, height: size }}
    />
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
 * Official app icon + "GetFitNow" + "events & running" in thin font weight.
 */
export function BrandLockup({
  variant = 'header',
  onDark = false,
  className = '',
}: BrandLockupProps) {
  const iconSize = variant === 'hero' ? 52 : variant === 'compact' ? 30 : 38;
  const titleClass =
    variant === 'hero'
      ? 'text-[22px] leading-[1.06]'
      : variant === 'compact'
        ? 'text-[15px] leading-[1.06]'
        : 'text-[17px] leading-[1.04]';
  const subtitleClass =
    variant === 'hero'
      ? 'text-[13px] tracking-[0.06em]'
      : variant === 'compact'
        ? 'text-[11px] tracking-[0.04em]'
        : 'text-[11px] tracking-[0.06em]';

  const primaryColor = onDark
    ? 'text-[#F2F5F5]'
    : 'text-[#14181A] dark:text-[#F2F5F5]';
  const secondaryColor = onDark
    ? 'text-[#F2F5F5]/72'
    : 'text-[#546062] dark:text-[#F2F5F5]/70';

  return (
    <span className={`inline-flex items-center gap-2.5 text-left ${className}`}>
      <BrandIcon size={iconSize} />
      <span className="flex flex-col">
        <span
          className={`font-display font-bold tracking-[-0.02em] ${titleClass} ${primaryColor}`}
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
