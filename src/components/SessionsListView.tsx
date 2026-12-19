import {
  MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Dumbbell,
  ExternalLink,
  List,
  LocateFixed,
  Lock,
  Map as MapIcon,
  MapPin,
  Maximize2,
  MessageSquare,
  Search,
  Star,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Discipline,
  DisciplineItem,
  EventRatingSummary,
  ExerciseLibraryItem,
  ScheduledExerciseItem,
  SportEvent,
} from '../types';
import {
  canMemberMessageEventCoach,
  evaluateEventBooking,
  formatEventCoachesLabel,
  formatEventPrice,
  formatExternalUrlLabel,
  formatFrenchDateShort,
  formatFrenchTime,
  formatPaymentModeLabel,
  formatTimeRange,
  getEventCoachNames,
  getSafeEventCoverImageSrc,
  getSafeExternalHref,
  hasEventDuration,
  isPermanentGeneralEvent,
  isSameCalendarDay,
  normalizeCoverImagePosition,
} from '../utils/dateAndValidation';
import { getDisciplineStyle } from '../utils/disciplineColors';
import { primeDeviceLocationFromGesture } from '../utils/deviceGeolocation';
import {
  extractGeneralDescriptionWithoutPositions,
  formatExercisesPositionsSummary,
} from '../utils/exerciseLibrary';
import {
  SessionTimerProgramContext,
  buildFallbackExercisesForSession,
  estimateSessionBlocksTotalSeconds,
  formatClockMmSs,
} from '../utils/sessionTimer';
import { DisciplineIcon } from './DisciplineIcon';
import { EventsOverviewMap } from './EventLocationMap';
import { NearbyEventsMap } from './NearbyEventsMap';
import {
  EventRatingInline,
  EventShareButton,
} from './EventEngagementWidgets';
import { EventImageLightbox } from './EventImageLightbox';
import { PublishedExerciseCard } from './PublishedExerciseCard';

export type SessionsDisplayMode = 'list' | 'nearby' | 'map';

interface SessionsListViewProps {
  events: SportEvent[];
  disciplines: DisciplineItem[];
  libraryExercises?: ExerciseLibraryItem[];
  nowMs: number;
  isCoach: boolean;
  isCoachAdmin?: boolean;
  registeredEventIds?: Set<string>;
  paidEventIds?: Set<string>;
  onShareEvent?: (event: SportEvent) => void;
  ratingSummaryByEventId?: Map<string, EventRatingSummary>;
  loading: boolean;
  hasMapsApiKey: boolean;
  initialDisplayMode?: SessionsDisplayMode;
  displayModeNonce?: number;
  onSelectEvent: (event: SportEvent) => void;
  onOpenEventReviews?: (event: SportEvent) => void;
  onMessageCoach?: (event: SportEvent) => void;
}

type StatusFilter = 'upcoming' | 'today' | 'open' | 'all';

