import {
  ProgramTimerProfile,
  SessionTimerStep,
  TimerBlockRole,
} from './sessionTimer';

function ensureResumed(ctx: AudioContext | null): AudioContext | null {
  if (!ctx) return null;
  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    return ctx;
  } catch {
    return null;
  }
}

/**
 * Pure digital sport-watch / Tabata timer beep (clean sine + subtle soft 3rd harmonic, zero harsh buzz).
 */
function playSportBeep(
  ctx: AudioContext,
  freq: number,
  duration: number,
  delay = 0,
  gain = 0.22
) {
  const start = ctx.currentTime + delay;
  const dur = Math.max(0.04, duration);

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  const master = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(freq, start);

  // Subtle odd harmonic gives the crisp digital stopwatch/Tabata LCD piezo character
  osc2.type = 'triangle';
  osc2.frequency.setValueAtTime(freq * 2, start);

  g1.gain.setValueAtTime(1, start);
  g2.gain.setValueAtTime(0.14, start);

  master.gain.setValueAtTime(0.0001, start);
  master.gain.linearRampToValueAtTime(gain, start + 0.005);
  master.gain.setValueAtTime(gain, start + Math.max(0.01, dur - 0.018));
  master.gain.exponentialRampToValueAtTime(0.0001, start + dur);

  osc1.connect(g1);
  osc2.connect(g2);
  g1.connect(master);
  g2.connect(master);
  master.connect(ctx.destination);

  osc1.start(start);
  osc2.start(start);
  osc1.stop(start + dur + 0.015);
  osc2.stop(start + dur + 0.015);
}

/**
 * Authentic Gym / Boxing Ring Bell ("DING!") using metallic modal partials + short hammer strike.
 */
function playBoxingBell(
  ctx: AudioContext,
  delay = 0,
  ringDuration = 0.85,
  volume = 0.26
) {
  const start = ctx.currentTime + delay;
  const fundamental = 1046.5; // C6 bright brass boxing bell pitch

  const partials: Array<{ ratio: number; weight: number; decay: number }> = [
    { ratio: 1.0, weight: 1.0, decay: ringDuration },
    { ratio: 2.0, weight: 0.52, decay: ringDuration * 0.72 },
    { ratio: 2.756, weight: 0.34, decay: ringDuration * 0.45 },
    { ratio: 3.89, weight: 0.16, decay: ringDuration * 0.22 },
    { ratio: 5.4, weight: 0.08, decay: 0.09 },
  ];

  partials.forEach((p) => {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(fundamental * p.ratio, start);

    const peak = volume * p.weight;
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peak, start + 0.003);
    env.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(0.06, p.decay));

    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + Math.max(0.08, p.decay) + 0.02);
  });

  // Short metallic clapper transient
  const strikeOsc = ctx.createOscillator();
  const strikeEnv = ctx.createGain();
  strikeOsc.type = 'triangle';
  strikeOsc.frequency.setValueAtTime(3600, start);
  strikeOsc.frequency.exponentialRampToValueAtTime(1400, start + 0.025);
  strikeEnv.gain.setValueAtTime(volume * 0.45, start);
  strikeEnv.gain.exponentialRampToValueAtTime(0.0001, start + 0.028);
  strikeOsc.connect(strikeEnv);
  strikeEnv.connect(ctx.destination);
  strikeOsc.start(start);
  strikeOsc.stop(start + 0.035);
}

/**
 * Soft studio meditation/mobility bell for warm-down or stretching phases.
 */
function playSoftStudioBell(ctx: AudioContext, delay = 0) {
  const start = ctx.currentTime + delay;
  const baseFreq = 528;
  [
    { ratio: 1, weight: 0.18, decay: 0.9 },
    { ratio: 2, weight: 0.07, decay: 0.55 },
    { ratio: 3, weight: 0.03, decay: 0.3 },
  ].forEach((p) => {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * p.ratio, start);
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(p.weight, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + p.decay);
    osc.connect(env);
    env.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + p.decay + 0.02);
  });
}

