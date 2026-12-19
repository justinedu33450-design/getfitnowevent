import { FormEvent, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Dumbbell,
  Footprints,
  Gauge,
  Layers,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CoachDirectoryEntry,
  DisciplineItem,
  ExerciseCategory,
  ExerciseGroup,
  ExerciseLibraryItem,
  ExerciseParams,
  MemberScheduleSession,
  RunningDistanceKey,
  ScheduledExerciseItem,
  TrainingProgram,
  VALIDATION_LIMITS,
} from '../types';
import {
  createExercise,
  deleteExercise,
  deleteMemberScheduleSession,
  deleteTrainingProgram,
  payTrainingProgram,
  seedStarterExercises,
  updateExercise,
  updateTrainingProgramTargetTime,
} from '../services/firestoreService';
import {
  formatFrenchDateShort,
  formatFrenchTime,
  formatPriceEuros,
} from '../utils/dateAndValidation';
import {
  getCoachRunningProgramPriceCents,
  hasCoachCustomRunningPrice,
} from '../utils/coachPricingHelpers';
import {
  clampExerciseParams,
  EXERCISE_GROUP_ORDER,
  EXERCISE_OBJECTIVE_OPTIONS,
  formatSecondsCompact,
  getDefaultGroupForCategory,
  getExerciseGroupMeta,
  resolveExerciseGroup,
  STARTER_EXERCISES,
} from '../utils/exerciseLibrary';
import {
  computeTargetRacePaceSecPerKm,
  computeVmaGoalPredictionReport,
  computeVmaPaceZones,
  formatDurationHMS,
  formatPaceMinPerKm,
  getProgramDeliveryProgress,
  getProgramPhases,
  getProgramRunnerLevelLabel,
  RUNNING_DISTANCE_LIST,
  RUNNING_DISTANCE_TEMPLATES,
} from '../utils/runningProgramGenerator';
import {
  ProgramBuilderModal,
  ProgramMemberCandidate,
} from './ProgramBuilderModal';
import { RunningProgramBuilderModal } from './RunningProgramBuilderModal';
import { RunningSessionEditorModal } from './RunningSessionEditorModal';
import { VmaRacePredictionChart } from './VmaRacePredictionChart';
import { VmaTestModal } from './VmaTestModal';

interface ExerciseLibraryViewProps {
  coachUid: string;
  coachName: string;
  coachDirectory: CoachDirectoryEntry[];
  isPrimaryCoach?: boolean;
  disciplines: DisciplineItem[];
  exercises: ExerciseLibraryItem[];
  memberCandidates: ProgramMemberCandidate[];
  trainingPrograms?: TrainingProgram[];
  memberSchedules?: MemberScheduleSession[];
  nowMs?: number;
  onOpenCoachPricing?: () => void;
  onOpenPersonalTracking?: () => void;
}

interface DisplayExerciseRow {
  id: string;
  name: string;
  category: ExerciseCategory;
  group: ExerciseGroup;
  targetObjectives: string[];
  description: string;
  defaultParams: ExerciseParams;
  intensityHint?: string;
  isStored: boolean;
  isPreset?: boolean;
  storedDoc?: ExerciseLibraryItem;
}

const DEFAULT_PARAMS: ExerciseParams = {
  repetitions: 12,
  durationSeconds: 0,
  setsOrRounds: 4,
  intraSetPauseSeconds: 0,
  restBetweenRoundsSeconds: 60,
};

