import React from 'react';

interface HairlineListProps {
  children: React.ReactNode;
  className?: string;
  /** Render inside a rounded-[28px] surface container or flush inside an existing card */
  surface?: 'card' | 'elevated' | 'flush';
  /** aria-label for semantic accessibility */
  ariaLabel?: string;
}

/**
 * Reusable iOS 27 grouped list container using subtle 1px hairline separators
 * (`rgba(242, 245, 244, 0.08)` in dark mode / `rgba(20, 26, 25, 0.08)` in light mode)
 * with consistent vertical rhythm and horizontal inset alignment.
 */
export function HairlineList({
  children,
  className = '',
  surface = 'card',
  ariaLabel,
}: HairlineListProps) {
  const surfaceClass =
    surface === 'card'
      ? 'overflow-hidden rounded-[28px] border border-[#14181A]/[0.08] bg-white dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E]'
      : surface === 'elevated'
        ? 'overflow-hidden rounded-[20px] border border-[#14181A]/[0.08] bg-[#F8FBFA] dark:border-[#F2F5F5]/[0.08] dark:bg-[#2C3236]'
        : '';

  return (
    <div
      role={ariaLabel ? 'list' : undefined}
      aria-label={ariaLabel}
      className={`${surfaceClass} ${className}`.trim()}
    >
      {children}
    </div>
  );
}

interface HairlineListItemProps {
  children: React.ReactNode;
  className?: string;
  /** Optional leading icon/avatar slot rendered left of the inset divider */
  leading?: React.ReactNode;
  /** Optional trailing chevron, badge, or action button */
  trailing?: React.ReactNode;
  /** Controls left inset of the 1px bottom hairline separator */
  dividerInset?: 'none' | 'content' | 'icon';
  /** Hide divider on the final row */
  isLast?: boolean;
  /** Interactive click handler (enforces min 44px touch target & focus-visible ring) */
  onClick?: () => void;
  role?: string;
  tabIndex?: number;
  ariaLabel?: string;
  disabled?: boolean;
  active?: boolean;
}

export function HairlineListItem({
  children,
  className = '',
  leading,
  trailing,
  dividerInset = 'content',
  isLast = false,
  onClick,
  role,
  tabIndex,
  ariaLabel,
  disabled = false,
  active = false,
}: HairlineListItemProps) {
  const insetClass =
    dividerInset === 'icon'
      ? 'left-[68px] right-4 sm:left-[72px] sm:right-5'
      : dividerInset === 'content'
        ? 'left-4 right-4 sm:left-5 sm:right-5'
        : 'left-0 right-0';

  const interactiveClass = onClick
    ? `cursor-pointer text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4] ${
        active
          ? 'bg-[#B8ECE4]/25 dark:bg-[#B8ECE4]/[0.12]'
          : 'hover:bg-[#14181A]/[0.03] active:bg-[#14181A]/[0.05] dark:hover:bg-[#F2F5F5]/[0.04] dark:active:bg-[#F2F5F5]/[0.06]'
      }`
    : '';

  const content = (
    <>
      {leading && <div className="shrink-0 flex items-center">{leading}</div>}
      <div className="min-w-0 flex-1">{children}</div>
      {trailing && <div className="shrink-0 flex items-center gap-1.5">{trailing}</div>}
      {!isLast && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute bottom-0 h-px bg-[#14181A]/[0.08] dark:bg-[#F2F5F5]/[0.08] ${insetClass}`}
        />
      )}
    </>
  );

  const sharedClass = `relative flex min-h-[44px] w-full items-center gap-3.5 px-4 py-3.5 sm:px-5 sm:py-4 ${interactiveClass} ${
    disabled ? 'opacity-55' : ''
  } ${className}`.trim();

  if (onClick) {
    return (
      <div
        role={role ?? 'button'}
        tabIndex={disabled ? -1 : (tabIndex ?? 0)}
        aria-label={ariaLabel}
        aria-disabled={disabled || undefined}
        onClick={disabled ? undefined : onClick}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onClick();
          }
        }}
        className={sharedClass}
      >
        {content}
      </div>
    );
  }

  return (
    <div role={role ?? 'listitem'} aria-label={ariaLabel} className={sharedClass}>
      {content}
    </div>
  );
}

interface HairlineDividerProps {
  className?: string;
  inset?: boolean;
}

export function HairlineDivider({ className = '', inset = false }: HairlineDividerProps) {
  return (
    <div
      aria-hidden="true"
      className={`h-px bg-[#14181A]/[0.08] dark:bg-[#F2F5F5]/[0.08] ${
        inset ? 'mx-4 sm:mx-5' : ''
      } ${className}`.trim()}
    />
  );
}
