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
      <div className="flex flex-col gap-4 border-b border-[#14181A]/[0.08] pb-5 dark:border-[#F2F5F5]/[0.08] lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 className="ios-title-1 text-[#14181A] dark:text-[#F2F5F5]">
            Toutes les séances sportives
          </h2>
          <p className="mt-1 ios-subheadline text-[#546062] dark:text-[#7E8A8F]">
            Recherchez par ville ou région, localisez les séances à proximité et réservez votre place jusqu’au début de la séance.
          </p>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          {/* City or Region Search */}
          <div className="relative w-full sm:w-56">
            <MapPin
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#546062] dark:text-[#7E8A8F]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              placeholder="Ville ou région..."
              aria-label="Rechercher par ville ou région"
              list="sessions-locations-list"
              className="min-h-[44px] w-full rounded-full border border-[#14181A]/[0.08] bg-white pl-9 pr-3.5 ios-subheadline text-[#14181A] placeholder:text-[#546062]/70 focus:border-[#1F6E65] focus:outline-none dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E] dark:text-[#F2F5F5] dark:placeholder:text-[#7E8A8F] dark:focus:border-[#B8ECE4] dark:focus:bg-[#2C3236]"
            />
            <datalist id="sessions-locations-list">
              {availableLocationSuggestions.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          </div>

          {/* Text Search */}
          <div className="relative w-full sm:w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#546062] dark:text-[#7E8A8F]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Séance, lieu, coach..."
              aria-label="Rechercher une séance"
              className="min-h-[44px] w-full rounded-full border border-[#14181A]/[0.08] bg-white pl-9 pr-3.5 ios-subheadline text-[#14181A] placeholder:text-[#546062]/70 focus:border-[#1F6E65] focus:outline-none dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E] dark:text-[#F2F5F5] dark:placeholder:text-[#7E8A8F] dark:focus:border-[#B8ECE4] dark:focus:bg-[#2C3236]"
            />
          </div>
        </div>
      </div>

      {/* Filters & View Mode Switch */}
      <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filtrer par disponibilité"
          className="flex items-center gap-1 overflow-x-auto rounded-full border border-[#14181A]/[0.06] bg-white p-1 dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E]"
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
              className={`min-h-[44px] rounded-full px-4 py-1.5 ios-footnote font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                statusFilter === tab.id
                  ? 'bg-[#B8ECE4] text-[#14181A] shadow-xs'
                  : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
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
            className="min-h-[44px] flex-1 rounded-full border border-[#14181A]/[0.08] bg-white px-4 ios-footnote font-medium text-[#14181A] focus:border-[#1F6E65] focus:outline-none dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E] dark:text-[#F2F5F5] dark:focus:border-[#B8ECE4] sm:flex-none"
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
            className="min-h-[44px] flex-1 rounded-full border border-[#14181A]/[0.08] bg-white px-4 ios-footnote font-medium text-[#14181A] focus:border-[#1F6E65] focus:outline-none dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E] dark:text-[#F2F5F5] dark:focus:border-[#B8ECE4] sm:flex-none"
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
            className="flex items-center gap-1 rounded-full border border-[#14181A]/[0.06] bg-white p-1 dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E]"
          >
            <button
              type="button"
              onClick={() => setDisplayMode('list')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 ios-footnote font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                displayMode === 'list'
                  ? 'bg-[#B8ECE4] text-[#14181A] shadow-xs'
                  : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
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
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 ios-footnote font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors touch-manipulation ${
                displayMode === 'nearby'
                  ? 'bg-[#B8ECE4] text-[#14181A] shadow-xs'
                  : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
              }`}
            >
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              À proximité
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('map')}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 ios-footnote font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                displayMode === 'map'
                  ? 'bg-[#B8ECE4] text-[#14181A] shadow-xs'
                  : 'text-[#546062] hover:text-[#14181A] dark:text-[#7E8A8F] dark:hover:text-[#F2F5F5]'
              }`}
            >
              <MapIcon className="h-4 w-4" aria-hidden="true" />
              Carte
            </button>
          </div>
        </div>
      </div>

      {/* Quick City Selector */}
      {displayMode !== 'nearby' && availableCities.length > 1 && (
        <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          <span className="ios-footnote text-[#546062] dark:text-[#7E8A8F] whitespace-nowrap shrink-0 mr-1">
            Villes :
          </span>
          <button
            type="button"
            onClick={() => setCityFilter('')}
            className={`min-h-[44px] rounded-full px-4 py-1.5 ios-footnote font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              cityFilter.trim() === ''
                ? 'bg-[#B8ECE4] text-[#14181A]'
                : 'border border-[#14181A]/[0.08] bg-white text-[#14181A]/80 hover:bg-[#14181A]/[0.04] dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E] dark:text-[#F2F5F5]/85 dark:hover:bg-[#2C3236]'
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
                className={`min-h-[44px] rounded-full px-4 py-1.5 ios-footnote font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#B8ECE4] text-[#14181A]'
                    : 'border border-[#14181A]/[0.08] bg-white text-[#14181A]/80 hover:bg-[#14181A]/[0.04] dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E] dark:text-[#F2F5F5]/85 dark:hover:bg-[#2C3236]'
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
              className="h-52 animate-pulse rounded-[28px] border border-[#14181A]/[0.08] bg-white p-5 dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E]"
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
        <div className="mt-6 rounded-[28px] border border-dashed border-[#14181A]/[0.14] bg-white p-10 text-center dark:border-[#F2F5F5]/[0.14] dark:bg-[#252A2E] sm:p-12">
          <p className="ios-title-3 text-[#14181A] dark:text-[#F2F5F5]">
            {events.length === 0
              ? 'Aucune séance sportive publiée pour le moment'
              : 'Aucune séance ne correspond à votre recherche'}
          </p>
          <p className="mt-1.5 ios-subheadline text-[#546062] dark:text-[#7E8A8F]">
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
              className="ios-glass-chip mt-4 min-h-[44px] rounded-full px-5 py-2 ios-footnote font-semibold text-[#14181A] hover:bg-[#14181A]/[0.08] dark:text-[#F2F5F5] dark:hover:bg-[#F2F5F5]/[0.14] cursor-pointer"
            >
              Réinitialiser les filtres
            </button>
          )}
        </div>
      ) : displayMode === 'map' ? (
        mapDisplayEvents.length === 0 ? (
          <div className="mt-6 rounded-[28px] border border-dashed border-[#14181A]/[0.14] bg-white p-8 text-center dark:border-[#F2F5F5]/[0.14] dark:bg-[#252A2E]">
            <p className="ios-title-3 text-[#14181A] dark:text-[#F2F5F5]">
              Séances en accès permanent sans lieu géographique
            </p>
            <p className="mt-1.5 ios-subheadline text-[#546062] dark:text-[#7E8A8F]">
              Les séances sur mesure permanentes sont accessibles partout, sans ville ni adresse physique. Passez en vue liste pour les consulter.
            </p>
            <button
              type="button"
              onClick={() => setDisplayMode('list')}
              className="mt-4 min-h-[44px] rounded-full bg-[#B8ECE4] px-5 py-2 ios-footnote font-semibold text-[#14181A] hover:bg-[#C5F1EA] cursor-pointer"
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
            <p className="ios-footnote text-[#546062] dark:text-[#7E8A8F]">
              Touchez un repère sur la carte pour consulter les détails de la séance et réserver votre place.
            </p>
          </div>
        )
      ) : (
        <div className="mt-6 space-y-3">
          {filtered.length > 1 && (
            <div className="flex items-center justify-between gap-3">
              <p className="ios-footnote text-[#546062] dark:text-[#7E8A8F] tabular-nums">
                {filtered.length} séances · Glissez de droite à gauche pour parcourir
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => scrollBySlide(-1)}
                  disabled={!canScrollPrev}
                  aria-label="Séance précédente"
                  className="ios-glass-chip inline-flex h-11 w-11 items-center justify-center rounded-full text-[#1F6E65] transition-colors hover:bg-[#14181A]/[0.08] disabled:cursor-not-allowed disabled:opacity-35 dark:text-[#B8ECE4] dark:hover:bg-[#F2F5F5]/[0.14] cursor-pointer"
                >
                  <ChevronLeft className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollBySlide(1)}
                  disabled={!canScrollNext}
                  aria-label="Séance suivante"
                  className="ios-glass-chip inline-flex h-11 w-11 items-center justify-center rounded-full text-[#1F6E65] transition-colors hover:bg-[#14181A]/[0.08] disabled:cursor-not-allowed disabled:opacity-35 dark:text-[#B8ECE4] dark:hover:bg-[#F2F5F5]/[0.14] cursor-pointer"
                >
                  <ChevronRight className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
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
                  className={`flex-none w-[86%] sm:w-[360px] md:w-[calc((100%-1rem)/2)] lg:w-[calc((100%-2rem)/3)] snap-start flex flex-col justify-between overflow-hidden rounded-[24px] border border-[#14181A]/[0.08] border-l-4 ${discStyle.leftBorder} bg-white shadow-xs transition-colors hover:border-[#14181A]/[0.16] dark:border-[#F2F5F5]/[0.08] dark:bg-[#252A2E] dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.45)] dark:hover:border-[#F2F5F5]/[0.16]`}
                >
                <div>
                  {coverImageSrc && (
                    <button
                      type="button"
                      onClick={() =>
                        setLightboxImage({ src: coverImageSrc, title: ev.title })
                      }
                      aria-label={`Agrandir le visuel de ${ev.title}`}
                      className="group relative block aspect-[16/7] w-full overflow-hidden border-b border-slate-200/80 bg-slate-900 dark:border-[#2C3236] cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4ADE80]"
                    >
                      <img
                        src={coverImageSrc}
                        alt={ev.title}
                        draggable={false}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                        style={{ objectPosition: coverImagePosition }}
                        loading="lazy"
                      />
                      <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-[8px] bg-slate-950/65 px-2 py-1 text-[11px] font-medium text-white/95 transition-colors group-hover:bg-slate-950/85">
                        <Maximize2 className="h-3 w-3" aria-hidden="true" />
                        Agrandir
                      </span>
                    </button>
                  )}
                  <div className="p-4 pb-0 sm:p-5 sm:pb-0">
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-[#7E8A8F]">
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
                            ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-[#B8ECE4]/30 dark:bg-[#B8ECE4]/10 dark:text-[#B8ECE4]'
                        }`}
                      >
                        {formatEventPrice(ev)}
                      </span>
                      {registeredEventIds?.has(ev.id) && (
                        <span className="inline-flex items-center rounded-[6px] border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:border-[#B8ECE4]/30 dark:bg-[#B8ECE4]/10 dark:text-[#B8ECE4] shrink-0">
                          Inscrit
                        </span>
                      )}
                      {cardExercises.length > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-[6px] border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:border-sky-800/60 dark:bg-sky-950/40 dark:text-sky-300 shrink-0 tabular-nums">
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
                          ? 'text-emerald-700 dark:text-[#B8ECE4]'
                          : evalInfo.state === 'closed'
                            ? 'text-amber-700 dark:text-amber-400'
                            : evalInfo.state === 'full' ||
                                evalInfo.state === 'cancelled'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-slate-500 dark:text-[#7E8A8F]'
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

                  <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-[#F2F5F5]">
                    {ev.title}
                  </h3>

                  {ev.objective && (
                    <p className="mt-1 truncate text-xs font-medium text-emerald-700 dark:text-[#B8ECE4]">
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
                        className="mt-3 rounded-[12px] border border-slate-200 bg-slate-100 p-3 text-slate-400 grayscale opacity-65 select-none pointer-events-none cursor-not-allowed dark:border-[#2C3236] dark:bg-[#121517] dark:text-[#7E8A8F] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="font-display text-xs font-bold text-slate-500 dark:text-[#7E8A8F]">
                              Exercices du programme
                            </span>
                          </div>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
                            Verrouillé
                          </span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-[#7E8A8F]">
                          Contenu masqué — Réglez cette séance ({formatEventPrice(ev)}) pour débloquer les exercices du programme.
                        </p>
                      </div>

                      <div
                        aria-disabled="true"
                        className="mt-2.5 rounded-[12px] border border-slate-200 bg-slate-100 p-3 text-xs text-slate-400 grayscale opacity-65 select-none pointer-events-none cursor-not-allowed dark:border-[#2C3236] dark:bg-[#121517] dark:text-[#7E8A8F] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-[#7E8A8F]">
                            <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                            Description
                          </h4>
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-black/45 dark:text-white/45">
                            Masquée
                          </span>
                        </div>
                        <p className="text-[11px] italic text-slate-500 dark:text-[#7E8A8F]">
                          Description masquée tant que la séance n’est pas payée.
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                  <div className="mt-3 rounded-[12px] border border-black/[0.06] bg-[#F2F2F7] p-3 dark:border-white/[0.08] dark:bg-[#30373B]/60 space-y-2.5">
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
                            className="flex min-h-[44px] min-w-0 items-center gap-1.5 text-left cursor-pointer"
                          >
                            {isCardProgramCollapsed ? (
                              <ChevronRight
                                className="h-4 w-4 shrink-0 text-black/50 dark:text-white/60"
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronDown
                                className="h-4 w-4 shrink-0 text-black/50 dark:text-white/60"
                                aria-hidden="true"
                              />
                            )}
                            <Dumbbell
                              className="h-4 w-4 shrink-0 text-[#1F6E65] dark:text-[#B8ECE4]"
                              aria-hidden="true"
                            />
                            <span className="ios-footnote font-bold tabular-nums text-[#14181A] dark:text-[#F2F5F5]">
                              Exercices du programme ({cardExercises.length})
                            </span>
                            {cardTotalSeconds > 0 && (
                              <span className="text-[11px] font-semibold tabular-nums text-[#546062] dark:text-[#9BA4A6]">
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
                              className="rounded-full border border-[#14181A]/[0.1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#546062] hover:bg-[#14181A]/[0.05] dark:border-[#F2F5F5]/[0.1] dark:bg-[#252A2E] dark:text-[#9BA4A6] cursor-pointer"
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
                            className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-[#B8ECE4]"
                            aria-hidden="true"
                          />
                          <h4 className="font-display text-xs font-bold text-slate-900 dark:text-[#F2F5F5]">
                            Exercices du programme
                          </h4>
                        </div>
                        <p className="text-[11px] leading-relaxed text-slate-600 dark:text-[#9BA4A6]">
                          Séance libre sans blocs détaillés — déroulement encadré par le coach selon le niveau du groupe.
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="mt-2.5 rounded-[12px] border border-slate-200/80 bg-slate-50/70 p-3 text-xs text-slate-600 dark:border-[#2C3236] dark:bg-[#2C3236] dark:text-[#9BA4A6] space-y-1.5">
                    <h4 className="font-display text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:text-[#F2F5F5]">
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
                          <p className="text-[11px] italic text-slate-500 dark:text-[#7E8A8F]">
                            Aucune description complémentaire renseignée pour cette séance.
                          </p>
                        );
                      }

                      return (
                        <p className="whitespace-pre-line leading-relaxed text-slate-700 dark:text-[#D4D4D4]">
                          {fullText}
                        </p>
                      );
                    })()}
                  </div>
                    </>
                  )}

                  <div className="mt-3 rounded-[12px] border border-slate-200/80 bg-slate-50/50 p-3 text-xs text-slate-600 dark:border-[#2C3236] dark:bg-[#252A2E] dark:text-[#9BA4A6] space-y-1.5">
                    <h4 className="font-display text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:text-[#F2F5F5]">
                      Informations
                    </h4>
                    <div className="flex items-center gap-2 tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-slate-400 dark:text-[#7E8A8F] shrink-0" aria-hidden="true" />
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
                      <MapPin className="h-3.5 w-3.5 text-slate-400 dark:text-[#7E8A8F] shrink-0" aria-hidden="true" />
                      {isPermanent ? (
                        <span className="truncate font-medium text-emerald-700 dark:text-[#B8ECE4]">
                          Accessible à tout le monde · Sans ville ni lieu
                        </span>
                      ) : (
                        <span className="truncate">
                          {ev.location} · <strong className="text-slate-900 dark:text-[#F2F5F5]">{ev.city}</strong>
                          {ev.region ? ` (${ev.region})` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-slate-400 dark:text-[#7E8A8F] shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {isPermanent
                          ? 'Sans limite de places'
                          : evalInfo.capacityLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <UserCheck className="h-3.5 w-3.5 text-slate-400 dark:text-[#7E8A8F] shrink-0" aria-hidden="true" />
                      <span className="truncate">{formatEventCoachesLabel(ev)}</span>
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <CreditCard className="h-3.5 w-3.5 text-slate-400 dark:text-[#7E8A8F] shrink-0" aria-hidden="true" />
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
                          <ExternalLink className="h-3.5 w-3.5 text-emerald-600 dark:text-[#B8ECE4] shrink-0" aria-hidden="true" />
                          <a
                            href={safeExternalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="truncate font-medium text-emerald-700 hover:underline dark:text-[#B8ECE4]"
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
                    <p className="mb-1.5 text-[11px] text-amber-800 dark:text-amber-300 tabular-nums">
                      Tarif : {formatEventPrice(ev)} · {formatPaymentModeLabel(ev.paymentMode)}
                    </p>
                  )}
                  <p
                    className={`mb-2.5 text-xs ${
                      evalInfo.state === 'cancelled'
                        ? 'font-medium text-rose-700 dark:text-rose-400'
                        : 'text-slate-500 dark:text-[#7E8A8F]'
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
                          <p className="text-[11px] font-medium text-emerald-700 dark:text-[#B8ECE4]">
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
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#FF9500]/12 px-3.5 py-2 ios-footnote font-semibold text-[#C67600] transition-colors hover:bg-[#FF9500]/20 dark:bg-[#FF9F0A]/20 dark:text-[#FF9F0A] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Star
                                className="h-4 w-4 fill-[#FF9500] text-[#FF9500] dark:fill-[#FF9F0A] dark:text-[#FF9F0A] shrink-0"
                                aria-hidden="true"
                              />
                              <span>Avis</span>
                            </button>
                          )}
                          {showClosedMessageCta && onMessageCoach && (
                            <button
                              type="button"
                              onClick={() => onMessageCoach(ev)}
                              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#B8ECE4]/25 px-3.5 py-2 ios-footnote font-semibold text-[#1F6E65] transition-colors hover:bg-[#B8ECE4]/35 dark:bg-[#B8ECE4]/16 dark:text-[#B8ECE4] dark:hover:bg-[#B8ECE4]/24 cursor-pointer"
                            >
                              <MessageSquare className="h-4 w-4" aria-hidden="true" />
                              Écrire au coach
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onSelectEvent(ev)}
                            className={`flex-1 min-h-[44px] rounded-full px-4 py-2 ios-headline transition-colors cursor-pointer ${
                              canBookFromCard
                                ? 'bg-[#B8ECE4] text-[#14181A] hover:bg-[#C5F1EA]'
                                : 'bg-[#14181A]/[0.06] text-[#14181A] hover:bg-[#14181A]/[0.1] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:hover:bg-[#30373B]'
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
                            ? 'w-6 bg-[#1F6E65] dark:bg-[#B8ECE4]'
                            : 'w-2 bg-[#14181A]/20 hover:bg-[#14181A]/35 dark:bg-[#30373B] dark:hover:bg-[#7E8A8F]'
                        }`}
                      />
                    );
                  })}
                </div>
              ) : (
                <span className="text-xs font-medium text-slate-500 dark:text-[#7E8A8F] tabular-nums">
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
