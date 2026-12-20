import { useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  User,
} from 'firebase/auth';
import { Timestamp } from 'firebase/firestore';
import { APIProvider } from '@vis.gl/react-google-maps';
import { BookOpen, Calendar, LogOut, Sparkles, X } from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_COACH_EMAIL,
  isFirestoreQuotaPaused,
} from './firebase';
import {
  acknowledgeAllMemberProgramNotifications,
  acknowledgeCoachRegistrationNotification,
  acknowledgeMemberProgramNotification,
  backfillUnassignedMembersToPrimaryCoach,
  buildMemberProgramNotifications,
  cancelMyRegistration,
  deleteCoachNotification,
  deleteEndedEventAfterRetention,
  deleteMemberNotification,
  ensureMyMemberProfile,
  ensureSessionValidationNotification,
  markAllCoachNotificationsRead,
  markAllMemberNotificationsRead,
  markCoachNotificationRead,
  markConversationAsRead,
  markMemberNotificationRead,
  mergeMemberSchedulesWithDoneOverrides,
  mergeRegistrationsWithArchivedStats,
  mergeTrainingProgramsWithMemberSchedules,
  notifyMembersOfEndedEvent,
  rememberBirthdayNotifId,
  resolveCoachSession,
  subscribeCoachAccessRequests,
  subscribeCoachAdmins,
  subscribeCoachConversations,
  subscribeCoachDirectory,
  subscribeCoachInvites,
  subscribeCoachMemberSchedules,
  subscribeCoachTrainingPrograms,
  subscribeDisciplines,
  subscribeEventAttendeeCards,
  subscribeEvents,
  subscribeExercises,
  subscribeMemberConversations,
  subscribeMembersForCoach,
  subscribeMyAdminStatus,
  subscribeMyCoachAccessRequest,
  subscribeMyCoachNotifications,
  subscribeMyMemberNotifications,
  subscribeMyMemberProfile,
  subscribeMyMemberSchedule,
  subscribeMyRegistrations,
  subscribeMyTrainingPrograms,
  subscribePublishedEventReviews,
  subscribeRegistrations,
  syncCoachDirectoryFromAdmins,
  syncCoachEventAttendeeCards,
  syncCoachMemberBirthdayNotificationsBestEffort,
  syncEventRegisteredCounter,
  validateMemberSession,
} from './services/firestoreService';
import {
  AppSection,
  CoachAccessRequest,
  CoachAccessResolution,
  CoachAdminInvite,
  CoachAdminUser,
  CoachDirectoryEntry,
  CoachNotification,
  CoachRole,
  Conversation,
  CustomDiscipline,
  EventAttendeeAvatar,
  EventAttendeeCard,
  EventRatingSummary,
  EventReview,
  ExerciseLibraryItem,
  MemberAggregate,
  MemberCoachAckNotification,
  MemberNotification,
  MemberProfile,
  MemberProgramNotification,
  MemberScheduleSession,
  PendingMessageTarget,
  Registration,
  SportEvent,
  TrainingProgram,
  VALIDATION_LIMITS,
} from './types';
import { buildDisciplineCatalog } from './utils/disciplineColors';
import {
  evaluateEventBooking,
  getEventEndMs,
  getRegistrationEndMs,
  hashEmailKey,
  isPermanentGeneralEvent,
  isPermanentStartAt,
  isRegistrationAckMessage,
} from './utils/dateAndValidation';
import {
  computeMemberBadges,
  getNewlyUnlockedBadges,
  MemberBadgeItem,
} from './utils/memberBadges';
import { primeDeviceLocationFromGesture } from './utils/deviceGeolocation';
import { clearAppCache } from './utils/pwaRefresh';
import {
  getInitialSolarCoords,
  getSolarSchedule,
  resolveSolarCoords,
  SolarCoordinates,
} from './utils/solarTheme';
import { TopBar } from './components/TopBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { CoachNotificationsBar } from './components/CoachNotificationsBar';
import { MemberNotificationsBar } from './components/MemberNotificationsBar';
import { CalendarView } from './components/CalendarView';
import {
  SessionsDisplayMode,
  SessionsListView,
} from './components/SessionsListView';
import { BookingModal } from './components/BookingModal';
import { EventFormModal } from './components/EventFormModal';
import { EventRosterDrawer } from './components/EventRosterDrawer';
import { CoachEventsView } from './components/CoachEventsView';
import { ExerciseLibraryView } from './components/ExerciseLibraryView';
import { ProgramMemberCandidate } from './components/ProgramBuilderModal';
import { MembersTrackingView } from './components/MembersTrackingView';
import { CoachesAdminView } from './components/CoachesAdminView';
import { CoachAuthGate } from './components/CoachAuthGate';
import { MemberAuthGate } from './components/MemberAuthGate';
import { MemberPortalView } from './components/MemberPortalView';
import { MessagesView } from './components/MessagesView';
import { EventShareModal } from './components/EventShareModal';
import { PasswordSettingsCard } from './components/PasswordSettingsCard';
import { CoachProfileModal } from './components/CoachProfileModal';
import { SplashScreen } from './components/SplashScreen';
import { BrandIcon } from './components/BrandMark';

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const MAPS_LIBRARIES = ['places', 'marker'];
const THEME_STORAGE_KEY = 'getfitnow-theme';
const SPLASH_ENABLED_STORAGE_KEY = 'getfitnow-splash-enabled';

function getInitialSplashEnabled(): boolean {
  try {
    const stored = window.localStorage.getItem(SPLASH_ENABLED_STORAGE_KEY);
    if (stored === 'false') return false;
  } catch {
    // Ignore storage access errors
  }
  return true;
}

export type ThemePreference = 'auto' | 'light' | 'dark';

function getInitialTheme(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light' || stored === 'auto') {
      return stored;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'dark';
}

