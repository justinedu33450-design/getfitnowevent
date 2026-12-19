import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Timestamp } from 'firebase/firestore';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  CreditCard,
  Footprints,
  Gauge,
  Sparkles,
  Timer,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CoachDirectoryEntry,
  EventPaymentMode,
  ProgramRunnerLevel,
  RunningDistanceKey,
  TrainingProgram,
  VALIDATION_LIMITS,
} from '../types';
import {
  createTrainingProgram,
  updateTrainingProgramConfig,
} from '../services/firestoreService';
import {
  formatFrenchDateLong,
  formatFrenchDateShort,
  formatPriceEuros,
  formatTimeRange,
  toLocalDateInputValue,
} from '../utils/dateAndValidation';
import { formatExerciseParamsSummary } from '../utils/exerciseLibrary';
import {
  getCoachRunningProgramPriceCents,
  hasCoachCustomRunningPrice,
} from '../utils/coachPricingHelpers';
import {
  AUTO_SEND_WEEKDAY_OPTIONS,
  computeIdealProgramStartDate,
  computeTargetRacePaceSecPerKm,
  DEFAULT_AUTO_SEND_DAY,
  DEFAULT_AUTO_SEND_TIME,
  estimateRequiredVmaForTarget,
  formatAutoSendLabel,
  formatDurationHMS,
  formatPaceMinPerKm,
  formatPreferredDaysShort,
  GeneratedProgramSession,
  generateRunningProgramSessions,
  getDefaultPreferredDays,
  getProgramDurationWeeks,
  getProgramPhases,
  getProgramRunnerLevelLabel,
  inferProgramLevelFromDuration,
  mapFitnessLevelToProgramLevel,
  normalizePreferredDays,
  PROGRAM_RUNNER_LEVEL_OPTIONS,
  RUNNING_DISTANCE_LIST,
  RUNNING_DISTANCE_TEMPLATES,
  WEEKDAY_OPTIONS,
} from '../utils/runningProgramGenerator';
import { ProgramMemberCandidate } from './ProgramBuilderModal';
import { VmaRacePredictionChart } from './VmaRacePredictionChart';

interface RunningProgramBuilderModalProps {
  coachUid: string;
  coachName: string;
  coachDirectory: CoachDirectoryEntry[];
  isPrimaryCoach?: boolean;
  memberCandidates: ProgramMemberCandidate[];
  initialMember?: ProgramMemberCandidate | null;
  initialDistance?: RunningDistanceKey;
  editingProgram?: TrainingProgram | null;
  onClose: () => void;
  onSaved?: (message: string, targetDate?: Date) => void;
}

function splitSecondsToHMS(totalSeconds: number): {
  h: number;
  m: number;
  s: number;
} {
  const safe = Math.max(0, Math.round(totalSeconds));
  return {
    h: Math.floor(safe / 3600),
    m: Math.floor((safe % 3600) / 60),
    s: safe % 60,
  };
}

function formatRunningProgramError(err: unknown): string {
  const fallback = 'Impossible d’enregistrer le programme running.';
  if (!(err instanceof Error)) return fallback;
  const raw = err.message.trim();
  if (!raw) return fallback;

  let extracted = raw;
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) extracted = parsed.error;
    } catch {
      extracted = raw;
    }
  }

  const lower = extracted.toLowerCase();
  if (
    lower.includes('permission') ||
    lower.includes('insufficient permissions')
  ) {
    return 'Autorisation refusée par Firestore : vérifiez que vous êtes bien connecté avec votre compte coach vérifié (davidfrosio@hotmail.fr ou coach actif).';
  }

  return extracted;
}

