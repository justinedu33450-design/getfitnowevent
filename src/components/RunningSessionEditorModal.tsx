import { DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Check,
  Clock,
  Copy,
  Dumbbell,
  Footprints,
  GripVertical,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ExerciseCategory,
  ExerciseLibraryItem,
  MemberScheduleSession,
  ScheduledExerciseItem,
  TrainingProgram,
  VALIDATION_LIMITS,
} from '../types';
import {
  buildEffectiveProgramSessions,
  clearTrainingProgramSessionOverride,
  EffectiveProgramSession,
  rescheduleMemberSessionDay,
  resetMemberSessionDay,
  saveProgramSessionExercisesOverride,
} from '../services/firestoreService';
import {
  formatFrenchDateLong,
  formatFrenchDateShort,
  formatFrenchTime,
  toLocalDateInputValue,
  toLocalTimeInputValue,
} from '../utils/dateAndValidation';
import {
  findExerciseLibraryDetails,
  formatExerciseParamsSummary,
  getExerciseCategoryMeta,
  STARTER_EXERCISES,
} from '../utils/exerciseLibrary';
import {
  estimateExercisesDurationMinutes,
  RUNNING_DISTANCE_TEMPLATES,
} from '../utils/runningProgramGenerator';

interface UnifiedLibraryOption {
  id: string;
  name: string;
  category: ExerciseCategory;
  description: string;
  intensityHint?: string;
  defaultParams: {
    repetitions: number;
    durationSeconds: number;
    setsOrRounds: number;
    intraSetPauseSeconds: number;
    restBetweenRoundsSeconds: number;
  };
  isPresetOnly: boolean;
}

interface RunningSessionEditorModalProps {
  program: TrainingProgram;
  exercises: ExerciseLibraryItem[];
  memberSchedules?: MemberScheduleSession[];
  coachUid?: string;
  initialSessionKey?: string;
  onClose: () => void;
  onSaved?: (message: string) => void;
}

function cloneExercises(items: ScheduledExerciseItem[]): ScheduledExerciseItem[] {
  return items.map((ex) => ({ ...ex }));
}

function serializeDraft(
  title: string,
  durationMinutes: number,
  coachNotes: string,
  items: ScheduledExerciseItem[]
): string {
  return JSON.stringify({
    title: title.trim(),
    durationMinutes,
    coachNotes: coachNotes.trim(),
    items,
  });
}

