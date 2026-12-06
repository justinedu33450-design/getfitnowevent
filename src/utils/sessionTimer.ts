import {
  ExerciseCategory,
  RunningPaceZones,
  ScheduledExerciseItem,
} from '../types';
import {
  ProgramFocusZone,
  formatPaceMinPerKm,
  paceSecToKmh,
} from './runningProgramGenerator';

export type TimerStepKind =
  | 'prep'
  | 'work_timed'
  | 'work_reps'
  | 'intra_pause'
  | 'round_rest'
  | 'exercise_transition';

export type ProgramTimerProfile =
  | 'vma_test'
  | 'running_vma'
  | 'running_endurance'
  | 'running_race'
  | 'strength_circuit'
  | 'mobility_recovery'
  | 'mixed_coaching'
  | 'free_session';

export type TimerBlockRole =
  | 'prep'
  | 'warmup'
  | 'main'
  | 'recovery'
  | 'cooldown'
  | 'transition';

export interface SessionTimerProgramContext {
  programTitle?: string;
  discipline?: string;
  objective?: string;
  weekLabel?: string;
  phaseLabel?: string;
  focusZone?: ProgramFocusZone;
  focusLabel?: string;
  targetPaceLabel?: string;
  targetPaceRangeLabel?: string;
  coachNotes?: string;
  coachName?: string;
  plannedDurationMinutes?: number;
  isVmaTest?: boolean;
  isRaceDay?: boolean;
  vmaKmh?: number;
  paceZones?: RunningPaceZones | null;
  distanceLabel?: string;
}

export interface ProgramTimerProfileMeta {
  profile: ProgramTimerProfile;
  label: string;
  summary: string;
  defaultPrepSeconds: number;
  defaultTransitionSeconds: number;
  enableHalfwayCue: boolean;
}

export interface SessionTimerStep {
  id: string;
  kind: TimerStepKind;
  blockRole: TimerBlockRole;
  exerciseIndex: number;
  totalExercises: number;
  exerciseName: string;
  exerciseCategory: ExerciseCategory;
  exerciseNotes: string;
  roundIndex: number;
  totalRounds: number;
  intervalIndex?: number;
  totalIntervals?: number;
  targetReps?: number;
  durationSeconds: number;
  phaseLabel: string;
  instruction: string;
  stepPaceHint?: string;
}

export interface BuildSessionTimerOptions {
  prepSeconds?: number;
  exerciseTransitionSeconds?: number;
  programContext?: SessionTimerProgramContext;
}

