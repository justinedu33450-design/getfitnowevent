import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { BRAND_ICON_SRC } from './BrandMark';
import { SplashProgressBar } from './SplashProgressBar';

/** Target choreography duration in milliseconds */
const MIN_ANIMATION_DURATION_MS = 2800;
const COMPLETE_HOLD_MS = 220;
const EXIT_TRANSITION_MS = 420;
const SKIP_EXIT_TRANSITION_MS = 220;

export interface SplashScreenProps {
  /** Real startup progress ceiling from actual app initialization (0..100) */
  realProgress: number;
  /** Human-readable startup stage label */
  stageLabel: string;
  /** True only when all indispensable startup data & auth are genuinely ready */
  isAppReady: boolean;
  /** Called once when the splash finishes fading out or is skipped */
  onComplete: () => void;
}

/**
 * GetFitNow Splash / Loading Screen:
 * - Dark slate background (#1E2225)
 * - Stylized mint "G" symbol (#B8ECE4) surrounded by a discreet luminous circular loading ring
 * - "GetFitNow" + thin-weight "events & running" subtitle in crisp off-white
 * - Discreet synchronized mint progress bar (preserves all real startup progress sync)
 */
export function SplashScreen({
  realProgress,
  stageLabel,
  isAppReady,
  onComplete,
}: SplashScreenProps) {
  const uid = useId().replace(/:/g, '');
  const [displayedProgress, setDisplayedProgress] = useState(0);
  const [showProgressBar, setShowProgressBar] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [isSkipped, setIsSkipped] = useState(false);

  const startedAtRef = useRef<number>(Date.now());
  const realProgressRef = useRef<number>(realProgress);
  const isAppReadyRef = useRef<boolean>(isAppReady);
  const onCompleteRef = useRef<() => void>(onComplete);
  const hasTriggeredExitRef = useRef<boolean>(false);
  const hasCalledCompleteRef = useRef<boolean>(false);
  const rafIdRef = useRef<number | null>(null);
  const holdTimeoutRef = useRef<number | null>(null);
  const exitTimeoutRef = useRef<number | null>(null);
  const progressRevealTimeoutRef = useRef<number | null>(null);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    realProgressRef.current = realProgress;
  }, [realProgress]);

  useEffect(() => {
    isAppReadyRef.current = isAppReady;
  }, [isAppReady]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const clearAllTimers = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (exitTimeoutRef.current !== null) {
      window.clearTimeout(exitTimeoutRef.current);
      exitTimeoutRef.current = null;
    }
    if (progressRevealTimeoutRef.current !== null) {
      window.clearTimeout(progressRevealTimeoutRef.current);
      progressRevealTimeoutRef.current = null;
    }
  }, []);

  const triggerExit = useCallback(
    (skipped: boolean) => {
      if (hasTriggeredExitRef.current) return;
      hasTriggeredExitRef.current = true;
      clearAllTimers();
      setIsSkipped(skipped);
      setIsExiting(true);

      const duration = skipped ? SKIP_EXIT_TRANSITION_MS : EXIT_TRANSITION_MS;
      exitTimeoutRef.current = window.setTimeout(() => {
        if (hasCalledCompleteRef.current) return;
        hasCalledCompleteRef.current = true;
        onCompleteRef.current();
      }, duration);
    },
    [clearAllTimers]
  );

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      setShowProgressBar(true);
      return;
    }
    progressRevealTimeoutRef.current = window.setTimeout(() => {
      setShowProgressBar(true);
    }, 320);
    return () => {
      if (progressRevealTimeoutRef.current !== null) {
        window.clearTimeout(progressRevealTimeoutRef.current);
        progressRevealTimeoutRef.current = null;
      }
    };
  }, [prefersReducedMotion]);

  useEffect(() => {
    const effectiveMinDuration = prefersReducedMotion
      ? 500
      : MIN_ANIMATION_DURATION_MS;

    let currentValue = 0;
    let lastFrameTime = performance.now();

    const tick = (now: number) => {
      if (hasTriggeredExitRef.current) return;

      const dt = Math.min(0.1, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const elapsed = Date.now() - startedAtRef.current;
      const timelineFraction = Math.min(1, elapsed / effectiveMinDuration);
      const easedTimeline = 1 - Math.pow(1 - timelineFraction, 2.2);
      const ready = isAppReadyRef.current;
      const realCap = Math.max(0, Math.min(100, realProgressRef.current));

      const safeRealCeiling = ready ? 100 : Math.min(95, realCap);
      const targetProgress = Math.min(
        safeRealCeiling,
        ready
          ? Math.max(realCap, easedTimeline * 100)
          : easedTimeline * safeRealCeiling
      );

      if (targetProgress > currentValue) {
        const speed = ready && timelineFraction >= 1 ? 7.5 : 3.2;
        currentValue += (targetProgress - currentValue) * Math.min(1, dt * speed);
        if (targetProgress - currentValue < 0.25) {
          currentValue = targetProgress;
        }
      }

      setDisplayedProgress(currentValue);

      if (ready && timelineFraction >= 1 && currentValue >= 99.6) {
        setDisplayedProgress(100);
        holdTimeoutRef.current = window.setTimeout(
          () => {
            triggerExit(false);
          },
          prefersReducedMotion ? 80 : COMPLETE_HOLD_MS
        );
        return;
      }

      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);

    return () => {
      clearAllTimers();
    };
  }, [prefersReducedMotion, triggerExit, clearAllTimers]);

  const handleSkip = () => {
    triggerExit(true);
  };

  const displayStageText =
    isAppReady && displayedProgress >= 99 ? 'Prêt' : stageLabel;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Écran de lancement GetFitNow — events & running"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#1E2225] text-[#F2F5F5] select-none transition-all ${
        isExiting
          ? isSkipped
            ? 'opacity-0 duration-[220ms] ease-out pointer-events-none'
            : 'opacity-0 scale-[1.015] duration-[420ms] ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none'
          : 'opacity-100 scale-100 duration-300'
      }`}
    >
      {/* Ultra-discreet radial mint ambient glow behind the emblem */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 46%, rgba(184, 236, 228, 0.085) 0%, rgba(184, 236, 228, 0.025) 28%, rgba(30, 34, 37, 0) 60%)',
        }}
      />

      {/* Top-right plain text "Passer" button (safe-area aware, 44px target) */}
      <button
        type="button"
        onClick={handleSkip}
        className="fixed z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-end px-2 text-[14px] font-normal tracking-[0.01em] text-[#F2F5F5]/60 transition-colors duration-150 hover:text-[#F2F5F5] active:text-[#F2F5F5] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8ECE4]/50 rounded-[8px] cursor-pointer"
        style={{
          top: 'max(14px, env(safe-area-inset-top))',
          right: 'max(16px, env(safe-area-inset-right))',
        }}
      >
        Passer
      </button>

      {/* Main centered composition */}
      <div className="relative z-[1] flex w-full max-w-[360px] flex-col items-center justify-center px-6 text-center">
        {/* Exact faithful GetFitNow logo surrounded by a discreet luminous circular loading ring */}
        <div className="splash-logo-reveal relative flex h-[176px] w-[176px] sm:h-[196px] sm:w-[196px] items-center justify-center">
          {/* Soft ambient mint aura pulsing discreetly behind the ring */}
          <div
            aria-hidden="true"
            className={`${prefersReducedMotion ? '' : 'splash-ring-glow'} pointer-events-none absolute inset-2 rounded-full`}
            style={{
              background:
                'radial-gradient(circle, rgba(184, 236, 228, 0.16) 0%, rgba(184, 236, 228, 0.03) 56%, rgba(30, 34, 37, 0) 76%)',
            }}
          />

          {/* Base hairline circular track + rotating luminous arc */}
          <svg
            viewBox="0 0 180 180"
            className="pointer-events-none absolute inset-0 h-full w-full"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id={`splash-ring-grad-${uid}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#B8ECE4" stopOpacity="0" />
                <stop offset="48%" stopColor="#B8ECE4" stopOpacity="0.4" />
                <stop offset="88%" stopColor="#CEF6F0" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.95" />
              </linearGradient>
              <filter
                id={`splash-ring-soft-glow-${uid}`}
                x="-20%"
                y="-20%"
                width="140%"
                height="140%"
              >
                <feGaussianBlur stdDeviation="2.4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Discreet static circular track */}
            <circle
              cx="90"
              cy="90"
              r="78"
              stroke="rgba(242, 245, 245, 0.09)"
              strokeWidth="1.5"
            />

            {/* Rotating luminous mint loading arc */}
            <g
              className={prefersReducedMotion ? '' : 'splash-ring-spin'}
              style={{ transformOrigin: '90px 90px' }}
              filter={`url(#splash-ring-soft-glow-${uid})`}
            >
              <path
                d="M 90 12 A 78 78 0 0 1 168 90"
                stroke={`url(#splash-ring-grad-${uid})`}
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </g>
          </svg>

          {/* Exact faithful GetFitNow metallic squircle logo inside the loading ring */}
          <img
            src={BRAND_ICON_SRC}
            alt="GetFitNow"
            width={108}
            height={108}
            draggable={false}
            className={`relative h-[96px] w-[96px] sm:h-[108px] sm:w-[108px] object-contain ${
              prefersReducedMotion ? '' : 'splash-g-breath'
            }`}
          />
        </div>

        {/* Brand name & thin subtitle */}
        <div className="splash-wordmark-reveal mt-7 flex flex-col items-center">
          <h1 className="font-display text-[28px] sm:text-[32px] font-semibold leading-[1.1] tracking-[-0.025em] text-[#F2F5F5]">
            GetFitNow
          </h1>
          <p className="mt-1.5 font-sans text-[14px] sm:text-[15px] font-light tracking-[0.14em] text-[#F2F5F5]/68">
            events &amp; running
          </p>
        </div>

        {/* Discreet Synchronized Progress Bar */}
        <div className="mt-9 flex w-full justify-center">
          <SplashProgressBar
            progress={displayedProgress}
            label={displayStageText}
            visible={showProgressBar}
          />
        </div>
      </div>
    </div>
  );
}