export function RunningSessionEditorModal({
  program,
  exercises,
  memberSchedules = [],
  coachUid,
  initialSessionKey,
  onClose,
  onSaved,
}: RunningSessionEditorModalProps) {
  const generatedSessions = useMemo<EffectiveProgramSession[]>(
    () =>
      buildEffectiveProgramSessions(program, memberSchedules, Date.now()).filter(
        (s) => s.weekNumber >= 1
      ),
    [program, memberSchedules]
  );

  const initialKey = useMemo(() => {
    if (
      initialSessionKey &&
      generatedSessions.some((s) => s.key === initialSessionKey)
    ) {
      return initialSessionKey;
    }
    return generatedSessions[0]?.key ?? 'w1-s1';
  }, [initialSessionKey, generatedSessions]);

  const [selectedSessionKey, setSelectedSessionKey] =
    useState<string>(initialKey);

  const activeSession: EffectiveProgramSession | undefined = useMemo(
    () =>
      generatedSessions.find((s) => s.key === selectedSessionKey) ??
      generatedSessions[0],
    [generatedSessions, selectedSessionKey]
  );

  const totalWeeks = program.durationWeeks || 12;
  const [selectedWeek, setSelectedWeek] = useState<number>(
    activeSession?.weekNumber ?? 1
  );

  const sessionsInWeek = useMemo(
    () => generatedSessions.filter((s) => s.weekNumber === selectedWeek),
    [generatedSessions, selectedWeek]
  );

  // Form draft for the active session
  const [sessionTitle, setSessionTitle] = useState<string>(
    activeSession?.title ?? ''
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(
    activeSession?.durationMinutes ?? 45
  );
  const [coachNotes, setCoachNotes] = useState<string>(
    activeSession?.coachNotes ?? ''
  );
  const [sessionExercises, setSessionExercises] = useState<
    ScheduledExerciseItem[]
  >(() => cloneExercises(activeSession?.exercises ?? []));

  const [baselineSnapshot, setBaselineSnapshot] = useState<string>(() =>
    serializeDraft(
      activeSession?.title ?? '',
      activeSession?.durationMinutes ?? 45,
      activeSession?.coachNotes ?? '',
      activeSession?.exercises ?? []
    )
  );

  // Sync draft when activeSession changes (either after switching key or after Firestore update)
  useEffect(() => {
    if (!activeSession) return;
    setSelectedWeek(activeSession.weekNumber);
    setSessionTitle(activeSession.title);
    setDurationMinutes(activeSession.durationMinutes);
    setCoachNotes(activeSession.coachNotes);
    const cloned = cloneExercises(activeSession.exercises);
    setSessionExercises(cloned);
    setBaselineSnapshot(
      serializeDraft(
        activeSession.title,
        activeSession.durationMinutes,
        activeSession.coachNotes,
        cloned
      )
    );
    setReplacingIndex(null);
  }, [
    activeSession?.key,
    activeSession?.title,
    activeSession?.durationMinutes,
    activeSession?.coachNotes,
    activeSession?.exercises,
    activeSession?.isCustomized,
  ]);

  const isDirty = useMemo(
    () =>
      serializeDraft(
        sessionTitle,
        durationMinutes,
        coachNotes,
        sessionExercises
      ) !== baselineSnapshot,
    [sessionTitle, durationMinutes, coachNotes, sessionExercises, baselineSnapshot]
  );

  // Library search, category & mobile view toggle
  const [mobilePane, setMobilePane] = useState<'session' | 'library'>('session');
  const [libSearch, setLibSearch] = useState('');
  const [libCategory, setLibCategory] = useState<'all' | ExerciseCategory>('all');
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null);
  const [keepReplacedParams, setKeepReplacedParams] = useState<boolean>(false);

  // Quick custom exercise creator
  const [customFormOpen, setCustomFormOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] =
    useState<ExerciseCategory>('running');
  const [customReps, setCustomReps] = useState(8);
  const [customDurationSec, setCustomDurationSec] = useState(30);
  const [customRounds, setCustomRounds] = useState(2);
  const [customPauseSec, setCustomPauseSec] = useState(20);
  const [customRestSec, setCustomRestSec] = useState(90);
  const [customNotes, setCustomNotes] = useState('');

  // Pending navigation prompt if user switches session while dirty
  const [pendingSwitchKey, setPendingSwitchKey] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [movePanelOpen, setMovePanelOpen] = useState(false);
  const [moveDateStr, setMoveDateStr] = useState<string>(() =>
    activeSession
      ? toLocalDateInputValue(activeSession.scheduledDate)
      : toLocalDateInputValue(new Date())
  );
  const [moveTimeStr, setMoveTimeStr] = useState<string>(() =>
    activeSession
      ? toLocalTimeInputValue(activeSession.scheduledDate) || '09:00'
      : '09:00'
  );
  const [movingSession, setMovingSession] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const activeScheduledMs = activeSession?.scheduledDate.getTime() ?? 0;
  useEffect(() => {
    setMovePanelOpen(false);
  }, [activeSession?.key]);

  useEffect(() => {
    if (!activeSession) return;
    setMoveDateStr(toLocalDateInputValue(activeSession.scheduledDate));
    setMoveTimeStr(toLocalTimeInputValue(activeSession.scheduledDate) || '09:00');
  }, [activeSession?.key, activeScheduledMs]);

  // Drag-and-drop state
  const [dragState, setDragState] = useState<
    | { kind: 'library'; option: UnifiedLibraryOption }
    | { kind: 'session'; index: number }
    | null
  >(null);
  const [dropTarget, setDropTarget] = useState<
    { index: number; position: 'before' | 'after' } | 'append' | null
  >(null);
  const dragAllowedRef = useRef<boolean>(true);

  const unifiedLibrary = useMemo<UnifiedLibraryOption[]>(() => {
    const storedMap = new Map<string, UnifiedLibraryOption>();
    for (const ex of exercises) {
      storedMap.set(ex.name.trim().toLowerCase(), {
        id: ex.id,
        name: ex.name,
        category: ex.category,
        description: ex.description,
        intensityHint: ex.intensityHint,
        defaultParams: ex.defaultParams,
        isPresetOnly: false,
      });
    }
    const result: UnifiedLibraryOption[] = Array.from(storedMap.values());
    for (const preset of STARTER_EXERCISES) {
      const key = preset.name.trim().toLowerCase();
      if (!storedMap.has(key)) {
        result.push({
          id: preset.presetId,
          name: preset.name,
          category: preset.category,
          description: preset.description,
          intensityHint: preset.intensityHint,
          defaultParams: preset.defaultParams,
          isPresetOnly: true,
        });
      }
    }
    return result;
  }, [exercises]);

  const filteredLibrary = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return unifiedLibrary.filter((item) => {
      if (libCategory !== 'all' && item.category !== libCategory) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        (item.intensityHint ?? '').toLowerCase().includes(q)
      );
    });
  }, [unifiedLibrary, libSearch, libCategory]);

  const estimatedMinutes = useMemo(
    () => estimateExercisesDurationMinutes(sessionExercises),
    [sessionExercises]
  );

  const handleRequestSessionSwitch = (nextKey: string) => {
    if (nextKey === selectedSessionKey) return;
    setFeedback(null);
    if (isDirty) {
      setPendingSwitchKey(nextKey);
      return;
    }
    setSelectedSessionKey(nextKey);
  };

  const handleSelectWeek = (weekNum: number) => {
    setSelectedWeek(weekNum);
    const firstInWeek = generatedSessions.find((s) => s.weekNumber === weekNum);
    if (firstInWeek) {
      handleRequestSessionSwitch(firstInWeek.key);
    }
  };

  const buildScheduledFromLibrary = (
    option: UnifiedLibraryOption
  ): ScheduledExerciseItem => ({
    exerciseId: option.id,
    name: option.name,
    category: option.category,
    repetitions: option.defaultParams.repetitions,
    durationSeconds: option.defaultParams.durationSeconds,
    setsOrRounds: option.defaultParams.setsOrRounds,
    intraSetPauseSeconds: option.defaultParams.intraSetPauseSeconds,
    restBetweenRoundsSeconds: option.defaultParams.restBetweenRoundsSeconds,
    notes: option.intensityHint ?? '',
  });

  const handlePickFromLibrary = (option: UnifiedLibraryOption) => {
    setFeedback(null);
    if (replacingIndex !== null && replacingIndex < sessionExercises.length) {
      const current = sessionExercises[replacingIndex];
      const replacement: ScheduledExerciseItem = keepReplacedParams
        ? {
            ...current,
            exerciseId: option.id,
            name: option.name,
            category: option.category,
          }
        : buildScheduledFromLibrary(option);
      setSessionExercises((prev) =>
        prev.map((item, idx) => (idx === replacingIndex ? replacement : item))
      );
      setReplacingIndex(null);
      setMobilePane('session');
      return;
    }

    setSessionExercises((prev) => [...prev, buildScheduledFromLibrary(option)]);
    setMobilePane('session');
  };

  const handleAddOrReplaceCustomExercise = () => {
    const cleanName = customName.trim().slice(0, VALIDATION_LIMITS.EXERCISE_NAME_MAX);
    if (cleanName.length < VALIDATION_LIMITS.EXERCISE_NAME_MIN) {
      setFeedback({
        type: 'error',
        text: 'Le nom de l’exercice libre doit contenir au moins 2 caractères.',
      });
      return;
    }
    const newItem: ScheduledExerciseItem = {
      exerciseId: `custom-${Date.now().toString(36)}`,
      name: cleanName,
      category: customCategory,
      repetitions: Math.min(
        VALIDATION_LIMITS.EXERCISE_REPS_MAX,
        Math.max(VALIDATION_LIMITS.EXERCISE_REPS_MIN, Math.round(customReps || 0))
      ),
      durationSeconds: Math.min(
        VALIDATION_LIMITS.EXERCISE_DURATION_MAX,
        Math.max(
          VALIDATION_LIMITS.EXERCISE_DURATION_MIN,
          Math.round(customDurationSec || 0)
        )
      ),
      setsOrRounds: Math.min(
        VALIDATION_LIMITS.EXERCISE_ROUNDS_MAX,
        Math.max(
          VALIDATION_LIMITS.EXERCISE_ROUNDS_MIN,
          Math.round(customRounds || 1)
        )
      ),
      intraSetPauseSeconds: Math.min(
        VALIDATION_LIMITS.EXERCISE_PAUSE_MAX,
        Math.max(
          VALIDATION_LIMITS.EXERCISE_PAUSE_MIN,
          Math.round(customPauseSec || 0)
        )
      ),
      restBetweenRoundsSeconds: Math.min(
        VALIDATION_LIMITS.EXERCISE_REST_MAX,
        Math.max(
          VALIDATION_LIMITS.EXERCISE_REST_MIN,
          Math.round(customRestSec || 0)
        )
      ),
      notes: customNotes.trim().slice(0, VALIDATION_LIMITS.SESSION_EXERCISE_NOTES_MAX),
    };

    if (replacingIndex !== null && replacingIndex < sessionExercises.length) {
      const current = sessionExercises[replacingIndex];
      const finalItem = keepReplacedParams
        ? {
            ...current,
            exerciseId: newItem.exerciseId,
            name: newItem.name,
            category: newItem.category,
          }
        : newItem;
      setSessionExercises((prev) =>
        prev.map((item, idx) => (idx === replacingIndex ? finalItem : item))
      );
      setReplacingIndex(null);
    } else {
      setSessionExercises((prev) => [...prev, newItem]);
    }

    setCustomName('');
    setCustomNotes('');
    setCustomFormOpen(false);
    setMobilePane('session');
  };

  const handleUpdateExerciseField = <K extends keyof ScheduledExerciseItem>(
    idx: number,
    field: K,
    value: ScheduledExerciseItem[K]
  ) => {
    setSessionExercises((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleInsertLibraryAt = (
    option: UnifiedLibraryOption,
    insertIndex: number
  ) => {
    setFeedback(null);
    const safeIndex = Math.max(0, Math.min(sessionExercises.length, insertIndex));
    setSessionExercises((prev) => {
      const next = [...prev];
      next.splice(safeIndex, 0, buildScheduledFromLibrary(option));
      return next;
    });
    if (replacingIndex !== null && safeIndex <= replacingIndex) {
      setReplacingIndex(replacingIndex + 1);
    }
    setMobilePane('session');
  };

  const handleReorderExercise = (fromIndex: number, rawTargetIndex: number) => {
    if (fromIndex < 0 || fromIndex >= sessionExercises.length) return;
    const bounded = Math.max(0, Math.min(sessionExercises.length, rawTargetIndex));
    const adjusted = fromIndex < bounded ? bounded - 1 : bounded;
    if (adjusted === fromIndex) return;
    setSessionExercises((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(adjusted, 0, moved);
      return next;
    });
    if (replacingIndex !== null) {
      if (replacingIndex === fromIndex) {
        setReplacingIndex(adjusted);
      } else if (fromIndex < replacingIndex && adjusted >= replacingIndex) {
        setReplacingIndex(replacingIndex - 1);
      } else if (fromIndex > replacingIndex && adjusted <= replacingIndex) {
        setReplacingIndex(replacingIndex + 1);
      }
    }
  };

  const resetDragState = () => {
    setDragState(null);
    setDropTarget(null);
    dragAllowedRef.current = true;
  };

  const resolveDropIndex = (
    target: { index: number; position: 'before' | 'after' } | 'append' | null
  ): number => {
    if (!target || target === 'append') return sessionExercises.length;
    return target.position === 'before' ? target.index : target.index + 1;
  };

  const handleDropAt = (
    e: DragEvent,
    explicitTarget: { index: number; position: 'before' | 'after' } | 'append'
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const insertIdx = resolveDropIndex(explicitTarget);

    if (dragState?.kind === 'library') {
      handleInsertLibraryAt(dragState.option, insertIdx);
      resetDragState();
      return;
    }

    if (dragState?.kind === 'session') {
      handleReorderExercise(dragState.index, insertIdx);
      resetDragState();
      return;
    }

    const transferText = e.dataTransfer?.getData('text/plain') || '';
    if (transferText.startsWith('lib:')) {
      const id = transferText.slice(4);
      const found = unifiedLibrary.find((o) => o.id === id);
      if (found) {
        handleInsertLibraryAt(found, insertIdx);
      }
    } else if (transferText.startsWith('block:')) {
      const fromIdx = Number(transferText.slice(6));
      if (Number.isInteger(fromIdx)) {
        handleReorderExercise(fromIdx, insertIdx);
      }
    }
    resetDragState();
  };

  const handleMoveExercise = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= sessionExercises.length) return;
    setSessionExercises((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
    if (replacingIndex === idx) setReplacingIndex(target);
  };

  const handleDuplicateExercise = (idx: number) => {
    setSessionExercises((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, { ...prev[idx] });
      return next;
    });
  };

  const handleRemoveExercise = (idx: number) => {
    setSessionExercises((prev) => prev.filter((_, i) => i !== idx));
    if (replacingIndex === idx) {
      setReplacingIndex(null);
    } else if (replacingIndex !== null && replacingIndex > idx) {
      setReplacingIndex(replacingIndex - 1);
    }
  };

  const handleStartReplace = (idx: number) => {
    setReplacingIndex((prev) => (prev === idx ? null : idx));
    setMobilePane('library');
  };

  const saveCurrentSession = async (): Promise<boolean> => {
    if (!activeSession) return false;
    setFeedback(null);

    const cleanTitle = sessionTitle.trim();
    if (cleanTitle.length < VALIDATION_LIMITS.TITLE_MIN) {
      setFeedback({
        type: 'error',
        text: 'Le titre de la séance doit contenir au moins 2 caractères.',
      });
      return false;
    }

    for (const ex of sessionExercises) {
      if (ex.name.trim().length < VALIDATION_LIMITS.EXERCISE_NAME_MIN) {
        setFeedback({
          type: 'error',
          text: 'Chaque exercice doit avoir un nom d’au moins 2 caractères.',
        });
        return false;
      }
    }

    setSaving(true);
    try {
      await saveProgramSessionExercisesOverride({
        program,
        sessionKey: activeSession.key,
        title: cleanTitle,
        durationMinutes,
        coachNotes,
        exercises: sessionExercises,
      });
      const snapshot = serializeDraft(
        cleanTitle,
        durationMinutes,
        coachNotes,
        sessionExercises
      );
      setBaselineSnapshot(snapshot);
      const msg = `Séance S${activeSession.weekNumber}·#${activeSession.sessionIndexInWeek} (« ${cleanTitle} ») enregistrée.`;
      setFeedback({ type: 'success', text: msg });
      onSaved?.(msg);
      return true;
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’enregistrer les modifications de la séance.',
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await saveCurrentSession();
  };

  const handleResetToDefault = async () => {
    if (!activeSession) return;
    setResetting(true);
    setFeedback(null);
    try {
      await clearTrainingProgramSessionOverride({
        program,
        sessionKey: activeSession.key,
      });
      const msg = `Séance S${activeSession.weekNumber}·#${activeSession.sessionIndexInWeek} réinitialisée selon le plan d’origine.`;
      setFeedback({ type: 'success', text: msg });
      onSaved?.(msg);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de réinitialiser cette séance.',
      });
    } finally {
      setResetting(false);
    }
  };

  const handleRescheduleActiveSession = async () => {
    if (!activeSession) return;
    setFeedback(null);
    if (!moveDateStr || !moveTimeStr) {
      setFeedback({
        type: 'error',
        text: 'Veuillez choisir une date et une heure pour déplacer cette séance.',
      });
      return;
    }
    const [yStr, mStr, dStr] = moveDateStr.split('-');
    const [hhStr, mmStr] = moveTimeStr.split(':');
    const newStartDate = new Date(
      Number(yStr),
      Number(mStr) - 1,
      Number(dStr),
      Number(hhStr),
      Number(mmStr),
      0,
      0
    );
    if (Number.isNaN(newStartDate.getTime())) {
      setFeedback({
        type: 'error',
        text: 'Date ou heure de déplacement invalide.',
      });
      return;
    }

    setMovingSession(true);
    try {
      await rescheduleMemberSessionDay({
        target: {
          kind: 'prog',
          programId: program.id,
          sessionKey: activeSession.key,
        },
        memberEmail: program.memberEmail,
        memberName: program.memberName,
        title: sessionTitle.trim() || activeSession.title,
        discipline: activeSession.discipline,
        durationMinutes: durationMinutes || activeSession.durationMinutes,
        coachUid: coachUid || program.coachUid,
        coachName: program.coachName,
        newStartDate,
        currentUserUid: coachUid || program.coachUid || '',
        actorRole: 'coach',
        existingOverrideDoc: activeSession.memberMoveOverrideDoc,
      });
      const msg = `Séance S${activeSession.weekNumber}·#${activeSession.sessionIndexInWeek} déplacée au ${formatFrenchDateLong(newStartDate)} à ${formatFrenchTime(newStartDate)}.`;
      setFeedback({ type: 'success', text: msg });
      setMovePanelOpen(false);
      onSaved?.(msg);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de déplacer cette séance pour le moment.',
      });
    } finally {
      setMovingSession(false);
    }
  };

  const handleResetActiveSessionDay = async () => {
    if (!activeSession?.memberMoveOverrideDoc) return;
    setMovingSession(true);
    setFeedback(null);
    try {
      await resetMemberSessionDay(activeSession.memberMoveOverrideDoc.id);
      const msg = `Séance S${activeSession.weekNumber}·#${activeSession.sessionIndexInWeek} rétablie au ${formatFrenchDateLong(activeSession.coachPlannedDate)}.`;
      setFeedback({ type: 'success', text: msg });
      setMovePanelOpen(false);
      onSaved?.(msg);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de rétablir la date initiale de cette séance.',
      });
    } finally {
      setMovingSession(false);
    }
  };

  const tpl = RUNNING_DISTANCE_TEMPLATES[program.distance];
  const customizedCount = program.sessionOverrides?.length ?? 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="running-session-editor-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-md sm:items-center sm:p-4 dark:bg-black/70"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-[24px] border border-[var(--ios-separator)] bg-white shadow-2xl sm:rounded-[24px] dark:bg-[#1C1C1E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-black/15 sm:hidden dark:bg-white/20"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-separator)] bg-white/90 px-5 py-3.5 backdrop-blur-md dark:bg-[#1C1C1E]/90">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
              <Footprints className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="running-session-editor-title"
                className="ios-title-3 font-semibold text-[var(--ios-label)] truncate"
              >
                Personnaliser les séances · {program.memberName}
              </h2>
              <p className="ios-footnote mt-0.5 text-[var(--ios-label-secondary)] truncate tabular-nums">
                {program.title} · {tpl.shortLabel} ({totalWeeks} sem. ·{' '}
                {program.sessionsPerWeek} séances/sem.)
                {program.goalAt
                  ? ` · Jour J : ${formatFrenchDateShort(program.goalAt.toDate())}`
                  : ''}
                {customizedCount > 0
                  ? ` · ${customizedCount} séance(s) personnalisée(s)`
                  : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Week & Session Navigator */}
        <div className="space-y-2 border-b border-[var(--ios-separator)] bg-[#F2F2F7] px-5 py-2.5 dark:bg-[#2C2C2E]/70">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="mr-1 shrink-0 text-xs font-medium text-[var(--ios-label-secondary)]">
              Semaines :
            </span>
            {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((wk) => {
              const hasCustomInWeek = generatedSessions.some(
                (s) => s.weekNumber === wk && s.isCustomized
              );
              const isSelected = selectedWeek === wk;
              return (
                <button
                  key={wk}
                  type="button"
                  onClick={() => handleSelectWeek(wk)}
                  className={`relative inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                      : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label)] hover:bg-black/[0.03] dark:bg-[#1C1C1E] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>S{wk}</span>
                  {hasCustomInWeek && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected
                          ? 'bg-white'
                          : 'bg-[#FF9500] dark:bg-[#FF9F0A]'
                      }`}
                      title="Contient au moins une séance personnalisée"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 shrink-0 text-xs font-medium text-[var(--ios-label-secondary)]">
              Séances S{selectedWeek} :
            </span>
            {sessionsInWeek.map((sess) => {
              const active = sess.key === activeSession?.key;
              return (
                <button
                  key={sess.key}
                  type="button"
                  onClick={() => handleRequestSessionSwitch(sess.key)}
                  className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-left text-xs transition-colors cursor-pointer ${
                    active
                      ? 'border-[#007AFF] bg-[#007AFF] font-semibold text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                      : 'border-[var(--ios-separator)] bg-white font-medium text-[var(--ios-label)] hover:bg-black/[0.03] dark:bg-[#1C1C1E] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="font-semibold tabular-nums">
                    #{sess.sessionIndexInWeek}
                  </span>
                  <span className="max-w-[170px] truncate">{sess.title}</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      active
                        ? 'text-white/85'
                        : sess.isRaceDay
                          ? 'font-semibold text-[#C93400] dark:text-[#FF9F0A]'
                          : 'text-[var(--ios-label-secondary)]'
                    }`}
                  >
                    {formatFrenchDateShort(sess.scheduledDate)} · {sess.exercises.length} ex.
                  </span>
                  {sess.isMovedByMember && (
                    <span
                      className={`text-[11px] font-medium ${
                        active
                          ? 'text-white/95'
                          : 'text-[#007AFF] dark:text-[#0A84FF]'
                      }`}
                    >
                      · Déplacée
                    </span>
                  )}
                  {sess.isCustomized && (
                    <span
                      className={`text-[11px] font-medium ${
                        active
                          ? 'text-white/95'
                          : 'text-[#C93400] dark:text-[#FF9F0A]'
                      }`}
                    >
                      · Modifiée
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {pendingSwitchKey && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[#FF9500]/30 bg-[#FF9500]/10 px-3.5 py-2.5 text-xs text-[var(--ios-label)] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/15">
              <span className="font-medium text-[#C93400] dark:text-[#FF9F0A]">
                Vous avez des modifications non enregistrées sur la séance actuelle.
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    const ok = await saveCurrentSession();
                    if (ok && pendingSwitchKey) {
                      setSelectedSessionKey(pendingSwitchKey);
                      setPendingSwitchKey(null);
                    }
                  }}
                  className="min-h-[34px] rounded-[10px] bg-[#007AFF] px-3 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0A84FF] cursor-pointer"
                >
                  Enregistrer et changer
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextKey = pendingSwitchKey;
                    setPendingSwitchKey(null);
                    if (nextKey) setSelectedSessionKey(nextKey);
                  }}
                  className="min-h-[34px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-3 py-1 text-xs font-semibold text-[var(--ios-label)] hover:bg-black/[0.03] dark:bg-[#1C1C1E] dark:hover:bg-white/[0.05] cursor-pointer"
                >
                  Ignorer
                </button>
                <button
                  type="button"
                  onClick={() => setPendingSwitchKey(null)}
                  className="min-h-[34px] rounded-[10px] px-2.5 py-1 text-xs font-medium text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] cursor-pointer"
                >
                  Rester
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mobile pane switcher */}
        <div className="flex border-b border-[var(--ios-separator)] bg-white px-5 py-2 lg:hidden dark:bg-[#1C1C1E]">
          <div className="grid w-full grid-cols-2 gap-1 rounded-[12px] bg-[#F2F2F7] p-1 dark:bg-[#2C2C2E]">
            <button
              type="button"
              onClick={() => setMobilePane('session')}
              className={`min-h-[36px] rounded-[9px] px-3 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                mobilePane === 'session'
                  ? 'bg-white text-[#007AFF] shadow-2xs dark:bg-[#1C1C1E] dark:text-[#0A84FF]'
                  : 'text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)]'
              }`}
            >
              Séance ({sessionExercises.length} ex.)
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('library')}
              className={`min-h-[36px] rounded-[9px] px-3 text-xs font-semibold transition-colors cursor-pointer ${
                mobilePane === 'library'
                  ? 'bg-white text-[#007AFF] shadow-2xs dark:bg-[#1C1C1E] dark:text-[#0A84FF]'
                  : 'text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)]'
              }`}
            >
              {replacingIndex !== null
                ? 'Choisir remplaçant'
                : 'Bibliothèque (+)'}
            </button>
          </div>
        </div>

        {/* Main Body */}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
            {/* LEFT PANE: Exercise Library + Quick Custom */}
            <aside
              className={`flex min-h-0 flex-col border-b border-[var(--ios-separator)] bg-[#F2F2F7]/75 lg:col-span-5 lg:border-b-0 lg:border-r dark:bg-black/45 ${
                mobilePane === 'library' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="space-y-2.5 border-b border-[var(--ios-separator)] p-4">
                {replacingIndex !== null && sessionExercises[replacingIndex] && (
                  <div className="space-y-2 rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/10 p-3 text-xs text-[var(--ios-label)] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold leading-snug text-[#007AFF] dark:text-[#0A84FF]">
                        Remplacer l’exercice #{replacingIndex + 1} : «{' '}
                        {sessionExercises[replacingIndex].name} »
                      </p>
                      <button
                        type="button"
                        onClick={() => setReplacingIndex(null)}
                        className="shrink-0 rounded-[8px] px-2 py-1 text-xs font-semibold text-[#007AFF] hover:bg-[#007AFF]/10 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/15 cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-[var(--ios-label-secondary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={keepReplacedParams}
                        onChange={(e) => setKeepReplacedParams(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#007AFF] dark:accent-[#0A84FF]"
                      />
                      <span>
                        Conserver les paramètres actuels (rép., durée, tours, pause, repos)
                      </span>
                    </label>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="ios-subheadline font-semibold text-[var(--ios-label)]">
                    Bibliothèque d’exercices
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomFormOpen((v) => !v)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2.5 py-1 text-xs font-semibold text-[#007AFF] transition-colors hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{customFormOpen ? 'Fermer libre' : 'Exercice libre'}</span>
                  </button>
                </div>

                {customFormOpen && (
                  <div className="space-y-2.5 rounded-[16px] border border-[var(--ios-separator)] bg-white p-3.5 dark:bg-[#1C1C1E]">
                    <p className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                      {replacingIndex !== null
                        ? `Remplacer #${replacingIndex + 1} par un exercice sur mesure`
                        : 'Créer et ajouter un exercice sur mesure'}
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        maxLength={VALIDATION_LIMITS.EXERCISE_NAME_MAX}
                        value={customName}
                        onChange={(e) => setCustomName(e.target.value)}
                        placeholder="Nom de l'exercice..."
                        className="sm:col-span-2 min-h-[38px] rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-xs text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                      />
                      <select
                        value={customCategory}
                        onChange={(e) =>
                          setCustomCategory(e.target.value as ExerciseCategory)
                        }
                        className="min-h-[38px] rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-xs text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF]"
                      >
                        <option value="running">Running</option>
                        <option value="strength">Renforcement</option>
                        <option value="mobility">Mobilité</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                          Rép.
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={customReps}
                          onChange={(e) =>
                            setCustomReps(Math.max(0, Number(e.target.value) || 0))
                          }
                          className="mt-0.5 min-h-[34px] w-full rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                          Durée (s)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={7200}
                          value={customDurationSec}
                          onChange={(e) =>
                            setCustomDurationSec(
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="mt-0.5 min-h-[34px] w-full rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                          Tours
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={customRounds}
                          onChange={(e) =>
                            setCustomRounds(
                              Math.max(1, Number(e.target.value) || 1)
                            )
                          }
                          className="mt-0.5 min-h-[34px] w-full rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                          Pause (s)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={600}
                          value={customPauseSec}
                          onChange={(e) =>
                            setCustomPauseSec(
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="mt-0.5 min-h-[34px] w-full rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                          Repos (s)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={1800}
                          value={customRestSec}
                          onChange={(e) =>
                            setCustomRestSec(
                              Math.max(0, Number(e.target.value) || 0)
                            )
                          }
                          className="mt-0.5 min-h-[34px] w-full rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={VALIDATION_LIMITS.SESSION_EXERCISE_NOTES_MAX}
                        value={customNotes}
                        onChange={(e) => setCustomNotes(e.target.value)}
                        placeholder="Consigne / allure (optionnel)..."
                        className="min-h-[36px] flex-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-xs text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                      />
                      <button
                        type="button"
                        onClick={handleAddOrReplaceCustomExercise}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] bg-[#007AFF] px-3 py-1 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#0A84FF] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {replacingIndex !== null ? 'Remplacer' : 'Ajouter'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ios-label-secondary)]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={libSearch}
                    onChange={(e) => setLibSearch(e.target.value)}
                    placeholder="Rechercher un exercice (VMA, squat, gainage...)"
                    className="min-h-[40px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-9 pr-3 text-xs text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: 'all', label: 'Tous' },
                      { key: 'running', label: 'Running' },
                      { key: 'strength', label: 'Renforcement' },
                      { key: 'mobility', label: 'Mobilité' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => setLibCategory(cat.key)}
                      className={`min-h-[32px] rounded-[10px] border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                        libCategory === cat.key
                          ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                          : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
                {filteredLibrary.length === 0 ? (
                  <p className="rounded-[16px] border border-dashed border-[var(--ios-separator)] p-4 text-center text-xs text-[var(--ios-label-secondary)]">
                    Aucun exercice trouvé pour ce filtre.
                  </p>
                ) : (
                  filteredLibrary.map((opt) => {
                    const meta = getExerciseCategoryMeta(opt.category);
                    const isBeingDragged =
                      dragState?.kind === 'library' && dragState.option.id === opt.id;
                    return (
                      <div
                        key={opt.id}
                        draggable
                        onMouseDown={(e) => {
                          const targetEl = e.target as HTMLElement;
                          dragAllowedRef.current = !targetEl.closest('button');
                        }}
                        onDragStart={(e) => {
                          if (!dragAllowedRef.current) {
                            e.preventDefault();
                            return;
                          }
                          e.dataTransfer.effectAllowed = 'copy';
                          e.dataTransfer.setData('text/plain', `lib:${opt.id}`);
                          setDragState({ kind: 'library', option: opt });
                        }}
                        onDragEnd={resetDragState}
                        className={`group flex items-start justify-between gap-2.5 rounded-[16px] border bg-white p-3 transition-all select-none cursor-grab active:cursor-grabbing dark:bg-[#1C1C1E] ${
                          isBeingDragged
                            ? 'scale-[0.98] border-[#007AFF] opacity-50 ring-2 ring-[#007AFF]/25 dark:border-[#0A84FF] dark:ring-[#0A84FF]/25'
                            : 'border-[var(--ios-separator)] hover:border-black/20 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2">
                          <span
                            aria-hidden="true"
                            title="Glisser vers la séance"
                            className="mt-0.5 inline-flex shrink-0 items-center justify-center text-[var(--ios-label-tertiary)] transition-colors group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-1.5">
                              <p className="text-xs font-semibold text-[var(--ios-label)] truncate">
                                {opt.name}
                              </p>
                              <span className="text-[11px] font-medium text-[var(--ios-label-secondary)]">
                                · {meta.shortLabel}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px] font-medium text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                              {formatExerciseParamsSummary(opt.defaultParams)}
                            </p>
                            {opt.intensityHint && (
                              <p className="mt-0.5 text-[11px] text-[var(--ios-label-secondary)] truncate">
                                {opt.intensityHint}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handlePickFromLibrary(opt)}
                          className={`inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-[10px] px-2.5 py-1 text-xs font-semibold transition-opacity hover:opacity-90 cursor-pointer ${
                            replacingIndex !== null
                              ? 'bg-[#FF9500] text-white dark:bg-[#FF9F0A] dark:text-black'
                              : 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                          }`}
                        >
                          {replacingIndex !== null ? (
                            <>
                              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Remplacer</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Ajouter</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>

            {/* RIGHT PANE: Session Details & Editable Exercises */}
            <div
              className={`min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-5 lg:col-span-7 space-y-4 ${
                mobilePane === 'session' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              {activeSession && (
                <div className="space-y-3 rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-4 py-3 dark:bg-[#2C2C2E]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                          Semaine {activeSession.weekNumber} · Séance{' '}
                          {activeSession.sessionIndexInWeek} ·{' '}
                          {formatFrenchDateShort(activeSession.scheduledDate)}
                        </span>
                        <span className="text-xs font-medium text-[var(--ios-label-secondary)]">
                          · {activeSession.focusLabel}
                        </span>
                        {activeSession.isMovedByMember && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                            · <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                            Déplacée
                          </span>
                        )}
                        {activeSession.isCustomized && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C93400] dark:text-[#FF9F0A]">
                            · <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Personnalisée
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--ios-label-secondary)]">
                        {activeSession.targetPaceLabel}
                      </p>
                      {activeSession.isMovedByMember && (
                        <p className="text-xs font-medium text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                          Prévu initialement le{' '}
                          {formatFrenchDateShort(activeSession.coachPlannedDate)} à{' '}
                          {formatFrenchTime(activeSession.coachPlannedDate)}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={movingSession || saving}
                        onClick={() => setMovePanelOpen((v) => !v)}
                        className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer ${
                          movePanelOpen
                            ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                            : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label)] hover:bg-black/[0.03] dark:bg-[#1C1C1E] dark:hover:bg-white/[0.05]'
                        }`}
                      >
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Déplacer le jour</span>
                      </button>

                      {activeSession.isCustomized && (
                        <button
                          type="button"
                          disabled={resetting || saving}
                          onClick={() => void handleResetToDefault()}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-[var(--ios-separator)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ios-label)] transition-colors hover:bg-black/[0.03] disabled:opacity-50 dark:bg-[#1C1C1E] dark:hover:bg-white/[0.05] cursor-pointer"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {resetting
                              ? 'Réinitialisation...'
                              : 'Réinitialiser d’origine'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {movePanelOpen && (
                    <div className="space-y-2.5 rounded-[12px] border border-[var(--ios-separator)] bg-white p-3.5 dark:bg-[#1C1C1E]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-xs font-medium text-[var(--ios-label-secondary)]">
                          Décalage rapide :
                        </span>
                        {[
                          { label: '−1 jour', days: -1 },
                          { label: '+1 jour', days: 1 },
                          { label: '+2 jours', days: 2 },
                          { label: '+3 jours', days: 3 },
                        ].map((opt) => {
                          const candidate = new Date(activeSession.scheduledDate);
                          candidate.setDate(candidate.getDate() + opt.days);
                          const candidateIso = toLocalDateInputValue(candidate);
                          const selected = moveDateStr === candidateIso;
                          return (
                            <button
                              key={opt.days}
                              type="button"
                              onClick={() => setMoveDateStr(candidateIso)}
                              className={`min-h-[32px] rounded-[10px] border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                                selected
                                  ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                                  : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label)] hover:bg-black/[0.04] dark:bg-[#2C2C2E] dark:hover:bg-white/[0.06]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-end gap-2.5">
                        <div>
                          <label
                            htmlFor="rse-move-date"
                            className="block text-xs font-medium text-[var(--ios-label-secondary)]"
                          >
                            Nouveau jour
                          </label>
                          <input
                            id="rse-move-date"
                            type="date"
                            value={moveDateStr}
                            onChange={(e) => setMoveDateStr(e.target.value)}
                            className="mt-1 min-h-[38px] rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="rse-move-time"
                            className="block text-xs font-medium text-[var(--ios-label-secondary)]"
                          >
                            Heure
                          </label>
                          <input
                            id="rse-move-time"
                            type="time"
                            value={moveTimeStr}
                            onChange={(e) => setMoveTimeStr(e.target.value)}
                            className="mt-1 min-h-[38px] rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={movingSession}
                          onClick={() => void handleRescheduleActiveSession()}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[#007AFF] px-3.5 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50 dark:bg-[#0A84FF] cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {movingSession ? 'Déplacement...' : 'Valider le jour'}
                          </span>
                        </button>
                        {activeSession.isMovedByMember &&
                          activeSession.memberMoveOverrideDoc && (
                            <button
                              type="button"
                              disabled={movingSession}
                              onClick={() => void handleResetActiveSessionDay()}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--ios-separator)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--ios-label)] hover:bg-black/[0.03] disabled:opacity-50 dark:bg-[#2C2C2E] dark:hover:bg-white/[0.06] cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Jour initial</span>
                            </button>
                          )}
                      </div>

                      {program.goalAt &&
                        moveDateStr &&
                        (() => {
                          const parts = moveDateStr.split('-').map(Number);
                          if (
                            parts.length !== 3 ||
                            parts.some((n) => !Number.isFinite(n))
                          ) {
                            return null;
                          }
                          const goalDate = program.goalAt.toDate();
                          const candidateMs = new Date(
                            parts[0],
                            parts[1] - 1,
                            parts[2]
                          ).getTime();
                          const goalMs = new Date(
                            goalDate.getFullYear(),
                            goalDate.getMonth(),
                            goalDate.getDate()
                          ).getTime();
                          if (candidateMs <= goalMs) return null;
                          return (
                            <p className="text-xs font-medium text-[#C93400] dark:text-[#FF9F0A]">
                              Attention : cette date dépasse le jour de l’objectif (
                              {formatFrenchDateShort(goalDate)}).
                            </p>
                          );
                        })()}
                    </div>
                  )}
                </div>
              )}

              {/* Session Title, Duration & Coach Notes */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="sm:col-span-3">
                  <label
                    htmlFor="rse-title"
                    className="ios-footnote block font-medium text-[var(--ios-label-secondary)]"
                  >
                    Titre de la séance *
                  </label>
                  <input
                    id="rse-title"
                    type="text"
                    required
                    minLength={VALIDATION_LIMITS.TITLE_MIN}
                    maxLength={VALIDATION_LIMITS.TITLE_MAX}
                    value={sessionTitle}
                    onChange={(e) => setSessionTitle(e.target.value)}
                    className="mt-1 min-h-[42px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-sm font-medium text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1">
                    <label
                      htmlFor="rse-duration"
                      className="ios-footnote block font-medium text-[var(--ios-label-secondary)]"
                    >
                      Durée (min)
                    </label>
                    {sessionExercises.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDurationMinutes(estimatedMinutes)}
                        className="text-xs font-semibold text-[#007AFF] hover:underline dark:text-[#0A84FF] tabular-nums cursor-pointer"
                      >
                        ~{estimatedMinutes}m
                      </button>
                    )}
                  </div>
                  <input
                    id="rse-duration"
                    type="number"
                    min={VALIDATION_LIMITS.DURATION_MIN}
                    max={VALIDATION_LIMITS.DURATION_MAX}
                    value={durationMinutes}
                    onChange={(e) =>
                      setDurationMinutes(
                        Math.min(
                          VALIDATION_LIMITS.DURATION_MAX,
                          Math.max(
                            VALIDATION_LIMITS.DURATION_MIN,
                            Math.round(Number(e.target.value) || 45)
                          )
                        )
                      )
                    }
                    className="mt-1 min-h-[42px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-sm font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                  />
                </div>
              </div>

              {/* Exercises List */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect =
                    dragState?.kind === 'session' ? 'move' : 'copy';
                  if (sessionExercises.length === 0) {
                    setDropTarget('append');
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropTarget(null);
                  }
                }}
                onDrop={(e) => handleDropAt(e, dropTarget ?? 'append')}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="ios-headline flex items-center gap-1.5 text-[var(--ios-label)]">
                      <Dumbbell className="h-4 w-4 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                      <span className="tabular-nums">
                        Exercices de la séance ({sessionExercises.length})
                      </span>
                    </h3>
                    <span className="ios-footnote text-[var(--ios-label-secondary)]">
                      · Glissez-déposez pour ajouter ou réorganiser
                    </span>
                  </div>
                  {sessionExercises.length > 0 && (
                    <span className="ios-footnote inline-flex items-center gap-1 text-[var(--ios-label-secondary)] tabular-nums">
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      Charge estimée : ~{estimatedMinutes} min
                    </span>
                  )}
                </div>

                {sessionExercises.length === 0 ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'copy';
                      setDropTarget('append');
                    }}
                    onDrop={(e) => handleDropAt(e, 'append')}
                    className={`mt-2.5 rounded-[16px] border-2 border-dashed p-6 text-center text-xs transition-colors ${
                      dragState || dropTarget === 'append'
                        ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF] dark:border-[#0A84FF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                        : 'border-[var(--ios-separator)] bg-[#F2F2F7]/60 text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]/40'
                    }`}
                  >
                    {dragState ? (
                      <span className="font-semibold">
                        Déposez l’exercice ici pour l’ajouter à la séance
                      </span>
                    ) : (
                      <>
                        Aucun exercice dans cette séance. Glissez-déposez depuis
                        la bibliothèque ou utilisez <strong>+ Ajouter</strong>.
                      </>
                    )}
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-3">
                    {sessionExercises.map((item, idx) => {
                      const isBeingReplaced = replacingIndex === idx;
                      const libDetails = findExerciseLibraryDetails(item, exercises);
                      const isDraggingThis =
                        dragState?.kind === 'session' && dragState.index === idx;
                      const showInsertBefore =
                        dropTarget !== null &&
                        dropTarget !== 'append' &&
                        dropTarget.index === idx &&
                        dropTarget.position === 'before' &&
                        !(
                          dragState?.kind === 'session' &&
                          (dragState.index === idx || dragState.index === idx - 1)
                        );
                      const showInsertAfter =
                        dropTarget !== null &&
                        dropTarget !== 'append' &&
                        dropTarget.index === idx &&
                        dropTarget.position === 'after' &&
                        !(
                          dragState?.kind === 'session' &&
                          (dragState.index === idx || dragState.index === idx + 1)
                        );

                      return (
                        <div
                          key={`${item.exerciseId}-${idx}`}
                          draggable
                          onMouseDown={(e) => {
                            const targetEl = e.target as HTMLElement;
                            const isHandle = Boolean(
                              targetEl.closest('[data-drag-handle="true"]')
                            );
                            const isInteractive = Boolean(
                              targetEl.closest(
                                'input, textarea, select, button, label'
                              )
                            );
                            dragAllowedRef.current = isHandle || !isInteractive;
                          }}
                          onDragStart={(e) => {
                            if (!dragAllowedRef.current) {
                              e.preventDefault();
                              return;
                            }
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', `block:${idx}`);
                            setDragState({ kind: 'session', index: idx });
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            e.dataTransfer.dropEffect =
                              dragState?.kind === 'session' ? 'move' : 'copy';
                            const rect = e.currentTarget.getBoundingClientRect();
                            const position: 'before' | 'after' =
                              e.clientY - rect.top < rect.height / 2
                                ? 'before'
                                : 'after';
                            setDropTarget((prev) =>
                              prev &&
                              prev !== 'append' &&
                              prev.index === idx &&
                              prev.position === position
                                ? prev
                                : { index: idx, position }
                            );
                          }}
                          onDrop={(e) => {
                            const rect = e.currentTarget.getBoundingClientRect();
                            const position: 'before' | 'after' =
                              e.clientY - rect.top < rect.height / 2
                                ? 'before'
                                : 'after';
                            handleDropAt(e, { index: idx, position });
                          }}
                          onDragEnd={resetDragState}
                          className={`relative rounded-[16px] border p-3.5 transition-all ${
                            isDraggingThis
                              ? 'scale-[0.985] border-[#007AFF] bg-white opacity-45 ring-2 ring-[#007AFF]/25 dark:border-[#0A84FF] dark:bg-[#2C2C2E]'
                              : isBeingReplaced
                                ? 'border-[#007AFF] bg-[#007AFF]/10 ring-2 ring-[#007AFF]/20 dark:border-[#0A84FF] dark:bg-[#0A84FF]/15 dark:ring-[#0A84FF]/20'
                                : 'border-[var(--ios-separator)] bg-white dark:bg-[#2C2C2E]/60'
                          }`}
                        >
                          {showInsertBefore && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -top-2 left-2 right-2 z-10 h-1 rounded-full bg-[#007AFF] shadow-xs dark:bg-[#0A84FF]"
                            />
                          )}
                          {showInsertAfter && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -bottom-2 left-2 right-2 z-10 h-1 rounded-full bg-[#007AFF] shadow-xs dark:bg-[#0A84FF]"
                            />
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <span
                                data-drag-handle="true"
                                title="Glisser pour réorganiser"
                                className="inline-flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded-[8px] text-[var(--ios-label-tertiary)] transition-colors hover:bg-[#F2F2F7] hover:text-[#007AFF] active:cursor-grabbing dark:hover:bg-[#1C1C1E] dark:hover:text-[#0A84FF]"
                              >
                                <GripVertical
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </span>
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-xs font-semibold text-white tabular-nums dark:bg-[#0A84FF]">
                                {idx + 1}
                              </span>
                              <select
                                value={item.category}
                                aria-label={`Catégorie de l'exercice ${idx + 1}`}
                                onChange={(e) =>
                                  handleUpdateExerciseField(
                                    idx,
                                    'category',
                                    e.target.value as ExerciseCategory
                                  )
                                }
                                className="min-h-[34px] rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-xs font-semibold text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF]"
                              >
                                <option value="running">Running</option>
                                <option value="strength">Renforcement</option>
                                <option value="mobility">Mobilité</option>
                              </select>
                              <input
                                type="text"
                                minLength={VALIDATION_LIMITS.EXERCISE_NAME_MIN}
                                maxLength={VALIDATION_LIMITS.EXERCISE_NAME_MAX}
                                value={item.name}
                                aria-label={`Nom de l'exercice ${idx + 1}`}
                                onChange={(e) =>
                                  handleUpdateExerciseField(
                                    idx,
                                    'name',
                                    e.target.value
                                  )
                                }
                                className="min-h-[34px] min-w-[140px] flex-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-xs font-semibold text-[var(--ios-label)] focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                              />
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveExercise(idx, -1)}
                                aria-label="Monter l’exercice"
                                title="Monter"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:text-[var(--ios-label)] disabled:opacity-35 dark:bg-[#1C1C1E] cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === sessionExercises.length - 1}
                                onClick={() => handleMoveExercise(idx, 1)}
                                aria-label="Descendre l’exercice"
                                title="Descendre"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:text-[var(--ios-label)] disabled:opacity-35 dark:bg-[#1C1C1E] cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStartReplace(idx)}
                                title={
                                  isBeingReplaced
                                    ? 'Annuler le remplacement'
                                    : 'Remplacer par un autre exercice'
                                }
                                className={`inline-flex h-8 items-center gap-1 rounded-[8px] border px-2.5 text-xs font-semibold transition-colors cursor-pointer ${
                                  isBeingReplaced
                                    ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                                    : 'border-[#007AFF]/25 bg-[#007AFF]/10 text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                                }`}
                              >
                                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                                <span className="hidden sm:inline">
                                  {isBeingReplaced ? 'En cours...' : 'Remplacer'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateExercise(idx)}
                                aria-label="Dupliquer l’exercice"
                                title="Dupliquer"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:text-[var(--ios-label)] dark:bg-[#1C1C1E] cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveExercise(idx)}
                                aria-label="Supprimer l’exercice"
                                title="Supprimer"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:border-[#FF3B30]/30 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#1C1C1E] dark:hover:border-[#FF453A]/30 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF6961] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {/* 5 Parameters: reps, duration, rounds/tours, pause, rest */}
                          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                            <div>
                              <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                                Répétitions
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_REPS_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_REPS_MAX}
                                value={item.repetitions}
                                onChange={(e) =>
                                  handleUpdateExerciseField(
                                    idx,
                                    'repetitions',
                                    Math.min(
                                      VALIDATION_LIMITS.EXERCISE_REPS_MAX,
                                      Math.max(
                                        VALIDATION_LIMITS.EXERCISE_REPS_MIN,
                                        Math.round(Number(e.target.value) || 0)
                                      )
                                    )
                                  )
                                }
                                className="mt-1 min-h-[36px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                                Durée (sec)
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_DURATION_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_DURATION_MAX}
                                value={item.durationSeconds}
                                onChange={(e) =>
                                  handleUpdateExerciseField(
                                    idx,
                                    'durationSeconds',
                                    Math.min(
                                      VALIDATION_LIMITS.EXERCISE_DURATION_MAX,
                                      Math.max(
                                        VALIDATION_LIMITS.EXERCISE_DURATION_MIN,
                                        Math.round(Number(e.target.value) || 0)
                                      )
                                    )
                                  )
                                }
                                className="mt-1 min-h-[36px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                                Nb tours
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_ROUNDS_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_ROUNDS_MAX}
                                value={item.setsOrRounds}
                                onChange={(e) =>
                                  handleUpdateExerciseField(
                                    idx,
                                    'setsOrRounds',
                                    Math.min(
                                      VALIDATION_LIMITS.EXERCISE_ROUNDS_MAX,
                                      Math.max(
                                        VALIDATION_LIMITS.EXERCISE_ROUNDS_MIN,
                                        Math.round(Number(e.target.value) || 1)
                                      )
                                    )
                                  )
                                }
                                className="mt-1 min-h-[36px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                                Pause (sec)
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_PAUSE_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_PAUSE_MAX}
                                value={item.intraSetPauseSeconds}
                                onChange={(e) =>
                                  handleUpdateExerciseField(
                                    idx,
                                    'intraSetPauseSeconds',
                                    Math.min(
                                      VALIDATION_LIMITS.EXERCISE_PAUSE_MAX,
                                      Math.max(
                                        VALIDATION_LIMITS.EXERCISE_PAUSE_MIN,
                                        Math.round(Number(e.target.value) || 0)
                                      )
                                    )
                                  )
                                }
                                className="mt-1 min-h-[36px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-medium text-[var(--ios-label-secondary)]">
                                Repos (sec)
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_REST_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_REST_MAX}
                                value={item.restBetweenRoundsSeconds}
                                onChange={(e) =>
                                  handleUpdateExerciseField(
                                    idx,
                                    'restBetweenRoundsSeconds',
                                    Math.min(
                                      VALIDATION_LIMITS.EXERCISE_REST_MAX,
                                      Math.max(
                                        VALIDATION_LIMITS.EXERCISE_REST_MIN,
                                        Math.round(Number(e.target.value) || 0)
                                      )
                                    )
                                  )
                                }
                                className="mt-1 min-h-[36px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-xs font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                              />
                            </div>
                          </div>

                          <div className="mt-2.5 flex flex-col gap-1.5 sm:flex-row sm:items-center">
                            <input
                              type="text"
                              maxLength={
                                VALIDATION_LIMITS.SESSION_EXERCISE_NOTES_MAX
                              }
                              value={item.notes}
                              onChange={(e) =>
                                handleUpdateExerciseField(
                                  idx,
                                  'notes',
                                  e.target.value
                                )
                              }
                              placeholder="Consigne / allure / charge (ex. 95% VMA, récupération active...)"
                              className="min-h-[36px] flex-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-xs text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E]"
                            />
                            <span className="shrink-0 text-xs font-medium text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                              {formatExerciseParamsSummary(item)}
                            </span>
                          </div>

                          {libDetails?.description && (
                            <div className="mt-2.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7]/70 px-3 py-2 text-xs leading-relaxed text-[var(--ios-label-secondary)] dark:bg-[#1C1C1E]/80">
                              <span className="font-semibold text-[var(--ios-label)]">
                                Exécution &amp; posture :
                              </span>{' '}
                              {libDetails.description}
                              {libDetails.intensityHint && (
                                <span className="mt-1 block text-[11px] font-medium text-[#007AFF] dark:text-[#0A84FF]">
                                  Repère : {libDetails.intensityHint}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Session Coach Notes */}
              <div>
                <label
                  htmlFor="rse-notes"
                  className="ios-footnote block font-medium text-[var(--ios-label-secondary)]"
                >
                  Consignes générales de la séance
                </label>
                <textarea
                  id="rse-notes"
                  rows={2}
                  maxLength={VALIDATION_LIMITS.SCHEDULE_NOTES_MAX}
                  value={coachNotes}
                  onChange={(e) => setCoachNotes(e.target.value)}
                  placeholder="Échauffement, sensations recherchées, retour au calme..."
                  className="mt-1 w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3 text-xs text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                />
              </div>

              {feedback && (
                <div
                  className={`rounded-[12px] border p-3.5 text-xs font-medium ${
                    feedback.type === 'success'
                      ? 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                      : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/15 dark:text-[#FF6961]'
                  }`}
                >
                  {feedback.text}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ios-separator)] bg-white/90 px-5 py-3.5 backdrop-blur-md dark:bg-[#1C1C1E]/90">
            <p className="ios-footnote text-[var(--ios-label-secondary)]">
              {isDirty
                ? 'Modifications en cours non enregistrées.'
                : 'Les changements sont immédiatement visibles dans le planning de l’adhérent.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-4 py-2 text-xs font-semibold text-[var(--ios-label)] transition-colors hover:bg-black/[0.05] dark:bg-[#2C2C2E] dark:hover:bg-white/[0.08] cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60 dark:bg-[#0A84FF] cursor-pointer"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Enregistrement...' : 'Enregistrer la séance'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
