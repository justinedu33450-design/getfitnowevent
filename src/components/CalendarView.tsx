import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Dumbbell,
  ExternalLink,
  List,
  Lock,
  Map as MapIcon,
  MapPin,
  Maximize2,
  MessageSquare,
  Plus,
  User,
  UserCheck,
} from 'lucide-react';
import {
  DisciplineItem,
  EventAttendeeAvatar,
  EventRatingSummary,
  SportEvent,
} from '../types';
import {
  canMemberMessageEventCoach,
  evaluateEventBooking,
  formatEventCoachesLabel,
  formatEventPrice,
  formatExternalUrlLabel,
  formatFrenchDateLong,
  formatFrenchTime,
  formatPaymentModeLabel,
  formatTimeRange,
  getEventCoachNames,
  getEventDurationMinutes,
  getMonthDaysGrid,
  getSafeEventCoverImageSrc,
  getSafeExternalHref,
  getWeekDays,
  hasEventDuration,
  isPermanentGeneralEvent,
  isSameCalendarDay,
  normalizeCoverImagePosition,
} from '../utils/dateAndValidation';
import { getDisciplineStyle } from '../utils/disciplineColors';
import { DisciplineIcon } from './DisciplineIcon';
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

const WEEKDAY_LABELS = ['LU', 'MA', 'ME', 'JE', 'VE', 'SA', 'DI'];

function getAttendeeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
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
        className="relative h-7 w-7 shrink-0 rounded-full bg-[#F2F2F7] object-cover ring-2 ring-white dark:bg-[#2C2C2E] dark:ring-[#1C1C1E]"
      />
    );
  }

  if (attendee.isAnonymousPlaceholder) {
    return (
      <span
        title={attendee.name}
        aria-label={attendee.name}
        className="relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] ring-2 ring-white dark:bg-[#2C2C2E] dark:ring-[#1C1C1E]"
      >
        <User className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    );
  }

  return (
    <span
      title={attendee.name}
      aria-label={attendee.name}
      className="relative inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#007AFF]/20 bg-[#007AFF]/12 text-[10px] font-semibold text-[#007AFF] ring-2 ring-white select-none dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/20 dark:text-[#0A84FF] dark:ring-[#1C1C1E]"
    >
      {getAttendeeInitials(attendee.name)}
    </span>
  );
}

