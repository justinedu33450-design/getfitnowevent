import { DragEvent, FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Dumbbell,
  Footprints,
  Globe,
  GripVertical,
  MapPin,
  Plus,
  Search,
  Sparkles,
  Target,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  CoachDirectoryEntry,
  DisciplineItem,
  EventPaymentMode,
  ExerciseCategory,
  ExerciseGroup,
  ExerciseLibraryItem,
  MemberScheduleSession,
  ScheduledExerciseItem,
  VALIDATION_LIMITS,
} from '../types';
import {
  createEvent,
  createMemberScheduleSession,
  updateMemberScheduleSession,
} from '../services/firestoreService';
import {
  formatPriceEuros,
  PERMANENT_EVENT_CITY,
  PERMANENT_EVENT_LOCATION,
  PERMANENT_EVENT_SENTINEL_DATE,
  toLocalDateInputValue,
  toLocalTimeInputValue,
} from '../utils/dateAndValidation';
import {
  getCoachCustomSessionPriceCents,
  hasCoachCustomSessionPrice,
} from '../utils/coachPricingHelpers';
import {
  clampExerciseParams,
  composeDescriptionWithPositions,
  doesExerciseMatchGoal,
  estimateSessionExercisesMinutes,
  EXERCISE_GROUP_ORDER,
  findExerciseLibraryDetails,
  formatExerciseParamsSummary,
  getExerciseCategoryMeta,
  getExerciseGroupMeta,
  resolveExerciseGroup,
  STARTER_EXERCISES,
} from '../utils/exerciseLibrary';

export interface ProgramMemberCandidate {
  email: string;
  emailKey: string;
  name: string;
  goal?: string;
  fitnessLevel?: string;
  isSelf?: boolean;
}