export function playDynamicPhaseSound(
  rawCtx: AudioContext | null,
  kind: SessionTimerStep['kind'] | 'finished',
  blockRole?: TimerBlockRole,
  profile?: ProgramTimerProfile
) {
  const ctx = ensureResumed(rawCtx);
  if (!ctx) return;

  try {
    if (kind === 'finished') {
      // Classic end-of-workout / end-of-bout triple boxing bell: DING - DING - DING!
      playBoxingBell(ctx, 0, 0.55, 0.24);
      playBoxingBell(ctx, 0.17, 0.55, 0.25);
      playBoxingBell(ctx, 0.34, 1.15, 0.28);
      return;
    }

    if (kind === 'prep') {
      // Tabata ready cue: crisp double pip
      playSportBeep(ctx, 1046.5, 0.08, 0, 0.19);
      playSportBeep(ctx, 1318.5, 0.13, 0.11, 0.21);
      return;
    }

    if (blockRole === 'cooldown' || profile === 'mobility_recovery') {
      playSoftStudioBell(ctx, 0);
      return;
    }

    if (kind === 'work_timed' || kind === 'work_reps') {
      // Classic Tabata / HIIT GO! Boxing bell strike
      playBoxingBell(ctx, 0, 0.85, 0.26);
      return;
    }

    if (kind === 'intra_pause') {
      // Tabata short-rest buzzer: two crisp descending digital timer tones (BEEP-BEEP)
      playSportBeep(ctx, 1318.5, 0.11, 0, 0.21);
      playSportBeep(ctx, 987.77, 0.16, 0.14, 0.22);
      return;
    }

    if (kind === 'round_rest') {
      // End-of-rounds final rest: Double boxing bell (DING-DING!)
      playBoxingBell(ctx, 0, 0.5, 0.23);
      playBoxingBell(ctx, 0.19, 0.9, 0.25);
      return;
    }

    // exercise_transition: Sport watch double forward chirp
    playSportBeep(ctx, 987.77, 0.08, 0, 0.18);
    playSportBeep(ctx, 1318.51, 0.12, 0.1, 0.2);
  } catch {
    // Ignore Web Audio restrictions
  }
}

export function playHalfwayBoostSound(rawCtx: AudioContext | null) {
  const ctx = ensureResumed(rawCtx);
  if (!ctx) return;
  try {
    // Sport watch double lap chirp
    playSportBeep(ctx, 1567.98, 0.075, 0, 0.19);
    playSportBeep(ctx, 1567.98, 0.075, 0.105, 0.21);
  } catch {
    // Ignore Web Audio restrictions
  }
}

export function playCountdownTickSound(
  rawCtx: AudioContext | null,
  secondsLeft: number
) {
  const ctx = ensureResumed(rawCtx);
  if (!ctx) return;
  try {
    // Classic Tabata 3-2-1 crisp digital timer pips (steady 880Hz on 3 & 2, brighter 1175Hz on 1)
    const freq = secondsLeft === 1 ? 1174.66 : 880;
    const dur = secondsLeft === 1 ? 0.1 : 0.075;
    playSportBeep(ctx, freq, dur, 0, 0.2);
  } catch {
    // Ignore Web Audio restrictions
  }
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function cancelSpeech() {
  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore speech synthesis errors
  }
}

function pickFrenchVoice(): SpeechSynthesisVoice | null {
  if (!isSpeechSynthesisSupported()) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    const exactFr = voices.filter((v) =>
      v.lang.toLowerCase().startsWith('fr-fr')
    );
    const anyFr = voices.filter((v) => v.lang.toLowerCase().startsWith('fr'));
    const pool = exactFr.length > 0 ? exactFr : anyFr;
    if (!pool.length) return null;
    const preferred = pool.find((v) =>
      /google|thomas|amelie|audrey|aurelie|natural|premium|enhanced/i.test(
        v.name
      )
    );
    return preferred ?? pool[0];
  } catch {
    return null;
  }
}