export function SessionsListView({
  events,
  disciplines,
  libraryExercises = [],
  nowMs,
  isCoach,
  isCoachAdmin = false,
  registeredEventIds,
  paidEventIds,
  onShareEvent,
  ratingSummaryByEventId,
  loading,
  hasMapsApiKey,
  initialDisplayMode = 'list',
  displayModeNonce = 0,
  onSelectEvent,
  onOpenEventReviews,
  onMessageCoach,
}: SessionsListViewProps) {
  const [search, setSearch] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('upcoming');
  const [expandedCardPrograms, setExpandedCardPrograms] = useState<
    Record<string, boolean>
  >({});
  const [collapsedCardExercises, setCollapsedCardExercises] = useState<
    Record<string, boolean>
  >({});
  const [disciplineFilter, setDisciplineFilter] = useState<'all' | Discipline>(
    'all'
  );
  const [displayMode, setDisplayMode] =
    useState<SessionsDisplayMode>(initialDisplayMode);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    title: string;
  } | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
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
  const suppressClickRef = useRef(false);
  const [isDraggingCarousel, setIsDraggingCarousel] = useState(false);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);

  useEffect(() => {
    if (displayModeNonce > 0) {
      setDisplayMode(initialDisplayMode);
    }
  }, [displayModeNonce, initialDisplayMode]);

  const disciplineOptions = useMemo(() => {
    const map = new Map<string, string>();
    disciplines.forEach((d) => map.set(d.name.toLowerCase(), d.name));
    events.forEach((ev) => {
      if (ev.discipline?.trim()) {
        const key = ev.discipline.trim().toLowerCase();
        if (!map.has(key)) map.set(key, ev.discipline.trim());
      }
    });
    return Array.from(map.values()).sort((a, b) =>
      a.localeCompare(b, 'fr', { sensitivity: 'base' })
    );
  }, [disciplines, events]);

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    events.forEach((ev) => {
      if (isPermanentGeneralEvent(ev)) return;
      if (ev.city?.trim()) set.add(ev.city.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [events]);

  const availableRegions = useMemo(() => {
    const set = new Set<string>();
    events.forEach((ev) => {
      if (isPermanentGeneralEvent(ev)) return;
      if (ev.region?.trim()) set.add(ev.region.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [events]);

  const availableLocationSuggestions = useMemo(() => {
    return Array.from(new Set([...availableCities, ...availableRegions])).sort(
      (a, b) => a.localeCompare(b, 'fr')
    );
  }, [availableCities, availableRegions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cq = cityFilter.trim().toLowerCase();
    const rq = regionFilter.trim().toLowerCase();
    const todayDate = new Date(nowMs);
    const matching = events.filter((ev) => {
      const isPerm = isPermanentGeneralEvent(ev);
      if (disciplineFilter !== 'all' && ev.discipline !== disciplineFilter) {
        return false;
      }
      if (!isPerm) {
        if (rq && (ev.region || '').trim().toLowerCase() !== rq) {
          return false;
        }
        if (cq) {
          const cityMatch = ev.city.toLowerCase().includes(cq);
          const regionMatch = (ev.region || '').toLowerCase().includes(cq);
          if (!cityMatch && !regionMatch) return false;
        }
      }
      if (q) {
        const coachesText = getEventCoachNames(ev).join(' ');
        const exercisesText = Array.isArray(ev.exercises)
          ? ev.exercises.map((ex) => ex.name).join(' ')
          : '';
        const hay = isPerm
          ? `${ev.title} ${ev.discipline} ${ev.description} ${ev.objective || ''} ${exercisesText} ${ev.coachName} ${coachesText}`.toLowerCase()
          : `${ev.title} ${ev.discipline} ${ev.location} ${ev.city} ${ev.region || ''} ${exercisesText} ${ev.coachName} ${coachesText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const evalInfo = evaluateEventBooking(ev, nowMs, {
        hideRegisteredCount: !isCoach,
      });
      if (isPerm) {
        if (statusFilter === 'open') {
          return evalInfo.state === 'open';
        }
        return true;
      }
      if (statusFilter === 'upcoming') {
        return ev.startAt.toMillis() > nowMs;
      }
      if (statusFilter === 'today') {
        return isSameCalendarDay(ev.startAt.toDate(), todayDate);
      }
      if (statusFilter === 'open') {
        return evalInfo.state === 'open';
      }
      return true;
    });
    return matching.slice().sort((a, b) => {
      const aPerm = isPermanentGeneralEvent(a);
      const bPerm = isPermanentGeneralEvent(b);
      if (aPerm !== bPerm) return aPerm ? -1 : 1;
      if (aPerm && bPerm) {
        return a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
      }
      return a.startAt.toMillis() - b.startAt.toMillis();
    });
  }, [events, search, cityFilter, regionFilter, statusFilter, disciplineFilter, nowMs, isCoach]);

  const mapDisplayEvents = useMemo(
    () => filtered.filter((ev) => !isPermanentGeneralEvent(ev)),
    [filtered]
  );

  const nearbyCandidateEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    const todayDate = new Date(nowMs);
    return events.filter((ev) => {
      if (isPermanentGeneralEvent(ev)) {
        return false;
      }
      if (statusFilter !== 'all' && ev.status === 'cancelled') {
        return false;
      }
      if (disciplineFilter !== 'all' && ev.discipline !== disciplineFilter) {
        return false;
      }
      if (q) {
        const coachesText = getEventCoachNames(ev).join(' ');
        const hay = `${ev.title} ${ev.discipline} ${ev.location} ${ev.city} ${ev.region || ''} ${ev.coachName} ${coachesText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      const evalInfo = evaluateEventBooking(ev, nowMs, {
        hideRegisteredCount: !isCoach,
      });
      if (statusFilter === 'upcoming') {
        return ev.startAt.toMillis() > nowMs;
      }
      if (statusFilter === 'today') {
        return isSameCalendarDay(ev.startAt.toDate(), todayDate);
      }
      if (statusFilter === 'open') {
        return evalInfo.state === 'open';
      }
      return true;
    });
  }, [events, search, statusFilter, disciplineFilter, nowMs, isCoach]);

  const updateCarouselState = useCallback(() => {
    const track = carouselRef.current;
    if (!track) {
      setCanScrollPrev(false);
      setCanScrollNext(false);
      return;
    }
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    setCanScrollPrev(track.scrollLeft > 4);
    setCanScrollNext(track.scrollLeft < maxScroll - 4);

    const children = Array.from(track.children) as HTMLElement[];
    if (children.length === 0) {
      setActiveSlideIndex(0);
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
    setActiveSlideIndex(closestIdx);
  }, []);

  const scrollToSlide = useCallback((index: number) => {
    const track = carouselRef.current;
    if (!track) return;
    const children = Array.from(track.children) as HTMLElement[];
    if (children.length === 0) return;
    const clamped = Math.max(0, Math.min(index, children.length - 1));
    const target = children[clamped];
    if (target) {
      track.scrollTo({ left: target.offsetLeft, behavior: 'smooth' });
    }
  }, []);

  const scrollBySlide = useCallback(
    (delta: number) => {
      const track = carouselRef.current;
      if (!track) return;
      const children = Array.from(track.children) as HTMLElement[];
      if (children.length === 0) return;
      const nextIndex = Math.max(
        0,
        Math.min(activeSlideIndex + delta, children.length - 1)
      );
      scrollToSlide(nextIndex);
    },
    [activeSlideIndex, scrollToSlide]
  );

  const filteredKey = useMemo(
    () => filtered.map((ev) => ev.id).join(','),
    [filtered]
  );

  useEffect(() => {
    const track = carouselRef.current;
    if (track) {
      track.scrollTo({ left: 0, behavior: 'auto' });
    }
    setActiveSlideIndex(0);
    const frame = window.requestAnimationFrame(() => {
      updateCarouselState();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [filteredKey, displayMode, updateCarouselState]);

  useEffect(() => {
    const handleResize = () => updateCarouselState();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [updateCarouselState]);

  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      const drag = dragStateRef.current;
      const track = carouselRef.current;
      if (!drag.active || !track) return;
      const dx = e.clientX - drag.startX;
      if (!drag.hasDragged && Math.abs(dx) > 6) {
        drag.hasDragged = true;
        setIsDraggingCarousel(true);
      }
      if (drag.hasDragged) {
        e.preventDefault();
        track.scrollLeft = drag.startScrollLeft - dx;
      }
    };

    const handleWindowMouseUp = () => {
      const drag = dragStateRef.current;
      if (!drag.active) return;
      const didDrag = drag.hasDragged;
      drag.active = false;
      drag.hasDragged = false;
      setIsDraggingCarousel(false);

      if (didDrag) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 80);
        const track = carouselRef.current;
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

  const handleTrackMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const track = carouselRef.current;
    if (!track) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: track.scrollLeft,
      hasDragged: false,
    };
  };

  return (
    <section
      id="sessions-section"
      className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8"
    >
      <div className="flex flex-col gap-4 border-b border-[var(--ios-separator)] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="ios-title-1 font-semibold text-black dark:text-white">
            Toutes les séances sportives
          </h2>
          <p className="ios-subheadline mt-1 text-[var(--ios-label-secondary)]">
            Recherchez par ville ou région, affichez les séances à proximité selon votre position GPS et réservez votre place jusqu’au début de la séance.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-56">
            <MapPin
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ios-label-secondary)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="Ville ou région..."
              aria-label="Rechercher par ville ou région"
              list="sessions-locations-list"
              className="min-h-[44px] w-full rounded-[12px] border border-transparent bg-[#F2F2F7] pl-9 pr-3 text-[17px] sm:text-[15px] text-black placeholder:text-[var(--ios-label-secondary)] focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#2C2C2E]"
            />
            <datalist id="sessions-locations-list">
              {availableLocationSuggestions.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ios-label-secondary)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Séance, lieu, coach..."
              aria-label="Rechercher une séance"
              className="min-h-[44px] w-full rounded-[12px] border border-transparent bg-[#F2F2F7] pl-9 pr-3 text-[17px] sm:text-[15px] text-black placeholder:text-[var(--ios-label-secondary)] focus:border-[#007AFF] focus:bg-white focus:outline-none dark:bg-[#1C1C1E] dark:text-white dark:focus:border-[#0A84FF] dark:focus:bg-[#2C2C2E]"
            />
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filtrer par disponibilité"
          className="flex items-center gap-1 overflow-x-auto rounded-[12px] bg-[#F2F2F7] p-1 dark:bg-[#1C1C1E]"
        >
          {(
            [
              { id: 'upcoming', label: 'À venir' },
              { id: 'today', label: 'Aujourd’hui' },
              { id: 'open', label: 'Ouvertes' },
              { id: 'all', label: 'Historique' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`min-h-[38px] rounded-[10px] px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? 'bg-white text-black shadow-xs dark:bg-[#2C2C2E] dark:text-white'
                  : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            aria-label="Filtrer par région"
            className="min-h-[44px] flex-1 rounded-[12px] bg-[#F2F2F7] px-3 text-[15px] font-medium text-black focus:outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white sm:flex-none"
          >
            <option value="">Toutes les régions</option>
            {availableRegions.map((reg) => (
              <option key={reg} value={reg}>
                {reg}
              </option>
            ))}
          </select>

          <select
            value={disciplineFilter}
            onChange={(e) =>
              setDisciplineFilter(e.target.value as 'all' | Discipline)
            }
            aria-label="Filtrer par discipline"
            className="min-h-[44px] flex-1 rounded-[12px] bg-[#F2F2F7] px-3 text-[15px] font-medium text-black focus:outline-none focus:ring-2 focus:ring-[#007AFF] dark:bg-[#1C1C1E] dark:text-white sm:flex-none"
          >
            <option value="all">Toutes les disciplines</option>
            {disciplineOptions.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <div
            role="group"
            aria-label="Affichage liste, proximité ou carte"
            className="flex items-center gap-1 rounded-[12px] bg-[#F2F2F7] p-1 dark:bg-[#1C1C1E]"
          >
            <button
              type="button"
              onClick={() => setDisplayMode('list')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3 py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                displayMode === 'list'
                  ? 'bg-white text-black shadow-xs dark:bg-[#2C2C2E] dark:text-white'
                  : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
              Liste
            </button>
            <button
              type="button"
              onClick={() => {
                primeDeviceLocationFromGesture();
                setDisplayMode('nearby');
              }}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3 py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors touch-manipulation ${
                displayMode === 'nearby'
                  ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                  : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
              }`}
            >
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              À proximité
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('map')}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3 py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                displayMode === 'map'
                  ? 'bg-white text-black shadow-xs dark:bg-[#2C2C2E] dark:text-white'
                  : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
              }`}
            >
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              Carte
            </button>
          </div>
        </div>
      </div>

      {displayMode !== 'nearby' && availableCities.length > 1 && (
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="ios-footnote font-medium text-[var(--ios-label-secondary)] whitespace-nowrap shrink-0 mr-1">
            Villes :
          </span>
          <button
            type="button"
            onClick={() => setCityFilter('')}
            className={`min-h-[36px] rounded-[12px] px-3 py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              cityFilter.trim() === ''
                ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                : 'bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#1C1C1E] dark:hover:text-white'
            }`}
          >
            Toutes
          </button>
          {availableCities.map((city) => {
            const active =
              cityFilter.trim().toLowerCase() === city.toLowerCase();
            return (
              <button
                key={city}
                type="button"
                onClick={() => setCityFilter(active ? '' : city)}
                className={`min-h-[36px] rounded-[12px] px-3 py-1 text-[13px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                    : 'bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#1C1C1E] dark:hover:text-white'
                }`}
              >
                {city}
              </button>
            );
          })}
        </div>
      )}

      {/* Sessions Content */}
      {loading ? (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-52 animate-pulse rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-5 dark:bg-[#1C1C1E]"
            />
          ))}
        </div>
      ) : displayMode === 'nearby' ? (
        <div className="mt-6">
          <NearbyEventsMap
            events={nearbyCandidateEvents}
            disciplines={disciplines}
            nowMs={nowMs}
            isCoach={isCoach}
            registeredEventIds={registeredEventIds}
            hasMapsApiKey={hasMapsApiKey}
            onSelectEvent={onSelectEvent}
          />
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-6 rounded-[16px] border border-dashed border-[var(--ios-separator)] bg-[#F2F2F7] p-10 text-center dark:bg-[#1C1C1E] sm:p-12">
          <p className="ios-headline text-black dark:text-white">
            {events.length === 0
              ? 'Aucune séance sportive publiée pour le moment'
              : 'Aucune séance ne correspond à votre recherche'}
          </p>
          <p className="ios-subheadline mt-1 text-[var(--ios-label-secondary)]">
            {events.length === 0
              ? 'Un coach publiera prochainement de nouveaux créneaux sportifs.'
              : 'Essayez une autre ville ou région, affichez l’historique ou réinitialisez vos filtres.'}
          </p>
          {events.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCityFilter('');
                setRegionFilter('');
                setDisciplineFilter('all');
                setStatusFilter('upcoming');
              }}
              className="mt-4 min-h-[44px] rounded-[12px] border border-[var(--ios-separator)] bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-black/[0.04] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.08] cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      ) : displayMode === 'map' ? (
        mapDisplayEvents.length === 0 ? (
          <div className="mt-6 rounded-[16px] border border-dashed border-[var(--ios-separator)] bg-[#F2F2F7] p-8 text-center dark:bg-[#1C1C1E]">
            <p className="ios-headline text-black dark:text-white">
              Séances en accès permanent sans lieu géographique
            </p>
            <p className="ios-subheadline mt-1 text-[var(--ios-label-secondary)]">
              Les séances sur mesure permanentes sont accessibles partout, sans ville ni adresse physique. Passez en vue liste pour les consulter.
            </p>
            <button
              type="button"
              onClick={() => setDisplayMode('list')}
              className="mt-4 min-h-[44px] rounded-[12px] bg-[#007AFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] cursor-pointer"
            >
              Afficher la liste
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <EventsOverviewMap
              events={mapDisplayEvents}
              disciplines={disciplines}
              hasMapsApiKey={hasMapsApiKey}
              onSelectEvent={onSelectEvent}
            />
            <p className="text-xs text-[var(--ios-label-secondary)]">
              Touchez un repère sur la carte pour consulter les détails de la séance et réserver votre place.
            </p>
          </div>
        )
      ) : (
        <div className="mt-6 space-y-3">
          {filtered.length > 1 && (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-medium text-[var(--ios-label-secondary)] tabular-nums">
                {filtered.length} séances · Glissez de droite à gauche pour parcourir
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => scrollBySlide(-1)}
                  disabled={!canScrollPrev}
                  aria-label="Séance précédente"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-black transition-colors hover:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#1C1C1E] dark:text-white dark:hover:bg-[#2C2C2E] cursor-pointer"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollBySlide(1)}
                  disabled={!canScrollNext}
                  aria-label="Séance suivante"
                  className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] text-black transition-colors hover:bg-black/[0.06] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#1C1C1E] dark:text-white dark:hover:bg-[#2C2C2E] cursor-pointer"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          <div
            ref={carouselRef}
            role="region"
            aria-roledescription="carousel"
            aria-label="Carrousel des séances sportives"
            tabIndex={0}
            onScroll={updateCarouselState}
            onMouseDown={handleTrackMouseDown}
            onClickCapture={(e) => {
              if (suppressClickRef.current) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                scrollBySlide(1);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                scrollBySlide(-1);
              }
            }}
            className={`relative flex items-stretch gap-4 overflow-x-auto no-scrollbar pb-1 focus:outline-none ${
              isDraggingCarousel
                ? 'cursor-grabbing select-none snap-none scroll-auto'
                : 'cursor-grab snap-x snap-mandatory scroll-smooth'
            }`}
          >
            {filtered.map((ev) => {
              const isPermanent = isPermanentGeneralEvent(ev);
              const evalInfo = evaluateEventBooking(ev, nowMs, {
                hideRegisteredCount: !isCoach,
              });
              const discStyle = getDisciplineStyle(ev.discipline, disciplines);
              const startDate = ev.startAt.toDate();
              const coverImageSrc = getSafeEventCoverImageSrc(ev.coverImageUrl);
              const coverImagePosition = normalizeCoverImagePosition(
                ev.coverImagePosition
              );
              const hasStructuredExercises =
                Array.isArray(ev.exercises) && ev.exercises.length > 0;
              const fallbackExercisesBundle =
                hasStructuredExercises || !ev.description
                  ? null
                  : buildFallbackExercisesForSession({
                      id: ev.id,
                      title: ev.title,
                      discipline: ev.discipline,
                      objective: ev.objective,
                      notesOrDescription: ev.description,
                      durationMinutes: ev.durationMinutes,
                      isDurationDisabled: ev.isDurationDisabled,
                    });
              const cardExercises: ScheduledExerciseItem[] =
                hasStructuredExercises
                  ? ev.exercises!
                  : fallbackExercisesBundle?.parsedFromText
                    ? fallbackExercisesBundle.exercises
                    : [];
              const cardProgramContext: SessionTimerProgramContext = {
                discipline: ev.discipline,
                objective: ev.objective,
                coachNotes: ev.description || undefined,
                coachName: formatEventCoachesLabel(ev),
                plannedDurationMinutes: hasEventDuration(ev)
                  ? ev.durationMinutes
                  : undefined,
              };
              const cardTotalSeconds =
                cardExercises.length > 0
                  ? estimateSessionBlocksTotalSeconds(
                      cardExercises,
                      cardProgramContext
                    )
                  : 0;
              const generalDescription = extractGeneralDescriptionWithoutPositions(
                ev.description || ''
              );
              const descriptionText =
                cardExercises.length > 0
                  ? generalDescription
                  : (ev.description || '').trim();
              const isCardProgramCollapsed = expandedCardPrograms[ev.id] !== true;
              const isPaidSession =
                Boolean(ev.isPaid) &&
                typeof ev.priceCents === 'number' &&
                ev.priceCents > 0;
              const hasPaidAccess =
                !isPaidSession || Boolean(paidEventIds?.has(ev.id));
              const isContentLockedByPayment = isPaidSession && !hasPaidAccess;

              return (
                <article
                  key={ev.id}
                  className="flex-none w-[86%] sm:w-[360px] md:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)] snap-start flex flex-col justify-between overflow-hidden rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] transition-colors dark:bg-[#1C1C1E]"
                >
                <div>
                  {coverImageSrc && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxImage({ src: coverImageSrc, title: ev.title })
                      }
                      aria-label={`Agrandir le visuel de ${ev.title}`}
                      className="group relative block aspect-[16/7] w-full overflow-hidden border-b border-[var(--ios-separator)] bg-black cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#007AFF]"
                    >
                      <img
                        src={coverImageSrc}
                        alt={ev.title}
                        draggable={false}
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
                  <div className="p-4 pb-0 sm:p-5 sm:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--ios-label-secondary)]">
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
                      {cardExercises.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] shrink-0 tabular-nums">
                          <Dumbbell className="h-3 w-3 shrink-0" aria-hidden="true" />
                          Sur mesure · {cardExercises.length} ex.
                        </span>
                      )}
                      {!isPermanent && hasEventDuration(ev) && (
                        <span className="tabular-nums">
                          {ev.durationMinutes} min
                        </span>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                        evalInfo.state === 'open'
                          ? 'text-[#34C759] dark:text-[#30D158]'
                          : evalInfo.state === 'closed'
                            ? 'text-[#FF9500] dark:text-[#FF9F0A]'
                            : evalInfo.state === 'full' ||
                                evalInfo.state === 'cancelled'
                              ? 'text-[#FF3B30] dark:text-[#FF453A]'
                              : 'text-[var(--ios-label-secondary)]'
                      }`}
                    >
                      {evalInfo.state === 'open' && (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {evalInfo.state === 'closed' && (
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {(evalInfo.state === 'full' ||
                        evalInfo.state === 'cancelled') && (
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {evalInfo.statusLabel}
                    </span>
                  </div>

                  <h3 className="ios-title-3 mt-2 font-semibold text-black dark:text-white">
                    {ev.title}
                  </h3>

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

                  {isContentLockedByPayment ? (
                    <>
                      <div
                        aria-disabled="true"
                        className="mt-3 rounded-[14px] border border-[var(--ios-separator)] bg-white/70 p-3 text-[var(--ios-label-tertiary)] grayscale opacity-70 select-none pointer-events-none cursor-not-allowed dark:bg-[#2C2C2E]/60 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="text-xs font-semibold text-[var(--ios-label-secondary)]">
                              Exercices du programme
                            </span>
                          </div>
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ios-label-tertiary)]">
                            Verrouillé
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-[var(--ios-label-secondary)]">
                          Contenu masqué — Réglez cette séance ({formatEventPrice(ev)}) pour débloquer les exercices du programme.
                        </p>
                      </div>

                      <div
                        aria-disabled="true"
                        className="mt-2.5 rounded-[14px] border border-[var(--ios-separator)] bg-white/70 p-3 text-xs text-[var(--ios-label-tertiary)] grayscale opacity-70 select-none pointer-events-none cursor-not-allowed dark:bg-[#2C2C2E]/60 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ios-label-secondary)]">
                            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            Description
                          </h4>
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--ios-label-tertiary)]">
                            Masquée
                          </span>
                        </div>
                        <p className="text-[11px] italic text-[var(--ios-label-secondary)]">
                          Description masquée tant que la séance n’est pas payée.
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                  <div className="mt-3 rounded-[14px] border border-[#007AFF]/20 bg-[#007AFF]/[0.05] p-3 dark:border-[#0A84FF]/25 dark:bg-[#0A84FF]/[0.08] space-y-2.5">
                    {cardExercises.length > 0 ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCardPrograms((prev) => ({
                                ...prev,
                                [ev.id]: prev[ev.id] !== true,
                              }))
                            }
                            aria-expanded={!isCardProgramCollapsed}
                            className="flex min-w-0 items-center gap-1.5 text-left cursor-pointer"
                          >
                            {isCardProgramCollapsed ? (
                              <ChevronRight
                                className="h-3.5 w-3.5 shrink-0 text-[var(--ios-label-secondary)]"
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronDown
                                className="h-3.5 w-3.5 shrink-0 text-[var(--ios-label-secondary)]"
                                aria-hidden="true"
                              />
                            )}
                            <Dumbbell
                              className="h-3.5 w-3.5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                              aria-hidden="true"
                            />
                            <span className="text-xs font-semibold tabular-nums text-black dark:text-white">
                              Exercices du programme ({cardExercises.length})
                            </span>
                            {cardTotalSeconds > 0 && (
                              <span className="text-[10px] font-semibold tabular-nums text-[var(--ios-label-secondary)]">
                                · ~{formatClockMmSs(cardTotalSeconds)}
                              </span>
                            )}
                          </button>
                          {!isCardProgramCollapsed && cardExercises.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const allExCollapsed = cardExercises.every(
                                  (_, i) => collapsedCardExercises[`${ev.id}:${i}`]
                                );
                                setCollapsedCardExercises((prev) => {
                                  const next = { ...prev };
                                  cardExercises.forEach((_, i) => {
                                    next[`${ev.id}:${i}`] = !allExCollapsed;
                                  });
                                  return next;
                                });
                              }}
                              className="rounded-[8px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-black/[0.04] dark:bg-[#2C2C2E] dark:text-white cursor-pointer"
                            >
                              {cardExercises.every(
                                (_, i) => collapsedCardExercises[`${ev.id}:${i}`]
                              )
                                ? 'Tout déplier'
                                : 'Tout plier'}
                            </button>
                          )}
                        </div>

                        {!isCardProgramCollapsed && (
                          <ol className="space-y-2.5">
                            {cardExercises.map((ex, idx) => {
                              const exKey = `${ev.id}:${idx}`;
                              return (
                                <PublishedExerciseCard
                                  key={`${ex.exerciseId}-${idx}`}
                                  exercise={ex}
                                  index={idx}
                                  libraryExercises={libraryExercises}
                                  programContext={cardProgramContext}
                                  compact
                                  collapsible
                                  isCollapsed={Boolean(collapsedCardExercises[exKey])}
                                  onToggleCollapse={() =>
                                    setCollapsedCardExercises((prev) => ({
                                      ...prev,
                                      [exKey]: !prev[exKey],
                                    }))
                                  }
                                />
                              );
                            })}
                          </ol>
                        )}
                      </>
                    ) : (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <Dumbbell
                            className="h-3.5 w-3.5 shrink-0 text-[#007AFF] dark:text-[#0A84FF]"
                            aria-hidden="true"
                          />
                          <h4 className="text-xs font-semibold text-black dark:text-white">
                            Exercices du programme
                          </h4>
                        </div>
                        <p className="text-[11px] leading-relaxed text-[var(--ios-label-secondary)]">
                          Séance libre sans blocs détaillés — déroulement encadré par le coach selon le niveau du groupe.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-2.5 rounded-[14px] border border-[var(--ios-separator)] bg-white p-3 text-xs text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E] space-y-1.5">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ios-label-secondary)]">
                      Description
                    </h4>
                    {(() => {
                      const positionsText =
                        cardExercises.length > 0
                          ? formatExercisesPositionsSummary(cardExercises)
                          : '';
                      const fullText = [
                        descriptionText,
                        positionsText
                          ? `Positions des exercices :\n${positionsText}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join('\n\n');

                      if (!fullText) {
                        return (
                          <p className="text-[11px] italic text-[var(--ios-label-tertiary)]">
                            Aucune description complémentaire renseignée pour cette séance.
                          </p>
                        );
                      }

                      return (
                        <p className="whitespace-pre-line leading-relaxed text-black dark:text-white">
                          {fullText}
                        </p>
                      );
                    })()}
                  </div>
                    </>
                  )}

                  <div className="mt-3 rounded-[14px] border border-[var(--ios-separator)] bg-white p-3 text-xs text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E] space-y-1.5">
                    <h4 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ios-label-secondary)]">
                      Informations
                    </h4>
                    <div className="flex items-center gap-2 tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0" aria-hidden="true" />
                      {isPermanent ? (
                        <span>Accès permanent · Sans date ni horaire imposé</span>
                      ) : (
                        <span className="capitalize">
                          {formatFrenchDateShort(startDate)} ·{' '}
                          {formatTimeRange(startDate, ev.durationMinutes)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0" aria-hidden="true" />
                      {isPermanent ? (
                        <span className="truncate font-medium text-[#248A3D] dark:text-[#30D158]">
                          Accessible à tout le monde · Sans ville ni lieu
                        </span>
                      ) : (
                        <span className="truncate">
                          {ev.location} · <strong className="text-black dark:text-white">{ev.city}</strong>
                          {ev.region ? ` (${ev.region})` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {isPermanent
                          ? 'Sans limite de places'
                          : evalInfo.capacityLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0" aria-hidden="true" />
                      <span className="truncate">{formatEventCoachesLabel(ev)}</span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <CreditCard className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0" aria-hidden="true" />
                      <span>
                        {ev.isPaid
                          ? `${formatEventPrice(ev)} · ${formatPaymentModeLabel(ev.paymentMode)}`
                          : isPermanent
                            ? 'Gratuit · Accès libre'
                            : 'Gratuit'}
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
                            onClick={(e) => e.stopPropagation()}
                            className="truncate font-medium text-[#007AFF] hover:underline dark:text-[#0A84FF]"
                          >
                            {formatExternalUrlLabel(safeExternalUrl)}
                          </a>
                        </div>
                      );
                    })()}
                  </div>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-4 sm:px-5 sm:pb-5 sm:pt-4">
                  {ev.isPaid && (
                    <p className="mb-1.5 text-[11px] text-[#C93400] dark:text-[#FF9F0A] tabular-nums">
                      Tarif : {formatEventPrice(ev)} · {formatPaymentModeLabel(ev.paymentMode)}
                    </p>
                  )}
                  <p
                    className={`mb-2.5 text-xs ${
                      evalInfo.state === 'cancelled'
                        ? 'font-medium text-[#D70015] dark:text-[#FF453A]'
                        : 'text-[var(--ios-label-secondary)]'
                    }`}
                  >
                    {evalInfo.helperText}
                  </p>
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
                      <div className="space-y-2">
                        {showClosedMessageCta && (
                          <p className="text-[11px] font-medium text-[#007AFF] dark:text-[#0A84FF]">
                            Message au coach possible jusqu’à {formatFrenchTime(startDate)}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          {evalInfo.state !== 'cancelled' && onShareEvent && (
                            <EventShareButton
                              compact
                              eventTitle={ev.title}
                              onClick={() => onShareEvent(ev)}
                            />
                          )}
                          {isPermanent && evalInfo.state !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => (onOpenEventReviews ?? onSelectEvent)(ev)}
                              title="Noter et laisser un avis sans connexion"
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border border-[#FF9500]/30 bg-[#FF9500]/10 px-3 py-2 text-xs font-semibold text-[#C93400] transition-colors hover:bg-[#FF9500]/20 dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Star
                                className="h-3.5 w-3.5 fill-[#FF9500] text-[#FF9500] shrink-0"
                                aria-hidden="true"
                              />
                              <span>Avis</span>
                            </button>
                          )}
                          {showClosedMessageCta && onMessageCoach && (
                            <button
                              type="button"
                              onClick={() => onMessageCoach(ev)}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-white px-3.5 py-2 text-[15px] font-semibold text-[#007AFF] transition-colors hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:text-[#0A84FF] dark:hover:bg-[#3A3A3C] cursor-pointer"
                            >
                              <MessageSquare className="h-4 w-4" aria-hidden="true" />
                              Écrire au coach
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectEvent(ev)}
                            className={`flex-1 min-h-[44px] rounded-[12px] px-4 py-2 text-[15px] font-semibold transition-colors cursor-pointer ${
                              canBookFromCard
                                ? 'bg-[#007AFF] text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0]'
                                : 'bg-white text-black hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C]'
                            }`}
                          >
                            {evalInfo.state === 'open' && hasSpots
                              ? isPermanent
                                ? ev.isPaid
                                  ? `Voir la séance (${formatEventPrice(ev)})`
                                  : 'Accéder à la séance'
                                : ev.isPaid
                                  ? `S’inscrire (${formatEventPrice(ev)})`
                                  : 'Réserver & voir la carte'
                              : evalInfo.state === 'cancelled'
                                ? 'Séance annulée · Voir détails'
                                : isPermanent
                                  ? 'Voir les détails'
                                  : 'Voir la carte et détails'}
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </article>
            );
          })}
          </div>

          {filtered.length > 1 && (
            <div className="flex items-center justify-center gap-2 pt-1">
              {filtered.length <= 12 ? (
                <div
                  role="tablist"
                  aria-label="Position dans le carrousel"
                  className="flex items-center gap-1.5"
                >
                  {filtered.map((ev, idx) => {
                    const isCurrent = idx === activeSlideIndex;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        role="tab"
                        aria-selected={isCurrent}
                        aria-label={`Aller à la séance ${idx + 1} sur ${filtered.length} : ${ev.title}`}
                        onClick={() => scrollToSlide(idx)}
                        className={`h-2 rounded-full transition-all cursor-pointer ${
                          isCurrent
                            ? 'w-6 bg-[#007AFF] dark:bg-[#0A84FF]'
                            : 'w-2 bg-black/20 hover:bg-black/40 dark:bg-white/25 dark:hover:bg-white/40'
                        }`}
                      />
                    );
                  })}
                </div>
              ) : (
                <span className="text-xs font-medium text-[var(--ios-label-secondary)] tabular-nums">
                  {activeSlideIndex + 1} / {filtered.length}
                </span>
              )}
            </div>
          )}
        </div>
      )}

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