export function RunningProgramBuilderModal({
  coachUid,
  coachName,
  coachDirectory,
  isPrimaryCoach = false,
  memberCandidates,
  initialMember = null,
  initialDistance = '10km',
  editingProgram = null,
  onClose,
  onSaved,
}: RunningProgramBuilderModalProps) {
  const defaultMemberEmail =
    editingProgram?.memberEmail ||
    initialMember?.email ||
    memberCandidates[0]?.email ||
    '';

  const [selectedMemberEmail, setSelectedMemberEmail] =
    useState(defaultMemberEmail);

  useEffect(() => {
    if (
      !editingProgram &&
      !initialMember &&
      !selectedMemberEmail &&
      memberCandidates.length > 0
    ) {
      setSelectedMemberEmail(memberCandidates[0].email);
    }
  }, [editingProgram, initialMember, selectedMemberEmail, memberCandidates]);

  const selectedMember = useMemo(() => {
    const clean = selectedMemberEmail.trim().toLowerCase();
    const fromList = memberCandidates.find(
      (m) => m.email.trim().toLowerCase() === clean
    );
    if (fromList) return fromList;
    if (initialMember && initialMember.email.trim().toLowerCase() === clean) {
      return initialMember;
    }
    if (editingProgram) {
      return {
        email: editingProgram.memberEmail,
        emailKey: editingProgram.memberEmailKey,
        name: editingProgram.memberName,
      };
    }
    return null;
  }, [selectedMemberEmail, memberCandidates, initialMember, editingProgram]);

  const [distance, setDistance] = useState<RunningDistanceKey>(
    editingProgram?.distance ?? initialDistance
  );
  const tpl = RUNNING_DISTANCE_TEMPLATES[distance];

  const [runnerLevel, setRunnerLevel] = useState<ProgramRunnerLevel>(() => {
    if (editingProgram) {
      return (
        editingProgram.level ??
        inferProgramLevelFromDuration(
          editingProgram.distance,
          editingProgram.durationWeeks
        )
      );
    }
    return mapFitnessLevelToProgramLevel(initialMember?.fitnessLevel);
  });
  const [levelTouched, setLevelTouched] = useState(Boolean(editingProgram));
  const [titleTouched, setTitleTouched] = useState(Boolean(editingProgram));

  const durationWeeks = getProgramDurationWeeks(distance, runnerLevel);

  const [title, setTitle] = useState(
    editingProgram?.title || `${tpl.label} · ${durationWeeks} semaines`
  );
  const [sessionsPerWeek, setSessionsPerWeek] = useState<number>(
    editingProgram?.sessionsPerWeek ?? tpl.defaultSessionsPerWeek
  );
  const [preferredDays, setPreferredDays] = useState<number[]>(
    editingProgram?.preferredDays ??
      getDefaultPreferredDays(tpl.defaultSessionsPerWeek)
  );

  // Sync suggested level from selected member's fitness profile when creating (if not overridden)
  useEffect(() => {
    if (editingProgram || levelTouched || !selectedMember?.fitnessLevel) return;
    const mapped = mapFitnessLevelToProgramLevel(selectedMember.fitnessLevel);
    setRunnerLevel(mapped);
    if (!titleTouched) {
      const nextWeeks = getProgramDurationWeeks(distance, mapped);
      setTitle(`${RUNNING_DISTANCE_TEMPLATES[distance].label} · ${nextWeeks} semaines`);
    }
  }, [editingProgram, levelTouched, titleTouched, selectedMember, distance]);

  const initialHMS = splitSecondsToHMS(
    editingProgram?.targetTimeSeconds ?? tpl.defaultTargetTimeSeconds
  );
  const [targetHours, setTargetHours] = useState<number>(initialHMS.h);
  const [targetMinutes, setTargetMinutes] = useState<number>(initialHMS.m);
  const [targetSeconds, setTargetSeconds] = useState<number>(initialHMS.s);

  const [goalDateStr, setGoalDateStr] = useState<string>(() =>
    editingProgram?.goalAt
      ? toLocalDateInputValue(editingProgram.goalAt.toDate())
      : ''
  );
  const [startDateStr, setStartDateStr] = useState<string>(() =>
    editingProgram
      ? toLocalDateInputValue(
          (editingProgram.desiredStartAt ?? editingProgram.startAt).toDate()
        )
      : toLocalDateInputValue(new Date())
  );
  const [startDateTouched, setStartDateTouched] = useState<boolean>(
    Boolean(editingProgram)
  );
  const [autoSendDay, setAutoSendDay] = useState<number>(
    () => editingProgram?.autoSendDay ?? DEFAULT_AUTO_SEND_DAY
  );
  const [autoSendTime, setAutoSendTime] = useState<string>(
    () => editingProgram?.autoSendTime ?? DEFAULT_AUTO_SEND_TIME
  );
  const autoSendLabel = formatAutoSendLabel(autoSendDay, autoSendTime);

  const parsedGoalDate = useMemo(() => {
    if (!goalDateStr) return null;
    const parts = goalDateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
      return null;
    }
    const [gy, gm, gd] = parts;
    const d = new Date(gy, gm - 1, gd, 0, 0, 0, 0);
    return Number.isNaN(d.getTime()) ? null : d;
  }, [goalDateStr]);

  const idealStartInfo = useMemo(() => {
    if (!parsedGoalDate) return null;
    return computeIdealProgramStartDate({
      goalDate: parsedGoalDate,
      durationWeeks,
    });
  }, [parsedGoalDate, durationWeeks]);

  useEffect(() => {
    if (!idealStartInfo || editingProgram || startDateTouched) return;
    setStartDateStr(toLocalDateInputValue(idealStartInfo.recommendedStartDate));
  }, [idealStartInfo, editingProgram, startDateTouched]);

  const [coachRefUid, setCoachRefUid] = useState<string>(
    editingProgram?.coachUid || coachUid
  );
  const selectedCoachEntry = useMemo(
    () => coachDirectory.find((c) => c.uid === coachRefUid) ?? null,
    [coachDirectory, coachRefUid]
  );
  const [priceTouched, setPriceTouched] = useState<boolean>(
    Boolean(editingProgram)
  );

  const [isPaid, setIsPaid] = useState<boolean>(() =>
    editingProgram ? Boolean(editingProgram.isPaid) : true
  );
  const [priceEuros, setPriceEuros] = useState<string>(() => {
    if (editingProgram?.priceCents && editingProgram.priceCents >= 100) {
      return (editingProgram.priceCents / 100).toFixed(2);
    }
    const initialCoach = coachDirectory.find(
      (c) => c.uid === (editingProgram?.coachUid || coachUid)
    );
    const resolved = getCoachRunningProgramPriceCents(
      initialCoach?.pricing,
      editingProgram?.distance ?? initialDistance
    );
    return (resolved / 100).toFixed(2);
  });
  const [paymentMode, setPaymentMode] = useState<EventPaymentMode>(
    editingProgram?.paymentMode ?? 'both'
  );
  const [markPaid, setMarkPaid] = useState<boolean>(false);

  const [notes, setNotes] = useState<string>(editingProgram?.notes || '');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const targetTotalSeconds =
    Math.max(0, targetHours) * 3600 +
    Math.max(0, targetMinutes) * 60 +
    Math.max(0, targetSeconds);

  const targetPaceSecPerKm = useMemo(
    () =>
      computeTargetRacePaceSecPerKm(
        distance,
        Math.max(
          VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MIN_SEC,
          targetTotalSeconds
        )
      ),
    [distance, targetTotalSeconds]
  );

  const phasesPreview = useMemo(
    () => getProgramPhases(distance, durationWeeks),
    [distance, durationWeeks]
  );

  const [isStructureExpanded, setIsStructureExpanded] = useState(true);
  const [showBuilderVmaChart, setShowBuilderVmaChart] = useState(
    Boolean(editingProgram?.vmaTestStatus === 'completed' && editingProgram.vmaKmh > 0)
  );
  const [expandedPreviewWeeks, setExpandedPreviewWeeks] = useState<
    Record<number, boolean>
  >({ 0: true, 1: true });

  const previewStartDate = useMemo(() => {
    if (startDateStr) {
      const parts = startDateStr.split('-').map(Number);
      if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
        const parsed = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
        if (!Number.isNaN(parsed.getTime())) {
          return parsed;
        }
      }
    }
    return new Date();
  }, [startDateStr]);

  const previewWeeks = useMemo(() => {
    const startTs = Timestamp.fromDate(previewStartDate);
    const previewProgram: TrainingProgram = {
      id: editingProgram?.id ?? 'preview-program',
      memberEmail:
        editingProgram?.memberEmail ||
        selectedMember?.email ||
        selectedMemberEmail ||
        'adherent@exemple.fr',
      memberEmailKey:
        editingProgram?.memberEmailKey ||
        selectedMember?.emailKey ||
        'preview',
      memberName:
        editingProgram?.memberName || selectedMember?.name || 'Adhérent',
      title: title || `${tpl.label} · ${durationWeeks} semaines`,
      distance,
      level: runnerLevel,
      durationWeeks,
      sessionsPerWeek,
      preferredDays: normalizePreferredDays(preferredDays, sessionsPerWeek),
      targetTimeSeconds: Math.max(
        VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MIN_SEC,
        targetTotalSeconds
      ),
      startAt: startTs,
      desiredStartAt: startTs,
      ...(parsedGoalDate ? { goalAt: Timestamp.fromDate(parsedGoalDate) } : {}),
      autoSendDay,
      autoSendTime,
      vmaTestStatus: editingProgram?.vmaTestStatus ?? 'pending',
      vmaKmh: editingProgram?.vmaKmh ?? 0,
      vmaTestDistanceMeters: editingProgram?.vmaTestDistanceMeters ?? 0,
      vmaTestDurationSeconds: editingProgram?.vmaTestDurationSeconds ?? 360,
      vmaTestedAt: editingProgram?.vmaTestedAt ?? null,
      completedSessionKeys: editingProgram?.completedSessionKeys ?? [],
      sessionOverrides: editingProgram?.sessionOverrides ?? [],
      notes,
      coachUid: isPrimaryCoach
        ? (coachRefUid || coachUid).trim()
        : editingProgram?.coachUid || coachUid,
      coachName: selectedCoachEntry?.displayName || coachName || 'Coach',
      isPaid,
      priceCents: editingProgram?.priceCents ?? 0,
      currency: 'EUR',
      paymentMode,
      paymentStatus: isPaid
        ? editingProgram?.paymentStatus ?? 'pending'
        : 'free',
      paymentMethod: editingProgram?.paymentMethod ?? (isPaid ? 'onsite' : 'free'),
      paymentReference: editingProgram?.paymentReference ?? '',
      cardBrand: editingProgram?.cardBrand ?? '',
      cardLast4: editingProgram?.cardLast4 ?? '',
      paidAt: editingProgram?.paidAt ?? null,
      status: editingProgram?.status ?? 'active',
      createdByUid: editingProgram?.createdByUid ?? coachUid,
      createdAt: editingProgram?.createdAt ?? startTs,
      updatedAt: editingProgram?.updatedAt ?? startTs,
    };

    const generated = generateRunningProgramSessions(previewProgram);
    const map = new Map<number, GeneratedProgramSession[]>();
    for (const sess of generated) {
      const list = map.get(sess.weekNumber) ?? [];
      list.push(sess);
      map.set(sess.weekNumber, list);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [
    editingProgram,
    selectedMember,
    selectedMemberEmail,
    title,
    tpl.label,
    durationWeeks,
    distance,
    runnerLevel,
    sessionsPerWeek,
    preferredDays,
    targetTotalSeconds,
    previewStartDate,
    parsedGoalDate,
    autoSendDay,
    autoSendTime,
    notes,
    isPrimaryCoach,
    coachRefUid,
    coachUid,
    selectedCoachEntry,
    coachName,
    isPaid,
    paymentMode,
  ]);

  const allPreviewWeeksExpanded =
    previewWeeks.length > 0 &&
    previewWeeks.every(([wk]) => Boolean(expandedPreviewWeeks[wk]));

  const togglePreviewWeek = (weekNum: number) => {
    setExpandedPreviewWeeks((prev) => ({
      ...prev,
      [weekNum]: !prev[weekNum],
    }));
  };

  const toggleAllPreviewWeeks = () => {
    if (allPreviewWeeksExpanded) {
      setExpandedPreviewWeeks({});
      return;
    }
    const next: Record<number, boolean> = {};
    for (const [wk] of previewWeeks) {
      next[wk] = true;
    }
    setExpandedPreviewWeeks(next);
  };

  const handleDistanceChange = (nextDist: RunningDistanceKey) => {
    if (editingProgram) return;
    setDistance(nextDist);
    const nextTpl = RUNNING_DISTANCE_TEMPLATES[nextDist];
    const nextWeeks = getProgramDurationWeeks(nextDist, runnerLevel);
    if (!titleTouched) {
      setTitle(`${nextTpl.label} · ${nextWeeks} semaines`);
    }
    setSessionsPerWeek(nextTpl.defaultSessionsPerWeek);
    setPreferredDays(getDefaultPreferredDays(nextTpl.defaultSessionsPerWeek));
    const hms = splitSecondsToHMS(nextTpl.defaultTargetTimeSeconds);
    setTargetHours(hms.h);
    setTargetMinutes(hms.m);
    setTargetSeconds(hms.s);
    if (!priceTouched) {
      const nextPriceCents = getCoachRunningProgramPriceCents(
        selectedCoachEntry?.pricing,
        nextDist
      );
      setPriceEuros((nextPriceCents / 100).toFixed(2));
    }
  };

  const handleCoachChange = (nextCoachUid: string) => {
    setCoachRefUid(nextCoachUid);
    if (!editingProgram && !priceTouched) {
      const nextCoach = coachDirectory.find((c) => c.uid === nextCoachUid);
      const nextPriceCents = getCoachRunningProgramPriceCents(
        nextCoach?.pricing,
        distance
      );
      setPriceEuros((nextPriceCents / 100).toFixed(2));
    }
  };

  const handleLevelChange = (nextLevel: ProgramRunnerLevel) => {
    setRunnerLevel(nextLevel);
    setLevelTouched(true);
    if (!titleTouched) {
      const nextWeeks = getProgramDurationWeeks(distance, nextLevel);
      setTitle(`${tpl.label} · ${nextWeeks} semaines`);
    }
  };

  const handleSessionsPerWeekChange = (count: number) => {
    const clamped = Math.min(
      VALIDATION_LIMITS.PROGRAM_SESSIONS_PER_WEEK_MAX,
      Math.max(VALIDATION_LIMITS.PROGRAM_SESSIONS_PER_WEEK_MIN, count)
    );
    setSessionsPerWeek(clamped);
    setPreferredDays((prev) => normalizePreferredDays(prev, clamped));
  };

  const togglePreferredDay = (day: number) => {
    setPreferredDays((prev) => {
      const exists = prev.includes(day);
      if (exists) {
        if (prev.length <= 1) return prev;
        return prev.filter((d) => d !== day);
      }
      if (prev.length >= sessionsPerWeek) {
        return [...prev.slice(1), day].sort((a, b) => a - b);
      }
      return [...prev, day].sort((a, b) => a - b);
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const targetEmail =
      editingProgram?.memberEmail ||
      selectedMember?.email ||
      selectedMemberEmail;
    const targetName =
      editingProgram?.memberName ||
      selectedMember?.name ||
      targetEmail.split('@')[0] ||
      'Adhérent';

    if (!targetEmail || !VALIDATION_LIMITS.EMAIL_REGEX.test(targetEmail.trim())) {
      setError('Veuillez sélectionner un adhérent valide.');
      return;
    }

    if (
      targetTotalSeconds < VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MIN_SEC ||
      targetTotalSeconds > VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MAX_SEC
    ) {
      setError(
        'Veuillez saisir un objectif chronométrique réaliste (entre 10 min et 10h).'
      );
      return;
    }

    let priceCents = 0;
    if (isPaid) {
      const parsedPrice = Number(priceEuros.replace(',', '.'));
      if (!Number.isFinite(parsedPrice) || parsedPrice < 1) {
        setError(
          'Pour un programme payant, saisissez un tarif d’au moins 1,00 € (ou sélectionnez « Offert / gratuit »).'
        );
        return;
      }
      priceCents = Math.min(
        VALIDATION_LIMITS.PROGRAM_PRICE_MAX_CENTS,
        Math.round(parsedPrice * 100)
      );
    }

    if (!startDateStr) {
      setError('Veuillez sélectionner la date de démarrage souhaitée du programme.');
      return;
    }

    const [y, m, d] = startDateStr.split('-').map(Number);
    // Start of Day 1 (00:00 local) so Day 1 VMA test is immediately unlocked on Day 1
    const startDate = new Date(y, m - 1, d, 0, 0, 0, 0);
    if (Number.isNaN(startDate.getTime())) {
      setError('Date de début invalide.');
      return;
    }

    if (goalDateStr) {
      if (!parsedGoalDate) {
        setError('Date de l’objectif invalide.');
        return;
      }
      if (parsedGoalDate.getTime() < startDate.getTime()) {
        setError(
          'La date de l’objectif doit être postérieure ou égale à la date de démarrage du programme.'
        );
        return;
      }
    }

    const normalizedDays = normalizePreferredDays(
      preferredDays,
      sessionsPerWeek
    );
    const effectiveCoachUid = isPrimaryCoach
      ? (coachRefUid || coachUid).trim()
      : editingProgram?.coachUid || coachUid;
    const selectedCoach = coachDirectory.find((c) => c.uid === effectiveCoachUid);
    const resolvedCoachUid = effectiveCoachUid;
    const resolvedCoachName =
      selectedCoach?.displayName || coachName || 'Coach';

    setSaving(true);
    try {
      if (editingProgram) {
        await updateTrainingProgramConfig(editingProgram.id, {
          title,
          distance,
          level: runnerLevel,
          sessionsPerWeek,
          preferredDays: normalizedDays,
          targetTimeSeconds: targetTotalSeconds,
          startDate,
          goalDate: parsedGoalDate,
          autoSendDay,
          autoSendTime,
          notes,
          coachUid: resolvedCoachUid,
          coachName: resolvedCoachName,
          isPaid,
          priceCents,
          paymentMode,
          existingProgram: editingProgram,
        });
        onSaved?.(
          `Programme « ${title} » (${durationWeeks} semaines) mis à jour pour ${targetName}.`,
          startDate
        );
      } else {
        await createTrainingProgram({
          memberEmail: targetEmail,
          memberName: targetName,
          title,
          distance,
          level: runnerLevel,
          sessionsPerWeek,
          preferredDays: normalizedDays,
          targetTimeSeconds: targetTotalSeconds,
          startDate,
          goalDate: parsedGoalDate,
          autoSendDay,
          autoSendTime,
          notes,
          coachUid: resolvedCoachUid,
          coachName: resolvedCoachName,
          isPaid,
          priceCents,
          paymentMode,
          markPaid: isPaid ? markPaid : false,
          createdByUid: coachUid,
        });
        onSaved?.(
          `Programme ${tpl.shortLabel} sur ${durationWeeks} semaines (${getProgramRunnerLevelLabel(runnerLevel)} · ${isPaid ? formatPriceEuros(priceCents) : 'Offert / gratuit'}) envoyé à ${targetName}. Une notification a été transmise à l’adhérent.`,
          startDate
        );
      }
      onClose();
    } catch (err) {
      setError(formatRunningProgramError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="running-program-builder-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-md sm:items-center sm:p-5 dark:bg-black/70"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[24px] border border-[var(--ios-separator)] bg-white shadow-2xl sm:rounded-[24px] dark:bg-[#1C1C1E]"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-9 shrink-0 rounded-full bg-black/15 sm:hidden dark:bg-white/20"
        />
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-separator)] bg-white/90 px-5 py-4 backdrop-blur-md dark:bg-[#1C1C1E]/90">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/18 dark:text-[#0A84FF]">
              <Footprints className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="running-program-builder-title"
                className="ios-title-3 font-bold text-[var(--ios-label)]"
              >
                {editingProgram
                  ? `Modifier le programme ${tpl.shortLabel} (${durationWeeks} sem.)`
                  : `Créer un programme running (${durationWeeks} semaines)`}
              </h2>
              <p className="mt-0.5 text-[13px] text-[var(--ios-label-secondary)]">
                Plan spécifique 5 km, 10 km, 21 km ou 42 km · Durée adaptée au niveau · Test VMA effectuable n’importe quel jour
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F2F2F7] text-[var(--ios-label-secondary)] transition-colors hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Distance selector (5km, 10km, 21km, 42km) */}
            <div>
              <span className="block text-[13px] font-semibold text-[var(--ios-label)]">
                Distance cible *
              </span>
              <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {RUNNING_DISTANCE_LIST.map((item) => {
                  const active = distance === item.key;
                  const itemWeeks = getProgramDurationWeeks(item.key, runnerLevel);
                  return (
                    <button
                      key={item.key}
                      type="button"
                      disabled={Boolean(editingProgram)}
                      onClick={() => handleDistanceChange(item.key)}
                      className={`rounded-[14px] border p-3 text-left transition-colors ${
                        editingProgram ? 'opacity-80 cursor-default' : 'cursor-pointer'
                      } ${
                        active
                          ? 'border-[#007AFF] bg-[#007AFF]/10 text-[var(--ios-label)] dark:border-[#0A84FF] dark:bg-[#0A84FF]/15'
                          : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E]'
                      }`}
                    >
                      <p className={`text-[16px] font-bold tabular-nums ${active ? 'text-[#007AFF] dark:text-[#0A84FF]' : 'text-[var(--ios-label)]'}`}>
                        {item.shortLabel}
                      </p>
                      <p className="mt-0.5 text-[12px] tabular-nums text-[var(--ios-label-secondary)]">
                        {itemWeeks} sem. · {formatPriceEuros(item.defaultPriceCents)}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Runner level selector (Débutant / Régulier / Expérimenté) */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="block text-[13px] font-semibold text-[var(--ios-label)]">
                  Niveau du coureur (adapte la durée du cycle) *
                </span>
                <span className="text-[13px] font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                  Durée retenue : {durationWeeks} semaines
                </span>
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                {PROGRAM_RUNNER_LEVEL_OPTIONS.map((opt) => {
                  const active = runnerLevel === opt.value;
                  const optWeeks = getProgramDurationWeeks(distance, opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleLevelChange(opt.value)}
                      className={`rounded-[14px] border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#007AFF] bg-[#007AFF]/10 text-[var(--ios-label)] dark:border-[#0A84FF] dark:bg-[#0A84FF]/15'
                          : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-[var(--ios-label)]">{opt.label}</span>
                        <span className="text-[12px] font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                          {optWeeks} sem.
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-[var(--ios-label-secondary)]">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Member & Title */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="rp-member"
                    className="block text-[13px] font-semibold text-[var(--ios-label)]"
                  >
                    Adhérent destinataire *
                  </label>
                  {!editingProgram &&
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
                          onClick={() => setSelectedMemberEmail(selfCandidate.email)}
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
                {editingProgram || initialMember ? (
                  <div className="mt-1 flex min-h-[44px] items-center gap-2 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[15px] font-semibold text-[var(--ios-label)] dark:bg-[#2C2C2E]">
                    <UserCheck
                      className="h-4 w-4 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      {selectedMember?.name || selectedMemberEmail}
                    </span>
                  </div>
                ) : memberCandidates.length > 0 ? (
                  <select
                    id="rp-member"
                    required
                    value={selectedMemberEmail}
                    onChange={(e) => setSelectedMemberEmail(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[15px] text-[var(--ios-label)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                  >
                    <option value="">Sélectionner un adhérent...</option>
                    {memberCandidates.map((m) => (
                      <option key={m.emailKey} value={m.email}>
                        {m.name} ({m.email})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="mt-1 space-y-1">
                    <input
                      id="rp-member"
                      type="email"
                      required
                      value={selectedMemberEmail}
                      onChange={(e) => setSelectedMemberEmail(e.target.value)}
                      placeholder="email.adherent@exemple.fr"
                      className="min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[15px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                    />
                    <p className="text-[12px] text-[#C93400] dark:text-[#FF9F0A]">
                      Aucun adhérent répertorié pour l’instant : saisissez directement son email ou ajoutez-le dans Adhérents.
                    </p>
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="rp-title"
                  className="block text-[13px] font-semibold text-[var(--ios-label)]"
                >
                  Intitulé du programme *
                </label>
                <input
                  id="rp-title"
                  type="text"
                  required
                  minLength={VALIDATION_LIMITS.TITLE_MIN}
                  maxLength={VALIDATION_LIMITS.TITLE_MAX}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setTitleTouched(true);
                  }}
                  className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[15px] text-[var(--ios-label)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                />
              </div>
            </div>

            {/* Objectif temps + Date de l'objectif + Démarrage souhaité & Date idéale */}
            <div className="grid grid-cols-1 gap-4 rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E] sm:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ios-label)]">
                    <Timer className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                    Objectif temps de l’adhérent ({tpl.shortLabel}) *
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <div>
                      <label
                        htmlFor="rp-hours"
                        className="block text-[11px] font-semibold text-[var(--ios-label-secondary)]"
                      >
                        Heures
                      </label>
                      <input
                        id="rp-hours"
                        type="number"
                        min={0}
                        max={9}
                        value={targetHours}
                        onChange={(e) =>
                          setTargetHours(Math.max(0, Math.min(9, Math.round(Number(e.target.value) || 0))))
                        }
                        className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[15px] font-bold tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rp-mins"
                        className="block text-[11px] font-semibold text-[var(--ios-label-secondary)]"
                      >
                        Minutes
                      </label>
                      <input
                        id="rp-mins"
                        type="number"
                        min={0}
                        max={59}
                        value={targetMinutes}
                        onChange={(e) =>
                          setTargetMinutes(Math.max(0, Math.min(59, Math.round(Number(e.target.value) || 0))))
                        }
                        className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[15px] font-bold tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="rp-secs"
                        className="block text-[11px] font-semibold text-[var(--ios-label-secondary)]"
                      >
                        Sec.
                      </label>
                      <input
                        id="rp-secs"
                        type="number"
                        min={0}
                        max={59}
                        value={targetSeconds}
                        onChange={(e) =>
                          setTargetSeconds(Math.max(0, Math.min(59, Math.round(Number(e.target.value) || 0))))
                        }
                        className="mt-1 min-h-[40px] w-full rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-[15px] font-bold tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                      />
                    </div>
                  </div>
                  <p className="mt-2 text-[13px] font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                    Objectif : {formatDurationHMS(targetTotalSeconds)} · Allure cible :{' '}
                    {formatPaceMinPerKm(targetPaceSecPerKm)}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] text-[var(--ios-label-secondary)] tabular-nums">
                      VMA conseillée : ~
                      {estimateRequiredVmaForTarget(
                        distance,
                        Math.max(
                          VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MIN_SEC,
                          targetTotalSeconds
                        )
                      ).toFixed(1)}{' '}
                      km/h
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowBuilderVmaChart((prev) => !prev)}
                      aria-expanded={showBuilderVmaChart}
                      className="inline-flex items-center gap-1 rounded-[9px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] font-semibold text-[var(--ios-label)] transition-colors hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C] cursor-pointer"
                    >
                      <Gauge className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                      <span>
                        {showBuilderVmaChart
                          ? 'Masquer graphique VMA'
                          : 'Simuler prédictions VMA'}
                      </span>
                    </button>
                  </div>
                  {showBuilderVmaChart && (
                    <div className="mt-2.5">
                      <VmaRacePredictionChart
                        distance={distance}
                        targetTimeSeconds={Math.max(
                          VALIDATION_LIMITS.PROGRAM_TARGET_TIME_MIN_SEC,
                          targetTotalSeconds
                        )}
                        vmaKmh={
                          editingProgram?.vmaTestStatus === 'completed'
                            ? editingProgram.vmaKmh
                            : 0
                        }
                        durationWeeks={durationWeeks}
                        sessionsPerWeek={sessionsPerWeek}
                        level={runnerLevel}
                        isVmaMeasured={Boolean(
                          editingProgram?.vmaTestStatus === 'completed' &&
                            editingProgram.vmaKmh > 0
                        )}
                        allowSimulateVma={true}
                        compact={true}
                        canEditTargetTime={true}
                        targetSaveLabel="Appliquer à l’objectif"
                        onUpdateTargetTime={(nextSeconds) => {
                          const h = Math.floor(nextSeconds / 3600);
                          const m = Math.floor((nextSeconds % 3600) / 60);
                          const s = nextSeconds % 60;
                          setTargetHours(h);
                          setTargetMinutes(m);
                          setTargetSeconds(s);
                        }}
                      />
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="rp-goal-date"
                      className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ios-label)]"
                    >
                      <Calendar className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                      Date de l’objectif (course / échéance)
                    </label>
                    {goalDateStr && (
                      <button
                        type="button"
                        onClick={() => setGoalDateStr('')}
                        className="text-[12px] font-semibold text-[#007AFF] hover:underline dark:text-[#0A84FF] cursor-pointer"
                      >
                        Effacer
                      </button>
                    )}
                  </div>
                  <input
                    id="rp-goal-date"
                    type="date"
                    value={goalDateStr}
                    onChange={(e) => setGoalDateStr(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                  />
                  <p className="mt-1.5 text-[12px] text-[var(--ios-label-secondary)]">
                    Calcule la date idéale de début et adapte automatiquement la dernière semaine (affûtage avant course et séance Jour J calée sur cette date).
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="rp-start-date"
                    className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ios-label)]"
                  >
                    <Gauge className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                    Démarrage souhaité du programme *
                  </label>
                  <input
                    id="rp-start-date"
                    type="date"
                    required
                    value={startDateStr}
                    onChange={(e) => {
                      setStartDateTouched(true);
                      setStartDateStr(e.target.value);
                    }}
                    className="mt-2 min-h-[42px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                  />
                </div>

                {idealStartInfo && parsedGoalDate ? (
                  (() => {
                    const idealIso = toLocalDateInputValue(idealStartInfo.idealStartDate);
                    const recommendedIso = toLocalDateInputValue(
                      idealStartInfo.recommendedStartDate
                    );
                    const isMatchingRecommended = startDateStr === recommendedIso;

                    if (idealStartInfo.isIdealDatePast) {
                      return (
                        <div className="rounded-[12px] border border-[#FF9500]/35 bg-[#FF9500]/12 p-3 text-[12px] dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15">
                          <div className="flex items-start gap-2">
                            <AlertTriangle
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#C93400] dark:text-[#FF9F0A]"
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="font-bold text-[var(--ios-label)]">
                                Date idéale dépassée :{' '}
                                <span className="capitalize text-[#C93400] dark:text-[#FF9F0A]">
                                  {formatFrenchDateLong(idealStartInfo.idealStartDate)}
                                </span>
                              </p>
                              <p className="text-[12px] leading-relaxed text-[var(--ios-label-secondary)] tabular-nums">
                                Pour un programme {tpl.shortLabel} sur {durationWeeks} sem. avant le{' '}
                                {formatFrenchDateShort(parsedGoalDate)}, il reste {idealStartInfo.weeksUntilGoal} sem. : un démarrage dès aujourd’hui ({formatFrenchDateShort(idealStartInfo.recommendedStartDate)}) est recommandé.
                              </p>
                              {!isMatchingRecommended && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setStartDateStr(recommendedIso);
                                    setStartDateTouched(false);
                                  }}
                                  className="mt-1 inline-flex items-center gap-1 rounded-[9px] bg-[#FF9500] px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#E08600] dark:bg-[#FF9F0A] dark:text-black cursor-pointer"
                                >
                                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Démarrer aujourd’hui</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div className="rounded-[12px] border border-[#34C759]/30 bg-[#34C759]/10 p-3 text-[12px] dark:border-[#30D158]/30 dark:bg-[#30D158]/15">
                        <div className="flex items-start gap-2">
                          <Sparkles
                            className="mt-0.5 h-4 w-4 shrink-0 text-[#248A3D] dark:text-[#30D158]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <p className="font-bold text-[var(--ios-label)]">
                              Date idéale de démarrage :{' '}
                              <span className="capitalize text-[#248A3D] dark:text-[#30D158]">
                                {formatFrenchDateLong(idealStartInfo.idealStartDate)}
                              </span>
                            </p>
                            <p className="text-[12px] leading-relaxed text-[var(--ios-label-secondary)] tabular-nums">
                              Calculée pour {tpl.shortLabel} ({getProgramRunnerLevelLabel(runnerLevel)}, {durationWeeks} sem.) avant l’objectif du{' '}
                              {formatFrenchDateShort(parsedGoalDate)}.
                            </p>
                            {startDateStr === idealIso ? (
                              <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#248A3D] dark:text-[#30D158]">
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Date idéale sélectionnée
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setStartDateStr(idealIso);
                                  setStartDateTouched(false);
                                }}
                                className="mt-1 inline-flex items-center gap-1 rounded-[9px] bg-[#007AFF] px-2.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] cursor-pointer"
                              >
                                <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Appliquer la date idéale</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="rounded-[12px] border border-dashed border-[var(--ios-separator)] bg-white px-3 py-2.5 text-[12px] leading-relaxed text-[var(--ios-label-secondary)] dark:bg-[#1C1C1E]">
                    <span className="font-semibold text-[var(--ios-label)]">
                      Date idéale de démarrage :
                    </span>{' '}
                    renseignez la date de l’objectif à gauche pour afficher automatiquement le jour idéal de début ({tpl.shortLabel} · {durationWeeks} sem.).
                  </div>
                )}

                <p className="text-[12px] leading-relaxed text-[var(--ios-label-secondary)]">
                  Tant que le Test VMA n’est pas validé, l’envoi du programme reste en attente. Dès validation du test, la Semaine 1 est envoyée immédiatement sur les jours choisis ({formatPreferredDaysShort(preferredDays, sessionsPerWeek)}), puis les semaines suivantes chaque {autoSendLabel}.
                </p>
              </div>
            </div>

            {/* Automatic Weekly Send Schedule (default: Sunday 18:00) */}
            <div className="rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--ios-label)]">
                  <Clock className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                  Envoi automatique des semaines suivantes (Sem. 2 à {durationWeeks})
                </span>
                <span className="text-[12px] font-semibold tabular-nums text-[#007AFF] dark:text-[#0A84FF]">
                  Chaque {autoSendLabel}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="rp-autosend-day"
                    className="block text-[13px] font-semibold text-[var(--ios-label)]"
                  >
                    Jour d’envoi hebdomadaire
                  </label>
                  <select
                    id="rp-autosend-day"
                    value={autoSendDay}
                    onChange={(e) => setAutoSendDay(Number(e.target.value))}
                    className="mt-1 min-h-[42px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                  >
                    {AUTO_SEND_WEEKDAY_OPTIONS.map((opt) => (
                      <option key={opt.day} value={opt.day}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="rp-autosend-time"
                    className="block text-[13px] font-semibold text-[var(--ios-label)]"
                  >
                    Heure d’envoi (18h00 par défaut)
                  </label>
                  <input
                    id="rp-autosend-time"
                    type="time"
                    required
                    value={autoSendTime}
                    onChange={(e) =>
                      setAutoSendTime(e.target.value || DEFAULT_AUTO_SEND_TIME)
                    }
                    className="mt-1 min-h-[42px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] font-semibold tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                  />
                </div>
              </div>
            </div>

            {/* Configurable Frequency (2..6 sessions/week, default 3) + Days */}
            <div className="rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[var(--ios-label)]">
                  Fréquence hebdomadaire sur {durationWeeks} semaines *
                </span>
                <span className="text-[13px] font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                  {durationWeeks * sessionsPerWeek} séances au total
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {[2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleSessionsPerWeekChange(n)}
                    className={`min-h-[40px] rounded-[10px] border px-3.5 py-1.5 text-[13px] font-semibold tabular-nums transition-colors cursor-pointer ${
                      sessionsPerWeek === n
                        ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                        : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E]'
                    }`}
                  >
                    {n} séances / sem.
                  </button>
                ))}
              </div>

              <div>
                <span className="block text-[12px] font-medium text-[var(--ios-label-secondary)] tabular-nums">
                  Jours d’entraînement préférés ({preferredDays.length}/{sessionsPerWeek} sélectionnés)
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {WEEKDAY_OPTIONS.map((w) => {
                    const selected = preferredDays.includes(w.day);
                    return (
                      <button
                        key={w.day}
                        type="button"
                        onClick={() => togglePreferredDay(w.day)}
                        className={`min-h-[36px] rounded-[10px] border px-3 py-1 text-[13px] font-semibold transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#007AFF] bg-[#007AFF] text-white dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                            : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E]'
                        }`}
                      >
                        {w.short}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Pricing: Free (offert) or Paid */}
            <div className="rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CreditCard className="h-4 w-4 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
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
                        htmlFor="rp-price"
                        className="block text-[13px] font-semibold text-[var(--ios-label)]"
                      >
                        Tarif du programme (€) *
                      </label>
                      <input
                        id="rp-price"
                        type="number"
                        min={1}
                        max={2000}
                        step="0.01"
                        required
                        value={priceEuros}
                        onChange={(e) => {
                          setPriceTouched(true);
                          setPriceEuros(e.target.value);
                        }}
                        className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-[15px] font-bold tabular-nums text-[var(--ios-label)] focus:border-[#007AFF] focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF] dark:focus:ring-[#0A84FF]/20"
                      />
                      {hasCoachCustomRunningPrice(
                        selectedCoachEntry?.pricing,
                        distance
                      ) && (
                        <button
                          type="button"
                          onClick={() => {
                            const customCents = getCoachRunningProgramPriceCents(
                              selectedCoachEntry?.pricing,
                              distance
                            );
                            setPriceEuros((customCents / 100).toFixed(2));
                            setPriceTouched(false);
                          }}
                          className="mt-1 text-left text-[12px] font-semibold text-[#007AFF] hover:underline dark:text-[#0A84FF] cursor-pointer"
                        >
                          Tarif de {selectedCoachEntry?.displayName || coachName} ({tpl.shortLabel}) :{' '}
                          {formatPriceEuros(
                            getCoachRunningProgramPriceCents(
                              selectedCoachEntry?.pricing,
                              distance
                            )
                          )}
                        </button>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="rp-pay-mode"
                        className="block text-[13px] font-semibold text-[var(--ios-label)]"
                      >
                        Mode de règlement autorisé *
                      </label>
                      <select
                        id="rp-pay-mode"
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

                  {!editingProgram && (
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
                  Programme offert : aucun paiement demandé. Seule la séance Test VMA est disponible immédiatement ; l’envoi du programme reste en attente jusqu’à validation du test, puis la Semaine 1 est envoyée immédiatement et les suivantes chaque {autoSendLabel} ({formatPreferredDaysShort(preferredDays, sessionsPerWeek)}).
                </p>
              )}
            </div>

            {/* Coach & Notes */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="rp-coach"
                  className="block text-[13px] font-semibold text-[var(--ios-label)]"
                >
                  Coach référent
                </label>
                {isPrimaryCoach ? (
                  <select
                    id="rp-coach"
                    value={coachRefUid}
                    onChange={(e) => handleCoachChange(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[14px] text-[var(--ios-label)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                  >
                    {coachName && !coachDirectory.some((c) => c.uid === coachUid) && (
                      <option value={coachUid}>{coachName}</option>
                    )}
                    {editingProgram?.coachUid &&
                      editingProgram.coachUid !== coachUid &&
                      !coachDirectory.some((c) => c.uid === editingProgram.coachUid) && (
                        <option value={editingProgram.coachUid}>
                          {editingProgram.coachName || 'Coach référent'}
                        </option>
                      )}
                    {coachDirectory.map((c) => (
                      <option key={c.uid} value={c.uid}>
                        {c.displayName}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div
                    id="rp-coach"
                    className="mt-1 flex min-h-[44px] items-center rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[14px] font-semibold text-[var(--ios-label)] dark:bg-[#2C2C2E]"
                  >
                    {coachName || editingProgram?.coachName || 'Coach'}
                  </div>
                )}
              </div>
              <div>
                <label
                  htmlFor="rp-notes"
                  className="block text-[13px] font-semibold text-[var(--ios-label)]"
                >
                  Consignes personnalisées du coach
                </label>
                <input
                  id="rp-notes"
                  type="text"
                  maxLength={VALIDATION_LIMITS.SCHEDULE_NOTES_MAX}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex. Bien respecter l’échauffement avant le test VMA..."
                  className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 text-[14px] text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#007AFF]/20 dark:bg-[#2C2C2E] dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] dark:focus:ring-[#0A84FF]/20"
                />
              </div>
            </div>

            {/* 4-Phase dynamic structure & collapsible weekly sessions preview */}
            <div className="rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#2C2C2E]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIsStructureExpanded((prev) => !prev)}
                  aria-expanded={isStructureExpanded}
                  className="flex min-w-0 items-center gap-1.5 text-left text-[13px] font-bold text-[var(--ios-label)] hover:text-[#007AFF] dark:hover:text-[#0A84FF] tabular-nums cursor-pointer"
                >
                  {isStructureExpanded ? (
                    <ChevronDown
                      className="h-4 w-4 shrink-0 text-[var(--ios-label-secondary)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <ChevronRight
                      className="h-4 w-4 shrink-0 text-[var(--ios-label-secondary)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="truncate">
                    Structure générée sur {durationWeeks} semaines ({tpl.shortLabel} ·{' '}
                    {getProgramRunnerLevelLabel(runnerLevel)})
                  </span>
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[12px] font-semibold text-[var(--ios-label-secondary)] tabular-nums">
                    Test VMA + {durationWeeks * sessionsPerWeek} séances
                  </span>
                  {isStructureExpanded && previewWeeks.length > 0 && (
                    <button
                      type="button"
                      onClick={toggleAllPreviewWeeks}
                      className="rounded-[8px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E] cursor-pointer"
                    >
                      {allPreviewWeeksExpanded ? 'Tout plier' : 'Tout déplier'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsStructureExpanded((prev) => !prev)}
                    className="rounded-[8px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[var(--ios-label-secondary)] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E] cursor-pointer"
                  >
                    {isStructureExpanded ? 'Plier' : 'Déplier'}
                  </button>
                </div>
              </div>

              {isStructureExpanded && (
                <div className="mt-2.5 space-y-3">
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {phasesPreview.map((p) => (
                      <p
                        key={p}
                        className="rounded-[10px] border border-[var(--ios-separator)] bg-white px-3 py-2 text-[12px] font-medium text-[var(--ios-label-secondary)] dark:bg-[#1C1C1E]"
                      >
                        {p}
                      </p>
                    ))}
                  </div>

                  {/* Week-by-week scheduled sessions */}
                  <div className="space-y-2">
                    {previewWeeks.map(([weekNum, weekSessions]) => {
                      const isVmaGroup = weekNum === 0;
                      const isWeekExpanded = Boolean(expandedPreviewWeeks[weekNum]);
                      const firstDate = weekSessions[0]?.scheduledDate;
                      const lastDate =
                        weekSessions[weekSessions.length - 1]?.scheduledDate;
                      const phaseText = isVmaGroup
                        ? 'Effectuable n’importe quel jour avant la Semaine 1'
                        : weekSessions[0]?.phaseLabel ?? '';
                      const isAdaptedGoalWeek =
                        !isVmaGroup &&
                        weekNum === durationWeeks &&
                        Boolean(parsedGoalDate);
                      const compactTitles = weekSessions
                        .map((s) => s.title)
                        .join(' · ');

                      return (
                        <div
                          key={weekNum}
                          className={`overflow-hidden rounded-[12px] border bg-white dark:bg-[#1C1C1E] ${
                            isAdaptedGoalWeek
                              ? 'border-[#FF9500]/50 dark:border-[#FF9F0A]/45'
                              : 'border-[var(--ios-separator)]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => togglePreviewWeek(weekNum)}
                            aria-expanded={isWeekExpanded}
                            className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[#F2F2F7]/60 dark:hover:bg-[#2C2C2E]/60 cursor-pointer"
                          >
                            <div className="flex min-w-0 flex-1 items-start gap-2">
                              {isWeekExpanded ? (
                                <ChevronDown
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ChevronRight
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ios-label-tertiary)]"
                                  aria-hidden="true"
                                />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                  <span className="text-[13px] font-bold text-[var(--ios-label)] tabular-nums">
                                    {isVmaGroup
                                      ? 'Séance préalable · Test VMA'
                                      : `Semaine ${weekNum}/${durationWeeks}`}
                                  </span>
                                  {!isVmaGroup && firstDate && lastDate && (
                                    <span className="text-[12px] font-medium text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                                      {formatFrenchDateShort(firstDate)} →{' '}
                                      {formatFrenchDateShort(lastDate)}
                                    </span>
                                  )}
                                  {isAdaptedGoalWeek && parsedGoalDate && (
                                    <span className="text-[12px] font-semibold text-[#C93400] dark:text-[#FF9F0A] tabular-nums">
                                      · Adaptée au Jour J ({formatFrenchDateShort(parsedGoalDate)})
                                    </span>
                                  )}
                                  {phaseText && (
                                    <span className="text-[12px] text-[var(--ios-label-secondary)]">
                                      · {phaseText}
                                    </span>
                                  )}
                                </div>
                                {!isWeekExpanded && compactTitles && (
                                  <p className="mt-0.5 truncate text-[12px] text-[var(--ios-label-secondary)]">
                                    {compactTitles}
                                  </p>
                                )}
                              </div>
                            </div>

                            <span className="shrink-0 text-[12px] font-semibold text-[var(--ios-label-secondary)] tabular-nums">
                              {weekSessions.length} séance
                              {weekSessions.length > 1 ? 's' : ''}
                            </span>
                          </button>

                          {isWeekExpanded && (
                            <div className="grid grid-cols-1 gap-2 border-t border-[var(--ios-separator)] bg-[#F2F2F7]/60 p-2.5 sm:grid-cols-2 dark:bg-[#000000]/35">
                              {weekSessions.map((sess) => (
                                <div
                                  key={sess.key}
                                  className={`rounded-[12px] border p-3 text-[12px] space-y-1.5 ${
                                    sess.isRaceDay
                                      ? 'border-[#FF9500]/45 bg-[#FF9500]/10 dark:border-[#FF9F0A]/45 dark:bg-[#FF9F0A]/15'
                                      : 'border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                                      <span
                                        className={`font-bold ${
                                          sess.isRaceDay
                                            ? 'text-[#C93400] dark:text-[#FF9F0A]'
                                            : 'text-[#007AFF] dark:text-[#0A84FF]'
                                        }`}
                                      >
                                        {sess.isVmaTest
                                          ? 'VMA'
                                          : sess.isRaceDay
                                            ? `S${sess.weekNumber}·${sess.sessionIndexInWeek} · Jour J`
                                            : `S${sess.weekNumber}·${sess.sessionIndexInWeek}`}
                                      </span>
                                      <span aria-hidden="true" className="text-[var(--ios-label-tertiary)]">·</span>
                                      <span className="font-semibold text-[var(--ios-label-secondary)]">
                                        {sess.isVmaTest
                                          ? 'Jour libre'
                                          : `${formatFrenchDateShort(sess.scheduledDate)} · ${formatTimeRange(
                                              sess.scheduledDate,
                                              sess.durationMinutes
                                            )}`}
                                      </span>
                                    </div>
                                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ios-label-secondary)] tabular-nums">
                                      <Clock className="h-3 w-3" aria-hidden="true" />
                                      {sess.durationMinutes} min
                                    </span>
                                  </div>

                                  <p className="text-[13px] font-bold text-[var(--ios-label)]">
                                    {sess.title}
                                  </p>

                                  {sess.targetPaceLabel && (
                                    <p className="text-[12px] font-medium text-[#007AFF] dark:text-[#0A84FF]">
                                      {sess.targetPaceLabel}
                                    </p>
                                  )}

                                  {sess.exercises.length > 0 && (
                                    <ul className="space-y-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-2 dark:bg-[#2C2C2E]">
                                      {sess.exercises.map((ex, idx) => (
                                        <li
                                          key={`${sess.key}-${ex.exerciseId}-${idx}`}
                                          className="text-[11px] leading-snug text-[var(--ios-label-secondary)]"
                                        >
                                          <span className="font-semibold text-[var(--ios-label)]">
                                            {idx + 1}. {ex.name}
                                          </span>
                                          <span className="block text-[11px] font-medium text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
                                            {formatExerciseParamsSummary(ex)}
                                          </span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}

                                  {sess.coachNotes && (
                                    <p className="text-[11px] leading-relaxed text-[var(--ios-label-secondary)]">
                                      {sess.coachNotes}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-3 text-[13px] font-medium text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]">
                {error}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--ios-separator)] bg-[#F2F2F7]/85 px-5 py-3.5 backdrop-blur-md dark:bg-[#1C1C1E]/95">
            <p className="text-[12px] text-[var(--ios-label-secondary)]">
              {isPaid
                ? `Après paiement : Test VMA disponible. Tant qu’il n’est pas validé, l’envoi reste en attente ; dès validation, Semaine 1 envoyée puis chaque semaine suivante le ${autoSendLabel} (${durationWeeks} sem.).`
                : `Programme offert : Test VMA disponible. Envoi du programme en attente jusqu’à validation du test, puis Semaine 1 immédiate et semaines suivantes chaque ${autoSendLabel} (${durationWeeks} sem.).`}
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
                  : editingProgram
                    ? 'Mettre à jour le programme'
                    : `Créer le programme (${durationWeeks} sem.)`}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