export function speakFrenchText(
  text: string,
  options?: { rate?: number; pitch?: number }
) {
  if (!text.trim() || !isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'fr-FR';
    const voice = pickFrenchVoice();
    if (voice) {
      utterance.voice = voice;
    }
    utterance.rate = options?.rate ?? 1.05;
    utterance.pitch = options?.pitch ?? 1.02;
    utterance.volume = 1;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors
  }
}

export function formatSpokenDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  if (safe < 60) {
    return `${safe} seconde${safe > 1 ? 's' : ''}`;
  }
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (secs === 0) {
    return `${mins} minute${mins > 1 ? 's' : ''}`;
  }
  return `${mins} minute${mins > 1 ? 's' : ''} ${secs}`;
}

export function buildPhaseAnnouncementText(
  step: SessionTimerStep | null,
  nextStep: SessionTimerStep | null,
  eventKind: SessionTimerStep['kind'] | 'finished' | 'halfway'
): string {
  if (eventKind === 'finished') {
    return 'Séance terminée ! Bravo pour votre entraînement.';
  }
  if (eventKind === 'halfway') {
    return 'Mi-parcours ! Continuez comme ça.';
  }
  if (!step) return '';

  if (step.kind === 'prep') {
    return `Préparez-vous : ${step.exerciseName}. ${formatSpokenDuration(step.durationSeconds)}.`;
  }

  if (step.kind === 'work_timed') {
    const roundPrefix =
      step.totalRounds > 1
        ? `Tour ${step.roundIndex} sur ${step.totalRounds}. `
        : '';
    if (step.totalIntervals && step.totalIntervals > 1) {
      if (step.intervalIndex === 1) {
        return `${roundPrefix}${step.exerciseName}. Intervalle 1 sur ${step.totalIntervals}, ${formatSpokenDuration(step.durationSeconds)}.`;
      }
      return `Intervalle ${step.intervalIndex} sur ${step.totalIntervals}, ${formatSpokenDuration(step.durationSeconds)}.`;
    }
    return `${roundPrefix}C'est parti ! ${step.exerciseName}, ${formatSpokenDuration(step.durationSeconds)}.`;
  }

  if (step.kind === 'work_reps') {
    const roundPrefix =
      step.totalRounds > 1
        ? `Tour ${step.roundIndex} sur ${step.totalRounds}. `
        : '';
    const repsSuffix =
      step.targetReps && step.targetReps > 0
        ? `, ${step.targetReps} répétition${step.targetReps > 1 ? 's' : ''}`
        : ', chronomètre libre';
    return `${roundPrefix}C'est parti ! ${step.exerciseName}${repsSuffix}.`;
  }

  if (step.kind === 'intra_pause') {
    const nextRoundHint =
      nextStep &&
      nextStep.exerciseIndex === step.exerciseIndex &&
      nextStep.roundIndex !== step.roundIndex
        ? ` Prochain tour : ${nextStep.roundIndex} sur ${nextStep.totalRounds}.`
        : '';
    return `Pause, ${formatSpokenDuration(step.durationSeconds)}.${nextRoundHint}`;
  }

  if (step.kind === 'round_rest') {
    const roundsDone =
      step.totalRounds > 1
        ? `Fin des ${step.totalRounds} tours.`
        : 'Fin du tour.';
    const nextExerciseHint = nextStep
      ? ` Exercice suivant : ${nextStep.exerciseName}.`
      : '';
    return `${roundsDone} Repos final, ${formatSpokenDuration(step.durationSeconds)}.${nextExerciseHint}`;
  }

  if (step.kind === 'exercise_transition') {
    return `Transition, ${formatSpokenDuration(step.durationSeconds)}. Exercice suivant : ${step.exerciseName}.`;
  }

  return '';
}
