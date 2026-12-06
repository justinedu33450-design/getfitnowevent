import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FastForward,
  Flame,
  Gauge,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipBack,
  SkipForward,
  Speech,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { ScheduledExerciseItem } from '../types';
import {
  formatExerciseParamsSummary,
  getExerciseCategoryMeta,
} from '../utils/exerciseLibrary';
import {
  ProgramTimerProfile,
  SessionTimerProgramContext,
  SessionTimerStep,
  TimerBlockRole,
  TimerStepKind,
  buildSessionTimerSteps,
  computeTimerRemainingSeconds,
  estimateExerciseBlockSeconds,
  findStepIndexForExerciseBlock,
  formatClockMmSs,
  formatElapsedMmSs,
  resolveProgramTimerProfile,
} from '../utils/sessionTimer';
import {
  buildPhaseAnnouncementText,
  cancelSpeech,
  isSpeechSynthesisSupported,
  playCountdownTickSound,
  playDynamicPhaseSound,
  playHalfwayBoostSound,
  speakFrenchText,
} from '../utils/timerAudio';

interface SessionTimerModalProps {
  title: string;
  subtitle?: string;
  objective?: string;
  exercises: ScheduledExerciseItem[];
  initialExerciseIndex?: number;
  programContext?: SessionTimerProgramContext;
  parsedFromText?: boolean;
  onClose: () => void;
  onMarkCompleted?: () => Promise<void> | void;
  onOpenVmaTest?: () => void;
  isCompleted?: boolean;
}

interface PhaseTheme {
  label: string;
  strokeHex: string;
  darkStrokeHex: string;
  glowBgClass: string;
  textAccentClass: string;
  trackRingClass: string;
  primaryBtnClass: string;
  iconType: 'flame' | 'gauge' | 'wind' | 'activity';
}

function getPhaseTheme(
  kind: TimerStepKind,
  blockRole: TimerBlockRole,
  profile: ProgramTimerProfile,
  customPhaseLabel?: string
): PhaseTheme {
  if (kind === 'prep') {
    return {
      label: customPhaseLabel || 'Préparation',
      strokeHex: '#d97706',
      darkStrokeHex: '#fbbf24',
      glowBgClass: 'bg-amber-500/10 dark:bg-amber-400/10',
      textAccentClass: 'text-amber-700 dark:text-amber-300',
      trackRingClass: 'border-amber-300/60 dark:border-amber-400/30',
      primaryBtnClass:
        'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-400 dark:text-[#0A0A0A] dark:hover:bg-amber-300',
      iconType: 'activity',
    };
  }

  if (kind === 'intra_pause') {
    return {
      label: customPhaseLabel || 'Pause',
      strokeHex: '#0284c7',
      darkStrokeHex: '#38bdf8',
      glowBgClass: 'bg-sky-500/10 dark:bg-sky-400/10',
      textAccentClass: 'text-sky-700 dark:text-sky-300',
      trackRingClass: 'border-sky-300/60 dark:border-sky-400/30',
      primaryBtnClass:
        'bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-400 dark:text-[#0A0A0A] dark:hover:bg-sky-300',
      iconType: 'wind',
    };
  }

  if (kind === 'round_rest' || kind === 'exercise_transition') {
    return {
      label:
        customPhaseLabel ||
        (kind === 'exercise_transition' ? 'Transition' : 'Repos'),
      strokeHex: '#4f46e5',
      darkStrokeHex: '#818cf8',
      glowBgClass: 'bg-indigo-500/10 dark:bg-indigo-400/10',
      textAccentClass: 'text-indigo-700 dark:text-indigo-300',
      trackRingClass: 'border-indigo-300/60 dark:border-indigo-400/30',
      primaryBtnClass:
        'bg-indigo-700 text-white hover:bg-indigo-800 dark:bg-indigo-400 dark:text-[#0A0A0A] dark:hover:bg-indigo-300',
      iconType: 'wind',
    };
  }

  if (blockRole === 'warmup') {
    return {
      label: customPhaseLabel || 'Échauffement',
      strokeHex: '#d97706',
      darkStrokeHex: '#fbbf24',
      glowBgClass: 'bg-amber-500/10 dark:bg-amber-400/10',
      textAccentClass: 'text-amber-700 dark:text-amber-300',
      trackRingClass: 'border-amber-300/60 dark:border-amber-400/30',
      primaryBtnClass:
        'bg-amber-600 text-white hover:bg-amber-700 dark:bg-amber-400 dark:text-[#0A0A0A] dark:hover:bg-amber-300',
      iconType: 'activity',
    };
  }

  if (blockRole === 'cooldown' || profile === 'mobility_recovery') {
    return {
      label:
        customPhaseLabel ||
        (blockRole === 'cooldown' ? 'Retour au calme' : 'Mobilité'),
      strokeHex: '#0d9488',
      darkStrokeHex: '#2dd4bf',
      glowBgClass: 'bg-teal-500/10 dark:bg-teal-400/10',
      textAccentClass: 'text-teal-700 dark:text-teal-300',
      trackRingClass: 'border-teal-300/60 dark:border-teal-400/30',
      primaryBtnClass:
        'bg-teal-700 text-white hover:bg-teal-800 dark:bg-teal-400 dark:text-[#0A0A0A] dark:hover:bg-teal-300',
      iconType: 'wind',
    };
  }

  if (profile === 'vma_test' && customPhaseLabel === 'Test VMA') {
    return {
      label: 'Test VMA · 6 min',
      strokeHex: '#0284c7',
      darkStrokeHex: '#38bdf8',
      glowBgClass: 'bg-sky-500/12 dark:bg-sky-400/12',
      textAccentClass: 'text-sky-700 dark:text-sky-300',
      trackRingClass: 'border-sky-300/70 dark:border-sky-400/35',
      primaryBtnClass:
        'bg-sky-700 text-white hover:bg-sky-800 dark:bg-sky-400 dark:text-[#0A0A0A] dark:hover:bg-sky-300',
      iconType: 'gauge',
    };
  }

  return {
    label: customPhaseLabel || 'Effort',
    strokeHex: '#059669',
    darkStrokeHex: '#4ADE80',
    glowBgClass: 'bg-emerald-500/12 dark:bg-[#4ADE80]/12',
    textAccentClass: 'text-emerald-700 dark:text-[#4ADE80]',
    trackRingClass: 'border-emerald-300/70 dark:border-[#4ADE80]/35',
    primaryBtnClass:
      'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E]',
    iconType: 'flame',
  };
}