interface UnifiedExerciseOption {
  id: string;
  name: string;
  category: ExerciseCategory;
  group: ExerciseGroup;
  targetObjectives: string[];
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

export type CustomProgramDeliveryTarget = 'member' | 'calendar' | 'both';

interface ProgramBuilderModalProps {
  coachUid: string;
  coachName: string;
  coachDirectory: CoachDirectoryEntry[];
  isPrimaryCoach?: boolean;
  disciplines: DisciplineItem[];
  exercises: ExerciseLibraryItem[];
  memberCandidates: ProgramMemberCandidate[];
  initialMember?: ProgramMemberCandidate | null;
  editingSession?: MemberScheduleSession | null;
  initialExercises?: ScheduledExerciseItem[];
  onClose: () => void;
  onSaved?: (
    message: string,
    targetDate?: Date,
    deliveryTarget?: CustomProgramDeliveryTarget
  ) => void;
}

const DURATION_PRESETS = [20, 30, 45, 60, 75, 90, 120];

function fitnessLevelLabel(level?: string): string {
  if (level === 'beginner') return 'Débutant';
  if (level === 'intermediate') return 'Intermédiaire';
  if (level === 'advanced') return 'Avancé';
  return '';
}

export function ProgramBuilderModal({
  coachUid,
  coachName,
  coachDirectory,
  isPrimaryCoach = false,
  disciplines,
  exercises,
  memberCandidates,
  initialMember = null,
  editingSession = null,
  initialExercises = [],
  onClose,
  onSaved,
}: ProgramBuilderModalProps) {
  const [deliveryTarget, setDeliveryTarget] =
    useState<CustomProgramDeliveryTarget>(() => {
      if (editingSession) return 'member';
      if (!initialMember && memberCandidates.length === 0) return 'calendar';
      return 'member';
    });

  const showMemberPicker =
    Boolean(editingSession) ||
    deliveryTarget === 'member' ||
    deliveryTarget === 'both';
  const showCalendarFields =
    !editingSession &&
    (deliveryTarget === 'calendar' || deliveryTarget === 'both');

  const defaultMemberEmail =
    editingSession?.memberEmail ||
    initialMember?.email ||
    memberCandidates[0]?.email ||
    '';

  const [selectedMemberEmail, setSelectedMemberEmail] =
    useState(defaultMemberEmail);

  useEffect(() => {
    if (
      !editingSession &&
      !initialMember &&
      !selectedMemberEmail &&
      memberCandidates.length > 0
    ) {
      setSelectedMemberEmail(memberCandidates[0].email);
    }
  }, [editingSession, initialMember, selectedMemberEmail, memberCandidates]);

  const selectedMember = useMemo(() => {
    const clean = selectedMemberEmail.trim().toLowerCase();
    const fromList = memberCandidates.find(
      (m) => m.email.trim().toLowerCase() === clean
    );
    if (fromList) return fromList;
    if (initialMember && initialMember.email.trim().toLowerCase() === clean) {
      return initialMember;
    }
    if (editingSession) {
      return {
        email: editingSession.memberEmail,
        emailKey: editingSession.memberEmailKey,
        name: editingSession.memberName,
        goal: editingSession.objective || '',
      };
    }
    return null;
  }, [selectedMemberEmail, memberCandidates, initialMember, editingSession]);

  const [title, setTitle] = useState(
    editingSession?.title ||
      (initialExercises.length === 1
        ? `Programme · ${initialExercises[0].name}`
        : 'Programme personnalisé')
  );
  const [objective, setObjective] = useState(
    editingSession?.objective ?? selectedMember?.goal ?? ''
  );
  const [discipline, setDiscipline] = useState(
    editingSession?.discipline || disciplines[0]?.name || 'Renforcement'
  );
  const [sessionDate, setSessionDate] = useState(() =>
    editingSession
      ? toLocalDateInputValue(editingSession.startAt.toDate())
      : toLocalDateInputValue(new Date())
  );
  const [sessionTime, setSessionTime] = useState(() =>
    editingSession ? toLocalTimeInputValue(editingSession.startAt.toDate()) : '18:00'
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(() => {
    if (editingSession) return editingSession.durationMinutes;
    if (initialExercises.length > 0) {
      return estimateSessionExercisesMinutes(initialExercises);
    }
    return 45;
  });
  const [location, setLocation] = useState(editingSession?.location || '');
  const [coachRefUid, setCoachRefUid] = useState(
    editingSession?.coachUid ?? coachUid
  );
  const selectedCoachEntry = useMemo(
    () => coachDirectory.find((c) => c.uid === coachRefUid) ?? null,
    [coachDirectory, coachRefUid]
  );
  const [priceTouched, setPriceTouched] = useState<boolean>(
    Boolean(editingSession)
  );
  const [notes, setNotes] = useState(editingSession?.notes || '');
  const [isPaid, setIsPaid] = useState<boolean>(() =>
    editingSession ? Boolean(editingSession.isPaid) : true
  );
  const [priceEuros, setPriceEuros] = useState<string>(() => {
    if (editingSession?.priceCents && editingSession.priceCents >= 100) {
      return (editingSession.priceCents / 100).toFixed(2);
    }
    const initialCoach = coachDirectory.find(
      (c) => c.uid === (editingSession?.coachUid ?? coachUid)
    );
    return (
      getCoachCustomSessionPriceCents(initialCoach?.pricing) / 100
    ).toFixed(2);
  });
  const [paymentMode, setPaymentMode] = useState<EventPaymentMode>(
    editingSession?.paymentMode ?? 'both'
  );
  const [markPaid, setMarkPaid] = useState<boolean>(false);
  const [programExercises, setProgramExercises] = useState<
    ScheduledExerciseItem[]
  >(() => editingSession?.exercises ?? initialExercises);

  const handleCoachRefChange = (nextCoachUid: string) => {
    setCoachRefUid(nextCoachUid);
    if (!editingSession && !priceTouched) {
      const nextCoach = coachDirectory.find((c) => c.uid === nextCoachUid);
      setPriceEuros(
        (getCoachCustomSessionPriceCents(nextCoach?.pricing) / 100).toFixed(2)
      );
    }
  };

  // Library browser filters
  const [librarySearch, setLibrarySearch] = useState('');
  const [libraryCategory, setLibraryCategory] = useState<
    'all' | ExerciseCategory
  >('all');
  const [libraryGroup, setLibraryGroup] = useState<'all' | ExerciseGroup>(
    'all'
  );
  const [matchGoalOnly, setMatchGoalOnly] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Drag-and-drop state (library -> program & reorder within program)
  const [dragState, setDragState] = useState<
    | { kind: 'library'; option: UnifiedExerciseOption }
    | { kind: 'program'; index: number }
    | null
  >(null);
  const [dropTarget, setDropTarget] = useState<
    { index: number; position: 'before' | 'after' } | 'append' | null
  >(null);
  const dragAllowedRef = useRef<boolean>(true);

  // Collapse / expand state (library panel, individual library exercises, program blocks)
  const [isLibraryCollapsed, setIsLibraryCollapsed] = useState(false);
  const [expandedLibraryIds, setExpandedLibraryIds] = useState<
    Record<string, boolean>
  >({});
  const [collapsedProgramIndices, setCollapsedProgramIndices] = useState<
    Record<number, boolean>
  >({});

  const toggleLibraryItemExpanded = (id: string) => {
    setExpandedLibraryIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const toggleProgramBlockCollapsed = (idx: number) => {
    setCollapsedProgramIndices((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const mergedLibrary = useMemo<UnifiedExerciseOption[]>(() => {
    const dbNames = new Set(exercises.map((e) => e.name.trim().toLowerCase()));
    const dbIds = new Set(exercises.map((e) => e.id));
    const list: UnifiedExerciseOption[] = exercises.map((ex) => ({
      id: ex.id,
      name: ex.name,
      category: ex.category,
      group: resolveExerciseGroup(ex),
      targetObjectives: ex.targetObjectives,
      description: ex.description,
      intensityHint: ex.intensityHint,
      defaultParams: ex.defaultParams,
      isPresetOnly: false,
    }));
    for (const tpl of STARTER_EXERCISES) {
      if (
        !dbIds.has(tpl.presetId) &&
        !dbNames.has(tpl.name.trim().toLowerCase())
      ) {
        list.push({
          id: tpl.presetId,
          name: tpl.name,
          category: tpl.category,
          group: tpl.group,
          targetObjectives: tpl.targetObjectives,
          description: tpl.description,
          intensityHint: tpl.intensityHint,
          defaultParams: tpl.defaultParams,
          isPresetOnly: true,
        });
      }
    }
    list.sort((a, b) => {
      const groupDiff =
        EXERCISE_GROUP_ORDER.indexOf(a.group) -
        EXERCISE_GROUP_ORDER.indexOf(b.group);
      if (groupDiff !== 0) return groupDiff;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
    });
    return list;
  }, [exercises]);

  const effectiveGoalText = useMemo(
    () => (objective || selectedMember?.goal || '').trim(),
    [objective, selectedMember]
  );

  const filteredLibrary = useMemo(() => {
    const q = librarySearch.trim().toLowerCase();
    return mergedLibrary.filter((ex) => {
      if (libraryCategory !== 'all' && ex.category !== libraryCategory) {
        return false;
      }
      if (libraryGroup !== 'all' && ex.group !== libraryGroup) {
        return false;
      }
      if (matchGoalOnly && effectiveGoalText) {
        if (!doesExerciseMatchGoal(ex, effectiveGoalText)) {
          return false;
        }
      }
      if (q) {
        const gMeta = getExerciseGroupMeta(ex.group);
        const hay = `${ex.name} ${ex.description} ${gMeta.label} ${ex.targetObjectives.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    mergedLibrary,
    libraryCategory,
    libraryGroup,
    matchGoalOnly,
    effectiveGoalText,
    librarySearch,
  ]);

  const disciplineOptions = useMemo(() => {
    const names = disciplines.map((d) => d.name);
    if (names.length === 0) {
      return ['Renforcement', 'Course à pied', 'HIIT', 'Mobilité', 'Cardio'];
    }
    if (discipline && !names.includes(discipline)) {
      return [discipline, ...names];
    }
    return names;
  }, [disciplines, discipline]);

  const estimatedMinutes = useMemo(
    () => estimateSessionExercisesMinutes(programExercises),
    [programExercises]
  );

  const handleSelectMember = (email: string) => {
    setSelectedMemberEmail(email);
    const found = memberCandidates.find(
      (m) => m.email.trim().toLowerCase() === email.trim().toLowerCase()
    );
    if (found?.goal && !editingSession) {
      setObjective(found.goal);
    }
  };

  const buildProgramExerciseItem = (
    ex: UnifiedExerciseOption
  ): ScheduledExerciseItem => ({
    exerciseId: ex.id,
    name: ex.name,
    category: ex.category,
    ...clampExerciseParams(ex.defaultParams),
    notes: ex.intensityHint || '',
  });

  const handleInsertExerciseAt = (
    ex: UnifiedExerciseOption,
    insertIndex: number
  ) => {
    setError(null);
    const nextItem = buildProgramExerciseItem(ex);
    const safeIndex = Math.max(0, Math.min(programExercises.length, insertIndex));
    const nextList = [...programExercises];
    nextList.splice(safeIndex, 0, nextItem);
    setProgramExercises(nextList);
    if (!editingSession) {
      setDurationMinutes(estimateSessionExercisesMinutes(nextList));
    }
  };

  const handleAddExercise = (ex: UnifiedExerciseOption) => {
    handleInsertExerciseAt(ex, programExercises.length);
  };

  const handleReorderExercise = (fromIndex: number, rawTargetIndex: number) => {
    if (fromIndex < 0 || fromIndex >= programExercises.length) return;
    const boundedTarget = Math.max(0, Math.min(programExercises.length, rawTargetIndex));
    const adjustedTarget = fromIndex < boundedTarget ? boundedTarget - 1 : boundedTarget;
    if (adjustedTarget === fromIndex) return;
    setProgramExercises((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(adjustedTarget, 0, moved);
      return next;
    });
  };

  const resetDragState = () => {
    setDragState(null);
    setDropTarget(null);
    dragAllowedRef.current = true;
  };

  const resolveDraggedOptionFromTransfer = (
    rawText: string
  ): UnifiedExerciseOption | null => {
    if (!rawText.startsWith('lib:')) return null;
    const id = rawText.slice(4);
    return mergedLibrary.find((ex) => ex.id === id) ?? null;
  };

  const resolveDropInsertionIndex = (
    target: { index: number; position: 'before' | 'after' } | 'append' | null
  ): number => {
    if (!target || target === 'append') return programExercises.length;
    return target.position === 'before' ? target.index : target.index + 1;
  };

  const handleDropAt = (
    e: DragEvent,
    explicitTarget: { index: number; position: 'before' | 'after' } | 'append'
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const insertIdx = resolveDropInsertionIndex(explicitTarget);

    if (dragState?.kind === 'library') {
      handleInsertExerciseAt(dragState.option, insertIdx);
      resetDragState();
      return;
    }

    if (dragState?.kind === 'program') {
      handleReorderExercise(dragState.index, insertIdx);
      resetDragState();
      return;
    }

    const transferText = e.dataTransfer?.getData('text/plain') || '';
    const libOption = resolveDraggedOptionFromTransfer(transferText);
    if (libOption) {
      handleInsertExerciseAt(libOption, insertIdx);
    } else if (transferText.startsWith('block:')) {
      const fromIdx = Number(transferText.slice(6));
      if (Number.isInteger(fromIdx)) {
        handleReorderExercise(fromIdx, insertIdx);
      }
    }
    resetDragState();
  };

  const handleUpdateItemField = <K extends keyof ScheduledExerciseItem>(
    index: number,
    field: K,
    value: ScheduledExerciseItem[K]
  ) => {
    setProgramExercises((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: value } : item))
    );
  };

  const handleMoveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= programExercises.length) return;
    setProgramExercises((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleDuplicateItem = (index: number) => {
    setProgramExercises((prev) => {
      const copy = { ...prev[index] };
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
  };

  const handleRemoveItem = (index: number) => {
    setProgramExercises((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanTitle = title.trim();
    if (cleanTitle.length < VALIDATION_LIMITS.TITLE_MIN) {
      setError('Le titre de la séance doit contenir au moins 2 caractères.');
      return;
    }

    const effectiveTarget: CustomProgramDeliveryTarget = editingSession
      ? 'member'
      : deliveryTarget;
    const targetsMember =
      effectiveTarget === 'member' || effectiveTarget === 'both';
    const targetsCalendar =
      !editingSession &&
      (effectiveTarget === 'calendar' || effectiveTarget === 'both');

    const targetEmail =
      editingSession?.memberEmail || selectedMember?.email || selectedMemberEmail;
    const targetName =
      editingSession?.memberName ||
      selectedMember?.name ||
      targetEmail.split('@')[0] ||
      'Adhérent';

    if (
      targetsMember &&
      (!targetEmail || !VALIDATION_LIMITS.EMAIL_REGEX.test(targetEmail.trim()))
    ) {
      setError('Veuillez sélectionner un adhérent valide.');
      return;
    }

    const cleanLocation = location.trim();

    let startDate = PERMANENT_EVENT_SENTINEL_DATE;
    if (targetsMember) {
      if (!sessionDate || !sessionTime) {
        setError('Veuillez renseigner la date et l’heure de la séance.');
        return;
      }

      const [yStr, mStr, dStr] = sessionDate.split('-');
      const [hhStr, mmStr] = sessionTime.split(':');
      const parsedStartDate = new Date(
        Number(yStr),
        Number(mStr) - 1,
        Number(dStr),
        Number(hhStr),
        Number(mmStr),
        0,
        0
      );

      if (Number.isNaN(parsedStartDate.getTime())) {
        setError('Date ou heure invalide.');
        return;
      }
      startDate = parsedStartDate;
    }

    let priceCents = 0;
    if (isPaid) {
      const parsedPrice = Number(priceEuros.replace(',', '.'));
      if (!Number.isFinite(parsedPrice) || parsedPrice < 1) {
        setError(
          'Pour une séance payante, saisissez un tarif d’au moins 1,00 € (ou sélectionnez « Offert / gratuit »).'
        );
        return;
      }
      const rawCents = Math.round(parsedPrice * 100);
      if (targetsCalendar && rawCents > VALIDATION_LIMITS.PRICE_MAX_CENTS) {
        setError(
          'Pour une séance publiée au calendrier général, le tarif maximum est de 1 000,00 €.'
        );
        return;
      }
      const maxAllowedCents = targetsCalendar
        ? VALIDATION_LIMITS.PRICE_MAX_CENTS
        : VALIDATION_LIMITS.PROGRAM_PRICE_MAX_CENTS;
      priceCents = Math.min(maxAllowedCents, rawCents);
    }

    const effectiveCoachUid = isPrimaryCoach
      ? coachRefUid.trim() || coachUid
      : editingSession?.coachUid || coachUid;
    const selectedCoach = coachDirectory.find((c) => c.uid === effectiveCoachUid);
    const resolvedCoachUid = effectiveCoachUid;
    const rawResolvedCoachName = (
      selectedCoach?.displayName ||
      (resolvedCoachUid === coachUid
        ? coachName
        : editingSession?.coachName || '') ||
      'Coach'
    ).trim();
    const resolvedCoachName =
      rawResolvedCoachName.length >= VALIDATION_LIMITS.COACH_NAME_MIN
        ? rawResolvedCoachName
        : 'Coach';

    const safeDuration = Math.min(
      VALIDATION_LIMITS.DURATION_MAX,
      Math.max(VALIDATION_LIMITS.DURATION_MIN, Math.round(Number(durationMinutes) || 45))
    );

    setSaving(true);
    try {
      if (editingSession) {
        const switchedToPaid = !editingSession.isPaid && isPaid;
        await updateMemberScheduleSession(editingSession.id, {
          title: cleanTitle,
          discipline,
          notes,
          location: cleanLocation,
          startDate,
          durationMinutes: safeDuration,
          coachUid: resolvedCoachUid,
          coachName: resolvedCoachName,
          objective,
          exercises: programExercises,
          isPaid,
          priceCents,
          paymentMode,
          ...(switchedToPaid
            ? { paymentStatus: 'pending' as const, paymentMethod: 'onsite' as const }
            : {}),
          completed: editingSession.completed,
        });
        onSaved?.(
          `Programme « ${cleanTitle} » mis à jour pour ${targetName}.`,
          startDate,
          'member'
        );
      } else {
        if (targetsMember) {
          await createMemberScheduleSession({
            memberEmail: targetEmail,
            memberName: targetName,
            title: cleanTitle,
            discipline,
            notes,
            location: cleanLocation,
            startDate,
            durationMinutes: safeDuration,
            coachUid: resolvedCoachUid,
            coachName: resolvedCoachName,
            objective,
            exercises: programExercises,
            isPaid,
            priceCents,
            paymentMode,
            markPaid: isPaid ? markPaid : false,
            createdByUid: coachUid,
            createdByRole: 'coach',
          });
        }

        if (targetsCalendar) {
          const publishedDescription = composeDescriptionWithPositions(
            notes,
            programExercises,
            VALIDATION_LIMITS.DESCRIPTION_MAX
          );
          await createEvent(
            {
              title: cleanTitle,
              discipline,
              description: publishedDescription,
              objective: objective
                .trim()
                .slice(0, VALIDATION_LIMITS.SESSION_OBJECTIVE_MAX),
              exercises: programExercises,
              location: PERMANENT_EVENT_LOCATION,
              city: PERMANENT_EVENT_CITY,
              region: '',
              hasCoords: false,
              lat: 0,
              lng: 0,
              coachName: resolvedCoachName,
              coachNames: [resolvedCoachName],
              coachUids: resolvedCoachUid ? [resolvedCoachUid] : [],
              startDate: PERMANENT_EVENT_SENTINEL_DATE,
              durationMinutes: 0,
              isDurationDisabled: true,
              isPermanent: true,
              isUnlimitedCapacity: true,
              maxCapacity: 0,
              isPaid,
              priceCents,
              paymentMode,
              bookingCutoffMinutes: 0,
            },
            coachUid
          );
        }

        const exerciseSuffix =
          programExercises.length > 0
            ? ` (${programExercises.length} exercice${programExercises.length > 1 ? 's' : ''})`
            : '';
        if (effectiveTarget === 'both') {
          onSaved?.(
            `Séance sur mesure « ${cleanTitle} »${exerciseSuffix} envoyée à ${targetName} et publiée en accès permanent dans le menu Séances.`,
            startDate,
            'both'
          );
        } else if (effectiveTarget === 'calendar') {
          onSaved?.(
            `Séance sur mesure « ${cleanTitle} »${exerciseSuffix} publiée en accès permanent dans le menu Séances (sans date, sans ville, sans limite).`,
            undefined,
            'calendar'
          );
        } else {
          onSaved?.(
            isPaid
              ? `Programme personnalisé payant envoyé à ${targetName}. Une notification lui a été transmise.`
              : `Programme personnalisé offert envoyé à ${targetName}. Une notification lui a été transmise.`,
            startDate,
            'member'
          );
        }
      }
      onClose();
    } catch (err) {
      let friendlyMsg = 'Impossible d’enregistrer ce programme.';
      if (err instanceof Error && err.message) {
        const raw = err.message.trim();
        if (raw.startsWith('{')) {
          try {
            const parsed = JSON.parse(raw) as { error?: string };
            const inner = (parsed.error ?? '').toLowerCase();
            if (inner.includes('quota')) {
              friendlyMsg =
                'Quota Firestore atteint pour aujourd’hui. Réessayez plus tard.';
            } else if (
              inner.includes('permission') ||
              inner.includes('insufficient')
            ) {
              friendlyMsg =
                'L’enregistrement a été refusé par la base de données. Vérifiez que votre compte coach est actif et que les informations saisies sont valides.';
            } else if (parsed.error) {
              friendlyMsg = parsed.error;
            }
          } catch {
            friendlyMsg = raw;
          }
        } else {
          friendlyMsg = raw;
        }
      }
      setError(friendlyMsg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="program-builder-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-md sm:items-center sm:p-5 dark:bg-black/70"
    >
      <div className="flex max-h-[94dvh] w-full max-w-6xl xl:max-w-7xl flex-col overflow-hidden rounded-t-[24px] border border-[var(--ios-separator)] bg-white shadow-2xl sm:rounded-[24px] dark:bg-[#1C1C1E]">
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-black/15 sm:hidden dark:bg-white/20"
        />
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-separator)] bg-white/90 px-5 py-4 backdrop-blur-md dark:bg-[#1C1C1E]/90">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#0A84FF]">
              <Dumbbell className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="program-builder-title"
                className="ios-title-3 font-bold text-[var(--ios-label)]"
              >
                {editingSession
                  ? 'Modifier le programme personnalisé'
                  : 'Préparer un programme personnalisé'}
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--ios-label-secondary)]">
                Sélectionnez les exercices selon les objectifs de l’adhérent et
                ajustez répétitions, durée, tours, pause et repos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le constructeur de programme"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex min-h-0 flex-1 flex-col divide-y divide-[var(--ios-separator)] overflow-y-auto sm:flex-row sm:divide-x sm:divide-y-0">
            {/* Left Column: Compact Exercise Library Picker */}
            <div className="flex shrink-0 flex-col bg-[#F2F2F7]/75 p-3 sm:w-[250px] md:w-[280px] lg:w-[310px] sm:p-3.5 sm:overflow-y-auto dark:bg-[#000000]/45">
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsLibraryCollapsed((prev) => !prev)}
                  aria-expanded={!isLibraryCollapsed}
                  className="flex min-h-[36px] min-w-0 items-center gap-1.5 text-left text-[13px] sm:text-[14px] font-bold text-[var(--ios-label)] transition-colors hover:text-[#007AFF] dark:hover:text-[#0A84FF] cursor-pointer"
                >
                  {isLibraryCollapsed ? (
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-[var(--ios-label-secondary)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[var(--ios-label-secondary)]"
                      aria-hidden="true"
                    />
                  )}
                  <BookOpen
                    className="h-3.5 w-3.5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                    aria-hidden="true"
                  />
                  <span className="truncate">Bibliothèque</span>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[12px] font-medium text-[var(--ios-label-secondary)] tabular-nums">
                    {filteredLibrary.length} ex.
                  </span>
                  {!isLibraryCollapsed && filteredLibrary.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const anyExpanded = filteredLibrary.some(
                          (ex) => expandedLibraryIds[ex.id]
                        );
                        const next: Record<string, boolean> = {};
                        if (!anyExpanded) {
                          for (const ex of filteredLibrary) {
                            next[ex.id] = true;
                          }
                        }
                        setExpandedLibraryIds(next);
                      }}
                      title="Plier / déplier tous les exercices"
                      className="rounded-[8px] border border-[var(--ios-separator)] bg-white px-2 py-1 text-[11px] font-semibold text-[var(--ios-label-secondary)] transition-colors hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] cursor-pointer"
                    >
                      {filteredLibrary.some((ex) => expandedLibraryIds[ex.id])
                        ? 'Plier'
                        : 'Déplier'}
                    </button>
                  )}
                </div>
              </div>

              {!isLibraryCollapsed && (
                <>
                  {/* Search */}
                  <div className="relative mt-2.5">
                    <Search
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ios-label-tertiary)]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="Rechercher..."
                      className="min-h-[38px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white pl-8 pr-2.5 text-[13px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    />
                  </div>

                  {/* Category filters */}
                  <div className="mt-2 flex flex-wrap gap-1">
                    {(
                      [
                        { id: 'all', label: 'Tous' },
                        { id: 'strength', label: 'Renfo' },
                        { id: 'running', label: 'Running' },
                        { id: 'mobility', label: 'Mobilité' },
                      ] as const
                    ).map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setLibraryCategory(cat.id);
                          if (
                            cat.id !== 'all' &&
                            libraryGroup !== 'all' &&
                            getExerciseGroupMeta(libraryGroup).defaultCategory !==
                              cat.id
                          ) {
                            setLibraryGroup('all');
                          }
                        }}
                        className={`rounded-[9px] border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                          libraryCategory === cat.id
                            ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                            : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  {/* Group filter select */}
                  <div className="mt-2">
                    <select
                      aria-label="Filtrer par groupe d'exercices"
                      value={libraryGroup}
                      onChange={(e) => {
                        const nextG = e.target.value as 'all' | ExerciseGroup;
                        setLibraryGroup(nextG);
                        if (
                          nextG !== 'all' &&
                          libraryCategory !== 'all' &&
                          getExerciseGroupMeta(nextG).defaultCategory !==
                            libraryCategory
                        ) {
                          setLibraryCategory('all');
                        }
                      }}
                      className="min-h-[36px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-2.5 text-[12px] font-medium text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    >
                      <option value="all">Tous les groupes</option>
                      {EXERCISE_GROUP_ORDER.map((gid) => {
                        const gm = getExerciseGroupMeta(gid);
                        return (
                          <option key={gid} value={gid}>
                            {gm.numberPrefix}. {gm.label}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {/* Goal filter */}
                  {effectiveGoalText && (
                    <button
                      type="button"
                      onClick={() => setMatchGoalOnly((prev) => !prev)}
                      className={`mt-2 inline-flex w-full items-center justify-between gap-1.5 rounded-[12px] border px-2.5 py-2 text-left text-[12px] transition-colors cursor-pointer ${
                        matchGoalOnly
                          ? 'border-[#007AFF]/40 bg-[#007AFF]/12 text-[#007AFF] dark:border-[#0A84FF]/45 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                          : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Sparkles
                          className="h-3.5 w-3.5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium">
                          Objectif : {effectiveGoalText}
                        </span>
                      </span>
                      <span className="shrink-0 text-[11px] font-semibold">
                        {matchGoalOnly ? 'Actif' : 'Filtrer'}
                      </span>
                    </button>
                  )}

                  {/* Library cards list */}
                  <div className="mt-2.5 space-y-2 sm:flex-1 sm:overflow-y-auto sm:pr-0.5">
                    {filteredLibrary.length === 0 ? (
                      <div className="rounded-[12px] border border-dashed border-[var(--ios-separator)] p-4 text-center text-[12px] text-[var(--ios-label-secondary)]">
                        Aucun exercice ne correspond à ce filtre.
                      </div>
                    ) : (
                      filteredLibrary.map((ex) => {
                        const meta = getExerciseGroupMeta(ex.group);
                        const isRecommended =
                          Boolean(effectiveGoalText) &&
                          doesExerciseMatchGoal(ex, effectiveGoalText);
                        const addedCount = programExercises.filter(
                          (p) => p.exerciseId === ex.id
                        ).length;
                        const isBeingDragged =
                          dragState?.kind === 'library' &&
                          dragState.option.id === ex.id;
                        const isExpanded = Boolean(expandedLibraryIds[ex.id]);

                        return (
                          <div
                            key={ex.id}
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
                              e.dataTransfer.setData('text/plain', `lib:${ex.id}`);
                              setDragState({ kind: 'library', option: ex });
                            }}
                            onDragEnd={resetDragState}
                            className={`group rounded-[14px] border bg-white p-2.5 transition-all select-none cursor-grab active:cursor-grabbing dark:bg-[#1C1C1E] ${
                              isBeingDragged
                                ? 'scale-[0.98] border-[#007AFF] opacity-55 ring-2 ring-[#007AFF]/30 dark:border-[#0A84FF] dark:ring-[#0A84FF]/30'
                                : isRecommended
                                  ? 'border-[#007AFF]/35 hover:border-[#007AFF]/70 dark:border-[#0A84FF]/40 dark:hover:border-[#0A84FF]/70'
                                  : 'border-[var(--ios-separator)] hover:border-black/25 dark:hover:border-white/25'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                                <span
                                  aria-hidden="true"
                                  title="Glisser vers le programme"
                                  className="inline-flex shrink-0 items-center justify-center text-[var(--ios-label-tertiary)] transition-colors group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF]"
                                >
                                  <GripVertical className="h-3.5 w-3.5" />
                                </span>
                                <button
                                  type="button"
                                  onClick={() => toggleLibraryItemExpanded(ex.id)}
                                  aria-expanded={isExpanded}
                                  aria-label={
                                    isExpanded
                                      ? `Plier ${ex.name}`
                                      : `Déplier ${ex.name}`
                                  }
                                  title={
                                    isExpanded
                                      ? 'Plier les détails'
                                      : 'Déplier les détails'
                                  }
                                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:hover:bg-[#2C2C2E] cursor-pointer"
                                >
                                  {isExpanded ? (
                                    <ChevronDown
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  ) : (
                                    <ChevronRight
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                  )}
                                </button>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-[13px] font-semibold text-[var(--ios-label)]">
                                    {ex.name}
                                  </p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--ios-label-secondary)]">
                                    <span
                                      className={`inline-flex items-center gap-0.5 rounded-[6px] border px-1.5 py-0.2 text-[10px] font-semibold ${meta.badgeClass}`}
                                    >
                                      {ex.category === 'running' ? (
                                        <Footprints
                                          className="h-2.5 w-2.5"
                                          aria-hidden="true"
                                        />
                                      ) : (
                                        <Dumbbell
                                          className="h-2.5 w-2.5"
                                          aria-hidden="true"
                                        />
                                      )}
                                      {meta.shortLabel}
                                    </span>
                                    {isRecommended && (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                                        <Target
                                          className="h-2.5 w-2.5"
                                          aria-hidden="true"
                                        />
                                        Ciblé
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() => handleAddExercise(ex)}
                                aria-label={`Ajouter ${ex.name}`}
                                title="Ajouter au programme"
                                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[9px] bg-[#007AFF] px-2.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] tabular-nums cursor-pointer"
                              >
                                {addedCount > 0 ? (
                                  <>
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    <span>+{addedCount}</span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3 w-3" aria-hidden="true" />
                                    <span className="hidden lg:inline">Ajouter</span>
                                  </>
                                )}
                              </button>
                            </div>

                            {isExpanded && (
                              <div className="mt-2 space-y-1 border-t border-[var(--ios-separator)] pt-2 pl-7">
                                <p className="text-[11px] font-semibold tabular-nums text-[#007AFF] dark:text-[#0A84FF]">
                                  {formatExerciseParamsSummary(ex.defaultParams)}
                                </p>
                                {ex.description && (
                                  <p className="text-[11px] leading-snug text-[var(--ios-label-secondary)]">
                                    {ex.description}
                                  </p>
                                )}
                                {ex.intensityHint && (
                                  <p className="text-[11px] text-[var(--ios-label-secondary)]">
                                    Repère : {ex.intensityHint}
                                  </p>
                                )}
                                {ex.targetObjectives.length > 0 && (
                                  <p className="text-[11px] text-[var(--ios-label-secondary)]">
                                    Objectifs : {ex.targetObjectives.join(' · ')}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Right Column: Member + Session Metadata + Configurable Exercises */}
            <div className="min-w-0 flex-1 space-y-4 p-4 sm:p-5 sm:overflow-y-auto">
              {/* Delivery Target + Member & Objective Section */}
              <div className="rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E] space-y-3">
                {!editingSession && (
                  <div>
                    <span className="block text-[13px] font-semibold text-[var(--ios-label)]">
                      Diffusion de la séance sur mesure
                    </span>
                    <div
                      role="group"
                      aria-label="Destination de la séance sur mesure"
                      className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-3"
                    >
                      <button
                        type="button"
                        onClick={() => setDeliveryTarget('member')}
                        className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-[12px] border px-2.5 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                          deliveryTarget === 'member'
                            ? 'border-[#007AFF] bg-[#007AFF] text-white shadow-xs dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                            : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E]'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Un adhérent</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryTarget('calendar')}
                        className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-[12px] border px-2.5 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                          deliveryTarget === 'calendar'
                            ? 'border-[#007AFF] bg-[#007AFF] text-white shadow-xs dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                            : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E]'
                        }`}
                      >
                        <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Calendrier général</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryTarget('both')}
                        className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-[12px] border px-2.5 py-1.5 text-[12px] font-semibold transition-colors cursor-pointer ${
                          deliveryTarget === 'both'
                            ? 'border-[#007AFF] bg-[#007AFF] text-white shadow-xs dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                            : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E]'
                        }`}
                      >
                        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Adhérent + Calendrier</span>
                      </button>
                    </div>
                    <p className="mt-1.5 text-[12px] text-[var(--ios-label-secondary)]">
                      {deliveryTarget === 'member'
                        ? 'Privé : visible uniquement dans le suivi personnel de l’adhérent choisi.'
                        : deliveryTarget === 'calendar'
                          ? 'Public & permanent : apparaît en permanence dans le menu Séances, sans date, sans ville et sans limite, accessible à tous partout.'
                          : 'Mixte : ajouté au planning privé daté de l’adhérent ET publié en accès permanent dans le menu Séances (sans date, sans ville, sans limite).'}
                    </p>
                  </div>
                )}

                <div
                  className={`grid grid-cols-1 gap-3 ${
                    showMemberPicker ? 'sm:grid-cols-2' : ''
                  }`}
                >
                  {showMemberPicker && (
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="pb-member"
                          className="block text-[13px] font-semibold text-[var(--ios-label)]"
                        >
                          Adhérent destinataire *
                        </label>
                        {!editingSession &&
                          !initialMember &&
                          (() => {
                            const selfCandidate = memberCandidates.find((m) => m.isSelf);
                            if (!selfCandidate) return null;
                            const isSelfSelected =
                              selectedMemberEmail.trim().toLowerCase() ===
                              selfCandidate.email.trim().toLowerCase();
                            return (
                              <button
                                type="button"
                                onClick={() => handleSelectMember(selfCandidate.email)}
                                className={`inline-flex items-center gap-1 rounded-[9px] border px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                                  isSelfSelected
                                    ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                                    : 'border-[#007AFF]/25 bg-[#007AFF]/10 text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25'
                                }`}
                              >
                                <UserCheck className="h-3 w-3" aria-hidden="true" />
                                <span>M’attribuer</span>
                              </button>
                            );
                          })()}
                      </div>
                      {editingSession || initialMember ? (
                        <div className="mt-1 flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] font-semibold text-[var(--ios-label)] dark:bg-[#1C1C1E]">
                          <UserCheck
                            className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {selectedMember?.name ||
                              editingSession?.memberName ||
                              selectedMemberEmail}
                          </span>
                        </div>
                      ) : memberCandidates.length > 0 ? (
                        <select
                          id="pb-member"
                          value={selectedMemberEmail}
                          onChange={(e) => handleSelectMember(e.target.value)}
                          required
                          className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                        >
                          <option value="">Sélectionner un adhérent...</option>
                          {memberCandidates.map((m) => (
                            <option key={m.emailKey} value={m.email}>
                              {m.name} ({m.email})
                              {m.goal ? ` · ${m.goal}` : ''}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="mt-1 space-y-1">
                          <input
                            id="pb-member"
                            type="email"
                            required
                            value={selectedMemberEmail}
                            onChange={(e) => setSelectedMemberEmail(e.target.value)}
                            placeholder="email.adherent@exemple.fr"
                            className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                          />
                          <p className="text-[12px] text-[#C93400] dark:text-[#FF9F0A]">
                            Aucun adhérent répertorié pour l’instant : saisissez directement l’adresse email de l’adhérent ou utilisez « Calendrier général ».
                          </p>
                        </div>
                      )}
                      {selectedMember && (selectedMember.goal || selectedMember.fitnessLevel) && (
                        <p className="mt-1 text-[12px] font-medium text-[#007AFF] dark:text-[#0A84FF]">
                          {selectedMember.goal
                            ? `Objectif profil : ${selectedMember.goal}`
                            : ''}
                          {selectedMember.goal && selectedMember.fitnessLevel
                            ? ' · '
                            : ''}
                          {selectedMember.fitnessLevel
                            ? `Niveau : ${fitnessLevelLabel(selectedMember.fitnessLevel)}`
                            : ''}
                        </p>
                      )}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="pb-objective"
                      className="block text-[13px] font-semibold text-[var(--ios-label)]"
                    >
                      Objectif du programme
                    </label>
                    <input
                      id="pb-objective"
                      type="text"
                      maxLength={VALIDATION_LIMITS.SESSION_OBJECTIVE_MAX}
                      value={objective}
                      onChange={(e) => setObjective(e.target.value)}
                      placeholder="Ex. 10 km sous 45 min, Renforcement dos..."
                      className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="pb-title"
                      className="block text-[13px] font-semibold text-[var(--ios-label)]"
                    >
                      Titre de la séance *
                    </label>
                    <input
                      id="pb-title"
                      type="text"
                      required
                      minLength={VALIDATION_LIMITS.TITLE_MIN}
                      maxLength={VALIDATION_LIMITS.TITLE_MAX}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ex. Séance Renforcement + VMA"
                      className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pb-discipline"
                      className="block text-[13px] font-semibold text-[var(--ios-label)]"
                    >
                      Discipline *
                    </label>
                    <select
                      id="pb-discipline"
                      value={discipline}
                      onChange={(e) => setDiscipline(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    >
                      {disciplineOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {showMemberPicker && (
                  <div className="space-y-1.5">
                    {deliveryTarget === 'both' && (
                      <p className="text-[12px] font-medium text-[#007AFF] dark:text-[#0A84FF]">
                        Date, horaire et durée pour le planning de l’adhérent uniquement (la version publique dans Séances reste sans date).
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="pb-date"
                          className="block text-[13px] font-semibold text-[var(--ios-label)]"
                        >
                          Date *
                        </label>
                        <input
                          id="pb-date"
                          type="date"
                          required
                          value={sessionDate}
                          onChange={(e) => setSessionDate(e.target.value)}
                          className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pb-time"
                          className="block text-[13px] font-semibold text-[var(--ios-label)]"
                        >
                          Heure de début *
                        </label>
                        <input
                          id="pb-time"
                          type="time"
                          required
                          value={sessionTime}
                          onChange={(e) => setSessionTime(e.target.value)}
                          className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <label
                            htmlFor="pb-duration"
                            className="block text-[13px] font-semibold text-[var(--ios-label)]"
                          >
                            Durée (min) *
                          </label>
                          {programExercises.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setDurationMinutes(estimatedMinutes)}
                              className="text-[11px] font-semibold tabular-nums text-[#007AFF] hover:underline dark:text-[#0A84FF] cursor-pointer"
                            >
                              Est. ~{estimatedMinutes} min
                            </button>
                          )}
                        </div>
                        <select
                          id="pb-duration"
                          value={durationMinutes}
                          onChange={(e) => setDurationMinutes(Number(e.target.value))}
                          className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                        >
                          {!DURATION_PRESETS.includes(durationMinutes) && (
                            <option value={durationMinutes}>
                              {durationMinutes} min
                            </option>
                          )}
                          {DURATION_PRESETS.map((min) => (
                            <option key={min} value={min}>
                              {min} min
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Exercises in Program */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect =
                    dragState?.kind === 'program' ? 'move' : 'copy';
                  if (programExercises.length === 0) {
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
                    <h3 className="ios-headline font-bold tabular-nums text-[var(--ios-label)]">
                      Exercices du programme ({programExercises.length})
                    </h3>
                    <span className="text-[12px] text-[var(--ios-label-secondary)]">
                      · Glissez-déposez pour ajouter ou réorganiser
                    </span>
                  </div>
                  {programExercises.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ios-label-secondary)] tabular-nums">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Charge estimée : ~{estimatedMinutes} min
                      </span>
                      {programExercises.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const allCollapsed = programExercises.every(
                              (_, i) => collapsedProgramIndices[i]
                            );
                            const next: Record<number, boolean> = {};
                            if (!allCollapsed) {
                              programExercises.forEach((_, i) => {
                                next[i] = true;
                              });
                            }
                            setCollapsedProgramIndices(next);
                          }}
                          className="rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1 text-[11px] font-semibold text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] cursor-pointer"
                        >
                          {programExercises.every(
                            (_, i) => collapsedProgramIndices[i]
                          )
                            ? 'Tout déplier'
                            : 'Tout plier'}
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {programExercises.length === 0 ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      e.dataTransfer.dropEffect = 'copy';
                      setDropTarget('append');
                    }}
                    onDrop={(e) => handleDropAt(e, 'append')}
                    className={`mt-2.5 rounded-[16px] border-2 border-dashed p-6 text-center text-[13px] transition-colors ${
                      dragState || dropTarget === 'append'
                        ? 'border-[#007AFF] bg-[#007AFF]/10 text-[#007AFF] dark:border-[#0A84FF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                        : 'border-[var(--ios-separator)] bg-[#F2F2F7]/70 text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]/60'
                    }`}
                  >
                    {dragState ? (
                      <span className="font-semibold">
                        Déposez l’exercice ici pour l’ajouter au programme
                      </span>
                    ) : (
                      <>
                        Glissez-déposez un exercice depuis la bibliothèque à
                        gauche ou cliquez sur <strong>+ Ajouter</strong> pour
                        construire votre programme.
                      </>
                    )}
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-3">
                    {programExercises.map((item, idx) => {
                      const meta = getExerciseCategoryMeta(item.category);
                      const isDraggingThis =
                        dragState?.kind === 'program' && dragState.index === idx;
                      const showInsertBefore =
                        dropTarget !== null &&
                        dropTarget !== 'append' &&
                        dropTarget.index === idx &&
                        dropTarget.position === 'before' &&
                        !(
                          dragState?.kind === 'program' &&
                          (dragState.index === idx || dragState.index === idx - 1)
                        );
                      const showInsertAfter =
                        dropTarget !== null &&
                        dropTarget !== 'append' &&
                        dropTarget.index === idx &&
                        dropTarget.position === 'after' &&
                        !(
                          dragState?.kind === 'program' &&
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
                            setDragState({ kind: 'program', index: idx });
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            e.dataTransfer.dropEffect =
                              dragState?.kind === 'program' ? 'move' : 'copy';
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
                          className={`relative rounded-[16px] border bg-white p-3.5 transition-all dark:bg-[#2C2C2E] ${
                            isDraggingThis
                              ? 'scale-[0.985] border-[#007AFF] opacity-45 ring-2 ring-[#007AFF]/30 dark:border-[#0A84FF] dark:ring-[#0A84FF]/30'
                              : 'border-[var(--ios-separator)]'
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
                                className="inline-flex h-7 w-7 shrink-0 cursor-grab items-center justify-center rounded-[8px] text-[var(--ios-label-tertiary)] hover:bg-[#F2F2F7] hover:text-[#007AFF] active:cursor-grabbing dark:hover:bg-[#1C1C1E] dark:hover:text-[#0A84FF]"
                              >
                                <GripVertical
                                  className="h-4 w-4"
                                  aria-hidden="true"
                                />
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleProgramBlockCollapsed(idx)}
                                aria-expanded={!collapsedProgramIndices[idx]}
                                aria-label={
                                  collapsedProgramIndices[idx]
                                    ? `Déplier ${item.name}`
                                    : `Plier ${item.name}`
                                }
                                title={
                                  collapsedProgramIndices[idx]
                                    ? 'Déplier les paramètres'
                                    : 'Plier les paramètres'
                                }
                                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:hover:bg-[#1C1C1E] cursor-pointer"
                              >
                                {collapsedProgramIndices[idx] ? (
                                  <ChevronRight
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <ChevronDown
                                    className="h-4 w-4"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] bg-[#007AFF] text-[12px] font-bold tabular-nums text-white dark:bg-[#0A84FF]">
                                {idx + 1}
                              </span>
                              <span
                                className={`inline-flex shrink-0 items-center rounded-[6px] border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                              >
                                {meta.shortLabel}
                              </span>
                              <span className="truncate text-[15px] font-semibold text-[var(--ios-label)]">
                                {item.name}
                              </span>
                              {collapsedProgramIndices[idx] && (
                                <span className="hidden sm:inline truncate text-[12px] font-medium text-[#007AFF] tabular-nums dark:text-[#0A84FF]">
                                  · {formatExerciseParamsSummary(item)}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveItem(idx, -1)}
                                aria-label="Monter l’exercice"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] disabled:opacity-35 dark:bg-[#1C1C1E] cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === programExercises.length - 1}
                                onClick={() => handleMoveItem(idx, 1)}
                                aria-label="Descendre l’exercice"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] disabled:opacity-35 dark:bg-[#1C1C1E] cursor-pointer"
                              >
                                <ArrowDown
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateItem(idx)}
                                aria-label="Dupliquer l’exercice"
                                title="Dupliquer"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E] cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(idx)}
                                aria-label="Retirer l’exercice"
                                title="Retirer"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/40 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#1C1C1E] dark:hover:border-[#FF453A]/40 dark:hover:text-[#FF6961] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>

                          {!collapsedProgramIndices[idx] && (
                            <>
                              {/* 5 Numeric Parameters */}
                              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                            <div>
                              <label className="block text-[11px] font-semibold text-[var(--ios-label-secondary)]">
                                Répétitions
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_REPS_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_REPS_MAX}
                                value={item.repetitions}
                                onChange={(e) =>
                                  handleUpdateItemField(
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
                                className="mt-1 min-h-[38px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[var(--ios-label-secondary)]">
                                Durée (sec)
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_DURATION_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_DURATION_MAX}
                                value={item.durationSeconds}
                                onChange={(e) =>
                                  handleUpdateItemField(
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
                                className="mt-1 min-h-[38px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[var(--ios-label-secondary)]">
                                Nb tours
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_ROUNDS_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_ROUNDS_MAX}
                                value={item.setsOrRounds}
                                onChange={(e) =>
                                  handleUpdateItemField(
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
                                className="mt-1 min-h-[38px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[var(--ios-label-secondary)]">
                                Pause (sec)
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_PAUSE_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_PAUSE_MAX}
                                value={item.intraSetPauseSeconds}
                                onChange={(e) =>
                                  handleUpdateItemField(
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
                                className="mt-1 min-h-[38px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-[var(--ios-label-secondary)]">
                                Repos (sec)
                              </label>
                              <input
                                type="number"
                                min={VALIDATION_LIMITS.EXERCISE_REST_MIN}
                                max={VALIDATION_LIMITS.EXERCISE_REST_MAX}
                                value={item.restBetweenRoundsSeconds}
                                onChange={(e) =>
                                  handleUpdateItemField(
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
                                className="mt-1 min-h-[38px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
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
                                handleUpdateItemField(idx, 'notes', e.target.value)
                              }
                              placeholder="Consigne / charge / allure (ex. 12 kg, 90% VMA...)"
                              className="min-h-[38px] flex-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[13px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                            />
                            <span className="shrink-0 text-[12px] font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                              {formatExerciseParamsSummary(item)}
                            </span>
                          </div>
                          {(() => {
                            const libDetails = findExerciseLibraryDetails(
                              item,
                              exercises
                            );
                            if (!libDetails?.description) return null;
                            return (
                              <div className="mt-2 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[12px] leading-relaxed text-[var(--ios-label-secondary)] dark:bg-[#1C1C1E]">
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
                            );
                          })()}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Coach & optional member location */}
              <div
                className={`grid grid-cols-1 gap-3 ${
                  showMemberPicker ? 'sm:grid-cols-2' : ''
                }`}
              >
                <div>
                  <label
                    htmlFor="pb-coach"
                    className="block text-[13px] font-semibold text-[var(--ios-label)]"
                  >
                    Coach référent
                  </label>
                  {isPrimaryCoach ? (
                    <select
                      id="pb-coach"
                      value={coachRefUid}
                      onChange={(e) => handleCoachRefChange(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[14px] text-[var(--ios-label)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                    >
                      {coachName &&
                        !coachDirectory.some((c) => c.uid === coachUid) && (
                          <option value={coachUid}>{coachName}</option>
                        )}
                      {coachDirectory.map((c) => (
                        <option key={c.uid} value={c.uid}>
                          {c.displayName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div
                      id="pb-coach"
                      className="mt-1 flex min-h-[44px] items-center rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[14px] font-semibold text-[var(--ios-label)] dark:bg-[#2C2C2E]"
                    >
                      {coachName || editingSession?.coachName || 'Coach'}
                    </div>
                  )}
                </div>

                {showMemberPicker && (
                  <div>
                    <label
                      htmlFor="pb-location"
                      className="block text-[13px] font-semibold text-[var(--ios-label)]"
                    >
                      Lieu pour l’adhérent (optionnel)
                    </label>
                    <input
                      id="pb-location"
                      type="text"
                      maxLength={VALIDATION_LIMITS.LOCATION_MAX}
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="Ex. Piste, Salle, Domicile..."
                      className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[14px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                    />
                  </div>
                )}
              </div>

              {showCalendarFields && (
                <div className="flex items-start gap-2.5 rounded-[16px] border border-[#007AFF]/25 bg-[#007AFF]/10 p-3.5 text-[13px] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15">
                  <Globe
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-semibold text-[var(--ios-label)]">
                      Publication permanente dans le menu Séances
                    </p>
                    <p className="mt-0.5 leading-relaxed text-[var(--ios-label-secondary)]">
                      Sans date, sans ville ni adresse et sans limite de places : cette séance reste affichée en permanence et accessible à tout le monde, peu importe le lieu.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="pb-notes"
                    className="block text-[13px] font-semibold text-[var(--ios-label)]"
                  >
                    Consignes &amp; description de la séance (échauffement / positions)
                  </label>
                  {programExercises.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setNotes((prev) =>
                          composeDescriptionWithPositions(
                            prev,
                            programExercises,
                            VALIDATION_LIMITS.SCHEDULE_NOTES_MAX
                          )
                        )
                      }
                      className="text-[12px] font-semibold text-[#007AFF] hover:underline dark:text-[#0A84FF] cursor-pointer"
                    >
                      Insérer les positions des exercices (1 à {programExercises.length})
                    </button>
                  )}
                </div>
                <textarea
                  id="pb-notes"
                  rows={3}
                  maxLength={VALIDATION_LIMITS.SCHEDULE_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex. 10 min d’échauffement progressif avant le bloc principal..."
                  className="mt-1 w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3 text-[14px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                />
                {showCalendarFields && programExercises.length > 0 && (
                  <p className="mt-1 text-[12px] text-[var(--ios-label-secondary)]">
                    Lors de la publication dans Séances, les informations des exercices selon leurs positions (1, 2, 3…) sont ajoutées automatiquement à la description.
                  </p>
                )}
              </div>

              {/* Pricing: Free (offert) or Paid */}
              <div className="rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CreditCard
                      className="h-4 w-4 text-[#007AFF] dark:text-[#0A84FF]"
                      aria-hidden="true"
                    />
                    <span className="text-[14px] font-semibold text-[var(--ios-label)]">
                      Tarification du programme personnalisé
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Programme gratuit ou payant"
                    className="inline-flex items-center gap-1 rounded-[12px] border border-[var(--ios-separator)] bg-white p-1 dark:bg-[#1C1C1E]"
                  >
                    <button
                      type="button"
                      onClick={() => setIsPaid(false)}
                      className={`min-h-[32px] rounded-[9px] px-3 py-1 text-[12px] font-semibold cursor-pointer transition-colors ${
                        !isPaid
                          ? 'bg-[#F2F2F7] text-[var(--ios-label)] shadow-xs dark:bg-[#2C2C2E]'
                          : 'text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)]'
                      }`}
                    >
                      Offert (gratuit)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPaid(true)}
                      className={`min-h-[32px] rounded-[9px] px-3 py-1 text-[12px] font-semibold cursor-pointer transition-colors ${
                        isPaid
                          ? 'bg-[#007AFF] text-white shadow-xs dark:bg-[#0A84FF]'
                          : 'text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)]'
                      }`}
                    >
                      Payant
                    </button>
                  </div>
                </div>

                {isPaid ? (
                  <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="pb-price"
                          className="block text-[13px] font-semibold text-[var(--ios-label)]"
                        >
                          Tarif (€) *
                        </label>
                        <input
                          id="pb-price"
                          type="number"
                          min={1}
                          max={showCalendarFields ? 1000 : 2000}
                          step="0.50"
                          required
                          value={priceEuros}
                          onChange={(e) => {
                            setPriceTouched(true);
                            setPriceEuros(e.target.value);
                          }}
                          className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] font-bold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                        />
                        {hasCoachCustomSessionPrice(selectedCoachEntry?.pricing) && (
                          <button
                            type="button"
                            onClick={() => {
                              setPriceEuros(
                                (
                                  getCoachCustomSessionPriceCents(
                                    selectedCoachEntry?.pricing
                                  ) / 100
                                ).toFixed(2)
                              );
                              setPriceTouched(false);
                            }}
                            className="mt-1 text-left text-[12px] font-semibold text-[#007AFF] hover:underline dark:text-[#0A84FF] tabular-nums cursor-pointer"
                          >
                            Tarif de {selectedCoachEntry?.displayName || coachName} :{' '}
                            {formatPriceEuros(
                              getCoachCustomSessionPriceCents(
                                selectedCoachEntry?.pricing
                              )
                            )}
                          </button>
                        )}
                      </div>
                      <div>
                        <label
                          htmlFor="pb-pay-mode"
                          className="block text-[13px] font-semibold text-[var(--ios-label)]"
                        >
                          Mode de règlement *
                        </label>
                        <select
                          id="pb-pay-mode"
                          value={paymentMode}
                          onChange={(e) =>
                            setPaymentMode(e.target.value as EventPaymentMode)
                          }
                          className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[14px] text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                        >
                          <option value="both">Carte en ligne ou sur place</option>
                          <option value="online">Carte en ligne uniquement</option>
                          <option value="onsite">Sur place uniquement</option>
                        </select>
                      </div>
                    </div>
                    {!editingSession && showMemberPicker && (
                      <label className="inline-flex items-center gap-2 text-[13px] text-[var(--ios-label)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={markPaid}
                          onChange={(e) => setMarkPaid(e.target.checked)}
                          className="h-4 w-4 rounded border-[var(--ios-separator)] text-[#007AFF] accent-[#007AFF] focus:ring-[#007AFF] dark:accent-[#0A84FF]"
                        />
                        <span>L’adhérent a déjà réglé sur place (débloquer immédiatement)</span>
                      </label>
                    )}
                  </>
                ) : (
                  <p className="rounded-[12px] border border-[#34C759]/30 bg-[#34C759]/10 px-3 py-2 text-[12px] font-medium text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]">
                    {deliveryTarget === 'calendar'
                      ? 'Séance gratuite : accessible en permanence et librement par tout le monde dans le menu Séances.'
                      : 'Programme offert : aucun paiement demandé (accès immédiat aux exercices).'}
                  </p>
                )}
              </div>

              {error && (
                <div className="rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-3 text-[13px] font-medium text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]">
                  {error}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ios-separator)] bg-[#F2F2F7]/85 px-5 py-3.5 backdrop-blur-md dark:bg-[#1C1C1E]/95">
            <p className="text-[12px] text-[var(--ios-label-secondary)]">
              {editingSession || deliveryTarget === 'member' ? (
                <>
                  Le programme apparaîtra automatiquement dans l’espace{' '}
                  <strong className="text-[var(--ios-label)]">
                    Mon suivi → Planning de la semaine
                  </strong>{' '}
                  de l’adhérent.
                </>
              ) : deliveryTarget === 'calendar' ? (
                <>
                  La séance et ses exercices apparaîtront en permanence dans le menu{' '}
                  <strong className="text-[var(--ios-label)]">
                    Séances
                  </strong>{' '}
                  pour tout le monde, sans date, sans ville et sans limite.
                </>
              ) : (
                <>
                  La séance sera ajoutée au{' '}
                  <strong className="text-[var(--ios-label)]">
                    suivi de l’adhérent
                  </strong>{' '}
                  et publiée en permanence dans{' '}
                  <strong className="text-[var(--ios-label)]">
                    Séances
                  </strong>
                  .
                </>
              )}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-[12px] border border-[var(--ios-separator)] bg-white px-4 py-2 text-[14px] font-semibold text-[var(--ios-label)] transition-colors hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] disabled:opacity-60 cursor-pointer"
              >
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                {saving
                  ? 'Enregistrement...'
                  : editingSession
                    ? 'Enregistrer le programme'
                    : deliveryTarget === 'calendar'
                      ? 'Publier dans Séances (permanent)'
                      : deliveryTarget === 'both'
                        ? 'Envoyer à l’adhérent et publier dans Séances'
                        : 'Ajouter au planning de l’adhérent'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