export function resolveProgramTimerProfile(
  exercises: ScheduledExerciseItem[],
  context?: SessionTimerProgramContext
): ProgramTimerProfileMeta {
  if (context?.isVmaTest || context?.focusZone === 'vma_test') {
    return {
      profile: 'vma_test',
      label: 'Protocole Test VMA',
      summary: 'Échauffement, récupération pré-test, effort maximal 6 min et retour au calme',
      defaultPrepSeconds: 5,
      defaultTransitionSeconds: 10,
      enableHalfwayCue: true,
    };
  }

  if (context?.isRaceDay || context?.focusZone === 'race_day') {
    return {
      profile: 'running_race',
      label: context.distanceLabel
        ? `Jour J · Course ${context.distanceLabel}`
        : 'Jour J · Allure course',
      summary: 'Activation d’avant-course et suivi de votre allure objectif',
      defaultPrepSeconds: 5,
      defaultTransitionSeconds: 10,
      enableHalfwayCue: true,
    };
  }

  if (
    context?.focusZone === 'vma_short' ||
    context?.focusZone === 'vma_long' ||
    context?.focusZone === 'threshold' ||
    context?.focusZone === 'race_pace'
  ) {
    return {
      profile: 'running_vma',
      label:
        context.focusZone === 'threshold'
          ? 'Programme Seuil & Tempo'
          : context.focusZone === 'race_pace'
            ? 'Programme Allure spécifique'
            : 'Programme Fractionné VMA',
      summary: 'Allures calibrées sur VMA avec récupérations entre séries et blocs',
      defaultPrepSeconds: 5,
      defaultTransitionSeconds: 10,
      enableHalfwayCue: true,
    };
  }

  if (context?.focusZone === 'ef' || context?.focusZone === 'long_run') {
    return {
      profile: 'running_endurance',
      label:
        context.focusZone === 'long_run'
          ? 'Programme Sortie longue'
          : 'Programme Endurance Z2',
      summary: 'Gestion d’allure aérobie avec repères à mi-parcours',
      defaultPrepSeconds: 5,
      defaultTransitionSeconds: 10,
      enableHalfwayCue: true,
    };
  }

  if (context?.focusZone === 'strength_hills') {
    return {
      profile: 'mixed_coaching',
      label: 'Programme Running & PPG',
      summary: 'Footing d’endurance suivi du bloc de renforcement spécifique',
      defaultPrepSeconds: 5,
      defaultTransitionSeconds: 12,
      enableHalfwayCue: true,
    };
  }

  const counts: Record<ExerciseCategory, number> = {
    running: 0,
    strength: 0,
    mobility: 0,
  };
  let hasIntervals = false;
  let hasSingleLongContinuous = false;

  for (const ex of exercises) {
    counts[ex.category] = (counts[ex.category] || 0) + 1;
    if (
      (ex.repetitions > 0 && ex.durationSeconds > 0) ||
      ex.intraSetPauseSeconds > 0
    ) {
      hasIntervals = true;
    }
    if (exercises.length === 1 && ex.setsOrRounds <= 1 && ex.repetitions <= 0) {
      hasSingleLongContinuous = true;
    }
  }

  const disciplineLower = (context?.discipline || '').toLowerCase();
  const objectiveLower = (context?.objective || '').toLowerCase();
  const hasRunning = counts.running > 0;
  const hasStrength = counts.strength > 0;

  if (hasRunning && hasStrength) {
    return {
      profile: 'mixed_coaching',
      label: 'Programme Hybride',
      summary: 'Enchaînement course et renforcement avec transitions adaptées',
      defaultPrepSeconds: 5,
      defaultTransitionSeconds: 12,
      enableHalfwayCue: true,
    };
  }

  if (
    (counts.mobility > 0 && counts.mobility === exercises.length) ||
    disciplineLower.includes('mobilit') ||
    disciplineLower.includes('yoga') ||
    disciplineLower.includes('stretch') ||
    disciplineLower.includes('pilates')
  ) {
    return {
      profile: 'mobility_recovery',
      label: 'Programme Mobilité & Récupération',
      summary: 'Transitions fluides et rythme doux de relâchement',
      defaultPrepSeconds: 5,
      defaultTransitionSeconds: 6,
      enableHalfwayCue: false,
    };
  }

  if (
    hasRunning ||
    disciplineLower.includes('course') ||
    disciplineLower.includes('running') ||
    disciplineLower.includes('trail')
  ) {
    if (hasIntervals || objectiveLower.includes('vma') || objectiveLower.includes('vitesse')) {
      return {
        profile: 'running_vma',
        label: 'Séance Running · Intervalles',
        summary: 'Blocs d’effort et phases de récupération cadencés',
        defaultPrepSeconds: 5,
        defaultTransitionSeconds: 10,
        enableHalfwayCue: true,
      };
    }
    return {
      profile: 'running_endurance',
      label: 'Séance Running · Endurance',
      summary: 'Blocs continus avec suivi d’allure et signal à mi-parcours',
      defaultPrepSeconds: 5,
      defaultTransitionSeconds: 10,
      enableHalfwayCue: true,
    };
  }

  if (hasSingleLongContinuous && exercises[0]?.durationSeconds === 0) {
    return {
      profile: 'free_session',
      label: 'Séance libre',
      summary: 'Chronomètre continu adapté à votre rythme',
      defaultPrepSeconds: 0,
      defaultTransitionSeconds: 0,
      enableHalfwayCue: false,
    };
  }

  if (hasStrength || exercises.length > 0) {
    const isCardioHiit =
      hasIntervals ||
      disciplineLower.includes('cardio') ||
      disciplineLower.includes('hiit') ||
      disciplineLower.includes('boxe') ||
      disciplineLower.includes('cross');
    return {
      profile: 'strength_circuit',
      label: isCardioHiit
        ? 'Circuit Cardio & HIIT'
        : 'Programme Renforcement',
      summary: 'Séries, pauses intra-séries, tours et temps de repos ciblés',
      defaultPrepSeconds: 5,
      defaultTransitionSeconds: 12,
      enableHalfwayCue: false,
    };
  }

  return {
    profile: 'free_session',
    label: 'Séance libre',
    summary: 'Chronomètre continu adapté à votre rythme',
    defaultPrepSeconds: 5,
    defaultTransitionSeconds: 10,
    enableHalfwayCue: false,
  };
}

function detectExerciseBlockRole(
  ex: ScheduledExerciseItem
): Exclude<TimerBlockRole, 'prep' | 'recovery' | 'transition'> {
  const idLower = (ex.exerciseId || '').toLowerCase();
  const nameLower = (ex.name || '').toLowerCase();

  if (
    idLower.includes('warmup') ||
    nameLower.includes('échauffement') ||
    nameLower.includes('echauffement') ||
    nameLower.includes('activation') ||
    nameLower.includes('mise en train') ||
    nameLower.includes('décrassage')
  ) {
    return 'warmup';
  }

  if (
    idLower.includes('cooldown') ||
    idLower.includes('recovery') ||
    nameLower.includes('retour au calme') ||
    nameLower.includes('étirement') ||
    nameLower.includes('etirement') ||
    nameLower.includes('relâchement')
  ) {
    return 'cooldown';
  }

  return 'main';
}

function getWorkPhaseLabel(
  ex: ScheduledExerciseItem,
  role: Exclude<TimerBlockRole, 'prep' | 'recovery' | 'transition'>,
  context?: SessionTimerProgramContext
): string {
  const idLower = (ex.exerciseId || '').toLowerCase();
  const nameLower = (ex.name || '').toLowerCase();

  if (
    context?.isVmaTest &&
    (idLower.includes('vma-test') ||
      nameLower.includes('test vma') ||
      nameLower.includes('demi-cooper'))
  ) {
    return 'Test VMA';
  }
  if (role === 'warmup') return 'Échauffement';
  if (role === 'cooldown') return 'Retour au calme';
  if (ex.category === 'mobility') return 'Mobilité';
  return 'Effort';
}

