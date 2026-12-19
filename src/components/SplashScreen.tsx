import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SplashProgressBar } from './SplashProgressBar';

/**
 * Single source of truth for the official transparent PNG Splash Screen logo.
 * Exact dimensions: 1344x756 (16:9), RGBA transparent background.
 */
export const SPLASH_LOGO_SRC =
  '/assets/aistudio/Gemini_Generated_Image_1a45eb11333a388e_289dd3b7.png';

/** Target choreography duration in milliseconds (4 to 6 seconds) */
const MIN_ANIMATION_DURATION_MS = 4500;
const COMPLETE_HOLD_MS = 240;
const EXIT_TRANSITION_MS = 460;
const SKIP_EXIT_TRANSITION_MS = 240;

interface SplashParticle {
  id: number;
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
  color: string;
  opacity: number;
}

const AMBIENT_PARTICLES: SplashParticle[] = [
  { id: 1, left: '10%', top: '24%', size: 2.5, delay: '0.1s', duration: '4.6s', color: '#E86040', opacity: 0.5 },
  { id: 2, left: '19%', top: '68%', size: 2, delay: '0.5s', duration: '5.2s', color: '#FFFFFF', opacity: 0.36 },
  { id: 3, left: '28%', top: '16%', size: 3, delay: '0.9s', duration: '4.8s', color: '#F06848', opacity: 0.44 },
  { id: 4, left: '40%', top: '78%', size: 2, delay: '0.3s', duration: '5.5s', color: '#C84030', opacity: 0.4 },
  { id: 5, left: '54%', top: '14%', size: 2.5, delay: '1.1s', duration: '4.9s', color: '#FFFFFF', opacity: 0.3 },
  { id: 6, left: '66%', top: '74%', size: 3, delay: '0.6s', duration: '4.5s', color: '#E86040', opacity: 0.48 },
  { id: 7, left: '78%', top: '20%', size: 2, delay: '0.2s', duration: '5.4s', color: '#F05048', opacity: 0.4 },
  { id: 8, left: '88%', top: '62%', size: 2.5, delay: '0.8s', duration: '4.7s', color: '#FFFFFF', opacity: 0.32 },
  { id: 9, left: '14%', top: '48%', size: 2, delay: '1.4s', duration: '5.1s', color: '#E86040', opacity: 0.34 },
  { id: 10, left: '86%', top: '36%', size: 2, delay: '1.2s', duration: '5.3s', color: '#F06848', opacity: 0.42 },
  { id: 11, left: '34%', top: '30%', size: 1.8, delay: '0.7s', duration: '4.4s', color: '#FFFFFF', opacity: 0.28 },
  { id: 12, left: '62%', top: '26%', size: 2.2, delay: '1.5s', duration: '5.0s', color: '#E86040', opacity: 0.36 },
  { id: 13, left: '48%', top: '84%', size: 2, delay: '1.0s', duration: '4.9s', color: '#F06848', opacity: 0.34 },
  { id: 14, left: '74%', top: '82%', size: 1.8, delay: '0.4s', duration: '5.6s', color: '#FFFFFF', opacity: 0.24 },
  { id: 15, left: '24%', top: '82%', size: 2.2, delay: '1.3s', duration: '4.8s', color: '#C84030', opacity: 0.38 },
  { id: 16, left: '91%', top: '16%', size: 2, delay: '0.9s', duration: '5.2s', color: '#F06848', opacity: 0.32 },
];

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
 * Animated Splash Screen tailored for the official transparent GETFITNOW EVENT PNG logo.
 * - Pure deep black background (#000000) so the crisp white lettering & terracotta track oval pop.
 * - Preserves the exact original image proportions, typography, and colors.
 * - Masked specular light sheen glides strictly across the opaque pixels of the logo silhouette.
 * - Real synchronized progress bar (never shows 100% artificially before app is ready).
 * - Immediate, single-fire "Passer" button in the top-right safe area.
 */
export function SplashScreen({
  realProgress,
  stageLabel,
  isAppReady,
  onComplete,
}: SplashScreenProps) {
  const [displayedProgress, setDisplayedProgress] = useState(0);
  const [showProgressBar, setShowProgressBar] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [isSkipped, setIsSkipped] = useState(false);
  const [logoLoaded, setLogoLoaded] = useState(false);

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
    }, 600);
    return () => {
      if (progressRevealTimeoutRef.current !== null) {
        window.clearTimeout(progressRevealTimeoutRef.current);
        progressRevealTimeoutRef.current = null;
      }
    };
  }, [prefersReducedMotion]);

  useEffect(() => {
    const effectiveMinDuration = prefersReducedMotion
      ? 600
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
      aria-label="Écran de lancement Get Fit Now Event"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[#000000] text-white select-none transition-all ${
        isExiting
          ? isSkipped
            ? 'opacity-0 duration-[240ms] ease-out pointer-events-none'
            : 'opacity-0 scale-[1.02] duration-[460ms] ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none'
          : 'opacity-100 scale-100 duration-300'
      }`}
    >
      {/* Subtle deep radial dusk lighting behind the logo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(232, 96, 64, 0.14) 0%, rgba(200, 64, 48, 0.05) 34%, rgba(0, 0, 0, 0) 68%)',
        }}
      />

      {/* Discrete luminous embers floating softly in the dark */}
      {!prefersReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          {AMBIENT_PARTICLES.map((particle) => (
            <span
              key={particle.id}
              className="splash-particle absolute rounded-full"
              style={{
                left: particle.left,
                top: particle.top,
                width: `${particle.size}px`,
                height: `${particle.size}px`,
                backgroundColor: particle.color,
                boxShadow: `0 0 ${particle.size * 4}px ${particle.color}`,
                ['--p-opacity' as string]: String(particle.opacity),
                animationDelay: particle.delay,
                animationDuration: particle.duration,
              }}
            />
          ))}
        </div>
      )}

      {/* Top-right plain text "Passer" button (no fill, no border, safe-area aware, 44px target) */}
      <button
        type="button"
        onClick={handleSkip}
        className="fixed z-10 inline-flex min-h-[44px] min-w-[44px] items-center justify-end px-2 text-[15px] font-medium tracking-[0.01em] text-white/70 transition-colors duration-150 hover:text-white active:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-[8px] cursor-pointer"
        style={{
          top: 'max(14px, env(safe-area-inset-top))',
          right: 'max(16px, env(safe-area-inset-right))',
        }}
      >
        Passer
      </button>

      {/* Main centered composition */}
      <div className="relative z-[1] flex w-full max-w-[700px] flex-col items-center justify-center px-4 sm:px-8 text-center">
        <div className="relative flex w-full items-center justify-center">
          {/* Animated elliptical track-orange glow centered behind the logo */}
          <div
            aria-hidden="true"
            className="splash-track-glow pointer-events-none absolute h-[180px] w-[88%] max-w-[560px] rounded-full sm:h-[230px]"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(240, 104, 72, 0.28) 0%, rgba(200, 64, 48, 0.1) 46%, rgba(0, 0, 0, 0) 76%)',
              filter: 'blur(28px)',
            }}
          />

          {/* Official transparent PNG logo — zero distortion, exact 16:9 ratio */}
          <div className="splash-logo-reveal relative w-full max-w-[360px] sm:max-w-[540px] md:max-w-[640px] aspect-[16/9]">
            <img
              src={SPLASH_LOGO_SRC}
              alt="Logo officiel Get Fit Now Event"
              width={1344}
              height={756}
              draggable={false}
              onLoad={() => setLogoLoaded(true)}
              className={`splash-logo-silhouette h-full w-full object-contain transition-opacity duration-500 ${
                logoLoaded ? 'opacity-100' : 'opacity-95'
              }`}
            />

            {/* Diagonal specular sheen strictly masked to the opaque logo silhouette */}
            {!prefersReducedMotion && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden"
                style={{
                  WebkitMaskImage: `url("${SPLASH_LOGO_SRC}")`,
                  WebkitMaskSize: 'contain',
                  WebkitMaskRepeat: 'no-repeat',
                  WebkitMaskPosition: 'center',
                  maskImage: `url("${SPLASH_LOGO_SRC}")`,
                  maskSize: 'contain',
                  maskRepeat: 'no-repeat',
                  maskPosition: 'center',
                }}
              >
                <div className="splash-logo-sheen absolute inset-y-0 -left-1/2 w-[55%]" />
              </div>
            )}
          </div>
        </div>

        {/* Native Synchronized Progress Bar */}
        <div className="mt-6 sm:mt-8 flex w-full justify-center px-2">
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
