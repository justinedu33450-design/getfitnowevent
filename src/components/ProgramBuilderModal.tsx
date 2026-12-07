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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 dark:bg-black/75 p-3 sm:p-5 backdrop-blur-xs"
    >
      <div className="flex max-h-[94vh] w-full max-w-6xl xl:max-w-7xl flex-col overflow-hidden rounded-[16px] border border-slate-200 bg-white shadow-2xl dark:border-[#262626] dark:bg-[#161616]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4 dark:border-[#262626] dark:bg-[#1F1F1F]">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-emerald-100 text-emerald-700 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]">
              <Dumbbell className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="program-builder-title"
                className="font-display text-lg font-bold text-slate-900 dark:text-[#E5E5E5]"
              >
                {editingSession
                  ? 'Modifier le programme personnalisé'
                  : 'Préparer un programme personnalisé'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8E8E8E]">
                Sélectionnez les exercices selon les objectifs de l’adhérent et
                ajustez répétitions, durée, tours, pause et repos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le constructeur de programme"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex min-h-0 flex-1 flex-col divide-y divide-slate-200 overflow-y-auto sm:flex-row sm:divide-x sm:divide-y-0 dark:divide-[#262626]">
            {/* Left Column: Compact Exercise Library Picker */}
            <div className="flex shrink-0 flex-col bg-slate-50/40 p-3 sm:w-[245px] md:w-[275px] lg:w-[305px] sm:p-3.5 sm:overflow-y-auto dark:bg-[#0E0E0E]">
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsLibraryCollapsed((prev) => !prev)}
                  aria-expanded={!isLibraryCollapsed}
                  className="flex min-w-0 items-center gap-1.5 text-left font-display text-xs sm:text-sm font-bold text-slate-900 hover:text-emerald-700 dark:text-[#E5E5E5] dark:hover:text-[#4ADE80] cursor-pointer"
                >
                  {isLibraryCollapsed ? (
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-slate-500 dark:text-[#8E8E8E]"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-slate-500 dark:text-[#8E8E8E]"
                      aria-hidden="true"
                    />
                  )}
                  <BookOpen
                    className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-[#4ADE80]"
                    aria-hidden="true"
                  />
                  <span className="truncate">Bibliothèque</span>
                </button>
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-[#8E8E8E] tabular-nums">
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
                      className="rounded-[6px] border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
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
                      className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-[#8E8E8E]"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="Rechercher..."
                      className="min-h-[34px] w-full rounded-[9px] border border-slate-300 bg-white pl-8 pr-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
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
                        className={`rounded-[7px] border px-2 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
                          libraryCategory === cat.id
                            ? 'border-emerald-700 bg-emerald-700 text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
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
                      className="min-h-[32px] w-full rounded-[9px] border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-800 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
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
                      className={`mt-2 inline-flex w-full items-center justify-between gap-1.5 rounded-[9px] border px-2.5 py-1.5 text-left text-[11px] transition-colors cursor-pointer ${
                        matchGoalOnly
                          ? 'border-emerald-400 bg-emerald-50 text-emerald-900 dark:border-[#4ADE80]/40 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1">
                        <Sparkles
                          className="h-3 w-3 shrink-0 text-emerald-600 dark:text-[#4ADE80]"
                          aria-hidden="true"
                        />
                        <span className="truncate font-medium">
                          Objectif : {effectiveGoalText}
                        </span>
                      </span>
                      <span className="shrink-0 text-[9px] font-bold uppercase">
                        {matchGoalOnly ? 'Actif' : 'Filtrer'}
                      </span>
                    </button>
                  )}

                  {/* Library cards list */}
                  <div className="mt-2.5 space-y-2 sm:flex-1 sm:overflow-y-auto sm:pr-0.5">
                    {filteredLibrary.length === 0 ? (
                      <div className="rounded-[10px] border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500 dark:border-[#262626] dark:text-[#8E8E8E]">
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
                            className={`group rounded-[10px] border bg-white p-2.5 transition-all select-none cursor-grab active:cursor-grabbing dark:bg-[#161616] ${
                              isBeingDragged
                                ? 'scale-[0.98] border-emerald-500 opacity-50 ring-2 ring-emerald-500/30 dark:border-[#4ADE80]'
                                : isRecommended
                                  ? 'border-emerald-200 hover:border-emerald-400 dark:border-[#4ADE80]/30 dark:hover:border-[#4ADE80]/60'
                                  : 'border-slate-200 hover:border-slate-300 dark:border-[#262626] dark:hover:border-[#3A3A3A]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5">
                              <div className="flex min-w-0 flex-1 items-center gap-1.5">
                                <span
                                  aria-hidden="true"
                                  title="Glisser vers le programme"
                                  className="inline-flex shrink-0 items-center justify-center text-slate-300 transition-colors group-hover:text-emerald-600 dark:text-[#525252] dark:group-hover:text-[#4ADE80]"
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
                                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:text-[#8E8E8E] dark:hover:bg-[#262626] dark:hover:text-[#E5E5E5] cursor-pointer"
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
                                  <p className="truncate font-display text-xs font-bold text-slate-900 dark:text-[#E5E5E5]">
                                    {ex.name}
                                  </p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-1">
                                    <span
                                      className={`inline-flex items-center gap-0.5 rounded-[5px] border px-1 py-0.2 text-[9px] font-semibold ${meta.badgeClass}`}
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
                                      <span className="inline-flex items-center gap-0.5 rounded-[5px] bg-emerald-100 px-1 py-0.2 text-[9px] font-semibold text-emerald-800 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]">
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
                                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[7px] bg-emerald-700 px-2 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] tabular-nums cursor-pointer"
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
                              <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 pl-6 dark:border-[#242424]">
                                <p className="text-[11px] font-medium tabular-nums text-emerald-700 dark:text-[#4ADE80]">
                                  {formatExerciseParamsSummary(ex.defaultParams)}
                                </p>
                                {ex.description && (
                                  <p className="text-[11px] leading-snug text-slate-600 dark:text-[#A3A3A3]">
                                    {ex.description}
                                  </p>
                                )}
                                {ex.intensityHint && (
                                  <p className="text-[10px] text-slate-500 dark:text-[#8E8E8E]">
                                    Repère : {ex.intensityHint}
                                  </p>
                                )}
                                {ex.targetObjectives.length > 0 && (
                                  <p className="text-[10px] text-slate-500 dark:text-[#8E8E8E]">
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
            <div className="min-w-0 flex-1 space-y-4 p-3.5 sm:p-4 lg:p-5 sm:overflow-y-auto">
              {/* Delivery Target + Member & Objective Section */}
              <div className="rounded-[12px] border border-slate-200 bg-slate-50/70 p-3.5 dark:border-[#262626] dark:bg-[#1F1F1F] space-y-3">
                {!editingSession && (
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]">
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
                        className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          deliveryTarget === 'member'
                            ? 'border-emerald-600 bg-emerald-700 text-white shadow-xs dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
                        }`}
                      >
                        <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Un adhérent</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryTarget('calendar')}
                        className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          deliveryTarget === 'calendar'
                            ? 'border-emerald-600 bg-emerald-700 text-white shadow-xs dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
                        }`}
                      >
                        <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Calendrier général</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryTarget('both')}
                        className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-[10px] border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          deliveryTarget === 'both'
                            ? 'border-emerald-600 bg-emerald-700 text-white shadow-xs dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5]'
                        }`}
                      >
                        <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Adhérent + Calendrier</span>
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500 dark:text-[#8E8E8E]">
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
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                                className={`inline-flex items-center gap-1 rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                                  isSelfSelected
                                    ? 'border-emerald-600 bg-emerald-700 text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/20'
                                }`}
                              >
                                <UserCheck className="h-3 w-3" aria-hidden="true" />
                                <span>M’attribuer</span>
                              </button>
                            );
                          })()}
                      </div>
                      {editingSession || initialMember ? (
                        <div className="mt-1 flex min-h-[40px] items-center gap-2 rounded-[10px] border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5]">
                          <UserCheck
                            className="h-4 w-4 shrink-0 text-emerald-600 dark:text-[#4ADE80]"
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
                          className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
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
                            className="min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                          />
                          <p className="text-[11px] text-amber-700 dark:text-amber-400">
                            Aucun adhérent répertorié pour l’instant : saisissez directement l’adresse email de l’adhérent ou utilisez « Calendrier général ».
                          </p>
                        </div>
                      )}
                      {selectedMember && (selectedMember.goal || selectedMember.fitnessLevel) && (
                        <p className="mt-1 text-[11px] text-emerald-700 dark:text-[#4ADE80]">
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
                      className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                      className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="pb-title"
                      className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                      className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="pb-discipline"
                      className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
                    >
                      Discipline *
                    </label>
                    <select
                      id="pb-discipline"
                      value={discipline}
                      onChange={(e) => setDiscipline(e.target.value)}
                      className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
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
                      <p className="text-[11px] font-medium text-emerald-700 dark:text-[#4ADE80]">
                        Date, horaire et durée pour le planning de l’adhérent uniquement (la version publique dans Séances reste sans date).
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="pb-date"
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
                        >
                          Date *
                        </label>
                        <input
                          id="pb-date"
                          type="date"
                          required
                          value={sessionDate}
                          onChange={(e) => setSessionDate(e.target.value)}
                          className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="pb-time"
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
                        >
                          Heure de début *
                        </label>
                        <input
                          id="pb-time"
                          type="time"
                          required
                          value={sessionTime}
                          onChange={(e) => setSessionTime(e.target.value)}
                          className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                        />
                      </div>
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <label
                            htmlFor="pb-duration"
                            className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
                          >
                            Durée (min) *
                          </label>
                          {programExercises.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setDurationMinutes(estimatedMinutes)}
                              className="text-[10px] font-semibold tabular-nums text-emerald-700 hover:underline dark:text-[#4ADE80] cursor-pointer"
                            >
                              Est. ~{estimatedMinutes} min
                            </button>
                          )}
                        </div>
                        <select
                          id="pb-duration"
                          value={durationMinutes}
                          onChange={(e) => setDurationMinutes(Number(e.target.value))}
                          className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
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
                    <h3 className="font-display text-sm font-bold tabular-nums text-slate-900 dark:text-[#E5E5E5]">
                      Exercices du programme ({programExercises.length})
                    </h3>
                    <span className="text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                      · Glissez-déposez pour ajouter ou réorganiser
                    </span>
                  </div>
                  {programExercises.length > 0 && (
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-[#A3A3A3] tabular-nums">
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
                          className="rounded-[6px] border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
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
                    className={`mt-2.5 rounded-[12px] border-2 border-dashed p-6 text-center text-xs transition-colors ${
                      dragState || dropTarget === 'append'
                        ? 'border-emerald-500 bg-emerald-50/75 text-emerald-800 dark:border-[#4ADE80] dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]'
                        : 'border-slate-300 bg-slate-50/50 text-slate-500 dark:border-[#262626] dark:bg-[#1F1F1F]/50 dark:text-[#8E8E8E]'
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
                          className={`relative rounded-[12px] border bg-white p-3.5 shadow-2xs transition-all dark:bg-[#1F1F1F] ${
                            isDraggingThis
                              ? 'scale-[0.985] border-emerald-500 opacity-45 ring-2 ring-emerald-500/30 dark:border-[#4ADE80]'
                              : 'border-slate-200 dark:border-[#262626]'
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
                                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A3A3A3] dark:hover:bg-[#262626] dark:hover:text-[#E5E5E5] cursor-pointer"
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
                              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-slate-900 text-[11px] font-bold tabular-nums text-white dark:bg-[#4ADE80] dark:text-[#0A0A0A]">
                                {idx + 1}
                              </span>
                              <span
                                className={`inline-flex shrink-0 items-center rounded-[6px] border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                              >
                                {meta.shortLabel}
                              </span>
                              <span className="truncate font-display text-sm font-bold text-slate-900 dark:text-[#E5E5E5]">
                                {item.name}
                              </span>
                              {collapsedProgramIndices[idx] && (
                                <span className="hidden sm:inline truncate text-[11px] font-medium text-emerald-700 tabular-nums dark:text-[#4ADE80]">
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
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === programExercises.length - 1}
                                onClick={() => handleMoveItem(idx, 1)}
                                aria-label="Descendre l’exercice"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-35 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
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
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3] dark:hover:text-[#E5E5E5] cursor-pointer"
                              >
                                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(idx)}
                                aria-label="Retirer l’exercice"
                                title="Retirer"
                                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] border border-slate-200 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:bg-rose-950/40 dark:hover:text-rose-400 cursor-pointer"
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
                              <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E]">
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
                                handleUpdateItemField(idx, 'notes', e.target.value)
                              }
                              placeholder="Consigne / charge / allure (ex. 12 kg, 90% VMA...)"
                              className="min-h-[34px] flex-1 rounded-[8px] border border-slate-200 bg-slate-50/70 px-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                            />
                            <span className="shrink-0 text-[11px] font-medium text-emerald-700 dark:text-[#4ADE80] tabular-nums">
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
                              <div className="mt-2 rounded-[8px] border border-slate-100 bg-slate-50/80 px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:border-[#262626] dark:bg-[#161616] dark:text-[#A3A3A3]">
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
                    className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
                  >
                    Coach référent
                  </label>
                  {isPrimaryCoach ? (
                    <select
                      id="pb-coach"
                      value={coachRefUid}
                      onChange={(e) => handleCoachRefChange(e.target.value)}
                      className="mt-1 min-h-[38px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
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
                      className="mt-1 flex min-h-[38px] items-center rounded-[10px] border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5]"
                    >
                      {coachName || editingSession?.coachName || 'Coach'}
                    </div>
                  )}
                </div>

                {showMemberPicker && (
                  <div>
                    <label
                      htmlFor="pb-location"
                      className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                      className="mt-1 min-h-[38px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                    />
                  </div>
                )}
              </div>

              {showCalendarFields && (
                <div className="flex items-start gap-2.5 rounded-[12px] border border-sky-200/80 bg-sky-50/50 p-3.5 text-xs dark:border-sky-800/60 dark:bg-sky-950/20">
                  <Globe
                    className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-[#E5E5E5]">
                      Publication permanente dans le menu Séances
                    </p>
                    <p className="mt-0.5 leading-relaxed text-slate-600 dark:text-[#A3A3A3]">
                      Sans date, sans ville ni adresse et sans limite de places : cette séance reste affichée en permanence et accessible à tout le monde, peu importe le lieu.
                    </p>
                  </div>
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="pb-notes"
                    className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                      className="text-[11px] font-semibold text-emerald-700 hover:underline dark:text-[#4ADE80] cursor-pointer"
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
                  className="mt-1 w-full rounded-[10px] border border-slate-300 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80]"
                />
                {showCalendarFields && programExercises.length > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                    Lors de la publication dans Séances, les informations des exercices selon leurs positions (1, 2, 3…) sont ajoutées automatiquement à la description.
                  </p>
                )}
              </div>

              {/* Pricing: Free (offert) or Paid */}
              <div className="rounded-[12px] border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CreditCard
                      className="h-4 w-4 text-emerald-700 dark:text-[#4ADE80]"
                      aria-hidden="true"
                    />
                    <span className="text-xs font-bold text-slate-900 dark:text-[#E5E5E5]">
                      Tarification du programme personnalisé
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label="Programme gratuit ou payant"
                    className="inline-flex items-center gap-1 rounded-[10px] border border-slate-200 bg-slate-100 p-1 dark:border-[#262626] dark:bg-[#1F1F1F]"
                  >
                    <button
                      type="button"
                      onClick={() => setIsPaid(false)}
                      className={`min-h-[28px] rounded-[8px] px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                        !isPaid
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-[#161616] dark:text-[#4ADE80]'
                          : 'text-slate-600 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5]'
                      }`}
                    >
                      Offert (gratuit)
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPaid(true)}
                      className={`min-h-[28px] rounded-[8px] px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                        isPaid
                          ? 'bg-emerald-700 text-white shadow-xs dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                          : 'text-slate-600 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5]'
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
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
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
                          className="mt-1 min-h-[38px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 tabular-nums focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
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
                            className="mt-1 text-left text-[11px] font-semibold text-emerald-700 hover:underline dark:text-[#4ADE80] tabular-nums cursor-pointer"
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
                          className="block text-xs font-semibold text-slate-700 dark:text-[#A3A3A3]"
                        >
                          Mode de règlement *
                        </label>
                        <select
                          id="pb-pay-mode"
                          value={paymentMode}
                          onChange={(e) =>
                            setPaymentMode(e.target.value as EventPaymentMode)
                          }
                          className="mt-1 min-h-[38px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                        >
                          <option value="both">Carte en ligne ou sur place</option>
                          <option value="online">Carte en ligne uniquement</option>
                          <option value="onsite">Sur place uniquement</option>
                        </select>
                      </div>
                    </div>
                    {!editingSession && showMemberPicker && (
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-[#E5E5E5] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={markPaid}
                          onChange={(e) => setMarkPaid(e.target.checked)}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 dark:border-[#262626] dark:bg-[#161616] dark:accent-[#4ADE80]"
                        />
                        <span>L’adhérent a déjà réglé sur place (débloquer immédiatement)</span>
                      </label>
                    )}
                  </>
                ) : (
                  <p className="rounded-[10px] border border-emerald-200/70 bg-white/80 px-3 py-2 text-xs text-emerald-900 dark:border-[#4ADE80]/30 dark:bg-[#161616] dark:text-[#E5E5E5]">
                    {deliveryTarget === 'calendar'
                      ? 'Séance gratuite : accessible en permanence et librement par tout le monde dans le menu Séances.'
                      : 'Programme offert : aucun paiement demandé (accès immédiat aux exercices).'}
                  </p>
                )}
              </div>

              {error && (
                <div className="rounded-[10px] border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 dark:border-rose-800/60 dark:bg-rose-950/40 dark:text-rose-200">
                  {error}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-[#262626] dark:bg-[#1F1F1F]">
            <p className="text-xs text-slate-500 dark:text-[#8E8E8E]">
              {editingSession || deliveryTarget === 'member' ? (
                <>
                  Le programme apparaîtra automatiquement dans l’espace{' '}
                  <strong className="text-slate-700 dark:text-[#E5E5E5]">
                    Mon suivi → Planning de la semaine
                  </strong>{' '}
                  de l’adhérent.
                </>
              ) : deliveryTarget === 'calendar' ? (
                <>
                  La séance et ses exercices apparaîtront en permanence dans le menu{' '}
                  <strong className="text-slate-700 dark:text-[#E5E5E5]">
                    Séances
                  </strong>{' '}
                  pour tout le monde, sans date, sans ville et sans limite.
                </>
              ) : (
                <>
                  La séance sera ajoutée au{' '}
                  <strong className="text-slate-700 dark:text-[#E5E5E5]">
                    suivi de l’adhérent
                  </strong>{' '}
                  et publiée en permanence dans{' '}
                  <strong className="text-slate-700 dark:text-[#E5E5E5]">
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
                className="min-h-[40px] rounded-[10px] border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[10px] bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-60 cursor-pointer"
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