function resolveStepPaceHint(
  ex: ScheduledExerciseItem,
  role: Exclude<TimerBlockRole, 'prep' | 'recovery' | 'transition'>,
  context?: SessionTimerProgramContext
): string | undefined {
  if (!context) return undefined;
  const zones = context.paceZones;
  const idLower = (ex.exerciseId || '').toLowerCase();
  const nameLower = (ex.name || '').toLowerCase();

  if (
    context.isVmaTest &&
    (idLower.includes('vma-test') || nameLower.includes('demi-cooper'))
  ) {
    return 'Allure max régulière · VMA = distance (m) ÷ 100';
  }

  if (ex.category !== 'running') {
    return undefined;
  }

  if (zones) {
    if (role === 'warmup' || role === 'cooldown') {
      return `Allure EF : ${formatPaceMinPerKm(zones.efMinSecPerKm)} – ${formatPaceMinPerKm(zones.efMaxSecPerKm)}`;
    }
    if (idLower.includes('long-finish')) {
      return context.targetPaceLabel || `Fin progressive`;
    }
    switch (context.focusZone) {
      case 'vma_short':
        return `Cible VMA : ${formatPaceMinPerKm(zones.vma100SecPerKm)} – ${formatPaceMinPerKm(zones.vma105SecPerKm)} (${paceSecToKmh(zones.vma100SecPerKm)}–${paceSecToKmh(zones.vma105SecPerKm)} km/h)`;
      case 'vma_long':
        return `Cible VMA longue : ${formatPaceMinPerKm(zones.vma100SecPerKm)} – ${formatPaceMinPerKm(zones.as5SecPerKm)}`;
      case 'threshold':
        return `Seuil : ${formatPaceMinPerKm(zones.seuilSecPerKm)} (${paceSecToKmh(zones.seuilSecPerKm)} km/h)`;
      case 'race_pace':
        return context.targetPaceLabel || undefined;
      case 'race_day':
        return `Allure objectif : ${formatPaceMinPerKm(zones.targetRacePaceSecPerKm)}`;
      case 'ef':
      case 'long_run':
      case 'strength_hills':
        return `Zone EF : ${formatPaceMinPerKm(zones.efMinSecPerKm)} – ${formatPaceMinPerKm(zones.efMaxSecPerKm)}`;
      default:
        return context.targetPaceLabel || undefined;
    }
  }

  if (role === 'warmup') {
    return 'Allure souple en aisance respiratoire';
  }
  if (role === 'cooldown') {
    return 'Footing très lent de récupération';
  }
  return context.targetPaceLabel || undefined;
}