export function ExerciseLibraryView({
  coachUid,
  coachName,
  coachDirectory,
  isPrimaryCoach = false,
  disciplines,
  exercises,
  memberCandidates,
  trainingPrograms = [],
  memberSchedules = [],
  nowMs = Date.now(),
  onOpenCoachPricing,
  onOpenPersonalTracking,
}: ExerciseLibraryViewProps) {
  const myCoachDirectoryEntry = useMemo(
    () => coachDirectory.find((c) => c.uid === coachUid) ?? null,
    [coachDirectory, coachUid]
  );
  const [libraryTab, setLibraryTab] = useState<'exercises' | 'programs'>(
    'exercises'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<
    'all' | ExerciseCategory
  >('all');
  const [groupFilter, setGroupFilter] = useState<'all' | ExerciseGroup>('all');
  const [objectiveFilter, setObjectiveFilter] = useState<string>('all');
  const [collapsedGroups, setCollapsedGroups] = useState<
    Partial<Record<ExerciseGroup, boolean>>
  >({});

  const [seeding, setSeeding] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Add / Edit Exercise Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<DisplayExerciseRow | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] =
    useState<ExerciseCategory>('strength');
  const [formGroup, setFormGroup] = useState<ExerciseGroup>('upper_body');
  const [formObjectives, setFormObjectives] = useState<string[]>([
    'Force & Tonus',
  ]);
  const [customObjectiveInput, setCustomObjectiveInput] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formIntensity, setFormIntensity] = useState('');
  const [formParams, setFormParams] = useState<ExerciseParams>(DEFAULT_PARAMS);
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Program Builder Modal
  const [programModalOpen, setProgramModalOpen] = useState(false);
  const [programInitialExercises, setProgramInitialExercises] = useState<
    ScheduledExerciseItem[]
  >([]);

  // Running 12-week Programs (5km, 10km, 21km, 42km)
  const [programSearch, setProgramSearch] = useState('');
  const [programStatusFilter, setProgramStatusFilter] = useState<
    'all' | 'awaiting_payment' | 'awaiting_vma' | 'active' | 'completed'
  >('all');
  const [runningModalOpen, setRunningModalOpen] = useState(false);
  const [runningInitialDistance, setRunningInitialDistance] =
    useState<RunningDistanceKey>('10km');
  const [editingRunningProgram, setEditingRunningProgram] =
    useState<TrainingProgram | null>(null);
  const [vmaTestProgram, setVmaTestProgram] = useState<TrainingProgram | null>(
    null
  );
  const [editingSessionsProgramTarget, setEditingSessionsProgramTarget] =
    useState<{ programId: string; sessionKey?: string } | null>(null);
  const [expandedPredictionProgramIds, setExpandedPredictionProgramIds] =
    useState<Record<string, boolean>>({});
  const [payingProgramId, setPayingProgramId] = useState<string | null>(null);
  const [confirmDeleteProgramId, setConfirmDeleteProgramId] = useState<
    string | null
  >(null);
  const [deletingProgramId, setDeletingProgramId] = useState<string | null>(
    null
  );
  const [confirmDeleteCustomSessionId, setConfirmDeleteCustomSessionId] =
    useState<string | null>(null);
  const [deletingCustomSessionId, setDeletingCustomSessionId] = useState<
    string | null
  >(null);

  const mergedRows = useMemo<DisplayExerciseRow[]>(() => {
    const dbIds = new Set(exercises.map((e) => e.id));
    const dbNames = new Set(exercises.map((e) => e.name.trim().toLowerCase()));

    const rows: DisplayExerciseRow[] = exercises.map((ex) => ({
      id: ex.id,
      name: ex.name,
      category: ex.category,
      group: resolveExerciseGroup(ex),
      targetObjectives: ex.targetObjectives,
      description: ex.description,
      defaultParams: ex.defaultParams,
      intensityHint: ex.intensityHint,
      isStored: true,
      isPreset: ex.isPreset,
      storedDoc: ex,
    }));

    for (const tpl of STARTER_EXERCISES) {
      if (
        !dbIds.has(tpl.presetId) &&
        !dbNames.has(tpl.name.trim().toLowerCase())
      ) {
        rows.push({
          id: tpl.presetId,
          name: tpl.name,
          category: tpl.category,
          group: tpl.group,
          targetObjectives: tpl.targetObjectives,
          description: tpl.description,
          defaultParams: tpl.defaultParams,
          intensityHint: tpl.intensityHint,
          isStored: false,
          isPreset: true,
        });
      }
    }

    rows.sort((a, b) => {
      const groupDiff =
        EXERCISE_GROUP_ORDER.indexOf(a.group) -
        EXERCISE_GROUP_ORDER.indexOf(b.group);
      if (groupDiff !== 0) return groupDiff;
      return a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' });
    });

    return rows;
  }, [exercises]);

  const unimportedCount = useMemo(
    () => mergedRows.filter((r) => !r.isStored).length,
    [mergedRows]
  );

  const allObjectiveOptions = useMemo(() => {
    const set = new Set<string>(EXERCISE_OBJECTIVE_OPTIONS);
    mergedRows.forEach((r) =>
      r.targetObjectives.forEach((obj) => set.add(obj))
    );
    return Array.from(set);
  }, [mergedRows]);

  const counts = useMemo(() => {
    const byGroup: Record<ExerciseGroup, number> = {
      upper_body: 0,
      lower_body: 0,
      core: 0,
      cardio: 0,
      running: 0,
      mobility: 0,
    };
    mergedRows.forEach((r) => {
      byGroup[r.group] = (byGroup[r.group] ?? 0) + 1;
    });
    return {
      total: mergedRows.length,
      strength: mergedRows.filter((r) => r.category === 'strength').length,
      running: mergedRows.filter((r) => r.category === 'running').length,
      mobility: mergedRows.filter((r) => r.category === 'mobility').length,
      byGroup,
    };
  }, [mergedRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return mergedRows.filter((row) => {
      if (categoryFilter !== 'all' && row.category !== categoryFilter) {
        return false;
      }
      if (groupFilter !== 'all' && row.group !== groupFilter) {
        return false;
      }
      if (
        objectiveFilter !== 'all' &&
        !row.targetObjectives.some(
          (o) => o.toLowerCase() === objectiveFilter.toLowerCase()
        )
      ) {
        return false;
      }
      if (q) {
        const groupMeta = getExerciseGroupMeta(row.group);
        const hay = `${row.name} ${row.description} ${row.intensityHint ?? ''} ${groupMeta.label} ${groupMeta.subtitle} ${row.targetObjectives.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [mergedRows, categoryFilter, groupFilter, objectiveFilter, searchQuery]);

  const groupedSections = useMemo(() => {
    return EXERCISE_GROUP_ORDER.map((groupId) => ({
      groupId,
      meta: getExerciseGroupMeta(groupId),
      items: filteredRows.filter((row) => row.group === groupId),
    })).filter((sec) => sec.items.length > 0);
  }, [filteredRows]);

  const toggleGroupCollapse = (group: ExerciseGroup) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [group]: !prev[group],
    }));
  };

  const openCreateExercise = (
    defaultCategory: ExerciseCategory = 'strength',
    defaultGroup?: ExerciseGroup
  ) => {
    setFeedback(null);
    setFormError(null);
    setEditingRow(null);
    setFormName('');
    setFormCategory(defaultCategory);
    setFormGroup(defaultGroup ?? getDefaultGroupForCategory(defaultCategory));
    setFormObjectives(
      defaultCategory === 'running'
        ? ['Endurance running', 'Vitesse & VMA']
        : defaultGroup === 'core'
          ? ['Gainage & Posture']
          : defaultGroup === 'cardio'
            ? ['Perte de poids', 'Explosivité']
            : ['Force & Tonus']
    );
    setCustomObjectiveInput('');
    setFormDescription('');
    setFormIntensity('');
    setFormParams(
      defaultCategory === 'running'
        ? {
            repetitions: 8,
            durationSeconds: 30,
            setsOrRounds: 2,
            intraSetPauseSeconds: 30,
            restBetweenRoundsSeconds: 120,
          }
        : DEFAULT_PARAMS
    );
    setFormOpen(true);
  };

  const openEditExercise = (row: DisplayExerciseRow) => {
    setFeedback(null);
    setFormError(null);
    setEditingRow(row);
    setFormName(row.name);
    setFormCategory(row.category);
    setFormGroup(row.group);
    setFormObjectives(row.targetObjectives);
    setCustomObjectiveInput('');
    setFormDescription(row.description);
    setFormIntensity(row.intensityHint ?? '');
    setFormParams(row.defaultParams);
    setFormOpen(true);
  };

  const toggleFormObjective = (obj: string) => {
    setFormObjectives((prev) => {
      const exists = prev.some((o) => o.toLowerCase() === obj.toLowerCase());
      if (exists) {
        return prev.filter((o) => o.toLowerCase() !== obj.toLowerCase());
      }
      if (prev.length >= VALIDATION_LIMITS.EXERCISE_OBJECTIVES_MAX_COUNT) {
        return prev;
      }
      return [...prev, obj];
    });
  };

  const handleAddCustomObjective = () => {
    const clean = customObjectiveInput
      .trim()
      .slice(0, VALIDATION_LIMITS.EXERCISE_OBJECTIVE_MAX);
    if (!clean) return;
    if (
      !formObjectives.some((o) => o.toLowerCase() === clean.toLowerCase()) &&
      formObjectives.length < VALIDATION_LIMITS.EXERCISE_OBJECTIVES_MAX_COUNT
    ) {
      setFormObjectives((prev) => [...prev, clean]);
    }
    setCustomObjectiveInput('');
  };

  const handleSubmitExercise = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFeedback(null);

    const clamped = clampExerciseParams(formParams);
    setFormSaving(true);
    try {
      if (editingRow && editingRow.isStored) {
        await updateExercise(editingRow.id, {
          name: formName,
          category: formCategory,
          group: formGroup,
          targetObjectives: formObjectives,
          description: formDescription,
          defaultParams: clamped,
          intensityHint: formIntensity,
          isPreset: editingRow.isPreset,
        });
        setFeedback({
          type: 'success',
          text: `Exercice « ${formName.trim()} » mis à jour.`,
        });
      } else {
        await createExercise({
          name: formName,
          category: formCategory,
          group: formGroup,
          targetObjectives: formObjectives,
          description: formDescription,
          defaultParams: clamped,
          intensityHint: formIntensity,
          isPreset: Boolean(editingRow && !editingRow.isStored),
          customId:
            editingRow && !editingRow.isStored ? editingRow.id : undefined,
          coachUid,
        });
        setFeedback({
          type: 'success',
          text:
            editingRow && !editingRow.isStored
              ? `Exercice « ${formName.trim()} » personnalisé et enregistré dans votre bibliothèque.`
              : `Nouvel exercice « ${formName.trim()} » ajouté à la bibliothèque.`,
        });
      }
      setFormOpen(false);
      setEditingRow(null);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Impossible d’enregistrer cet exercice.'
      );
    } finally {
      setFormSaving(false);
    }
  };

  const handleDeleteExercise = async (id: string, name: string) => {
    setFeedback(null);
    setDeletingId(id);
    try {
      await deleteExercise(id);
      setConfirmDeleteId(null);
      setFeedback({
        type: 'success',
        text: `Exercice « ${name} » supprimé de la bibliothèque.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de supprimer cet exercice.',
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleSeedStarterCatalog = async () => {
    setFeedback(null);
    setSeeding(true);
    try {
      const added = await seedStarterExercises(coachUid, exercises);
      setFeedback({
        type: 'success',
        text:
          added > 0
            ? `${added} exercice${added > 1 ? 's' : ''} du catalogue de base importé${added > 1 ? 's' : ''} dans la bibliothèque.`
            : 'Tous les exercices de base sont déjà présents dans votre bibliothèque.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’importer le catalogue de base.',
      });
    } finally {
      setSeeding(false);
    }
  };

  const handleOpenProgramWithExercise = (row?: DisplayExerciseRow) => {
    if (row) {
      setProgramInitialExercises([
        {
          exerciseId: row.id,
          name: row.name,
          category: row.category,
          ...clampExerciseParams(row.defaultParams),
          notes: row.intensityHint || '',
        },
      ]);
    } else {
      setProgramInitialExercises([]);
    }
    setProgramModalOpen(true);
  };

  const openRunningBuilder = (
    distance: RunningDistanceKey = '10km',
    editing: TrainingProgram | null = null
  ) => {
    setFeedback(null);
    setRunningInitialDistance(distance);
    setEditingRunningProgram(editing);
    setRunningModalOpen(true);
  };

  const handleConfirmProgramPayment = async (program: TrainingProgram) => {
    setFeedback(null);
    setPayingProgramId(program.id);
    try {
      await payTrainingProgram({
        program,
        method: 'onsite',
        isCoach: true,
      });
      setFeedback({
        type: 'success',
        text: `Paiement de ${formatPriceEuros(program.priceCents)} validé pour ${program.memberName}. La Semaine 1 vient d’être envoyée (les semaines suivantes suivront à la fin de chaque semaine) et le test VMA Jour 1 est ouvert.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de valider le paiement de ce programme.',
      });
    } finally {
      setPayingProgramId(null);
    }
  };

  const handleDeleteTrainingProgram = async (program: TrainingProgram) => {
    setFeedback(null);
    setDeletingProgramId(program.id);
    try {
      await deleteTrainingProgram(program.id, program.memberEmailKey);
      setConfirmDeleteProgramId(null);
      setFeedback({
        type: 'success',
        text: `Programme « ${program.title} » supprimé pour ${program.memberName}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de supprimer ce programme.',
      });
    } finally {
      setDeletingProgramId(null);
    }
  };

  const handleDeleteCustomSession = async (session: MemberScheduleSession) => {
    setFeedback(null);
    setDeletingCustomSessionId(session.id);
    try {
      await deleteMemberScheduleSession(session.id);
      setConfirmDeleteCustomSessionId(null);
      setFeedback({
        type: 'success',
        text: `Séance sur mesure « ${session.title} » supprimée pour ${session.memberName}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de supprimer cette séance sur mesure.',
      });
    } finally {
      setDeletingCustomSessionId(null);
    }
  };

  const coachCustomSessions = useMemo(
    () =>
      memberSchedules.filter(
        (s) =>
          s.createdByRole === 'coach' &&
          !(s.objective ?? '').startsWith('GFN_') &&
          !s.id.startsWith('regstat__') &&
          !s.id.startsWith('ack__') &&
          !s.id.startsWith('move__')
      ),
    [memberSchedules]
  );

  const filteredTrainingPrograms = useMemo(() => {
    const q = programSearch.trim().toLowerCase();
    return trainingPrograms.filter((prog) => {
      if (programStatusFilter !== 'all' && prog.status !== programStatusFilter) {
        return false;
      }
      if (q) {
        const hay = `${prog.memberName} ${prog.memberEmail} ${prog.title} ${prog.distance}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [trainingPrograms, programSearch, programStatusFilter]);

  return (
    <div className="space-y-6">
      {/* Header card */}
      <div className="rounded-[20px] border border-[var(--ios-separator)] bg-white p-5 sm:p-6 dark:bg-[#1C1C1E]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[#007AFF] dark:text-[#0A84FF]">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Bibliothèque d’exercices &amp; Programmes sur mesure</span>
            </div>
            <h2 className="mt-1 ios-title-2 font-bold text-[var(--ios-label)]">
              Exercices de renforcement &amp; running
            </h2>
            <p className="mt-1 ios-subheadline text-[var(--ios-label-secondary)]">
              Paramétrez chaque exercice (répétitions, durée, tours, pause,
              repos), ajoutez vos propres exercices et préparez un programme
              adapté aux objectifs de chaque adhérent.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {libraryTab === 'exercises' && unimportedCount > 0 && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeedStarterCatalog()}
                className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-semibold text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <Sparkles
                  className="h-4 w-4 text-[#007AFF] dark:text-[#0A84FF]"
                  aria-hidden="true"
                />
                <span>
                  {seeding
                    ? 'Import...'
                    : `Catalogue de base (${unimportedCount})`}
                </span>
              </button>
            )}

            {onOpenPersonalTracking && (
              <button
                type="button"
                onClick={onOpenPersonalTracking}
                className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-semibold text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <UserCheck className="h-4 w-4 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                <span>Mon suivi perso</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openCreateExercise('strength')}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-semibold text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Nouvel exercice</span>
            </button>

            <button
              type="button"
              onClick={() => handleOpenProgramWithExercise()}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>Séance sur mesure</span>
            </button>

            <button
              type="button"
              onClick={() => openRunningBuilder('10km', null)}
              className="inline-flex min-h-[44px] sm:min-h-[40px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Footprints className="h-4 w-4" aria-hidden="true" />
              <span>Programme 5–42 km (12 sem.)</span>
            </button>
          </div>
        </div>

        {/* Sub-tab Switcher */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ios-separator)] pt-4">
          <div
            role="tablist"
            aria-label="Sections de la bibliothèque"
            className="inline-flex flex-wrap items-center gap-1 rounded-[12px] bg-[#F2F2F7] p-1 dark:bg-[#2C2C2E]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={libraryTab === 'exercises'}
              onClick={() => setLibraryTab('exercises')}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-[10px] px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                libraryTab === 'exercises'
                  ? 'bg-white text-[var(--ios-label)] shadow-xs dark:bg-[#1C1C1E] dark:text-[#0A84FF]'
                  : 'text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)]'
              }`}
            >
              <Dumbbell className="h-4 w-4" aria-hidden="true" />
              <span>Exercices ({counts.total})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={libraryTab === 'programs'}
              onClick={() => setLibraryTab('programs')}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-[10px] px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                libraryTab === 'programs'
                  ? 'bg-white text-[var(--ios-label)] shadow-xs dark:bg-[#1C1C1E] dark:text-[#0A84FF]'
                  : 'text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)]'
              }`}
            >
              <Footprints className="h-4 w-4" aria-hidden="true" />
              <span>
                Programmes attribués ({trainingPrograms.length + coachCustomSessions.length})
              </span>
            </button>
          </div>

          <p className="text-[12px] font-medium text-[var(--ios-label-secondary)] tabular-nums">
            {libraryTab === 'exercises'
              ? `${counts.strength} renfo · ${counts.running} running · ${counts.mobility} mobilité`
              : `${trainingPrograms.filter((p) => !p.isPaid || p.paymentStatus === 'free').length} offert(s) · ${trainingPrograms.filter((p) => p.isPaid && p.paymentStatus === 'paid').length} réglé(s) · ${trainingPrograms.filter((p) => p.vmaTestStatus === 'completed').length} VMA évaluée(s)`}
          </p>
        </div>

        {libraryTab === 'exercises' && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[14px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 py-2.5 dark:bg-[#2C2C2E]">
              <p className="text-[12px] font-medium text-[var(--ios-label-secondary)]">
                Total bibliothèque
              </p>
              <p className="mt-0.5 text-[20px] font-bold text-[var(--ios-label)] tabular-nums">
                {counts.total}
              </p>
            </div>
            <div className="rounded-[14px] border border-[#FF9500]/25 bg-[#FF9500]/10 px-3.5 py-2.5 dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/12">
              <p className="text-[12px] font-medium text-[#C93400] dark:text-[#FF9F0A]">
                Renforcement musculaire
              </p>
              <p className="mt-0.5 text-[20px] font-bold text-[#C93400] dark:text-[#FF9F0A] tabular-nums">
                {counts.strength}
              </p>
            </div>
            <div className="rounded-[14px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-3.5 py-2.5 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/12">
              <p className="text-[12px] font-medium text-[#007AFF] dark:text-[#0A84FF]">
                Running spécifique
              </p>
              <p className="mt-0.5 text-[20px] font-bold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                {counts.running}
              </p>
            </div>
            <div className="rounded-[14px] border border-[#AF52DE]/25 bg-[#AF52DE]/10 px-3.5 py-2.5 dark:border-[#BF5AF2]/30 dark:bg-[#BF5AF2]/12">
              <p className="text-[12px] font-medium text-[#8944AB] dark:text-[#BF5AF2]">
                Mobilité &amp; Prévention
              </p>
              <p className="mt-0.5 text-[20px] font-bold text-[#8944AB] dark:text-[#BF5AF2] tabular-nums">
                {counts.mobility}
              </p>
            </div>
          </div>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-[14px] border p-3.5 text-[13px] font-medium ${
            feedback.type === 'success'
              ? 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
              : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {libraryTab === 'programs' ? (
        <div className="space-y-6">
          {/* 4 Race Templates Grid */}
          <div className="rounded-[20px] border border-[var(--ios-separator)] bg-white p-5 dark:bg-[#1C1C1E]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ios-separator)] pb-3">
              <div>
                <h3 className="ios-headline font-bold text-[var(--ios-label)]">
                  Modèles spécifiques (5 km, 10 km, 21 km, 42 km)
                </h3>
                <p className="mt-0.5 text-[13px] text-[var(--ios-label-secondary)]">
                  Durée adaptée au niveau (Débutant / Régulier &amp; Expérimenté) · 3 séances/sem. par défaut (paramétrable de 2 à 6) · Test VMA Jour 1.
                </p>
              </div>
              {onOpenCoachPricing && (
                <button
                  type="button"
                  onClick={onOpenCoachPricing}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-3 py-1.5 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <CreditCard className="h-4 w-4" aria-hidden="true" />
                  <span>Configurer mes tarifs</span>
                </button>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {RUNNING_DISTANCE_LIST.map((tpl) => {
                const defaultPhases = getProgramPhases(tpl.key, tpl.regularWeeks);
                const resolvedPriceCents = getCoachRunningProgramPriceCents(
                  myCoachDirectoryEntry?.pricing,
                  tpl.key
                );
                const isCustomCoachPrice = hasCoachCustomRunningPrice(
                  myCoachDirectoryEntry?.pricing,
                  tpl.key
                );
                return (
                  <div
                    key={tpl.key}
                    className="flex flex-col justify-between rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E]"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[20px] font-bold text-[var(--ios-label)] tabular-nums">
                          {tpl.shortLabel}
                        </span>
                        <span className="text-[13px] font-bold text-[#248A3D] dark:text-[#30D158] tabular-nums">
                          {formatPriceEuros(resolvedPriceCents)}
                          {isCustomCoachPrice ? ' · Mon tarif' : ''}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                        {tpl.beginnerWeeks} sem. (débutant) · {tpl.regularWeeks} sem. (régulier / exp.)
                      </p>
                      <p className="mt-0.5 text-[12px] font-medium text-[var(--ios-label-secondary)] tabular-nums">
                        {tpl.defaultSessionsPerWeek} séances/sem. par défaut
                      </p>
                      <p className="mt-2 text-[13px] leading-relaxed text-[var(--ios-label-secondary)]">
                        {tpl.tagline}
                      </p>
                      <div className="mt-3 space-y-1 border-t border-[var(--ios-separator)] pt-2.5">
                        {defaultPhases.map((phase) => (
                          <p
                            key={phase}
                            className="text-[12px] text-[var(--ios-label-secondary)]"
                          >
                            {phase}
                          </p>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openRunningBuilder(tpl.key, null)}
                      className="mt-4 inline-flex min-h-[44px] sm:min-h-[40px] w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] whitespace-nowrap cursor-pointer transition-colors"
                    >
                      <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                      <span>Configurer pour un adhérent</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Assigned Programs List */}
          <div className="rounded-[20px] border border-[var(--ios-separator)] bg-white p-5 dark:bg-[#1C1C1E] space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="ios-headline font-bold text-[var(--ios-label)]">
                  Programmes attribués aux adhérents ({trainingPrograms.length})
                </h3>
                <p className="mt-0.5 text-[13px] text-[var(--ios-label-secondary)]">
                  Suivez le règlement, le test VMA du Jour 1 et la progression du cycle.
                </p>
              </div>

              <div className="flex w-full flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center md:w-auto">
                <div className="relative w-full sm:w-64">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ios-label-tertiary)]"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={programSearch}
                    onChange={(e) => setProgramSearch(e.target.value)}
                    placeholder="Rechercher adhérent, distance..."
                    className="min-h-[44px] sm:min-h-[38px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] pl-9 pr-3 text-[13px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                  />
                </div>
                <select
                  value={programStatusFilter}
                  onChange={(e) =>
                    setProgramStatusFilter(
                      e.target.value as
                        | 'all'
                        | 'awaiting_payment'
                        | 'awaiting_vma'
                        | 'active'
                        | 'completed'
                    )
                  }
                  aria-label="Filtrer par statut de programme"
                  className="min-h-[44px] sm:min-h-[38px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[13px] font-medium text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20 sm:w-auto"
                >
                  <option value="all">Tous les statuts</option>
                  <option value="awaiting_payment">Paiement en attente</option>
                  <option value="awaiting_vma">Test VMA Jour 1 en attente</option>
                  <option value="active">Actifs</option>
                  <option value="completed">Terminés</option>
                </select>
              </div>
            </div>

            {filteredTrainingPrograms.length === 0 ? (
              <div className="rounded-[16px] border border-dashed border-[var(--ios-separator)] p-8 text-center">
                <p className="ios-headline font-bold text-[var(--ios-label)]">
                  {trainingPrograms.length === 0
                    ? 'Aucun programme 5–42 km attribué pour le moment'
                    : 'Aucun programme ne correspond à votre recherche'}
                </p>
                <p className="mt-1 text-[13px] text-[var(--ios-label-secondary)]">
                  Sélectionnez une distance ci-dessus pour préparer un plan personnalisé adapté au niveau.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {filteredTrainingPrograms.map((prog) => {
                  const tpl = RUNNING_DISTANCE_TEMPLATES[prog.distance];
                  const totalSessions = prog.durationWeeks * prog.sessionsPerWeek;
                  const doneCount = prog.completedSessionKeys?.length ?? 0;
                  const pct =
                    totalSessions > 0
                      ? Math.min(100, Math.round((doneCount / totalSessions) * 100))
                      : 0;
                  const targetPace = computeTargetRacePaceSecPerKm(
                    prog.distance,
                    prog.targetTimeSeconds
                  );
                  const zones =
                    prog.vmaTestStatus === 'completed' && prog.vmaKmh > 0
                      ? computeVmaPaceZones(
                          prog.vmaKmh,
                          prog.distance,
                          prog.targetTimeSeconds
                        )
                      : null;
                  const delivery = getProgramDeliveryProgress(prog, nowMs);
                  const predictionReport =
                    prog.vmaTestStatus === 'completed' && prog.vmaKmh > 0
                      ? computeVmaGoalPredictionReport({
                          vmaKmh: prog.vmaKmh,
                          distance: prog.distance,
                          targetTimeSeconds: prog.targetTimeSeconds,
                          durationWeeks: prog.durationWeeks,
                          sessionsPerWeek: prog.sessionsPerWeek,
                          level: prog.level ?? 'regular',
                        })
                      : null;
                  const isPredictionExpanded = Boolean(
                    expandedPredictionProgramIds[prog.id]
                  );

                  return (
                    <div
                      key={prog.id}
                      className="flex flex-col justify-between rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7]/75 p-4 dark:bg-[#2C2C2E]/70"
                    >
                      <div>
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <p className="text-[12px] font-semibold text-[#007AFF] dark:text-[#0A84FF] break-words tabular-nums">
                              {tpl.shortLabel}
                              {prog.level ? ` (${getProgramRunnerLevelLabel(prog.level)})` : ''} ·{' '}
                              {prog.durationWeeks} sem. · {prog.sessionsPerWeek} séances/sem.
                            </p>
                            <h4 className="mt-0.5 ios-headline font-bold text-[var(--ios-label)] truncate">
                              {prog.memberName}
                            </h4>
                            <p className="text-[13px] text-[var(--ios-label-secondary)] truncate">
                              {prog.title} · {prog.memberEmail}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[10px] bg-white px-2.5 py-1.5 sm:block sm:shrink-0 sm:rounded-none sm:bg-transparent sm:p-0 sm:text-right dark:bg-[#1C1C1E] dark:sm:bg-transparent">
                            {(() => {
                              const isFreeProgram = !prog.isPaid || prog.paymentStatus === 'free';
                              const isPaid = prog.paymentStatus === 'paid';
                              return (
                                <p
                                  className={`text-[13px] font-bold tabular-nums leading-snug ${
                                    isFreeProgram || isPaid
                                      ? 'text-[#248A3D] dark:text-[#30D158]'
                                      : 'text-[#C93400] dark:text-[#FF9F0A]'
                                  }`}
                                >
                                  {isFreeProgram
                                    ? 'Offert · Gratuit'
                                    : isPaid
                                      ? `Payé · ${formatPriceEuros(prog.priceCents)}`
                                      : `À régler · ${formatPriceEuros(prog.priceCents)}`}
                                </p>
                              );
                            })()}
                            <p className="sm:mt-0.5 text-[12px] text-[var(--ios-label-secondary)] tabular-nums leading-snug">
                              Démarrage : {formatFrenchDateShort((prog.desiredStartAt ?? prog.startAt).toDate())}
                            </p>
                            {prog.goalAt && (
                              <p className="text-[12px] font-semibold text-[#C93400] dark:text-[#FF9F0A] tabular-nums leading-snug">
                                Jour J : {formatFrenchDateShort(prog.goalAt.toDate())}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Objective + VMA metrics */}
                        <div className="mt-3 grid grid-cols-1 gap-2.5 rounded-[12px] border border-[var(--ios-separator)] bg-white p-3 dark:bg-[#1C1C1E] sm:grid-cols-2">
                          <div>
                            <p className="flex items-center gap-1 text-[11px] font-semibold text-[var(--ios-label-secondary)]">
                              <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                              Objectif chrono
                            </p>
                            <p className="mt-0.5 text-[13px] font-bold text-[var(--ios-label)] tabular-nums">
                              {formatDurationHMS(prog.targetTimeSeconds)} ·{' '}
                              {formatPaceMinPerKm(targetPace)}
                            </p>
                          </div>

                          <div>
                            <p className="flex items-center gap-1 text-[11px] font-semibold text-[var(--ios-label-secondary)]">
                              <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                              Test VMA (Jour 1)
                            </p>
                            <p
                              className={`mt-0.5 text-[13px] font-bold tabular-nums ${
                                zones
                                  ? 'text-[#007AFF] dark:text-[#0A84FF]'
                                  : 'text-[#C93400] dark:text-[#FF9F0A]'
                              }`}
                            >
                              {zones
                                ? `${zones.vmaKmh.toFixed(1)} km/h · Seuil ${formatPaceMinPerKm(zones.seuilSecPerKm)}`
                                : 'En attente du test'}
                            </p>
                            {predictionReport && (
                              <p
                                className={`mt-0.5 text-[12px] font-semibold tabular-nums ${
                                  predictionReport.verdict === 'achievable_now'
                                    ? 'text-[#248A3D] dark:text-[#30D158]'
                                    : predictionReport.verdict === 'achievable_with_plan'
                                      ? 'text-[#007AFF] dark:text-[#0A84FF]'
                                      : predictionReport.verdict === 'ambitious'
                                        ? 'text-[#C93400] dark:text-[#FF9F0A]'
                                        : 'text-[#D70015] dark:text-[#FF453A]'
                                }`}
                              >
                                Prédiction : {formatDurationHMS(predictionReport.projectedEndSeconds)} ·{' '}
                                {predictionReport.verdictShortLabel}
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Progress bar */}
                        <div className="mt-3">
                          <div className="flex items-center justify-between text-[12px] text-[var(--ios-label-secondary)]">
                            <span>Progression du cycle</span>
                            <span className="font-semibold text-[var(--ios-label)] tabular-nums">
                              {doneCount} / {totalSessions} séances ({pct}%)
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5E5EA] dark:bg-[#3A3A3C]">
                            <div
                              className="h-full rounded-full bg-[#34C759] transition-all dark:bg-[#30D158]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>

                        {/* Progressive week-by-week delivery status */}
                        <div className="mt-3 rounded-[12px] border border-[var(--ios-separator)] bg-white p-3 dark:bg-[#1C1C1E]">
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[12px]">
                            <span className="font-semibold text-[var(--ios-label)]">
                              Envoi progressif :{' '}
                              {!delivery.hasAccess
                                ? 'en attente du paiement'
                                : delivery.awaitingVma
                                  ? 'en attente du Test VMA'
                                  : delivery.allWeeksReleased
                                    ? `${delivery.totalWeeks}/${delivery.totalWeeks} sem. envoyées`
                                    : `Sem. ${delivery.unlockedWeeks}/${delivery.totalWeeks} envoyée`}
                            </span>
                            {delivery.hasAccess && delivery.awaitingVma ? (
                              <span className="text-[11px] font-medium text-[#C93400] dark:text-[#FF9F0A] tabular-nums">
                                Sem. 1 dès validation · puis {delivery.autoSendShortLabel}
                              </span>
                            ) : (
                              delivery.hasAccess &&
                              delivery.nextWeekNumber &&
                              delivery.nextUnlockAtMs && (
                                <span className="text-[11px] font-medium text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                                  Sem. {delivery.nextWeekNumber} le{' '}
                                  {formatFrenchDateShort(new Date(delivery.nextUnlockAtMs))} à{' '}
                                  {formatFrenchTime(new Date(delivery.nextUnlockAtMs))}
                                </span>
                              )
                            )}
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1">
                            {delivery.weeks.map((wk) => (
                              <span
                                key={wk.weekNumber}
                                title={
                                  !delivery.hasAccess
                                    ? `Semaine ${wk.weekNumber} : en attente du paiement`
                                    : delivery.awaitingVma
                                      ? wk.weekNumber === 1
                                        ? 'Semaine 1 : envoyée dès validation du Test VMA'
                                        : `Semaine ${wk.weekNumber} : en attente (envoyée le ${delivery.autoSendLabel} après validation du Test VMA)`
                                      : wk.unlocked
                                        ? `Semaine ${wk.weekNumber} envoyée`
                                        : `Semaine ${wk.weekNumber} : envoi auto le ${formatFrenchDateShort(new Date(wk.unlockAtMs))} à ${formatFrenchTime(new Date(wk.unlockAtMs))}`
                                }
                                className={`inline-flex items-center rounded-[6px] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                  wk.unlocked
                                    ? 'bg-[#34C759]/15 text-[#248A3D] dark:bg-[#30D158]/20 dark:text-[#30D158]'
                                    : 'bg-[#E5E5EA] text-[var(--ios-label-secondary)] dark:bg-[#3A3A3C]'
                                }`}
                              >
                                S{wk.weekNumber}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="mt-3.5 flex flex-col gap-2 border-t border-[var(--ios-separator)] pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {prog.isPaid && prog.paymentStatus !== 'paid' && prog.paymentStatus !== 'free' && (
                            <button
                              type="button"
                              disabled={payingProgramId === prog.id}
                              onClick={() => void handleConfirmProgramPayment(prog)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] bg-[#34C759] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#248A3D] dark:bg-[#30D158] dark:text-black dark:hover:bg-[#28CD41] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                            >
                              <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {payingProgramId === prog.id
                                  ? 'Validation...'
                                  : 'Valider paiement'}
                              </span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setVmaTestProgram(prog)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2.5 py-1 text-[12px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                          >
                            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {prog.vmaTestStatus === 'completed'
                                ? 'Modifier VMA'
                                : 'Saisir VMA'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingSessionsProgramTarget({
                                programId: prog.id,
                                sessionKey: `w${Math.max(1, delivery.currentWeekNumber)}-s1`,
                              })
                            }
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[#34C759]/30 bg-[#34C759]/12 px-2.5 py-1 text-[12px] font-semibold text-[#248A3D] hover:bg-[#34C759]/20 dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158] dark:hover:bg-[#30D158]/25 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              Séances &amp; exercices
                              {(prog.sessionOverrides?.length ?? 0) > 0
                                ? ` (${prog.sessionOverrides?.length})`
                                : ''}
                            </span>
                          </button>

                          <button
                            type="button"
                            aria-expanded={isPredictionExpanded}
                            onClick={() =>
                              setExpandedPredictionProgramIds((prev) => ({
                                ...prev,
                                [prog.id]: !prev[prog.id],
                              }))
                            }
                            className={`inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border px-2.5 py-1 text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                              isPredictionExpanded
                                ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                                : predictionReport &&
                                    (predictionReport.verdict === 'ambitious' ||
                                      predictionReport.verdict === 'unrealistic')
                                  ? 'border-[#FF9500]/35 bg-[#FF9500]/12 text-[#C93400] hover:bg-[#FF9500]/20 dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]'
                                  : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C]'
                            }`}
                          >
                            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {isPredictionExpanded
                                ? 'Masquer prédictions'
                                : predictionReport &&
                                    (predictionReport.verdict === 'ambitious' ||
                                      predictionReport.verdict === 'unrealistic')
                                  ? 'Revoir l’objectif'
                                  : 'Prédictions & objectif'}
                            </span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {confirmDeleteProgramId === prog.id ? (
                            <>
                              <button
                                type="button"
                                disabled={deletingProgramId === prog.id}
                                onClick={() => void handleDeleteTrainingProgram(prog)}
                                className="min-h-[36px] rounded-[10px] bg-[#FF3B30] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer"
                              >
                                {deletingProgramId === prog.id
                                  ? 'Suppr...'
                                  : 'Confirmer'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProgramId(null)}
                                className="min-h-[36px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C] cursor-pointer"
                              >
                                Annuler
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openRunningBuilder(prog.distance, prog)
                                }
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Modifier</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteProgramId(prog.id)}
                                aria-label={`Supprimer le programme de ${prog.memberName}`}
                                className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/40 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#1C1C1E] dark:hover:border-[#FF453A]/40 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF453A] cursor-pointer transition-colors"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {isPredictionExpanded && (
                        <div className="mt-3 border-t border-[var(--ios-separator)] pt-3">
                          <VmaRacePredictionChart
                            distance={prog.distance}
                            targetTimeSeconds={prog.targetTimeSeconds}
                            vmaKmh={prog.vmaKmh}
                            durationWeeks={prog.durationWeeks}
                            sessionsPerWeek={prog.sessionsPerWeek}
                            level={prog.level ?? 'regular'}
                            isVmaMeasured={
                              prog.vmaTestStatus === 'completed' && prog.vmaKmh > 0
                            }
                            allowSimulateVma={true}
                            compact={true}
                            canEditTargetTime={prog.status !== 'completed'}
                            onUpdateTargetTime={async (nextSeconds) => {
                              await updateTrainingProgramTargetTime({
                                program: prog,
                                targetTimeSeconds: nextSeconds,
                                isCoach: true,
                              });
                              setFeedback({
                                type: 'success',
                                text: `Objectif chrono de ${prog.memberName} mis à jour : ${formatDurationHMS(nextSeconds)}.`,
                              });
                            }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Assigned Custom Sessions ("Séance sur mesure") */}
          <div className="rounded-[20px] border border-[var(--ios-separator)] bg-white p-5 dark:bg-[#1C1C1E] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="ios-headline font-bold text-[var(--ios-label)]">
                  Séances sur mesure attribuées ({coachCustomSessions.length})
                </h3>
                <p className="mt-0.5 text-[13px] text-[var(--ios-label-secondary)]">
                  Séances personnalisées créées depuis la bibliothèque et visibles dans le planning de chaque adhérent.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleOpenProgramWithExercise()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-3 py-1.5 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 whitespace-nowrap cursor-pointer transition-colors"
              >
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                <span>Nouvelle séance sur mesure</span>
              </button>
            </div>

            {coachCustomSessions.length === 0 ? (
              <div className="rounded-[16px] border border-dashed border-[var(--ios-separator)] p-6 text-center text-[13px] text-[var(--ios-label-secondary)]">
                Aucune séance sur mesure attribuée pour le moment.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {coachCustomSessions.map((sess) => {
                  const isPaid = !sess.isPaid || sess.paymentStatus === 'paid';
                  const isConfirmingDelete =
                    confirmDeleteCustomSessionId === sess.id;
                  const isDeleting = deletingCustomSessionId === sess.id;
                  return (
                    <div
                      key={sess.id}
                      className="flex flex-col justify-between rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7]/75 p-4 dark:bg-[#2C2C2E]/70"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[12px] font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                              {sess.discipline} · {formatFrenchDateShort(sess.startAt.toDate())}
                            </p>
                            <h4 className="mt-0.5 truncate ios-headline font-bold text-[var(--ios-label)]">
                              {sess.title}
                            </h4>
                            <p className="truncate text-[13px] text-[var(--ios-label-secondary)]">
                              {sess.memberName} ({sess.memberEmail})
                            </p>
                          </div>
                          <span
                            className={`shrink-0 text-[12px] font-bold tabular-nums ${
                              isPaid
                                ? 'text-[#248A3D] dark:text-[#30D158]'
                                : 'text-[#C93400] dark:text-[#FF9F0A]'
                            }`}
                          >
                            {sess.isPaid
                              ? isPaid
                                ? `Payé · ${formatPriceEuros(sess.priceCents ?? 900)}`
                                : `À régler · ${formatPriceEuros(sess.priceCents ?? 900)}`
                              : 'Offert · Gratuit'}
                          </span>
                        </div>
                        <p className="mt-2 text-[12px] text-[var(--ios-label-secondary)] tabular-nums">
                          {sess.exercises?.length ?? 0} exercice
                          {(sess.exercises?.length ?? 0) > 1 ? 's' : ''} ·{' '}
                          {sess.durationMinutes} min
                          {sess.objective ? ` · ${sess.objective}` : ''}
                        </p>
                      </div>

                      <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-[var(--ios-separator)] pt-2.5">
                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => void handleDeleteCustomSession(sess)}
                              className="min-h-[36px] rounded-[10px] bg-[#FF3B30] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer"
                            >
                              {isDeleting ? 'Suppr...' : 'Confirmer'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteCustomSessionId(null)}
                              className="min-h-[36px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C] cursor-pointer"
                            >
                              Annuler
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCustomSessionId(sess.id)}
                            aria-label={`Supprimer la séance ${sess.title} de ${sess.memberName}`}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/40 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#1C1C1E] dark:hover:border-[#FF453A]/40 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF453A] cursor-pointer transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Supprimer</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
      {/* Search & Filters */}
      <div className="rounded-[20px] border border-[var(--ios-separator)] bg-white p-4 dark:bg-[#1C1C1E] space-y-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ios-label-tertiary)]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un exercice (ex. Squat, Pompes, Gainage, Burpees, Élastique, VMA...)"
              className="min-h-[44px] sm:min-h-[40px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] pl-9 pr-3 text-[15px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Tous (${counts.total})` },
                {
                  id: 'strength',
                  label: `Renforcement (${counts.strength})`,
                },
                { id: 'running', label: `Running (${counts.running})` },
                { id: 'mobility', label: `Mobilité (${counts.mobility})` },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setCategoryFilter(cat.id);
                  if (
                    cat.id !== 'all' &&
                    groupFilter !== 'all' &&
                    getExerciseGroupMeta(groupFilter).defaultCategory !== cat.id
                  ) {
                    setGroupFilter('all');
                  }
                }}
                className={`min-h-[36px] rounded-[10px] px-3 py-1 text-[13px] font-semibold transition-colors cursor-pointer ${
                  categoryFilter === cat.id
                    ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                    : 'border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E]'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Group Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[var(--ios-separator)]">
          <span className="mr-1 inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--ios-label-secondary)]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Groupe :
          </span>
          <button
            type="button"
            onClick={() => setGroupFilter('all')}
            className={`rounded-[10px] px-2.5 py-1 text-[12px] font-medium cursor-pointer transition-colors ${
              groupFilter === 'all'
                ? 'bg-[var(--ios-label)] font-semibold text-[var(--ios-bg-primary)]'
                : 'text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]'
            }`}
          >
            Tous les groupes ({counts.total})
          </button>
          {EXERCISE_GROUP_ORDER.map((gid) => {
            const gMeta = getExerciseGroupMeta(gid);
            const gCount = counts.byGroup[gid] ?? 0;
            const active = groupFilter === gid;
            return (
              <button
                key={gid}
                type="button"
                onClick={() => {
                  setGroupFilter(gid);
                  if (
                    categoryFilter !== 'all' &&
                    categoryFilter !== gMeta.defaultCategory
                  ) {
                    setCategoryFilter('all');
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-[12px] font-medium cursor-pointer transition-colors ${
                  active
                    ? gMeta.badgeClass + ' font-semibold'
                    : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E]'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${gMeta.dotClass}`}
                  aria-hidden="true"
                />
                <span>
                  {gMeta.numberPrefix}. {gMeta.shortLabel} ({gCount})
                </span>
              </button>
            );
          })}
        </div>

        {/* Objective Filter Bar */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2.5 border-t border-[var(--ios-separator)]">
          <span className="mr-1 inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--ios-label-secondary)]">
            <Target className="h-3.5 w-3.5" aria-hidden="true" />
            Objectif :
          </span>
          <button
            type="button"
            onClick={() => setObjectiveFilter('all')}
            className={`rounded-[10px] px-2.5 py-1 text-[12px] font-medium cursor-pointer transition-colors ${
              objectiveFilter === 'all'
                ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                : 'text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]'
            }`}
          >
            Tous
          </button>
          {allObjectiveOptions.map((obj) => (
            <button
              key={obj}
              type="button"
              onClick={() => setObjectiveFilter(obj)}
              className={`rounded-[10px] px-2.5 py-1 text-[12px] font-medium cursor-pointer transition-colors ${
                objectiveFilter === obj
                  ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                  : 'text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] dark:hover:bg-[#2C2C2E]'
              }`}
            >
              {obj}
            </button>
          ))}
        </div>
      </div>

      {/* Exercise Cards Grouped Sections */}
      {groupedSections.length === 0 ? (
        <div className="rounded-[20px] border border-dashed border-[var(--ios-separator)] bg-white p-8 text-center dark:bg-[#1C1C1E]">
          <p className="ios-headline font-bold text-[var(--ios-label)]">
            Aucun exercice trouvé
          </p>
          <p className="mt-1 text-[13px] text-[var(--ios-label-secondary)]">
            Modifiez les filtres ou créez un nouvel exercice personnalisé.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedSections.map((section) => {
            const isCollapsed = Boolean(collapsedGroups[section.groupId]);
            const meta = section.meta;
            return (
              <div
                key={section.groupId}
                className={`rounded-[20px] border bg-white p-4 sm:p-5 dark:bg-[#1C1C1E] ${meta.sectionBorderClass}`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(section.groupId)}
                    aria-expanded={!isCollapsed}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer group"
                  >
                    <span
                      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border text-[13px] font-bold tabular-nums ${meta.badgeClass}`}
                    >
                      {meta.numberPrefix}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="ios-headline font-bold text-[var(--ios-label)] group-hover:text-[#007AFF] dark:group-hover:text-[#0A84FF] transition-colors">
                          {meta.label}
                        </h3>
                        <span className="rounded-[8px] bg-[#F2F2F7] px-2 py-0.5 text-[12px] font-semibold text-[var(--ios-label-secondary)] tabular-nums dark:bg-[#2C2C2E]">
                          {section.items.length} exercice
                          {section.items.length > 1 ? 's' : ''}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[13px] text-[var(--ios-label-secondary)]">
                        {meta.subtitle}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        openCreateExercise(
                          meta.defaultCategory,
                          section.groupId
                        )
                      }
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1 text-[12px] font-semibold text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ajouter</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleGroupCollapse(section.groupId)}
                      aria-label={
                        isCollapsed
                          ? `Afficher le groupe ${meta.label}`
                          : `Réduire le groupe ${meta.label}`
                      }
                      className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] cursor-pointer transition-colors"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="mt-4 grid grid-cols-1 gap-4 border-t border-[var(--ios-separator)] pt-4 md:grid-cols-2 xl:grid-cols-3">
                    {section.items.map((row) => {
                      const rowGroupMeta = getExerciseGroupMeta(row.group);
                      return (
                        <div
                          key={row.id}
                          className="flex flex-col justify-between rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7]/75 p-4 transition-colors hover:bg-[#F2F2F7] dark:bg-[#2C2C2E]/70 dark:hover:bg-[#2C2C2E]"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2 py-0.5 text-[12px] font-semibold ${rowGroupMeta.badgeClass}`}
                              >
                                {row.category === 'running' ? (
                                  <Footprints
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <Dumbbell
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                )}
                                {rowGroupMeta.label}
                              </span>

                              <span className="text-[11px] font-medium text-[var(--ios-label-secondary)]">
                                {row.isStored ? 'Enregistré' : 'Modèle de base'}
                              </span>
                            </div>

                            <h4 className="mt-2.5 ios-headline font-bold text-[var(--ios-label)]">
                              {row.name}
                            </h4>

                            {row.intensityHint && (
                              <p className="mt-0.5 text-[12px] font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                                {row.intensityHint}
                              </p>
                            )}

                            {row.description && (
                              <p className="mt-2 text-[13px] leading-relaxed text-[var(--ios-label-secondary)]">
                                {row.description}
                              </p>
                            )}

                            {row.targetObjectives.length > 0 && (
                              <p className="mt-2.5 text-[12px] font-medium text-[var(--ios-label-secondary)]">
                                {row.targetObjectives.join(' · ')}
                              </p>
                            )}

                            {/* 5 Configurable Default Parameters Grid */}
                            <div className="mt-3.5 grid grid-cols-5 gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white p-2 text-center dark:bg-[#1C1C1E]">
                              <div>
                                <p className="text-[10px] font-semibold text-[var(--ios-label-secondary)]">
                                  Rép.
                                </p>
                                <p className="text-[13px] font-bold text-[var(--ios-label)] tabular-nums">
                                  {row.defaultParams.repetitions > 0
                                    ? row.defaultParams.repetitions
                                    : '—'}
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] font-semibold text-[var(--ios-label-secondary)]">
                                  Durée
                                </p>
                                <p className="text-[13px] font-bold text-[var(--ios-label)] tabular-nums">
                                  {row.defaultParams.durationSeconds > 0
                                    ? formatSecondsCompact(
                                        row.defaultParams.durationSeconds
                                      )
                                    : '—'}
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] font-semibold text-[var(--ios-label-secondary)]">
                                  Tours
                                </p>
                                <p className="text-[13px] font-bold text-[var(--ios-label)] tabular-nums">
                                  {row.defaultParams.setsOrRounds}
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] font-semibold text-[var(--ios-label-secondary)]">
                                  Pause
                                </p>
                                <p className="text-[13px] font-bold text-[var(--ios-label)] tabular-nums">
                                  {formatSecondsCompact(
                                    row.defaultParams.intraSetPauseSeconds
                                  )}
                                </p>
                              </div>
                              <div>
                                <p className="text-[10px] font-semibold text-[var(--ios-label-secondary)]">
                                  Repos
                                </p>
                                <p className="text-[13px] font-bold text-[var(--ios-label)] tabular-nums">
                                  {formatSecondsCompact(
                                    row.defaultParams.restBetweenRoundsSeconds
                                  )}
                                </p>
                              </div>
                            </div>
                          </div>

                          {/* Card Footer Actions */}
                          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ios-separator)] pt-3">
                            <button
                              type="button"
                              onClick={() => handleOpenProgramWithExercise(row)}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2.5 py-1.5 text-[12px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 cursor-pointer transition-colors"
                            >
                              <CalendarPlus
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>+ Programme</span>
                            </button>

                            <div className="flex items-center gap-1.5">
                              {confirmDeleteId === row.id ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={deletingId === row.id}
                                    onClick={() =>
                                      void handleDeleteExercise(
                                        row.id,
                                        row.name
                                      )
                                    }
                                    className="min-h-[36px] rounded-[10px] bg-[#FF3B30] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer"
                                  >
                                    {deletingId === row.id
                                      ? 'Suppr...'
                                      : 'Confirmer'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="min-h-[36px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C] cursor-pointer"
                                  >
                                    Annuler
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditExercise(row)}
                                    className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] font-medium text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                                  >
                                    <Pencil
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>
                                      {row.isStored
                                        ? 'Modifier'
                                        : 'Personnaliser'}
                                    </span>
                                  </button>
                                  {row.isStored && (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(row.id)}
                                      aria-label={`Supprimer ${row.name}`}
                                      className="inline-flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/40 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#1C1C1E] dark:hover:border-[#FF453A]/40 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF453A] cursor-pointer transition-colors"
                                    >
                                      <Trash2
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    </button>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Add / Edit Exercise Modal */}
      {formOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exercise-form-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
        >
          <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[24px] sm:rounded-[24px] border border-[var(--ios-separator)] bg-white p-5 sm:p-6 shadow-2xl dark:bg-[#1C1C1E]">
            <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />
            <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-separator)] pb-3.5">
              <div>
                <h3
                  id="exercise-form-title"
                  className="ios-title-3 font-bold text-[var(--ios-label)]"
                >
                  {editingRow
                    ? editingRow.isStored
                      ? 'Modifier l’exercice'
                      : 'Personnaliser & enregistrer l’exercice'
                    : 'Ajouter un nouvel exercice'}
                </h3>
                <p className="mt-0.5 text-[13px] text-[var(--ios-label-secondary)]">
                  Définissez la catégorie, le groupe musculaire, les objectifs ciblés et les
                  paramètres par défaut.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFormOpen(false);
                  setEditingRow(null);
                }}
                aria-label="Fermer"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] cursor-pointer transition-colors"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmitExercise} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="ex-name"
                    className="block text-[13px] font-semibold text-[var(--ios-label)]"
                  >
                    Nom de l’exercice *
                  </label>
                  <input
                    id="ex-name"
                    type="text"
                    required
                    minLength={VALIDATION_LIMITS.EXERCISE_NAME_MIN}
                    maxLength={VALIDATION_LIMITS.EXERCISE_NAME_MAX}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ex. Squat bulgare, Fractionné 200m..."
                    className="mt-1 min-h-[44px] sm:min-h-[40px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[15px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="ex-group"
                    className="block text-[13px] font-semibold text-[var(--ios-label)]"
                  >
                    Groupe *
                  </label>
                  <select
                    id="ex-group"
                    value={formGroup}
                    onChange={(e) => {
                      const nextGroup = e.target.value as ExerciseGroup;
                      setFormGroup(nextGroup);
                      setFormCategory(
                        getExerciseGroupMeta(nextGroup).defaultCategory
                      );
                    }}
                    className="mt-1 min-h-[44px] sm:min-h-[40px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[15px] text-[var(--ios-label)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                  >
                    {EXERCISE_GROUP_ORDER.map((gid) => {
                      const gm = getExerciseGroupMeta(gid);
                      return (
                        <option key={gid} value={gid}>
                          {gm.numberPrefix}. {gm.label} ({gm.subtitle})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="ex-category"
                    className="block text-[13px] font-semibold text-[var(--ios-label)]"
                  >
                    Catégorie *
                  </label>
                  <select
                    id="ex-category"
                    value={formCategory}
                    onChange={(e) => {
                      const nextCat = e.target.value as ExerciseCategory;
                      setFormCategory(nextCat);
                      if (nextCat === 'running') {
                        setFormGroup('running');
                      } else if (nextCat === 'mobility') {
                        setFormGroup('mobility');
                      } else if (
                        formGroup === 'running' ||
                        formGroup === 'mobility'
                      ) {
                        setFormGroup('upper_body');
                      }
                    }}
                    className="mt-1 min-h-[44px] sm:min-h-[40px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[15px] text-[var(--ios-label)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                  >
                    <option value="strength">Renforcement musculaire</option>
                    <option value="running">Running spécifique</option>
                    <option value="mobility">Mobilité &amp; Prévention</option>
                  </select>
                </div>
              </div>

              {/* Target Objectives */}
              <div>
                <span className="block text-[13px] font-semibold text-[var(--ios-label)]">
                  Objectifs ciblés (max {VALIDATION_LIMITS.EXERCISE_OBJECTIVES_MAX_COUNT})
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {allObjectiveOptions.map((obj) => {
                    const active = formObjectives.some(
                      (o) => o.toLowerCase() === obj.toLowerCase()
                    );
                    return (
                      <button
                        key={obj}
                        type="button"
                        onClick={() => toggleFormObjective(obj)}
                        className={`rounded-[10px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                          active
                            ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                            : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C]'
                        }`}
                      >
                        {obj}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    maxLength={VALIDATION_LIMITS.EXERCISE_OBJECTIVE_MAX}
                    value={customObjectiveInput}
                    onChange={(e) => setCustomObjectiveInput(e.target.value)}
                    placeholder="Ajouter un objectif personnalisé (ex. Prépa Trail)..."
                    className="min-h-[40px] flex-1 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[13px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomObjective}
                    className="rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[13px] font-semibold text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                  >
                    + Ajouter
                  </button>
                </div>
              </div>

              {/* 5 Default Parameters */}
              <div className="rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3.5 dark:bg-[#2C2C2E]">
                <p className="text-[13px] font-bold text-[var(--ios-label)]">
                  Paramètres par défaut de l’exercice
                </p>
                <p className="mt-0.5 text-[12px] text-[var(--ios-label-secondary)]">
                  Modifiables ensuite exercice par exercice dans chaque
                  programme adhérent.
                </p>

                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
                  <div>
                    <label
                      htmlFor="ex-reps"
                      className="block text-[12px] font-semibold text-[var(--ios-label-secondary)]"
                    >
                      Répétitions
                    </label>
                    <input
                      id="ex-reps"
                      type="number"
                      min={VALIDATION_LIMITS.EXERCISE_REPS_MIN}
                      max={VALIDATION_LIMITS.EXERCISE_REPS_MAX}
                      value={formParams.repetitions}
                      onChange={(e) =>
                        setFormParams((p) => ({
                          ...p,
                          repetitions: Math.round(Number(e.target.value) || 0),
                        }))
                      }
                      className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    />
                    <span className="text-[11px] text-[var(--ios-label-secondary)]">
                      0 si au temps
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="ex-duration"
                      className="block text-[12px] font-semibold text-[var(--ios-label-secondary)]"
                    >
                      Durée (sec)
                    </label>
                    <input
                      id="ex-duration"
                      type="number"
                      min={VALIDATION_LIMITS.EXERCISE_DURATION_MIN}
                      max={VALIDATION_LIMITS.EXERCISE_DURATION_MAX}
                      value={formParams.durationSeconds}
                      onChange={(e) =>
                        setFormParams((p) => ({
                          ...p,
                          durationSeconds: Math.round(
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    />
                    <span className="text-[11px] text-[var(--ios-label-secondary)] tabular-nums">
                      {formParams.durationSeconds > 0
                        ? formatSecondsCompact(formParams.durationSeconds)
                        : '0 si aux rép.'}
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="ex-rounds"
                      className="block text-[12px] font-semibold text-[var(--ios-label-secondary)]"
                    >
                      Nb tours *
                    </label>
                    <input
                      id="ex-rounds"
                      type="number"
                      required
                      min={VALIDATION_LIMITS.EXERCISE_ROUNDS_MIN}
                      max={VALIDATION_LIMITS.EXERCISE_ROUNDS_MAX}
                      value={formParams.setsOrRounds}
                      onChange={(e) =>
                        setFormParams((p) => ({
                          ...p,
                          setsOrRounds: Math.max(
                            1,
                            Math.round(Number(e.target.value) || 1)
                          ),
                        }))
                      }
                      className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ex-pause"
                      className="block text-[12px] font-semibold text-[var(--ios-label-secondary)]"
                    >
                      Pause (sec)
                    </label>
                    <input
                      id="ex-pause"
                      type="number"
                      min={VALIDATION_LIMITS.EXERCISE_PAUSE_MIN}
                      max={VALIDATION_LIMITS.EXERCISE_PAUSE_MAX}
                      value={formParams.intraSetPauseSeconds}
                      onChange={(e) =>
                        setFormParams((p) => ({
                          ...p,
                          intraSetPauseSeconds: Math.round(
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    />
                    <span className="text-[11px] text-[var(--ios-label-secondary)]">
                      Fin de chaque tour
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="ex-rest"
                      className="block text-[12px] font-semibold text-[var(--ios-label-secondary)]"
                    >
                      Repos (sec)
                    </label>
                    <input
                      id="ex-rest"
                      type="number"
                      min={VALIDATION_LIMITS.EXERCISE_REST_MIN}
                      max={VALIDATION_LIMITS.EXERCISE_REST_MAX}
                      value={formParams.restBetweenRoundsSeconds}
                      onChange={(e) =>
                        setFormParams((p) => ({
                          ...p,
                          restBetweenRoundsSeconds: Math.round(
                            Number(e.target.value) || 0
                          ),
                        }))
                      }
                      className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[13px] font-semibold text-[var(--ios-label)] tabular-nums focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                    />
                    <span className="text-[11px] text-[var(--ios-label-secondary)]">
                      Fin des tours
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="ex-intensity"
                  className="block text-[13px] font-semibold text-[var(--ios-label)]"
                >
                  Repère d’intensité / charge / allure (optionnel)
                </label>
                <input
                  id="ex-intensity"
                  type="text"
                  maxLength={VALIDATION_LIMITS.EXERCISE_INTENSITY_MAX}
                  value={formIntensity}
                  onChange={(e) => setFormIntensity(e.target.value)}
                  placeholder="Ex. 95% VMA, Charge modérée, Zone 2..."
                  className="mt-1 min-h-[44px] sm:min-h-[40px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[15px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="ex-desc"
                  className="block text-[13px] font-semibold text-[var(--ios-label)]"
                >
                  Consignes techniques &amp; exécution
                </label>
                <textarea
                  id="ex-desc"
                  rows={3}
                  maxLength={VALIDATION_LIMITS.EXERCISE_DESCRIPTION_MAX}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Placement, rythme, respiration, points de vigilance..."
                  className="mt-1 w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3 text-[15px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                />
              </div>

              {formError && (
                <div className="rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-3 text-[13px] text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-[var(--ios-separator)] pt-3.5">
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setEditingRow(null);
                  }}
                  className="min-h-[44px] sm:min-h-[40px] rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-4 py-1.5 text-[13px] font-semibold text-[var(--ios-label)] hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="min-h-[44px] sm:min-h-[40px] rounded-[12px] bg-[#007AFF] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {formSaving
                    ? 'Enregistrement...'
                    : editingRow && editingRow.isStored
                      ? 'Enregistrer'
                      : 'Ajouter à la bibliothèque'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Program Builder Modal */}
      {programModalOpen && (
        <ProgramBuilderModal
          coachUid={coachUid}
          coachName={coachName}
          coachDirectory={coachDirectory}
          isPrimaryCoach={isPrimaryCoach}
          disciplines={disciplines}
          exercises={exercises}
          memberCandidates={memberCandidates}
          initialExercises={programInitialExercises}
          onClose={() => setProgramModalOpen(false)}
          onSaved={(msg, _targetDate, target) => {
            if (target !== 'calendar') {
              setLibraryTab('programs');
            }
            setFeedback({
              type: 'success',
              text: msg,
            });
          }}
        />
      )}

      {/* Running 12-Week Program Builder Modal */}
      {runningModalOpen && (
        <RunningProgramBuilderModal
          coachUid={coachUid}
          coachName={coachName}
          coachDirectory={coachDirectory}
          isPrimaryCoach={isPrimaryCoach}
          memberCandidates={memberCandidates}
          initialDistance={runningInitialDistance}
          editingProgram={editingRunningProgram}
          onClose={() => {
            setRunningModalOpen(false);
            setEditingRunningProgram(null);
          }}
          onSaved={(msg) => {
            setLibraryTab('programs');
            setFeedback({
              type: 'success',
              text: msg,
            });
          }}
        />
      )}

      {/* Coach Day 1 VMA Entry Modal */}
      {vmaTestProgram && (
        <VmaTestModal
          program={vmaTestProgram}
          isCoach
          nowMs={nowMs}
          onClose={() => setVmaTestProgram(null)}
          onSubmitted={(vma) =>
            setFeedback({
              type: 'success',
              text: `VMA de ${vma.toFixed(1)} km/h enregistrée pour ${vmaTestProgram.memberName}. Les allures des ${vmaTestProgram.durationWeeks || 12} semaines sont calibrées.`,
            })
          }
        />
      )}

      {/* Program Sessions & Exercises Editor Modal */}
      {editingSessionsProgramTarget &&
        (() => {
          const liveProg = trainingPrograms.find(
            (p) => p.id === editingSessionsProgramTarget.programId
          );
          if (!liveProg) return null;
          return (
            <RunningSessionEditorModal
              program={liveProg}
              exercises={exercises}
              memberSchedules={memberSchedules}
              coachUid={coachUid}
              initialSessionKey={editingSessionsProgramTarget.sessionKey}
              onClose={() => setEditingSessionsProgramTarget(null)}
              onSaved={(msg) =>
                setFeedback({
                  type: 'success',
                  text: msg,
                })
              }
            />
          );
        })()}
    </div>
  );
}