const SOUND_PREF_KEY = 'ag_timer_sound_enabled';
const VOICE_PREF_KEY = 'ag_timer_voice_enabled';

function readBoolPref(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === 'true') return true;
    if (raw === 'false') return false;
  } catch {
    // Ignore storage access restrictions
  }
  return fallback;
}

function writeBoolPref(key: string, value: boolean) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value ? 'true' : 'false');
  } catch {
    // Ignore storage access restrictions
  }
}

const DIAL_RADIUS = 104;
const DIAL_CENTER = 130;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;
const TICK_INDICES = Array.from({ length: 60 }, (_, idx) => idx);

export function SessionTimerModal({
  title,
  subtitle,
  objective,
  exercises,
  initialExerciseIndex = 0,
  programContext,
  parsedFromText = false,
  onClose,
  onMarkCompleted,
  onOpenVmaTest,
  isCompleted = false,
}: SessionTimerModalProps) {
  const [workingExercises, setWorkingExercises] = useState<
    ScheduledExerciseItem[]
  >(() => exercises.map((ex) => ({ ...ex })));

  const effectiveContext = useMemo<SessionTimerProgramContext | undefined>(() => {
    if (!programContext && !objective) return undefined;
    return {
      ...programContext,
      objective: programContext?.objective || objective,
    };
  }, [objective, programContext]);

  const profileMeta = useMemo(
    () => resolveProgramTimerProfile(workingExercises, effectiveContext),
    [effectiveContext, workingExercises]
  );

  const steps = useMemo(
    () =>
      buildSessionTimerSteps(workingExercises, {
        programContext: effectiveContext,
      }),
    [effectiveContext, workingExercises]
  );

  const initialStepIdx = useMemo(() => {
    const safeBlockIdx = Math.min(
      Math.max(0, initialExerciseIndex),
      Math.max(0, workingExercises.length - 1)
    );
    return safeBlockIdx > 0
      ? findStepIndexForExerciseBlock(steps, safeBlockIdx)
      : 0;
    // Only compute initial index on first render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [stepIndex, setStepIndex] = useState(initialStepIdx);
  const [isRunning, setIsRunning] = useState(true);
  const [isFinished, setIsFinished] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(() =>
    readBoolPref(SOUND_PREF_KEY, true)
  );
  const [voiceEnabled, setVoiceEnabled] = useState(() =>
    readBoolPref(VOICE_PREF_KEY, false)
  );
  const speechSupported = useMemo(() => isSpeechSynthesisSupported(), []);
  const [mobilePlanExpanded, setMobilePlanExpanded] = useState(false);
  const [coachNotesExpanded, setCoachNotesExpanded] = useState(false);
  const [markingDone, setMarkingDone] = useState(false);
  const [markedDoneLocally, setMarkedDoneLocally] = useState(isCompleted);
  const [halfwayReached, setHalfwayReached] = useState(false);

  // Smooth 60fps progress & elapsed tracking
  const initialDurationMs =
    steps[initialStepIdx] && steps[initialStepIdx].durationSeconds > 0
      ? steps[initialStepIdx].durationSeconds * 1000
      : 0;
  const [stepDurationMs, setStepDurationMs] = useState(initialDurationMs);
  const [stepRemainingMs, setStepRemainingMs] = useState(initialDurationMs);
  const [repElapsedMs, setRepElapsedMs] = useState(0);
  const [totalElapsedMs, setTotalElapsedMs] = useState(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const speechTimeoutRef = useRef<number | null>(null);
  const lastBeepSecondRef = useRef<number | null>(null);
  const halfwayCueFiredRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number | null>(null);
  const stepRemainingRef = useRef<number>(initialDurationMs);
  const stepCompletedRef = useRef<boolean>(false);
  const activeExerciseRef = useRef<HTMLLIElement | null>(null);

  const currentStep: SessionTimerStep | null = steps[stepIndex] ?? null;
  const nextStep: SessionTimerStep | null = steps[stepIndex + 1] ?? null;

  const ensureAudioContext = useCallback(() => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtor) {
        try {
          audioCtxRef.current = new AudioCtor();
        } catch {
          return null;
        }
      }
    }
    return audioCtxRef.current;
  }, []);

  const clearScheduledSpeech = useCallback(() => {
    if (speechTimeoutRef.current !== null) {
      window.clearTimeout(speechTimeoutRef.current);
      speechTimeoutRef.current = null;
    }
    cancelSpeech();
  }, []);

  const scheduleSpeech = useCallback(
    (text: string, delayMs: number, rate?: number) => {
      if (!voiceEnabled || !speechSupported || !text.trim()) return;
      clearScheduledSpeech();
      if (delayMs <= 0) {
        speakFrenchText(text, rate ? { rate } : undefined);
        return;
      }
      speechTimeoutRef.current = window.setTimeout(() => {
        speechTimeoutRef.current = null;
        speakFrenchText(text, rate ? { rate } : undefined);
      }, delayMs);
    },
    [clearScheduledSpeech, speechSupported, voiceEnabled]
  );

  const emitPhaseCue = useCallback(
    (
      kind: TimerStepKind | 'finished',
      step?: SessionTimerStep | null,
      upcomingStep?: SessionTimerStep | null
    ) => {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(kind === 'finished' ? [90, 50, 120] : [55]);
        } catch {
          // Ignore vibration permissions
        }
      }
      if (soundEnabled) {
        const ctx = ensureAudioContext();
        playDynamicPhaseSound(
          ctx,
          kind,
          step?.blockRole,
          profileMeta.profile
        );
      }
      if (voiceEnabled && speechSupported) {
        const spoken = buildPhaseAnnouncementText(
          step ?? null,
          upcomingStep ?? null,
          kind
        );
        scheduleSpeech(spoken, soundEnabled ? 280 : 0);
      }
    },
    [
      ensureAudioContext,
      profileMeta.profile,
      scheduleSpeech,
      soundEnabled,
      speechSupported,
      voiceEnabled,
    ]
  );

  const emitHalfwayCue = useCallback(() => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([40, 40, 40]);
      } catch {
        // Ignore vibration permissions
      }
    }
    if (soundEnabled) {
      const ctx = ensureAudioContext();
      playHalfwayBoostSound(ctx);
    }
    if (voiceEnabled && speechSupported) {
      const spoken = buildPhaseAnnouncementText(null, null, 'halfway');
      scheduleSpeech(spoken, soundEnabled ? 240 : 0);
    }
  }, [
    ensureAudioContext,
    scheduleSpeech,
    soundEnabled,
    speechSupported,
    voiceEnabled,
  ]);

  const emitTickBeep = useCallback(
    (secondsLeft: number) => {
      if (soundEnabled) {
        const ctx = ensureAudioContext();
        playCountdownTickSound(ctx, secondsLeft);
      } else if (voiceEnabled && speechSupported) {
        speakFrenchText(String(secondsLeft), { rate: 1.18, pitch: 1.05 });
      }
    },
    [ensureAudioContext, soundEnabled, speechSupported, voiceEnabled]
  );

  const loadStep = useCallback(
    (targetIndex: number, keepRunning = true) => {
      if (targetIndex < 0) return;
      if (targetIndex >= steps.length) {
        setIsFinished(true);
        setIsRunning(false);
        emitPhaseCue('finished', null, null);
        return;
      }
      const next = steps[targetIndex];
      const afterNext = steps[targetIndex + 1] ?? null;
      const nextMs =
        next.durationSeconds > 0 ? next.durationSeconds * 1000 : 0;
      stepCompletedRef.current = false;
      stepRemainingRef.current = nextMs;
      halfwayCueFiredRef.current = false;
      setHalfwayReached(false);
      setStepIndex(targetIndex);
      setStepDurationMs(nextMs);
      setStepRemainingMs(nextMs);
      setRepElapsedMs(0);
      setIsFinished(false);
      setIsRunning(keepRunning);
      lastBeepSecondRef.current = null;
      lastFrameTimeRef.current = null;
      emitPhaseCue(next.kind, next, afterNext);
    },
    [emitPhaseCue, steps]
  );

  // Announce initial step when opening the timer
  useEffect(() => {
    const first = steps[initialStepIdx];
    if (!first) return;
    const timerId = window.setTimeout(() => {
      if (soundEnabled) {
        const ctx = ensureAudioContext();
        playDynamicPhaseSound(
          ctx,
          first.kind,
          first.blockRole,
          profileMeta.profile
        );
      }
      if (voiceEnabled && speechSupported) {
        const spoken = buildPhaseAnnouncementText(
          first,
          steps[initialStepIdx + 1] ?? null,
          first.kind
        );
        speakFrenchText(spoken);
      }
    }, 120);
    return () => {
      window.clearTimeout(timerId);
    };
    // Only fire once on initial modal open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Close on Escape key without closing parent modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  // Clean up AudioContext & SpeechSynthesis on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (speechTimeoutRef.current !== null) {
        window.clearTimeout(speechTimeoutRef.current);
      }
      cancelSpeech();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        void audioCtxRef.current.close().catch(() => undefined);
      }
    };
  }, []);

  // Scroll current exercise into view inside the exercise list
  useEffect(() => {
    activeExerciseRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  }, [currentStep?.exerciseIndex]);

  // 60fps requestAnimationFrame tick loop
  useEffect(() => {
    if (!isRunning || isFinished || !currentStep) {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameTimeRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = now;
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }
      const delta = Math.min(250, Math.max(0, now - lastFrameTimeRef.current));
      lastFrameTimeRef.current = now;

      if (stepCompletedRef.current) return;

      setTotalElapsedMs((prev) => prev + delta);

      if (currentStep.kind === 'work_reps') {
        setRepElapsedMs((prev) => prev + delta);
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }

      const nextRemaining = stepRemainingRef.current - delta;
      const clampedRemaining = Math.max(0, nextRemaining);
      stepRemainingRef.current = clampedRemaining;
      setStepRemainingMs(clampedRemaining);

      if (
        profileMeta.enableHalfwayCue &&
        !halfwayCueFiredRef.current &&
        currentStep.kind === 'work_timed' &&
        stepDurationMs >= 180_000 &&
        clampedRemaining <= stepDurationMs / 2 &&
        clampedRemaining > 5_000
      ) {
        halfwayCueFiredRef.current = true;
        setHalfwayReached(true);
        emitHalfwayCue();
      }

      const ceilSec = Math.ceil(clampedRemaining / 1000);
      if (
        ceilSec >= 1 &&
        ceilSec <= 3 &&
        lastBeepSecondRef.current !== ceilSec
      ) {
        lastBeepSecondRef.current = ceilSec;
        emitTickBeep(ceilSec);
      }

      if (nextRemaining <= 0) {
        stepCompletedRef.current = true;
        loadStep(stepIndex + 1, true);
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastFrameTimeRef.current = null;
    };
  }, [
    currentStep,
    emitHalfwayCue,
    emitTickBeep,
    isFinished,
    isRunning,
    loadStep,
    profileMeta.enableHalfwayCue,
    stepDurationMs,
    stepIndex,
  ]);

  const handleTogglePlayPause = () => {
    ensureAudioContext();
    if (isFinished) {
      setTotalElapsedMs(0);
      loadStep(0, true);
      return;
    }
    setIsRunning((prev) => {
      if (prev) {
        clearScheduledSpeech();
      }
      return !prev;
    });
  };

  const handleAdjustStepSeconds = (deltaSec: number) => {
    ensureAudioContext();
    const deltaMs = deltaSec * 1000;
    const nextRemaining = Math.max(1000, stepRemainingRef.current + deltaMs);
    stepRemainingRef.current = nextRemaining;
    setStepDurationMs((prev) => Math.max(nextRemaining, prev + deltaMs));
    setStepRemainingMs(nextRemaining);
  };

  const handleJumpToExercise = (exIdx: number) => {
    ensureAudioContext();
    const targetIdx = findStepIndexForExerciseBlock(steps, exIdx);
    loadStep(targetIdx, true);
  };

  const applyUpdatedBlocks = (
    nextBlocks: ScheduledExerciseItem[],
    nextFocusBlockIdx: number
  ) => {
    const nextSteps = buildSessionTimerSteps(nextBlocks, {
      programContext: effectiveContext,
    });
    const clampedIdx = Math.min(
      Math.max(0, nextFocusBlockIdx),
      Math.max(0, nextBlocks.length - 1)
    );
    const nextStepIdx = findStepIndexForExerciseBlock(nextSteps, clampedIdx);
    const targetStep = nextSteps[nextStepIdx];
    const nextMs =
      targetStep && targetStep.durationSeconds > 0
        ? targetStep.durationSeconds * 1000
        : 0;
    setWorkingExercises(nextBlocks);
    stepCompletedRef.current = false;
    stepRemainingRef.current = nextMs;
    halfwayCueFiredRef.current = false;
    setHalfwayReached(false);
    setStepIndex(nextStepIdx);
    setStepDurationMs(nextMs);
    setStepRemainingMs(nextMs);
    setRepElapsedMs(0);
    setIsFinished(false);
    lastBeepSecondRef.current = null;
    lastFrameTimeRef.current = null;
  };

  const handleMoveBlock = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= workingExercises.length) return;
    const activeBlockIdx = currentStep?.exerciseIndex ?? 0;
    const nextBlocks = [...workingExercises];
    const [moved] = nextBlocks.splice(index, 1);
    nextBlocks.splice(target, 0, moved);
    const nextActiveIdx =
      activeBlockIdx === index
        ? target
        : activeBlockIdx === target
          ? index
          : activeBlockIdx;
    applyUpdatedBlocks(nextBlocks, nextActiveIdx);
  };

  const handleDuplicateBlock = (index: number) => {
    if (workingExercises.length >= 25) return;
    const activeBlockIdx = currentStep?.exerciseIndex ?? 0;
    const copy: ScheduledExerciseItem = {
      ...workingExercises[index],
      exerciseId: `${workingExercises[index].exerciseId}-copy-${Date.now().toString(36)}`,
    };
    const nextBlocks = [...workingExercises];
    nextBlocks.splice(index + 1, 0, copy);
    const nextActiveIdx = activeBlockIdx > index ? activeBlockIdx + 1 : activeBlockIdx;
    applyUpdatedBlocks(nextBlocks, nextActiveIdx);
  };

  const handleRemoveBlock = (index: number) => {
    if (workingExercises.length <= 1) return;
    const activeBlockIdx = currentStep?.exerciseIndex ?? 0;
    const nextBlocks = workingExercises.filter((_, idx) => idx !== index);
    const nextActiveIdx =
      activeBlockIdx > index
        ? activeBlockIdx - 1
        : Math.min(activeBlockIdx, nextBlocks.length - 1);
    applyUpdatedBlocks(nextBlocks, nextActiveIdx);
  };

  const handleReset = () => {
    ensureAudioContext();
    setTotalElapsedMs(0);
    loadStep(0, true);
  };

  const handleCompleteWorkoutMark = async () => {
    if (!onMarkCompleted || markingDone) return;
    setMarkingDone(true);
    try {
      await onMarkCompleted();
      setMarkedDoneLocally(true);
    } finally {
      setMarkingDone(false);
    }
  };

  const phaseTheme = currentStep
    ? getPhaseTheme(
        currentStep.kind,
        currentStep.blockRole,
        profileMeta.profile,
        currentStep.phaseLabel
      )
    : getPhaseTheme('work_timed', 'main', profileMeta.profile);

  const isTimedStep = Boolean(currentStep && currentStep.kind !== 'work_reps');
  const progress =
    isTimedStep && stepDurationMs > 0
      ? Math.min(1, Math.max(0, 1 - stepRemainingMs / stepDurationMs))
      : currentStep?.kind === 'work_reps'
        ? 1
        : 0;
  const strokeOffset = DIAL_CIRCUMFERENCE * (1 - progress);
  const angleRad = progress * 2 * Math.PI - Math.PI / 2;
  const dotX = DIAL_CENTER + DIAL_RADIUS * Math.cos(angleRad);
  const dotY = DIAL_CENTER + DIAL_RADIUS * Math.sin(angleRad);
  const activeTickCount = Math.round(progress * 60);
  const remainingWholeSeconds = Math.max(0, Math.ceil(stepRemainingMs / 1000));
  const formattedClock = formatClockMmSs(remainingWholeSeconds);
  const isFinalThreeSeconds =
    isTimedStep &&
    isRunning &&
    remainingWholeSeconds >= 1 &&
    remainingWholeSeconds <= 3;

  const isRestOrPause =
    currentStep?.kind === 'intra_pause' ||
    currentStep?.kind === 'round_rest' ||
    currentStep?.kind === 'exercise_transition';
  const isEffortPhase =
    currentStep?.kind === 'work_timed' ||
    currentStep?.kind === 'work_reps' ||
    currentStep?.kind === 'prep';

  const totalRemainingSeconds = useMemo(
    () =>
      isFinished
        ? 0
        : computeTimerRemainingSeconds(steps, stepIndex, stepRemainingMs),
    [isFinished, stepIndex, stepRemainingMs, steps]
  );

  const totalRoundsInSession = useMemo(
    () =>
      workingExercises.reduce(
        (sum, ex) => sum + Math.max(1, Math.round(ex.setsOrRounds || 1)),
        0
      ),
    [workingExercises]
  );

  const hasProgramBanner = Boolean(
    effectiveContext?.focusLabel ||
      effectiveContext?.targetPaceLabel ||
      effectiveContext?.phaseLabel ||
      effectiveContext?.objective ||
      effectiveContext?.vmaKmh ||
      effectiveContext?.coachNotes ||
      parsedFromText
  );

  const PhaseIcon =
    phaseTheme.iconType === 'gauge'
      ? Gauge
      : phaseTheme.iconType === 'wind'
        ? Wind
        : phaseTheme.iconType === 'activity'
          ? Activity
          : Flame;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-timer-title"
      className="fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/70 p-0 backdrop-blur-sm dark:bg-black/80 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[20px] border border-slate-200 bg-white shadow-2xl dark:border-[#262626] dark:bg-[#141414] sm:rounded-[20px]"
      >
        {/* Mobile grab bar */}
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-300 dark:bg-[#2E2E2E] sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 dark:border-[#262626] sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-[#8E8E8E]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-[#4ADE80]">
                <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                {profileMeta.label}
              </span>
              {(effectiveContext?.weekLabel || subtitle) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">
                    {effectiveContext?.weekLabel || subtitle}
                  </span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Écoulé {formatElapsedMmSs(totalElapsedMs / 1000)}
              </span>
              {!isFinished && totalRemainingSeconds > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    Restant ~{formatClockMmSs(totalRemainingSeconds)}
                  </span>
                </>
              )}
            </div>
            <h2
              id="session-timer-title"
              className="mt-1 truncate font-display text-base font-bold text-slate-900 dark:text-[#E5E5E5] sm:text-lg"
            >
              {title}
            </h2>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {speechSupported && (
              <button
                type="button"
                onClick={() => {
                  const nextVal = !voiceEnabled;
                  setVoiceEnabled(nextVal);
                  writeBoolPref(VOICE_PREF_KEY, nextVal);
                  if (nextVal) {
                    speakFrenchText('Annonce vocale activée');
                  } else {
                    clearScheduledSpeech();
                  }
                }}
                aria-pressed={voiceEnabled}
                aria-label={
                  voiceEnabled
                    ? 'Désactiver les annonces vocales'
                    : 'Activer les annonces vocales'
                }
                title={
                  voiceEnabled
                    ? 'Annonces vocales activées (exercice, pause et repos final)'
                    : 'Activer le guidage vocal'
                }
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                  voiceEnabled
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-[#4ADE80]/40 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/20'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#A3A3A3] dark:hover:bg-[#262626]'
                }`}
              >
                <Speech className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Voix</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const ctx = ensureAudioContext();
                const nextVal = !soundEnabled;
                setSoundEnabled(nextVal);
                writeBoolPref(SOUND_PREF_KEY, nextVal);
                if (nextVal && ctx) {
                  playDynamicPhaseSound(ctx, 'prep');
                }
              }}
              aria-pressed={soundEnabled}
              aria-label={
                soundEnabled
                  ? 'Couper les signaux sonores'
                  : 'Activer les signaux sonores'
              }
              title={
                soundEnabled
                  ? 'Signaux sonores dynamiques activés'
                  : 'Signaux sonores coupés'
              }
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                soundEnabled
                  ? 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626]'
                  : 'border-slate-200 bg-white text-slate-400 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#737373] dark:hover:bg-[#262626]'
              }`}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Son</span>
            </button>
            <button
              type="button"
              onClick={() => {
                clearScheduledSpeech();
                onClose();
              }}
              aria-label="Fermer le chronomètre"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[10px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-[#A3A3A3] dark:hover:bg-[#1F1F1F] dark:hover:text-[#E5E5E5] cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main body */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {steps.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600 dark:text-[#A3A3A3]">
              Aucun exercice disponible pour lancer le chronomètre.
            </div>
          ) : isFinished ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center sm:py-14">
              <div className="relative flex h-36 w-36 items-center justify-center">
                <div className="timer-breath-ring absolute inset-0 rounded-full border-2 border-emerald-400/50 dark:border-[#4ADE80]/40" />
                <svg
                  viewBox="0 0 120 120"
                  className="h-32 w-32"
                  aria-hidden="true"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    className="stroke-emerald-100 dark:stroke-[#4ADE80]/20"
                    strokeWidth="8"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    className="stroke-emerald-600 dark:stroke-[#4ADE80]"
                    strokeWidth="8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M38 61 L53 76 L83 45"
                    fill="none"
                    className="timer-check-draw stroke-emerald-700 dark:stroke-[#4ADE80]"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <h3 className="mt-5 font-display text-2xl font-bold text-slate-900 dark:text-[#E5E5E5]">
                {effectiveContext?.isVmaTest
                  ? 'Test VMA terminé'
                  : effectiveContext?.isRaceDay
                    ? 'Course objectif terminée'
                    : 'Séance terminée'}
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-slate-600 dark:text-[#A3A3A3]">
                {effectiveContext?.isVmaTest
                  ? 'Relevez la distance parcourue pendant vos 6 minutes d’effort régulier, puis saisissez votre résultat pour calibrer vos allures.'
                  : effectiveContext?.isRaceDay
                    ? 'Félicitations ! Vous avez accompli votre course objectif jusqu’au bout.'
                    : 'Bravo ! Tous les blocs, répétitions et phases de récupération du programme ont été complétés.'}
              </p>

              <div className="mt-6 grid w-full max-w-md grid-cols-3 gap-2.5 rounded-[14px] border border-slate-200 bg-slate-50 p-3.5 dark:border-[#262626] dark:bg-[#1B1B1B]">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                    Durée totale
                  </p>
                  <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums dark:text-[#E5E5E5]">
                    {formatElapsedMmSs(totalElapsedMs / 1000)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                    Blocs / Exercices
                  </p>
                  <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums dark:text-[#E5E5E5]">
                    {workingExercises.length}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                    Séries réalisées
                  </p>
                  <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums dark:text-[#E5E5E5]">
                    {totalRoundsInSession}
                  </p>
                </div>
              </div>

              <div className="mt-7 flex w-full max-w-md flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:justify-center">
                {effectiveContext?.isVmaTest && onOpenVmaTest && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenVmaTest();
                    }}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] bg-sky-700 px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-sky-800 active:scale-[0.98] dark:bg-sky-400 dark:text-[#0A0A0A] dark:hover:bg-sky-300 cursor-pointer"
                  >
                    <Gauge className="h-4 w-4" aria-hidden="true" />
                    <span>Enregistrer ma distance VMA</span>
                  </button>
                )}
                {onMarkCompleted && !markedDoneLocally && !effectiveContext?.isVmaTest && (
                  <button
                    type="button"
                    disabled={markingDone}
                    onClick={() => void handleCompleteWorkoutMark()}
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-emerald-800 active:scale-[0.98] disabled:opacity-60 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {markingDone ? 'Validation...' : 'Valider la séance'}
                  </button>
                )}
                {markedDoneLocally && onMarkCompleted && (
                  <div className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-800 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Séance marquée comme terminée
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Recommencer
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-[12px] bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-[#262626] dark:text-[#E5E5E5] dark:hover:bg-[#333333] cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr]">
              {/* Left: Animated Chronometer & Active Step */}
              <div className="flex flex-col justify-between p-4 sm:p-6">
                <div className="space-y-3.5">
                  {/* Program-Adapted Context Strip */}
                  {hasProgramBanner && (
                    <div className="rounded-[12px] border border-slate-200 bg-slate-50/75 px-3.5 py-2.5 dark:border-[#262626] dark:bg-[#191919]">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                          {(effectiveContext?.focusLabel ||
                            effectiveContext?.objective) && (
                            <span className="font-semibold text-slate-900 dark:text-[#E5E5E5]">
                              {effectiveContext.focusLabel ||
                                effectiveContext.objective}
                            </span>
                          )}
                          {effectiveContext?.vmaKmh && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-slate-400 dark:text-[#525252]"
                              >
                                ·
                              </span>
                              <span className="font-medium text-slate-600 tabular-nums dark:text-[#A3A3A3]">
                                VMA {effectiveContext.vmaKmh.toFixed(1)} km/h
                              </span>
                            </>
                          )}
                          {parsedFromText && (
                            <span className="text-slate-600 dark:text-[#A3A3A3]">
                              Séance structurée depuis la description
                            </span>
                          )}
                        </div>
                        {effectiveContext?.targetPaceLabel && (
                          <span className="font-semibold text-emerald-700 tabular-nums dark:text-[#4ADE80]">
                            {effectiveContext.targetPaceLabel}
                          </span>
                        )}
                      </div>

                      {(effectiveContext?.phaseLabel ||
                        effectiveContext?.targetPaceRangeLabel ||
                        effectiveContext?.coachNotes) && (
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                          <span className="truncate">
                            {[
                              effectiveContext.phaseLabel,
                              effectiveContext.targetPaceRangeLabel,
                            ]
                              .filter(Boolean)
                              .join(' · ') || profileMeta.summary}
                          </span>
                          {effectiveContext.coachNotes && (
                            <button
                              type="button"
                              onClick={() =>
                                setCoachNotesExpanded((prev) => !prev)
                              }
                              className="shrink-0 font-semibold text-slate-700 underline underline-offset-2 hover:text-slate-900 dark:text-[#D4D4D4] dark:hover:text-white cursor-pointer"
                            >
                              {coachNotesExpanded
                                ? 'Masquer consignes'
                                : 'Consignes coach'}
                            </button>
                          )}
                        </div>
                      )}

                      {coachNotesExpanded && effectiveContext?.coachNotes && (
                        <p className="mt-2 border-t border-slate-200/80 pt-2 text-xs leading-relaxed text-slate-600 dark:border-[#262626] dark:text-[#B3B3B3]">
                          {effectiveContext.coachNotes}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Top progress track across exercise blocks */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-[#8E8E8E]">
                      <span className="font-medium tabular-nums">
                        Bloc {(currentStep?.exerciseIndex ?? 0) + 1} sur{' '}
                        {workingExercises.length}
                      </span>
                      <span className="tabular-nums">
                        Étape {stepIndex + 1}/{steps.length}
                      </span>
                    </div>
                    <div
                      className="grid gap-1"
                      style={{
                        gridTemplateColumns: `repeat(${workingExercises.length}, minmax(0, 1fr))`,
                      }}
                    >
                      {workingExercises.map((ex, idx) => {
                        const activeExIdx = currentStep?.exerciseIndex ?? 0;
                        const isPast = idx < activeExIdx;
                        const isActive = idx === activeExIdx;
                        return (
                          <button
                            key={`${ex.exerciseId}-${idx}`}
                            type="button"
                            onClick={() => handleJumpToExercise(idx)}
                            title={`Bloc ${idx + 1} : ${ex.name}`}
                            aria-label={`Aller au bloc ${idx + 1} : ${ex.name}`}
                            className={`h-2 rounded-[4px] transition-colors cursor-pointer ${
                              isPast
                                ? 'bg-emerald-600 dark:bg-[#4ADE80]'
                                : isActive
                                  ? 'bg-emerald-500/80 dark:bg-[#4ADE80]/80'
                                  : 'bg-slate-200 hover:bg-slate-300 dark:bg-[#262626] dark:hover:bg-[#383838]'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  {/* Animated Dial */}
                  <div
                    key={currentStep?.id}
                    className="timer-step-enter flex flex-col items-center py-0.5"
                  >
                    <div className="relative flex h-[238px] w-[238px] items-center justify-center sm:h-[258px] sm:w-[258px]">
                      {/* Breathing ambient ring when running effort/prep */}
                      {isRunning && isEffortPhase && (
                        <div
                          aria-hidden="true"
                          className={`timer-breath-ring pointer-events-none absolute inset-3 rounded-full border-2 ${phaseTheme.trackRingClass} ${phaseTheme.glowBgClass}`}
                        />
                      )}

                      <svg
                        viewBox="0 0 260 260"
                        className="h-full w-full overflow-visible"
                        aria-hidden="true"
                      >
                        {/* Outer 60 radial tick marks */}
                        {TICK_INDICES.map((tick) => {
                          const theta = (tick / 60) * 2 * Math.PI - Math.PI / 2;
                          const rInner = 117;
                          const rOuter = tick % 5 === 0 ? 125 : 122;
                          const x1 = DIAL_CENTER + rInner * Math.cos(theta);
                          const y1 = DIAL_CENTER + rInner * Math.sin(theta);
                          const x2 = DIAL_CENTER + rOuter * Math.cos(theta);
                          const y2 = DIAL_CENTER + rOuter * Math.sin(theta);
                          const isLit =
                            currentStep?.kind === 'work_reps'
                              ? isRunning
                              : tick <= activeTickCount;
                          return (
                            <line
                              key={tick}
                              x1={x1}
                              y1={y1}
                              x2={x2}
                              y2={y2}
                              strokeWidth={tick % 5 === 0 ? 2.2 : 1.3}
                              strokeLinecap="round"
                              className={
                                isLit
                                  ? 'stroke-slate-700 dark:stroke-[#E5E5E5] transition-opacity duration-150'
                                  : 'stroke-slate-200 dark:stroke-[#2A2A2A]'
                              }
                            />
                          );
                        })}

                        {/* Base Track */}
                        <circle
                          cx={DIAL_CENTER}
                          cy={DIAL_CENTER}
                          r={DIAL_RADIUS}
                          fill="none"
                          strokeWidth="12"
                          className="stroke-slate-100 dark:stroke-[#222222]"
                        />

                        {/* Animated Progress Ring */}
                        <circle
                          cx={DIAL_CENTER}
                          cy={DIAL_CENTER}
                          r={DIAL_RADIUS}
                          fill="none"
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeDasharray={DIAL_CIRCUMFERENCE}
                          strokeDashoffset={strokeOffset}
                          transform={`rotate(-90 ${DIAL_CENTER} ${DIAL_CENTER})`}
                          className="dark:hidden"
                          style={{ stroke: phaseTheme.strokeHex }}
                        />
                        <circle
                          cx={DIAL_CENTER}
                          cy={DIAL_CENTER}
                          r={DIAL_RADIUS}
                          fill="none"
                          strokeWidth="12"
                          strokeLinecap="round"
                          strokeDasharray={DIAL_CIRCUMFERENCE}
                          strokeDashoffset={strokeOffset}
                          transform={`rotate(-90 ${DIAL_CENTER} ${DIAL_CENTER})`}
                          className="hidden dark:block"
                          style={{ stroke: phaseTheme.darkStrokeHex }}
                        />

                        {/* Orbiting indicator bead on timed phases */}
                        {isTimedStep && progress > 0 && progress < 1 && (
                          <>
                            <circle
                              cx={dotX}
                              cy={dotY}
                              r="7"
                              className="fill-white stroke-slate-900/15 dark:hidden"
                              strokeWidth="2"
                            />
                            <circle
                              cx={dotX}
                              cy={dotY}
                              r="7"
                              className="hidden fill-[#141414] stroke-white/40 dark:block"
                              strokeWidth="2"
                            />
                          </>
                        )}
                      </svg>

                      {/* Center numerical readout */}
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold tracking-wide uppercase ${phaseTheme.textAccentClass}`}
                        >
                          <PhaseIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {phaseTheme.label}
                        </span>

                        {currentStep?.kind === 'work_reps' ? (
                          <>
                            <div className="mt-1 font-display text-4xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-[#E5E5E5] sm:text-5xl">
                              {currentStep.targetReps && currentStep.targetReps > 0
                                ? `${currentStep.targetReps} rép.`
                                : formatElapsedMmSs(repElapsedMs / 1000)}
                            </div>
                            <div className="mt-1 text-xs font-medium text-slate-500 tabular-nums dark:text-[#A3A3A3]">
                              {currentStep.targetReps && currentStep.targetReps > 0
                                ? `Temps série : ${formatElapsedMmSs(repElapsedMs / 1000)}`
                                : 'Chrono libre'}
                            </div>
                          </>
                        ) : (
                          <>
                            <div
                              key={
                                isFinalThreeSeconds
                                  ? `tick-${remainingWholeSeconds}`
                                  : 'steady'
                              }
                              className={`mt-1 font-display font-bold tracking-tight tabular-nums ${
                                formattedClock.length > 5
                                  ? 'text-4xl sm:text-[42px]'
                                  : 'text-5xl sm:text-[54px]'
                              } ${
                                isFinalThreeSeconds
                                  ? 'timer-tick-pop text-rose-600 dark:text-rose-400'
                                  : 'text-slate-900 dark:text-[#E5E5E5]'
                              }`}
                            >
                              {formattedClock}
                            </div>
                            <div className="mt-1 text-xs font-medium text-slate-500 tabular-nums dark:text-[#A3A3A3]">
                              {halfwayReached
                                ? 'Mi-parcours passé'
                                : `Tour ${currentStep?.roundIndex}/${currentStep?.totalRounds}${
                                    currentStep?.totalIntervals
                                      ? ` · Rép. ${currentStep.intervalIndex}/${currentStep.totalIntervals}`
                                      : ''
                                  }`}
                            </div>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Current Exercise Spotlight */}
                    <div className="mt-2 w-full max-w-md text-center">
                      <h3 className="font-display text-lg font-bold text-slate-900 dark:text-[#E5E5E5] sm:text-xl">
                        {currentStep?.exerciseName}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-[#A3A3A3]">
                        {currentStep?.instruction}
                      </p>
                      {currentStep?.stepPaceHint && (
                        <p className="mt-1.5 text-xs font-semibold text-emerald-700 tabular-nums dark:text-[#4ADE80]">
                          {currentStep.stepPaceHint}
                        </p>
                      )}
                      {currentStep?.exerciseNotes && (
                        <p className="mt-2 rounded-[10px] border border-slate-200/80 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#CCCCCC]">
                          {currentStep.exerciseNotes}
                        </p>
                      )}
                      {nextStep && (
                        <p className="mt-2.5 text-xs text-slate-500 dark:text-[#8E8E8E]">
                          À suivre :{' '}
                          <span className="font-semibold text-slate-700 dark:text-[#D4D4D4]">
                            {nextStep.phaseLabel}
                            {nextStep.durationSeconds > 0
                              ? ` (${formatClockMmSs(nextStep.durationSeconds)})`
                              : nextStep.targetReps
                                ? ` (${nextStep.targetReps} rép.)`
                                : ''}{' '}
                            · {nextStep.exerciseName}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Bottom Touch Controls */}
                <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4 dark:border-[#262626]">
                  <div className="flex flex-wrap items-center gap-2">
                    {currentStep?.kind === 'work_reps' ? (
                      <button
                        type="button"
                        onClick={() => {
                          ensureAudioContext();
                          loadStep(stepIndex + 1, true);
                        }}
                        className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[12px] px-5 py-2.5 text-sm font-semibold transition-transform active:scale-[0.98] cursor-pointer ${phaseTheme.primaryBtnClass}`}
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {currentStep.targetReps && currentStep.targetReps > 0
                            ? 'Tour terminé · Suite'
                            : nextStep
                              ? 'Étape terminée · Suite'
                              : 'Terminer la séance'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleTogglePlayPause}
                        className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[12px] px-5 py-2.5 text-sm font-semibold transition-transform active:scale-[0.98] cursor-pointer ${phaseTheme.primaryBtnClass}`}
                      >
                        {isRunning ? (
                          <>
                            <Pause className="h-4 w-4" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-4 w-4" aria-hidden="true" />
                            <span>Reprendre</span>
                          </>
                        )}
                      </button>
                    )}

                    {isRestOrPause && (
                      <>
                        {remainingWholeSeconds > 20 && (
                          <button
                            type="button"
                            onClick={() => handleAdjustStepSeconds(-15)}
                            aria-label="Retirer 15 secondes de récupération"
                            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1 rounded-[12px] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="tabular-nums">15 s</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAdjustStepSeconds(15)}
                          aria-label="Ajouter 15 secondes de récupération"
                          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1 rounded-[12px] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span className="tabular-nums">15 s</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      disabled={stepIndex === 0}
                      onClick={() => loadStep(stepIndex - 1, isRunning)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:hover:bg-[#242424] cursor-pointer"
                    >
                      <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Précédent</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:hover:bg-[#242424] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Réinitialiser</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => loadStep(stepIndex + 1, true)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#E5E5E5] dark:hover:bg-[#242424] cursor-pointer"
                    >
                      {currentStep?.kind === 'prep' || isRestOrPause ? (
                        <>
                          <FastForward
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Passer</span>
                        </>
                      ) : (
                        <>
                          <SkipForward
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Suivant</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {/* Right (desktop) / Collapsible (mobile): Manageable Exercise Blocks */}
              <div className="border-t border-slate-200 bg-slate-50/70 dark:border-[#262626] dark:bg-[#101010] lg:border-t-0 lg:border-l">
                <button
                  type="button"
                  onClick={() => setMobilePlanExpanded((prev) => !prev)}
                  className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left text-xs font-semibold text-slate-700 dark:text-[#E5E5E5] lg:hidden cursor-pointer"
                >
                  <span>
                    Blocs de la séance ({workingExercises.length} bloc
                    {workingExercises.length > 1 ? 's' : ''})
                  </span>
                  {mobilePlanExpanded ? (
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>

                <div
                  className={`${
                    mobilePlanExpanded ? 'block' : 'hidden'
                  } max-h-[380px] space-y-3 overflow-y-auto px-4 pb-4 lg:block lg:max-h-[580px] lg:p-5`}
                >
                  <div className="hidden lg:block">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-[#E5E5E5]">
                      Blocs de la séance ({workingExercises.length})
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                      {effectiveContext?.programTitle
                        ? effectiveContext.programTitle
                        : 'Cliquez sur un bloc pour y accéder ou réorganisez l’ordre.'}
                    </p>
                  </div>

                  <ol className="space-y-2">
                    {workingExercises.map((ex, idx) => {
                      const activeIdx = currentStep?.exerciseIndex ?? 0;
                      const isDone = idx < activeIdx;
                      const isCurrent = idx === activeIdx;
                      const catMeta = getExerciseCategoryMeta(ex.category);
                      const blockEstSec = estimateExerciseBlockSeconds(
                        ex,
                        effectiveContext
                      );
                      return (
                        <li
                          key={`${ex.exerciseId}-${idx}`}
                          ref={isCurrent ? activeExerciseRef : undefined}
                          className={`rounded-[12px] border p-3 transition-colors ${
                            isCurrent
                              ? 'border-emerald-500 bg-white shadow-xs dark:border-[#4ADE80]/60 dark:bg-[#191919]'
                              : isDone
                                ? 'border-slate-200/70 bg-white/60 opacity-75 hover:opacity-100 dark:border-[#222222] dark:bg-[#151515]'
                                : 'border-slate-200/80 bg-white hover:border-slate-300 dark:border-[#242424] dark:bg-[#161616] dark:hover:border-[#333333]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleJumpToExercise(idx)}
                            className="w-full text-left cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className={`inline-flex h-5 shrink-0 items-center justify-center rounded-[6px] px-1.5 text-[10px] font-bold tabular-nums ${
                                    isCurrent
                                      ? 'bg-emerald-700 text-white dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                                      : isDone
                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-[#4ADE80]/20 dark:text-[#4ADE80]'
                                        : 'bg-slate-100 text-slate-600 dark:bg-[#262626] dark:text-[#A3A3A3]'
                                  }`}
                                >
                                  {isDone ? (
                                    <Check
                                      className="h-3 w-3"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    `Bloc ${idx + 1}`
                                  )}
                                </span>
                                <span className="truncate text-xs font-semibold text-slate-900 dark:text-[#E5E5E5]">
                                  {ex.name}
                                </span>
                              </div>
                              <span className="shrink-0 text-[10px] font-medium text-slate-500 tabular-nums dark:text-[#8E8E8E]">
                                {blockEstSec > 0
                                  ? `~${formatClockMmSs(blockEstSec)}`
                                  : catMeta.shortLabel}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] font-semibold text-emerald-700 tabular-nums dark:text-[#4ADE80]">
                              {formatExerciseParamsSummary(ex)}
                            </p>
                          </button>

                          <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-[#222222]">
                            <button
                              type="button"
                              onClick={() => handleJumpToExercise(idx)}
                              className={`inline-flex min-h-[28px] items-center gap-1 rounded-[6px] px-2 py-0.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                                isCurrent
                                  ? 'bg-emerald-50 text-emerald-800 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]'
                                  : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 dark:bg-[#222222] dark:text-[#D4D4D4] dark:hover:bg-[#4ADE80]/15 dark:hover:text-[#4ADE80]'
                              }`}
                            >
                              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                              <span>{isCurrent ? 'En cours' : 'Lancer ce bloc'}</span>
                            </button>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveBlock(idx, -1)}
                                aria-label={`Monter le bloc ${idx + 1}`}
                                title="Monter"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === workingExercises.length - 1}
                                onClick={() => handleMoveBlock(idx, 1)}
                                aria-label={`Descendre le bloc ${idx + 1}`}
                                title="Descendre"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateBlock(idx)}
                                aria-label={`Dupliquer le bloc ${idx + 1}`}
                                title="Dupliquer ce bloc"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
                              >
                                <Copy className="h-3 w-3" aria-hidden="true" />
                              </button>
                              {workingExercises.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveBlock(idx)}
                                  aria-label={`Retirer le bloc ${idx + 1}`}
                                  title="Retirer ce bloc"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-[#262626] dark:bg-[#1B1B1B] dark:text-[#8E8E8E] dark:hover:bg-rose-950/40 dark:hover:text-rose-400 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