export default function App() {
  const [theme, setTheme] = useState<ThemePreference>(getInitialTheme);
  const [solarCoords, setSolarCoords] = useState<SolarCoordinates>(
    getInitialSolarCoords
  );
  const [calendarViewMode, setCalendarViewMode] = useState<'month' | 'week'>(
    'month'
  );
  const [activeSection, setActiveSection] = useState<AppSection>('calendar');
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signOutNonce, setSignOutNonce] = useState(0);
  const [isCoach, setIsCoach] = useState(false);
  const [coachGateIntent, setCoachGateIntent] = useState(false);
  const [memberAuthReturnToCalendar, setMemberAuthReturnToCalendar] =
    useState(false);
  const [coachStatus, setCoachStatus] = useState<CoachAccessResolution>('none');
  const [coachRole, setCoachRole] = useState<CoachRole | null>(null);
  const [myAccessRequest, setMyAccessRequest] =
    useState<CoachAccessRequest | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  const [splashEnabled, setSplashEnabled] = useState<boolean>(
    getInitialSplashEnabled
  );
  // Evaluated once at initial mount so internal navigation or re-renders never replay the splash
  const [showSplash, setShowSplash] = useState<boolean>(() =>
    getInitialSplashEnabled()
  );

  const [events, setEvents] = useState<SportEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [disciplinesLoaded, setDisciplinesLoaded] = useState(false);
  const [reviewsLoaded, setReviewsLoaded] = useState(false);
  const [memberProfileLoaded, setMemberProfileLoaded] = useState(false);
  const [customDisciplines, setCustomDisciplines] = useState<CustomDiscipline[]>(
    []
  );
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [registrationsLoaded, setRegistrationsLoaded] = useState(false);
  const [memberProfiles, setMemberProfiles] = useState<MemberProfile[]>([]);
  const [memberProfilesLoaded, setMemberProfilesLoaded] = useState(false);
  const [eventAttendeeCards, setEventAttendeeCards] = useState<
    EventAttendeeCard[]
  >([]);

  // Connected member profile & personal registrations
  const [myMemberProfile, setMyMemberProfile] = useState<MemberProfile | null>(
    null
  );
  const [memberMyRegistrations, setMemberMyRegistrations] = useState<
    Registration[]
  >([]);

  const [coachAdmins, setCoachAdmins] = useState<CoachAdminUser[]>([]);
  const [coachRequests, setCoachRequests] = useState<CoachAccessRequest[]>([]);
  const [coachInvites, setCoachInvites] = useState<CoachAdminInvite[]>([]);
  const [coachNotifications, setCoachNotifications] = useState<
    CoachNotification[]
  >([]);
  const [coachNotificationsLoaded, setCoachNotificationsLoaded] =
    useState(false);
  const [notificationsPanelOpen, setNotificationsPanelOpen] = useState(false);

  const [memberNotifications, setMemberNotifications] = useState<
    MemberNotification[]
  >([]);
  const [memberNotificationsLoaded, setMemberNotificationsLoaded] =
    useState(false);
  const [memberNotificationsPanelOpen, setMemberNotificationsPanelOpen] =
    useState(false);
  const [localProgramNotifAcks, setLocalProgramNotifAcks] = useState<
    Map<string, 'read' | 'dismissed'>
  >(() => new Map());

  const [coachDirectory, setCoachDirectory] = useState<CoachDirectoryEntry[]>(
    []
  );
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [memberSchedules, setMemberSchedules] = useState<
    MemberScheduleSession[]
  >([]);
  const [trainingPrograms, setTrainingPrograms] = useState<TrainingProgram[]>(
    []
  );
  const [exercises, setExercises] = useState<ExerciseLibraryItem[]>([]);
  const [coachExercisesActivated, setCoachExercisesActivated] = useState(false);
  const [coachInvitesActivated, setCoachInvitesActivated] = useState(false);
  const [coachPlanningActivated, setCoachPlanningActivated] = useState(false);
  const [manageTab, setManageTab] = useState<'events' | 'exercises'>('events');
  const [sessionsDisplayModeRequest, setSessionsDisplayModeRequest] = useState<{
    mode: SessionsDisplayMode;
    nonce: number;
  }>({ mode: 'list', nonce: 0 });
  const [openMemberProfileNonce, setOpenMemberProfileNonce] = useState(0);
  const [pendingMessageTarget, setPendingMessageTarget] =
    useState<PendingMessageTarget | null>(null);
  const [pendingMemberTrackingKey, setPendingMemberTrackingKey] = useState<
    string | null
  >(null);

  const openNearbyEvents = () => {
    primeDeviceLocationFromGesture();
    setSessionsDisplayModeRequest((prev) => ({
      mode: 'nearby',
      nonce: prev.nonce + 1,
    }));
    setActiveSection('sessions');
    window.setTimeout(() => {
      document
        .getElementById('sessions-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const disciplineCatalog = useMemo(
    () => buildDisciplineCatalog(customDisciplines),
    [customDisciplines]
  );

  // Live clock updated every 15s so booking cutoffs, end-of-duration cleanup, and sunrise/sunset theme trigger promptly
  const [nowMs, setNowMs] = useState(() => Date.now());
  const solarSchedule = useMemo(
    () => getSolarSchedule(nowMs, solarCoords),
    [nowMs, solarCoords]
  );
  const resolvedTheme: 'light' | 'dark' =
    theme === 'auto' ? solarSchedule.theme : theme;
  const solarScheduleLabel = useMemo(() => {
    if (solarSchedule.sunriseLabel && solarSchedule.sunsetLabel) {
      return `${solarSchedule.sunriseLabel} – ${solarSchedule.sunsetLabel}`;
    }
    if (solarSchedule.polarState === 'always-day') return 'Jour continu';
    if (solarSchedule.polarState === 'always-night') return 'Nuit continue';
    return null;
  }, [solarSchedule]);
  const nowMinute = Math.floor(nowMs / 60_000);
  const autoDeleteAttemptedRef = useRef<Set<string>>(new Set());
  const endedNotifyAttemptedRef = useRef<Set<string>>(new Set());
  const memberNotifAttemptedRef = useRef<Set<string>>(new Set());
  const syncedEventCountsRef = useRef<Map<string, number>>(new Map());
  const ensuredMemberUidRef = useRef<string | null>(null);
  const lastAttendeeSyncSigRef = useRef<string>('');
  const lastCoachDirSyncSigRef = useRef<string>('');
  const lastBirthdaySyncKeyRef = useRef<string>('');
  const signingOutRef = useRef(false);
  const hadSignedInUserRef = useRef(false);

  // Modals & Drawers
  const [selectedEventForBooking, setSelectedEventForBooking] =
    useState<SportEvent | null>(null);
  const [bookingMessageAuthStep, setBookingMessageAuthStep] = useState(false);
  const [bookingFocusReviews, setBookingFocusReviews] = useState(false);
  const [eventFormState, setEventFormState] = useState<{
    open: boolean;
    initialDate?: Date | null;
    editingEvent?: SportEvent | null;
    duplicatingEvent?: SportEvent | null;
  }>({ open: false });
  const [rosterEventId, setRosterEventId] = useState<string | null>(null);
  const [rosterInitialTab, setRosterInitialTab] = useState<'roster' | 'reviews'>(
    'roster'
  );
  const [publishedReviews, setPublishedReviews] = useState<EventReview[]>([]);
  const [pendingReviewRegId, setPendingReviewRegId] = useState<string | null>(
    null
  );
  const [badgeToast, setBadgeToast] = useState<{
    badges: MemberBadgeItem[];
  } | null>(null);
  const [portalBadgesExpandNonce, setPortalBadgesExpandNonce] = useState(0);
  const [portalHighlightedBadgeIds, setPortalHighlightedBadgeIds] = useState<
    string[]
  >([]);
  const [sharingEvent, setSharingEvent] = useState<SportEvent | null>(null);
  const [coachProfileModalOpen, setCoachProfileModalOpen] = useState(false);
  const [coachProfileExpandPricing, setCoachProfileExpandPricing] =
    useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const initialDeepLinkEventIdRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('event')
      : null
  );

  const hasMapsApiKey = Boolean(GOOGLE_MAPS_API_KEY);
  const isVerifiedUser = Boolean(user && user.email);

  useEffect(() => {
    if (!passwordModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPasswordModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [passwordModalOpen]);

  useEffect(() => {
    if (!signOutConfirmOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSigningOut) {
        setSignOutConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [signOutConfirmOpen, isSigningOut]);

  useEffect(() => {
    let active = true;
    void resolveSolarCoords({ requestIpIfMissing: theme === 'auto' }).then(
      (coords) => {
        if (!active) return;
        setSolarCoords((prev) =>
          Math.abs(prev.lat - coords.lat) < 0.001 &&
          Math.abs(prev.lng - coords.lng) < 0.001
            ? prev
            : coords
        );
      }
    );
    return () => {
      active = false;
    };
  }, [theme]);

  useEffect(() => {
    const isDark = resolvedTheme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#1E2225' : '#F2F5F5');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme, resolvedTheme]);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setMapsQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  // Notify members on ended events, and delete ALL events (published or cancelled)
  // automatically 30 days after their end time
  useEffect(() => {
    if (
      authLoading ||
      !isVerifiedUser ||
      eventsLoading ||
      !isCoach ||
      !user?.uid ||
      isFirestoreQuotaPaused()
    ) {
      return;
    }
    const storageKey = `gfn_ended_notified_${user.uid}`;
    let persistedNotifiedIds = new Set<string>();
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          persistedNotifiedIds = new Set(
            parsed.filter((item): item is string => typeof item === 'string')
          );
        }
      }
    } catch {
      // ignore localStorage read errors
    }

    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    events.forEach((ev) => {
      if (isPermanentGeneralEvent(ev)) return;
      const endMs = getEventEndMs(ev);
      const deleteAfterMs = endMs + VALIDATION_LIMITS.ENDED_EVENT_RETENTION_MS;

      if (nowMs >= deleteAfterMs) {
        if (!autoDeleteAttemptedRef.current.has(ev.id)) {
          autoDeleteAttemptedRef.current.add(ev.id);
          void deleteEndedEventAfterRetention(ev);
        }
        return;
      }

      if (
        ev.status === 'published' &&
        nowMs >= endMs &&
        nowMs - endMs <= sevenDaysMs &&
        !persistedNotifiedIds.has(ev.id)
      ) {
        if (!endedNotifyAttemptedRef.current.has(ev.id)) {
          endedNotifyAttemptedRef.current.add(ev.id);
          void notifyMembersOfEndedEvent(ev).then((ok) => {
            if (!ok) {
              return;
            }
            persistedNotifiedIds.add(ev.id);
            try {
              const bounded = Array.from(persistedNotifiedIds).slice(-120);
              window.localStorage.setItem(storageKey, JSON.stringify(bounded));
            } catch {
              // ignore localStorage write errors
            }
          });
        }
      }
    });
  }, [authLoading, isVerifiedUser, isCoach, user?.uid, eventsLoading, events, nowMinute]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      const wasSignedIn = hadSignedInUserRef.current;
      hadSignedInUserRef.current = Boolean(nextUser);
      setUser(nextUser);
      if (nextUser && nextUser.email) {
        const res = await resolveCoachSession(nextUser);
        setIsCoach(res.isCoach);
        setCoachStatus(res.status);
        setCoachRole(res.role);
        if (!res.isCoach && ensuredMemberUidRef.current !== nextUser.uid) {
          ensuredMemberUidRef.current = nextUser.uid;
          void ensureMyMemberProfile(nextUser, true);
        }
      } else {
        ensuredMemberUidRef.current = null;
        setIsCoach(false);
        setCoachStatus('none');
        setCoachRole(null);
        setMyAccessRequest(null);
        setMyMemberProfile(null);
        setMemberMyRegistrations([]);
        setCoachExercisesActivated(false);
        setCoachInvitesActivated(false);
        setCoachPlanningActivated(false);
        if (wasSignedIn && !signingOutRef.current) {
          void clearAppCache({
            unregisterServiceWorkers: true,
            clearSessionStorage: true,
            clearTransientLocalStorage: true,
            reloadIfOnline: false,
          });
        }
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Real-time listener on the signed-in user's own /admins/{uid} status & role
  useEffect(() => {
    if (authLoading || !user?.uid || !user?.email) return;
    const unsub = subscribeMyAdminStatus(user.uid, user.email, (info) => {
      setCoachStatus(info.status);
      setIsCoach(info.status === 'active');
      setCoachRole(info.role);
    });
    return () => unsub();
  }, [authLoading, user?.uid, user?.email]);

  // Real-time listener on the signed-in user's own /coachAccessRequests/{uid}
  useEffect(() => {
    if (authLoading || !user?.uid || !user?.email || isCoach) {
      setMyAccessRequest(null);
      return;
    }
    const unsub = subscribeMyCoachAccessRequest(
      user.uid,
      setMyAccessRequest,
      () => setMyAccessRequest(null)
    );
    return () => unsub();
  }, [authLoading, user?.uid, user?.email, isCoach]);

  // Real-time listener on signed-in member's registrations, profile & reminders (coaches derive myRegistrations from registrations)
  useEffect(() => {
    if (authLoading || !user?.uid || !user?.email || isCoach) {
      setMyMemberProfile(null);
      setMemberProfileLoaded(false);
      setMemberMyRegistrations([]);
      setMemberNotifications([]);
      setMemberNotificationsLoaded(false);
      setMemberNotificationsPanelOpen(false);
      return;
    }

    const unsubRegs = subscribeMyRegistrations(
      user.email,
      setMemberMyRegistrations,
      () => setMemberMyRegistrations([])
    );

    setMemberProfileLoaded(false);
    const unsubProfile = subscribeMyMemberProfile(
      user.email,
      (profile) => {
        setMyMemberProfile(profile);
        setMemberProfileLoaded(true);
      },
      () => {
        setMyMemberProfile(null);
        setMemberProfileLoaded(true);
      }
    );

    setMemberNotificationsLoaded(false);
    const unsubMemberNotifs = subscribeMyMemberNotifications(
      user.email,
      (list) => {
        setMemberNotifications(list);
        setMemberNotificationsLoaded(true);
      },
      () => {
        setMemberNotifications([]);
        setMemberNotificationsLoaded(true);
      }
    );

    return () => {
      unsubProfile();
      unsubRegs();
      unsubMemberNotifs();
    };
  }, [authLoading, user?.uid, user?.email, isCoach]);

  const myRegistrations = useMemo(() => {
    if (!isCoach) return memberMyRegistrations;
    const emailLower = (user?.email ?? '').trim().toLowerCase();
    if (!emailLower) return [];
    return registrations.filter(
      (r) =>
        r.email.trim().toLowerCase() === emailLower ||
        (r.invitedByEmail ?? '').trim().toLowerCase() === emailLower
    );
  }, [isCoach, memberMyRegistrations, registrations, user?.email]);

  // Ensure every ended confirmed & unvalidated session triggers a validation reminder notification for the member
  useEffect(() => {
    if (
      authLoading ||
      !isVerifiedUser ||
      isCoach ||
      eventsLoading ||
      !memberNotificationsLoaded ||
      isFirestoreQuotaPaused()
    ) {
      return;
    }

    const userEmailLower = (user?.email ?? '').trim().toLowerCase();
    const eventsById = new Map(events.map((ev) => [ev.id, ev]));
    const existingNotifIds = new Set(memberNotifications.map((n) => n.id));
    const currentRegIds = new Set(myRegistrations.map((r) => r.id));
    Array.from(memberNotifAttemptedRef.current).forEach((id) => {
      if (!currentRegIds.has(id)) {
        memberNotifAttemptedRef.current.delete(id);
      }
    });

    myRegistrations.forEach((reg) => {
      if (reg.email.trim().toLowerCase() !== userEmailLower) return;
      if (reg.status !== 'confirmed' || reg.attended) return;
      const matchedEvent = eventsById.get(reg.eventId) ?? null;
      if (
        matchedEvent?.status === 'cancelled' ||
        (matchedEvent && isPermanentGeneralEvent(matchedEvent)) ||
        isPermanentStartAt(reg.eventStartAt)
      ) {
        return;
      }

      const endMs = getRegistrationEndMs(reg, matchedEvent);
      if (
        nowMs >= endMs &&
        !existingNotifIds.has(reg.id) &&
        !memberNotifAttemptedRef.current.has(reg.id)
      ) {
        memberNotifAttemptedRef.current.add(reg.id);
        void ensureSessionValidationNotification(reg, endMs);
      }
    });
  }, [
    authLoading,
    isVerifiedUser,
    isCoach,
    eventsLoading,
    memberNotificationsLoaded,
    events,
    myRegistrations,
    memberNotifications,
    nowMs,
  ]);

  // Events listener: public read for published/cancelled events, full read for coaches
  useEffect(() => {
    if (authLoading) {
      return;
    }
    setEventsLoading(true);
    const unsub = subscribeEvents(
      isCoach,
      (list) => {
        setEvents(list);
        setEventsLoading(false);
      },
      () => {
        setEventsLoading(false);
      }
    );
    return () => unsub();
  }, [authLoading, isCoach]);

  // Open event detail modal automatically when arriving via shared ?event=<id> link
  useEffect(() => {
    if (authLoading || eventsLoading || !initialDeepLinkEventIdRef.current) {
      return;
    }
    const targetId = initialDeepLinkEventIdRef.current;
    initialDeepLinkEventIdRef.current = null;
    const matched = events.find((e) => e.id === targetId);
    if (matched) {
      setSelectedEventForBooking(matched);
    }
  }, [authLoading, eventsLoading, events]);

  useEffect(() => {
    if (authLoading) return;
    const unsub = subscribeDisciplines(
      (list) => {
        setCustomDisciplines(list);
        setDisciplinesLoaded(true);
      },
      () => {
        setDisciplinesLoaded(true);
      }
    );
    return () => unsub();
  }, [authLoading]);

  // Published event reviews & comments (/eventReviews, public read)
  useEffect(() => {
    if (authLoading) {
      return;
    }
    const unsub = subscribePublishedEventReviews(
      (list) => {
        setPublishedReviews(list);
        setReviewsLoaded(true);
      },
      () => {
        setPublishedReviews([]);
        setReviewsLoaded(true);
      }
    );
    return () => unsub();
  }, [authLoading]);

  const attendeeCardsSyncBlockedRef = useRef(false);

  // Public non-PII attendee avatar cards (/eventAttendeeCards)
  useEffect(() => {
    if (authLoading) {
      return;
    }
    const unsub = subscribeEventAttendeeCards(
      (cards) => {
        attendeeCardsSyncBlockedRef.current = false;
        setEventAttendeeCards(cards);
      },
      () => setEventAttendeeCards([])
    );
    return () => unsub();
  }, [authLoading]);

  // Keep /eventAttendeeCards synchronized when coaches view live registrations & member profiles
  useEffect(() => {
    if (
      authLoading ||
      !isCoach ||
      !isVerifiedUser ||
      !registrationsLoaded ||
      registrations.length === 0 ||
      attendeeCardsSyncBlockedRef.current ||
      isFirestoreQuotaPaused()
    ) {
      return;
    }
    const sig = `${registrations.length}:${memberProfiles.length}:${coachAdmins.length}`;
    if (lastAttendeeSyncSigRef.current === sig) {
      return;
    }
    lastAttendeeSyncSigRef.current = sig;
    void syncCoachEventAttendeeCards({
      registrations,
      memberProfiles,
      coachAdmins,
      existingCards: eventAttendeeCards,
    }).then((result) => {
      if (result === 'permission_denied' || result === 'quota_exceeded') {
        attendeeCardsSyncBlockedRef.current = true;
      }
    });
  }, [
    authLoading,
    isCoach,
    isVerifiedUser,
    registrationsLoaded,
    registrations,
    memberProfiles,
    coachAdmins,
    eventAttendeeCards,
  ]);

  const myAdminProfile = useMemo(
    () => (user ? coachAdmins.find((a) => a.id === user.uid) ?? null : null),
    [coachAdmins, user]
  );

  const isPrimaryBootstrapped = Boolean(
    user?.email &&
      user.emailVerified &&
      user.email.trim().toLowerCase() === BOOTSTRAPPED_COACH_EMAIL.toLowerCase()
  );

  const isCoachAdmin =
    isCoach &&
    (isPrimaryBootstrapped ||
      coachRole === 'coach_admin' ||
      myAdminProfile?.role === 'coach_admin');

  const backfillDoneRef = useRef<string | null>(null);

  const coachNotificationsRef = useRef<CoachNotification[]>([]);
  coachNotificationsRef.current = coachNotifications;

  useEffect(() => {
    if (authLoading || !isCoach || !user?.email || !user.uid) {
      setRegistrations([]);
      setRegistrationsLoaded(false);
      setMemberProfiles([]);
      setMemberProfilesLoaded(false);
      setCoachAdmins([]);
      setCoachNotifications([]);
      setCoachNotificationsLoaded(false);
      setNotificationsPanelOpen(false);
      return;
    }
    setRegistrationsLoaded(false);
    setMemberProfilesLoaded(false);
    setCoachNotificationsLoaded(false);
    const unsubRegs = subscribeRegistrations(
      (list) => {
        setRegistrations(list);
        setRegistrationsLoaded(true);
      },
      () => {
        setRegistrationsLoaded(true);
      }
    );
    const unsubMembers = subscribeMembersForCoach({
      coachUid: user.uid,
      isPrimaryBootstrapped,
      onData: (list) => {
        setMemberProfiles(list);
        setMemberProfilesLoaded(true);
      },
      onError: () => {
        setMemberProfilesLoaded(true);
      },
    });
    const unsubAdmins = subscribeCoachAdmins(setCoachAdmins);
    const unsubNotifs = subscribeMyCoachNotifications(user.uid, (list) => {
      setCoachNotifications(list);
      setCoachNotificationsLoaded(true);
    });
    return () => {
      unsubRegs();
      unsubMembers();
      unsubAdmins();
      unsubNotifs();
    };
  }, [authLoading, isCoach, isPrimaryBootstrapped, user?.uid, user?.email]);

  useEffect(() => {
    if (!isCoachAdmin || !user?.uid) {
      setCoachInvitesActivated(false);
      return;
    }
    if (activeSection === 'coaches') {
      setCoachInvitesActivated(true);
    }
  }, [isCoachAdmin, user?.uid, activeSection]);

  useEffect(() => {
    if (authLoading || !isCoachAdmin || !user?.email) {
      setCoachRequests([]);
      return;
    }
    const unsubRequests = subscribeCoachAccessRequests(setCoachRequests);
    return () => {
      unsubRequests();
    };
  }, [authLoading, isCoachAdmin, user?.uid, user?.email]);

  useEffect(() => {
    if (authLoading || !isCoachAdmin || !user?.email || !coachInvitesActivated) {
      setCoachInvites([]);
      return;
    }
    const unsubInvites = subscribeCoachInvites(setCoachInvites);
    return () => {
      unsubInvites();
    };
  }, [authLoading, isCoachAdmin, user?.uid, user?.email, coachInvitesActivated]);

  // Public active coach directory for authenticated member/coach messaging
  useEffect(() => {
    if (authLoading || !isVerifiedUser) {
      setCoachDirectory([]);
      return;
    }
    const unsub = subscribeCoachDirectory(setCoachDirectory, () =>
      setCoachDirectory([])
    );
    return () => unsub();
  }, [authLoading, isVerifiedUser]);

  // Keep /coachDirectory synced with /admins when coaches sign in
  useEffect(() => {
    if (
      authLoading ||
      !isCoach ||
      !user?.uid ||
      coachAdmins.length === 0 ||
      isFirestoreQuotaPaused()
    ) {
      return;
    }
    const sig = `${user.uid}:${isCoachAdmin}:${coachAdmins.length}:${coachAdmins.map((a) => `${a.uid}:${a.active}`).join(',')}`;
    if (lastCoachDirSyncSigRef.current === sig) {
      return;
    }
    lastCoachDirSyncSigRef.current = sig;
    void syncCoachDirectoryFromAdmins({
      admins: coachAdmins,
      existingDirectory: coachDirectory,
      isCoachAdmin,
      currentUid: user.uid,
    });
  }, [authLoading, isCoach, isCoachAdmin, user?.uid, coachAdmins, coachDirectory]);

  // Real-time 1-to-1 conversations for the signed-in user (Coach or Member)
  useEffect(() => {
    if (authLoading || !isVerifiedUser || !user?.uid || !user.email) {
      setConversations([]);
      return;
    }
    const unsub = isCoach
      ? subscribeCoachConversations(user.uid, setConversations, () =>
          setConversations([])
        )
      : subscribeMemberConversations(user.email, setConversations, () =>
          setConversations([])
        );
    return () => unsub();
  }, [authLoading, isVerifiedUser, isCoach, user?.uid, user?.email]);

  useEffect(() => {
    if (!isCoach || !user?.uid) {
      setCoachPlanningActivated(false);
      return;
    }
    if (
      activeSection === 'members' ||
      activeSection === 'manage' ||
      activeSection === 'member-profile'
    ) {
      setCoachPlanningActivated(true);
    }
  }, [isCoach, user?.uid, activeSection]);

  // Real-time personalized weekly schedule sessions (lazy-sticky on coach planning sections, always active for members)
  useEffect(() => {
    if (
      authLoading ||
      !isVerifiedUser ||
      !user?.email ||
      (isCoach && !coachPlanningActivated)
    ) {
      setMemberSchedules([]);
      return;
    }
    const unsub = isCoach
      ? subscribeCoachMemberSchedules({
          coachUid: user.uid,
          isPrimaryBootstrapped,
          onData: setMemberSchedules,
          onError: () => setMemberSchedules([]),
        })
      : subscribeMyMemberSchedule(user.email, setMemberSchedules, () =>
          setMemberSchedules([])
        );
    return () => unsub();
  }, [
    authLoading,
    isVerifiedUser,
    isCoach,
    isPrimaryBootstrapped,
    user?.uid,
    user?.email,
    coachPlanningActivated,
  ]);

  // Real-time 12-week running programs (lazy-sticky on coach planning sections, always active for members)
  useEffect(() => {
    if (
      authLoading ||
      !isVerifiedUser ||
      !user?.email ||
      (isCoach && !coachPlanningActivated)
    ) {
      setTrainingPrograms([]);
      return;
    }
    const unsub = isCoach
      ? subscribeCoachTrainingPrograms({
          coachUid: user.uid,
          isPrimaryBootstrapped,
          onData: setTrainingPrograms,
          onError: () => setTrainingPrograms([]),
        })
      : subscribeMyTrainingPrograms(user.email, setTrainingPrograms, () =>
          setTrainingPrograms([])
        );
    return () => unsub();
  }, [
    authLoading,
    isVerifiedUser,
    isCoach,
    isPrimaryBootstrapped,
    user?.uid,
    user?.email,
    coachPlanningActivated,
  ]);

  useEffect(() => {
    if (!user?.uid || isCoach) {
      setLocalProgramNotifAcks(new Map());
      return;
    }
    try {
      const raw = window.localStorage.getItem(
        `gfn_program_notif_acks_${user.uid}`
      );
      if (!raw) {
        setLocalProgramNotifAcks(new Map());
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, 'read' | 'dismissed'>;
      const next = new Map<string, 'read' | 'dismissed'>();
      Object.entries(parsed).forEach(([k, v]) => {
        if (v === 'read' || v === 'dismissed') next.set(k, v);
      });
      setLocalProgramNotifAcks(next);
    } catch {
      setLocalProgramNotifAcks(new Map());
    }
  }, [user?.uid, isCoach]);

  useEffect(() => {
    if (!isCoach || !user?.uid) {
      setCoachExercisesActivated(false);
      return;
    }
    if (
      (activeSection === 'manage' && manageTab === 'exercises') ||
      activeSection === 'members' ||
      eventFormState.open
    ) {
      setCoachExercisesActivated(true);
    }
  }, [isCoach, user?.uid, activeSection, manageTab, eventFormState.open]);

  // Real-time coach exercise library (lazy-loaded on first use, then kept cached for the coach session)
  useEffect(() => {
    if (
      authLoading ||
      !isVerifiedUser ||
      !isCoach ||
      !coachExercisesActivated
    ) {
      setExercises([]);
      return;
    }
    const unsub = subscribeExercises(setExercises, () => setExercises([]));
    return () => unsub();
  }, [authLoading, isVerifiedUser, isCoach, coachExercisesActivated]);

  const confirmedRegMetaByEventId = useMemo(() => {
    const map = new Map<string, { count: number; latestRegId?: string }>();
    if (!isCoach || !registrationsLoaded) return map;
    registrations.forEach((reg) => {
      if (reg.status !== 'confirmed' || !reg.eventId) return;
      const existing = map.get(reg.eventId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(reg.eventId, { count: 1, latestRegId: reg.id });
      }
    });
    return map;
  }, [isCoach, registrationsLoaded, registrations]);

  const reconciledEvents = useMemo(() => {
    if (!isCoach || !registrationsLoaded) return events;
    return events.map((ev) => {
      const liveCount = confirmedRegMetaByEventId.get(ev.id)?.count ?? 0;
      return ev.registeredCount === liveCount
        ? ev
        : { ...ev, registeredCount: liveCount };
    });
  }, [events, isCoach, registrationsLoaded, confirmedRegMetaByEventId]);

  useEffect(() => {
    if (!isCoach || !isVerifiedUser || !registrationsLoaded) return;
    if (isFirestoreQuotaPaused()) return;
    events.forEach((ev) => {
      const endMs = getEventEndMs(ev);
      if (
        !isPermanentGeneralEvent(ev) &&
        nowMs >= endMs + VALIDATION_LIMITS.ENDED_EVENT_RETENTION_MS
      ) {
        return;
      }
      const meta = confirmedRegMetaByEventId.get(ev.id);
      const liveCount = meta?.count ?? 0;
      const maxAllowed = ev.isUnlimitedCapacity
        ? 10000
        : Math.max(1, Math.min(200, Math.round(ev.maxCapacity || 1)));
      const targetCount = Math.max(0, Math.min(liveCount, maxAllowed));
      const needsSync =
        ev.registeredCount !== targetCount ||
        (targetCount === 0 && ev.lastRegId !== 'none');
      if (!needsSync) {
        syncedEventCountsRef.current.delete(ev.id);
        return;
      }
      if (syncedEventCountsRef.current.get(ev.id) === targetCount) {
        return;
      }
      syncedEventCountsRef.current.set(ev.id, targetCount);
      void syncEventRegisteredCounter({
        event: ev,
        confirmedCount: targetCount,
        latestRegistrationId: meta?.latestRegId,
      });
    });
  }, [isCoach, isVerifiedUser, registrationsLoaded, events, confirmedRegMetaByEventId, nowMinute]);

  const activeEvents = useMemo(
    () =>
      reconciledEvents.filter((ev) => {
        const endMs = getEventEndMs(ev);
        return nowMs < endMs + VALIDATION_LIMITS.ENDED_EVENT_RETENTION_MS;
      }),
    [reconciledEvents, nowMs]
  );

  const activeEventIds = useMemo(
    () => new Set(activeEvents.map((ev) => ev.id)),
    [activeEvents]
  );

  const pendingCoachRequestsCount = useMemo(() => {
    if (!isCoachAdmin) return 0;
    const accessPending = coachRequests.filter((r) => r.status === 'pending').length;
    const promotionPending = coachAdmins.filter(
      (a) => a.active && a.role === 'coach' && a.adminRequestStatus === 'pending'
    ).length;
    return accessPending + promotionPending;
  }, [isCoachAdmin, coachRequests, coachAdmins]);

  const unreadCoachNotificationsCount = useMemo(
    () => coachNotifications.filter((n) => !n.read).length,
    [coachNotifications]
  );

  const effectiveMemberSchedules = useMemo(
    () => mergeMemberSchedulesWithDoneOverrides(memberSchedules),
    [memberSchedules]
  );

  const effectiveTrainingPrograms = useMemo(
    () =>
      mergeTrainingProgramsWithMemberSchedules(
        trainingPrograms,
        effectiveMemberSchedules
      ),
    [trainingPrograms, effectiveMemberSchedules]
  );

  const programNotifications = useMemo<MemberProgramNotification[]>(() => {
    if (!isVerifiedUser || isCoach || !user?.email) return [];
    return buildMemberProgramNotifications({
      trainingPrograms: effectiveTrainingPrograms,
      memberSchedules,
      localAckStates: localProgramNotifAcks,
      nowMs,
    });
  }, [
    isVerifiedUser,
    isCoach,
    user?.email,
    effectiveTrainingPrograms,
    memberSchedules,
    localProgramNotifAcks,
    nowMs,
  ]);

  const unreadProgramNotificationsCount = useMemo(
    () => programNotifications.filter((n) => !n.read).length,
    [programNotifications]
  );

  const coachAckNotifications = useMemo<MemberCoachAckNotification[]>(() => {
    if (!isVerifiedUser || isCoach || !user?.email) return [];
    return conversations
      .filter(
        (conv) =>
          conv.lastMessageSenderRole === 'coach' &&
          conv.memberUnreadCount > 0 &&
          isRegistrationAckMessage(conv.lastMessageText)
      )
      .map((conv) => ({
        id: `conv_ack__${conv.id}`,
        conversationId: conv.id,
        coachUid: conv.coachUid,
        coachName: conv.coachName || 'Votre coach',
        messageText: conv.lastMessageText,
        createdAtMs:
          conv.lastMessageAt?.toMillis?.() ??
          conv.updatedAt?.toMillis?.() ??
          0,
        conversation: conv,
      }));
  }, [isVerifiedUser, isCoach, user?.email, conversations]);

  const unreadMemberNotificationsCount = useMemo(
    () =>
      memberNotifications.filter((n) =>
        n.type === 'event_cancelled' ? !n.read : !n.validated
      ).length +
      unreadProgramNotificationsCount +
      coachAckNotifications.length,
    [memberNotifications, unreadProgramNotificationsCount, coachAckNotifications.length]
  );

  const unreadMessagesCount = useMemo(
    () =>
      conversations.reduce(
        (sum, conv) =>
          sum + (isCoach ? conv.coachUnreadCount : conv.memberUnreadCount),
        0
      ),
    [conversations, isCoach]
  );

  const unreadMessagesByMemberKey = useMemo(() => {
    const map = new Map<string, number>();
    if (!isCoach) return map;
    conversations.forEach((conv) => {
      if (conv.coachUnreadCount > 0 && conv.memberEmailKey) {
        map.set(
          conv.memberEmailKey,
          (map.get(conv.memberEmailKey) ?? 0) + conv.coachUnreadCount
        );
      }
    });
    return map;
  }, [conversations, isCoach]);

  const coachDirectoryByUid = useMemo(
    () => new Map(coachDirectory.map((entry) => [entry.uid, entry])),
    [coachDirectory]
  );

  const endedUnvalidatedRegistrationsCount = useMemo(() => {
    if (!user?.email || isCoach) return 0;
    const userEmailLower = user.email.trim().toLowerCase();
    const eventsById = new Map(events.map((ev) => [ev.id, ev]));
    return myRegistrations.filter((reg) => {
      if (reg.email.trim().toLowerCase() !== userEmailLower) return false;
      if (reg.status !== 'confirmed' || reg.attended) return false;
      const matchedEvent = eventsById.get(reg.eventId) ?? null;
      if (
        matchedEvent?.status === 'cancelled' ||
        (matchedEvent && isPermanentGeneralEvent(matchedEvent)) ||
        isPermanentStartAt(reg.eventStartAt)
      ) {
        return false;
      }
      return getRegistrationEndMs(reg, matchedEvent) <= nowMs;
    }).length;
  }, [user, isCoach, events, myRegistrations, nowMs]);

  const registeredEventIds = useMemo(() => {
    const ids = new Set<string>();
    if (!user?.email) return ids;
    const userEmailLower = user.email.trim().toLowerCase();
    myRegistrations.forEach((reg) => {
      if (
        reg.status === 'confirmed' &&
        !reg.isGuest &&
        reg.email.trim().toLowerCase() === userEmailLower
      ) {
        ids.add(reg.eventId);
      }
    });
    return ids;
  }, [user, myRegistrations]);

  const paidEventIds = useMemo(() => {
    const ids = new Set<string>();
    if (!user?.email) return ids;
    const userEmailLower = user.email.trim().toLowerCase();
    myRegistrations.forEach((reg) => {
      if (
        reg.status === 'confirmed' &&
        reg.paymentStatus === 'paid' &&
        !reg.isGuest &&
        reg.email.trim().toLowerCase() === userEmailLower
      ) {
        ids.add(reg.eventId);
      }
    });
    return ids;
  }, [user, myRegistrations]);

  const attendeesByEventId = useMemo(() => {
    const map = new Map<string, EventAttendeeAvatar[]>();

    const memberProfileByKey = new Map<string, MemberProfile>();
    const memberProfileByEmail = new Map<string, MemberProfile>();
    memberProfiles.forEach((p) => {
      if (p.emailKey) memberProfileByKey.set(p.emailKey, p);
      if (p.email) memberProfileByEmail.set(p.email.trim().toLowerCase(), p);
    });

    if (myMemberProfile) {
      if (myMemberProfile.emailKey) {
        memberProfileByKey.set(myMemberProfile.emailKey, myMemberProfile);
      }
      if (myMemberProfile.email) {
        memberProfileByEmail.set(
          myMemberProfile.email.trim().toLowerCase(),
          myMemberProfile
        );
      }
    }

    const coachByKey = new Map<string, CoachAdminUser>();
    const coachByEmail = new Map<string, CoachAdminUser>();
    coachAdmins.forEach((c) => {
      if (c.emailKey) coachByKey.set(c.emailKey, c);
      if (c.email) coachByEmail.set(c.email.trim().toLowerCase(), c);
    });

    const publicCardByRegId = new Map<string, EventAttendeeCard>();
    eventAttendeeCards.forEach((card) => {
      const regId = card.registrationId || card.id;
      if (regId) publicCardByRegId.set(regId, card);
    });

    const seenRegIdsByEvent = new Map<string, Set<string>>();
    const sourceRegistrations =
      isCoach && registrationsLoaded ? registrations : myRegistrations;

    sourceRegistrations.forEach((reg) => {
      if (reg.status !== 'confirmed' || !reg.eventId) return;
      const emailLower = (reg.email || '').trim().toLowerCase();
      const matchedMember =
        memberProfileByKey.get(reg.emailKey) ??
        memberProfileByEmail.get(emailLower);
      const matchedCoach =
        coachByKey.get(reg.emailKey) ?? coachByEmail.get(emailLower);
      const publicCard = publicCardByRegId.get(reg.id);

      const profileName = matchedMember
        ? `${matchedMember.firstName ?? ''} ${matchedMember.lastName ?? ''}`.trim()
        : '';
      const regName = `${reg.firstName ?? ''} ${reg.lastName ?? ''}`.trim();
      const name =
        profileName ||
        regName ||
        matchedCoach?.displayName?.trim() ||
        publicCard?.initials ||
        'Inscrit';

      const memberPhoto =
        typeof matchedMember?.photoUrl === 'string'
          ? matchedMember.photoUrl.trim()
          : '';
      const coachPhoto =
        typeof matchedCoach?.photoUrl === 'string'
          ? matchedCoach.photoUrl.trim()
          : '';
      const cardPhoto =
        typeof publicCard?.photoUrl === 'string'
          ? publicCard.photoUrl.trim()
          : '';

      const photoUrl = matchedMember
        ? memberPhoto
        : coachPhoto || cardPhoto || '';

      const list = map.get(reg.eventId) ?? [];
      list.push({
        id: reg.id,
        name,
        photoUrl: photoUrl || undefined,
      });
      map.set(reg.eventId, list);

      const seen = seenRegIdsByEvent.get(reg.eventId) ?? new Set<string>();
      seen.add(reg.id);
      seenRegIdsByEvent.set(reg.eventId, seen);
    });

    if (!(isCoach && registrationsLoaded)) {
      eventAttendeeCards.forEach((card) => {
        if (card.status !== 'confirmed' || !card.eventId) return;
        const regId = card.registrationId || card.id;
        const seen = seenRegIdsByEvent.get(card.eventId);
        if (seen?.has(regId)) return;

        const cardPhoto =
          typeof card.photoUrl === 'string' ? card.photoUrl.trim() : '';
        const list = map.get(card.eventId) ?? [];
        list.push({
          id: regId,
          name: card.initials || 'AD',
          photoUrl: cardPhoto || undefined,
        });
        map.set(card.eventId, list);
      });
    }

    map.forEach((list, eventId) => {
      list.sort((a, b) => {
        const aHasPhoto = a.photoUrl ? 1 : 0;
        const bHasPhoto = b.photoUrl ? 1 : 0;
        return bHasPhoto - aHasPhoto;
      });
      map.set(eventId, list);
    });

    return map;
  }, [
    isCoach,
    registrationsLoaded,
    registrations,
    myRegistrations,
    memberProfiles,
    myMemberProfile,
    coachAdmins,
    eventAttendeeCards,
  ]);

  const visibleReviews = useMemo(() => {
    const eventsById = new Map(events.map((ev) => [ev.id, ev]));
    return publishedReviews.filter((rev) => {
      const matchedEvent = eventsById.get(rev.eventId);
      if (!matchedEvent) {
        return (
          isPermanentStartAt(rev.eventStartAt) ||
          rev.eventStartAt.toMillis() <= nowMs
        );
      }
      if (matchedEvent.status === 'cancelled') {
        return false;
      }
      if (isPermanentGeneralEvent(matchedEvent)) {
        return true;
      }
      const endMs = getEventEndMs(matchedEvent);
      return nowMs >= endMs;
    });
  }, [publishedReviews, events, nowMs]);

  const reviewsByEventId = useMemo(() => {
    const map = new Map<string, EventReview[]>();
    visibleReviews.forEach((rev) => {
      const list = map.get(rev.eventId) ?? [];
      list.push(rev);
      map.set(rev.eventId, list);
    });
    return map;
  }, [visibleReviews]);

  const ratingSummaryByEventId = useMemo(() => {
    const map = new Map<string, EventRatingSummary>();
    reviewsByEventId.forEach((list, eventId) => {
      if (list.length === 0) return;
      const sum = list.reduce((acc, r) => acc + r.rating, 0);
      map.set(eventId, {
        count: list.length,
        averageRating: sum / list.length,
      });
    });
    return map;
  }, [reviewsByEventId]);

  const reviewsByRegId = useMemo(() => {
    const map = new Map<string, EventReview>();
    visibleReviews.forEach((rev) => {
      if (rev.registrationId) {
        map.set(rev.registrationId, rev);
      }
    });
    return map;
  }, [visibleReviews]);

  const reviewedRegIds = useMemo(
    () => new Set(reviewsByRegId.keys()),
    [reviewsByRegId]
  );

  const myStatsRegistrations = useMemo(
    () =>
      mergeRegistrationsWithArchivedStats(myRegistrations, memberSchedules, {
        events: activeEvents,
        memberNotifications,
      }),
    [myRegistrations, memberSchedules, activeEvents, memberNotifications]
  );

  const handleValidateSessionWithBadgeNotice = async (
    reg: Registration,
    showFloatingToast: boolean
  ) => {
    const beforeSummary = computeMemberBadges({
      registrations: myStatsRegistrations,
      events: activeEvents,
      disciplines: disciplineCatalog,
      memberEmail: user?.email,
      reviewsByRegId,
      nowMs,
    });
    await validateMemberSession(reg);
    const afterRegs = myStatsRegistrations.map((item) =>
      item.id === reg.id ? { ...item, attended: true } : item
    );
    const afterSummary = computeMemberBadges({
      registrations: afterRegs,
      events: activeEvents,
      disciplines: disciplineCatalog,
      memberEmail: user?.email,
      reviewsByRegId,
      nowMs,
    });
    const newlyUnlocked = getNewlyUnlockedBadges(beforeSummary, afterSummary);
    if (newlyUnlocked.length > 0 && showFloatingToast) {
      setBadgeToast({ badges: newlyUnlocked });
      setPortalHighlightedBadgeIds(newlyUnlocked.map((b) => b.id));
    }
  };

  const handleAuthenticatedUser = async (
    signedInUser: User,
    target: 'member' | 'coach',
    messageEventAfterAuth?: SportEvent | null
  ) => {
    setAuthError(null);
    if (!signedInUser.email) {
      return;
    }
    const res = await resolveCoachSession(signedInUser);
    setIsCoach(res.isCoach);
    setCoachStatus(res.status);
    setCoachRole(res.role);
    if (!res.isCoach && ensuredMemberUidRef.current !== signedInUser.uid) {
      ensuredMemberUidRef.current = signedInUser.uid;
      void ensureMyMemberProfile(signedInUser, true);
    }
    if (res.isCoach) {
      setCoachGateIntent(false);
      setMemberAuthReturnToCalendar(false);
      setBookingMessageAuthStep(false);
      if (
        target === 'coach' &&
        (activeSection === 'calendar' || activeSection === 'sessions')
      ) {
        setActiveSection('manage');
      }
    } else if (target === 'member') {
      setCoachGateIntent(false);
      if (messageEventAfterAuth) {
        openMessageCoachForEvent(messageEventAfterAuth, signedInUser);
        setMemberAuthReturnToCalendar(false);
        return;
      }
      if (
        activeSection === 'manage' ||
        activeSection === 'members' ||
        activeSection === 'coaches' ||
        (memberAuthReturnToCalendar && activeSection === 'member-profile')
      ) {
        setActiveSection('calendar');
      }
      setMemberAuthReturnToCalendar(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOutRef.current) return;
    signingOutRef.current = true;
    setIsSigningOut(true);
    try {
      await signOut(auth);
      setSignOutConfirmOpen(false);
      setCoachProfileModalOpen(false);
      setPasswordModalOpen(false);
      setUser(null);
      setIsCoach(false);
      setCoachGateIntent(false);
      setMemberAuthReturnToCalendar(false);
      setCoachStatus('none');
      setCoachRole(null);
      setMyAccessRequest(null);
      setMyMemberProfile(null);
      setMemberMyRegistrations([]);
      setRegistrations([]);
      setRegistrationsLoaded(false);
      setMemberProfiles([]);
      setCoachAdmins([]);
      setCoachRequests([]);
      setCoachInvites([]);
      setCoachNotifications([]);
      setNotificationsPanelOpen(false);
      setMemberNotifications([]);
      setMemberNotificationsLoaded(false);
      setMemberNotificationsPanelOpen(false);
      setLocalProgramNotifAcks(new Map());
      setSelectedEventForBooking(null);
      setBookingMessageAuthStep(false);
      setEventFormState({ open: false });
      setRosterEventId(null);
      setRosterInitialTab('roster');
      setPendingReviewRegId(null);
      setBadgeToast(null);
      setPortalBadgesExpandNonce(0);
      setPortalHighlightedBadgeIds([]);
      setCoachDirectory([]);
      setConversations([]);
      setMemberSchedules([]);
      setTrainingPrograms([]);
      setExercises([]);
      setCoachExercisesActivated(false);
      setCoachInvitesActivated(false);
      setCoachPlanningActivated(false);
      ensuredMemberUidRef.current = null;
      lastAttendeeSyncSigRef.current = '';
      lastCoachDirSyncSigRef.current = '';
      setManageTab('events');
      setSessionsDisplayModeRequest({ mode: 'list', nonce: 0 });
      setPendingMessageTarget(null);
      setPendingMemberTrackingKey(null);
      setAuthError(null);
      autoDeleteAttemptedRef.current.clear();
      endedNotifyAttemptedRef.current.clear();
      memberNotifAttemptedRef.current.clear();
      syncedEventCountsRef.current.clear();
      backfillDoneRef.current = null;
      setSignOutNonce((prev) => prev + 1);
      setCoachProfileExpandPricing(false);
      setOpenMemberProfileNonce(0);
      setActiveSection('calendar');
      await clearAppCache({
        unregisterServiceWorkers: true,
        clearSessionStorage: true,
        clearTransientLocalStorage: true,
        reloadIfOnline: true,
      });
    } finally {
      signingOutRef.current = false;
      setIsSigningOut(false);
    }
  };

  const currentBookingEvent = useMemo(() => {
    if (!selectedEventForBooking) return null;
    return (
      reconciledEvents.find((e) => e.id === selectedEventForBooking.id) ??
      selectedEventForBooking
    );
  }, [reconciledEvents, selectedEventForBooking]);

  const handleCloseBookingModal = () => {
    setSelectedEventForBooking(null);
    setBookingMessageAuthStep(false);
    setBookingFocusReviews(false);
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('event')) {
        url.searchParams.delete('event');
        window.history.replaceState({}, '', url.toString());
      }
    } catch {
      // Ignore history access errors
    }
  };

  const openMessageCoachForEvent = (ev: SportEvent, overrideUser?: User) => {
    const activeAuthUser = overrideUser ?? user;
    if (!activeAuthUser?.email) return;
    const targetCoachUid = ev.coachUids?.[0] || ev.createdBy;
    if (!targetCoachUid) return;
    const dirEntry = coachDirectoryByUid.get(targetCoachUid);
    const fallbackCoachName =
      dirEntry?.displayName ||
      ev.coachNames?.[0] ||
      ev.coachName?.split(',')[0]?.trim() ||
      'Coach GetFitNow';
    const resolvedMemberName = overrideUser
      ? overrideUser.displayName?.trim() ||
        activeAuthUser.email.split('@')[0] ||
        'Adhérent'
      : memberDisplayName;
    setPendingMessageTarget({
      coachUid: targetCoachUid,
      coachName: fallbackCoachName,
      coachPhotoUrl: dirEntry?.photoUrl,
      memberEmail: activeAuthUser.email,
      memberName: resolvedMemberName,
      memberPhotoUrl: overrideUser ? undefined : myMemberProfile?.photoUrl,
      contextEventId: ev.id,
      contextEventTitle: ev.title,
    });
    handleCloseBookingModal();
    setActiveSection('messages');
  };

  const isCurrentBookingEventActive = useMemo(() => {
    if (!currentBookingEvent) return false;
    return activeEventIds.has(currentBookingEvent.id);
  }, [currentBookingEvent, activeEventIds]);

  const existingMemberBookingRegistration = useMemo(() => {
    if (!currentBookingEvent || !isVerifiedUser || !user?.email) return null;
    const userEmailLower = user.email.trim().toLowerCase();
    return (
      myRegistrations.find(
        (r) =>
          r.eventId === currentBookingEvent.id &&
          r.status === 'confirmed' &&
          r.email.trim().toLowerCase() === userEmailLower
      ) ?? null
    );
  }, [currentBookingEvent, isVerifiedUser, user, myRegistrations]);

  const eligibleReviewRegistrationForBooking = useMemo(() => {
    if (
      !currentBookingEvent ||
      !isVerifiedUser ||
      !user?.email ||
      currentBookingEvent.status === 'cancelled' ||
      isPermanentGeneralEvent(currentBookingEvent)
    ) {
      return null;
    }
    const userEmailLower = user.email.trim().toLowerCase();
    return (
      myRegistrations.find(
        (r) =>
          r.eventId === currentBookingEvent.id &&
          r.status === 'confirmed' &&
          r.attended === true &&
          r.email.trim().toLowerCase() === userEmailLower &&
          getRegistrationEndMs(r, currentBookingEvent) <= nowMs
      ) ?? null
    );
  }, [currentBookingEvent, isVerifiedUser, user, myRegistrations, nowMs]);

  const invitedGuestRegistrationsForBooking = useMemo(() => {
    if (!currentBookingEvent || !isVerifiedUser || !user?.email) return [];
    const userEmailLower = user.email.trim().toLowerCase();
    return myRegistrations.filter(
      (r) =>
        r.eventId === currentBookingEvent.id &&
        r.status === 'confirmed' &&
        Boolean(r.isGuest) &&
        (r.invitedByEmail ?? '').trim().toLowerCase() === userEmailLower
    );
  }, [currentBookingEvent, isVerifiedUser, user, myRegistrations]);

  const currentRosterEvent = useMemo(() => {
    if (!rosterEventId) return null;
    return activeEvents.find((e) => e.id === rosterEventId) ?? null;
  }, [activeEvents, rosterEventId]);

  const coachDisplayName =
    myAdminProfile?.displayName || user?.displayName || 'David Frosio';

  const [selfEmailKey, setSelfEmailKey] = useState('');
  useEffect(() => {
    let cancelled = false;
    const cleanEmail = user?.email?.trim().toLowerCase() ?? '';
    if (!cleanEmail) {
      setSelfEmailKey('');
      return;
    }
    void hashEmailKey(cleanEmail).then((key) => {
      if (!cancelled) setSelfEmailKey(key);
    });
    return () => {
      cancelled = true;
    };
  }, [user?.email]);

  const userEmailLower = (user?.email ?? '').trim().toLowerCase();

  const selfMemberScheduleSessions = useMemo(() => {
    if (!isCoach || !userEmailLower) return effectiveMemberSchedules;
    return effectiveMemberSchedules.filter(
      (s) => s.memberEmail.trim().toLowerCase() === userEmailLower
    );
  }, [isCoach, effectiveMemberSchedules, userEmailLower]);

  const selfTrainingPrograms = useMemo(() => {
    if (!isCoach || !userEmailLower) return effectiveTrainingPrograms;
    return effectiveTrainingPrograms.filter(
      (p) => p.memberEmail.trim().toLowerCase() === userEmailLower
    );
  }, [isCoach, effectiveTrainingPrograms, userEmailLower]);

  const coachPersonalMemberProfile = useMemo<MemberProfile | null>(() => {
    if (!isCoach || !user?.email) return myMemberProfile;
    const matched = memberProfiles.find(
      (p) =>
        (selfEmailKey && p.emailKey === selfEmailKey) ||
        p.email.trim().toLowerCase() === userEmailLower
    );
    if (matched) return matched;
    const parts = coachDisplayName.trim().split(/\s+/).filter(Boolean);
    const firstName = parts[0] || user.email.split('@')[0] || 'Coach';
    const lastName = parts.slice(1).join(' ');
    return {
      id: selfEmailKey || user.uid,
      emailKey: selfEmailKey || user.uid,
      email: user.email,
      firstName,
      lastName,
      phone: '',
      goal: '',
      photoUrl: myAdminProfile?.photoUrl || '',
      notes: '',
      followUpStatus: 'active',
      referentCoachUid: user.uid,
      referentCoachName: coachDisplayName,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  }, [
    isCoach,
    user?.email,
    user?.uid,
    myMemberProfile,
    memberProfiles,
    selfEmailKey,
    userEmailLower,
    coachDisplayName,
    myAdminProfile?.photoUrl,
  ]);

  // Attach any unassigned / legacy member docs to primary administrator David Frosio
  useEffect(() => {
    if (
      authLoading ||
      !isCoach ||
      !isPrimaryBootstrapped ||
      !user?.uid ||
      backfillDoneRef.current === user.uid ||
      isFirestoreQuotaPaused()
    ) {
      return;
    }
    if (!memberProfiles.some((m) => !m.referentCoachUid)) {
      return;
    }
    backfillDoneRef.current = user.uid;
    void backfillUnassignedMembersToPrimaryCoach({
      primaryUid: user.uid,
      primaryName: coachDisplayName,
      members: memberProfiles,
    });
  }, [
    authLoading,
    isCoach,
    isPrimaryBootstrapped,
    user?.uid,
    coachDisplayName,
    memberProfiles,
  ]);

  const managedMemberProfiles = useMemo(() => {
    if (!isCoach || !user?.uid) return [];
    return isPrimaryBootstrapped
      ? memberProfiles.filter(
          (p) => !p.referentCoachUid || p.referentCoachUid === user.uid
        )
      : memberProfiles.filter((p) => p.referentCoachUid === user.uid);
  }, [isCoach, isPrimaryBootstrapped, user?.uid, memberProfiles]);

  const todayDateKey = useMemo(() => {
    const d = new Date(nowMs);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, [nowMs]);

  useEffect(() => {
    if (
      authLoading ||
      !isVerifiedUser ||
      !isCoach ||
      !user?.uid ||
      !memberProfilesLoaded ||
      !coachNotificationsLoaded ||
      isFirestoreQuotaPaused()
    ) {
      return;
    }
    const birthdaySyncKey = `${user.uid}:${todayDateKey}:${managedMemberProfiles.length}`;
    if (lastBirthdaySyncKeyRef.current === birthdaySyncKey) {
      return;
    }
    lastBirthdaySyncKeyRef.current = birthdaySyncKey;
    void syncCoachMemberBirthdayNotificationsBestEffort({
      coachUid: user.uid,
      coachEmail: user.email || '',
      members: managedMemberProfiles,
      existingNotifications: coachNotificationsRef.current,
      referenceDate: new Date(nowMs),
    });
  }, [
    authLoading,
    isVerifiedUser,
    isCoach,
    user?.uid,
    user?.email,
    memberProfilesLoaded,
    coachNotificationsLoaded,
    managedMemberProfiles,
    todayDateKey,
  ]);

  const programMemberCandidates = useMemo<ProgramMemberCandidate[]>(() => {
    const coachEmails = new Set<string>([
      BOOTSTRAPPED_COACH_EMAIL.trim().toLowerCase(),
    ]);
    const coachEmailKeys = new Set<string>();
    if (isCoach && user?.email?.trim()) {
      coachEmails.add(user.email.trim().toLowerCase());
    }
    coachAdmins.forEach((a) => {
      if (a.email?.trim()) coachEmails.add(a.email.trim().toLowerCase());
      if (a.emailKey?.trim()) coachEmailKeys.add(a.emailKey.trim());
    });

    const reassignedKeys = new Set<string>();
    const reassignedEmails = new Set<string>();
    memberProfiles.forEach((p) => {
      if (p.referentCoachUid && p.referentCoachUid !== user?.uid) {
        if (p.emailKey) reassignedKeys.add(p.emailKey);
        if (p.email?.trim()) reassignedEmails.add(p.email.trim().toLowerCase());
      }
    });

    const byEmail = new Map<string, ProgramMemberCandidate>();
    managedMemberProfiles.forEach((profile) => {
      const email = (profile.email || '').trim();
      const emailLower = email.toLowerCase();
      const emailKey = (profile.emailKey || profile.id || emailLower).trim();
      if (
        !email ||
        !emailLower ||
        coachEmails.has(emailLower) ||
        (emailKey && coachEmailKeys.has(emailKey))
      ) {
        return;
      }
      const fullName = `${profile.firstName} ${profile.lastName}`.trim() || email;
      byEmail.set(emailLower, {
        email,
        emailKey: emailKey || emailLower,
        name: fullName,
        goal: profile.goal || '',
        fitnessLevel: profile.fitnessLevel || '',
      });
    });

    if (isPrimaryBootstrapped) {
      registrations.forEach((reg) => {
        if (reg.status !== 'confirmed' || reg.isGuest) return;
        const email = (reg.email || '').trim();
        const emailLower = email.toLowerCase();
        const emailKey = (reg.emailKey || emailLower).trim();
        if (
          !email ||
          !emailLower ||
          byEmail.has(emailLower) ||
          coachEmails.has(emailLower) ||
          (emailKey && coachEmailKeys.has(emailKey)) ||
          (emailKey && reassignedKeys.has(emailKey)) ||
          reassignedEmails.has(emailLower)
        ) {
          return;
        }
        const fullName = `${reg.firstName} ${reg.lastName}`.trim() || email;
        byEmail.set(emailLower, {
          email,
          emailKey: emailKey || emailLower,
          name: fullName,
        });
      });
    }
    const sortedMembers = Array.from(byEmail.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'fr')
    );

    if (isCoach && user?.email?.trim()) {
      const selfEmail = user.email.trim();
      const selfLower = selfEmail.toLowerCase();
      const existingSelfProfile = memberProfiles.find(
        (p) =>
          (selfEmailKey && p.emailKey === selfEmailKey) ||
          p.email.trim().toLowerCase() === selfLower
      );
      const selfCandidate: ProgramMemberCandidate = {
        email: selfEmail,
        emailKey: existingSelfProfile?.emailKey || selfEmailKey || selfLower,
        name: `${coachDisplayName} (Moi · Coach)`,
        goal: existingSelfProfile?.goal || '',
        fitnessLevel: existingSelfProfile?.fitnessLevel || '',
        isSelf: true,
      };
      return [selfCandidate, ...sortedMembers];
    }

    return sortedMembers;
  }, [
    managedMemberProfiles,
    memberProfiles,
    registrations,
    coachAdmins,
    isCoach,
    isPrimaryBootstrapped,
    user?.uid,
    user?.email,
    selfEmailKey,
    coachDisplayName,
  ]);

  const memberDisplayName = myMemberProfile
    ? `${myMemberProfile.firstName} ${myMemberProfile.lastName}`.trim()
    : user?.displayName || user?.email || 'Mon profil';

  const signOutFirstName = (() => {
    if (isCoach) {
      const rawCoachName = (
        myAdminProfile?.displayName ||
        user?.displayName ||
        coachDisplayName ||
        ''
      ).trim();
      if (!rawCoachName || rawCoachName.includes('@')) return '';
      return rawCoachName.split(/\s+/)[0] || '';
    }
    const memberFirst = myMemberProfile?.firstName?.trim();
    if (memberFirst) return memberFirst;
    const fallbackName = (user?.displayName || '').trim();
    if (!fallbackName || fallbackName.includes('@')) return '';
    return fallbackName.split(/\s+/)[0] || '';
  })();

  const isCoachRoute =
    activeSection === 'manage' ||
    activeSection === 'members' ||
    activeSection === 'coaches';

  useEffect(() => {
    if (!authLoading && isVerifiedUser) {
      if (!isCoach && !coachGateIntent && isCoachRoute) {
        setActiveSection('calendar');
      }
    }
  }, [
    authLoading,
    isVerifiedUser,
    isCoach,
    coachGateIntent,
    isCoachRoute,
    activeSection,
  ]);

  const appShell = (
    <div className="flex min-h-screen flex-col bg-[#F2F5F5] pb-[calc(104px+env(safe-area-inset-bottom))] text-[#14181A] transition-colors duration-150 dark:bg-[#1E2225] dark:text-[#F2F5F5] md:pb-0">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 dark:bg-amber-950/80 dark:border-amber-800 dark:text-amber-200 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800 dark:text-amber-100 dark:hover:text-white"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <TopBar
        theme={theme}
        resolvedTheme={resolvedTheme}
        solarScheduleLabel={solarScheduleLabel}
        onSelectTheme={(next) => setTheme(next)}
        calendarViewMode={calendarViewMode}
        onSelectCalendarViewMode={setCalendarViewMode}
        activeSection={activeSection}
        onNavigate={(section) => {
          if (
            isVerifiedUser &&
            !isCoach &&
            (section === 'manage' ||
              section === 'members' ||
              section === 'coaches')
          ) {
            return;
          }
          if (
            section === 'calendar' ||
            section === 'sessions' ||
            section === 'member-profile'
          ) {
            setCoachGateIntent(false);
          }
          if (section === 'sessions' && activeSection !== 'sessions') {
            setSessionsDisplayModeRequest((prev) => ({
              mode: 'list',
              nonce: prev.nonce,
            }));
          }
          setMemberAuthReturnToCalendar(false);
          setActiveSection(section);
        }}
        isSignedIn={isVerifiedUser}
        isCoach={isCoach}
        userDisplayName={isCoach ? coachDisplayName : memberDisplayName}
        userPhotoUrl={
          isCoach ? myAdminProfile?.photoUrl : myMemberProfile?.photoUrl
        }
        pendingCoachRequestsCount={pendingCoachRequestsCount}
        unreadCoachNotificationsCount={unreadCoachNotificationsCount}
        unreadMemberNotificationsCount={unreadMemberNotificationsCount}
        unreadMessagesCount={unreadMessagesCount}
        memberTrackingBadgeCount={
          endedUnvalidatedRegistrationsCount + unreadProgramNotificationsCount
        }
        notificationsOpen={
          isCoach ? notificationsPanelOpen : memberNotificationsPanelOpen
        }
        onToggleNotifications={() => {
          if (isCoach) {
            setNotificationsPanelOpen((prev) => !prev);
          } else {
            setMemberNotificationsPanelOpen((prev) => !prev);
          }
        }}
        onMemberSignIn={() => {
          setCoachGateIntent(false);
          setMemberAuthReturnToCalendar(true);
          setActiveSection('member-profile');
          setAuthError(null);
          window.setTimeout(() => {
            document.getElementById('member-auth-email')?.focus();
          }, 50);
        }}
        onCoachLogin={() => {
          setCoachGateIntent(true);
          setMemberAuthReturnToCalendar(false);
          setActiveSection('manage');
          setAuthError(null);
          window.setTimeout(() => {
            document.getElementById('coach-auth-email')?.focus();
          }, 50);
        }}
        onCreateEvent={() => {
          if (!isCoach) return;
          setEventFormState({ open: true, initialDate: null, editingEvent: null });
        }}
        onOpenProfile={() => {
          if (!isVerifiedUser) return;
          setCoachGateIntent(false);
          setMemberAuthReturnToCalendar(false);
          if (isCoach) {
            setCoachProfileExpandPricing(false);
            setCoachProfileModalOpen(true);
          } else {
            setOpenMemberProfileNonce((n) => n + 1);
            setActiveSection('member-profile');
          }
        }}
        onOpenPersonalTracking={
          isVerifiedUser && isCoach
            ? () => {
                setCoachGateIntent(false);
                setMemberAuthReturnToCalendar(false);
                setActiveSection('member-profile');
              }
            : undefined
        }
        onOpenPasswordSettings={() => {
          if (!isVerifiedUser) return;
          setPasswordModalOpen(true);
        }}
        onSignOut={() => setSignOutConfirmOpen(true)}
        splashEnabled={splashEnabled}
        onToggleSplashEnabled={() => {
          setSplashEnabled((prev) => {
            const next = !prev;
            try {
              window.localStorage.setItem(
                SPLASH_ENABLED_STORAGE_KEY,
                next ? 'true' : 'false'
              );
            } catch {
              // Ignore storage access errors
            }
            return next;
          });
        }}
      />

      <main className="flex-1">
        {!user && isCoachRoute ? (
          <CoachAuthGate
            key={`coach-gate-${signOutNonce}`}
            user={user}
            authLoading={authLoading}
            isCoach={isCoach}
            coachStatus={coachStatus}
            myAccessRequest={myAccessRequest}
            authError={authError}
            onEmailAuthSuccess={(u) => void handleAuthenticatedUser(u, 'coach')}
            onSignOut={() => void handleSignOut()}
            onBackToCalendar={() => {
              setAuthError(null);
              setCoachGateIntent(false);
              setActiveSection('calendar');
            }}
          />
        ) : !user &&
          (activeSection === 'member-profile' || activeSection === 'messages') ? (
          <MemberAuthGate
            key={`member-gate-${signOutNonce}`}
            authLoading={authLoading}
            authError={authError}
            onEmailAuthSuccess={(u) => void handleAuthenticatedUser(u, 'member')}
            onCoachAccess={() => {
              setAuthError(null);
              setMemberAuthReturnToCalendar(false);
              setCoachGateIntent(true);
              setActiveSection('manage');
            }}
            onBackToCalendar={() => {
              setAuthError(null);
              setMemberAuthReturnToCalendar(false);
              setActiveSection('calendar');
            }}
          />
        ) : (
          <>
            {isVerifiedUser && isCoach && user && (
              <CoachNotificationsBar
                notifications={coachNotifications}
                events={activeEvents}
                panelOpen={notificationsPanelOpen}
                onClosePanel={() => setNotificationsPanelOpen(false)}
                onMarkRead={(id) => void markCoachNotificationRead(id)}
                onAcknowledgeNotification={async (notif) => {
                  const matchedEvent =
                    events.find((e) => e.id === notif.eventId) ?? null;
                  const cleanEmail = notif.memberEmail.trim().toLowerCase();
                  const matchedMember = memberProfiles.find(
                    (m) => m.email.trim().toLowerCase() === cleanEmail
                  );
                  return acknowledgeCoachRegistrationNotification({
                    notification: notif,
                    event: matchedEvent,
                    coachUid: user.uid,
                    coachEmail: user.email || '',
                    coachName: coachDisplayName,
                    coachPhotoUrl: myAdminProfile?.photoUrl,
                    memberPhotoUrl: matchedMember?.photoUrl,
                  });
                }}
                onMarkAllRead={() =>
                  void markAllCoachNotificationsRead(coachNotifications)
                }
                onDelete={(id) => {
                  if (id.startsWith('bday_') && user?.uid) {
                    rememberBirthdayNotifId(user.uid, id, todayDateKey);
                  }
                  void deleteCoachNotification(id);
                }}
                onOpenEventRoster={(eventId) => {
                  setNotificationsPanelOpen(false);
                  setRosterInitialTab('roster');
                  setRosterEventId(eventId);
                }}
                onOpenMemberProfile={(notif) => {
                  void (async () => {
                    const cleanEmail = notif.memberEmail.trim().toLowerCase();
                    const matched = memberProfiles.find(
                      (m) => m.email.trim().toLowerCase() === cleanEmail
                    );
                    const key =
                      matched?.emailKey ||
                      (cleanEmail ? await hashEmailKey(cleanEmail) : '');
                    setNotificationsPanelOpen(false);
                    if (key) {
                      setPendingMemberTrackingKey(key);
                    }
                    setActiveSection('members');
                  })();
                }}
                onOpenMemberConversation={(notif) => {
                  void (async () => {
                    const cleanEmail = notif.memberEmail.trim().toLowerCase();
                    const matched = memberProfiles.find(
                      (m) => m.email.trim().toLowerCase() === cleanEmail
                    );
                    const key =
                      matched?.emailKey ||
                      (cleanEmail ? await hashEmailKey(cleanEmail) : '');
                    setNotificationsPanelOpen(false);
                    if (cleanEmail && key) {
                      setPendingMessageTarget({
                        coachUid: user.uid,
                        coachName: coachDisplayName,
                        coachPhotoUrl: myAdminProfile?.photoUrl,
                        memberEmail: cleanEmail,
                        memberEmailKey: key,
                        memberName: notif.memberName || cleanEmail,
                        memberPhotoUrl: matched?.photoUrl,
                      });
                    }
                    setActiveSection('messages');
                  })();
                }}
              />
            )}

            {isVerifiedUser && !isCoach && !coachGateIntent && (
              <MemberNotificationsBar
                notifications={memberNotifications}
                programNotifications={programNotifications}
                coachAckNotifications={coachAckNotifications}
                reviewedRegIds={reviewedRegIds}
                nowMs={nowMs}
                panelOpen={memberNotificationsPanelOpen}
                onClosePanel={() => setMemberNotificationsPanelOpen(false)}
                onValidateSession={async (registrationId) => {
                  const reg = myRegistrations.find(
                    (r) => r.id === registrationId
                  );
                  if (!reg) {
                    throw new Error(
                      'Inscription introuvable pour cette séance.'
                    );
                  }
                  await handleValidateSessionWithBadgeNotice(
                    reg,
                    activeSection !== 'member-profile'
                  );
                }}
                onMarkRead={(id) => void markMemberNotificationRead(id)}
                onMarkCoachAckRead={(conversationId) => {
                  if (!user?.uid) return;
                  void markConversationAsRead({
                    conversationId,
                    isCoach: false,
                    currentUid: user.uid,
                  });
                }}
                onOpenCoachAckMessage={(ack) => {
                  setMemberNotificationsPanelOpen(false);
                  if (user?.uid) {
                    void markConversationAsRead({
                      conversationId: ack.conversationId,
                      isCoach: false,
                      currentUid: user.uid,
                    });
                  }
                  setPendingMessageTarget({
                    coachUid: ack.conversation.coachUid,
                    coachName: ack.conversation.coachName,
                    coachPhotoUrl: ack.conversation.coachPhotoUrl,
                    memberEmail: ack.conversation.memberEmail,
                    memberEmailKey: ack.conversation.memberEmailKey,
                    memberName: ack.conversation.memberName,
                    memberPhotoUrl: ack.conversation.memberPhotoUrl,
                  });
                  setActiveSection('messages');
                }}
                onMarkAllRead={() => {
                  void markAllMemberNotificationsRead(memberNotifications);
                  if (user?.uid && coachAckNotifications.length > 0) {
                    coachAckNotifications.forEach((ack) => {
                      void markConversationAsRead({
                        conversationId: ack.conversationId,
                        isCoach: false,
                        currentUid: user.uid,
                      });
                    });
                  }
                  if (user?.uid && user?.email && programNotifications.length > 0) {
                    const unreadIds = programNotifications
                      .filter((p) => !p.read)
                      .map((p) => p.id);
                    if (unreadIds.length > 0) {
                      setLocalProgramNotifAcks((prev) => {
                        const next = new Map(prev);
                        unreadIds.forEach((id) => next.set(id, 'read'));
                        try {
                          window.localStorage.setItem(
                            `gfn_program_notif_acks_${user.uid}`,
                            JSON.stringify(Object.fromEntries(next.entries()))
                          );
                        } catch {
                          // ignore storage quota errors
                        }
                        return next;
                      });
                      void acknowledgeAllMemberProgramNotifications({
                        notifications: programNotifications,
                        memberEmail: user.email,
                        memberName: memberDisplayName,
                        currentUserUid: user.uid,
                        memberSchedules,
                      }).catch(() => undefined);
                    }
                  }
                }}
                onDelete={(id) => void deleteMemberNotification(id)}
                onMarkProgramRead={(notifId) => {
                  if (!user?.uid || !user?.email) return;
                  setLocalProgramNotifAcks((prev) => {
                    const next = new Map(prev);
                    next.set(notifId, 'read');
                    try {
                      window.localStorage.setItem(
                        `gfn_program_notif_acks_${user.uid}`,
                        JSON.stringify(Object.fromEntries(next.entries()))
                      );
                    } catch {
                      // ignore storage quota errors
                    }
                    return next;
                  });
                  void acknowledgeMemberProgramNotification({
                    notifId,
                    status: 'read',
                    memberEmail: user.email,
                    memberName: memberDisplayName,
                    currentUserUid: user.uid,
                    memberSchedules,
                  }).catch(() => undefined);
                }}
                onDeleteProgramNotification={(notifId) => {
                  if (!user?.uid || !user?.email) return;
                  setLocalProgramNotifAcks((prev) => {
                    const next = new Map(prev);
                    next.set(notifId, 'dismissed');
                    try {
                      window.localStorage.setItem(
                        `gfn_program_notif_acks_${user.uid}`,
                        JSON.stringify(Object.fromEntries(next.entries()))
                      );
                    } catch {
                      // ignore storage quota errors
                    }
                    return next;
                  });
                  void acknowledgeMemberProgramNotification({
                    notifId,
                    status: 'dismissed',
                    memberEmail: user.email,
                    memberName: memberDisplayName,
                    currentUserUid: user.uid,
                    memberSchedules,
                  }).catch(() => undefined);
                }}
                onOpenProgramNotification={(pNotif) => {
                  setMemberNotificationsPanelOpen(false);
                  if (user?.uid && user?.email && !pNotif.read) {
                    setLocalProgramNotifAcks((prev) => {
                      const next = new Map(prev);
                      next.set(pNotif.id, 'read');
                      try {
                        window.localStorage.setItem(
                          `gfn_program_notif_acks_${user.uid}`,
                          JSON.stringify(Object.fromEntries(next.entries()))
                        );
                      } catch {
                        // ignore storage quota errors
                      }
                      return next;
                    });
                    void acknowledgeMemberProgramNotification({
                      notifId: pNotif.id,
                      status: 'read',
                      memberEmail: user.email,
                      memberName: memberDisplayName,
                      currentUserUid: user.uid,
                      memberSchedules,
                    }).catch(() => undefined);
                  }
                  setActiveSection('member-profile');
                  window.setTimeout(() => {
                    document
                      .getElementById('member-program-schedule-section')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 80);
                }}
                onOpenMyTracking={() => {
                  setMemberNotificationsPanelOpen(false);
                  setActiveSection('member-profile');
                }}
                onOpenReview={(registrationId) => {
                  setMemberNotificationsPanelOpen(false);
                  setPendingReviewRegId(registrationId);
                  setActiveSection('member-profile');
                }}
              />
            )}

            {activeSection === 'calendar' && (
              <CalendarView
                events={activeEvents}
                disciplines={disciplineCatalog}
                viewMode={calendarViewMode}
                onViewModeChange={setCalendarViewMode}
                nowMs={nowMs}
                isCoach={isCoach}
                isCoachAdmin={isCoachAdmin}
                registeredEventIds={registeredEventIds}
                attendeesByEventId={attendeesByEventId}
                onShareEvent={(ev) => setSharingEvent(ev)}
                ratingSummaryByEventId={ratingSummaryByEventId}
                loading={eventsLoading}
                onSelectEvent={(ev) => {
                  setBookingMessageAuthStep(false);
                  setSelectedEventForBooking(ev);
                }}
                onCreateEventForDate={(date) => {
                  if (!isCoach) return;
                  setEventFormState({
                    open: true,
                    initialDate: date,
                    editingEvent: null,
                    duplicatingEvent: null,
                  });
                }}
                onMessageCoach={
                  !isCoach
                    ? (ev) => {
                        if (isVerifiedUser && user?.email) {
                          openMessageCoachForEvent(ev);
                        } else {
                          setBookingMessageAuthStep(true);
                          setSelectedEventForBooking(ev);
                        }
                      }
                    : undefined
                }
              />
            )}

            {activeSection === 'sessions' && (
              <SessionsListView
                events={activeEvents}
                disciplines={disciplineCatalog}
                libraryExercises={exercises}
                nowMs={nowMs}
                isCoach={isCoach}
                isCoachAdmin={isCoachAdmin}
                registeredEventIds={registeredEventIds}
                paidEventIds={paidEventIds}
                onShareEvent={(ev) => setSharingEvent(ev)}
                ratingSummaryByEventId={ratingSummaryByEventId}
                loading={eventsLoading}
                hasMapsApiKey={hasMapsApiKey}
                initialDisplayMode={sessionsDisplayModeRequest.mode}
                displayModeNonce={sessionsDisplayModeRequest.nonce}
                onSelectEvent={(ev) => {
                  setBookingMessageAuthStep(false);
                  setBookingFocusReviews(false);
                  setSelectedEventForBooking(ev);
                }}
                onOpenEventReviews={(ev) => {
                  setBookingMessageAuthStep(false);
                  setBookingFocusReviews(true);
                  setSelectedEventForBooking(ev);
                }}
                onMessageCoach={
                  !isCoach
                    ? (ev) => {
                        if (isVerifiedUser && user?.email) {
                          openMessageCoachForEvent(ev);
                        } else {
                          setBookingMessageAuthStep(true);
                          setSelectedEventForBooking(ev);
                        }
                      }
                    : undefined
                }
              />
            )}

            {activeSection === 'member-profile' && user && (
              <MemberPortalView
                user={user}
                memberProfile={isCoach ? coachPersonalMemberProfile : myMemberProfile}
                registrations={myRegistrations}
                events={activeEvents}
                disciplines={disciplineCatalog}
                nowMs={nowMs}
                onShareEvent={(ev) => setSharingEvent(ev)}
                reviewsByRegId={reviewsByRegId}
                ratingSummaryByEventId={ratingSummaryByEventId}
                initialReviewRegId={pendingReviewRegId}
                onClearInitialReviewRegId={() => setPendingReviewRegId(null)}
                initialBadgesExpandNonce={portalBadgesExpandNonce}
                initialHighlightedBadgeIds={portalHighlightedBadgeIds}
                onValidateSession={
                  isVerifiedUser ? (reg) => validateMemberSession(reg) : undefined
                }
                onCancelRegistration={
                  isVerifiedUser ? (reg) => cancelMyRegistration(reg) : undefined
                }
                onSelectEvent={(ev) => setSelectedEventForBooking(ev)}
                onExploreCalendar={() => setActiveSection('calendar')}
                onExploreNearby={openNearbyEvents}
                unreadMessagesCount={unreadMessagesCount}
                recentConversations={conversations}
                memberNotifications={memberNotifications}
                customScheduleSessions={selfMemberScheduleSessions}
                trainingPrograms={selfTrainingPrograms}
                coachDirectory={coachDirectory}
                onRequestCoachProgram={(coach) => {
                  if (coach && user.email) {
                    setPendingMessageTarget({
                      coachUid: coach.uid,
                      coachName: coach.displayName,
                      coachPhotoUrl: coach.photoUrl,
                      memberEmail: user.email,
                      memberName: memberDisplayName,
                      memberPhotoUrl: myMemberProfile?.photoUrl,
                    });
                  }
                  setActiveSection('messages');
                }}
                onOpenMessages={(conv) => {
                  if (conv) {
                    setPendingMessageTarget({
                      coachUid: conv.coachUid,
                      coachName: conv.coachName,
                      coachPhotoUrl: conv.coachPhotoUrl,
                      memberEmail: conv.memberEmail,
                      memberEmailKey: conv.memberEmailKey,
                      memberName: conv.memberName,
                      memberPhotoUrl: conv.memberPhotoUrl,
                    });
                  }
                  setActiveSection('messages');
                }}
                openProfileNonce={openMemberProfileNonce}
                onClearOpenProfileNonce={() => setOpenMemberProfileNonce(0)}
              />
            )}

            {activeSection === 'messages' && user && isVerifiedUser && (
              <MessagesView
                user={user}
                isCoach={isCoach}
                isPrimaryBootstrapped={isPrimaryBootstrapped}
                currentUserDisplayName={
                  isCoach ? coachDisplayName : memberDisplayName
                }
                currentUserPhotoUrl={
                  isCoach ? myAdminProfile?.photoUrl : myMemberProfile?.photoUrl
                }
                conversations={conversations}
                coachDirectory={coachDirectory}
                memberProfiles={isCoach ? managedMemberProfiles : memberProfiles}
                allMemberProfiles={memberProfiles}
                registrations={registrations}
                coachAdmins={coachAdmins}
                events={activeEvents}
                initialTarget={pendingMessageTarget}
                onConsumeInitialTarget={() => setPendingMessageTarget(null)}
                onOpenMemberProfile={
                  isCoach
                    ? (memberEmailKey) => {
                        setPendingMemberTrackingKey(memberEmailKey);
                        setActiveSection('members');
                      }
                    : undefined
                }
                onSelectEvent={(ev) => setSelectedEventForBooking(ev)}
              />
            )}

            {activeSection === 'manage' &&
              user &&
              (isCoach ? (
                <>
                  <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
                    <div
                      role="tablist"
                      aria-label="Sous-sections de gestion coach"
                      className="inline-flex flex-wrap items-center gap-1 rounded-[12px] border border-slate-200 bg-slate-100/90 p-1 dark:border-[#262626] dark:bg-[#1F1F1F]"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={manageTab === 'events'}
                        onClick={() => setManageTab('events')}
                        className={`inline-flex min-h-[38px] items-center gap-2 rounded-[8px] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                          manageTab === 'events'
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-[#161616] dark:text-[#E5E5E5]'
                            : 'text-slate-600 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5]'
                        }`}
                      >
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Événements &amp; Disciplines</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={manageTab === 'exercises'}
                        onClick={() => setManageTab('exercises')}
                        className={`inline-flex min-h-[38px] items-center gap-2 rounded-[8px] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                          manageTab === 'exercises'
                            ? 'bg-white text-slate-900 shadow-xs dark:bg-[#161616] dark:text-[#E5E5E5]'
                            : 'text-slate-600 hover:text-slate-900 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5]'
                        }`}
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Bibliothèque d’exercices &amp; Programmes</span>
                      </button>
                    </div>
                  </div>

                  {manageTab === 'events' ? (
                    <CoachEventsView
                      coachUid={user.uid}
                      coachEmail={user.email || ''}
                      coachName={coachDisplayName}
                      events={activeEvents}
                      registrations={registrations}
                      disciplines={disciplineCatalog}
                      nowMs={nowMs}
                      ratingSummaryByEventId={ratingSummaryByEventId}
                      isCoachAdmin={isCoachAdmin}
                      pendingCoachRequestsCount={pendingCoachRequestsCount}
                      onOpenCoachesAdmin={() => setActiveSection('coaches')}
                      onCreateEvent={() =>
                        setEventFormState({
                          open: true,
                          initialDate: null,
                          editingEvent: null,
                          duplicatingEvent: null,
                        })
                      }
                      onEditEvent={(ev) =>
                        setEventFormState({
                          open: true,
                          initialDate: null,
                          editingEvent: ev,
                          duplicatingEvent: null,
                        })
                      }
                      onDuplicateEvent={(ev) =>
                        setEventFormState({
                          open: true,
                          initialDate: null,
                          editingEvent: null,
                          duplicatingEvent: ev,
                        })
                      }
                      onOpenRoster={(ev, tab) => {
                        setRosterInitialTab(tab ?? 'roster');
                        setRosterEventId(ev.id);
                      }}
                      onShareEvent={(ev) => setSharingEvent(ev)}
                    />
                  ) : (
                    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
                      <ExerciseLibraryView
                        coachUid={user.uid}
                        coachName={coachDisplayName}
                        coachDirectory={coachDirectory}
                        isPrimaryCoach={isPrimaryBootstrapped}
                        disciplines={disciplineCatalog}
                        exercises={exercises}
                        memberCandidates={programMemberCandidates}
                        trainingPrograms={effectiveTrainingPrograms}
                        memberSchedules={effectiveMemberSchedules}
                        nowMs={nowMs}
                        onOpenCoachPricing={() => {
                          setCoachProfileExpandPricing(true);
                          setCoachProfileModalOpen(true);
                        }}
                        onOpenPersonalTracking={() => {
                          setCoachGateIntent(false);
                          setMemberAuthReturnToCalendar(false);
                          setActiveSection('member-profile');
                        }}
                      />
                    </section>
                  )}
                </>
              ) : coachGateIntent ? (
                <CoachAuthGate
                  key={`coach-gate-${signOutNonce}`}
                  user={user}
                  authLoading={authLoading}
                  isCoach={isCoach}
                  coachStatus={coachStatus}
                  myAccessRequest={myAccessRequest}
                  authError={authError}
                  onEmailAuthSuccess={(u) => void handleAuthenticatedUser(u, 'coach')}
                  onSignOut={() => void handleSignOut()}
                  onBackToCalendar={() => {
                    setCoachGateIntent(false);
                    setActiveSection('calendar');
                  }}
                />
              ) : null)}

            {activeSection === 'members' &&
              user &&
              (isCoach ? (
                <MembersTrackingView
                  coachEmail={user.email || ''}
                  currentCoachUid={user.uid}
                  currentCoachName={coachDisplayName}
                  isPrimaryBootstrapped={isPrimaryBootstrapped}
                  coachAdmins={coachAdmins}
                  coachDirectory={coachDirectory}
                  events={activeEvents}
                  registrations={registrations}
                  memberProfiles={managedMemberProfiles}
                  allMemberProfiles={memberProfiles}
                  memberSchedules={effectiveMemberSchedules}
                  trainingPrograms={effectiveTrainingPrograms}
                  disciplines={disciplineCatalog}
                  exercises={exercises}
                  nowMs={nowMs}
                  unreadMessagesByMemberKey={unreadMessagesByMemberKey}
                  initialSelectedMemberKey={pendingMemberTrackingKey}
                  onConsumeInitialSelectedMemberKey={() =>
                    setPendingMemberTrackingKey(null)
                  }
                  onMessageMember={(member: MemberAggregate) => {
                    if (!user?.uid || !member.email) return;
                    setPendingMessageTarget({
                      coachUid: user.uid,
                      coachName: coachDisplayName,
                      coachPhotoUrl: myAdminProfile?.photoUrl,
                      memberEmail: member.email,
                      memberEmailKey: member.emailKey,
                      memberName:
                        `${member.firstName} ${member.lastName}`.trim() ||
                        member.email,
                      memberPhotoUrl: member.profile?.photoUrl,
                    });
                    setActiveSection('messages');
                  }}
                  onOpenPersonalTracking={() => {
                    setCoachGateIntent(false);
                    setMemberAuthReturnToCalendar(false);
                    setActiveSection('member-profile');
                  }}
                  onSignOut={() => void handleSignOut()}
                />
              ) : coachGateIntent ? (
                <CoachAuthGate
                  key={`coach-gate-${signOutNonce}`}
                  user={user}
                  authLoading={authLoading}
                  isCoach={isCoach}
                  coachStatus={coachStatus}
                  myAccessRequest={myAccessRequest}
                  authError={authError}
                  onEmailAuthSuccess={(u) => void handleAuthenticatedUser(u, 'coach')}
                  onSignOut={() => void handleSignOut()}
                  onBackToCalendar={() => {
                    setCoachGateIntent(false);
                    setActiveSection('calendar');
                  }}
                />
              ) : null)}

            {activeSection === 'coaches' &&
              user &&
              (isCoach ? (
                <CoachesAdminView
                  currentAdminUser={user}
                  isCoachAdmin={isCoachAdmin}
                  admins={coachAdmins}
                  requests={coachRequests}
                  invites={coachInvites}
                  myRegistrations={myRegistrations}
                  events={activeEvents}
                  nowMs={nowMs}
                  onSelectEvent={(ev) => setSelectedEventForBooking(ev)}
                  onExploreCalendar={() => setActiveSection('calendar')}
                  onCancelRegistration={
                    isVerifiedUser ? (reg) => cancelMyRegistration(reg) : undefined
                  }
                />
              ) : coachGateIntent ? (
                <CoachAuthGate
                  key={`coach-gate-${signOutNonce}`}
                  user={user}
                  authLoading={authLoading}
                  isCoach={isCoach}
                  coachStatus={coachStatus}
                  myAccessRequest={myAccessRequest}
                  authError={authError}
                  onEmailAuthSuccess={(u) => void handleAuthenticatedUser(u, 'coach')}
                  onSignOut={() => void handleSignOut()}
                  onBackToCalendar={() => {
                    setCoachGateIntent(false);
                    setActiveSection('calendar');
                  }}
                />
              ) : null)}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 dark:border-[#262626]">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 dark:text-[#8E8E8E] sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandIcon size={24} />
            <p className="leading-snug">
              <span className="font-display font-semibold text-[#14181A] dark:text-[#F2F5F5]">
                GetFitNow
              </span>{' '}
              <span className="font-light text-[#546062] dark:text-[#F2F5F5]/65">
                events &amp; running
              </span>{' '}
              <span className="text-[#546062] dark:text-[#7E8A8F]">
                · © {new Date().getFullYear()}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveSection('calendar')}
              className="hover:text-slate-900 dark:hover:text-[#E5E5E5] cursor-pointer"
            >
              Calendrier
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('sessions')}
              className="hover:text-slate-900 dark:hover:text-[#E5E5E5] cursor-pointer"
            >
              Séances
            </button>
            {isVerifiedUser && (
              <button
                type="button"
                onClick={() => setActiveSection('messages')}
                className="hover:text-slate-900 dark:hover:text-[#E5E5E5] cursor-pointer"
              >
                Messagerie
              </button>
            )}
            {!isCoach && (
              <button
                type="button"
                onClick={() => {
                  setMemberAuthReturnToCalendar(false);
                  setActiveSection('member-profile');
                }}
                className="hover:text-slate-900 dark:hover:text-[#E5E5E5] cursor-pointer"
              >
                Mon profil
              </button>
            )}
            {isCoach ? (
              <button
                type="button"
                onClick={() => setActiveSection('manage')}
                className="hover:text-slate-900 dark:hover:text-[#E5E5E5] cursor-pointer"
              >
                Espace coach
              </button>
            ) : !isVerifiedUser ? (
              <button
                type="button"
                onClick={() => {
                  setCoachGateIntent(true);
                  setMemberAuthReturnToCalendar(false);
                  setActiveSection('manage');
                }}
                className="hover:text-slate-900 dark:hover:text-[#E5E5E5] cursor-pointer"
              >
                Espace coach
              </button>
            ) : null}
          </div>
        </div>
      </footer>

      {/* Booking / Detail Modal (public detail view; auth requested when registering) */}
      {currentBookingEvent && (
        <BookingModal
          key={`${currentBookingEvent.id}-${user?.uid ?? 'guest'}`}
          event={currentBookingEvent}
          disciplines={disciplineCatalog}
          libraryExercises={exercises}
          nowMs={nowMs}
          isSignedIn={isVerifiedUser}
          isCoach={isCoach}
          isCoachAdmin={isCoachAdmin}
          hasMapsApiKey={hasMapsApiKey}
          memberProfile={isCoach ? null : myMemberProfile}
          userEmail={user?.email}
          userDisplayName={myAdminProfile?.displayName || user?.displayName}
          authError={authError}
          existingRegistration={existingMemberBookingRegistration}
          invitedGuestRegistrations={invitedGuestRegistrationsForBooking}
          isEventActive={isCurrentBookingEventActive}
          currentUserUid={user?.uid ?? null}
          onShareEvent={(ev) => setSharingEvent(ev)}
          eventReviews={reviewsByEventId.get(currentBookingEvent.id) ?? []}
          ratingSummary={ratingSummaryByEventId.get(currentBookingEvent.id)}
          eligibleReviewRegistration={eligibleReviewRegistrationForBooking}
          onValidateSession={
            isVerifiedUser && !isCoach
              ? (reg) =>
                  handleValidateSessionWithBadgeNotice(
                    reg,
                    activeSection !== 'member-profile'
                  )
              : undefined
          }
          onCancelRegistration={
            isVerifiedUser ? (reg) => cancelMyRegistration(reg) : undefined
          }
          onMemberEmailAuthSuccess={(u, intent) =>
            void handleAuthenticatedUser(
              u,
              'member',
              intent === 'message' ? currentBookingEvent : null
            )
          }
          onClose={handleCloseBookingModal}
          onOpenCoachRoster={(ev) => {
            setSelectedEventForBooking(null);
            setRosterInitialTab('roster');
            setRosterEventId(ev.id);
          }}
          onOpenMemberTracking={
            isCoach
              ? undefined
              : () => {
                  setSelectedEventForBooking(null);
                  setActiveSection('member-profile');
                }
          }
          onOpenCoachRegistrations={
            isCoach
              ? () => {
                  setSelectedEventForBooking(null);
                  setActiveSection('coaches');
                }
              : undefined
          }
          onDuplicateEvent={(ev) => {
            setSelectedEventForBooking(null);
            setEventFormState({
              open: true,
              initialDate: null,
              editingEvent: null,
              duplicatingEvent: ev,
            });
          }}
          initialMessageAuthStep={bookingMessageAuthStep}
          initialFocusReviews={bookingFocusReviews}
          onMessageCoach={
            isVerifiedUser && !isCoach && user?.email
              ? (ev) => openMessageCoachForEvent(ev)
              : undefined
          }
        />
      )}

      {/* Coach Create / Edit / Duplicate Event Modal (strictly Coach-only) */}
      {eventFormState.open && isCoach && isVerifiedUser && user && (
        <EventFormModal
          coachUid={user.uid}
          defaultCoachName={coachDisplayName}
          coachAdmins={coachAdmins}
          disciplines={disciplineCatalog}
          libraryExercises={exercises}
          hasMapsApiKey={hasMapsApiKey}
          initialDate={eventFormState.initialDate}
          editingEvent={eventFormState.editingEvent}
          duplicatingEvent={eventFormState.duplicatingEvent}
          onClose={() => setEventFormState({ open: false })}
        />
      )}

      {/* Coach Roster & Attendance Drawer */}
      {currentRosterEvent && isCoach && isVerifiedUser && user && (
        <EventRosterDrawer
          event={currentRosterEvent}
          registrations={registrations}
          memberProfiles={memberProfiles}
          coachAdmins={coachAdmins}
          eventReviews={reviewsByEventId.get(currentRosterEvent.id) ?? []}
          ratingSummary={ratingSummaryByEventId.get(currentRosterEvent.id)}
          currentUserUid={user.uid}
          isCoachAdmin={isCoachAdmin}
          isPrimaryBootstrapped={isPrimaryBootstrapped}
          initialTab={rosterInitialTab}
          onMessageParticipant={(reg, ev) => {
            const matchedProfile = memberProfiles.find(
              (p) =>
                p.emailKey === reg.emailKey ||
                p.email.trim().toLowerCase() === reg.email.trim().toLowerCase()
            );
            setPendingMessageTarget({
              coachUid: user.uid,
              coachName: coachDisplayName,
              coachPhotoUrl: myAdminProfile?.photoUrl,
              memberEmail: reg.email,
              memberEmailKey: reg.emailKey,
              memberName:
                `${reg.firstName} ${reg.lastName}`.trim() || reg.email,
              memberPhotoUrl: matchedProfile?.photoUrl,
              contextEventId: ev.id,
              contextEventTitle: ev.title,
            });
            setRosterEventId(null);
            setRosterInitialTab('roster');
            setActiveSection('messages');
          }}
          onClose={() => {
            setRosterEventId(null);
            setRosterInitialTab('roster');
          }}
        />
      )}

      {/* Event Social Share Modal */}
      {sharingEvent && (
        <EventShareModal
          event={sharingEvent}
          disciplines={disciplineCatalog}
          onClose={() => setSharingEvent(null)}
        />
      )}

      {badgeToast && badgeToast.badges.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(88px+env(safe-area-inset-bottom))] left-4 right-4 z-50 flex max-w-sm items-start gap-3 rounded-[16px] border border-[#34C759]/30 bg-white p-4 text-[13px] text-black shadow-md shadow-black/[0.06] dark:border-[#30D158]/30 dark:bg-[#252A2E] dark:text-white sm:right-auto md:bottom-5"
        >
          <Sparkles
            className="mt-0.5 h-5 w-5 shrink-0 text-[#34C759] dark:text-[#30D158]"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[15px] leading-snug">
              {badgeToast.badges.length === 1
                ? `Nouveau badge débloqué : ${badgeToast.badges[0].title}`
                : `${badgeToast.badges.length} nouveaux badges débloqués`}
            </p>
            <p className="mt-0.5 text-[13px] text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
              {badgeToast.badges.map((b) => b.title).join(' · ')}
            </p>
            <button
              type="button"
              onClick={() => {
                setPortalHighlightedBadgeIds(
                  badgeToast.badges.map((b) => b.id)
                );
                setPortalBadgesExpandNonce((prev) => prev + 1);
                setBadgeToast(null);
                setActiveSection('member-profile');
                window.setTimeout(() => {
                  document
                    .getElementById('member-badges-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                }, 100);
              }}
              className="mt-2.5 inline-flex min-h-[44px] items-center rounded-[12px] bg-[#1F6E65] px-4 py-2 text-[15px] font-semibold text-white hover:bg-[#195951] dark:bg-[#B8ECE4] dark:text-[#14181A] dark:hover:bg-[#C5F1EA] cursor-pointer"
            >
              Voir mes badges
            </button>
          </div>
          <button
            type="button"
            onClick={() => setBadgeToast(null)}
            aria-label="Fermer la notification de badge"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] text-[rgba(60,60,67,0.6)] hover:bg-[#F2F2F7] dark:text-[rgba(235,235,245,0.6)] dark:hover:bg-[#2C2C2E] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {coachProfileModalOpen && isCoach && isVerifiedUser && user && (
        <CoachProfileModal
          currentAdminUser={user}
          myAdminRecord={myAdminProfile}
          nowMs={nowMs}
          initialExpandPricing={coachProfileExpandPricing}
          onClose={() => {
            setCoachProfileModalOpen(false);
            setCoachProfileExpandPricing(false);
          }}
        />
      )}

      {passwordModalOpen && isVerifiedUser && user && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Modifier mon mot de passe"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-0 dark:bg-black/70 sm:items-center sm:p-4"
          onClick={() => setPasswordModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg"
          >
            <PasswordSettingsCard
              user={user}
              stacked
              onClose={() => setPasswordModalOpen(false)}
            />
          </div>
        </div>
      )}

      {signOutConfirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="signout-confirm-modal-title"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-0 dark:bg-black/70 sm:items-center sm:p-4"
          onClick={() => {
            if (!isSigningOut) {
              setSignOutConfirmOpen(false);
            }
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-[24px] border border-black/[0.08] bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl dark:border-white/[0.12] dark:bg-[#1C1C1E] sm:max-w-md sm:rounded-[24px] sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#FF3B30]/12 text-[#FF3B30] dark:bg-[#FF453A]/18 dark:text-[#FF453A]">
                  <LogOut className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="signout-confirm-modal-title"
                    className="ios-title-3 text-black dark:text-white"
                  >
                    Confirmer la déconnexion
                  </h3>
                  <p className="mt-1 ios-subheadline text-[rgba(60,60,67,0.6)] dark:text-[rgba(235,235,245,0.6)]">
                    Voulez-vous vraiment vous déconnecter
                    {signOutFirstName ? ` (${signOutFirstName})` : ''} ?
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSigningOut}
                onClick={() => setSignOutConfirmOpen(false)}
                aria-label="Fermer la fenêtre de confirmation"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[rgba(60,60,67,0.6)] hover:text-black dark:bg-[#2C2C2E] dark:text-[rgba(235,235,245,0.6)] dark:hover:text-white disabled:opacity-50 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
              <button
                type="button"
                disabled={isSigningOut}
                onClick={() => setSignOutConfirmOpen(false)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-[#F2F2F7] px-4 py-2.5 text-[17px] font-medium text-black hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] disabled:opacity-50 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={isSigningOut}
                onClick={() => void handleSignOut()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#FF3B30] px-4 py-2.5 text-[17px] font-semibold text-white hover:bg-[#E0352B] dark:bg-[#FF453A] dark:hover:bg-[#D93B31] disabled:opacity-60 cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                {isSigningOut ? 'Déconnexion...' : 'Se déconnecter'}
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );

  // Compute genuine startup readiness & progress ceiling for the Splash Screen
  const authReady = !authLoading;
  const eventsReady = authReady && !eventsLoading;
  const catalogReady = eventsReady && disciplinesLoaded && reviewsLoaded;
  const accountContextReady =
    !isVerifiedUser ||
    (isCoach
      ? registrationsLoaded && memberProfilesLoaded
      : memberProfileLoaded);
  const startupReady = catalogReady && accountContextReady;

  let startupProgress = 12;
  let startupStageLabel = 'Initialisation…';
  if (authReady) {
    startupProgress = 38;
    startupStageLabel = 'Vérification du compte…';
  }
  if (eventsReady) {
    startupProgress = 68;
    startupStageLabel = 'Chargement des événements…';
  }
  if (catalogReady) {
    startupProgress = 84;
    startupStageLabel = 'Préparation des disciplines…';
  }
  if (startupReady) {
    startupProgress = 100;
    startupStageLabel = 'Préparation de l’accueil…';
  }

  const wrappedShell = hasMapsApiKey ? (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      language="fr"
      region="FR"
      libraries={MAPS_LIBRARIES}
    >
      {appShell}
    </APIProvider>
  ) : (
    appShell
  );

  return (
    <>
      {wrappedShell}
      {showSplash && (
        <SplashScreen
          realProgress={startupProgress}
          stageLabel={startupStageLabel}
          isAppReady={startupReady}
          onComplete={() => setShowSplash(false)}
        />
      )}
    </>
  );
}