export function CalendarView({
  events,
  disciplines,
  viewMode = 'month',
  nowMs,
  isCoach,
  isCoachAdmin = false,
  registeredEventIds,
  attendeesByEventId,
  onShareEvent,
  ratingSummaryByEventId,
  loading,
  hasMapsApiKey,
  onSelectEvent,
  onCreateEventForDate,
  onMessageCoach,
}: CalendarViewProps) {
  const [dayDisplayMode, setDayDisplayMode] = useState<'list' | 'map'>('list');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  const [dayAgendaExpanded, setDayAgendaExpanded] = useState(false);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    title: string;
  } | null>(null);
  const prevSelectedDayKeyRef = useRef<string | null>(null);
  const prevHasEventsRef = useRef<boolean>(false);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const filteredEvents = useMemo(
    () => events.filter((ev) => !isPermanentGeneralEvent(ev)),
    [events]
  );

  const monthDays = useMemo(
    () => getMonthDaysGrid(anchorDate.getFullYear(), anchorDate.getMonth()),
    [anchorDate]
  );

  const weekDays = useMemo(() => getWeekDays(anchorDate), [anchorDate]);

  const eventsForSelectedDay = useMemo(() => {
    return filteredEvents.filter((ev) =>
      isSameCalendarDay(ev.startAt.toDate(), selectedDate)
    );
  }, [filteredEvents, selectedDate]);

  const selectedDayKey = `${selectedDate.getFullYear()}-${selectedDate.getMonth()}-${selectedDate.getDate()}`;
  const hasEventsForSelectedDay = eventsForSelectedDay.length > 0;

  useEffect(() => {
    const dayChanged = prevSelectedDayKeyRef.current !== selectedDayKey;
    const eventsPresenceChanged =
      prevHasEventsRef.current !== hasEventsForSelectedDay;

    prevSelectedDayKeyRef.current = selectedDayKey;
    prevHasEventsRef.current = hasEventsForSelectedDay;

    if (dayChanged || eventsPresenceChanged) {
      setDayAgendaExpanded(hasEventsForSelectedDay);
    }
    if (dayChanged) {
      setCarouselIndex(0);
      if (carouselRef.current) {
        carouselRef.current.scrollTo({ left: 0, behavior: 'auto' });
      }
    }
  }, [selectedDayKey, hasEventsForSelectedDay]);

  const scrollCarouselToIndex = (targetIdx: number) => {
    const container = carouselRef.current;
    if (!container) return;
    const clamped = Math.max(
      0,
      Math.min(targetIdx, eventsForSelectedDay.length - 1)
    );
    const cardEl = container.children[clamped] as HTMLElement | undefined;
    if (cardEl) {
      container.scrollTo({
        left: cardEl.offsetLeft,
        behavior: 'smooth',
      });
    }
    setCarouselIndex(clamped);
  };

  const handleCarouselScroll = () => {
    const container = carouselRef.current;
    if (!container || container.children.length === 0) return;
    const scrollLeft = container.scrollLeft;
    let closestIdx = 0;
    let closestDist = Infinity;
    for (let i = 0; i < container.children.length; i++) {
      const child = container.children[i] as HTMLElement;
      const dist = Math.abs(child.offsetLeft - scrollLeft);
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = i;
      }
    }
    if (closestIdx !== carouselIndex) {
      setCarouselIndex(closestIdx);
    }
  };

  const headerTitle = useMemo(() => {
    if (viewMode === 'month') {
      return new Intl.DateTimeFormat('fr-FR', {
        month: 'long',
        year: 'numeric',
      }).format(anchorDate);
    }
    const start = weekDays[0];
    const end = weekDays[6];
    const fmtDay = new Intl.DateTimeFormat('fr-FR', {
      day: 'numeric',
      month: 'short',
    });
    return `Semaine du ${fmtDay.format(start)} au ${fmtDay.format(end)} ${end.getFullYear()}`;
  }, [viewMode, anchorDate, weekDays]);

  const handlePrev = () => {
    if (viewMode === 'month') {
      setAnchorDate(
        new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 1, 1)
      );
    } else {
      setAnchorDate(
        new Date(
          anchorDate.getFullYear(),
          anchorDate.getMonth(),
          anchorDate.getDate() - 7
        )
      );
    }
  };

  const handleNext = () => {
    if (viewMode === 'month') {
      setAnchorDate(
        new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1)
      );
    } else {
      setAnchorDate(
        new Date(
          anchorDate.getFullYear(),
          anchorDate.getMonth(),
          anchorDate.getDate() + 7
        )
      );
    }
  };

  const today = new Date(nowMs);

  const getEventVisualState = (ev: SportEvent) => {
    const evalState = evaluateEventBooking(ev, nowMs, {
      hideRegisteredCount: !isCoach,
    }).state;
    const discStyle = getDisciplineStyle(ev.discipline, disciplines);
    const isMuted = evalState === 'cancelled' || evalState === 'past';

    const statusColor =
      evalState === 'open'
        ? 'text-[#34C759] dark:text-[#30D158]'
        : evalState === 'closed'
          ? 'text-[#FF9500] dark:text-[#FF9F0A]'
          : evalState === 'full' || evalState === 'cancelled'
            ? 'text-[#FF3B30] dark:text-[#FF453A]'
            : 'text-[var(--ios-label-secondary)]';

    const container =
      evalState === 'cancelled'
        ? 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] line-through hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:hover:bg-[#2C2C2E]'
        : isMuted
          ? 'border-[var(--ios-separator)] bg-[#F2F2F7]/70 text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] dark:bg-[#1C1C1E]/70 dark:hover:bg-[#1C1C1E]'
          : `${discStyle.border} ${discStyle.cardBg} text-black dark:text-white`;

    return {
      discStyle,
      container,
      dotColor: discStyle.swatchBg,
      statusColor,
      evalState,
    };
  };

  return (
    <section
      id="calendrier-section"
      className="w-full flex-1 bg-white px-4 py-6 dark:bg-black sm:px-6 sm:py-8 lg:px-8"
    >
      <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-col gap-5">
        <div className="overflow-hidden rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#1C1C1E] sm:p-5">
          <div className="flex items-center justify-between rounded-[12px] bg-white px-2 py-1.5 dark:bg-[#2C2C2E]">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Période précédente"
              className="flex h-11 w-11 items-center justify-center rounded-[12px] text-[#007AFF] transition-colors hover:bg-[#F2F2F7] dark:text-[#0A84FF] dark:hover:bg-[#3A3A3C] cursor-pointer"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>

            <h2 className="ios-headline text-black capitalize dark:text-white">
              {headerTitle}
            </h2>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Période suivante"
              className="flex h-11 w-11 items-center justify-center rounded-[12px] text-[#007AFF] transition-colors hover:bg-[#F2F2F7] dark:text-[#0A84FF] dark:hover:bg-[#3A3A3C] cursor-pointer"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <div className="pt-4 space-y-3">
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: 35 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-11 sm:h-12 animate-pulse rounded-full bg-white dark:bg-[#2C2C2E]"
                  />
                ))}
              </div>
            </div>
          ) : viewMode === 'month' ? (
            <div className="pt-4">
              {/* Weekday Headers (2-letter uppercase, Monday start) */}
              <div className="grid grid-cols-7 pb-2">
                {WEEKDAY_LABELS.map((day) => (
                  <div
                    key={day}
                    className="py-1 text-center text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-label-secondary)]"
                  >
                    {day}
                  </div>
                ))}
              </div>

              {/* Numeric Calendar Grid (7x5 / dynamic exact weeks) */}
              <div className="grid grid-cols-7 gap-y-1.5 sm:gap-y-2">
                {monthDays.map((dayDate) => {
                  const isCurrentMonth =
                    dayDate.getMonth() === anchorDate.getMonth();
                  const isToday = isSameCalendarDay(dayDate, today);
                  const isSelected = isSameCalendarDay(dayDate, selectedDate);
                  const dayEvents = filteredEvents.filter((ev) =>
                    isSameCalendarDay(ev.startAt.toDate(), dayDate)
                  );
                  const hasEvents = dayEvents.length > 0;

                  return (
                    <div
                      key={dayDate.toISOString()}
                      onClick={() => setSelectedDate(dayDate)}
                      role="button"
                      tabIndex={0}
                      aria-label={`${formatFrenchDateLong(dayDate)}${
                        hasEvents
                          ? `, ${dayEvents.length} séance${dayEvents.length > 1 ? 's' : ''}`
                          : ''
                      }`}
                      aria-pressed={isSelected}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedDate(dayDate);
                        }
                      }}
                      className="group relative flex min-h-[48px] items-center justify-center rounded-[12px] transition-colors cursor-pointer sm:min-h-[56px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
                    >
                      <span
                        className={`relative inline-flex h-11 w-11 items-center justify-center rounded-full text-[15px] tabular-nums transition-all ${
                          isSelected
                            ? 'bg-[#007AFF] font-semibold text-white dark:bg-[#0A84FF]'
                            : isToday
                              ? 'bg-[#007AFF]/12 font-semibold text-[#007AFF] hover:bg-[#007AFF]/20 dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]'
                              : isCurrentMonth
                                ? 'font-normal text-black hover:bg-white dark:text-white dark:hover:bg-[#2C2C2E]'
                                : 'font-normal text-[var(--ios-label-tertiary)] hover:bg-white/60 dark:hover:bg-[#2C2C2E]/60'
                        }`}
                      >
                        {dayDate.getDate()}
                        {hasEvents && (
                          <span
                            aria-hidden="true"
                            className={`absolute -right-1 -top-1 inline-flex items-center justify-center rounded-full ring-2 tabular-nums leading-none ${
                              dayEvents.length > 1
                                ? 'h-[17px] min-w-[17px] px-1 text-[11px] font-semibold text-white'
                                : 'h-[12px] w-[12px]'
                            } ${
                              isSelected
                                ? 'bg-[#34C759] ring-[#F2F2F7] dark:bg-[#30D158] dark:ring-[#1C1C1E]'
                                : 'bg-[#007AFF] ring-[#F2F2F7] dark:bg-[#0A84FF] dark:ring-[#1C1C1E]'
                            }`}
                          >
                            {dayEvents.length > 1 ? dayEvents.length : null}
                          </span>
                        )}
                      </span>

                      {isCoach && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCreateEventForDate(dayDate);
                          }}
                          title="Planifier une séance ce jour"
                          aria-label={`Planifier une séance le ${formatFrenchDateLong(dayDate)}`}
                          className="hidden h-5 w-5 items-center justify-center rounded-full text-[var(--ios-label-secondary)] hover:bg-black/[0.06] hover:text-[#007AFF] dark:hover:bg-white/[0.1] dark:hover:text-[#0A84FF] sm:group-hover:inline-flex absolute right-1 bottom-1 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Week View */
            <div className="mt-4 divide-y divide-[var(--ios-separator)] overflow-hidden rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#2C2C2E]">
              {weekDays.map((dayDate) => {
                const isToday = isSameCalendarDay(dayDate, today);
                const isSelected = isSameCalendarDay(dayDate, selectedDate);
                const dayEvents = filteredEvents.filter((ev) =>
                  isSameCalendarDay(ev.startAt.toDate(), dayDate)
                );

                return (
                  <div
                    key={dayDate.toISOString()}
                    onClick={() => setSelectedDate(dayDate)}
                    className={`flex flex-col gap-3 p-3.5 sm:p-4 md:flex-row md:items-start md:gap-4 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#007AFF]/[0.06] dark:bg-[#0A84FF]/[0.1]'
                        : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 md:w-36 md:shrink-0 xl:w-44">
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-semibold capitalize ${
                            isSelected
                              ? 'text-[#007AFF] dark:text-[#0A84FF]'
                              : 'text-black dark:text-white'
                          }`}
                        >
                          {new Intl.DateTimeFormat('fr-FR', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'short',
                          }).format(dayDate)}
                        </p>
                        {isToday && (
                          <span className="text-xs font-medium text-[#007AFF] dark:text-[#0A84FF]">
                            Aujourd’hui
                          </span>
                        )}
                      </div>
                      {isCoach && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onCreateEventForDate(dayDate);
                          }}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-[#007AFF] dark:bg-[#1C1C1E] dark:hover:text-[#0A84FF] cursor-pointer"
                          title="Ajouter une séance ce jour"
                        >
                          <Plus className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <div className="min-w-0 flex-1 space-y-2.5">
                      {dayEvents.length === 0 ? (
                        <p className="py-1 text-xs text-[var(--ios-label-tertiary)]">
                          Aucune séance programmée
                        </p>
                      ) : (
                        dayEvents.map((ev) => {
                          const evalInfo = evaluateEventBooking(ev, nowMs, {
                            hideRegisteredCount: !isCoach,
                          });
                          const style = getEventVisualState(ev);
                          const ratingSummary = ratingSummaryByEventId?.get(ev.id);
                          const coverImageSrc = getSafeEventCoverImageSrc(
                            ev.coverImageUrl
                          );
                          const coverImagePosition = normalizeCoverImagePosition(
                            ev.coverImagePosition
                          );
                          return (
                            <div
                              key={ev.id}
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectEvent(ev);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  onSelectEvent(ev);
                                }
                              }}
                              className={`flex w-full min-w-0 flex-col gap-3 rounded-[14px] border p-3 sm:p-3.5 text-left transition-colors cursor-pointer xl:flex-row xl:items-center xl:justify-between xl:gap-4 ${style.container}`}
                            >
                              <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-start">
                                {coverImageSrc && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setLightboxImage({
                                        src: coverImageSrc,
                                        title: ev.title,
                                      });
                                    }}
                                    aria-label={`Agrandir le visuel de ${ev.title}`}
                                    className="group relative aspect-[16/9] w-full overflow-hidden rounded-[10px] border border-[var(--ios-separator)] bg-black sm:aspect-auto sm:h-20 sm:w-28 sm:shrink-0 cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-[#007AFF]"
                                  >
                                    <img
                                      src={coverImageSrc}
                                      alt={ev.title}
                                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                      style={{ objectPosition: coverImagePosition }}
                                      loading="lazy"
                                    />
                                    <span className="pointer-events-none absolute bottom-1 right-1 inline-flex items-center justify-center rounded-[6px] bg-black/65 p-1 text-white/95 backdrop-blur-md">
                                      <Maximize2 className="h-3 w-3" aria-hidden="true" />
                                    </span>
                                  </button>
                                )}
                                <div className="min-w-0 flex-1 space-y-1.5">
                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium">
                                    <span className="font-semibold tabular-nums whitespace-nowrap">
                                      {formatTimeRange(
                                        ev.startAt.toDate(),
                                        ev.durationMinutes
                                      )}
                                    </span>
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-[6px] border px-1.5 py-0.5 text-[11px] font-semibold bg-white dark:bg-[#1C1C1E] shrink-0 ${style.discStyle.border} ${style.discStyle.text}`}
                                    >
                                      <DisciplineIcon
                                        disciplineName={ev.discipline}
                                        catalog={disciplines}
                                        className="h-3 w-3 shrink-0"
                                      />
                                      {ev.discipline}
                                    </span>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                    <p className="text-sm font-semibold leading-snug break-words">
                                      {ev.title}
                                    </p>
                                    {ratingSummary && (
                                      <EventRatingInline summary={ratingSummary} />
                                    )}
                                  </div>

                                  <div className="space-y-0.5 text-xs text-[var(--ios-label-secondary)]">
                                    <p className="flex items-start gap-1.5 min-w-0">
                                      <MapPin
                                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ios-label-tertiary)]"
                                        aria-hidden="true"
                                      />
                                      <span className="break-words">
                                        {ev.city}
                                        {ev.region ? ` (${ev.region})` : ''} — {ev.location}
                                      </span>
                                    </p>
                                    <p className="flex items-center gap-1.5 min-w-0 text-[11px]">
                                      <UserCheck
                                        className="h-3.5 w-3.5 shrink-0 text-[var(--ios-label-tertiary)]"
                                        aria-hidden="true"
                                      />
                                      <span className="truncate">
                                        {formatEventCoachesLabel(ev)}
                                      </span>
                                    </p>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ios-separator)] pt-2.5 xl:border-t-0 xl:pt-0 xl:flex-nowrap xl:shrink-0 xl:justify-end">
                                <div className="flex flex-wrap items-center gap-1.5 xl:justify-end">
                                  {registeredEventIds?.has(ev.id) && (
                                    <span className="inline-flex items-center rounded-[6px] border border-[#34C759]/25 bg-[#34C759]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]">
                                      Inscrit
                                    </span>
                                  )}
                                  <span
                                    className={`inline-flex items-center rounded-[6px] border px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                                      ev.isPaid
                                        ? 'border-[#FF9500]/25 bg-[#FF9500]/10 text-[#C93400] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]'
                                        : 'border-[#34C759]/25 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                                    }`}
                                  >
                                    {formatEventPrice(ev)}
                                  </span>
                                  <p className={`text-xs font-semibold ${style.statusColor}`}>
                                    {evalInfo.statusLabel}
                                  </p>
                                </div>
                                {evalInfo.state !== 'cancelled' && onShareEvent && (
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <EventShareButton
                                      compact
                                      eventTitle={ev.title}
                                      onClick={() => onShareEvent(ev)}
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <aside
          id="day-agenda-panel"
          className="flex flex-col rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 dark:bg-[#1C1C1E] sm:p-5"
        >
          <div>
            <div
              className={`flex items-center justify-between gap-3 ${
                dayAgendaExpanded
                  ? 'border-b border-[var(--ios-separator)] pb-4'
                  : ''
              }`}
            >
              <button
                type="button"
                onClick={() => setDayAgendaExpanded((prev) => !prev)}
                aria-expanded={dayAgendaExpanded}
                aria-controls="day-agenda-panel-body"
                className="min-h-[44px] flex-1 text-left min-w-0 cursor-pointer"
              >
                <div className="flex items-center gap-2 text-[#007AFF] dark:text-[#0A84FF]">
                  <CalendarIcon className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <h3 className="ios-title-3 font-semibold capitalize text-black dark:text-white">
                    {formatFrenchDateLong(selectedDate)}
                  </h3>
                </div>
                <p className="ios-footnote mt-1 text-[var(--ios-label-secondary)] tabular-nums">
                  {eventsForSelectedDay.length === 0
                    ? 'Aucune séance ce jour'
                    : `${eventsForSelectedDay.length} séance${eventsForSelectedDay.length > 1 ? 's' : ''} ce jour`}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setDayAgendaExpanded((prev) => !prev)}
                aria-expanded={dayAgendaExpanded}
                aria-controls="day-agenda-panel-body"
                aria-label={
                  dayAgendaExpanded
                    ? 'Replier le programme du jour sélectionné'
                    : 'Déplier le programme du jour sélectionné'
                }
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-white text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
              >
                <ChevronDown
                  className={`h-5 w-5 transition-transform duration-200 ${
                    dayAgendaExpanded ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {dayAgendaExpanded && (
              <div id="day-agenda-panel-body">
                {(eventsForSelectedDay.length > 0 || isCoach) && (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    {eventsForSelectedDay.length > 0 ? (
                      <div
                        role="group"
                        aria-label="Afficher le programme du jour en liste ou sur une carte"
                        className="flex items-center gap-1 rounded-[10px] bg-black/[0.06] p-1 dark:bg-white/[0.1]"
                      >
                        <button
                          type="button"
                          onClick={() => setDayDisplayMode('list')}
                          className={`inline-flex min-h-[32px] items-center gap-1 rounded-[8px] px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            dayDisplayMode === 'list'
                              ? 'bg-white text-black shadow-xs dark:bg-[#2C2C2E] dark:text-white'
                              : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
                          }`}
                        >
                          <List className="h-3.5 w-3.5" aria-hidden="true" />
                          Liste
                        </button>
                        <button
                          type="button"
                          onClick={() => setDayDisplayMode('map')}
                          className={`inline-flex min-h-[32px] items-center gap-1 rounded-[8px] px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                            dayDisplayMode === 'map'
                              ? 'bg-white text-black shadow-xs dark:bg-[#2C2C2E] dark:text-white'
                              : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
                          }`}
                        >
                          <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          Carte
                        </button>
                      </div>
                    ) : (
                      <span />
                    )}

                    {isCoach && (
                      <button
                        type="button"
                        onClick={() => onCreateEventForDate(selectedDate)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white px-3 py-1.5 text-xs font-semibold text-black hover:bg-black/[0.04] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Planifier
                      </button>
                    )}
                  </div>
                )}

            <div className="mt-4 space-y-3">
              {eventsForSelectedDay.length === 0 ? (
                <div className="rounded-[16px] bg-white p-6 text-center dark:bg-[#2C2C2E]">
                  <CalendarIcon
                    className="mx-auto h-7 w-7 text-[var(--ios-label-secondary)]"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <p className="ios-headline mt-2 text-black dark:text-white">
                    Aucune séance ce jour
                  </p>
                  <p className="ios-footnote mt-1 text-[var(--ios-label-secondary)]">
                    Sélectionnez une autre date sur le calendrier ou consultez la liste des séances.
                  </p>
                  {isCoach && (
                    <button
                      type="button"
                      onClick={() => onCreateEventForDate(selectedDate)}
                      className="mt-4 inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[15px] font-semibold text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] cursor-pointer"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Créer une séance ce jour
                    </button>
                  )}
                </div>
              ) : dayDisplayMode === 'map' ? (
                <div className="space-y-3">
                  <EventsOverviewMap
                    events={eventsForSelectedDay}
                    disciplines={disciplines}
                    hasMapsApiKey={hasMapsApiKey}
                    heightClass="h-[300px] sm:h-[360px]"
                    onSelectEvent={onSelectEvent}
                  />
                  <p className="text-xs text-[var(--ios-label-secondary)]">
                    {eventsForSelectedDay.length} séance
                    {eventsForSelectedDay.length > 1 ? 's' : ''} ce jour · Touchez un repère sur la carte pour ouvrir la réservation.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div
                    ref={carouselRef}
                    onScroll={handleCarouselScroll}
                    role="region"
                    aria-label="Carrousel des séances du jour"
                    className="no-scrollbar relative flex items-stretch gap-3 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-1"
                  >
                    {eventsForSelectedDay.map((ev) => {
                      const evalInfo = evaluateEventBooking(ev, nowMs, {
                        hideRegisteredCount: !isCoach,
                      });
                      const discStyle = getDisciplineStyle(
                        ev.discipline,
                        disciplines
                      );
                      const coverImageSrc = getSafeEventCoverImageSrc(
                        ev.coverImageUrl
                      );
                      const coverImagePosition = normalizeCoverImagePosition(
                        ev.coverImagePosition
                      );
                      return (
                        <div
                          key={ev.id}
                          className={`flex flex-col overflow-hidden rounded-[16px] border border-[var(--ios-separator)] bg-white transition-colors dark:bg-[#2C2C2E] shrink-0 snap-start ${
                            eventsForSelectedDay.length > 1
                              ? 'w-[88%] sm:w-[76%] md:w-[68%]'
                              : 'w-full'
                          }`}
                        >
                      {coverImageSrc && (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxImage({
                              src: coverImageSrc,
                              title: ev.title,
                            })
                          }
                          aria-label={`Agrandir le visuel de ${ev.title}`}
                          className="group relative block aspect-[16/7] w-full overflow-hidden border-b border-[var(--ios-separator)] bg-black cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#007AFF]"
                        >
                          <img
                            src={coverImageSrc}
                            alt={ev.title}
                            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                            style={{ objectPosition: coverImagePosition }}
                            loading="lazy"
                          />
                          <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-[8px] bg-black/65 px-2 py-1 text-[11px] font-medium text-white/95 backdrop-blur-md transition-colors group-hover:bg-black/85">
                            <Maximize2 className="h-3 w-3" aria-hidden="true" />
                            Agrandir
                          </span>
                        </button>
                      )}
                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ios-label-secondary)]">
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-semibold shrink-0 ${discStyle.softBg} ${discStyle.border} ${discStyle.text}`}
                          >
                            <DisciplineIcon
                              disciplineName={ev.discipline}
                              catalog={disciplines}
                              className="h-3 w-3 shrink-0"
                            />
                            {ev.discipline}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-[6px] border px-2 py-0.5 text-[11px] font-semibold tabular-nums shrink-0 ${
                              ev.isPaid
                                ? 'border-[#FF9500]/25 bg-[#FF9500]/10 text-[#C93400] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]'
                                : 'border-[#34C759]/25 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                            }`}
                          >
                            {formatEventPrice(ev)}
                          </span>
                          {registeredEventIds?.has(ev.id) && (
                            <span className="inline-flex items-center rounded-[6px] border border-[#34C759]/25 bg-[#34C759]/10 px-2 py-0.5 text-[11px] font-semibold text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158] shrink-0">
                              Inscrit
                            </span>
                          )}
                          {Array.isArray(ev.exercises) && ev.exercises.length > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] shrink-0 tabular-nums">
                              <Dumbbell className="h-3 w-3 shrink-0" aria-hidden="true" />
                              Sur mesure · {ev.exercises.length} ex.
                            </span>
                          )}
                          <span className="truncate">
                            {ev.city}
                            {ev.region ? ` (${ev.region})` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                              evalInfo.state === 'open'
                                ? 'text-[#248A3D] dark:text-[#30D158]'
                                : evalInfo.state === 'closed'
                                  ? 'text-[#C93400] dark:text-[#FF9F0A]'
                                  : evalInfo.state === 'full' ||
                                      evalInfo.state === 'cancelled'
                                    ? 'text-[#D70015] dark:text-[#FF453A]'
                                    : 'text-[var(--ios-label-secondary)]'
                            }`}
                          >
                            {evalInfo.statusLabel}
                          </span>
                          {evalInfo.state !== 'cancelled' && onShareEvent && (
                            <EventShareButton
                              compact
                              eventTitle={ev.title}
                              onClick={() => onShareEvent(ev)}
                            />
                          )}
                        </div>
                      </div>

                      <h4 className="ios-headline mt-1.5 text-black dark:text-white">
                        {ev.title}
                      </h4>

                      {ev.objective && (
                        <p className="mt-1 truncate text-xs font-medium text-[#007AFF] dark:text-[#0A84FF]">
                          Objectif : {ev.objective}
                        </p>
                      )}

                      {ratingSummaryByEventId?.get(ev.id) && (
                        <div className="mt-1">
                          <EventRatingInline
                            summary={ratingSummaryByEventId.get(ev.id)}
                          />
                        </div>
                      )}

                      <div className="mt-2.5 space-y-1.5 text-xs text-[var(--ios-label-secondary)]">
                        <div className="flex items-center gap-2 tabular-nums">
                          <Clock className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0" aria-hidden="true" />
                          <span>
                            {formatTimeRange(
                              ev.startAt.toDate(),
                              getEventDurationMinutes(ev)
                            )}
                            {hasEventDuration(ev)
                              ? ` (${ev.durationMinutes} min)`
                              : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {ev.location} · {ev.city}
                            {ev.region ? `, ${ev.region}` : ''}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <UserCheck className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {(() => {
                              const names = getEventCoachNames(ev);
                              const creatorIdx =
                                Array.isArray(ev.coachUids) && ev.createdBy
                                  ? ev.coachUids.indexOf(ev.createdBy)
                                  : -1;
                              return (
                                (creatorIdx >= 0 && names[creatorIdx]) ||
                                names[0] ||
                                'Coach'
                              );
                            })()}
                          </span>
                        </div>
                        {(() => {
                          const safeExternalUrl = getSafeExternalHref(ev.externalUrl);
                          if (!safeExternalUrl) return null;
                          return (
                            <div className="flex items-center gap-2">
                              <ExternalLink className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF] shrink-0" aria-hidden="true" />
                              <a
                                href={safeExternalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="truncate font-medium text-[#007AFF] hover:underline dark:text-[#0A84FF]"
                              >
                                {formatExternalUrlLabel(safeExternalUrl)}
                              </a>
                            </div>
                          );
                        })()}
                      </div>

                      {ev.isPaid && (
                        <p className="mt-2 text-[11px] text-[#C93400] dark:text-[#FF9F0A] tabular-nums">
                          Séance payante · {formatEventPrice(ev)} ({formatPaymentModeLabel(ev.paymentMode)})
                        </p>
                      )}

                      <p
                        className={`mt-2 text-xs ${
                          evalInfo.state === 'cancelled'
                            ? 'font-medium text-[#D70015] dark:text-[#FF453A]'
                            : 'text-[var(--ios-label-secondary)]'
                        }`}
                      >
                        {evalInfo.helperText}
                      </p>

                      {(() => {
                        const knownAttendees = attendeesByEventId?.get(ev.id) ?? [];
                        const totalAttendees = Math.max(
                          knownAttendees.length,
                          Math.max(0, ev.registeredCount ?? 0)
                        );
                        if (totalAttendees === 0) return null;

                        const maxDisplayed = 5;
                        const visibleSlots = Math.min(maxDisplayed, totalAttendees);
                        const displayedAttendees: EventAttendeeAvatar[] =
                          knownAttendees.slice(0, visibleSlots);
                        while (displayedAttendees.length < visibleSlots) {
                          displayedAttendees.push({
                            id: `anon-${ev.id}-${displayedAttendees.length}`,
                            name: 'Participant inscrit',
                            isAnonymousPlaceholder: true,
                          });
                        }
                        const extraCount =
                          totalAttendees > maxDisplayed
                            ? totalAttendees - maxDisplayed
                            : 0;

                        return (
                          <div
                            className="mt-2.5 flex items-center"
                            aria-label={`${totalAttendees} ${totalAttendees > 1 ? 'inscrits' : 'inscrit'} à cet événement`}
                          >
                            <div className="flex items-center -space-x-2">
                              {displayedAttendees.map((attendee) => (
                                <AttendeeAvatarCircle
                                  key={attendee.id}
                                  attendee={attendee}
                                />
                              ))}
                              {extraCount > 0 && (
                                <span
                                  title={`+${extraCount} autre${extraCount > 1 ? 's' : ''} inscrit${extraCount > 1 ? 's' : ''}`}
                                  className="relative inline-flex h-7 min-w-[28px] shrink-0 items-center justify-center rounded-full border border-[var(--ios-separator)] bg-[#F2F2F7] px-1 text-[11px] font-bold tabular-nums text-black ring-2 ring-white dark:bg-[#1C1C1E] dark:text-white dark:ring-[#2C2C2E]"
                                >
                                  +{extraCount}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      {(() => {
                        const hasSpots =
                          evalInfo.isUnlimited || (evalInfo.remainingSpots ?? 0) > 0;
                        const canBookFromCard =
                          hasSpots && evalInfo.state === 'open';
                        const isClosedBeforeStart =
                          (evalInfo.state === 'closed' ||
                            (evalInfo.state === 'cancelled' &&
                              evalInfo.isAutoCancelledNoRegistrants)) &&
                          nowMs < evalInfo.startMs;
                        const showClosedMessageCta =
                          !isCoach &&
                          Boolean(onMessageCoach) &&
                          isClosedBeforeStart &&
                          canMemberMessageEventCoach(ev, nowMs, evalInfo);
                        return (
                          <div className="mt-auto pt-3 space-y-2">
                            {showClosedMessageCta && (
                              <p className="text-[11px] font-medium text-[#007AFF] dark:text-[#0A84FF]">
                                Message au coach possible jusqu’à {formatFrenchTime(ev.startAt.toDate())}
                              </p>
                            )}
                            <div className="flex flex-col gap-2 sm:flex-row">
                              {showClosedMessageCta && onMessageCoach && (
                                <button
                                  type="button"
                                  onClick={() => onMessageCoach(ev)}
                                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[12px] bg-[#F2F2F7] px-3 py-2 text-[15px] font-semibold text-[#007AFF] transition-colors hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:text-[#0A84FF] dark:hover:bg-[#3A3A3C] cursor-pointer"
                                >
                                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                                  Écrire au coach
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onSelectEvent(ev)}
                                className={`min-h-[44px] flex-1 rounded-[12px] px-4 py-2 text-[15px] font-semibold transition-colors cursor-pointer ${
                                  canBookFromCard
                                    ? 'bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0]'
                                    : 'bg-[#F2F2F7] text-black hover:bg-[#E5E5EA] dark:bg-[#1C1C1E] dark:text-white dark:hover:bg-[#3A3A3C]'
                                }`}
                              >
                                {evalInfo.state === 'open' && hasSpots
                                  ? ev.isPaid
                                    ? `Réserver (${formatEventPrice(ev)})`
                                    : 'Réserver & voir la carte'
                                  : evalInfo.state === 'cancelled'
                                    ? 'Séance annulée · Voir détails'
                                    : 'Voir la carte et détails'}
                              </button>
                            </div>
                          </div>
                        );
                      })()}
                      </div>
                    </div>
                  );
                })}
                  </div>

                  {eventsForSelectedDay.length > 1 && (
                    <div className="flex items-center justify-center gap-1.5 pt-1">
                      {eventsForSelectedDay.map((ev, idx) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => scrollCarouselToIndex(idx)}
                          aria-label={`Aller à la séance ${idx + 1} : ${ev.title}`}
                          aria-current={carouselIndex === idx ? 'true' : undefined}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            carouselIndex === idx
                              ? 'w-5 bg-[#007AFF] dark:bg-[#0A84FF]'
                              : 'w-2 bg-black/20 hover:bg-black/40 dark:bg-white/25 dark:hover:bg-white/40'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
              </div>
            )}
          </div>

          {dayAgendaExpanded && (
            <div className="mt-6 border-t border-[var(--ios-separator)] pt-4 text-xs text-[var(--ios-label-secondary)]">
              Règle d’inscription : chaque séance reste ouverte jusqu’à l’heure de début ou selon le délai de clôture défini par le coach lors de sa création. Les événements passés ou annulés restent affichés puis sont supprimés 30 jours après la fin de la séance.
            </div>
          )}
        </aside>
      </div>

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
