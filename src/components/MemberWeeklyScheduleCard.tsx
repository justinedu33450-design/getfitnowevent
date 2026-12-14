import {
  FormEvent,
  MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ArrowRightLeft,
  BellRing,
  BookOpen,
  CalendarCheck2,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  CreditCard,
  Dumbbell,
  ExternalLink,
  Footprints,
  Gauge,
  Lock,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CoachDirectoryEntry,
  DisciplineItem,
  EventPaymentMode,
  ExerciseLibraryItem,
  MemberScheduleSession,
  Registration,
  ScheduledExerciseItem,
  SportEvent,
  TrainingProgram,
  VALIDATION_LIMITS,
} from '../types';
import {
  buildEffectiveProgramSessions,
  createMemberScheduleSession,
  deleteMemberScheduleSession,
  EffectiveProgramSession,
  isInternalScheduleOverride,
  parseMoveOverrideTarget,
  payMemberScheduleSession,
  payTrainingProgram,
  rescheduleMemberSessionDay,
  resetMemberSessionDay,
  toggleMemberScheduleCompleted,
  toggleTrainingProgramSessionCompleted,
  updateMemberScheduleSession,
  updateTrainingProgramTargetTime,
} from '../services/firestoreService';
import {
  evaluateEventBooking,
  formatFrenchDateLong,
  formatFrenchDateShort,
  formatFrenchTime,
  formatPriceEuros,
  formatTimeRange,
  getEventCoachNames,
  getEventDurationMinutes,
  getWeekDays,
  isPermanentGeneralEvent,
  isPermanentStartAt,
  isSameCalendarDay,
  toLocalDateInputValue,
  toLocalTimeInputValue,
} from '../utils/dateAndValidation';
import {
  getDisciplineIconKey,
  getDisciplineStyle,
} from '../utils/disciplineColors';
import {
  getCoachCustomSessionPriceCents,
  getCoachPricingItems,
  hasAnyCoachPricing,
  hasCoachCustomSessionPrice,
} from '../utils/coachPricingHelpers';
import { ProfileAvatar } from './ProfileAvatar';
import {
  findExerciseLibraryDetails,
  formatExerciseParamsSummary,
  getExerciseCategoryMeta,
} from '../utils/exerciseLibrary';
import {
  computeVmaGoalPredictionReport,
  formatDurationHMS,
  getProgramDeliveryProgress,
  ProgramDeliveryProgress,
  RUNNING_DISTANCE_TEMPLATES,
} from '../utils/runningProgramGenerator';
import {
  estimateExerciseBlockSeconds,
  formatClockMmSs,
} from '../utils/sessionTimer';
import { DisciplineIcon } from './DisciplineIcon';
import { ExerciseBlocksEditor } from './ExerciseBlocksEditor';
import { ProgramBuilderModal } from './ProgramBuilderModal';
import { PayableProgramTarget, ProgramPaymentModal } from './ProgramPaymentModal';
import { RunningProgramBuilderModal } from './RunningProgramBuilderModal';
import { RunningSessionEditorModal } from './RunningSessionEditorModal';
import { VmaRacePredictionChart } from './VmaRacePredictionChart';
import { VmaTestModal } from './VmaTestModal';

interface MemberWeeklyScheduleCardProps {
  mode: 'member' | 'coach';
  memberEmail: string;
  memberName: string;
  memberGoal?: string;
  memberFitnessLevel?: string;
  currentUserUid: string;
  currentCoachName?: string;
  isPrimaryCoach?: boolean;
  customSessions: MemberScheduleSession[];
  trainingPrograms?: TrainingProgram[];
  registrations: Registration[];
  events: SportEvent[];
  disciplines: DisciplineItem[];
  exercises?: ExerciseLibraryItem[];
  coachDirectory?: CoachDirectoryEntry[];
  nowMs: number;
  compact?: boolean;
  defaultExpanded?: boolean;
  onSelectEvent?: (event: SportEvent) => void;
  onRequestCoachProgram?: (coach?: CoachDirectoryEntry) => void;
  onValidateEventSession?: (registration: Registration) => Promise<void>;
  validatingEventRegId?: string | null;
}

type ScheduleFilter = 'all' | 'custom' | 'events' | 'programs';

interface WeeklyScheduleEntry {
  id: string;
  kind: 'event' | 'custom' | 'program';
  startDate: Date;
  originalStartDate?: Date;
  durationMinutes: number;
  title: string;
  discipline: string;
  location: string;
  coachName: string;
  notes: string;
  attendedOrCompleted: boolean;
  isPast: boolean;
  matchedEvent?: SportEvent | null;
  registration?: Registration;
  customSession?: MemberScheduleSession;
  customMoveOverrideDoc?: MemberScheduleSession;
  program?: TrainingProgram;
  programSession?: EffectiveProgramSession;
}

type RescheduleSessionTarget =
  | {
      kind: 'program';
      program: TrainingProgram;
      session: EffectiveProgramSession;
    }
  | {
      kind: 'custom';
      session: MemberScheduleSession;
      currentDate: Date;
      originalDate: Date;
      existingOverrideDoc?: MemberScheduleSession;
    };

const DURATION_PRESETS = [30, 45, 60, 75, 90, 120];

function getIsoWeekNumber(date: Date): number {
  const temp = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  return Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function formatScheduleErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    const msg = err.message.trim();
    if (msg.startsWith('{')) {
      try {
        const parsed = JSON.parse(msg) as { error?: string };
        if (parsed.error?.toLowerCase().includes('permission')) {
          return 'Autorisation refusée pour enregistrer cette séance. Vérifiez que vous êtes bien connecté avec votre compte adhérent et réessayez.';
        }
        if (parsed.error) return parsed.error;
      } catch {
        return msg || fallback;
      }
    }
    return msg || fallback;
  }
  return fallback;
}

