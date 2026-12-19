import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Bike,
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Footprints,
  HeartPulse,
  MapPin,
  Maximize2,
  Minimize2,
  Mountain,
  Music,
  Plus,
  Target,
  Timer,
  Trophy,
  User,
  Waves,
  Zap,
} from 'lucide-react';
import { HairlineList, HairlineListItem } from './HairlineList';
import {
  DisciplineIconKey,
  DisciplineItem,
  EventAttendeeAvatar,
  EventRatingSummary,
  SportEvent,
} from '../types';
import {
  evaluateEventBooking,
  formatEventPrice,
  formatFrenchDateLong,
  formatTimeRange,
  getEventDurationMinutes,
  getMonthDaysGrid,
  getWeekDays,
  hasEventDuration,
  isPermanentGeneralEvent,
  isSameCalendarDay,
} from '../utils/dateAndValidation';
import { getDisciplineIconKey, getDisciplineStyle } from '../utils/disciplineColors';
import { EventsOverviewMap } from './EventLocationMap';
import {
  EventRatingInline,
  EventShareButton,
} from './EventEngagementWidgets';
import { EventImageLightbox } from './EventImageLightbox';

interface CalendarViewProps {
  events: SportEvent[];
  disciplines: DisciplineItem[];
  viewMode?: 'month' | 'week';
  onViewModeChange?: (mode: 'month' | 'week') => void;
  nowMs: number;
  isCoach: boolean;
  isCoachAdmin?: boolean;
  registeredEventIds?: Set<string>;
  attendeesByEventId?: Map<string, EventAttendeeAvatar[]>;
  onShareEvent?: (event: SportEvent) => void;
  ratingSummaryByEventId?: Map<string, EventRatingSummary>;
  loading: boolean;
  hasMapsApiKey: boolean;
  onSelectEvent: (event: SportEvent) => void;
  onCreateEventForDate: (date: Date) => void;
  onMessageCoach?: (event: SportEvent) => void;
  onOpenNearbyMap?: () => void;
}

const WEEKDAY_HEADERS = ['LU', 'MA', 'ME', 'JE', 'VE', 'SA', 'DI'];
const WEEKDAY_CAPSULE_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function getDisciplineIcon(iconKey?: DisciplineIconKey) {
  switch (iconKey) {
    case 'running-shoe':
    case 'footprints':
      return Footprints;
    case 'flame':
      return Flame;
    case 'bike':
      return Bike;
    case 'waves':
      return Waves;
    case 'heart-pulse':
    case 'yoga':
      return HeartPulse;
    case 'zap':
    case 'boxing':
      return Zap;
    case 'mountain':
      return Mountain;
    case 'music':
      return Music;
    case 'timer':
      return Timer;
    case 'target':
      return Target;
    case 'trophy':
    case 'ball':
      return Trophy;
    case 'dumbbell':
      return Dumbbell;
    default:
      return Activity;
  }
}

function getAttendeeInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function AttendeeAvatarCircle({ attendee }: { attendee: EventAttendeeAvatar }) {
  const [imgFailed, setImgFailed] = useState(false);
  const src =
    typeof attendee.photoUrl === 'string' && attendee.photoUrl.trim()
      ? attendee.photoUrl.trim()
      : '';

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  if (src && !imgFailed) {
    return (
      <img
        src={src}
        alt={attendee.name}
        title={attendee.name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="relative h-6 w-6 shrink-0 rounded-full bg-[#ECECF0] object-cover ring-2 ring-[#F2F5F5] dark:ring-[#1E2225]"
      />
    );
  }

  if (attendee.isAnonymousPlaceholder) {
    return (
      <span
        title={attendee.name}
        aria-label={attendee.name}
        className="relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#E5E5EA] text-[#1E2225]/55 ring-2 ring-[#F2F5F5] dark:bg-[#2C3236] dark:text-[#7E8A8F] dark:ring-[#1E2225]"
      >
        <User className="h-3 w-3" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      title={attendee.name}
      aria-label={attendee.name}
      className="relative inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#B8ECE4]/30 text-[11px] font-bold text-[#14181A] ring-2 ring-[#F2F5F5] select-none dark:bg-[#B8ECE4]/20 dark:text-[#B8ECE4] dark:ring-[#1E2225]"
    >
      {getAttendeeInitials(attendee.name)}
    </span>
  );
}

function getMondayWeekdayIndex(date: Date): number {
  const jsDay = date.getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

function formatShortFrenchDate(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}

function formatCompactEventDate(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function CalendarView({
  events,
  disciplines,
  viewMode: controlledViewMode = 'month',
  onViewModeChange,
  nowMs,
  isCoach,
  registeredEventIds,
  attendeesByEventId,
  onShareEvent,
  ratingSummaryByEventId,
  loading,
  hasMapsApiKey,
  onSelectEvent,
  onCreateEventForDate,
  onOpenNearbyMap,
}: CalendarViewProps) {
  const [dashboardTab, setDashboardTab] = useState<'events' | 'calendar' | 'map'>(
    'events'
  );
  const [selectedDiscipline, setSelectedDiscipline] = useState<string | null>(
    null
  );
  const [internalViewMode, setInternalViewMode] = useState<'month' | 'week'>(
    controlledViewMode
  );
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [monthScope, setMonthScope] = useState<'day' | 'month'>('day');
  const [weekDayFilterActive, setWeekDayFilterActive] = useState(false);
  const [pastEventsExpanded, setPastEventsExpanded] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    title: string;
  } | null>(null);
  const initialModeSyncRef = useRef(true);

  // Sync when parent switches Mois / Semaine from the menu
  useEffect(() => {
    setInternalViewMode(controlledViewMode);
    if (initialModeSyncRef.current) {
      initialModeSyncRef.current = false;
      return;
    }
    setDashboardTab('calendar');
  }, [controlledViewMode]);

  const activeViewMode = internalViewMode;

  const setViewMode = (next: 'month' | 'week') => {
    setInternalViewMode(next);
    onViewModeChange?.(next);
    if (next === 'week') {
      setAnchorDate(new Date(selectedDate));
      setWeekDayFilterActive(false);
    } else {
      setAnchorDate(
        new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1)
      );
      setMonthScope('day');
    }
  };

  const today = useMemo(() => new Date(nowMs), [nowMs]);

  const isEventPast = (ev: SportEvent): boolean => {
    const startMs = ev.startAt.toMillis();
    const endMs = startMs + getEventDurationMinutes(ev) * 60 * 1000;
    return endMs <= nowMs;
  };

  const filteredEvents = useMemo(
    () =>
      events
        .filter((ev) => !isPermanentGeneralEvent(ev))
        .slice()
        .sort((a, b) => a.startAt.toMillis() - b.startAt.toMillis()),
    [events]
  );

  // Real upcoming active events (non-past, non-cancelled) for KPI & capacity gauge
  const upcomingActiveEvents = useMemo(
    () =>
      filteredEvents.filter(
        (ev) => !isEventPast(ev) && ev.status !== 'cancelled'
      ),
    [filteredEvents, nowMs]
  );

  const pastEvents = useMemo(
    () =>
      filteredEvents
        .filter((ev) => isEventPast(ev))
        .slice()
        .sort((a, b) => b.startAt.toMillis() - a.startAt.toMillis()),
    [filteredEvents, nowMs]
  );

  const cancelledUpcomingEvents = useMemo(
    () =>
      filteredEvents.filter(
        (ev) => !isEventPast(ev) && ev.status === 'cancelled'
      ),
    [filteredEvents, nowMs]
  );

  // Aggregate real KPI metrics strictly from existing Firestore snapshot (0 extra reads)
  const kpiStats = useMemo(() => {
    const activePool = selectedDiscipline
      ? upcomingActiveEvents.filter(
          (ev) => ev.discipline.toLowerCase() === selectedDiscipline.toLowerCase()
        )
      : upcomingActiveEvents;

    let totalRegistered = 0;
    let totalCapacity = 0;
    let hasLimitedCapacity = false;
    let unlimitedCount = 0;

    for (const ev of activePool) {
      totalRegistered += Math.max(0, ev.registeredCount ?? 0);
      if (!ev.isUnlimitedCapacity && ev.maxCapacity > 0) {
        totalCapacity += ev.maxCapacity;
        hasLimitedCapacity = true;
      } else {
        unlimitedCount += 1;
      }
    }

    const nextEvent = activePool[0] ?? null;
    const fillRatio =
      hasLimitedCapacity && totalCapacity > 0
        ? Math.min(1, totalRegistered / totalCapacity)
        : activePool.length > 0
          ? Math.min(1, totalRegistered / Math.max(totalRegistered, 1))
          : 0;

    // Clamped gauge pill position so it stays cleanly inside the horizontal track
    const pct = Math.round(fillRatio * 100);
    const pillLeftPct = Math.min(82, Math.max(18, pct));

    return {
      totalRegistered,
      totalCapacity,
      hasLimitedCapacity,
      unlimitedCount,
      upcomingCount: activePool.length,
      nextEvent,
      pct,
      pillLeftPct,
    };
  }, [upcomingActiveEvents, selectedDiscipline]);

  // Format / discipline cards for the horizontal icy-mint carousel
  const disciplineCards = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        iconKey: DisciplineIconKey;
        registered: number;
        capacity: number;
        hasLimited: boolean;
        eventCount: number;
      }
    >();

    for (const ev of upcomingActiveEvents) {
      const key = ev.discipline.trim().toLowerCase();
      const iconKey = getDisciplineIconKey(ev.discipline, disciplines);
      const existing = map.get(key);
      const reg = Math.max(0, ev.registeredCount ?? 0);
      const limited = !ev.isUnlimitedCapacity && ev.maxCapacity > 0;
      if (existing) {
        existing.registered += reg;
        existing.eventCount += 1;
        if (limited) {
          existing.capacity += ev.maxCapacity;
          existing.hasLimited = true;
        }
      } else {
        map.set(key, {
          name: ev.discipline,
          iconKey,
          registered: reg,
          capacity: limited ? ev.maxCapacity : 0,
          hasLimited: limited,
          eventCount: 1,
        });
      }
    }

    // If no upcoming events yet, show top disciplines from the catalog so the carousel stays honest
    if (map.size === 0) {
      for (const disc of disciplines.slice(0, 6)) {
        const key = disc.name.trim().toLowerCase();
        if (!map.has(key)) {
          map.set(key, {
            name: disc.name,
            iconKey: disc.iconKey,
            registered: 0,
            capacity: 0,
            hasLimited: false,
            eventCount: 0,
          });
        }
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.eventCount - a.eventCount || b.registered - a.registered
    );
  }, [upcomingActiveEvents, disciplines]);

  const listUpcomingEvents = useMemo(() => {
    const base = [...upcomingActiveEvents, ...cancelledUpcomingEvents].sort(
      (a, b) => a.startAt.toMillis() - b.startAt.toMillis()
    );
    if (!selectedDiscipline) return base;
    return base.filter(
      (ev) => ev.discipline.toLowerCase() === selectedDiscipline.toLowerCase()
    );
  }, [upcomingActiveEvents, cancelledUpcomingEvents, selectedDiscipline]);

  const listPastEvents = useMemo(() => {
    if (!selectedDiscipline) return pastEvents;
    return pastEvents.filter(
      (ev) => ev.discipline.toLowerCase() === selectedDiscipline.toLowerCase()
    );
  }, [pastEvents, selectedDiscipline]);

  // Calendar grid memos (month / week)
  const monthDays = useMemo(
    () => getMonthDaysGrid(anchorDate.getFullYear(), anchorDate.getMonth()),
    [anchorDate]
  );

  const weekDays = useMemo(() => getWeekDays(anchorDate), [anchorDate]);

  const eventsByDayKey = useMemo(() => {
    const map = new Map<string, SportEvent[]>();
    for (const ev of filteredEvents) {
      const d = ev.startAt.toDate();
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const list = map.get(key);
      if (list) list.push(ev);
      else map.set(key, [ev]);
    }
    return map;
  }, [filteredEvents]);

  const getEventsForDate = (date: Date): SportEvent[] => {
    const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    return eventsByDayKey.get(key) ?? [];
  };

  const eventsForSelectedDay = useMemo(
    () => getEventsForDate(selectedDate),
    [eventsByDayKey, selectedDate]
  );

  const eventsForCurrentMonth = useMemo(() => {
    const targetYear = anchorDate.getFullYear();
    const targetMonth = anchorDate.getMonth();
    return filteredEvents.filter((ev) => {
      const d = ev.startAt.toDate();
      return d.getFullYear() === targetYear && d.getMonth() === targetMonth;
    });
  }, [filteredEvents, anchorDate]);

  const weekGroupedEvents = useMemo(() => {
    return weekDays
      .map((date) => ({
        date,
        events: getEventsForDate(date),
      }))
      .filter((group) =>
        weekDayFilterActive
          ? isSameCalendarDay(group.date, selectedDate)
          : group.events.length > 0
      );
  }, [weekDays, eventsByDayKey, weekDayFilterActive, selectedDate]);

  const allWeekEventsFlat = useMemo(() => {
    if (weekDayFilterActive) return eventsForSelectedDay;
    const list: SportEvent[] = [];
    for (const d of weekDays) {
      list.push(...getEventsForDate(d));
    }
    return list;
  }, [weekDays, eventsByDayKey, weekDayFilterActive, eventsForSelectedDay]);

  const mapEvents = useMemo(() => {
    if (activeViewMode === 'week') return allWeekEventsFlat;
    return monthScope === 'month' ? eventsForCurrentMonth : eventsForSelectedDay;
  }, [
    activeViewMode,
    allWeekEventsFlat,
    monthScope,
    eventsForCurrentMonth,
    eventsForSelectedDay,
  ]);

  const activeSelectedDayCount = useMemo(
    () => eventsForSelectedDay.filter((ev) => !isEventPast(ev)).length,
    [eventsForSelectedDay, nowMs]
  );

  const activeWeekCount = useMemo(
    () => allWeekEventsFlat.filter((ev) => !isEventPast(ev)).length,
    [allWeekEventsFlat, nowMs]
  );

  const activeMapEventsCount = useMemo(
    () => mapEvents.filter((ev) => !isEventPast(ev)).length,
    [mapEvents, nowMs]
  );

  const monthTitle = useMemo(() => {
    const formatted = new Intl.DateTimeFormat('fr-FR', {
      month: 'long',
      year: 'numeric',
    }).format(anchorDate);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [anchorDate]);

  const selectedMonthShort = useMemo(() => {
    const formatted = new Intl.DateTimeFormat('fr-FR', {
      month: 'long',
    }).format(selectedDate);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [selectedDate]);

  const selectedWeekdayLabel = useMemo(() => {
    const formatted = new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
    }).format(selectedDate);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [selectedDate]);

  const weekRangeLabel = useMemo(() => {
    const start = weekDays[0];
    const end = weekDays[6];
    const fmtShort = new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
    });
    if (start.getMonth() === end.getMonth()) {
      const monthName = new Intl.DateTimeFormat('fr-FR', {
        month: 'long',
        year: 'numeric',
      }).format(end);
      return `${start.getDate()} – ${end.getDate()} ${monthName}`;
    }
    return `${fmtShort.format(start)} – ${fmtShort.format(end)} ${end.getFullYear()}`;
  }, [weekDays]);

  const handlePrev = () => {
    if (activeViewMode === 'month') {
      setAnchorDate(
        new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 1, 1)
      );
    } else {
      const nextAnchor = new Date(
        anchorDate.getFullYear(),
        anchorDate.getMonth(),
        anchorDate.getDate() - 7
      );
      setAnchorDate(nextAnchor);
      if (weekDayFilterActive) {
        const nextSel = new Date(
          selectedDate.getFullYear(),
          selectedDate.getMonth(),
          selectedDate.getDate() - 7
        );
        setSelectedDate(nextSel);
      }
    }
  };

  const handleNext = () => {
    if (activeViewMode === 'month') {
      setAnchorDate(
        new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1)
      );
    } else {
      const nextAnchor = new Date(
        anchorDate.getFullYear(),
        anchorDate.getMonth(),
        anchorDate.getDate() + 7
      );
      setAnchorDate(nextAnchor);
      if (weekDayFilterActive) {
        const nextSel = new Date(
          selectedDate.getFullYear(),
          selectedDate.getMonth(),
          selectedDate.getDate() + 7
        );
        setSelectedDate(nextSel);
      }
    }
  };

  const handleSelectToday = () => {
    const now = new Date(nowMs);
    setSelectedDate(now);
    setAnchorDate(
      activeViewMode === 'month'
        ? new Date(now.getFullYear(), now.getMonth(), 1)
        : now
    );
    setMonthScope('day');
    setWeekDayFilterActive(false);
  };

  const handleMonthDayClick = (dayDate: Date) => {
    setSelectedDate(dayDate);
    if (dayDate.getMonth() !== anchorDate.getMonth()) {
      setAnchorDate(new Date(dayDate.getFullYear(), dayDate.getMonth(), 1));
    }
    setMonthScope('day');
  };

  const handleWeekCapsuleClick = (dayDate: Date) => {
    const clickedSame = isSameCalendarDay(dayDate, selectedDate);
    setSelectedDate(dayDate);
    if (clickedSame && weekDayFilterActive) {
      setWeekDayFilterActive(false);
    } else {
      setWeekDayFilterActive(true);
    }
  };

  const isSelectedToday = isSameCalendarDay(selectedDate, today);

  /** Flat borderless event row placed directly on #1E2225 */
  const renderMinimalEventRow = (ev: SportEvent) => {
    const evalInfo = evaluateEventBooking(ev, nowMs, {
      hideRegisteredCount: !isCoach,
    });
    const isCancelled = evalInfo.state === 'cancelled';
    const isPast = evalInfo.state === 'past';
    const isRegistered = Boolean(registeredEventIds?.has(ev.id));
    const regCount = Math.max(0, ev.registeredCount ?? 0);
    const hasCap = !ev.isUnlimitedCapacity && ev.maxCapacity > 0;
    const placeLabel = [ev.city, ev.location].find((v) => v && v.trim()) || '';

    let rightPrimary = '';
    let rightClass = 'text-[#14181A] dark:text-[#F2F5F5]';
    if (isCancelled) {
      rightPrimary = 'Annulé';
      rightClass = 'text-[#D63638] dark:text-[#FF7A75]';
    } else if (isPast) {
      rightPrimary = hasCap && isCoach ? `${regCount}/${ev.maxCapacity}` : 'Passé';
      rightClass = 'text-[#546062] dark:text-[#7E8A8F]';
    } else if (evalInfo.state === 'full') {
      rightPrimary = hasCap ? `${regCount}/${ev.maxCapacity}` : 'Complet';
      rightClass = 'text-[#D63638] dark:text-[#FF7A75]';
    } else if (isCoach) {
      rightPrimary = hasCap ? `${regCount}/${ev.maxCapacity}` : `${regCount}`;
      rightClass = 'text-[#14181A] dark:text-[#F2F5F5]';
    } else if (isRegistered) {
      rightPrimary = 'Inscrit';
      rightClass = 'text-[#1F6E65] dark:text-[#B8ECE4]';
    } else if (hasCap) {
      rightPrimary = `${regCount}/${ev.maxCapacity}`;
      rightClass = 'text-[#14181A] dark:text-[#F2F5F5]';
    } else {
      rightPrimary = evalInfo.statusLabel;
      rightClass = 'text-[#1F6E65] dark:text-[#B8ECE4]';
    }

    const secondaryLine = [
      formatCompactEventDate(ev.startAt.toDate()),
      formatTimeRange(ev.startAt.toDate(), getEventDurationMinutes(ev)),
      placeLabel,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <button
        key={ev.id}
        type="button"
        onClick={() => onSelectEvent(ev)}
        className={`group flex min-h-[64px] w-full items-center justify-between gap-4 py-3.5 text-left transition-colors duration-150 hover:bg-[#14181A]/[0.03] dark:hover:bg-[#F2F5F5]/[0.03] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4] rounded-xl ${
          isCancelled || isPast ? 'opacity-55' : ''
        }`}
      >
        <div className="min-w-0 flex-1">
          <h4
            className={`truncate text-[15px] font-semibold leading-[21px] text-[#14181A] dark:text-[#F2F5F5] ${
              isCancelled ? 'line-through' : ''
            }`}
          >
            {ev.title}
          </h4>
          <p className="mt-0.5 truncate text-[13px] leading-[18px] text-[#546062] tabular-nums dark:text-[#7E8A8F]">
            {secondaryLine}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end text-right">
          <span
            className={`text-[15px] font-semibold leading-[21px] tabular-nums whitespace-nowrap ${rightClass}`}
          >
            {rightPrimary}
          </span>
          {!isPast && !isCancelled && isCoach && hasCap && (
            <span className="mt-0.5 text-[11px] font-medium text-[#546062] tabular-nums dark:text-[#7E8A8F]">
              inscrits
            </span>
          )}
          {!isPast && !isCancelled && !isCoach && (
            <span className="mt-0.5 text-[11px] font-medium text-[#546062] tabular-nums dark:text-[#7E8A8F]">
              {formatEventPrice(ev)}
            </span>
          )}
        </div>
      </button>
    );
  };

  /** Calendar sub-view event row */
  const renderCalendarEventRow = (
    ev: SportEvent,
    showDatePrefix = false,
    isLast = false
  ) => {
    const evalInfo = evaluateEventBooking(ev, nowMs, {
      hideRegisteredCount: !isCoach,
    });
    const discStyle = getDisciplineStyle(ev.discipline, disciplines);
    const ratingSummary = ratingSummaryByEventId?.get(ev.id);
    const isCancelled = evalInfo.state === 'cancelled';
    const isPast = evalInfo.state === 'past';
    const isRegistered = Boolean(registeredEventIds?.has(ev.id));
    const knownAttendees = attendeesByEventId?.get(ev.id) ?? [];
    const totalAttendees = Math.max(
      knownAttendees.length,
      Math.max(0, ev.registeredCount ?? 0)
    );

    const statusToneClass =
      evalInfo.state === 'open'
        ? 'text-[#1F6E65] dark:text-[#B8ECE4]'
        : evalInfo.state === 'closed'
          ? 'text-[#B86A00] dark:text-[#F5B951]'
          : evalInfo.state === 'full' || evalInfo.state === 'cancelled'
            ? 'text-[#D63638] dark:text-[#FF7A75]'
            : 'text-[#546062] dark:text-[#7E8A8F]';

    return (
      <HairlineListItem
        key={ev.id}
        isLast={isLast}
        dividerInset="icon"
        onClick={() => onSelectEvent(ev)}
        className={`group ${isCancelled || isPast ? 'opacity-60' : ''}`}
        leading={
          <span
            aria-hidden="true"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14181A]/[0.05] dark:bg-[#121517]"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: discStyle.hex }}
            />
          </span>
        }
        trailing={
          <div className="flex shrink-0 items-center gap-1 self-center">
            {!isCancelled && onShareEvent && (
              <div
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <EventShareButton
                  compact
                  eventTitle={ev.title}
                  onClick={() => onShareEvent(ev)}
                />
              </div>
            )}
            <ChevronRight
              className="h-5 w-5 text-[#546062] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#1F6E65] dark:text-[#7E8A8F] dark:group-hover:text-[#B8ECE4]"
              strokeWidth={1.7}
              aria-hidden="true"
            />
          </div>
        }
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] leading-[17px] text-[#546062] tabular-nums dark:text-[#7E8A8F]">
            <span className="font-semibold text-[#14181A] dark:text-[#F2F5F5]">
              {showDatePrefix
                ? `${formatCompactEventDate(ev.startAt.toDate())} · `
                : ''}
              {formatTimeRange(ev.startAt.toDate(), getEventDurationMinutes(ev))}
              {hasEventDuration(ev) ? ` (${ev.durationMinutes} min)` : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-[#546062] dark:text-[#B8ECE4]">
              {ev.discipline}
            </span>
            {ev.city && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate">{ev.city}</span>
              </>
            )}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h4
              className={`text-[15px] font-semibold text-[#14181A] dark:text-[#F2F5F5] ${
                isCancelled ? 'line-through' : ''
              }`}
            >
              {ev.title}
            </h4>
            {ratingSummary && <EventRatingInline summary={ratingSummary} />}
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-[17px]">
            <span className={`font-semibold ${statusToneClass}`}>
              {evalInfo.statusLabel}
            </span>
            <span aria-hidden="true" className="text-[#546062] dark:text-[#7E8A8F]">
              ·
            </span>
            <span className="font-medium text-[#546062] tabular-nums dark:text-[#7E8A8F]">
              {formatEventPrice(ev)}
            </span>
            {isRegistered && (
              <>
                <span aria-hidden="true" className="text-[#546062] dark:text-[#7E8A8F]">
                  ·
                </span>
                <span className="font-semibold text-[#1F6E65] dark:text-[#B8ECE4]">
                  Inscrit
                </span>
              </>
            )}
            {totalAttendees > 0 && (
              <div className="ml-auto flex items-center -space-x-1.5">
                {knownAttendees.slice(0, 3).map((att) => (
                  <AttendeeAvatarCircle key={att.id} attendee={att} />
                ))}
                {totalAttendees > 3 && (
                  <span className="relative inline-flex h-6 min-w-[24px] shrink-0 items-center justify-center rounded-full bg-[#DCE8E6] px-1 text-[11px] font-semibold tabular-nums text-[#14181A] ring-2 ring-[#F2F5F5] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:ring-[#1E2225]">
                    +{totalAttendees - 3}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </HairlineListItem>
    );
  };

  const floatingPillLabel = kpiStats.nextEvent
    ? `${kpiStats.totalRegistered} inscrit${kpiStats.totalRegistered > 1 ? 's' : ''} · ${formatShortFrenchDate(
        kpiStats.nextEvent.startAt.toDate()
      )}`
    : `${kpiStats.totalRegistered} inscrit${kpiStats.totalRegistered > 1 ? 's' : ''}`;

  return (
    <section
      id="calendrier-section"
      className="w-full flex-1 bg-[#F2F5F5] px-5 pt-4 pb-8 dark:bg-[#1E2225] sm:px-6 sm:pt-7 lg:px-8"
    >
      <div className="mx-auto max-w-2xl lg:max-w-4xl">
        {/* 1. BLOC KPI : label discret + grand compteur gras central + bouton rond menthe #B8ECE4 */}
        <div className="relative flex items-center justify-between gap-4 pt-2 pb-7 sm:pt-4 sm:pb-9">
          <div className="w-11 shrink-0" aria-hidden="true" />

          <div className="flex flex-1 flex-col items-center text-center">
            <p className="text-[13px] font-medium tracking-[0.01em] text-[#546062] dark:text-[#7E8A8F]">
              {selectedDiscipline
                ? `Inscrits · ${selectedDiscipline}`
                : 'Inscrits actifs'}
            </p>
            <div className="mt-1.5 font-display text-[48px] font-bold leading-none tracking-[-0.03em] text-[#14181A] tabular-nums dark:text-[#F2F5F5] sm:text-[56px]">
              {loading ? '—' : kpiStats.totalRegistered}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isCoach) {
                onCreateEventForDate(selectedDate);
              } else if (onOpenNearbyMap) {
                onOpenNearbyMap();
              } else {
                setDashboardTab('map');
              }
            }}
            aria-label={isCoach ? 'Créer un événement' : 'Explorer sur la carte'}
            title={isCoach ? 'Créer un événement' : 'Explorer sur la carte'}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#B8ECE4] text-[#14181A] transition-transform duration-150 hover:bg-[#C5F1EA] active:scale-[0.94] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1E2225]"
          >
            {isCoach ? (
              <Plus className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
            ) : (
              <MapPin className="h-[19px] w-[19px]" strokeWidth={1.85} aria-hidden="true" />
            )}
          </button>
        </div>

        {/* 2. JAUGE DE CAPACITÉ : rail #121517, remplissage #B8ECE4, pastille flottante menthe */}
        <div className="mb-8 sm:mb-10">
          <div className="relative h-8 w-full">
            <span
              className="absolute bottom-0 inline-flex items-center rounded-full bg-[#B8ECE4] px-3 py-1 text-[11px] font-bold leading-none text-[#14181A] tabular-nums whitespace-nowrap transition-[left] duration-300 -translate-x-1/2"
              style={{ left: `${kpiStats.pillLeftPct}%` }}
            >
              {loading ? 'Chargement' : floatingPillLabel}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Taux de remplissage des séances à venir"
            aria-valuenow={kpiStats.pct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#DCE4E4] dark:bg-[#121517]"
          >
            <div
              className="h-full rounded-full bg-[#1F6E65] transition-[width] duration-300 dark:bg-[#B8ECE4]"
              style={{
                width: `${
                  loading
                    ? 0
                    : kpiStats.totalRegistered > 0
                      ? Math.max(8, kpiStats.pct)
                      : 0
                }%`,
              }}
            />
          </div>

          <div className="mt-2 flex items-center justify-between text-[12px] font-medium text-[#546062] tabular-nums dark:text-[#7E8A8F]">
            <span>
              {kpiStats.upcomingCount === 0
                ? 'Aucune séance à venir'
                : `${kpiStats.upcomingCount} séance${kpiStats.upcomingCount > 1 ? 's' : ''} à venir`}
            </span>
            <span>
              {kpiStats.hasLimitedCapacity
                ? `${kpiStats.totalRegistered}/${kpiStats.totalCapacity} places (${kpiStats.pct}%)`
                : 'Capacité ouverte'}
            </span>
          </div>
        </div>

        {/* 3. CARROUSEL HORIZONTAL DE CARTES CATÉGORIES (#B8ECE4, 16px radius, débordement partiel à droite) */}
        <div className="mb-8 sm:mb-10">
          <div className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-1 no-scrollbar sm:mx-0 sm:px-0">
            {loading
              ? Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-[68px] w-[176px] shrink-0 animate-pulse rounded-2xl bg-[#B8ECE4]/40"
                  />
                ))
              : disciplineCards.map((card) => {
                  const Icon = getDisciplineIcon(card.iconKey);
                  const isActive =
                    selectedDiscipline !== null &&
                    selectedDiscipline.toLowerCase() === card.name.toLowerCase();
                  const isDimmed =
                    selectedDiscipline !== null && !isActive;
                  const countText = card.hasLimited
                    ? `${card.registered}/${card.capacity}`
                    : `${card.eventCount}`;

                  return (
                    <button
                      key={card.name}
                      type="button"
                      onClick={() =>
                        setSelectedDiscipline((prev) =>
                          prev && prev.toLowerCase() === card.name.toLowerCase()
                            ? null
                            : card.name
                        )
                      }
                      aria-pressed={isActive}
                      className={`flex h-[68px] min-w-[168px] shrink-0 items-center justify-between gap-3 rounded-2xl bg-[#B8ECE4] px-4 text-left text-[#14181A] transition-all duration-150 cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#F2F5F5] ${
                        isActive
                          ? 'ring-2 ring-[#14181A] dark:ring-[#F2F5F5]'
                          : isDimmed
                            ? 'opacity-45 hover:opacity-80'
                            : 'hover:bg-[#C5F1EA]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon
                          className="h-5 w-5 shrink-0 text-[#14181A]"
                          strokeWidth={1.65}
                          aria-hidden="true"
                        />
                        <span className="truncate text-[14px] font-semibold leading-tight text-[#14181A]">
                          {card.name}
                        </span>
                      </span>
                      <span className="shrink-0 text-[13px] font-bold text-[#14181A]/85 tabular-nums whitespace-nowrap">
                        {countText}
                      </span>
                    </button>
                  );
                })}
          </div>
        </div>

        {/* Clean Unboxed View Switcher (Événements | Calendrier | Carte) */}
        <div className="mb-3 flex items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Mode d’affichage des événements"
            className="flex items-center gap-5"
          >
            {(
              [
                { id: 'events', label: 'Événements' },
                { id: 'calendar', label: 'Calendrier' },
                { id: 'map', label: 'Carte' },
              ] as const
            ).map((tab) => {
              const active = dashboardTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setDashboardTab(tab.id)}
                  className={`relative min-h-[40px] pb-1 text-[14px] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4] rounded-sm ${
                    active
                      ? 'font-semibold text-[#14181A] dark:text-[#F2F5F5]'
                      : 'font-medium text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#1F6E65] dark:bg-[#B8ECE4]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {selectedDiscipline && dashboardTab === 'events' && (
            <button
              type="button"
              onClick={() => setSelectedDiscipline(null)}
              className="min-h-[36px] text-[12px] font-semibold text-[#1F6E65] hover:underline dark:text-[#B8ECE4] cursor-pointer whitespace-nowrap"
            >
              Tout afficher
            </button>
          )}
        </div>

        {/* 4. CONTENU PRINCIPAL */}
        {dashboardTab === 'events' ? (
          /* LISTE SANS BORDURES NI CARTES INDIVIDUELLES posée directement sur #1E2225 */
          <div className="pt-1">
            {loading ? (
              <div className="space-y-4 py-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-12 w-full animate-pulse rounded-xl bg-[#14181A]/[0.05] dark:bg-[#F2F5F5]/[0.05]"
                  />
                ))}
              </div>
            ) : listUpcomingEvents.length === 0 && listPastEvents.length === 0 ? (
              <div className="py-12 text-center">
                <CalendarIcon
                  className="mx-auto h-7 w-7 text-[#546062] dark:text-[#7E8A8F]"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
                <p className="mt-3 text-[15px] font-semibold text-[#14181A] dark:text-[#F2F5F5]">
                  {selectedDiscipline
                    ? `Aucune séance pour ${selectedDiscipline}`
                    : 'Aucun événement planifié'}
                </p>
                <p className="mt-1 text-[13px] text-[#546062] dark:text-[#7E8A8F]">
                  {selectedDiscipline
                    ? 'Sélectionnez une autre catégorie ou affichez toutes les séances.'
                    : 'Les prochaines séances apparaîtront ici.'}
                </p>
                {isCoach && !selectedDiscipline && (
                  <button
                    type="button"
                    onClick={() => onCreateEventForDate(selectedDate)}
                    className="mt-5 inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#B8ECE4] px-5 text-[14px] font-semibold text-[#14181A] hover:bg-[#C5F1EA] cursor-pointer"
                  >
                    <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    Créer un événement
                  </button>
                )}
              </div>
            ) : (
              <div>
                {listUpcomingEvents.length > 0 && (
                  <div>
                    <p className="mb-1 text-[12px] font-medium text-[#546062] dark:text-[#7E8A8F]">
                      Séances à venir
                    </p>
                    <div>{listUpcomingEvents.map((ev) => renderMinimalEventRow(ev))}</div>
                  </div>
                )}

                {listPastEvents.length > 0 && (
                  <div className={listUpcomingEvents.length > 0 ? 'mt-8' : ''}>
                    <button
                      type="button"
                      onClick={() => setPastEventsExpanded((prev) => !prev)}
                      aria-expanded={pastEventsExpanded}
                      className="mb-1 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg py-1 pr-2 text-[12px] font-medium text-[#546062] transition-colors hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4]"
                    >
                      <span>Séances passées</span>
                      <span className="tabular-nums opacity-80">
                        ({listPastEvents.length})
                      </span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${
                          pastEventsExpanded ? 'rotate-180' : ''
                        }`}
                        strokeWidth={1.85}
                        aria-hidden="true"
                      />
                    </button>
                    {pastEventsExpanded && (
                      <div>{listPastEvents.map((ev) => renderMinimalEventRow(ev))}</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : dashboardTab === 'map' ? (
          <div className="pt-2 space-y-2.5">
            {filteredEvents.length === 0 ? (
              <p className="py-10 text-center text-[14px] text-[#546062] dark:text-[#7E8A8F]">
                Aucun événement à afficher sur la carte.
              </p>
            ) : (
              <>
                <EventsOverviewMap
                  events={
                    selectedDiscipline
                      ? filteredEvents.filter(
                          (ev) =>
                            ev.discipline.toLowerCase() ===
                            selectedDiscipline.toLowerCase()
                        )
                      : filteredEvents
                  }
                  disciplines={disciplines}
                  hasMapsApiKey={hasMapsApiKey}
                  heightClass="h-[340px] sm:h-[420px]"
                  onSelectEvent={onSelectEvent}
                />
                <p className="text-[12px] text-[#546062] dark:text-[#7E8A8F]">
                  Touchez un repère sur la carte pour ouvrir le détail de la séance.
                </p>
              </>
            )}
          </div>
        ) : (
          /* VUE CALENDRIER INTERACTIVE (Mois / Semaine) */
          <div className="mt-2 overflow-hidden rounded-3xl border border-[#14181A]/[0.07] bg-white dark:border-[#F2F5F5]/[0.07] dark:bg-[#252A2E]">
            <div key={activeViewMode} className="timer-step-enter">
              {loading ? (
                <div className="p-5 sm:p-6">
                  <div className="grid grid-cols-7 gap-2">
                    {Array.from({ length: 35 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-11 animate-pulse rounded-full bg-[#14181A]/[0.06] dark:bg-[#F2F5F5]/[0.06]"
                      />
                    ))}
                  </div>
                </div>
              ) : activeViewMode === 'month' ? (
                <div className="grid grid-cols-1 md:grid-cols-[216px_1fr] lg:grid-cols-[240px_1fr]">
                  {/* Selected Day Recap */}
                  <div className="flex flex-row items-center justify-between gap-4 border-b border-[#14181A]/[0.07] p-5 dark:border-[#F2F5F5]/[0.07] md:flex-col md:items-start md:justify-between md:border-b-0 md:border-r md:p-6">
                    <div className="flex items-center gap-3 md:flex-col md:items-start md:gap-4">
                      <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#B8ECE4] text-[#14181A]">
                        <CalendarIcon
                          className="h-5 w-5"
                          strokeWidth={1.7}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold text-[#1F6E65] dark:text-[#B8ECE4]">
                          {selectedMonthShort} {selectedDate.getFullYear()}
                        </p>
                        <p className="mt-0.5 text-[14px] text-[#546062] dark:text-[#7E8A8F]">
                          {selectedWeekdayLabel}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col items-end md:mt-3 md:items-start">
                      <div className="font-display text-[52px] font-bold leading-none tracking-tight text-[#14181A] tabular-nums dark:text-[#F2F5F5] md:text-[68px]">
                        {selectedDate.getDate()}
                      </div>
                      <p className="mt-1.5 text-[12px] font-medium text-[#546062] tabular-nums dark:text-[#7E8A8F] md:mt-2">
                        {activeSelectedDayCount === 0
                          ? 'Aucune séance'
                          : `${activeSelectedDayCount} séance${activeSelectedDayCount > 1 ? 's' : ''}`}
                      </p>
                      {!isSelectedToday && (
                        <button
                          type="button"
                          onClick={handleSelectToday}
                          className="mt-2 min-h-[36px] rounded-full bg-[#14181A]/[0.06] px-3.5 text-[12px] font-semibold text-[#14181A] hover:bg-[#14181A]/[0.12] dark:bg-[#121517] dark:text-[#B8ECE4] dark:hover:bg-[#1E2225] cursor-pointer"
                        >
                          Aujourd’hui
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Month Grid */}
                  <div className="p-4 sm:p-6">
                    <div className="flex items-center justify-between gap-2 pb-4">
                      <h2 className="text-[18px] font-semibold text-[#14181A] dark:text-[#F2F5F5]">
                        {monthTitle}
                      </h2>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handlePrev}
                          aria-label="Mois précédent"
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14181A]/[0.05] text-[#14181A] hover:bg-[#14181A]/[0.1] dark:bg-[#121517] dark:text-[#F2F5F5] dark:hover:bg-[#1E2225] cursor-pointer"
                        >
                          <ChevronLeft className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={handleNext}
                          aria-label="Mois suivant"
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14181A]/[0.05] text-[#14181A] hover:bg-[#14181A]/[0.1] dark:bg-[#121517] dark:text-[#F2F5F5] dark:hover:bg-[#1E2225] cursor-pointer"
                        >
                          <ChevronRight className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('week')}
                          aria-label="Réduire en vue semaine"
                          className="ml-0.5 inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#14181A]/[0.06] px-3 text-[12px] font-semibold text-[#14181A] hover:bg-[#14181A]/[0.12] dark:bg-[#121517] dark:text-[#F2F5F5] dark:hover:bg-[#1E2225] whitespace-nowrap cursor-pointer"
                        >
                          <Minimize2 className="h-4 w-4 text-[#1F6E65] dark:text-[#B8ECE4]" strokeWidth={1.7} aria-hidden="true" />
                          <span className="hidden sm:inline">Semaine</span>
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 pb-1.5">
                      {WEEKDAY_HEADERS.map((day) => (
                        <div
                          key={day}
                          className="py-1 text-center text-[11px] font-semibold tracking-wider text-[#546062] dark:text-[#7E8A8F]"
                        >
                          {day}
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-7 gap-y-1">
                      {monthDays.map((dayDate) => {
                        const isCurrentMonth =
                          dayDate.getMonth() === anchorDate.getMonth();
                        const isToday = isSameCalendarDay(dayDate, today);
                        const isSelected = isSameCalendarDay(dayDate, selectedDate);
                        const dayEvents = getEventsForDate(dayDate);
                        const hasEvents = dayEvents.length > 0;
                        const firstDiscHex = hasEvents
                          ? getDisciplineStyle(dayEvents[0].discipline, disciplines).hex
                          : undefined;

                        return (
                          <div
                            key={dayDate.toISOString()}
                            className="group relative flex min-h-[46px] items-center justify-center sm:min-h-[50px]"
                          >
                            <button
                              type="button"
                              onClick={() => handleMonthDayClick(dayDate)}
                              aria-label={`${formatFrenchDateLong(dayDate)}${
                                hasEvents
                                  ? `, ${dayEvents.length} séance${dayEvents.length > 1 ? 's' : ''}`
                                  : ''
                              }`}
                              aria-pressed={isSelected}
                              className={`relative inline-flex h-10 w-10 flex-col items-center justify-center rounded-full text-[14px] tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4] ${
                                isSelected
                                  ? 'bg-[#B8ECE4] font-bold text-[#14181A]'
                                  : isToday
                                    ? 'ring-1 ring-[#1F6E65] font-semibold text-[#1F6E65] hover:bg-[#14181A]/[0.06] dark:ring-[#B8ECE4] dark:text-[#B8ECE4] dark:hover:bg-[#1E2225]'
                                    : isCurrentMonth
                                      ? 'font-medium text-[#14181A] hover:bg-[#14181A]/[0.06] dark:text-[#F2F5F5] dark:hover:bg-[#1E2225]'
                                      : 'font-normal text-[#546062]/40 hover:bg-[#14181A]/[0.04] dark:text-[#7E8A8F]/40 dark:hover:bg-[#1E2225]/60'
                              }`}
                            >
                              <span className="leading-none">{dayDate.getDate()}</span>
                              {hasEvents && (
                                <span
                                  aria-hidden="true"
                                  className="absolute bottom-1 flex items-center gap-0.5"
                                >
                                  {dayEvents.slice(0, 3).map((ev) => {
                                    const color = isSelected
                                      ? '#14181A'
                                      : getDisciplineStyle(
                                          ev.discipline,
                                          disciplines
                                        ).hex || firstDiscHex;
                                    return (
                                      <span
                                        key={ev.id}
                                        className="h-1 w-1 rounded-full"
                                        style={{ backgroundColor: color }}
                                      />
                                    );
                                  })}
                                </span>
                              )}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label="Semaine précédente"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#14181A]/[0.05] text-[#14181A] hover:bg-[#14181A]/[0.1] dark:bg-[#121517] dark:text-[#F2F5F5] dark:hover:bg-[#1E2225] cursor-pointer"
                      >
                        <ChevronLeft className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
                      </button>
                      <h2 className="truncate capitalize text-[18px] font-semibold text-[#14181A] dark:text-[#F2F5F5] px-1">
                        {weekRangeLabel}
                      </h2>
                      <button
                        type="button"
                        onClick={handleNext}
                        aria-label="Semaine suivante"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#14181A]/[0.05] text-[#14181A] hover:bg-[#14181A]/[0.1] dark:bg-[#121517] dark:text-[#F2F5F5] dark:hover:bg-[#1E2225] cursor-pointer"
                      >
                        <ChevronRight className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!isSelectedToday && (
                        <button
                          type="button"
                          onClick={handleSelectToday}
                          className="min-h-[40px] rounded-full px-3 text-[12px] font-semibold text-[#1F6E65] dark:text-[#B8ECE4] cursor-pointer whitespace-nowrap"
                        >
                          Aujourd’hui
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setViewMode('month')}
                        aria-label="Afficher la vue mois"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#14181A]/[0.06] px-3 text-[12px] font-semibold text-[#14181A] hover:bg-[#14181A]/[0.12] dark:bg-[#121517] dark:text-[#F2F5F5] dark:hover:bg-[#1E2225] whitespace-nowrap cursor-pointer"
                      >
                        <Maximize2 className="h-4 w-4 text-[#1F6E65] dark:text-[#B8ECE4]" strokeWidth={1.7} aria-hidden="true" />
                        <span>Mois</span>
                      </button>
                    </div>
                  </div>

                  <div
                    role="tablist"
                    aria-label="Jours de la semaine"
                    className="grid grid-cols-7 gap-1.5 sm:gap-2.5"
                  >
                    {weekDays.map((dayDate) => {
                      const isToday = isSameCalendarDay(dayDate, today);
                      const isSelected = isSameCalendarDay(dayDate, selectedDate);
                      const dayEvents = getEventsForDate(dayDate);
                      const weekdayIdx = getMondayWeekdayIndex(dayDate);

                      return (
                        <button
                          key={dayDate.toISOString()}
                          type="button"
                          role="tab"
                          aria-selected={isSelected}
                          aria-label={`${formatFrenchDateLong(dayDate)}${
                            dayEvents.length > 0
                              ? `, ${dayEvents.length} séance${dayEvents.length > 1 ? 's' : ''}`
                              : ''
                          }`}
                          onClick={() => handleWeekCapsuleClick(dayDate)}
                          className={`relative flex min-h-[68px] sm:min-h-[74px] flex-col items-center justify-center gap-1 rounded-full px-1 py-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E65] dark:focus-visible:ring-[#B8ECE4] ${
                            isSelected
                              ? 'bg-[#B8ECE4] text-[#14181A]'
                              : isToday
                                ? 'bg-[#B8ECE4]/14 text-[#1F6E65] ring-1 ring-[#1F6E65]/50 dark:text-[#B8ECE4] dark:ring-[#B8ECE4]/50'
                                : 'bg-[#14181A]/[0.04] text-[#14181A] hover:bg-[#14181A]/[0.08] dark:bg-[#121517] dark:text-[#F2F5F5] dark:hover:bg-[#1E2225]'
                          }`}
                        >
                          <span
                            className={`text-[11px] font-semibold ${
                              isSelected
                                ? 'text-[#14181A]/80'
                                : isToday
                                  ? 'text-[#1F6E65] dark:text-[#B8ECE4]'
                                  : 'text-[#546062] dark:text-[#7E8A8F]'
                            }`}
                          >
                            {WEEKDAY_CAPSULE_SHORT[weekdayIdx]}
                          </span>
                          <span className="font-display text-[17px] font-bold leading-none tabular-nums">
                            {dayDate.getDate()}
                          </span>
                          <span className="flex h-1.5 items-center gap-0.5">
                            {dayEvents.slice(0, 3).map((ev) => (
                              <span
                                key={ev.id}
                                aria-hidden="true"
                                className="h-1.5 w-1.5 rounded-full"
                                style={{
                                  backgroundColor: isSelected
                                    ? '#14181A'
                                    : getDisciplineStyle(ev.discipline, disciplines)
                                        .hex,
                                }}
                              />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-[#14181A]/[0.07] dark:border-[#F2F5F5]/[0.07]" />

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
              <div className="min-w-0">
                <h3 className="text-[16px] font-semibold capitalize text-[#14181A] dark:text-[#F2F5F5]">
                  {activeViewMode === 'week'
                    ? weekDayFilterActive
                      ? formatFrenchDateLong(selectedDate)
                      : 'Séances de la semaine'
                    : monthScope === 'month'
                      ? `Séances — ${monthTitle}`
                      : formatFrenchDateLong(selectedDate)}
                </h3>
                <p className="mt-0.5 text-[12px] font-medium text-[#546062] tabular-nums dark:text-[#7E8A8F]">
                  {activeViewMode === 'week'
                    ? activeWeekCount === 0
                      ? 'Aucune séance à venir'
                      : `${activeWeekCount} séance${activeWeekCount > 1 ? 's' : ''}`
                    : activeMapEventsCount === 0
                      ? 'Aucune séance à venir'
                      : `${activeMapEventsCount} séance${activeMapEventsCount > 1 ? 's' : ''}`}
                </p>
              </div>
              {activeViewMode === 'week' && weekDayFilterActive && (
                <button
                  type="button"
                  onClick={() => setWeekDayFilterActive(false)}
                  className="min-h-[38px] rounded-full bg-[#B8ECE4] px-3.5 text-[12px] font-semibold text-[#14181A] hover:bg-[#C5F1EA] cursor-pointer"
                >
                  Toute la semaine
                </button>
              )}
            </div>

            {activeViewMode === 'week' ? (
              allWeekEventsFlat.length === 0 ? (
                <div className="border-t border-[#14181A]/[0.07] px-6 py-9 text-center dark:border-[#F2F5F5]/[0.07]">
                  <p className="text-[14px] font-medium text-[#546062] dark:text-[#7E8A8F]">
                    Aucune séance sur cette période.
                  </p>
                </div>
              ) : (
                <div className="border-t border-[#14181A]/[0.07] dark:border-[#F2F5F5]/[0.07]">
                  {weekGroupedEvents.map((group) => (
                    <div key={group.date.toISOString()}>
                      {!weekDayFilterActive && (
                        <h4 className="border-b border-[#14181A]/[0.07] bg-[#F2F5F5]/60 px-4 py-2 text-[12px] font-semibold capitalize text-[#546062] dark:border-[#F2F5F5]/[0.07] dark:bg-[#121517]/60 dark:text-[#7E8A8F] sm:px-5">
                          {formatFrenchDateLong(group.date)}
                        </h4>
                      )}
                      <HairlineList surface="flush">
                        {group.events.map((ev, idx) =>
                          renderCalendarEventRow(
                            ev,
                            false,
                            idx === group.events.length - 1
                          )
                        )}
                      </HairlineList>
                    </div>
                  ))}
                </div>
              )
            ) : mapEvents.length === 0 ? (
              <div className="border-t border-[#14181A]/[0.07] px-6 py-9 text-center dark:border-[#F2F5F5]/[0.07]">
                <p className="text-[14px] font-medium text-[#546062] dark:text-[#7E8A8F]">
                  {monthScope === 'month'
                    ? 'Aucune séance ce mois-ci.'
                    : 'Aucune séance ce jour.'}
                </p>
                {monthScope === 'day' && eventsForCurrentMonth.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMonthScope('month')}
                    className="mt-3 min-h-[40px] rounded-full bg-[#B8ECE4] px-4 text-[13px] font-semibold text-[#14181A] hover:bg-[#C5F1EA] cursor-pointer"
                  >
                    Voir tout le mois
                  </button>
                )}
              </div>
            ) : (
              <div className="border-t border-[#14181A]/[0.07] dark:border-[#F2F5F5]/[0.07]">
                <HairlineList surface="flush">
                  {mapEvents.map((ev, idx) =>
                    renderCalendarEventRow(
                      ev,
                      monthScope === 'month',
                      idx === mapEvents.length - 1
                    )
                  )}
                </HairlineList>
              </div>
            )}
          </div>
        )}
      </div>

      {lightboxImage && (
        <EventImageLightbox
          src={lightboxImage.src}
          title={lightboxImage.title}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </section>
  );
}
