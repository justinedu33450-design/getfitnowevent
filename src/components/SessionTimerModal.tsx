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
      strokeHex: '#FF9500',
      darkStrokeHex: '#FF9F0A',
      glowBgClass: 'bg-[#FF9500]/10 dark:bg-[#FF9F0A]/12',
      textAccentClass: 'text-[#C93400] dark:text-[#FF9F0A]',
      trackRingClass: 'border-[#FF9500]/45 dark:border-[#FF9F0A]/35',
      primaryBtnClass:
        'bg-[#FF9500] text-white hover:bg-[#E08600] dark:bg-[#FF9F0A] dark:text-black dark:hover:bg-[#FFB340]',
      iconType: 'activity',
    };
  }

  if (kind === 'intra_pause') {
    return {
      label: customPhaseLabel || 'Pause',
      strokeHex: '#007AFF',
      darkStrokeHex: '#0A84FF',
      glowBgClass: 'bg-[#007AFF]/10 dark:bg-[#0A84FF]/12',
      textAccentClass: 'text-[#007AFF] dark:text-[#0A84FF]',
      trackRingClass: 'border-[#007AFF]/45 dark:border-[#0A84FF]/35',
      primaryBtnClass:
        'bg-[#007AFF] text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF]',
      iconType: 'wind',
    };
  }

  if (kind === 'round_rest' || kind === 'exercise_transition') {
    return {
      label:
        customPhaseLabel ||
        (kind === 'exercise_transition' ? 'Transition' : 'Repos'),
      strokeHex: '#5856D6',
      darkStrokeHex: '#5E5CE6',
      glowBgClass: 'bg-[#5856D6]/10 dark:bg-[#5E5CE6]/15',
      textAccentClass: 'text-[#5856D6] dark:text-[#7D7AFF]',
      trackRingClass: 'border-[#5856D6]/45 dark:border-[#5E5CE6]/35',
      primaryBtnClass:
        'bg-[#5856D6] text-white hover:bg-[#4745B5] dark:bg-[#5E5CE6] dark:hover:bg-[#7D7AFF]',
      iconType: 'wind',
    };
  }

  if (blockRole === 'warmup') {
    return {
      label: customPhaseLabel || 'Échauffement',
      strokeHex: '#FF9500',
      darkStrokeHex: '#FF9F0A',
      glowBgClass: 'bg-[#FF9500]/10 dark:bg-[#FF9F0A]/12',
      textAccentClass: 'text-[#C93400] dark:text-[#FF9F0A]',
      trackRingClass: 'border-[#FF9500]/45 dark:border-[#FF9F0A]/35',
      primaryBtnClass:
        'bg-[#FF9500] text-white hover:bg-[#E08600] dark:bg-[#FF9F0A] dark:text-black dark:hover:bg-[#FFB340]',
      iconType: 'activity',
    };
  }

  if (blockRole === 'cooldown' || profile === 'mobility_recovery') {
    return {
      label:
        customPhaseLabel ||
        (blockRole === 'cooldown' ? 'Retour au calme' : 'Mobilité'),
      strokeHex: '#30B0C7',
      darkStrokeHex: '#40CBE0',
      glowBgClass: 'bg-[#30B0C7]/12 dark:bg-[#40CBE0]/12',
      textAccentClass: 'text-[#0071A4] dark:text-[#40CBE0]',
      trackRingClass: 'border-[#30B0C7]/45 dark:border-[#40CBE0]/35',
      primaryBtnClass:
        'bg-[#30B0C7] text-white hover:bg-[#2395AA] dark:bg-[#40CBE0] dark:text-black dark:hover:bg-[#64D2FF]',
      iconType: 'wind',
    };
  }

  if (profile === 'vma_test' && customPhaseLabel === 'Test VMA') {
    return {
      label: 'Test VMA · 6 min',
      strokeHex: '#007AFF',
      darkStrokeHex: '#0A84FF',
      glowBgClass: 'bg-[#007AFF]/12 dark:bg-[#0A84FF]/12',
      textAccentClass: 'text-[#007AFF] dark:text-[#0A84FF]',
      trackRingClass: 'border-[#007AFF]/50 dark:border-[#0A84FF]/35',
      primaryBtnClass:
        'bg-[#007AFF] text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF]',
      iconType: 'gauge',
    };
  }

  return {
    label: customPhaseLabel || 'Effort',
    strokeHex: '#34C759',
    darkStrokeHex: '#30D158',
    glowBgClass: 'bg-[#34C759]/12 dark:bg-[#30D158]/12',
    textAccentClass: 'text-[#248A3D] dark:text-[#30D158]',
    trackRingClass: 'border-[#34C759]/50 dark:border-[#30D158]/35',
    primaryBtnClass:
      'bg-[#34C759] text-white hover:bg-[#28A745] dark:bg-[#30D158] dark:text-black dark:hover:opacity-90',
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
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-0 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[24px] border border-[var(--ios-separator)] bg-white shadow-2xl dark:bg-[#1C1C1E] sm:rounded-[24px]"
      >
        {/* Mobile grab bar */}
        <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-separator)] px-4 py-3.5 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[var(--ios-label-secondary)]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#007AFF] dark:text-[#0A84FF]">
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
              className="mt-1 truncate ios-headline text-black dark:text-white sm:text-[19px]"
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
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border px-3 text-[12px] font-semibold transition-colors cursor-pointer ${
                  voiceEnabled
                    ? 'border-[#007AFF]/30 bg-[#007AFF]/10 text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/35 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/20'
                    : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:hover:bg-white/[0.12]'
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
              className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border px-3 text-[12px] font-semibold transition-colors cursor-pointer ${
                soundEnabled
                  ? 'border-[var(--ios-separator)] bg-[#F2F2F7] text-black hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12]'
                  : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-tertiary)] hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:hover:bg-white/[0.12]'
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
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:bg-black/[0.08] hover:text-black dark:bg-[#2C2C2E] dark:hover:bg-white/[0.12] dark:hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main body */}
        <div className="flex-1 overflow-y-auto overscroll-contain">
          {steps.length === 0 ? (
            <div className="p-8 text-center text-[15px] text-[var(--ios-label-secondary)]">
              Aucun exercice disponible pour lancer le chronomètre.
            </div>
          ) : isFinished ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center sm:py-14">
              <div className="relative flex h-36 w-36 items-center justify-center">
                <div className="timer-breath-ring absolute inset-0 rounded-full border-2 border-[#34C759]/45 dark:border-[#30D158]/40" />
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
                    className="stroke-[#34C759]/15 dark:stroke-[#30D158]/20"
                    strokeWidth="8"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    className="stroke-[#34C759] dark:stroke-[#30D158]"
                    strokeWidth="8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M38 61 L53 76 L83 45"
                    fill="none"
                    className="timer-check-draw stroke-[#248A3D] dark:stroke-[#30D158]"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <h3 className="mt-5 ios-title-2 font-bold text-black dark:text-white">
                {effectiveContext?.isVmaTest
                  ? 'Test VMA terminé'
                  : effectiveContext?.isRaceDay
                    ? 'Course objectif terminée'
                    : 'Séance terminée'}
              </h3>
              <p className="mt-1.5 max-w-md text-[14px] text-[var(--ios-label-secondary)]">
                {effectiveContext?.isVmaTest
                  ? 'Relevez la distance parcourue pendant vos 6 minutes d’effort régulier, puis saisissez votre résultat pour calibrer vos allures.'
                  : effectiveContext?.isRaceDay
                    ? 'Félicitations ! Vous avez accompli votre course objectif jusqu’au bout.'
                    : 'Bravo ! Tous les blocs, répétitions et phases de récupération du programme ont été complétés.'}
              </p>

              <div className="mt-6 grid w-full max-w-md grid-cols-3 gap-2.5 rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3.5 dark:bg-[#2C2C2E]">
                <div>
                  <p className="text-[11px] text-[var(--ios-label-secondary)]">
                    Durée totale
                  </p>
                  <p className="mt-0.5 text-[16px] font-bold text-black tabular-nums dark:text-white">
                    {formatElapsedMmSs(totalElapsedMs / 1000)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--ios-label-secondary)]">
                    Blocs / Exercices
                  </p>
                  <p className="mt-0.5 text-[16px] font-bold text-black tabular-nums dark:text-white">
                    {workingExercises.length}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[var(--ios-label-secondary)]">
                    Séries réalisées
                  </p>
                  <p className="mt-0.5 text-[16px] font-bold text-black tabular-nums dark:text-white">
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
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] px-5 py-2.5 text-[14px] font-semibold text-white transition-transform hover:bg-[#0062CC] active:scale-[0.98] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer"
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
                    className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] bg-[#34C759] px-5 py-2.5 text-[14px] font-semibold text-white transition-transform hover:bg-[#28A745] active:scale-[0.98] disabled:opacity-60 dark:bg-[#30D158] dark:text-black dark:hover:opacity-90 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {markingDone ? 'Validation...' : 'Valider la séance'}
                  </button>
                )}
                {markedDoneLocally && onMarkCompleted && (
                  <div className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[#34C759]/30 bg-[#34C759]/10 px-4 py-2 text-[13px] font-semibold text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Séance marquée comme terminée
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-5 py-2.5 text-[14px] font-semibold text-black transition-colors hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Recommencer
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-[12px] bg-black px-5 py-2.5 text-[14px] font-semibold text-white transition-colors hover:bg-black/85 dark:bg-white dark:text-black dark:hover:bg-white/90 cursor-pointer"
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
                    <div className="rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 py-2.5 dark:bg-[#2C2C2E]">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[12px]">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                          {(effectiveContext?.focusLabel ||
                            effectiveContext?.objective) && (
                            <span className="font-semibold text-black dark:text-white">
                              {effectiveContext.focusLabel ||
                                effectiveContext.objective}
                            </span>
                          )}
                          {effectiveContext?.vmaKmh && (
                            <>
                              <span
                                aria-hidden="true"
                                className="text-[var(--ios-label-tertiary)]"
                              >
                                ·
                              </span>
                              <span className="font-medium text-[var(--ios-label-secondary)] tabular-nums">
                                VMA {effectiveContext.vmaKmh.toFixed(1)} km/h
                              </span>
                            </>
                          )}
                          {parsedFromText && (
                            <span className="text-[var(--ios-label-secondary)]">
                              Séance structurée depuis la description
                            </span>
                          )}
                        </div>
                        {effectiveContext?.targetPaceLabel && (
                          <span className="font-semibold text-[#007AFF] tabular-nums dark:text-[#0A84FF]">
                            {effectiveContext.targetPaceLabel}
                          </span>
                        )}
                      </div>

                      {(effectiveContext?.phaseLabel ||
                        effectiveContext?.targetPaceRangeLabel ||
                        effectiveContext?.coachNotes) && (
                        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ios-label-secondary)]">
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
                              className="shrink-0 font-semibold text-[#007AFF] underline underline-offset-2 hover:text-[#0062CC] dark:text-[#0A84FF] dark:hover:text-[#409CFF] cursor-pointer"
                            >
                              {coachNotesExpanded
                                ? 'Masquer consignes'
                                : 'Consignes coach'}
                            </button>
                          )}
                        </div>
                      )}

                      {coachNotesExpanded && effectiveContext?.coachNotes && (
                        <p className="mt-2 border-t border-[var(--ios-separator)] pt-2 text-[12px] leading-relaxed text-[var(--ios-label-secondary)]">
                          {effectiveContext.coachNotes}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Top progress track across exercise blocks */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[12px] text-[var(--ios-label-secondary)]">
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
                                ? 'bg-[#34C759] dark:bg-[#30D158]'
                                : isActive
                                  ? 'bg-[#007AFF] dark:bg-[#0A84FF]'
                                  : 'bg-black/10 hover:bg-black/20 dark:bg-white/15 dark:hover:bg-white/25'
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
                                  ? 'stroke-black dark:stroke-white transition-opacity duration-150'
                                  : 'stroke-black/15 dark:stroke-white/15'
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
                          className="stroke-black/[0.06] dark:stroke-white/[0.1]"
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
                              className="fill-white stroke-black/15 dark:hidden"
                              strokeWidth="2"
                            />
                            <circle
                              cx={dotX}
                              cy={dotY}
                              r="7"
                              className="hidden fill-[#1C1C1E] stroke-white/40 dark:block"
                              strokeWidth="2"
                            />
                          </>
                        )}
                      </svg>

                      {/* Center numerical readout */}
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                        <span
                          className={`inline-flex items-center gap-1 text-[12px] font-bold tracking-wide uppercase ${phaseTheme.textAccentClass}`}
                        >
                          <PhaseIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {phaseTheme.label}
                        </span>

                        {currentStep?.kind === 'work_reps' ? (
                          <>
                            <div className="mt-1 text-4xl font-bold tracking-tight text-black tabular-nums dark:text-white sm:text-5xl">
                              {currentStep.targetReps && currentStep.targetReps > 0
                                ? `${currentStep.targetReps} rép.`
                                : formatElapsedMmSs(repElapsedMs / 1000)}
                            </div>
                            <div className="mt-1 text-[12px] font-medium text-[var(--ios-label-secondary)] tabular-nums">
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
                              className={`mt-1 font-bold tracking-tight tabular-nums ${
                                formattedClock.length > 5
                                  ? 'text-4xl sm:text-[42px]'
                                  : 'text-5xl sm:text-[54px]'
                              } ${
                                isFinalThreeSeconds
                                  ? 'timer-tick-pop text-[#FF3B30] dark:text-[#FF453A]'
                                  : 'text-black dark:text-white'
                              }`}
                            >
                              {formattedClock}
                            </div>
                            <div className="mt-1 text-[12px] font-medium text-[var(--ios-label-secondary)] tabular-nums">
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
                      <h3 className="ios-title-3 font-bold text-black dark:text-white">
                        {currentStep?.exerciseName}
                      </h3>
                      <p className="mt-0.5 text-[13px] font-medium text-[var(--ios-label-secondary)]">
                        {currentStep?.instruction}
                      </p>
                      {currentStep?.stepPaceHint && (
                        <p className="mt-1.5 text-[13px] font-semibold text-[#007AFF] tabular-nums dark:text-[#0A84FF]">
                          {currentStep.stepPaceHint}
                        </p>
                      )}
                      {currentStep?.exerciseNotes && (
                        <p className="mt-2 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 py-2.5 text-[12px] leading-relaxed text-black dark:bg-[#2C2C2E] dark:text-white">
                          {currentStep.exerciseNotes}
                        </p>
                      )}
                      {nextStep && (
                        <p className="mt-2.5 text-[12px] text-[var(--ios-label-secondary)]">
                          À suivre :{' '}
                          <span className="font-semibold text-black dark:text-white">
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
                <div className="mt-5 space-y-2.5 border-t border-[var(--ios-separator)] pt-4">
                  <div className="flex flex-wrap items-center gap-2">
                    {currentStep?.kind === 'work_reps' ? (
                      <button
                        type="button"
                        onClick={() => {
                          ensureAudioContext();
                          loadStep(stepIndex + 1, true);
                        }}
                        className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[12px] px-5 py-2.5 text-[15px] font-semibold transition-transform active:scale-[0.98] cursor-pointer ${phaseTheme.primaryBtnClass}`}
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
                        className={`inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[12px] px-5 py-2.5 text-[15px] font-semibold transition-transform active:scale-[0.98] cursor-pointer ${phaseTheme.primaryBtnClass}`}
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
                            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-semibold text-black transition-colors hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="tabular-nums">15 s</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleAdjustStepSeconds(15)}
                          aria-label="Ajouter 15 secondes de récupération"
                          className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-semibold text-black transition-colors hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer"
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
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-medium text-black transition-colors hover:bg-black/[0.06] disabled:opacity-40 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer"
                    >
                      <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Précédent</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-medium text-black transition-colors hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Réinitialiser</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => loadStep(stepIndex + 1, true)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-medium text-black transition-colors hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer"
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
              <div className="border-t border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-black/40 lg:border-t-0 lg:border-l">
                <button
                  type="button"
                  onClick={() => setMobilePlanExpanded((prev) => !prev)}
                  className="flex min-h-[48px] w-full items-center justify-between px-4 py-3 text-left text-[13px] font-semibold text-black dark:text-white lg:hidden cursor-pointer"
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
                    <h3 className="ios-headline text-black dark:text-white">
                      Blocs de la séance ({workingExercises.length})
                    </h3>
                    <p className="mt-0.5 text-[12px] text-[var(--ios-label-secondary)]">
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
                          className={`rounded-[14px] border p-3 transition-colors ${
                            isCurrent
                              ? 'border-[#007AFF] bg-white shadow-xs dark:border-[#0A84FF] dark:bg-[#2C2C2E]'
                              : isDone
                                ? 'border-[var(--ios-separator)] bg-white/60 opacity-75 hover:opacity-100 dark:bg-[#1C1C1E]'
                                : 'border-[var(--ios-separator)] bg-white hover:border-black/20 dark:bg-[#1C1C1E] dark:hover:border-white/20'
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
                                      ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                                      : isDone
                                        ? 'bg-[#34C759]/15 text-[#248A3D] dark:bg-[#30D158]/20 dark:text-[#30D158]'
                                        : 'bg-[#F2F2F7] text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]'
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
                                <span className="truncate text-[13px] font-semibold text-black dark:text-white">
                                  {ex.name}
                                </span>
                              </div>
                              <span className="shrink-0 text-[11px] font-medium text-[var(--ios-label-secondary)] tabular-nums">
                                {blockEstSec > 0
                                  ? `~${formatClockMmSs(blockEstSec)}`
                                  : catMeta.shortLabel}
                              </span>
                            </div>
                            <p className="mt-1 text-[12px] font-semibold text-[#007AFF] tabular-nums dark:text-[#0A84FF]">
                              {formatExerciseParamsSummary(ex)}
                            </p>
                          </button>

                          <div className="mt-2 flex items-center justify-between gap-2 border-t border-[var(--ios-separator)] pt-2">
                            <button
                              type="button"
                              onClick={() => handleJumpToExercise(idx)}
                              className={`inline-flex min-h-[28px] items-center gap-1 rounded-[8px] px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                                isCurrent
                                  ? 'bg-[#007AFF]/10 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                                  : 'bg-[#F2F2F7] text-black hover:bg-[#007AFF]/10 hover:text-[#007AFF] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#0A84FF]/15 dark:hover:text-[#0A84FF]'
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
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black disabled:opacity-35 dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
                              >
                                <ArrowUp className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === workingExercises.length - 1}
                                onClick={() => handleMoveBlock(idx, 1)}
                                aria-label={`Descendre le bloc ${idx + 1}`}
                                title="Descendre"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black disabled:opacity-35 dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
                              >
                                <ArrowDown className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateBlock(idx)}
                                aria-label={`Dupliquer le bloc ${idx + 1}`}
                                title="Dupliquer ce bloc"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
                              >
                                <Copy className="h-3 w-3" aria-hidden="true" />
                              </button>
                              {workingExercises.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveBlock(idx)}
                                  aria-label={`Retirer le bloc ${idx + 1}`}
                                  title="Retirer ce bloc"
                                  className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/35 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#2C2C2E] dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF453A] cursor-pointer"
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
