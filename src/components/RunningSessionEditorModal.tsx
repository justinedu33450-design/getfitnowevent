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
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 dark:bg-black/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-[16px] border border-slate-200 bg-white shadow-2xl sm:rounded-[16px] dark:border-[#262626] dark:bg-[#161616]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-[#262626]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
              <Footprints className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="running-session-editor-title"
                className="font-display text-base font-bold text-slate-900 dark:text-[#E5E5E5] truncate sm:text-lg"
              >
                Personnaliser les séances · {program.memberName}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8E8E8E] truncate tabular-nums">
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
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Week & Session Navigator */}
        <div className="border-b border-slate-200 bg-slate-50/80 px-5 py-2.5 dark:border-[#262626] dark:bg-[#1F1F1F] space-y-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E] mr-1">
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
                  className={`relative inline-flex shrink-0 items-center gap-1 rounded-[8px] border px-2.5 py-1 text-[11px] font-bold tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-emerald-700 bg-emerald-700 text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
                  }`}
                >
                  <span>S{wk}</span>
                  {hasCustomInWeek && (
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isSelected ? 'bg-amber-300 dark:bg-[#0A0A0A]' : 'bg-amber-500 dark:bg-[#4ADE80]'
                      }`}
                      title="Contient au moins une séance personnalisée"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E] mr-1">
              Séances S{selectedWeek} :
            </span>
            {sessionsInWeek.map((sess) => {
              const active = sess.key === activeSession?.key;
              return (
                <button
                  key={sess.key}
                  type="button"
                  onClick={() => handleRequestSessionSwitch(sess.key)}
                  className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-left text-[11px] transition-colors cursor-pointer ${
                    active
                      ? 'border-emerald-700 bg-emerald-700 font-semibold text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                      : 'border-slate-200 bg-white font-medium text-slate-700 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:hover:bg-[#262626]'
                  }`}
                >
                  <span className="font-bold tabular-nums">
                    #{sess.sessionIndexInWeek}
                  </span>
                  <span className="max-w-[170px] truncate">{sess.title}</span>
                  <span
                    className={`text-[10px] tabular-nums ${
                      active
                        ? 'text-emerald-100 dark:text-[#0A0A0A]/80'
                        : sess.isRaceDay
                          ? 'font-semibold text-amber-700 dark:text-amber-400'
                          : 'text-slate-400 dark:text-[#8E8E8E]'
                    }`}
                  >
                    {formatFrenchDateShort(sess.scheduledDate)} · {sess.exercises.length} ex.
                  </span>
                  {sess.isMovedByMember && (
                    <span
                      className={`rounded-[6px] px-1 py-0.5 text-[9px] font-bold uppercase ${
                        active
                          ? 'bg-white/20 text-white dark:bg-[#0A0A0A]/15 dark:text-[#0A0A0A]'
                          : 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300'
                      }`}
                    >
                      Déplacée
                    </span>
                  )}
                  {sess.isCustomized && (
                    <span
                      className={`rounded-[6px] px-1 py-0.5 text-[9px] font-bold uppercase ${
                        active
                          ? 'bg-white/20 text-white dark:bg-[#0A0A0A]/15 dark:text-[#0A0A0A]'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      Modifiée
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {pendingSwitchKey && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-100">
              <span className="font-medium">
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
                  className="rounded-[8px] bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] cursor-pointer"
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
                  className="rounded-[8px] border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-[#161616] dark:text-amber-200 cursor-pointer"
                >
                  Ignorer
                </button>
                <button
                  type="button"
                  onClick={() => setPendingSwitchKey(null)}
                  className="rounded-[8px] px-2 py-1 text-[11px] text-slate-600 hover:text-slate-900 dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
                >
                  Rester
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mobile pane switcher */}
        <div className="flex border-b border-slate-200 bg-white px-5 py-2 lg:hidden dark:border-[#262626] dark:bg-[#161616]">
          <div className="grid w-full grid-cols-2 gap-1.5 rounded-[12px] border border-slate-200 bg-slate-100 p-1 dark:border-[#262626] dark:bg-[#1F1F1F]">
            <button
              type="button"
              onClick={() => setMobilePane('session')}
              className={`min-h-[34px] rounded-[8px] px-3 text-xs font-semibold tabular-nums cursor-pointer ${
                mobilePane === 'session'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-[#161616] dark:text-[#4ADE80]'
                  : 'text-slate-600 dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
              }`}
            >
              Séance ({sessionExercises.length} ex.)
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('library')}
              className={`min-h-[34px] rounded-[8px] px-3 text-xs font-semibold cursor-pointer ${
                mobilePane === 'library'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-[#161616] dark:text-[#4ADE80]'
                  : 'text-slate-600 dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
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
              className={`flex min-h-0 flex-col border-b border-slate-200 bg-slate-50/70 lg:col-span-5 lg:border-b-0 lg:border-r dark:border-[#262626] dark:bg-[#0E0E0E] ${
                mobilePane === 'library' ? 'flex' : 'hidden lg:flex'
              }`}
            >
              <div className="border-b border-slate-200 p-4 space-y-2.5 dark:border-[#262626]">
                {replacingIndex !== null && sessionExercises[replacingIndex] && (
                  <div className="rounded-[12px] border border-sky-300 bg-sky-50 p-2.5 text-xs text-sky-950 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-100 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold leading-snug">
                        Remplacer l’exercice #{replacingIndex + 1} : «{' '}
                        {sessionExercises[replacingIndex].name} »
                      </p>
                      <button
                        type="button"
                        onClick={() => setReplacingIndex(null)}
                        className="shrink-0 rounded-[6px] px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 dark:text-sky-300 dark:hover:bg-sky-900/60 cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                    <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={keepReplacedParams}
                        onChange={(e) => setKeepReplacedParams(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-sky-400 text-sky-600 focus:ring-sky-600 dark:accent-[#4ADE80]"
                      />
                      <span>
                        Conserver les paramètres actuels (rép., durée, tours, pause, repos)
                      </span>
                    </label>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-[#E5E5E5]">
                    Bibliothèque d’exercices
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomFormOpen((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-[8px] border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/20 cursor-pointer"
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>{customFormOpen ? 'Fermer libre' : 'Exercice libre'}</span>
                  </button>
                </div>

                {customFormOpen && (
                  <div className="rounded-[12px] border border-emerald-200 bg-white p-3 space-y-2 dark:border-[#262626] dark:bg-[#161616]">
                    <p className="text-[11px] font-bold text-emerald-800 dark:text-[#4ADE80]">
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
                        className="sm:col-span-2 min-h-[34px] rounded-[8px] border border-slate-300 bg-slate-50 px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                      />
                      <select
                        value={customCategory}
                        onChange={(e) =>
                          setCustomCategory(e.target.value as ExerciseCategory)
                        }
                        className="min-h-[34px] rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs text-slate-900 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5]"
                      >
                        <option value="running">Running</option>
                        <option value="strength">Renforcement</option>
                        <option value="mobility">Mobilité</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      <div>
                        <label className="block text-[9px] font-semibold uppercase text-slate-500 dark:text-[#8E8E8E]">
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
                          className="mt-0.5 min-h-[30px] w-full rounded-[6px] border border-slate-300 bg-white px-1.5 text-[11px] font-semibold tabular-nums dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5]"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-semibold uppercase text-slate-500 dark:text-[#8E8E8E]">
                          Durée(s)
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
                          className="mt-0.5 min-h-[30px] w-full rounded-[6px] border border-slate-300 bg-white px-1.5 text-[11px] font-semibold tabular-nums dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5]"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-semibold uppercase text-slate-500 dark:text-[#8E8E8E]">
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
                          className="mt-0.5 min-h-[30px] w-full rounded-[6px] border border-slate-300 bg-white px-1.5 text-[11px] font-semibold tabular-nums dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5]"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-semibold uppercase text-slate-500 dark:text-[#8E8E8E]">
                          Pause(s)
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
                          className="mt-0.5 min-h-[30px] w-full rounded-[6px] border border-slate-300 bg-white px-1.5 text-[11px] font-semibold tabular-nums dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5]"
                        />
                      </div>
                      <div>
                        <label className="block text-[9px] font-semibold uppercase text-slate-500 dark:text-[#8E8E8E]">
                          Repos(s)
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
                          className="mt-0.5 min-h-[30px] w-full rounded-[6px] border border-slate-300 bg-white px-1.5 text-[11px] font-semibold tabular-nums dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5]"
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
                        className="min-h-[32px] flex-1 rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs text-slate-900 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:placeholder:text-[#525252]"
                      />
                      <button
                        type="button"
                        onClick={handleAddOrReplaceCustomExercise}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-[8px] bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] cursor-pointer"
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
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-[#8E8E8E]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={libSearch}
                    onChange={(e) => setLibSearch(e.target.value)}
                    placeholder="Rechercher un exercice (VMA, squat, gainage...)"
                    className="min-h-[36px] w-full rounded-[10px] border border-slate-300 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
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
                      className={`min-h-[28px] rounded-[8px] border px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer ${
                        libCategory === cat.key
                          ? 'border-emerald-700 bg-emerald-700 text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 space-y-2 overflow-y-auto p-3.5">
                {filteredLibrary.length === 0 ? (
                  <p className="rounded-[12px] border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-[#262626] dark:text-[#8E8E8E]">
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
                        className={`group flex items-start justify-between gap-2.5 rounded-[12px] border bg-white p-2.5 transition-all select-none cursor-grab active:cursor-grabbing dark:bg-[#161616] ${
                          isBeingDragged
                            ? 'scale-[0.98] border-emerald-500 opacity-50 ring-2 ring-emerald-500/30 dark:border-[#4ADE80]'
                            : 'border-slate-200 hover:border-slate-300 dark:border-[#262626] dark:hover:border-[#363636]'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-start gap-2">
                          <span
                            aria-hidden="true"
                            title="Glisser vers la séance"
                            className="mt-0.5 inline-flex shrink-0 items-center justify-center text-slate-300 transition-colors group-hover:text-emerald-600 dark:text-[#525252] dark:group-hover:text-[#4ADE80]"
                          >
                            <GripVertical className="h-4 w-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center rounded-[6px] border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                              >
                                {meta.shortLabel}
                              </span>
                              <p className="font-display text-xs font-bold text-slate-900 dark:text-[#E5E5E5] truncate">
                                {opt.name}
                              </p>
                            </div>
                            <p className="mt-1 text-[10px] text-emerald-700 dark:text-[#4ADE80] tabular-nums">
                              {formatExerciseParamsSummary(opt.defaultParams)}
                            </p>
                            {opt.intensityHint && (
                              <p className="mt-0.5 text-[10px] text-slate-500 dark:text-[#8E8E8E] truncate">
                                {opt.intensityHint}
                              </p>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handlePickFromLibrary(opt)}
                          className={`inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-[8px] px-2.5 py-1 text-[11px] font-semibold cursor-pointer ${
                            replacingIndex !== null
                              ? 'bg-sky-600 text-white hover:bg-sky-700'
                              : 'bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E]'
                          }`}
                        >
                          {replacingIndex !== null ? (
                            <>
                              <RefreshCw className="h-3 w-3" aria-hidden="true" />
                              <span>Remplacer</span>
                            </>
                          ) : (
                            <>
                              <Plus className="h-3 w-3" aria-hidden="true" />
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
                <div className="rounded-[12px] border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 dark:border-[#262626] dark:bg-[#1F1F1F] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-emerald-700 dark:text-[#4ADE80] tabular-nums">
                          Semaine {activeSession.weekNumber} · Séance{' '}
                          {activeSession.sessionIndexInWeek} ·{' '}
                          {formatFrenchDateShort(activeSession.scheduledDate)}
                        </span>
                        <span className="rounded-[6px] bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-[#161616] dark:text-[#A3A3A3]">
                          {activeSession.focusLabel}
                        </span>
                        {activeSession.isMovedByMember && (
                          <span className="inline-flex items-center gap-1 rounded-[6px] bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                            <CalendarClock className="h-3 w-3" aria-hidden="true" />
                            Déplacée
                          </span>
                        )}
                        {activeSession.isCustomized && (
                          <span className="inline-flex items-center gap-1 rounded-[6px] bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            Personnalisée
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-[#A3A3A3]">
                        {activeSession.targetPaceLabel}
                      </p>
                      {activeSession.isMovedByMember && (
                        <p className="text-[11px] font-medium text-sky-700 dark:text-sky-300 tabular-nums">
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
                        className={`inline-flex min-h-[30px] items-center gap-1 rounded-[8px] border px-2.5 py-1 text-[11px] font-semibold disabled:opacity-50 cursor-pointer ${
                          movePanelOpen
                            ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-500 dark:bg-sky-500 dark:text-[#0A0A0A]'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:hover:bg-[#262626]'
                        }`}
                      >
                        <CalendarClock className="h-3 w-3" aria-hidden="true" />
                        <span>Déplacer le jour</span>
                      </button>

                      {activeSession.isCustomized && (
                        <button
                          type="button"
                          disabled={resetting || saving}
                          onClick={() => void handleResetToDefault()}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-[8px] border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden="true" />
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
                    <div className="rounded-[10px] border border-slate-200 bg-white p-3 dark:border-[#262626] dark:bg-[#161616] space-y-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-[#8E8E8E] mr-1">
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
                              className={`min-h-[28px] rounded-[7px] border px-2 py-0.5 text-[11px] font-semibold tabular-nums cursor-pointer ${
                                selected
                                  ? 'border-emerald-700 bg-emerald-700 text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-end gap-2">
                        <div>
                          <label
                            htmlFor="rse-move-date"
                            className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]"
                          >
                            Nouveau jour
                          </label>
                          <input
                            id="rse-move-date"
                            type="date"
                            value={moveDateStr}
                            onChange={(e) => setMoveDateStr(e.target.value)}
                            className="mt-1 min-h-[34px] rounded-[8px] border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="rse-move-time"
                            className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]"
                          >
                            Heure
                          </label>
                          <input
                            id="rse-move-time"
                            type="time"
                            value={moveTimeStr}
                            onChange={(e) => setMoveTimeStr(e.target.value)}
                            className="mt-1 min-h-[34px] rounded-[8px] border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={movingSession}
                          onClick={() => void handleRescheduleActiveSession()}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-[8px] bg-emerald-700 px-3 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-50 cursor-pointer"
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
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-[8px] border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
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
                            <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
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
                    className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                    className="mt-1 min-h-[38px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1">
                    <label
                      htmlFor="rse-duration"
                      className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
                    >
                      Durée (min)
                    </label>
                    {sessionExercises.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDurationMinutes(estimatedMinutes)}
                        className="text-[10px] font-semibold text-emerald-700 hover:underline dark:text-[#4ADE80] tabular-nums cursor-pointer"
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
                    className="mt-1 min-h-[38px] w-full rounded-[10px] border border-slate-300 bg-white px-2.5 text-sm font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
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
                    <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-slate-900 dark:text-[#E5E5E5]">
                      <Dumbbell className="h-4 w-4 text-emerald-600 dark:text-[#4ADE80]" aria-hidden="true" />
                      <span className="tabular-nums">
                        Exercices de la séance ({sessionExercises.length})
                      </span>
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                      · Glissez-déposez pour ajouter ou réorganiser
                    </span>
                  </div>
                  {sessionExercises.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-[#8E8E8E] tabular-nums">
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
                    className={`mt-2.5 rounded-[12px] border-2 border-dashed p-6 text-center text-xs transition-colors ${
                      dragState || dropTarget === 'append'
                        ? 'border-emerald-500 bg-emerald-50/75 text-emerald-800 dark:border-[#4ADE80] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]'
                        : 'border-slate-300 bg-slate-50/50 text-slate-500 dark:border-[#262626] dark:bg-[#1F1F1F]/50 dark:text-[#8E8E8E]'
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
                          className={`relative rounded-[12px] border p-3.5 transition-all ${
                            isDraggingThis
                              ? 'scale-[0.985] border-emerald-500 bg-white opacity-45 ring-2 ring-emerald-500/30 dark:border-[#4ADE80] dark:bg-[#1F1F1F]'
                              : isBeingReplaced
                                ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-500/20 dark:border-[#4ADE80] dark:bg-[#4ADE80]/10 dark:ring-[#4ADE80]/20'
                                : 'border-slate-200 bg-white dark:border-[#262626] dark:bg-[#1F1F1F]'
                          }`}
                        >
                          {showInsertBefore && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -top-2 left-2 right-2 z-10 h-1 rounded-full bg-emerald-600 shadow-xs dark:bg-[#4ADE80]"
                            />
                          )}
                          {showInsertAfter && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -bottom-2 left-2 right-2 z-10 h-1 rounded-full bg-emerald-600 shadow-xs dark:bg-[#4ADE80]"
                            />
                          )}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex min-w-0 flex-1 items-center gap-2">
                              <span
                                data-drag-handle="true"
                                title="Glisser pour réorganiser"
                                className="inline-flex h-6 w-6 shrink-0 cursor-grab items-center justify-center rounded-[6px] text-slate-400 hover:bg-slate-100 hover:text-emerald-700 active:cursor-grabbing dark:text-[#737373] dark:hover:bg-[#262626] dark:hover:text-[#4ADE80]"
                              >
                                <GripVertical
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </span>
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-emerald-700 text-[11px] font-bold text-white tabular-nums dark:bg-[#4ADE80] dark:text-[#0A0A0A]">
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
                                className="min-h-[30px] rounded-[8px] border border-slate-200 bg-slate-50 px-2 text-[11px] font-semibold text-slate-700 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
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
                                className="min-h-[32px] min-w-[140px] flex-1 rounded-[8px] border border-slate-200 bg-slate-50/70 px-2.5 font-display text-xs font-bold text-slate-900 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                              />
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveExercise(idx, -1)}
                                aria-label="Monter l’exercice"
                                title="Monter"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5] cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === sessionExercises.length - 1}
                                onClick={() => handleMoveExercise(idx, 1)}
                                aria-label="Descendre l’exercice"
                                title="Descendre"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5] cursor-pointer"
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
                                className={`inline-flex h-7 items-center gap-1 rounded-[6px] border px-2 text-[11px] font-semibold cursor-pointer ${
                                  isBeingReplaced
                                    ? 'border-emerald-600 bg-emerald-700 text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]'
                                }`}
                              >
                                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                                <span className="hidden sm:inline">
                                  {isBeingReplaced ? 'En cours...' : 'Remplacer'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateExercise(idx)}
                                aria-label="Dupliquer l’exercice"
                                title="Dupliquer"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5] cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveExercise(idx)}
                                aria-label="Supprimer l’exercice"
                                title="Supprimer"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:bg-rose-950/60 dark:hover:text-rose-300 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {/* 5 Parameters: reps, duration, rounds/tours, pause, rest */}
                          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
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
                                className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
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
                                className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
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
                                className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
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
                                className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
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
                                className="mt-1 min-h-[34px] w-full rounded-[8px] border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-900 tabular-nums focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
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
                              className="min-h-[32px] flex-1 rounded-[8px] border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                            />
                            <span className="shrink-0 text-[11px] font-medium text-emerald-700 dark:text-[#4ADE80] tabular-nums">
                              {formatExerciseParamsSummary(item)}
                            </span>
                          </div>

                          {libDetails?.description && (
                            <div className="mt-2 rounded-[8px] border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:border-[#262626] dark:bg-[#191919] dark:text-[#A3A3A3]">
                              <span className="font-semibold text-slate-700 dark:text-[#E5E5E5]">
                                Exécution &amp; posture :
                              </span>{' '}
                              {libDetails.description}
                              {libDetails.intensityHint && (
                                <span className="mt-1 block text-[10px] font-medium text-emerald-700 dark:text-[#4ADE80]">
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
                  className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                  className="mt-1 w-full rounded-[10px] border border-slate-300 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                />
              </div>

              {feedback && (
                <div
                  className={`rounded-[10px] border p-3 text-xs font-medium ${
                    feedback.type === 'success'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#E5E5E5]'
                      : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3 dark:border-[#262626] dark:bg-[#1F1F1F]">
            <p className="text-xs text-slate-500 dark:text-[#8E8E8E]">
              {isDirty
                ? 'Modifications en cours non enregistrées.'
                : 'Les changements sont immédiatement visibles dans le planning de l’adhérent.'}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] rounded-[10px] border border-slate-300 bg-white px-4 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
              >
                Fermer
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-60 cursor-pointer"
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