export function MemberWeeklyScheduleCard({
  mode,
  memberEmail,
  memberName,
  memberGoal = '',
  memberFitnessLevel = '',
  currentUserUid,
  currentCoachName = '',
  isPrimaryCoach = false,
  customSessions,
  trainingPrograms = [],
  registrations,
  events,
  disciplines,
  exercises = [],
  coachDirectory = [],
  nowMs,
  compact = false,
  defaultExpanded = true,
  onSelectEvent,
  onRequestCoachProgram,
  onValidateEventSession,
  validatingEventRegId = null,
}: MemberWeeklyScheduleCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [weekAnchor, setWeekAnchor] = useState<Date>(() => new Date());
  const [filter, setFilter] = useState<ScheduleFilter>('all');
  const [compactSelectedDayIso, setCompactSelectedDayIso] = useState<
    string | 'all'
  >('all');

  const formContainerRef = useRef<HTMLFormElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  // Form modal/inline state
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingSession, setEditingSession] =
    useState<MemberScheduleSession | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDiscipline, setFormDiscipline] = useState(
    disciplines[0]?.name || 'Renforcement'
  );
  const [formDate, setFormDate] = useState(() =>
    toLocalDateInputValue(new Date())
  );
  const [formTime, setFormTime] = useState('18:00');
  const [formDuration, setFormDuration] = useState<number>(60);
  const [formLocation, setFormLocation] = useState('');
  const [formCoachUid, setFormCoachUid] = useState('');
  const [formNotes, setFormNotes] = useState('');
  const [formObjective, setFormObjective] = useState('');
  const [formExercises, setFormExercises] = useState<ScheduledExerciseItem[]>(
    []
  );
  const [formIsPaid, setFormIsPaid] = useState(false);
  const [formPriceEuros, setFormPriceEuros] = useState('9.00');
  const [formPriceTouched, setFormPriceTouched] = useState(false);
  const [formPaymentMode, setFormPaymentMode] =
    useState<EventPaymentMode>('both');
  const [formSaving, setFormSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [coachPricingModalOpen, setCoachPricingModalOpen] = useState(false);

  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [programBuilderState, setProgramBuilderState] = useState<{
    open: boolean;
    editingSession: MemberScheduleSession | null;
  }>({ open: false, editingSession: null });
  const [runningProgramModalOpen, setRunningProgramModalOpen] = useState(false);
  const [paymentTarget, setPaymentTarget] =
    useState<PayableProgramTarget | null>(null);
  const [vmaTestProgram, setVmaTestProgram] = useState<TrainingProgram | null>(
    null
  );
  const [editingProgramSessionTarget, setEditingProgramSessionTarget] =
    useState<{ programId: string; sessionKey: string } | null>(null);
  const [rescheduleTarget, setRescheduleTarget] =
    useState<RescheduleSessionTarget | null>(null);
  const [rescheduleDateStr, setRescheduleDateStr] = useState('');
  const [rescheduleTimeStr, setRescheduleTimeStr] = useState('09:00');
  const [rescheduleSaving, setRescheduleSaving] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [expandedPredictionProgramIds, setExpandedPredictionProgramIds] =
    useState<Record<string, boolean>>({});
  const [payingItemId, setPayingItemId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [ackVersion, setAckVersion] = useState(0);

  const dayCarouselRef = useRef<HTMLDivElement | null>(null);
  const dayDragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    hasDragged: boolean;
  }>({
    active: false,
    startX: 0,
    startScrollLeft: 0,
    hasDragged: false,
  });
  const daySuppressClickRef = useRef(false);
  const [isDraggingDayCarousel, setIsDraggingDayCarousel] = useState(false);
  const [activeDaySlideIndex, setActiveDaySlideIndex] = useState(0);

  const memberEmailLower = memberEmail.trim().toLowerCase();
  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);
  const weekStartMs = weekDays[0].getTime();
  const weekEndMs = new Date(
    weekDays[6].getFullYear(),
    weekDays[6].getMonth(),
    weekDays[6].getDate(),
    23,
    59,
    59,
    999
  ).getTime();
  const weekNumber = useMemo(
    () => getIsoWeekNumber(weekDays[0]),
    [weekDays]
  );

  const today = useMemo(() => new Date(nowMs), [nowMs]);
  const todayDayIndexInWeek = useMemo(
    () => weekDays.findIndex((day) => isSameCalendarDay(day, today)),
    [weekDays, today]
  );

  const updateDayCarouselState = useCallback(() => {
    const track = dayCarouselRef.current;
    if (!track) {
      return;
    }

    const children = Array.from(track.children) as HTMLElement[];
    if (children.length === 0) {
      setActiveDaySlideIndex(0);
      return;
    }
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < children.length; i += 1) {
      const dist = Math.abs(children[i].offsetLeft - track.scrollLeft);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }
    setActiveDaySlideIndex(closestIdx);
  }, []);

  const scrollToDaySlide = useCallback(
    (index: number, behavior: ScrollBehavior = 'smooth') => {
      const track = dayCarouselRef.current;
      if (!track) return;
      const children = Array.from(track.children) as HTMLElement[];
      if (children.length === 0) return;
      const clamped = Math.max(0, Math.min(index, children.length - 1));
      const target = children[clamped];
      if (target) {
        track.scrollTo({ left: target.offsetLeft, behavior });
      }
    },
    []
  );

  const scrollByDaySlide = useCallback(
    (delta: number) => {
      const track = dayCarouselRef.current;
      if (!track) return;
      const children = Array.from(track.children) as HTMLElement[];
      if (children.length === 0) return;
      const nextIndex = Math.max(
        0,
        Math.min(activeDaySlideIndex + delta, children.length - 1)
      );
      scrollToDaySlide(nextIndex);
    },
    [activeDaySlideIndex, scrollToDaySlide]
  );

  useEffect(() => {
    if (compact || !expanded) return;
    const initialIdx = todayDayIndexInWeek >= 0 ? todayDayIndexInWeek : 0;
    const frame = window.requestAnimationFrame(() => {
      scrollToDaySlide(initialIdx, 'auto');
      updateDayCarouselState();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    compact,
    expanded,
    weekStartMs,
    todayDayIndexInWeek,
    scrollToDaySlide,
    updateDayCarouselState,
  ]);

  useEffect(() => {
    const handleResize = () => updateDayCarouselState();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [updateDayCarouselState]);

  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      const drag = dayDragStateRef.current;
      const track = dayCarouselRef.current;
      if (!drag.active || !track) return;
      const dx = e.clientX - drag.startX;
      if (!drag.hasDragged && Math.abs(dx) > 6) {
        drag.hasDragged = true;
        setIsDraggingDayCarousel(true);
      }
      if (drag.hasDragged) {
        e.preventDefault();
        track.scrollLeft = drag.startScrollLeft - dx;
      }
    };

    const handleWindowMouseUp = () => {
      const drag = dayDragStateRef.current;
      if (!drag.active) return;
      const didDrag = drag.hasDragged;
      drag.active = false;
      drag.hasDragged = false;
      setIsDraggingDayCarousel(false);

      if (didDrag) {
        daySuppressClickRef.current = true;
        window.setTimeout(() => {
          daySuppressClickRef.current = false;
        }, 80);
        const track = dayCarouselRef.current;
        if (track) {
          const children = Array.from(track.children) as HTMLElement[];
          let closestIdx = 0;
          let closestDist = Infinity;
          for (let i = 0; i < children.length; i += 1) {
            const dist = Math.abs(children[i].offsetLeft - track.scrollLeft);
            if (dist < closestDist) {
              closestDist = dist;
              closestIdx = i;
            }
          }
          const target = children[closestIdx];
          if (target) {
            track.scrollTo({ left: target.offsetLeft, behavior: 'smooth' });
          }
        }
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, []);

  const handleDayTrackMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const targetEl = e.target as HTMLElement | null;
    if (
      targetEl?.closest(
        'button, a, input, select, textarea, label, [role="button"]'
      )
    ) {
      daySuppressClickRef.current = false;
      return;
    }
    const track = dayCarouselRef.current;
    if (!track) return;
    dayDragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: track.scrollLeft,
      hasDragged: false,
    };
  };

  const eventsById = useMemo(
    () => new Map(events.map((ev) => [ev.id, ev])),
    [events]
  );

  const coachByUid = useMemo(
    () => new Map(coachDirectory.map((c) => [c.uid, c])),
    [coachDirectory]
  );

  const disciplineOptions = useMemo(() => {
    const names = disciplines.map((d) => d.name);
    if (names.length === 0) {
      return ['Renforcement', 'Course à pied', 'HIIT', 'Mobilité', 'Cardio'];
    }
    if (formDiscipline && !names.includes(formDiscipline)) {
      return [formDiscipline, ...names];
    }
    return names;
  }, [disciplines, formDiscipline]);

  // Self-registered confirmed events for this member
  const selfRegisteredEntries = useMemo<WeeklyScheduleEntry[]>(() => {
    if (!memberEmailLower) return [];
    const list: WeeklyScheduleEntry[] = [];

    registrations.forEach((reg) => {
      if (reg.status !== 'confirmed') return;
      if (reg.cancelledBy === 'admin' || Boolean(reg.eventCancelled)) return;
      if (reg.isGuest) return;
      if (reg.email.trim().toLowerCase() !== memberEmailLower) return;

      const matchedEvent = eventsById.get(reg.eventId) ?? null;
      if (
        (matchedEvent && isPermanentGeneralEvent(matchedEvent)) ||
        isPermanentStartAt(reg.eventStartAt)
      ) {
        return;
      }
      if (matchedEvent) {
        const evalInfo = evaluateEventBooking(matchedEvent, nowMs);
        if (
          matchedEvent.status === 'cancelled' ||
          evalInfo.isAutoCancelledNoRegistrants
        ) {
          return;
        }
      }

      const startDate = reg.eventStartAt.toDate();
      const durationMinutes = matchedEvent
        ? getEventDurationMinutes(matchedEvent)
        : (reg.eventDurationMinutes ?? 60);
      const endMs = startDate.getTime() + durationMinutes * 60 * 1000;

      list.push({
        id: `event-${reg.id}`,
        kind: 'event',
        startDate,
        durationMinutes,
        title: matchedEvent?.title || reg.eventTitle,
        discipline: matchedEvent?.discipline || 'Événement',
        location: matchedEvent
          ? [matchedEvent.location, matchedEvent.city]
              .filter(Boolean)
              .join(' · ')
          : '',
        coachName: matchedEvent
          ? getEventCoachNames(matchedEvent).join(', ')
          : '',
        notes: matchedEvent?.description || '',
        attendedOrCompleted: Boolean(reg.attended),
        isPast: nowMs >= endMs,
        matchedEvent,
        registration: reg,
      });
    });

    return list;
  }, [registrations, memberEmailLower, eventsById, nowMs]);

  const customMoveOverridesBySessionId = useMemo(() => {
    const map = new Map<string, MemberScheduleSession>();
    customSessions.forEach((sess) => {
      const moveMeta = parseMoveOverrideTarget(sess);
      if (moveMeta && moveMeta.kind === 'sched') {
        map.set(moveMeta.sessionId, sess);
      }
    });
    return map;
  }, [customSessions]);

  const customEntries = useMemo<WeeklyScheduleEntry[]>(() => {
    return customSessions
      .filter((session) => !isInternalScheduleOverride(session))
      .map((session) => {
        const originalStartDate = session.startAt.toDate();
        const moveOverrideDoc = customMoveOverridesBySessionId.get(session.id);
        const startDate = moveOverrideDoc
          ? moveOverrideDoc.startAt.toDate()
          : originalStartDate;
        const endMs = startDate.getTime() + session.durationMinutes * 60 * 1000;
        return {
          id: `custom-${session.id}`,
          kind: 'custom',
          startDate,
          originalStartDate,
          durationMinutes: session.durationMinutes,
          title: session.title,
          discipline: session.discipline,
          location: session.location,
          coachName: session.coachName,
          notes: session.notes,
          attendedOrCompleted: Boolean(session.completed),
          isPast: nowMs >= endMs,
          customSession: session,
          customMoveOverrideDoc: moveOverrideDoc,
        };
      });
  }, [customSessions, customMoveOverridesBySessionId, nowMs]);

  const memberPrograms = useMemo(() => {
    if (!memberEmailLower || trainingPrograms.length === 0) return [];
    return trainingPrograms.filter(
      (prog) =>
        prog.memberEmail.trim().toLowerCase() === memberEmailLower ||
        prog.memberEmailKey === memberEmailLower
    );
  }, [trainingPrograms, memberEmailLower]);

  const deliveryByProgramId = useMemo(() => {
    const map = new Map<string, ProgramDeliveryProgress>();
    memberPrograms.forEach((prog) => {
      map.set(prog.id, getProgramDeliveryProgress(prog, nowMs));
    });
    return map;
  }, [memberPrograms, nowMs]);

  const ackStoragePrefix = `gfn_prog_week_ack_${currentUserUid || memberEmailLower || 'anon'}_`;

  const getAcknowledgedWeek = (programId: string): number => {
    try {
      const raw = window.localStorage.getItem(`${ackStoragePrefix}${programId}`);
      const parsed = raw ? Number(raw) : 0;
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  };

  const acknowledgeProgramWeek = (programId: string, weekNumber: number) => {
    try {
      window.localStorage.setItem(
        `${ackStoragePrefix}${programId}`,
        String(weekNumber)
      );
    } catch {
      // Ignore storage failures in restricted contexts
    }
    setAckVersion((v) => v + 1);
  };

  const newlySentProgramAlerts = useMemo(() => {
    if (mode !== 'member' || memberPrograms.length === 0) return [];
    void ackVersion;
    return memberPrograms
      .map((prog) => {
        const delivery = deliveryByProgramId.get(prog.id);
        if (!delivery || !delivery.hasAccess || delivery.unlockedWeeks < 1) {
          return null;
        }
        const acked = getAcknowledgedWeek(prog.id);
        if (delivery.unlockedWeeks <= acked) return null;
        const unlockedWeekWindow =
          delivery.weeks[delivery.unlockedWeeks - 1] ?? delivery.weeks[0];
        return {
          program: prog,
          delivery,
          unlockedWeekWindow,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [mode, memberPrograms, deliveryByProgramId, ackVersion, ackStoragePrefix]);

  const upcomingLockedWeeksInView = useMemo(() => {
    if (mode !== 'member' || memberPrograms.length === 0) return [];
    const alerts: {
      program: TrainingProgram;
      delivery: ProgramDeliveryProgress;
      weekNumber: number;
      unlockAtMs: number;
    }[] = [];
    memberPrograms.forEach((prog) => {
      const delivery = deliveryByProgramId.get(prog.id);
      if (!delivery) return;
      const lockedMatchingWeek = delivery.weeks.find((wk) => {
        if (wk.unlocked) return false;
        if (!delivery.hasAccess && wk.weekNumber === 1) return false;
        return wk.lastSessionDate.getTime() >= weekStartMs && wk.firstSessionDate.getTime() <= weekEndMs;
      });
      if (lockedMatchingWeek) {
        alerts.push({
          program: prog,
          delivery,
          weekNumber: lockedMatchingWeek.weekNumber,
          unlockAtMs: lockedMatchingWeek.unlockAtMs,
        });
      }
    });
    return alerts;
  }, [mode, memberPrograms, deliveryByProgramId, weekStartMs, weekEndMs]);

  const programEntries = useMemo<WeeklyScheduleEntry[]>(() => {
    if (memberPrograms.length === 0) return [];
    const list: WeeklyScheduleEntry[] = [];
    memberPrograms.forEach((prog) => {
      const delivery = deliveryByProgramId.get(prog.id);
      const effectiveSessions = buildEffectiveProgramSessions(
        prog,
        customSessions,
        nowMs
      );
      effectiveSessions.forEach((gs) => {
        if (mode === 'member' && delivery) {
          if (!delivery.hasAccess) {
            if (!gs.isVmaTest) return;
          } else if (gs.weekNumber > delivery.unlockedWeeks) {
            return;
          }
        }
        const endMs =
          gs.scheduledDate.getTime() + gs.durationMinutes * 60 * 1000;
        list.push({
          id: `program-${prog.id}-${gs.key}`,
          kind: 'program',
          startDate: gs.scheduledDate,
          originalStartDate: gs.originalScheduledDate,
          durationMinutes: gs.durationMinutes,
          title: gs.title,
          discipline: gs.discipline,
          location: gs.targetPaceLabel,
          coachName: prog.coachName,
          notes: gs.coachNotes,
          attendedOrCompleted: gs.completed,
          isPast: nowMs >= endMs,
          program: prog,
          programSession: gs,
        });
      });
    });
    return list;
  }, [memberPrograms, customSessions, deliveryByProgramId, mode, nowMs]);

  const allEntries = useMemo(() => {
    const combined = [
      ...selfRegisteredEntries,
      ...customEntries,
      ...programEntries,
    ];
    combined.sort((a, b) => a.startDate.getTime() - b.startDate.getTime());
    return combined;
  }, [selfRegisteredEntries, customEntries, programEntries]);

  const weekEntries = useMemo(() => {
    return allEntries.filter((item) => {
      const ms = item.startDate.getTime();
      if (ms < weekStartMs || ms > weekEndMs) return false;
      if (filter === 'custom' && item.kind !== 'custom') return false;
      if (filter === 'events' && item.kind !== 'event') return false;
      if (filter === 'programs' && item.kind !== 'program') return false;
      return true;
    });
  }, [allEntries, weekStartMs, weekEndMs, filter]);

  const weekCounts = useMemo(() => {
    const inWeekAll = allEntries.filter((item) => {
      const ms = item.startDate.getTime();
      return ms >= weekStartMs && ms <= weekEndMs;
    });
    return {
      total: inWeekAll.length,
      completed: inWeekAll.filter((i) => i.attendedOrCompleted).length,
      events: inWeekAll.filter((i) => i.kind === 'event').length,
      custom: inWeekAll.filter((i) => i.kind === 'custom').length,
      programs: inWeekAll.filter((i) => i.kind === 'program').length,
    };
  }, [allEntries, weekStartMs, weekEndMs]);

  const entriesByDayIso = useMemo(() => {
    const map = new Map<string, WeeklyScheduleEntry[]>();
    weekDays.forEach((d) => map.set(toLocalDateInputValue(d), []));
    weekEntries.forEach((entry) => {
      const key = toLocalDateInputValue(entry.startDate);
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    });
    return map;
  }, [weekDays, weekEntries]);

  const weekRangeLabel = useMemo(() => {
    const startLabel = new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
    }).format(weekDays[0]);
    const endLabel = new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(weekDays[6]);
    return `${startLabel} – ${endLabel}`;
  }, [weekDays]);

  const focusInlineForm = () => {
    window.setTimeout(() => {
      formContainerRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
      titleInputRef.current?.focus({ preventScroll: true });
    }, 60);
  };

  const openCreateForm = (targetDate?: Date) => {
    if (mode !== 'coach') return;
    setActionFeedback(null);
    setFormError(null);
    setEditingSession(null);
    setFormTitle('');
    setFormDiscipline(disciplines[0]?.name || 'Renforcement');
    setFormDate(toLocalDateInputValue(targetDate ?? new Date()));
    setFormTime('18:00');
    setFormDuration(60);
    setFormLocation('');
    setFormCoachUid(currentUserUid);
    setFormNotes('');
    setFormObjective('');
    setFormExercises([]);
    setFormIsPaid(false);
    const defaultCoachPricing = coachByUid.get(currentUserUid)?.pricing;
    setFormPriceEuros(
      (getCoachCustomSessionPriceCents(defaultCoachPricing) / 100).toFixed(2)
    );
    setFormPriceTouched(false);
    setFormPaymentMode('both');
    setIsFormOpen(true);
    setExpanded(true);
    focusInlineForm();
  };

  const openEditForm = (session: MemberScheduleSession) => {
    if (mode !== 'coach') return;
    setActionFeedback(null);
    setFormError(null);
    if (
      (session.exercises && session.exercises.length > 0) ||
      Boolean(session.objective)
    ) {
      setIsFormOpen(false);
      setEditingSession(null);
      setProgramBuilderState({ open: true, editingSession: session });
      setExpanded(true);
      return;
    }
    setEditingSession(session);
    const d = session.startAt.toDate();
    setFormTitle(session.title);
    setFormDiscipline(session.discipline);
    setFormDate(toLocalDateInputValue(d));
    setFormTime(toLocalTimeInputValue(d));
    setFormDuration(session.durationMinutes);
    setFormLocation(session.location || '');
    setFormCoachUid(session.coachUid || '');
    setFormNotes(session.notes || '');
    setFormObjective(session.objective || '');
    setFormExercises(
      Array.isArray(session.exercises)
        ? session.exercises.map((ex) => ({ ...ex }))
        : []
    );
    setFormIsPaid(Boolean(session.isPaid));
    setFormPriceEuros(
      session.priceCents && session.priceCents >= 100
        ? (session.priceCents / 100).toFixed(2)
        : '9.00'
    );
    setFormPriceTouched(true);
    setFormPaymentMode(session.paymentMode ?? 'both');
    setIsFormOpen(true);
    setExpanded(true);
    focusInlineForm();
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    if (mode !== 'coach') {
      setFormError('Seul un coach peut ajouter ou modifier une séance.');
      return;
    }
    setFormError(null);
    setActionFeedback(null);

    if (!memberEmailLower) {
      setFormError(
        'Votre adresse email de compte est introuvable pour enregistrer cette séance.'
      );
      return;
    }

    if (!formDate || !formTime) {
      setFormError('Veuillez renseigner la date et l’heure de la séance.');
      return;
    }

    const [yStr, mStr, dStr] = formDate.split('-');
    const [hhStr, mmStr] = formTime.split(':');
    const startDate = new Date(
      Number(yStr),
      Number(mStr) - 1,
      Number(dStr),
      Number(hhStr),
      Number(mmStr),
      0,
      0
    );

    if (Number.isNaN(startDate.getTime())) {
      setFormError('Date ou heure invalide.');
      return;
    }

    let resolvedPriceCents = 0;
    if (formIsPaid) {
      const parsedPrice = Number(formPriceEuros.replace(',', '.'));
      if (!Number.isFinite(parsedPrice) || parsedPrice < 1) {
        setFormError(
          'Pour une séance payante, saisissez un tarif d’au moins 1,00 € (ou choisissez « Offert / gratuit »).'
        );
        return;
      }
      resolvedPriceCents = Math.min(
        VALIDATION_LIMITS.PROGRAM_PRICE_MAX_CENTS,
        Math.round(parsedPrice * 100)
      );
    }

    const selectedCoach = formCoachUid ? coachByUid.get(formCoachUid) : null;
    const resolvedCoachUid = formCoachUid.trim();
    const resolvedCoachName =
      selectedCoach?.displayName ||
      (mode === 'coach' && resolvedCoachUid === currentUserUid
        ? currentCoachName
        : editingSession?.coachUid === resolvedCoachUid
          ? editingSession.coachName
          : '');

    const invalidBlockIndex = formExercises.findIndex(
      (ex) => ex.name.trim().length < VALIDATION_LIMITS.EXERCISE_NAME_MIN
    );
    if (invalidBlockIndex !== -1) {
      setFormError(
        `Le bloc d’exercice ${invalidBlockIndex + 1} doit contenir un nom d’au moins ${VALIDATION_LIMITS.EXERCISE_NAME_MIN} caractères.`
      );
      return;
    }

    const cleanedObjective = formObjective.trim();
    const cleanedExercises = formExercises.map((ex) => ({
      ...ex,
      name: ex.name.trim(),
      notes: (ex.notes ?? '').trim(),
    }));

    setFormSaving(true);
    try {
      if (editingSession) {
        const switchedToPaid = !editingSession.isPaid && formIsPaid;
        await updateMemberScheduleSession(editingSession.id, {
          title: formTitle,
          discipline: formDiscipline,
          notes: formNotes,
          objective: cleanedObjective,
          exercises: cleanedExercises,
          location: formLocation,
          startDate,
          durationMinutes: formDuration,
          coachUid: resolvedCoachUid,
          coachName: resolvedCoachName,
          isPaid: formIsPaid,
          priceCents: resolvedPriceCents,
          paymentMode: formPaymentMode,
          ...(switchedToPaid
            ? { paymentStatus: 'pending' as const, paymentMethod: 'onsite' as const }
            : {}),
          completed: editingSession.completed,
        });
        setActionFeedback({
          type: 'success',
          text: 'Séance personnalisée mise à jour.',
        });
      } else {
        await createMemberScheduleSession({
          memberEmail,
          memberName,
          title: formTitle,
          discipline: formDiscipline,
          notes: formNotes,
          objective: cleanedObjective,
          exercises: cleanedExercises,
          location: formLocation,
          startDate,
          durationMinutes: formDuration,
          coachUid: resolvedCoachUid,
          coachName: resolvedCoachName,
          isPaid: formIsPaid,
          priceCents: resolvedPriceCents,
          paymentMode: formPaymentMode,
          createdByUid: currentUserUid,
          createdByRole: mode,
        });
        setWeekAnchor(startDate);
        if (filter !== 'all' && filter !== 'custom') {
          setFilter('all');
        }
        if (compact && compactSelectedDayIso !== 'all') {
          setCompactSelectedDayIso(toLocalDateInputValue(startDate));
        }
        setActionFeedback({
          type: 'success',
          text: formIsPaid
            ? `Séance payante (${formatPriceEuros(resolvedPriceCents)}) ajoutée au planning.`
            : 'Séance offerte ajoutée au planning hebdomadaire.',
        });
      }
      setIsFormOpen(false);
      setEditingSession(null);
    } catch (err) {
      setFormError(
        formatScheduleErrorMessage(err, 'Impossible d’enregistrer cette séance.')
      );
    } finally {
      setFormSaving(false);
    }
  };

  const handleToggleCompleted = async (session: MemberScheduleSession) => {
    if (
      mode === 'member' &&
      session.createdByRole === 'coach' &&
      session.isPaid &&
      session.paymentStatus !== 'paid'
    ) {
      setPaymentTarget({ kind: 'session', session });
      return;
    }
    setActionFeedback(null);
    setTogglingId(session.id);
    try {
      const nextCompleted = !session.completed;
      await toggleMemberScheduleCompleted(session.id, nextCompleted, {
        actorRole: mode,
        session,
      });
      setActionFeedback({
        type: 'success',
        text: nextCompleted
          ? `Séance « ${session.title} » validée.`
          : `Validation retirée pour « ${session.title} ».`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: formatScheduleErrorMessage(
          err,
          'Impossible de mettre à jour le statut de la séance.'
        ),
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleToggleProgramSessionCompleted = async (
    program: TrainingProgram,
    sessionKey: string,
    currentlyCompleted: boolean,
    sessionTitle?: string
  ) => {
    const isFree = !program.isPaid || program.paymentStatus === 'free';
    if (mode === 'member' && !isFree && program.paymentStatus !== 'paid') {
      setPaymentTarget({ kind: 'program', program });
      return;
    }
    if (sessionKey === 'vma-test') {
      setActionFeedback(null);
      setVmaTestProgram(program);
      return;
    }
    const idKey = `program-${program.id}-${sessionKey}`;
    setActionFeedback(null);
    setTogglingId(idKey);
    try {
      const nextCompleted = !currentlyCompleted;
      await toggleTrainingProgramSessionCompleted(
        program,
        sessionKey,
        nextCompleted,
        { actorRole: mode }
      );
      const label = sessionTitle ? `« ${sessionTitle} »` : 'du programme';
      setActionFeedback({
        type: 'success',
        text: nextCompleted
          ? `Séance ${label} validée.`
          : `Validation retirée pour la séance ${label}.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: formatScheduleErrorMessage(
          err,
          'Impossible de mettre à jour cette séance du programme.'
        ),
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleValidateEventEntry = async (entry: WeeklyScheduleEntry) => {
    if (!entry.registration || !onValidateEventSession) return;
    setActionFeedback(null);
    setTogglingId(entry.id);
    try {
      await onValidateEventSession(entry.registration);
      setActionFeedback({
        type: 'success',
        text: `Séance « ${entry.title} » validée avec succès.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: formatScheduleErrorMessage(
          err,
          'Impossible de valider cette séance pour le moment.'
        ),
      });
    } finally {
      setTogglingId(null);
    }
  };

  const openRescheduleModal = (target: RescheduleSessionTarget) => {
    const activeDate =
      target.kind === 'program' ? target.session.scheduledDate : target.currentDate;
    setRescheduleError(null);
    setRescheduleTarget(target);
    setRescheduleDateStr(toLocalDateInputValue(activeDate));
    setRescheduleTimeStr(toLocalTimeInputValue(activeDate) || '09:00');
  };

  const handleSubmitReschedule = async (e: FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setRescheduleError(null);

    if (!rescheduleDateStr || !rescheduleTimeStr) {
      setRescheduleError('Veuillez choisir une date et une heure.');
      return;
    }

    const [yStr, mStr, dStr] = rescheduleDateStr.split('-');
    const [hhStr, mmStr] = rescheduleTimeStr.split(':');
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
      setRescheduleError('Date ou heure invalide.');
      return;
    }

    setRescheduleSaving(true);
    try {
      if (rescheduleTarget.kind === 'program') {
        const { program, session } = rescheduleTarget;
        await rescheduleMemberSessionDay({
          target: {
            kind: 'prog',
            programId: program.id,
            sessionKey: session.key,
          },
          memberEmail: program.memberEmail,
          memberName: program.memberName,
          title: session.title,
          discipline: session.discipline,
          durationMinutes: session.durationMinutes,
          coachUid: program.coachUid,
          coachName: program.coachName,
          newStartDate,
          currentUserUid,
          actorRole: mode,
          existingOverrideDoc: session.memberMoveOverrideDoc,
        });
        setActionFeedback({
          type: 'success',
          text: `Séance « ${session.title} » déplacée au ${formatFrenchDateLong(newStartDate)} à ${formatFrenchTime(newStartDate)}.`,
        });
      } else {
        const { session, existingOverrideDoc } = rescheduleTarget;
        await rescheduleMemberSessionDay({
          target: {
            kind: 'sched',
            sessionId: session.id,
          },
          memberEmail: session.memberEmail,
          memberName: session.memberName,
          title: session.title,
          discipline: session.discipline,
          durationMinutes: session.durationMinutes,
          coachUid: session.coachUid,
          coachName: session.coachName,
          newStartDate,
          currentUserUid,
          actorRole: mode,
          existingOverrideDoc,
        });
        setActionFeedback({
          type: 'success',
          text: `Séance « ${session.title} » déplacée au ${formatFrenchDateLong(newStartDate)} à ${formatFrenchTime(newStartDate)}.`,
        });
      }

      setWeekAnchor(newStartDate);
      if (compact && compactSelectedDayIso !== 'all') {
        setCompactSelectedDayIso(toLocalDateInputValue(newStartDate));
      }
      setRescheduleTarget(null);
    } catch (err) {
      setRescheduleError(
        formatScheduleErrorMessage(
          err,
          'Impossible de déplacer cette séance pour le moment.'
        )
      );
    } finally {
      setRescheduleSaving(false);
    }
  };

  const handleResetReschedule = async () => {
    if (!rescheduleTarget) return;
    const overrideDoc =
      rescheduleTarget.kind === 'program'
        ? rescheduleTarget.session.memberMoveOverrideDoc
        : rescheduleTarget.existingOverrideDoc;
    const originalDate =
      rescheduleTarget.kind === 'program'
        ? rescheduleTarget.session.coachPlannedDate
        : rescheduleTarget.originalDate;
    const sessionTitle = rescheduleTarget.session.title;

    if (!overrideDoc) {
      setRescheduleTarget(null);
      return;
    }

    setRescheduleSaving(true);
    setRescheduleError(null);
    try {
      await resetMemberSessionDay(overrideDoc.id);
      setWeekAnchor(originalDate);
      if (compact && compactSelectedDayIso !== 'all') {
        setCompactSelectedDayIso(toLocalDateInputValue(originalDate));
      }
      setActionFeedback({
        type: 'success',
        text: `Séance « ${sessionTitle} » rétablie au ${formatFrenchDateLong(originalDate)}.`,
      });
      setRescheduleTarget(null);
    } catch (err) {
      setRescheduleError(
        formatScheduleErrorMessage(
          err,
          'Impossible de rétablir la date initiale de cette séance.'
        )
      );
    } finally {
      setRescheduleSaving(false);
    }
  };

  const handleCoachMarkSessionPaid = async (session: MemberScheduleSession) => {
    setActionFeedback(null);
    setPayingItemId(`custom-${session.id}`);
    try {
      await payMemberScheduleSession({
        session,
        method: 'onsite',
        isCoach: true,
      });
      setActionFeedback({
        type: 'success',
        text: `Paiement confirmé pour « ${session.title} ».`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de confirmer le paiement.',
      });
    } finally {
      setPayingItemId(null);
    }
  };

  const handleCoachMarkProgramPaid = async (program: TrainingProgram) => {
    setActionFeedback(null);
    setPayingItemId(`program-${program.id}`);
    try {
      await payTrainingProgram({
        program,
        method: 'onsite',
        isCoach: true,
      });
      setActionFeedback({
        type: 'success',
        text: `Paiement confirmé pour « ${program.title} ». La Semaine 1 vient d’être envoyée à l’adhérent (les semaines suivantes seront envoyées à la fin de chaque semaine) et le test VMA du Jour 1 est débloqué.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de confirmer le paiement du programme.',
      });
    } finally {
      setPayingItemId(null);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    if (mode !== 'coach') return;
    setActionFeedback(null);
    setDeletingId(sessionId);
    try {
      await deleteMemberScheduleSession(sessionId);
      setConfirmDeleteId(null);
      setActionFeedback({
        type: 'success',
        text: 'Séance retirée du planning personnalisé.',
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: formatScheduleErrorMessage(
          err,
          'Impossible de supprimer cette séance.'
        ),
      });
    } finally {
      setDeletingId(null);
    }
  };

  const renderEntryCard = (entry: WeeklyScheduleEntry, inDrawerCompact = false) => {
    const style = getDisciplineStyle(entry.discipline, disciplines);
    const iconKey = getDisciplineIconKey(entry.discipline, disciplines);
    const isEvent = entry.kind === 'event';
    const isProgram = entry.kind === 'program';
    const session = entry.customSession;
    const prog = entry.program;
    const progSession = entry.programSession;

    if (isProgram && prog && progSession) {
      const tpl = RUNNING_DISTANCE_TEMPLATES[prog.distance];
      const isFreeProgram = !prog.isPaid || prog.paymentStatus === 'free';
      const isPaid = prog.paymentStatus === 'paid';
      const hasAccess = isFreeProgram || isPaid;
      const isLockedForMember = mode === 'member' && !hasAccess;
      const canToggle = hasAccess || mode === 'coach';

      return (
        <div
          key={entry.id}
          className={`rounded-[10px] border p-2.5 text-xs transition-colors ${
            progSession.isRaceDay
              ? 'border-amber-300 bg-amber-50/55 dark:border-amber-500/45 dark:bg-amber-950/20'
              : progSession.isVmaTest
                ? 'border-sky-300 bg-sky-50/60 dark:border-sky-500/40 dark:bg-sky-500/10'
                : 'border-sky-200/90 bg-white dark:border-[#262626] dark:bg-[#161616]'
          } ${entry.attendedOrCompleted ? 'opacity-85' : ''}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Footprints
                className="h-3.5 w-3.5 shrink-0 text-sky-700 dark:text-sky-400"
                aria-hidden="true"
              />
              <span className="truncate text-[11px] font-semibold text-slate-700 dark:text-[#E5E5E5] tabular-nums">
                {formatTimeRange(entry.startDate, entry.durationMinutes)}
              </span>
            </div>

            {canToggle ? (
              <button
                type="button"
                disabled={togglingId === entry.id}
                onClick={() =>
                  void handleToggleProgramSessionCompleted(
                    prog,
                    progSession.key,
                    progSession.completed,
                    progSession.title
                  )
                }
                title={
                  progSession.isVmaTest
                    ? progSession.completed
                      ? 'Modifier mon test VMA'
                      : 'Passer / valider mon test VMA'
                    : progSession.completed
                      ? 'Marquer comme à faire'
                      : 'Valider ma séance'
                }
                aria-label={
                  progSession.isVmaTest
                    ? progSession.completed
                      ? 'Test VMA validé'
                      : 'Passer / valider mon test VMA'
                    : progSession.completed
                      ? `Marquer ${progSession.title} comme à faire`
                      : `Valider ${progSession.title}`
                }
                className={`inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-[8px] px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  progSession.completed
                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200/80 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/25'
                    : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:border-[#4ADE80]/40 dark:hover:text-[#4ADE80]'
                }`}
              >
                {progSession.completed ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Circle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {togglingId === entry.id
                    ? '...'
                    : progSession.completed
                      ? inDrawerCompact
                        ? 'Terminée'
                        : 'Validée'
                      : progSession.isVmaTest
                        ? 'Tester VMA'
                        : inDrawerCompact
                          ? 'À faire'
                          : 'Valider'}
                </span>
              </button>
            ) : (
              <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                <Lock className="h-3 w-3" aria-hidden="true" />
                {formatPriceEuros(prog.priceCents)}
              </span>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center justify-between gap-1.5">
            <p className="text-[10px] font-semibold text-sky-700 dark:text-sky-400 tabular-nums">
              Plan {tpl.shortLabel} ·{' '}
              {progSession.isVmaTest
                ? 'Test VMA'
                : `Sem. ${progSession.weekNumber}/${prog.durationWeeks || 12}`}{' '}
              · {progSession.focusLabel}
            </p>
            {mode === 'coach' && (() => {
              const delivery = deliveryByProgramId.get(prog.id);
              const weekWindow =
                progSession.weekNumber >= 1
                  ? delivery?.weeks[progSession.weekNumber - 1]
                  : undefined;
              if (!hasAccess) {
                return (
                  <span className="text-[9px] font-semibold text-amber-700 dark:text-amber-400">
                    Paiement requis
                  </span>
                );
              }
              if (progSession.isVmaTest) {
                return (
                  <span
                    className={`text-[9px] font-semibold ${
                      prog.vmaTestStatus === 'completed'
                        ? 'text-emerald-700 dark:text-[#4ADE80]'
                        : 'text-sky-700 dark:text-sky-400'
                    }`}
                  >
                    {prog.vmaTestStatus === 'completed'
                      ? 'VMA validée'
                      : 'Disponible'}
                  </span>
                );
              }
              if (delivery?.awaitingVma) {
                return (
                  <span className="text-[9px] font-semibold text-amber-700 dark:text-amber-400">
                    En attente du Test VMA
                  </span>
                );
              }
              if (weekWindow?.unlocked) {
                return (
                  <span className="text-[9px] font-semibold text-emerald-700 dark:text-[#4ADE80]">
                    {isFreeProgram ? 'Envoyée · Offert' : 'Envoyée'}
                  </span>
                );
              }
              if (weekWindow) {
                return (
                  <span className="text-[9px] font-medium text-slate-500 dark:text-[#8E8E8E] tabular-nums">
                    Envoi le {formatFrenchDateShort(new Date(weekWindow.unlockAtMs))} à {formatFrenchTime(new Date(weekWindow.unlockAtMs))}
                  </span>
                );
              }
              return null;
            })()}
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
            <p
              className={`font-display text-xs font-bold leading-snug text-slate-900 dark:text-[#E5E5E5] ${
                entry.attendedOrCompleted ? 'line-through decoration-slate-400 dark:decoration-[#525252]' : ''
              }`}
            >
              {progSession.title}
            </p>
            {progSession.isCustomized && (
              <span className="rounded-[6px] bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                Personnalisée
              </span>
            )}
          </div>

          <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-[#A3A3A3]">
            {progSession.targetPaceLabel}
          </p>

          {progSession.isMovedByMember && (
            <p className="mt-1 inline-flex items-center gap-1 rounded-[6px] bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 tabular-nums">
              <ArrowRightLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                Déplacée · prévu initialement le{' '}
                {formatFrenchDateShort(progSession.originalScheduledDate)}
              </span>
            </p>
          )}

          {prog.coachName && (
            <p className="mt-1 flex items-center gap-1 truncate text-[11px] text-slate-500 dark:text-[#8E8E8E]">
              <UserCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate">Coach : {prog.coachName}</span>
            </p>
          )}

          {isLockedForMember ? (
            <div className="mt-2 space-y-2">
              <div
                aria-disabled="true"
                className="rounded-[10px] border border-slate-200 bg-slate-100/80 p-2.5 text-slate-400 opacity-75 select-none pointer-events-none dark:border-[#262626] dark:bg-[#141414]/80 dark:text-[#737373] space-y-1"
              >
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-[#737373]">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Exercices &amp; description masqués</span>
                </p>
                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-[#737373]">
                  Programme personnalisé payant ({formatPriceEuros(prog.priceCents)}) : réglez pour débloquer le Test VMA, les exercices et la description de vos semaines ({deliveryByProgramId.get(prog.id)?.autoSendLabel ?? 'dimanche à 18h00'}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentTarget({ kind: 'program', program: prog })}
                className="inline-flex min-h-[30px] w-full items-center justify-center gap-1.5 rounded-[8px] bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] whitespace-nowrap cursor-pointer"
              >
                <CreditCard className="h-3 w-3" aria-hidden="true" />
                <span>Régler {formatPriceEuros(prog.priceCents)}</span>
              </button>
            </div>
          ) : (
            <>
              {!hasAccess && mode === 'coach' && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 dark:border-amber-800/70 dark:bg-amber-950/35">
                  <span className="text-[10px] font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
                    Paiement en attente · {formatPriceEuros(prog.priceCents)}
                  </span>
                  <button
                    type="button"
                    disabled={payingItemId === `program-${prog.id}`}
                    onClick={() => void handleCoachMarkProgramPaid(prog)}
                    className="rounded-[8px] bg-emerald-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {payingItemId === `program-${prog.id}`
                      ? 'Validation...'
                      : 'Valider paiement'}
                  </button>
                </div>
              )}

              {hasAccess && progSession.isVmaTest && prog.vmaTestStatus === 'pending' && (
                <div className="mt-2 rounded-[10px] border border-sky-200 bg-sky-50/80 p-2.5 dark:border-sky-800 dark:bg-sky-950/50">
                  <p className="text-[11px] font-semibold text-sky-950 dark:text-sky-100">
                    Test VMA requis : l’envoi du programme ({prog.durationWeeks || 12} sem.) reste en attente jusqu’à validation. Dès validation, la Semaine 1 est envoyée immédiatement, puis la semaine suivante chaque {deliveryByProgramId.get(prog.id)?.autoSendLabel ?? 'dimanche à 18h00'}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setVmaTestProgram(prog)}
                    className="mt-1.5 inline-flex min-h-[30px] w-full items-center justify-center gap-1.5 rounded-[8px] bg-sky-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 whitespace-nowrap cursor-pointer"
                  >
                    <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {mode === 'coach'
                        ? 'Saisir le test VMA'
                        : 'Passer / saisir mon test VMA'}
                    </span>
                  </button>
                </div>
              )}

              {progSession.exercises.length > 0 && (
                <div className="mt-2 space-y-1.5 rounded-[10px] border border-slate-100 bg-slate-50/80 p-2 dark:border-[#262626] dark:bg-[#1F1F1F]">
                  {progSession.exercises.map((ex, idx) => {
                    const blockSec = estimateExerciseBlockSeconds(ex);
                    const libDetails = findExerciseLibraryDetails(ex, exercises);
                    return (
                      <div
                        key={`${ex.exerciseId}-${idx}`}
                        className="rounded-[8px] border border-slate-200/80 bg-white px-2 py-1.5 dark:border-[#262626] dark:bg-[#161616]"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="flex min-w-0 items-center gap-1.5 font-semibold text-[11px] leading-snug text-slate-900 dark:text-[#E5E5E5]">
                            <span className="inline-flex h-4 shrink-0 items-center justify-center rounded-[4px] bg-slate-900 px-1 text-[9px] font-bold text-white tabular-nums dark:bg-[#4ADE80] dark:text-[#0A0A0A]">
                              Bloc {idx + 1}
                            </span>
                            <span className="truncate">{ex.name}</span>
                          </p>
                          {blockSec > 0 && (
                            <span className="shrink-0 text-[9px] font-semibold text-slate-500 tabular-nums dark:text-[#8E8E8E]">
                              ~{formatClockMmSs(blockSec)}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10px] font-medium text-emerald-700 dark:text-[#4ADE80] tabular-nums">
                          {formatExerciseParamsSummary(ex)}
                        </p>
                        {ex.notes && (
                          <p className="mt-0.5 text-[10px] italic text-slate-500 dark:text-[#8E8E8E]">
                            {ex.notes}
                          </p>
                        )}
                        {libDetails?.description && (
                          <div className="mt-1.5 rounded-[6px] border border-slate-100 bg-slate-50/80 px-2 py-1 text-[10px] leading-relaxed text-slate-600 dark:border-[#262626] dark:bg-[#191919] dark:text-[#A3A3A3]">
                            <span className="font-semibold text-slate-700 dark:text-[#E5E5E5]">
                              Exécution &amp; posture :
                            </span>{' '}
                            {libDetails.description}
                            {libDetails.intensityHint && (
                              <span className="mt-0.5 block text-[9px] font-medium text-emerald-700 dark:text-[#4ADE80]">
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

              {progSession.coachNotes && (
                <p className="mt-1.5 rounded-[8px] bg-slate-50 px-2 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:bg-[#1F1F1F] dark:text-[#A3A3A3]">
                  {progSession.coachNotes}
                </p>
              )}

              <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2 dark:border-[#262626]">
                <button
                  type="button"
                  onClick={() =>
                    openRescheduleModal({
                      kind: 'program',
                      program: prog,
                      session: progSession,
                    })
                  }
                  className="inline-flex min-h-[28px] items-center gap-1 rounded-[8px] border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-900 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:border-sky-500/40 dark:hover:bg-sky-950/40 whitespace-nowrap cursor-pointer"
                >
                  <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {progSession.isMovedByMember ? 'Changer le jour' : 'Déplacer'}
                  </span>
                </button>

                <div className="flex flex-wrap items-center gap-1.5">
                  {isPaid && !isFreeProgram && mode === 'member' && (
                    <button
                      type="button"
                      onClick={() => setPaymentTarget({ kind: 'program', program: prog })}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5] whitespace-nowrap cursor-pointer"
                    >
                      <Receipt className="h-3 w-3" aria-hidden="true" />
                      <span>Reçu ({formatPriceEuros(prog.priceCents)})</span>
                    </button>
                  )}

                  {mode === 'coach' && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProgramSessionTarget({
                          programId: prog.id,
                          sessionKey: progSession.key,
                        })
                      }
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-[8px] border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200 dark:hover:bg-sky-900/60 whitespace-nowrap cursor-pointer"
                    >
                      <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
                      <span>Modifier les exercices</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      );
    }

    const isCoachPaidSession =
      !isEvent &&
      Boolean(session) &&
      session!.createdByRole === 'coach' &&
      Boolean(session!.isPaid);
    const isUnpaidCoachSession =
      isCoachPaidSession && session!.paymentStatus !== 'paid';
    const isLockedCustomForMember = mode === 'member' && isUnpaidCoachSession;

    return (
      <div
        key={entry.id}
        className={`rounded-[10px] border p-2.5 text-xs transition-colors ${
          isEvent
            ? 'border-emerald-200/90 bg-emerald-50/50 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10'
            : 'border-slate-200 bg-white dark:border-[#262626] dark:bg-[#161616]'
        } ${entry.attendedOrCompleted ? 'opacity-85' : ''}`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className={`shrink-0 ${style.text}`} aria-hidden="true">
              <DisciplineIcon
                iconKey={iconKey}
                className="h-3.5 w-3.5"
              />
            </span>
            <span className="truncate text-[11px] font-semibold text-slate-700 dark:text-[#E5E5E5] tabular-nums">
              {formatTimeRange(entry.startDate, entry.durationMinutes)}
            </span>
          </div>

          {!isEvent && session && !isLockedCustomForMember && (
            <button
              type="button"
              disabled={togglingId === session.id}
              onClick={() => void handleToggleCompleted(session)}
              title={
                session.completed
                  ? 'Marquer comme à faire'
                  : 'Valider ma séance'
              }
              aria-label={
                session.completed
                  ? `Marquer ${session.title} comme à faire`
                  : `Valider ${session.title}`
              }
              className={`inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-[8px] px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                session.completed
                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200/80 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/25'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:border-[#4ADE80]/40 dark:hover:text-[#4ADE80]'
              }`}
            >
              {session.completed ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Circle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {togglingId === session.id
                  ? '...'
                  : session.completed
                    ? inDrawerCompact
                      ? 'Terminée'
                      : 'Validée'
                    : inDrawerCompact
                      ? 'À faire'
                      : 'Valider'}
              </span>
            </button>
          )}

          {!isEvent && session && isLockedCustomForMember && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
              <Lock className="h-3 w-3" aria-hidden="true" />
              {formatPriceEuros(session.priceCents ?? 900)}
            </span>
          )}

          {isEvent && (() => {
            const eventReg = entry.registration;
            const eventEndMs =
              entry.startDate.getTime() + entry.durationMinutes * 60 * 1000;
            const canValidateEventNow =
              mode === 'member' &&
              Boolean(onValidateEventSession) &&
              Boolean(eventReg) &&
              !entry.attendedOrCompleted &&
              eventReg?.status === 'confirmed' &&
              !eventReg.isArchivedStat &&
              eventReg.email.trim().toLowerCase() === memberEmailLower &&
              nowMs >= eventEndMs - 2 * 60 * 1000;
            const isValidatingEvent =
              togglingId === entry.id ||
              (Boolean(eventReg?.id) && validatingEventRegId === eventReg?.id);
            const isOngoingEvent =
              !entry.attendedOrCompleted &&
              nowMs >= entry.startDate.getTime() &&
              !canValidateEventNow;

            if (canValidateEventNow) {
              return (
                <button
                  type="button"
                  disabled={isValidatingEvent}
                  onClick={() => void handleValidateEventEntry(entry)}
                  aria-label={`Valider ma séance ${entry.title}`}
                  className="inline-flex min-h-[26px] shrink-0 items-center gap-1 rounded-[8px] bg-emerald-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>{isValidatingEvent ? 'Validation...' : 'Valider'}</span>
                </button>
              );
            }

            if (entry.attendedOrCompleted) {
              return (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-[8px] bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80] tabular-nums">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>Validée</span>
                </span>
              );
            }

            return (
              <span className="shrink-0 text-[10px] font-semibold text-emerald-700 dark:text-[#4ADE80] tabular-nums">
                {isOngoingEvent ? 'En cours' : 'Inscrit'}
              </span>
            );
          })()}
        </div>

        <p
          className={`mt-1 font-display text-xs font-bold leading-snug text-slate-900 dark:text-[#E5E5E5] ${
            entry.attendedOrCompleted ? 'line-through decoration-slate-400 dark:decoration-[#525252]' : ''
          }`}
        >
          {entry.title}
        </p>

        <p className="mt-0.5 truncate text-[11px] font-medium text-slate-600 dark:text-[#A3A3A3]">
          {entry.discipline}
          {isEvent
            ? ' · Événement inscrit'
            : session?.createdByRole === 'coach'
              ? ` · Programme coach${
                  isCoachPaidSession
                    ? ` · ${
                        session.paymentStatus === 'paid'
                          ? `Réglé ${formatPriceEuros(session.priceCents ?? 900)}`
                          : `À régler ${formatPriceEuros(session.priceCents ?? 900)}`
                      }`
                    : ' · Offert'
                }`
              : ' · Programme perso'}
        </p>

        {(entry.coachName || entry.location) && (
          <div className="mt-1 space-y-0.5 text-[11px] text-slate-500 dark:text-[#8E8E8E]">
            {entry.coachName && (
              <p className="flex items-center gap-1 truncate">
                <UserCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">Coach : {entry.coachName}</span>
              </p>
            )}
            {entry.location && (
              <p className="flex items-center gap-1 truncate">
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{entry.location}</span>
              </p>
            )}
          </div>
        )}

        {!isEvent &&
          entry.customMoveOverrideDoc &&
          entry.originalStartDate &&
          !isLockedCustomForMember && (
            <p className="mt-1 inline-flex items-center gap-1 rounded-[6px] bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 tabular-nums">
              <ArrowRightLeft className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                Déplacée · prévu le {formatFrenchDateShort(entry.originalStartDate)}
              </span>
            </p>
          )}

        {!isEvent && session?.objective && !isLockedCustomForMember && (
          <p className="mt-1 inline-flex max-w-full items-center gap-1 rounded-[8px] bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]">
            <Target className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="truncate">{session.objective}</span>
          </p>
        )}

        {isLockedCustomForMember && session ? (
          <div className="mt-2 space-y-2">
            <div
              aria-disabled="true"
              className="rounded-[10px] border border-slate-200 bg-slate-100/80 p-2.5 text-slate-400 opacity-75 select-none pointer-events-none dark:border-[#262626] dark:bg-[#141414]/80 dark:text-[#737373] space-y-1"
            >
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 dark:text-[#737373]">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Exercices &amp; description masqués</span>
              </p>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-[#737373]">
                Séance personnalisée payante ({formatPriceEuros(session.priceCents ?? 900)}) : réglez pour débloquer les exercices du programme et la description.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPaymentTarget({ kind: 'session', session })}
              className="inline-flex min-h-[30px] w-full items-center justify-center gap-1.5 rounded-[8px] bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] whitespace-nowrap cursor-pointer"
            >
              <CreditCard className="h-3 w-3" aria-hidden="true" />
              <span>Régler {formatPriceEuros(session.priceCents ?? 900)}</span>
            </button>
          </div>
        ) : (
          <>
            {!isEvent &&
              session &&
              mode === 'coach' &&
              isUnpaidCoachSession && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 dark:border-amber-800/70 dark:bg-amber-950/35">
                  <span className="text-[10px] font-semibold text-amber-900 dark:text-amber-200 tabular-nums">
                    À régler · {formatPriceEuros(session.priceCents ?? 900)}
                  </span>
                  <button
                    type="button"
                    disabled={payingItemId === `custom-${session.id}`}
                    onClick={() => void handleCoachMarkSessionPaid(session)}
                    className="rounded-[8px] bg-emerald-700 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    {payingItemId === `custom-${session.id}`
                      ? 'Confirmation...'
                      : 'Confirmer paiement'}
                  </button>
                </div>
              )}

            {!isEvent && session?.exercises && session.exercises.length > 0 && (
              <div className="mt-2 space-y-1.5 rounded-[10px] border border-slate-100 bg-slate-50/80 p-2 dark:border-[#262626] dark:bg-[#1F1F1F]">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-[#8E8E8E] tabular-nums">
                  {session.exercises.length} bloc
                  {session.exercises.length > 1 ? 's' : ''} d’exercices
                </p>
                <div className="space-y-1.5">
                  {session.exercises.map((ex, idx) => {
                    const catMeta = getExerciseCategoryMeta(ex.category);
                    const blockSec = estimateExerciseBlockSeconds(ex);
                    const libDetails = findExerciseLibraryDetails(ex, exercises);
                    return (
                      <div
                        key={`${ex.exerciseId || ex.name}-${idx}`}
                        className="rounded-[8px] border border-slate-200/80 bg-white px-2 py-1.5 dark:border-[#262626] dark:bg-[#161616]"
                      >
                        <div className="flex items-start justify-between gap-1.5">
                          <p className="flex min-w-0 items-center gap-1.5 font-semibold text-[11px] leading-snug text-slate-900 dark:text-[#E5E5E5]">
                            <span className="inline-flex h-4 shrink-0 items-center justify-center rounded-[4px] bg-slate-900 px-1 text-[9px] font-bold text-white tabular-nums dark:bg-[#4ADE80] dark:text-[#0A0A0A]">
                              Bloc {idx + 1}
                            </span>
                            <span className="truncate">{ex.name}</span>
                          </p>
                          <div className="flex shrink-0 items-center gap-1">
                            {blockSec > 0 && (
                              <span className="text-[9px] font-semibold text-slate-500 tabular-nums dark:text-[#8E8E8E]">
                                ~{formatClockMmSs(blockSec)}
                              </span>
                            )}
                            <span
                              className={`shrink-0 rounded-[6px] px-1 py-0.5 text-[9px] font-semibold ${catMeta.badgeClass}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                          </div>
                        </div>
                        <p className="mt-0.5 text-[10px] font-medium leading-relaxed text-emerald-700 dark:text-[#4ADE80] tabular-nums">
                          {formatExerciseParamsSummary(ex)}
                        </p>
                        {ex.notes && (
                          <p className="mt-0.5 text-[10px] italic text-slate-500 dark:text-[#8E8E8E]">
                            {ex.notes}
                          </p>
                        )}
                        {libDetails?.description && (
                          <div className="mt-1.5 rounded-[6px] border border-slate-100 bg-slate-50/80 px-2 py-1 text-[10px] leading-relaxed text-slate-600 dark:border-[#262626] dark:bg-[#191919] dark:text-[#A3A3A3]">
                            <span className="font-semibold text-slate-700 dark:text-[#E5E5E5]">
                              Exécution &amp; posture :
                            </span>{' '}
                            {libDetails.description}
                            {libDetails.intensityHint && (
                              <span className="mt-0.5 block text-[9px] font-medium text-emerald-700 dark:text-[#4ADE80]">
                                Repère : {libDetails.intensityHint}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {!isEvent && entry.notes && (
              <p className="mt-1.5 line-clamp-3 whitespace-pre-line rounded-[8px] bg-slate-50 px-2 py-1.5 text-[11px] leading-relaxed text-slate-600 dark:bg-[#1F1F1F] dark:text-[#A3A3A3]">
                {entry.notes}
              </p>
            )}
          </>
        )}

        {/* Footer actions */}
        {isEvent && (() => {
          const eventReg = entry.registration;
          const eventEndMs =
            entry.startDate.getTime() + entry.durationMinutes * 60 * 1000;
          const canValidateEventNow =
            mode === 'member' &&
            Boolean(onValidateEventSession) &&
            Boolean(eventReg) &&
            !entry.attendedOrCompleted &&
            eventReg?.status === 'confirmed' &&
            !eventReg.isArchivedStat &&
            eventReg.email.trim().toLowerCase() === memberEmailLower &&
            nowMs >= eventEndMs - 2 * 60 * 1000;
          const isValidatingEvent =
            togglingId === entry.id ||
            (Boolean(eventReg?.id) && validatingEventRegId === eventReg?.id);
          if (!canValidateEventNow && !(entry.matchedEvent && onSelectEvent)) {
            return null;
          }
          return (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-200/60 pt-1.5 dark:border-[#4ADE80]/20">
              {canValidateEventNow ? (
                <button
                  type="button"
                  disabled={isValidatingEvent}
                  onClick={() => void handleValidateEventEntry(entry)}
                  className="inline-flex min-h-[26px] items-center gap-1 rounded-[8px] bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                >
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  <span>
                    {isValidatingEvent ? 'Validation...' : 'Valider ma séance'}
                  </span>
                </button>
              ) : (
                <span />
              )}
              {entry.matchedEvent && onSelectEvent && (
                <button
                  type="button"
                  onClick={() => onSelectEvent(entry.matchedEvent!)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 dark:text-[#4ADE80] dark:hover:text-[#22C55E] whitespace-nowrap cursor-pointer"
                >
                  <span>Voir la séance</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })()}

        {!isEvent && session && !isLockedCustomForMember && (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-1.5 dark:border-[#262626]">
            {mode === 'member' ? (
              <button
                type="button"
                onClick={() =>
                  openRescheduleModal({
                    kind: 'custom',
                    session,
                    currentDate: entry.startDate,
                    originalDate: entry.originalStartDate ?? session.startAt.toDate(),
                    existingOverrideDoc: entry.customMoveOverrideDoc,
                  })
                }
                className="inline-flex min-h-[26px] items-center gap-1 rounded-[8px] border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-900 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:border-sky-500/40 dark:hover:bg-sky-950/40 whitespace-nowrap cursor-pointer"
              >
                <ArrowRightLeft className="h-3 w-3" aria-hidden="true" />
                <span>
                  {entry.customMoveOverrideDoc ? 'Changer le jour' : 'Déplacer'}
                </span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {isCoachPaidSession && session.paymentStatus === 'paid' && (
                <button
                  type="button"
                  onClick={() => setPaymentTarget({ kind: 'session', session })}
                  className="inline-flex items-center gap-1 rounded-[8px] px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50 dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/15 whitespace-nowrap cursor-pointer"
                >
                  <Receipt className="h-3 w-3" aria-hidden="true" />
                  <span>Reçu</span>
                </button>
              )}

              {mode === 'coach' &&
                (confirmDeleteId === session.id ? (
                  <>
                    <button
                      type="button"
                      disabled={deletingId === session.id}
                      onClick={() => void handleDeleteSession(session.id)}
                      className="rounded-[8px] bg-rose-600 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-700 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      {deletingId === session.id ? 'Suppr...' : 'Confirmer'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="rounded-[8px] border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] whitespace-nowrap cursor-pointer"
                    >
                      Annuler
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditForm(session)}
                      aria-label={`Modifier ${session.title}`}
                      className="inline-flex items-center gap-1 rounded-[8px] px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A3A3A3] dark:hover:bg-[#1F1F1F] dark:hover:text-[#E5E5E5] whitespace-nowrap cursor-pointer"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                      <span>Modifier</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(session.id)}
                      aria-label={`Supprimer ${session.title}`}
                      className="inline-flex items-center gap-1 rounded-[8px] px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:text-[#8E8E8E] dark:hover:bg-rose-950/60 dark:hover:text-rose-300 whitespace-nowrap cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Suppr.</span>
                    </button>
                  </>
                ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const compactVisibleDays = useMemo(() => {
    if (compactSelectedDayIso === 'all') return weekDays;
    return weekDays.filter(
      (d) => toLocalDateInputValue(d) === compactSelectedDayIso
    );
  }, [weekDays, compactSelectedDayIso]);

  return (
    <div className="rounded-[16px] border border-slate-200 bg-white p-4 dark:border-[#262626] dark:bg-[#161616] sm:p-5">
      {/* Header */}
      <div
        className={`flex items-start justify-between gap-3 ${
          expanded ? 'border-b border-slate-100 pb-4 dark:border-[#262626]' : ''
        }`}
      >
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-emerald-50 text-emerald-700 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]">
            <CalendarCheck2 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-[#E5E5E5]">
              {mode === 'coach'
                ? 'Planning hebdomadaire personnalisé'
                : 'Mon planning de la semaine'}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8E8E8E]">
              {mode === 'coach'
                ? 'Programme personnalisé hors événements publics + séances auxquelles l’adhérent s’est inscrit.'
                : 'Retrouvez sur la semaine vos événements inscrits et votre programme personnalisé avec un coach.'}
            </p>
            <p className="mt-1 text-[11px] font-medium text-slate-600 dark:text-[#A3A3A3] tabular-nums">
              Semaine {weekNumber} ({weekRangeLabel}) · {weekCounts.total}{' '}
              séance{weekCounts.total > 1 ? 's' : ''} ({weekCounts.events}{' '}
              événement{weekCounts.events > 1 ? 's' : ''}, {weekCounts.custom}{' '}
              perso, {weekCounts.programs} plan running)
              {weekCounts.total > 0 && (
                <span className="ml-1.5 font-semibold text-emerald-700 dark:text-[#4ADE80]">
                  · {weekCounts.completed}/{weekCounts.total} validée
                  {weekCounts.completed > 1 ? 's' : ''}
                </span>
              )}
              {memberPrograms.length > 0 && (
                <span className="ml-1.5 font-semibold text-sky-700 dark:text-sky-400">
                  · {memberPrograms.length} programme
                  {memberPrograms.length > 1 ? 's' : ''} running attribué
                  {memberPrograms.length > 1 ? 's' : ''}
                </span>
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-controls={`weekly-schedule-${mode}`}
          aria-label={
            expanded
              ? 'Replier le planning hebdomadaire'
              : 'Déplier le planning hebdomadaire'
          }
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5] cursor-pointer"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${
              expanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {expanded && (
        <div id={`weekly-schedule-${mode}`} className="mt-4 space-y-4">
          {mode === 'member' && newlySentProgramAlerts.length > 0 && (
            <div className="space-y-2">
              {newlySentProgramAlerts.map(({ program, delivery, unlockedWeekWindow }) => (
                <div
                  key={`sent-alert-${program.id}-${delivery.unlockedWeeks}`}
                  role="status"
                  className="flex flex-col gap-2.5 rounded-[12px] border border-emerald-200 bg-emerald-50/90 p-3.5 text-xs text-emerald-950 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#E5E5E5] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <BellRing
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-[#4ADE80]"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="font-bold">
                        Semaine {delivery.unlockedWeeks}/{delivery.totalWeeks} envoyée ·{' '}
                        {program.title}
                      </p>
                      <p className="mt-0.5 text-emerald-800 dark:text-[#A3A3A3]">
                        {delivery.unlockedWeeks === 1
                          ? 'Test VMA validé : la Semaine 1 est envoyée dans votre planning.'
                          : `Nouvelle semaine disponible : vos séances de la semaine ${delivery.unlockedWeeks} viennent d’être envoyées.`}
                        {delivery.nextWeekNumber && delivery.nextUnlockAtMs
                          ? ` Prochain envoi : Semaine ${delivery.nextWeekNumber} le ${formatFrenchDateLong(new Date(delivery.nextUnlockAtMs))} à ${formatFrenchTime(new Date(delivery.nextUnlockAtMs))}.`
                          : ' Dernière semaine du programme envoyée !'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setFilter('all');
                        setWeekAnchor(unlockedWeekWindow.firstSessionDate);
                        acknowledgeProgramWeek(program.id, delivery.unlockedWeeks);
                      }}
                      className="inline-flex min-h-[32px] items-center rounded-[10px] bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] whitespace-nowrap cursor-pointer"
                    >
                      Voir la semaine {delivery.unlockedWeeks}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        acknowledgeProgramWeek(program.id, delivery.unlockedWeeks)
                      }
                      aria-label="Fermer la notification de semaine envoyée"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-emerald-800 hover:bg-emerald-100 dark:text-[#A3A3A3] dark:hover:bg-[#1F1F1F] dark:hover:text-[#E5E5E5] cursor-pointer"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {memberPrograms.length > 0 && (
            <div className="rounded-[12px] border border-sky-200 bg-sky-50/60 p-3 dark:border-[#262626] dark:bg-[#1F1F1F] space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold text-sky-950 dark:text-[#E5E5E5]">
                  <Footprints className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                  <span>
                    {memberPrograms.length === 1
                      ? 'Programme running attribué (envoi semaine par semaine)'
                      : `${memberPrograms.length} programmes running attribués`}
                  </span>
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {memberPrograms.map((prog) => {
                  const tpl = RUNNING_DISTANCE_TEMPLATES[prog.distance];
                  const delivery = deliveryByProgramId.get(prog.id);
                  const isFreeProgram = !prog.isPaid || prog.paymentStatus === 'free';
                  const isPaid = prog.paymentStatus === 'paid';
                  const hasAccess = isFreeProgram || isPaid;
                  const totalSessions = prog.durationWeeks * prog.sessionsPerWeek;
                  const doneCount = prog.completedSessionKeys?.length ?? 0;
                  const startDate = prog.startAt.toDate();
                  const currentWeekFirstDate =
                    delivery && delivery.unlockedWeeks > 0
                      ? delivery.weeks[delivery.unlockedWeeks - 1]?.firstSessionDate ?? startDate
                      : startDate;
                  const predictionReport =
                    hasAccess && prog.vmaTestStatus === 'completed' && prog.vmaKmh > 0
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
                      className="flex flex-col justify-between gap-2 rounded-[10px] border border-sky-200/80 bg-white p-2.5 text-xs dark:border-[#262626] dark:bg-[#161616]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-semibold uppercase text-sky-700 dark:text-sky-400 tabular-nums">
                            {tpl.shortLabel} · {prog.durationWeeks} sem. · {prog.sessionsPerWeek} séances/sem. · Jour 1 : {formatFrenchDateShort(startDate)}
                            {prog.goalAt
                              ? ` · Jour J : ${formatFrenchDateShort(prog.goalAt.toDate())}`
                              : ''}
                          </p>
                          <p className="mt-0.5 truncate font-display text-xs font-bold text-slate-900 dark:text-[#E5E5E5]">
                            {prog.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                            Coach : {prog.coachName} · {doneCount}/{totalSessions} séances
                          </p>
                          {predictionReport && (
                            <p
                              className={`mt-0.5 text-[10px] font-semibold tabular-nums ${
                                predictionReport.verdict === 'achievable_now'
                                  ? 'text-emerald-700 dark:text-[#4ADE80]'
                                  : predictionReport.verdict === 'achievable_with_plan'
                                    ? 'text-sky-700 dark:text-sky-400'
                                    : predictionReport.verdict === 'ambitious'
                                      ? 'text-amber-700 dark:text-amber-400'
                                      : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              VMA {prog.vmaKmh.toFixed(1)} km/h · Prédiction{' '}
                              {formatDurationHMS(predictionReport.projectedEndSeconds)} (
                              {predictionReport.verdictShortLabel})
                            </p>
                          )}
                          {delivery && (
                            <p
                              className={`mt-0.5 text-[10px] font-semibold tabular-nums ${
                                !delivery.hasAccess || delivery.awaitingVma
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-emerald-700 dark:text-[#4ADE80]'
                              }`}
                            >
                              {!delivery.hasAccess
                                ? 'Test VMA puis Semaine 1 dès le paiement'
                                : delivery.awaitingVma
                                  ? `Envoi en attente du Test VMA (Sem. 1 dès validation, puis ${delivery.autoSendShortLabel})`
                                  : delivery.allWeeksReleased
                                    ? `Toutes les semaines envoyées (${delivery.totalWeeks}/${delivery.totalWeeks})`
                                    : `Semaine ${delivery.unlockedWeeks}/${delivery.totalWeeks} envoyée · Sem. ${delivery.nextWeekNumber} le ${formatFrenchDateShort(new Date(delivery.nextUnlockAtMs!))} à ${formatFrenchTime(new Date(delivery.nextUnlockAtMs!))}`}
                            </p>
                          )}
                        </div>
                        <span
                          className={`shrink-0 text-[10px] font-bold tabular-nums ${
                            hasAccess
                              ? 'text-emerald-700 dark:text-[#4ADE80]'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {isFreeProgram
                            ? 'Offert · Gratuit'
                            : isPaid
                              ? 'Payé'
                              : `À régler · ${formatPriceEuros(prog.priceCents)}`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setFilter('all');
                            setWeekAnchor(
                              mode === 'member' && delivery?.awaitingVma
                                ? new Date(nowMs)
                                : delivery && delivery.unlockedWeeks >= 1
                                  ? delivery.weeks[0]?.firstSessionDate ?? startDate
                                  : startDate
                            );
                          }}
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-[8px] border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] whitespace-nowrap cursor-pointer"
                        >
                          <span>
                            {mode === 'member' && delivery?.awaitingVma
                              ? 'Voir le Test VMA'
                              : 'Voir Semaine 1'}
                          </span>
                        </button>

                        {delivery && delivery.hasAccess && delivery.unlockedWeeks > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setFilter('all');
                              setWeekAnchor(currentWeekFirstDate);
                            }}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-[8px] border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200 whitespace-nowrap cursor-pointer"
                          >
                            <span>Semaine {delivery.unlockedWeeks} (en cours)</span>
                          </button>
                        )}

                        {!hasAccess && mode === 'member' && (
                          <button
                            type="button"
                            onClick={() => setPaymentTarget({ kind: 'program', program: prog })}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-[8px] bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] whitespace-nowrap cursor-pointer"
                          >
                            <CreditCard className="h-3 w-3" aria-hidden="true" />
                            <span>Régler {formatPriceEuros(prog.priceCents)}</span>
                          </button>
                        )}

                        {!hasAccess && mode === 'coach' && (
                          <button
                            type="button"
                            disabled={payingItemId === `program-${prog.id}`}
                            onClick={() => void handleCoachMarkProgramPaid(prog)}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-[8px] bg-emerald-700 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                          >
                            <span>
                              {payingItemId === `program-${prog.id}`
                                ? 'Validation...'
                                : 'Valider paiement'}
                            </span>
                          </button>
                        )}

                        {hasAccess && prog.vmaTestStatus === 'pending' && (
                          <button
                            type="button"
                            onClick={() => setVmaTestProgram(prog)}
                            className="inline-flex min-h-[28px] items-center gap-1 rounded-[8px] bg-sky-700 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-sky-800 whitespace-nowrap cursor-pointer"
                          >
                            <Gauge className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {mode === 'coach' ? 'Saisir VMA' : 'Passer test VMA'}
                            </span>
                          </button>
                        )}

                        {hasAccess && (
                          <button
                            type="button"
                            aria-expanded={isPredictionExpanded}
                            onClick={() =>
                              setExpandedPredictionProgramIds((prev) => ({
                                ...prev,
                                [prog.id]: !prev[prog.id],
                              }))
                            }
                            className={`inline-flex min-h-[28px] items-center gap-1 rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap cursor-pointer ${
                              isPredictionExpanded
                                ? 'border-emerald-600 bg-emerald-700 text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                                : predictionReport &&
                                    (predictionReport.verdict === 'ambitious' ||
                                      predictionReport.verdict === 'unrealistic')
                                  ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626]'
                            }`}
                          >
                            <Gauge className="h-3 w-3" aria-hidden="true" />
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
                        )}
                      </div>

                      {hasAccess && isPredictionExpanded && (
                        <div className="mt-1 border-t border-slate-100 pt-2 dark:border-[#262626]">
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
                            canEditTargetTime={hasAccess && prog.status !== 'completed'}
                            onUpdateTargetTime={async (nextSeconds) => {
                              await updateTrainingProgramTargetTime({
                                program: prog,
                                targetTimeSeconds: nextSeconds,
                                isCoach: mode === 'coach',
                              });
                              setActionFeedback({
                                type: 'success',
                                text: `Objectif chrono mis à jour : ${formatDurationHMS(nextSeconds)}.`,
                              });
                            }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Toolbar: Week Navigation + Source Filter + Actions */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-[10px] border border-slate-200 bg-slate-50 p-0.5 dark:border-[#262626] dark:bg-[#1F1F1F]">
                <button
                  type="button"
                  onClick={() =>
                    setWeekAnchor(
                      new Date(
                        weekAnchor.getFullYear(),
                        weekAnchor.getMonth(),
                        weekAnchor.getDate() - 7
                      )
                    )
                  }
                  aria-label="Semaine précédente"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-slate-600 hover:bg-white hover:text-slate-900 dark:text-[#A3A3A3] dark:hover:bg-[#161616] dark:hover:text-[#E5E5E5] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setWeekAnchor(new Date())}
                  className="min-h-[32px] rounded-[8px] px-2.5 text-xs font-semibold text-slate-800 hover:bg-white dark:text-[#E5E5E5] dark:hover:bg-[#161616] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Cette semaine
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setWeekAnchor(
                      new Date(
                        weekAnchor.getFullYear(),
                        weekAnchor.getMonth(),
                        weekAnchor.getDate() + 7
                      )
                    )
                  }
                  aria-label="Semaine suivante"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-slate-600 hover:bg-white hover:text-slate-900 dark:text-[#A3A3A3] dark:hover:bg-[#161616] dark:hover:text-[#E5E5E5] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div
                role="group"
                aria-label="Filtrer les séances de la semaine"
                className="inline-flex flex-wrap items-center gap-1 rounded-[10px] bg-slate-100 p-1 dark:bg-[#1F1F1F]"
              >
                {(
                  [
                    { id: 'all', label: `Tout (${weekCounts.total})` },
                    {
                      id: 'events',
                      label: `Événements inscrits (${weekCounts.events})`,
                    },
                    {
                      id: 'custom',
                      label: `Séances perso (${weekCounts.custom})`,
                    },
                    {
                      id: 'programs',
                      label: `Programmes 5–42 km (${weekCounts.programs})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`min-h-[30px] rounded-[8px] px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      filter === tab.id
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-[#161616] dark:text-[#E5E5E5]'
                        : 'text-slate-600 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {mode === 'coach' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setActionFeedback(null);
                      setIsFormOpen(false);
                      setRunningProgramModalOpen(true);
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Programme 5–42 km</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActionFeedback(null);
                      setIsFormOpen(false);
                      setProgramBuilderState({ open: true, editingSession: null });
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:border dark:border-[#262626] dark:hover:bg-[#262626] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Programme (bibliothèque)</span>
                  </button>
                </>
              )}
              {mode === 'member' && onRequestCoachProgram && (
                <button
                  type="button"
                  onClick={() => {
                    if (coachDirectory.length > 0) {
                      setCoachPricingModalOpen(true);
                    } else {
                      onRequestCoachProgram(undefined);
                    }
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageSquare
                    className="h-3.5 w-3.5 text-emerald-700 dark:text-[#4ADE80]"
                    aria-hidden="true"
                  />
                  <span>Coachs, tarifs &amp; programme</span>
                </button>
              )}
              {mode === 'coach' && (
                <button
                  type="button"
                  onClick={() => {
                    const defaultTarget =
                      today.getTime() >= weekStartMs && today.getTime() <= weekEndMs
                        ? today
                        : weekDays[0];
                    openCreateForm(defaultTarget);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ajouter une séance perso</span>
                </button>
              )}
            </div>
          </div>

          {actionFeedback && (
            <div
              role="status"
              className={`rounded-[10px] border p-3 text-xs ${
                actionFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#E5E5E5]'
                  : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
              }`}
            >
              {actionFeedback.text}
            </div>
          )}

          {/* Add / Edit Personalized Session Inline Form (Coach-only) */}
          {mode === 'coach' && isFormOpen && (
            <form
              ref={formContainerRef}
              onSubmit={handleSubmitForm}
              className="rounded-[12px] border border-emerald-200 bg-emerald-50/40 p-4 dark:border-[#262626] dark:bg-[#1F1F1F] space-y-3.5"
            >
              <div className="flex items-center justify-between gap-2 border-b border-emerald-200/70 pb-2.5 dark:border-[#262626]">
                <div className="flex items-center gap-2 min-w-0">
                  <Dumbbell
                    className="h-4 w-4 shrink-0 text-emerald-700 dark:text-[#4ADE80]"
                    aria-hidden="true"
                  />
                  <h4 className="font-display text-sm font-bold text-slate-900 dark:text-[#E5E5E5] truncate">
                    {editingSession
                      ? 'Modifier la séance personnalisée'
                      : `Nouvelle séance sur mesure pour ${memberName}`}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setEditingSession(null);
                  }}
                  aria-label="Fermer le formulaire"
                  className="flex h-8 w-8 items-center justify-center rounded-[8px] text-slate-500 hover:bg-white hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:bg-[#161616] dark:hover:text-[#E5E5E5] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={`sched-title-${mode}`}
                    className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                  >
                    Titre de la séance *
                  </label>
                  <input
                    ref={titleInputRef}
                    id={`sched-title-${mode}`}
                    type="text"
                    required
                    minLength={VALIDATION_LIMITS.TITLE_MIN}
                    maxLength={VALIDATION_LIMITS.TITLE_MAX}
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Ex. Renforcement haut du corps, Footing Z2..."
                    className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80] dark:focus:ring-[#4ADE80]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`sched-discipline-${mode}`}
                    className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                  >
                    Discipline *
                  </label>
                  <select
                    id={`sched-discipline-${mode}`}
                    value={formDiscipline}
                    onChange={(e) => setFormDiscipline(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80] dark:focus:ring-[#4ADE80]/20"
                  >
                    {disciplineOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor={`sched-date-${mode}`}
                    className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                  >
                    Date *
                  </label>
                  <input
                    id={`sched-date-${mode}`}
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80] dark:focus:ring-[#4ADE80]/20 tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`sched-time-${mode}`}
                    className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                  >
                    Heure de début *
                  </label>
                  <input
                    id={`sched-time-${mode}`}
                    type="time"
                    required
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80] dark:focus:ring-[#4ADE80]/20 tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor={`sched-duration-${mode}`}
                    className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                  >
                    Durée (minutes) *
                  </label>
                  <select
                    id={`sched-duration-${mode}`}
                    value={formDuration}
                    onChange={(e) => setFormDuration(Number(e.target.value))}
                    className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80] dark:focus:ring-[#4ADE80]/20 tabular-nums"
                  >
                    {Array.from(new Set([...DURATION_PRESETS, formDuration]))
                      .sort((a, b) => a - b)
                      .map((min) => (
                        <option key={min} value={min}>
                          {min} min
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={`sched-coach-${mode}`}
                    className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                  >
                    Coach référent (optionnel)
                  </label>
                  <select
                    id={`sched-coach-${mode}`}
                    value={formCoachUid}
                    onChange={(e) => {
                      const nextUid = e.target.value;
                      setFormCoachUid(nextUid);
                      if (!editingSession && !formPriceTouched) {
                        const nextCoach = nextUid ? coachByUid.get(nextUid) : null;
                        setFormPriceEuros(
                          (
                            getCoachCustomSessionPriceCents(nextCoach?.pricing) /
                            100
                          ).toFixed(2)
                        );
                      }
                    }}
                    className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80] dark:focus:ring-[#4ADE80]/20"
                  >
                    <option value="">Programme autonome (sans coach)</option>
                    {mode === 'coach' &&
                      currentCoachName &&
                      !coachDirectory.some((c) => c.uid === currentUserUid) && (
                        <option value={currentUserUid}>
                          {currentCoachName}
                        </option>
                      )}
                    {coachDirectory.map((c) => (
                      <option key={c.uid} value={c.uid}>
                        {c.displayName}
                        {c.specialty ? ` · ${c.specialty}` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor={`sched-location-${mode}`}
                    className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                  >
                    Lieu (optionnel)
                  </label>
                  <input
                    id={`sched-location-${mode}`}
                    type="text"
                    maxLength={VALIDATION_LIMITS.LOCATION_MAX}
                    value={formLocation}
                    onChange={(e) => setFormLocation(e.target.value)}
                    placeholder="Ex. Salle, Domicile, Parc..."
                    className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80] dark:focus:ring-[#4ADE80]/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor={`sched-notes-${mode}`}
                  className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                >
                  Consignes générales (ou texte à convertir en blocs)
                </label>
                <textarea
                  id={`sched-notes-${mode}`}
                  rows={3}
                  maxLength={VALIDATION_LIMITS.SCHEDULE_NOTES_MAX}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Ex. 4×10 squats gobelet, 3×12 pompes, 20 min cardio modéré..."
                  className="mt-1 w-full rounded-[10px] border border-slate-300 bg-white p-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:placeholder:text-[#525252] dark:focus:border-[#4ADE80] dark:focus:ring-[#4ADE80]/20"
                />
              </div>

              <ExerciseBlocksEditor
                blocks={formExercises}
                onChange={setFormExercises}
                discipline={formDiscipline}
                objective={formObjective}
                onObjectiveChange={setFormObjective}
                libraryExercises={exercises}
                sourceTextToConvert={formNotes}
                onApplyDurationMinutes={(mins) => setFormDuration(mins)}
                compact
              />

              {/* Optional pricing for quick personalized session */}
              <div className="rounded-[10px] border border-emerald-200/80 bg-white/80 p-3 dark:border-[#262626] dark:bg-[#161616] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-[#E5E5E5]">
                    <CreditCard className="h-3.5 w-3.5 text-emerald-700 dark:text-[#4ADE80]" aria-hidden="true" />
                    Tarification de la séance
                  </span>
                  <div
                    role="group"
                    aria-label="Séance gratuite ou payante"
                    className="inline-flex items-center gap-1 rounded-[10px] bg-slate-200/80 p-0.5 dark:bg-[#1F1F1F]"
                  >
                    <button
                      type="button"
                      onClick={() => setFormIsPaid(false)}
                      className={`min-h-[26px] rounded-[8px] px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                        !formIsPaid
                          ? 'bg-white text-slate-900 shadow-xs dark:bg-[#161616] dark:text-[#E5E5E5]'
                          : 'text-slate-600 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5]'
                      }`}
                    >
                      Offert (gratuit)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormIsPaid(true)}
                      className={`min-h-[26px] rounded-[8px] px-2.5 py-0.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                        formIsPaid
                          ? 'bg-emerald-700 text-white shadow-xs dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                          : 'text-slate-600 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5]'
                      }`}
                    >
                      Payant
                    </button>
                  </div>
                </div>

                {formIsPaid ? (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`sched-price-${mode}`}
                        className="block text-[11px] font-semibold text-slate-700 dark:text-[#E5E5E5]"
                      >
                        Tarif (€) *
                      </label>
                      <input
                        id={`sched-price-${mode}`}
                        type="number"
                        min={1}
                        max={2000}
                        step="0.50"
                        required
                        value={formPriceEuros}
                        onChange={(e) => {
                          setFormPriceTouched(true);
                          setFormPriceEuros(e.target.value);
                        }}
                        className="mt-1 min-h-[36px] w-full rounded-[10px] border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80] tabular-nums"
                      />
                      {(() => {
                        const selCoach = formCoachUid
                          ? coachByUid.get(formCoachUid)
                          : null;
                        if (!hasCoachCustomSessionPrice(selCoach?.pricing)) {
                          return null;
                        }
                        const coachCents = getCoachCustomSessionPriceCents(
                          selCoach?.pricing
                        );
                        return (
                          <button
                            type="button"
                            onClick={() => {
                              setFormPriceEuros((coachCents / 100).toFixed(2));
                              setFormPriceTouched(false);
                            }}
                            className="mt-1 text-left text-[11px] font-semibold text-emerald-700 hover:underline dark:text-[#4ADE80] cursor-pointer"
                          >
                            Tarif de {selCoach?.displayName || 'ce coach'} :{' '}
                            {formatPriceEuros(coachCents)}
                          </button>
                        );
                      })()}
                    </div>
                    <div>
                      <label
                        htmlFor={`sched-pay-mode-${mode}`}
                        className="block text-[11px] font-semibold text-slate-700 dark:text-[#E5E5E5]"
                      >
                        Mode de règlement
                      </label>
                      <select
                        id={`sched-pay-mode-${mode}`}
                        value={formPaymentMode}
                        onChange={(e) =>
                          setFormPaymentMode(e.target.value as EventPaymentMode)
                        }
                        className="mt-1 min-h-[36px] w-full rounded-[10px] border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                      >
                        <option value="both">Carte en ligne ou sur place</option>
                        <option value="online">Carte en ligne uniquement</option>
                        <option value="onsite">Sur place uniquement</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-600 dark:text-[#8E8E8E]">
                    Séance offerte : accessible immédiatement dans le planning de l’adhérent sans paiement.
                  </p>
                )}
              </div>

              {formError && (
                <div className="rounded-[10px] border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                  {formError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsFormOpen(false);
                    setEditingSession(null);
                  }}
                  className="min-h-[38px] rounded-[10px] border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] disabled:opacity-60 cursor-pointer"
                >
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {formSaving
                    ? 'Enregistrement...'
                    : editingSession
                      ? 'Enregistrer les modifications'
                      : 'Ajouter au planning'}
                </button>
              </div>
            </form>
          )}

          {mode === 'member' && upcomingLockedWeeksInView.length > 0 && (
            <div className="space-y-2">
              {upcomingLockedWeeksInView.map(({ program, delivery, weekNumber: lockedWk, unlockAtMs }) => {
                const targetAnchorDate =
                  delivery.unlockedWeeks > 0
                    ? delivery.weeks[delivery.unlockedWeeks - 1]?.firstSessionDate ??
                      program.startAt.toDate()
                    : program.startAt.toDate();
                return (
                  <div
                    key={`locked-wk-${program.id}-${lockedWk}`}
                    className="flex flex-col gap-2.5 rounded-[12px] border border-amber-200 bg-amber-50/75 p-3 text-xs text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/35 dark:text-amber-100 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <Lock
                        className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="font-bold">
                          {delivery.awaitingVma
                            ? `Envoi de « ${program.title} » en attente du Test VMA`
                            : `Semaine ${lockedWk}/${delivery.totalWeeks} de « ${program.title} » pas encore envoyée`}
                        </p>
                        <p className="mt-0.5 text-amber-900/90 dark:text-amber-200/90">
                          {!delivery.hasAccess
                            ? `Réglez votre programme (${formatPriceEuros(program.priceCents)}) pour accéder au Test VMA, puis recevoir votre Semaine 1 dès validation du test et chaque semaine suivante le ${delivery.autoSendLabel}.`
                            : delivery.awaitingVma
                              ? `Validez d’abord votre Test VMA pour déclencher l’envoi immédiat de la Semaine 1, puis de la Semaine 2 le ${delivery.autoSendLabel} et ainsi de suite.`
                              : `Elle vous sera envoyée automatiquement le ${formatFrenchDateLong(new Date(unlockAtMs))} à ${formatFrenchTime(new Date(unlockAtMs))}.`}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0">
                      {!delivery.hasAccess ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPaymentTarget({ kind: 'program', program })
                          }
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[10px] bg-emerald-700 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] whitespace-nowrap cursor-pointer"
                        >
                          <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Régler {formatPriceEuros(program.priceCents)}</span>
                        </button>
                      ) : delivery.awaitingVma ? (
                        <button
                          type="button"
                          onClick={() => setVmaTestProgram(program)}
                          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[10px] bg-sky-700 px-3 py-1 text-xs font-semibold text-white hover:bg-sky-800 dark:bg-sky-600 dark:hover:bg-sky-500 whitespace-nowrap cursor-pointer"
                        >
                          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Passer / saisir mon test VMA</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setFilter('all');
                            setWeekAnchor(targetAnchorDate);
                          }}
                          className="inline-flex min-h-[32px] items-center rounded-[10px] border border-amber-300 bg-white px-3 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100/60 dark:border-amber-700 dark:bg-[#161616] dark:text-amber-100 whitespace-nowrap cursor-pointer"
                        >
                          Revenir à la semaine {delivery.unlockedWeeks}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Weekly Layout */}
          {compact ? (
            <div className="space-y-3">
              {/* Day selector strip for narrow drawer */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCompactSelectedDayIso('all')}
                  className={`min-h-[30px] rounded-[8px] px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer ${
                    compactSelectedDayIso === 'all'
                      ? 'bg-slate-900 text-white dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:font-semibold'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#A3A3A3]'
                  }`}
                >
                  Toute la semaine ({weekEntries.length})
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1">
                {weekDays.map((day) => {
                  const iso = toLocalDateInputValue(day);
                  const count = (entriesByDayIso.get(iso) ?? []).length;
                  const isToday = isSameCalendarDay(day, today);
                  const isSelected = compactSelectedDayIso === iso;
                  const weekdayShort = new Intl.DateTimeFormat('fr-FR', {
                    weekday: 'short',
                  })
                    .format(day)
                    .replace('.', '');
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() =>
                        setCompactSelectedDayIso(isSelected ? 'all' : iso)
                      }
                      className={`flex flex-col items-center rounded-[10px] border py-1.5 px-1 text-center transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-950 dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                          : isToday
                            ? 'border-emerald-300 bg-white text-slate-900 dark:border-[#4ADE80]/40 dark:bg-[#1F1F1F] dark:text-[#4ADE80]'
                            : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-white dark:border-[#262626] dark:bg-[#1F1F1F]/60 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5]'
                      }`}
                    >
                      <span className="text-[10px] font-semibold uppercase">
                        {weekdayShort}
                      </span>
                      <span className="text-xs font-bold tabular-nums">
                        {day.getDate()}
                      </span>
                      <span
                        className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                          count > 0
                            ? isSelected
                              ? 'bg-emerald-700 dark:bg-[#0A0A0A]'
                              : 'bg-emerald-600 dark:bg-[#4ADE80]'
                            : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                {compactVisibleDays.map((day) => {
                  const iso = toLocalDateInputValue(day);
                  const items = entriesByDayIso.get(iso) ?? [];
                  if (
                    compactSelectedDayIso === 'all' &&
                    items.length === 0 &&
                    weekEntries.length > 0
                  ) {
                    return null;
                  }
                  return (
                    <div
                      key={iso}
                      className="rounded-[12px] border border-slate-200 bg-slate-50/50 p-3 dark:border-[#262626] dark:bg-[#1F1F1F]/60"
                    >
                      <div className="flex items-center justify-between gap-2 pb-2">
                        <span className="text-xs font-bold capitalize text-slate-800 dark:text-[#E5E5E5]">
                          {formatFrenchDateShort(day)}
                        </span>
                        {mode === 'coach' && (
                          <button
                            type="button"
                            onClick={() => openCreateForm(day)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 dark:text-[#4ADE80] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            <span>Ajouter</span>
                          </button>
                        )}
                      </div>
                      {items.length === 0 ? (
                        <p className="text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                          Aucune séance prévue ce jour.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {items.map((item) => renderEntryCard(item, true))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Swipeable 7-Day Weekly Carousel (Mon–Sun) */
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-500 dark:text-[#8E8E8E]">
                  Semaine {weekNumber} · Glissez de gauche à droite pour parcourir les jours
                </p>
              </div>

              <div
                ref={dayCarouselRef}
                role="region"
                aria-roledescription="carousel"
                aria-label="Carrousel du planning hebdomadaire"
                tabIndex={0}
                onScroll={updateDayCarouselState}
                onMouseDown={handleDayTrackMouseDown}
                onClickCapture={(e) => {
                  if (!daySuppressClickRef.current) return;
                  const targetEl = e.target as HTMLElement | null;
                  if (
                    targetEl?.closest(
                      'button, a, input, select, textarea, label, [role="button"]'
                    )
                  ) {
                    daySuppressClickRef.current = false;
                    return;
                  }
                  e.preventDefault();
                  e.stopPropagation();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    scrollByDaySlide(1);
                  } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    scrollByDaySlide(-1);
                  }
                }}
                className={`relative flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1 focus:outline-none ${
                  isDraggingDayCarousel
                    ? 'cursor-grabbing select-none snap-none scroll-auto'
                    : 'cursor-grab snap-x snap-mandatory scroll-smooth'
                }`}
              >
                {weekDays.map((day) => {
                  const iso = toLocalDateInputValue(day);
                  const items = entriesByDayIso.get(iso) ?? [];
                  const isToday = isSameCalendarDay(day, today);
                  const weekdayLabel = new Intl.DateTimeFormat('fr-FR', {
                    weekday: 'short',
                  })
                    .format(day)
                    .replace('.', '');
                  const monthLabel = new Intl.DateTimeFormat('fr-FR', {
                    month: 'short',
                  }).format(day);

                  return (
                    <div
                      key={iso}
                      className={`flex-none w-[86%] sm:w-[calc((100%-0.75rem)/2)] md:w-[calc((100%-1.5rem)/3)] xl:w-[calc((100%-2.25rem)/4)] snap-start flex min-h-[210px] flex-col rounded-[12px] border p-3 ${
                        isToday
                          ? 'border-emerald-300 bg-emerald-50/25 dark:border-[#4ADE80]/35 dark:bg-[#4ADE80]/10'
                          : 'border-slate-200 bg-slate-50/60 dark:border-[#262626] dark:bg-[#1F1F1F]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 border-b border-slate-200/80 pb-2 dark:border-[#262626]">
                        <div className="min-w-0">
                          <p
                            className={`text-[11px] font-bold uppercase tracking-wide ${
                              isToday
                                ? 'text-emerald-700 dark:text-[#4ADE80]'
                                : 'text-slate-500 dark:text-[#8E8E8E]'
                            }`}
                          >
                            {weekdayLabel}
                            {isToday ? ' · Auj.' : ''}
                          </p>
                          <p className="text-sm font-bold text-slate-900 dark:text-[#E5E5E5] tabular-nums">
                            {day.getDate()}{' '}
                            <span className="text-[11px] font-medium text-slate-500 dark:text-[#8E8E8E]">
                              {monthLabel}
                            </span>
                          </p>
                        </div>

                        {mode === 'coach' && (
                          <button
                            type="button"
                            onClick={() => openCreateForm(day)}
                            aria-label={`Ajouter une séance le ${formatFrenchDateShort(day)}`}
                            title={`Ajouter le ${formatFrenchDateShort(day)}`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] border border-slate-200 bg-white text-slate-500 hover:border-emerald-300 hover:text-emerald-700 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:border-[#4ADE80]/40 dark:hover:text-[#4ADE80] cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      <div className="mt-2.5 flex-1 space-y-2">
                        {items.length === 0 ? (
                          <div className="flex h-full min-h-[110px] flex-col items-center justify-center rounded-[10px] border border-dashed border-slate-200/90 px-2 py-4 text-center dark:border-[#262626]">
                            <Clock
                              className="h-4 w-4 text-slate-300 dark:text-[#525252]"
                              aria-hidden="true"
                            />
                            <p className="mt-1 text-[11px] text-slate-400 dark:text-[#525252]">
                              Repos / libre
                            </p>
                          </div>
                        ) : (
                          items.map((item) => renderEntryCard(item, false))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                role="tablist"
                aria-label="Jours de la semaine dans le carrousel"
                className="flex flex-wrap items-center justify-center gap-1.5 pt-0.5"
              >
                {weekDays.map((day, idx) => {
                  const iso = toLocalDateInputValue(day);
                  const count = (entriesByDayIso.get(iso) ?? []).length;
                  const isToday = isSameCalendarDay(day, today);
                  const isCurrent = idx === activeDaySlideIndex;
                  const weekdayShort = new Intl.DateTimeFormat('fr-FR', {
                    weekday: 'short',
                  })
                    .format(day)
                    .replace('.', '');
                  return (
                    <button
                      key={`dot-${iso}`}
                      type="button"
                      role="tab"
                      aria-selected={isCurrent}
                      aria-label={`Aller au ${formatFrenchDateShort(day)}`}
                      onClick={() => scrollToDaySlide(idx)}
                      className={`inline-flex items-center gap-1 rounded-[8px] border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer tabular-nums ${
                        isCurrent
                          ? 'border-emerald-700 bg-emerald-700 text-white dark:border-[#4ADE80] dark:bg-[#4ADE80] dark:text-[#0A0A0A]'
                          : isToday
                            ? 'border-emerald-300 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100/70 dark:border-[#4ADE80]/40 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5]'
                      }`}
                    >
                      <span className="capitalize">{weekdayShort}</span>
                      <span>{day.getDate()}</span>
                      {count > 0 && (
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${
                            isCurrent
                              ? 'bg-white dark:bg-[#0A0A0A]'
                              : 'bg-emerald-600 dark:bg-[#4ADE80]'
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Concise legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-[#262626] dark:text-[#8E8E8E]">
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-emerald-300 bg-emerald-100 dark:border-[#4ADE80]/40 dark:bg-[#4ADE80]/20" />
                Événements inscrits ({selfRegisteredEntries.length} au total)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-slate-300 bg-white dark:border-[#262626] dark:bg-[#161616]" />
                Séances personnalisées ({customEntries.length} au total)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm border border-sky-300 bg-sky-100 dark:border-sky-500/40 dark:bg-sky-500/20" />
                Plans running 5–42 km ({programEntries.length} séances)
              </span>
            </div>
            <span className="tabular-nums">
              {formatFrenchTime(today)} · Mis à jour en temps réel
            </span>
          </div>
        </div>
      )}

      {mode === 'coach' && programBuilderState.open && (
        <ProgramBuilderModal
          coachUid={currentUserUid}
          coachName={currentCoachName || 'Coach'}
          coachDirectory={coachDirectory}
          isPrimaryCoach={isPrimaryCoach}
          disciplines={disciplines}
          exercises={exercises}
          memberCandidates={[
            {
              email: memberEmail,
              emailKey: memberEmailLower,
              name: memberName,
              goal: memberGoal,
              fitnessLevel: memberFitnessLevel,
            },
          ]}
          initialMember={{
            email: memberEmail,
            emailKey: memberEmailLower,
            name: memberName,
            goal: memberGoal,
            fitnessLevel: memberFitnessLevel,
          }}
          editingSession={programBuilderState.editingSession}
          onClose={() =>
            setProgramBuilderState({ open: false, editingSession: null })
          }
          onSaved={(msg, targetDate) => {
            if (!programBuilderState.editingSession) {
              setWeekAnchor(targetDate ?? new Date());
            }
            setActionFeedback({ type: 'success', text: msg });
          }}
        />
      )}

      {mode === 'coach' && runningProgramModalOpen && (
        <RunningProgramBuilderModal
          coachUid={currentUserUid}
          coachName={currentCoachName || 'Coach'}
          coachDirectory={coachDirectory}
          isPrimaryCoach={isPrimaryCoach}
          memberCandidates={[
            {
              email: memberEmail,
              emailKey: memberEmailLower,
              name: memberName,
              goal: memberGoal,
              fitnessLevel: memberFitnessLevel,
            },
          ]}
          initialMember={{
            email: memberEmail,
            emailKey: memberEmailLower,
            name: memberName,
            goal: memberGoal,
            fitnessLevel: memberFitnessLevel,
          }}
          onClose={() => setRunningProgramModalOpen(false)}
          onSaved={(msg, targetDate) => {
            setWeekAnchor(targetDate ?? new Date());
            setActionFeedback({ type: 'success', text: msg });
          }}
        />
      )}

      {paymentTarget && (
        <ProgramPaymentModal
          target={paymentTarget}
          onClose={() => setPaymentTarget(null)}
          onPaid={(msg) => setActionFeedback({ type: 'success', text: msg })}
        />
      )}

      {vmaTestProgram && (
        <VmaTestModal
          program={vmaTestProgram}
          isCoach={mode === 'coach'}
          nowMs={nowMs}
          onClose={() => setVmaTestProgram(null)}
          onSubmitted={(vma) =>
            setActionFeedback({
              type: 'success',
              text: `Test VMA validé (${vma.toFixed(1)} km/h) ! Toutes les allures des ${vmaTestProgram.durationWeeks || 12} semaines sont désormais calculées.`,
            })
          }
        />
      )}

      {mode === 'coach' &&
        editingProgramSessionTarget &&
        (() => {
          const liveProg = trainingPrograms.find(
            (p) => p.id === editingProgramSessionTarget.programId
          );
          if (!liveProg) return null;
          return (
            <RunningSessionEditorModal
              program={liveProg}
              exercises={exercises}
              memberSchedules={customSessions}
              coachUid={currentUserUid}
              initialSessionKey={editingProgramSessionTarget.sessionKey}
              onClose={() => setEditingProgramSessionTarget(null)}
              onSaved={(msg) =>
                setActionFeedback({ type: 'success', text: msg })
              }
            />
          );
        })()}

      {rescheduleTarget &&
        (() => {
          const currentDate =
            rescheduleTarget.kind === 'program'
              ? rescheduleTarget.session.scheduledDate
              : rescheduleTarget.currentDate;
          const originalDate =
            rescheduleTarget.kind === 'program'
              ? rescheduleTarget.session.coachPlannedDate
              : rescheduleTarget.originalDate;
          const existingOverrideDoc =
            rescheduleTarget.kind === 'program'
              ? rescheduleTarget.session.memberMoveOverrideDoc
              : rescheduleTarget.existingOverrideDoc;
          const goalAtDate =
            rescheduleTarget.kind === 'program'
              ? rescheduleTarget.program.goalAt?.toDate() ?? null
              : null;
          const quickOffsets = [
            { label: '−1 jour', days: -1 },
            { label: '+1 jour', days: 1 },
            { label: '+2 jours', days: 2 },
            { label: '+3 jours', days: 3 },
          ];
          const selectedIsoDate = rescheduleDateStr
            ? (() => {
                const parts = rescheduleDateStr.split('-').map(Number);
                if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
                  return null;
                }
                return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
              })()
            : null;
          const exceedsGoalDate = Boolean(
            goalAtDate &&
              selectedIsoDate &&
              new Date(
                selectedIsoDate.getFullYear(),
                selectedIsoDate.getMonth(),
                selectedIsoDate.getDate()
              ).getTime() >
                new Date(
                  goalAtDate.getFullYear(),
                  goalAtDate.getMonth(),
                  goalAtDate.getDate()
                ).getTime()
          );

          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="reschedule-session-title"
              className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
              onClick={() => !rescheduleSaving && setRescheduleTarget(null)}
            >
              <div
                className="flex w-full max-w-md flex-col overflow-hidden rounded-t-[16px] border border-slate-200 bg-white shadow-2xl sm:rounded-[16px] dark:border-[#262626] dark:bg-[#161616]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-[#262626]">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                      <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h3
                        id="reschedule-session-title"
                        className="font-display text-base font-bold text-slate-900 dark:text-[#E5E5E5]"
                      >
                        Déplacer la séance
                      </h3>
                      <p className="mt-0.5 truncate text-xs font-medium text-slate-600 dark:text-[#A3A3A3]">
                        {rescheduleTarget.session.title}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={rescheduleSaving}
                    onClick={() => setRescheduleTarget(null)}
                    aria-label="Fermer"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:bg-[#1F1F1F] dark:hover:text-[#E5E5E5] cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                <form onSubmit={handleSubmitReschedule} className="space-y-4 p-5">
                  <div className="rounded-[10px] border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-xs dark:border-[#262626] dark:bg-[#1F1F1F] space-y-1">
                    <p className="text-slate-600 dark:text-[#A3A3A3] tabular-nums">
                      <span className="font-semibold text-slate-800 dark:text-[#E5E5E5]">
                        Jour prévu initialement :
                      </span>{' '}
                      {formatFrenchDateLong(originalDate)}
                    </p>
                    {existingOverrideDoc && (
                      <p className="font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                        Actuellement déplacée au {formatFrenchDateLong(currentDate)}
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold text-slate-600 dark:text-[#A3A3A3]">
                      Décalage rapide depuis le jour actuel
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {quickOffsets.map((opt) => {
                        const candidate = new Date(
                          currentDate.getFullYear(),
                          currentDate.getMonth(),
                          currentDate.getDate() + opt.days
                        );
                        const candidateIso = toLocalDateInputValue(candidate);
                        const isSelected = rescheduleDateStr === candidateIso;
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setRescheduleDateStr(candidateIso)}
                            className={`min-h-[32px] rounded-[8px] border px-2 py-1 text-[11px] font-semibold tabular-nums transition-colors cursor-pointer ${
                              isSelected
                                ? 'border-sky-600 bg-sky-600 text-white dark:border-sky-400 dark:bg-sky-500 dark:text-[#0A0A0A]'
                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`reschedule-date-${mode}`}
                        className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                      >
                        Nouveau jour *
                      </label>
                      <input
                        id={`reschedule-date-${mode}`}
                        type="date"
                        required
                        value={rescheduleDateStr}
                        onChange={(e) => setRescheduleDateStr(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`reschedule-time-${mode}`}
                        className="block text-xs font-semibold text-slate-700 dark:text-[#E5E5E5]"
                      >
                        Heure souhaitée *
                      </label>
                      <input
                        id={`reschedule-time-${mode}`}
                        type="time"
                        required
                        value={rescheduleTimeStr}
                        onChange={(e) => setRescheduleTimeStr(e.target.value)}
                        className="mt-1 min-h-[40px] w-full rounded-[10px] border border-slate-300 bg-white px-3 text-sm tabular-nums text-slate-900 focus:border-emerald-600 focus:outline-none dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:focus:border-[#4ADE80]"
                      />
                    </div>
                  </div>

                  {exceedsGoalDate && goalAtDate && (
                    <p className="rounded-[10px] border border-amber-200 bg-amber-50/80 p-2.5 text-[11px] text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200 tabular-nums">
                      Attention : la date choisie est postérieure au Jour J de l’objectif ({formatFrenchDateShort(goalAtDate)}).
                    </p>
                  )}

                  {rescheduleError && (
                    <div className="rounded-[10px] border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
                      {rescheduleError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-[#262626]">
                    {existingOverrideDoc ? (
                      <button
                        type="button"
                        disabled={rescheduleSaving}
                        onClick={() => void handleResetReschedule()}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-[10px] border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Jour initial</span>
                      </button>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={rescheduleSaving}
                        onClick={() => setRescheduleTarget(null)}
                        className="min-h-[36px] rounded-[10px] border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-[#262626] dark:bg-[#161616] dark:text-[#E5E5E5] dark:hover:bg-[#262626] cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        disabled={rescheduleSaving}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] bg-emerald-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] cursor-pointer"
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {rescheduleSaving ? 'Enregistrement...' : 'Valider le déplacement'}
                        </span>
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            </div>
          );
        })()}

      {mode === 'member' && coachPricingModalOpen && onRequestCoachProgram && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="coach-pricing-directory-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setCoachPricingModalOpen(false)}
        >
          <div
            className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[16px] border border-slate-200 bg-white shadow-2xl sm:rounded-[16px] dark:border-[#262626] dark:bg-[#161616]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-[#262626]">
              <div>
                <h3
                  id="coach-pricing-directory-title"
                  className="font-display text-base font-bold text-slate-900 dark:text-[#E5E5E5]"
                >
                  Coachs &amp; tarifs proposés
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-[#8E8E8E]">
                  Consultez les spécialités et les tarifs propres à chaque coach, puis contactez celui de votre choix.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCoachPricingModalOpen(false)}
                aria-label="Fermer"
                className="flex h-9 w-9 items-center justify-center rounded-[10px] text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:bg-[#1F1F1F] dark:hover:text-[#E5E5E5] cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-5">
              {coachDirectory.map((coach) => {
                const pricingItems = getCoachPricingItems(coach.pricing);
                const hasPricing = hasAnyCoachPricing(coach.pricing);
                return (
                  <div
                    key={coach.uid}
                    className="rounded-[12px] border border-slate-200 bg-slate-50/60 p-4 dark:border-[#262626] dark:bg-[#1F1F1F] space-y-3"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-start gap-3 min-w-0">
                        <ProfileAvatar
                          name={coach.displayName}
                          photoUrl={coach.photoUrl}
                          size="md"
                        />
                        <div className="min-w-0">
                          <h4 className="font-display text-sm font-bold text-slate-900 dark:text-[#E5E5E5] truncate">
                            {coach.displayName}
                          </h4>
                          {(coach.specialty || coach.city || coach.region) && (
                            <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A3A3A3]">
                              {[coach.specialty, coach.city, coach.region]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          {coach.bio && (
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-[#8E8E8E] line-clamp-2">
                              {coach.bio}
                            </p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setCoachPricingModalOpen(false);
                          onRequestCoachProgram(coach);
                        }}
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-[10px] bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-[#4ADE80] dark:text-[#0A0A0A] dark:hover:bg-[#22C55E] whitespace-nowrap cursor-pointer"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Contacter ce coach</span>
                      </button>
                    </div>

                    <div className="border-t border-slate-200/80 pt-3 dark:border-[#262626]">
                      {hasPricing ? (
                        <div className="space-y-2">
                          {pricingItems.length > 0 && (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {pricingItems.map((item) => (
                                <div
                                  key={item.key}
                                  className="flex items-center justify-between gap-2 rounded-[10px] border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs dark:border-[#262626] dark:bg-[#161616]"
                                >
                                  <span className="text-slate-600 dark:text-[#A3A3A3] truncate">
                                    {item.label}
                                  </span>
                                  <span className="font-bold text-emerald-700 dark:text-[#4ADE80] tabular-nums shrink-0">
                                    {item.formattedPrice}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                          {coach.pricing?.pricingNotes?.trim() && (
                            <p className="text-[11px] leading-relaxed text-slate-600 dark:text-[#8E8E8E]">
                              {coach.pricing.pricingNotes.trim()}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500 dark:text-[#8E8E8E]">
                          Tarifs standards · Discutez directement avec {coach.displayName} pour un devis adapté à vos objectifs.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