export function buildSessionTimerSteps(
  exercises: ScheduledExerciseItem[],
  options?: BuildSessionTimerOptions
): SessionTimerStep[] {
  if (!Array.isArray(exercises) || exercises.length === 0) {
    return [];
  }

  const context = options?.programContext;
  const profileMeta = resolveProgramTimerProfile(exercises, context);
  const prepSeconds = Math.max(
    0,
    Math.round(options?.prepSeconds ?? profileMeta.defaultPrepSeconds)
  );
  const transitionSeconds = Math.max(
    0,
    Math.round(
      options?.exerciseTransitionSeconds ?? profileMeta.defaultTransitionSeconds
    )
  );
  const totalExercises = exercises.length;
  const steps: SessionTimerStep[] = [];

  if (prepSeconds > 0) {
    const first = exercises[0];
    const firstRole = detectExerciseBlockRole(first);
    steps.push({
      id: 'prep-0',
      kind: 'prep',
      blockRole: 'prep',
      exerciseIndex: 0,
      totalExercises,
      exerciseName: first.name,
      exerciseCategory: first.category,
      exerciseNotes: first.notes || '',
      roundIndex: 1,
      totalRounds: Math.max(1, Math.round(first.setsOrRounds || 1)),
      durationSeconds: prepSeconds,
      phaseLabel: 'Préparation',
      instruction:
        firstRole === 'warmup'
          ? `Mise en route : ${first.name}`
          : `Premier bloc : ${first.name}`,
      stepPaceHint: resolveStepPaceHint(first, firstRole, context),
    });
  }

  exercises.forEach((ex, exIdx) => {
    const rounds = Math.max(1, Math.round(ex.setsOrRounds || 1));
    const reps = Math.max(0, Math.round(ex.repetitions || 0));
    const dur = Math.max(0, Math.round(ex.durationSeconds || 0));
    const intraPause = Math.max(0, Math.round(ex.intraSetPauseSeconds || 0));
    const roundRest = Math.max(0, Math.round(ex.restBetweenRoundsSeconds || 0));
    const notes = ex.notes || '';
    const blockRole = detectExerciseBlockRole(ex);
    const workLabel = getWorkPhaseLabel(ex, blockRole, context);
    const paceHint = resolveStepPaceHint(ex, blockRole, context);
    const hasNextExercise = exIdx < exercises.length - 1;
    let emittedPostExerciseRest = false;

    if (reps > 1 && dur > 0) {
      // Multi-interval pattern (e.g. 2 rounds × (8 × 30s with 30s pause) + 3 min rest)
      for (let r = 1; r <= rounds; r += 1) {
        for (let rep = 1; rep <= reps; rep += 1) {
          steps.push({
            id: `ex-${exIdx}-r-${r}-int-${rep}-work`,
            kind: 'work_timed',
            blockRole,
            exerciseIndex: exIdx,
            totalExercises,
            exerciseName: ex.name,
            exerciseCategory: ex.category,
            exerciseNotes: notes,
            roundIndex: r,
            totalRounds: rounds,
            intervalIndex: rep,
            totalIntervals: reps,
            durationSeconds: dur,
            phaseLabel: workLabel,
            instruction:
              rounds > 1
                ? `Série ${r}/${rounds} · Intervalle ${rep}/${reps}`
                : `Intervalle ${rep}/${reps}`,
            stepPaceHint: paceHint,
          });

          if (intraPause > 0) {
            steps.push({
              id: `ex-${exIdx}-r-${r}-int-${rep}-pause`,
              kind: 'intra_pause',
              blockRole: 'recovery',
              exerciseIndex: exIdx,
              totalExercises,
              exerciseName: ex.name,
              exerciseCategory: ex.category,
              exerciseNotes: notes,
              roundIndex: r,
              totalRounds: rounds,
              intervalIndex: rep,
              totalIntervals: reps,
              durationSeconds: intraPause,
              phaseLabel: 'Pause',
              instruction:
                rep < reps
                  ? `Pause avant intervalle ${rep + 1}/${reps}`
                  : `Pause fin de tour ${r}/${rounds}`,
            });
          }
        }
      }
    } else if (dur > 0) {
      // Duration-only exercise (e.g. 4 rounds × (30s work + 15s pause) + 60s rest)
      for (let r = 1; r <= rounds; r += 1) {
        steps.push({
          id: `ex-${exIdx}-r-${r}-work`,
          kind: 'work_timed',
          blockRole,
          exerciseIndex: exIdx,
          totalExercises,
          exerciseName: ex.name,
          exerciseCategory: ex.category,
          exerciseNotes: notes,
          roundIndex: r,
          totalRounds: rounds,
          durationSeconds: dur,
          phaseLabel: workLabel,
          instruction:
            rounds > 1
              ? `Bloc ${r} sur ${rounds}`
              : workLabel === 'Effort'
                ? 'Bloc continu'
                : workLabel,
          stepPaceHint: paceHint,
        });

        if (intraPause > 0) {
          steps.push({
            id: `ex-${exIdx}-r-${r}-pause`,
            kind: 'intra_pause',
            blockRole: 'recovery',
            exerciseIndex: exIdx,
            totalExercises,
            exerciseName: ex.name,
            exerciseCategory: ex.category,
            exerciseNotes: notes,
            roundIndex: r,
            totalRounds: rounds,
            durationSeconds: intraPause,
            phaseLabel: 'Pause',
            instruction: `Pause · Tour ${r}/${rounds}`,
          });
        }
      }
    } else {
      // Repetition-based exercise or free-chrono fallback
      const targetReps = reps > 0 ? reps : 0;
      for (let r = 1; r <= rounds; r += 1) {
        steps.push({
          id: `ex-${exIdx}-r-${r}-reps`,
          kind: 'work_reps',
          blockRole,
          exerciseIndex: exIdx,
          totalExercises,
          exerciseName: ex.name,
          exerciseCategory: ex.category,
          exerciseNotes: notes,
          roundIndex: r,
          totalRounds: rounds,
          targetReps,
          durationSeconds: 0,
          phaseLabel: workLabel,
          instruction:
            targetReps > 0
              ? `${targetReps} répétition${targetReps > 1 ? 's' : ''} · Tour ${r}/${rounds}`
              : rounds > 1
                ? `Chronomètre libre · Tour ${r}/${rounds}`
                : 'Chronomètre libre',
          stepPaceHint: paceHint,
        });

        if (intraPause > 0) {
          steps.push({
            id: `ex-${exIdx}-r-${r}-pause`,
            kind: 'intra_pause',
            blockRole: 'recovery',
            exerciseIndex: exIdx,
            totalExercises,
            exerciseName: ex.name,
            exerciseCategory: ex.category,
            exerciseNotes: notes,
            roundIndex: r,
            totalRounds: rounds,
            durationSeconds: intraPause,
            phaseLabel: 'Pause',
            instruction: `Pause · Tour ${r}/${rounds}`,
          });
        }
      }
    }

    if (roundRest > 0) {
      const endLabel =
        rounds > 1 ? `Fin des ${rounds} tours` : 'Fin du tour';
      steps.push({
        id: `ex-${exIdx}-post-rest`,
        kind: 'round_rest',
        blockRole: 'recovery',
        exerciseIndex: exIdx,
        totalExercises,
        exerciseName: ex.name,
        exerciseCategory: ex.category,
        exerciseNotes: notes,
        roundIndex: rounds,
        totalRounds: rounds,
        durationSeconds: roundRest,
        phaseLabel: 'Repos',
        instruction: hasNextExercise
          ? `${endLabel} · Récupération avant : ${exercises[exIdx + 1].name}`
          : `${endLabel} · Temps de repos`,
      });
      if (hasNextExercise) {
        emittedPostExerciseRest = true;
      }
    }

    if (hasNextExercise && !emittedPostExerciseRest && transitionSeconds > 0) {
      const nextEx = exercises[exIdx + 1];
      steps.push({
        id: `ex-${exIdx}-transition`,
        kind: 'exercise_transition',
        blockRole: 'transition',
        exerciseIndex: exIdx + 1,
        totalExercises,
        exerciseName: nextEx.name,
        exerciseCategory: nextEx.category,
        exerciseNotes: nextEx.notes || '',
        roundIndex: 1,
        totalRounds: Math.max(1, Math.round(nextEx.setsOrRounds || 1)),
        durationSeconds: transitionSeconds,
        phaseLabel: 'Transition',
        instruction: `Bloc suivant (${exIdx + 2}/${totalExercises}) : ${nextEx.name}`,
      });
    }
  });

  return steps;
}

export function inferCategoryFromText(
  text: string,
  fallbackDiscipline = ''
): ExerciseCategory {
  const combined = `${text} ${fallbackDiscipline}`.toLowerCase();
  if (
    combined.includes('mobilit') ||
    combined.includes('yoga') ||
    combined.includes('stretch') ||
    combined.includes('étirement') ||
    combined.includes('etirement') ||
    combined.includes('pilates') ||
    combined.includes('souplesse')
  ) {
    return 'mobility';
  }
  if (
    combined.includes('course') ||
    combined.includes('running') ||
    combined.includes('footing') ||
    combined.includes('vma') ||
    combined.includes('seuil') ||
    combined.includes('trail') ||
    combined.includes('fractionné') ||
    combined.includes('fractionne') ||
    combined.includes('sprint')
  ) {
    return 'running';
  }
  return 'strength';
}

function parseCompactDurationToSeconds(text: string): number {
  const clean = text.trim().toLowerCase();
  if (!clean) return 0;
  const minSecMatch = clean.match(
    /^(\d+)\s*(?:min|mn|m)\s+(\d+)\s*(?:s|sec|")?$/i
  );
  if (minSecMatch) {
    return Math.min(
      7200,
      Math.max(1, Number(minSecMatch[1]) * 60 + Number(minSecMatch[2]))
    );
  }
  const minMatch = clean.match(/^(\d+)\s*(?:min|mn|m)$/i);
  if (minMatch) {
    return Math.min(7200, Math.max(10, Number(minMatch[1]) * 60));
  }
  const secMatch = clean.match(/^(\d+)\s*(?:s|sec|")$/i);
  if (secMatch) {
    return Math.min(7200, Math.max(1, Number(secMatch[1])));
  }
  return 0;
}

interface ParsedParamsChunkResult {
  setsOrRounds: number;
  repetitions: number;
  durationSeconds: number;
  intraSetPauseSeconds: number;
  restBetweenRoundsSeconds: number;
  trailingNotes: string;
  matchedTokens: number;
}

function parseParamsSummaryChunk(summaryText: string): ParsedParamsChunkResult | null {
  const tokens = summaryText
    .split(/\s*·\s*/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return null;

  let setsOrRounds = 1;
  let repetitions = 0;
  let durationSeconds = 0;
  let intraSetPauseSeconds = 0;
  let restBetweenRoundsSeconds = 0;
  let matchedTokens = 0;
  const leftoverNotes: string[] = [];

  for (const token of tokens) {
    const lower = token.toLowerCase();

    // "3 tours" or "1 tour"
    const roundsMatch = lower.match(/^(\d+)\s*tours?$/i);
    if (roundsMatch) {
      setsOrRounds = Math.min(50, Math.max(1, Number(roundsMatch[1])));
      matchedTokens += 1;
      continue;
    }

    // "Pause 10 s" or "Pause 1 min"
    const pauseMatch = lower.match(/^pause\s+(.+)$/i);
    if (pauseMatch) {
      const sec = parseCompactDurationToSeconds(pauseMatch[1]);
      if (sec > 0) {
        intraSetPauseSeconds = Math.min(600, sec);
        matchedTokens += 1;
        continue;
      }
    }

    // "Repos 1 min 30 s" or "Repos 60 s"
    const restMatch = lower.match(/^repos\s+(.+)$/i);
    if (restMatch) {
      const sec = parseCompactDurationToSeconds(restMatch[1]);
      if (sec > 0) {
        restBetweenRoundsSeconds = Math.min(1800, sec);
        matchedTokens += 1;
        continue;
      }
    }

    // "10 × 30 s" (reps x timed work) or "3 × 12 rép." (rounds x reps) or "4 × 45 s"
    const mulMatch = lower.match(/^(\d+)\s*[x×]\s*(.+)$/i);
    if (mulMatch) {
      const firstNum = Number(mulMatch[1]);
      const rhs = mulMatch[2].trim();
      const rhsReps = rhs.match(/^(\d+)\s*(?:rép\.?|reps?)?$/i);
      if (rhsReps) {
        setsOrRounds = Math.min(50, Math.max(1, firstNum));
        repetitions = Math.min(500, Math.max(1, Number(rhsReps[1])));
        matchedTokens += 1;
        continue;
      }
      const rhsDur = parseCompactDurationToSeconds(rhs);
      if (rhsDur > 0) {
        if (firstNum >= 4 && rhsDur <= 120 && matchedTokens > 0) {
          repetitions = Math.min(500, firstNum);
          durationSeconds = rhsDur;
        } else if (matchedTokens === 0) {
          setsOrRounds = Math.min(50, Math.max(1, firstNum));
          durationSeconds = rhsDur;
        } else {
          repetitions = Math.min(500, firstNum);
          durationSeconds = rhsDur;
        }
        matchedTokens += 1;
        continue;
      }
    }

    // "12 rép."
    const repsMatch = lower.match(/^(\d+)\s*(?:rép\.?|reps?)$/i);
    if (repsMatch) {
      repetitions = Math.min(500, Math.max(1, Number(repsMatch[1])));
      matchedTokens += 1;
      continue;
    }

    // "45 s" or "6 min" or "1 min 30 s"
    const durSec = parseCompactDurationToSeconds(lower);
    if (durSec > 0) {
      durationSeconds = durSec;
      matchedTokens += 1;
      continue;
    }

    leftoverNotes.push(token);
  }

  if (matchedTokens === 0) return null;

  return {
    setsOrRounds,
    repetitions,
    durationSeconds,
    intraSetPauseSeconds,
    restBetweenRoundsSeconds,
    trailingNotes: leftoverNotes.join(' · ').trim(),
    matchedTokens,
  };
}

function parseProgramTextSegment(
  segment: string,
  index: number,
  fallbackDiscipline: string
): ScheduledExerciseItem | null {
  const trimmedRaw = segment.trim();
  if (!trimmedRaw) return null;
  if (
    /^positions?\s+des\s+exercices\s*:?$/i.test(trimmedRaw) ||
    /^objectif\s*:/i.test(trimmedRaw) ||
    /^[.…]+$/.test(trimmedRaw)
  ) {
    return null;
  }

  const withoutProgPrefix = trimmedRaw.replace(
    /^programme\s*(?:\(\d+\s*exercices?\))?\s*:\s*/i,
    ''
  );
  const clean = withoutProgPrefix.replace(/^[-•*\d.)\s]+/, '').trim();
  if (clean.length < 3) return null;

  const category = inferCategoryFromText(clean, fallbackDiscipline);

  // Pattern A: "Pompes classiques — 3 tours · 12 rép. · Repos 1 min · note"
  const dashSummaryMatch = clean.match(/^(.+?)\s+[—–]\s+(.+)$/);
  if (dashSummaryMatch) {
    const name = dashSummaryMatch[1].trim();
    const rhs = dashSummaryMatch[2].trim();
    const parsedParams = parseParamsSummaryChunk(rhs);
    if (name.length >= 2 && parsedParams) {
      return {
        exerciseId: `parsed-${index}`,
        name: name.slice(0, 100),
        category: inferCategoryFromText(name, fallbackDiscipline),
        repetitions: parsedParams.repetitions,
        durationSeconds: parsedParams.durationSeconds,
        setsOrRounds: parsedParams.setsOrRounds,
        intraSetPauseSeconds: parsedParams.intraSetPauseSeconds,
        restBetweenRoundsSeconds: parsedParams.restBetweenRoundsSeconds,
        notes: parsedParams.trailingNotes.slice(0, 240),
      };
    }
  }

  // Pattern B: "Pompes classiques (3 tours · 12 rép. · Repos 1 min)" (from compat summary)
  const parenSummaryMatch = clean.match(/^(.+?)\s*\(([^()]{3,140})\)$/);
  if (parenSummaryMatch) {
    const name = parenSummaryMatch[1].trim();
    const inside = parenSummaryMatch[2].trim();
    const parsedParams = parseParamsSummaryChunk(inside);
    if (name.length >= 2 && parsedParams) {
      return {
        exerciseId: `parsed-${index}`,
        name: name.slice(0, 100),
        category: inferCategoryFromText(name, fallbackDiscipline),
        repetitions: parsedParams.repetitions,
        durationSeconds: parsedParams.durationSeconds,
        setsOrRounds: parsedParams.setsOrRounds,
        intraSetPauseSeconds: parsedParams.intraSetPauseSeconds,
        restBetweenRoundsSeconds: parsedParams.restBetweenRoundsSeconds,
        notes: parsedParams.trailingNotes.slice(0, 240),
      };
    }
  }

  // Pattern C: "Pompes classiques : 3 × 12 rép." or "Gainage : 3 × 45 s"
  const colonSummaryMatch = clean.match(/^(.+?)\s*:\s+(.+)$/);
  if (colonSummaryMatch) {
    const name = colonSummaryMatch[1].trim();
    const rhs = colonSummaryMatch[2].trim();
    const parsedParams = parseParamsSummaryChunk(rhs);
    if (name.length >= 2 && parsedParams) {
      return {
        exerciseId: `parsed-${index}`,
        name: name.slice(0, 100),
        category: inferCategoryFromText(name, fallbackDiscipline),
        repetitions: parsedParams.repetitions,
        durationSeconds: parsedParams.durationSeconds,
        setsOrRounds: parsedParams.setsOrRounds,
        intraSetPauseSeconds: parsedParams.intraSetPauseSeconds,
        restBetweenRoundsSeconds: parsedParams.restBetweenRoundsSeconds,
        notes: parsedParams.trailingNotes.slice(0, 240),
      };
    }
  }

  // Pattern 1: "10×30s/30s ..." or "10x30"/30" ..." (intervals)
  const intervalMatch = clean.match(
    /^(\d+)\s*[x×]\s*(\d+)\s*(?:s|sec|")\s*\/\s*(\d+)\s*(?:s|sec|")?\s*(.*)$/i
  );
  if (intervalMatch) {
    const reps = Math.min(50, Math.max(1, Number(intervalMatch[1])));
    const workSec = Math.min(3600, Math.max(5, Number(intervalMatch[2])));
    const pauseSec = Math.min(600, Math.max(0, Number(intervalMatch[3])));
    const name = (intervalMatch[4] || '').trim() || `Fractionné ${reps}×${workSec}s/${pauseSec}s`;
    return {
      exerciseId: `parsed-${index}`,
      name,
      category,
      repetitions: reps,
      durationSeconds: workSec,
      setsOrRounds: 1,
      intraSetPauseSeconds: pauseSec,
      restBetweenRoundsSeconds: 0,
      notes: clean,
    };
  }

  // Pattern 2: "4×45s gainage" or "3x1 min planche"
  const timedSetsMatch = clean.match(
    /^(\d+)\s*[x×]\s*(\d+)\s*(min|mn|m|s|sec|")\s+(.+)$/i
  );
  if (timedSetsMatch) {
    const rounds = Math.min(50, Math.max(1, Number(timedSetsMatch[1])));
    const rawDur = Number(timedSetsMatch[2]);
    const unit = timedSetsMatch[3].toLowerCase();
    const durSec =
      unit.startsWith('m')
        ? Math.min(7200, Math.max(10, rawDur * 60))
        : Math.min(3600, Math.max(5, rawDur));
    const name = timedSetsMatch[4].trim();
    return {
      exerciseId: `parsed-${index}`,
      name,
      category,
      repetitions: 0,
      durationSeconds: durSec,
      setsOrRounds: rounds,
      intraSetPauseSeconds: 0,
      restBetweenRoundsSeconds: rounds > 1 ? 45 : 0,
      notes: '',
    };
  }

  // Pattern 3: "4×10 squats gobelet" or "3 x 12 pompes"
  const repSetsMatch = clean.match(/^(\d+)\s*[x×]\s*(\d+)\s+(.+)$/i);
  if (repSetsMatch) {
    const rounds = Math.min(30, Math.max(1, Number(repSetsMatch[1])));
    const reps = Math.min(300, Math.max(1, Number(repSetsMatch[2])));
    const name = repSetsMatch[3].trim();
    if (name.length >= 2) {
      return {
        exerciseId: `parsed-${index}`,
        name,
        category,
        repetitions: reps,
        durationSeconds: 0,
        setsOrRounds: rounds,
        intraSetPauseSeconds: 0,
        restBetweenRoundsSeconds: rounds > 1 ? 45 : 0,
        notes: '',
      };
    }
  }

  // Pattern 4: "20 min cardio modéré" or "45s gainage"
  const singleDurationMatch = clean.match(
    /^(\d+)\s*(min|mn|s|sec|")\s+(?:de\s+|d['’])?(.+)$/i
  );
  if (singleDurationMatch) {
    const rawDur = Number(singleDurationMatch[1]);
    const unit = singleDurationMatch[2].toLowerCase();
    const durSec =
      unit.startsWith('m')
        ? Math.min(7200, Math.max(30, rawDur * 60))
        : Math.min(3600, Math.max(5, rawDur));
    const name = singleDurationMatch[3].trim();
    if (name.length >= 2) {
      return {
        exerciseId: `parsed-${index}`,
        name,
        category,
        repetitions: 0,
        durationSeconds: durSec,
        setsOrRounds: 1,
        intraSetPauseSeconds: 0,
        restBetweenRoundsSeconds: 0,
        notes: '',
      };
    }
  }

  return null;
}

export function buildFallbackExercisesForSession(params: {
  id: string;
  title: string;
  discipline?: string;
  objective?: string;
  notesOrDescription?: string;
  durationMinutes?: number;
  isDurationDisabled?: boolean;
}): { exercises: ScheduledExerciseItem[]; parsedFromText: boolean } {
  const rawText = (params.notesOrDescription || '').trim();
  const discipline = params.discipline || '';

  if (rawText) {
    const hasStructuredHeader =
      /positions?\s+des\s+exercices\s*:/i.test(rawText) ||
      /programme\s*\(\d+\s*exercices?\)\s*:/i.test(rawText);

    const lines = rawText
      .split(/\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const primaryParsed: ScheduledExerciseItem[] = [];
    const compatParsed: ScheduledExerciseItem[] = [];

    for (const line of lines) {
      const isCompatLine = /^programme\s*\(\d+\s*exercices?\)\s*:/i.test(line);
      const segments = line
        .split(/\s*•\s*|[,;+]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      for (const seg of segments) {
        const target = isCompatLine ? compatParsed : primaryParsed;
        const item = parseProgramTextSegment(seg, target.length, discipline);
        if (item) target.push(item);
      }
    }

    const parsed =
      primaryParsed.length > 0 ? primaryParsed : compatParsed;

    const hasStrongSingleInterval =
      parsed.length === 1 &&
      (parsed[0].repetitions > 1 ||
        parsed[0].setsOrRounds > 1 ||
        hasStructuredHeader);
    if (parsed.length >= 2 || hasStrongSingleInterval) {
      return { exercises: parsed.slice(0, 25), parsedFromText: true };
    }
  }

  const durationSec =
    !params.isDurationDisabled &&
    typeof params.durationMinutes === 'number' &&
    params.durationMinutes > 0
      ? Math.max(60, Math.round(params.durationMinutes * 60))
      : 0;

  return {
    parsedFromText: false,
    exercises: [
      {
        exerciseId: `fallback-${params.id}`,
        name: params.title,
        category: inferCategoryFromText(
          `${params.title} ${params.objective || ''} ${rawText}`,
          discipline
        ),
        setsOrRounds: 1,
        repetitions: 0,
        durationSeconds: durationSec,
        intraSetPauseSeconds: 0,
        restBetweenRoundsSeconds: 0,
        notes: params.objective || rawText || '',
      },
    ],
  };
}

export function estimateStepSeconds(step: SessionTimerStep): number {
  if (step.durationSeconds > 0) return step.durationSeconds;
  if (step.kind === 'work_reps') {
    return step.targetReps && step.targetReps > 0
      ? Math.max(20, step.targetReps * 3)
      : 0;
  }
  return 0;
}

export function estimateExerciseBlockSeconds(
  ex: ScheduledExerciseItem,
  context?: SessionTimerProgramContext
): number {
  const steps = buildSessionTimerSteps([ex], {
    prepSeconds: 0,
    exerciseTransitionSeconds: 0,
    programContext: context,
  });
  return steps.reduce((sum, s) => sum + estimateStepSeconds(s), 0);
}

export function estimateSessionBlocksTotalSeconds(
  exercises: ScheduledExerciseItem[],
  context?: SessionTimerProgramContext
): number {
  if (!exercises.length) return 0;
  const steps = buildSessionTimerSteps(exercises, {
    prepSeconds: 0,
    exerciseTransitionSeconds: 10,
    programContext: context,
  });
  return steps.reduce((sum, s) => sum + estimateStepSeconds(s), 0);
}

export function parseProgramTextToBlocks(
  notesOrDescription: string,
  fallbackDiscipline = ''
): ScheduledExerciseItem[] {
  const rawText = (notesOrDescription || '').trim();
  if (!rawText) return [];
  const segments = rawText
    .split(/[\n,;+]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const parsed: ScheduledExerciseItem[] = [];
  for (let i = 0; i < segments.length; i += 1) {
    const item = parseProgramTextSegment(segments[i], i, fallbackDiscipline);
    if (item) parsed.push(item);
  }
  return parsed.slice(0, 20);
}

export function findStepIndexForExerciseBlock(
  steps: SessionTimerStep[],
  exerciseIndex: number
): number {
  if (!steps.length || exerciseIndex <= 0) return 0;
  const workIdx = steps.findIndex(
    (s) =>
      s.exerciseIndex === exerciseIndex &&
      (s.kind === 'work_timed' || s.kind === 'work_reps')
  );
  if (workIdx !== -1) return workIdx;
  const anyIdx = steps.findIndex((s) => s.exerciseIndex === exerciseIndex);
  return anyIdx !== -1 ? anyIdx : 0;
}

export function computeTimerRemainingSeconds(
  steps: SessionTimerStep[],
  currentStepIndex: number,
  currentStepRemainingMs: number
): number {
  if (!steps.length || currentStepIndex >= steps.length) return 0;
  const current = steps[currentStepIndex];
  let remaining =
    current.durationSeconds > 0
      ? Math.max(0, Math.ceil(currentStepRemainingMs / 1000))
      : estimateStepSeconds(current);
  for (let i = currentStepIndex + 1; i < steps.length; i += 1) {
    remaining += estimateStepSeconds(steps[i]);
  }
  return remaining;
}

export function formatClockMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatElapsedMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
