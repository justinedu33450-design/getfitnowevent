import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Cake,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  LocateFixed,
  MapPin,
  MessageSquare,
  Save,
  Sparkles,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  CoachDirectoryEntry,
  Conversation,
  DisciplineItem,
  EventRatingSummary,
  EventReview,
  FitnessLevel,
  MemberNotification,
  MemberProfile,
  MemberScheduleSession,
  Registration,
  SportEvent,
  TrainingProgram,
  VALIDATION_LIMITS,
} from '../types';
import {
  deleteEventReview,
  mergeRegistrationsWithArchivedStats,
  resolveDefaultPrimaryCoach,
  upsertEventReview,
  upsertMyMemberProfile,
} from '../services/firestoreService';
import {
  FITNESS_LEVEL_OPTIONS,
  calculateAgeFromBirthDate,
  downloadEventIcs,
  formatFrenchDateLong,
  formatFrenchDateShort,
  formatFrenchTime,
  formatPriceEuros,
  formatTimeRange,
  getEventDurationMinutes,
  getRegistrationEndMs,
  getRegistrationPaymentBadgeInfo,
  isBirthdayToday,
  isPermanentGeneralEvent,
  isPermanentStartAt,
  isTechnicalGuestEmail,
  toLocalDateInputValue,
} from '../utils/dateAndValidation';
import { getDisciplineStyle } from '../utils/disciplineColors';
import { DisciplineIcon } from './DisciplineIcon';
import {
  computeMemberBadges,
  getNewlyUnlockedBadges,
  MemberBadgeItem,
} from '../utils/memberBadges';
import { downloadPaymentReceipt } from '../utils/paymentHelpers';
import { PhotoUploadField, ProfileAvatar } from './ProfileAvatar';
import {
  EventRatingInline,
  EventReviewComposer,
  EventShareButton,
  StarRatingDisplay,
} from './EventEngagementWidgets';
import { MemberRegularityChart } from './MemberRegularityChart';
import { MemberBadgesCard } from './MemberBadgesCard';
import { MemberWeeklyScheduleCard } from './MemberWeeklyScheduleCard';

interface MemberPortalViewProps {
  user: User;
  memberProfile: MemberProfile | null;
  registrations: Registration[];
  events: SportEvent[];
  disciplines: DisciplineItem[];
  nowMs: number;
  onShareEvent?: (event: SportEvent) => void;
  reviewsByRegId?: Map<string, EventReview>;
  ratingSummaryByEventId?: Map<string, EventRatingSummary>;
  initialReviewRegId?: string | null;
  onClearInitialReviewRegId?: () => void;
  initialBadgesExpandNonce?: number;
  initialHighlightedBadgeIds?: string[];
  onValidateSession?: (registration: Registration) => Promise<void>;
  onCancelRegistration?: (registration: Registration) => Promise<void>;
  onSelectEvent: (event: SportEvent) => void;
  onExploreCalendar: () => void;
  onExploreNearby?: () => void;
  unreadMessagesCount?: number;
  recentConversations?: Conversation[];
  onOpenMessages?: (conversation?: Conversation) => void;
  customScheduleSessions?: MemberScheduleSession[];
  memberNotifications?: MemberNotification[];
  trainingPrograms?: TrainingProgram[];
  coachDirectory?: CoachDirectoryEntry[];
  onRequestCoachProgram?: (coach?: CoachDirectoryEntry) => void;
  openProfileNonce?: number;
  onClearOpenProfileNonce?: () => void;
}

export function MemberPortalView({
  user,
  memberProfile,
  registrations,
  events,
  disciplines,
  nowMs,
  onShareEvent,
  reviewsByRegId,
  ratingSummaryByEventId,
  initialReviewRegId,
  onClearInitialReviewRegId,
  initialBadgesExpandNonce = 0,
  initialHighlightedBadgeIds = [],
  onValidateSession,
  onCancelRegistration,
  onSelectEvent,
  onExploreCalendar,
  onExploreNearby,
  customScheduleSessions = [],
  memberNotifications = [],
  trainingPrograms = [],
  coachDirectory = [],
  onRequestCoachProgram,
  openProfileNonce = 0,
  onClearOpenProfileNonce,
}: MemberPortalViewProps) {
  const defaultNames = useMemo(() => {
    const parts = (user.displayName || '').trim().split(/\s+/).filter(Boolean);
    const emailLocal = (user.email || '').split('@')[0] || 'Adhérent';
    return {
      firstName: parts[0] || emailLocal,
      lastName: parts.length > 1 ? parts.slice(1).join(' ') : '',
    };
  }, [user.displayName, user.email]);

  const [firstName, setFirstName] = useState(
    memberProfile?.firstName || defaultNames.firstName
  );
  const [lastName, setLastName] = useState(
    memberProfile?.lastName || defaultNames.lastName
  );
  const [phone, setPhone] = useState(memberProfile?.phone || '');
  const [birthDate, setBirthDate] = useState(memberProfile?.birthDate || '');
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel | ''>(
    memberProfile?.fitnessLevel || ''
  );
  const [goal, setGoal] = useState(memberProfile?.goal || '');
  const [photoUrl, setPhotoUrl] = useState(memberProfile?.photoUrl || '');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [trackingTab, setTrackingTab] = useState<'upcoming' | 'history' | 'cancelled'>(
    'upcoming'
  );
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [trackingExpanded, setTrackingExpanded] = useState(false);
  const [validatingRegId, setValidatingRegId] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmCancelRegId, setConfirmCancelRegId] = useState<string | null>(null);
  const [cancellingRegId, setCancellingRegId] = useState<string | null>(null);
  const [cancelFeedback, setCancelFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [reviewingRegId, setReviewingRegId] = useState<string | null>(null);
  const [submittingReviewRegId, setSubmittingReviewRegId] = useState<string | null>(
    null
  );
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<
    string | null
  >(null);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const [badgesExpandNonce, setBadgesExpandNonce] = useState(
    initialBadgesExpandNonce
  );
  const [newlyUnlockedBadges, setNewlyUnlockedBadges] = useState<
    MemberBadgeItem[]
  >([]);
  const [highlightedBadgeIds, setHighlightedBadgeIds] = useState<string[]>(
    initialHighlightedBadgeIds
  );

  useEffect(() => {
    if (openProfileNonce > 0) {
      setProfileModalOpen(true);
      onClearOpenProfileNonce?.();
    }
  }, [openProfileNonce, onClearOpenProfileNonce]);

  useEffect(() => {
    if (!profileModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setProfileModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [profileModalOpen]);

  useEffect(() => {
    if (initialBadgesExpandNonce > 0) {
      setBadgesExpandNonce(initialBadgesExpandNonce);
      if (initialHighlightedBadgeIds.length > 0) {
        setHighlightedBadgeIds(initialHighlightedBadgeIds);
      }
    }
  }, [initialBadgesExpandNonce, initialHighlightedBadgeIds]);

  useEffect(() => {
    if (!initialReviewRegId) return;
    setTrackingExpanded(true);
    setTrackingTab('history');
    setReviewingRegId(initialReviewRegId);
    setReviewError(null);
    onClearInitialReviewRegId?.();
  }, [initialReviewRegId, onClearInitialReviewRegId]);

  useEffect(() => {
    if (!memberProfile) return;
    setFirstName(memberProfile.firstName || defaultNames.firstName);
    setLastName(memberProfile.lastName || defaultNames.lastName);
    setPhone(memberProfile.phone || '');
    setBirthDate(memberProfile.birthDate || '');
    setFitnessLevel(memberProfile.fitnessLevel || '');
    setGoal(memberProfile.goal || '');
    setPhotoUrl(memberProfile.photoUrl || '');
  }, [
    memberProfile?.id,
    memberProfile?.firstName,
    memberProfile?.lastName,
    memberProfile?.phone,
    memberProfile?.birthDate,
    memberProfile?.fitnessLevel,
    memberProfile?.goal,
    memberProfile?.photoUrl,
    defaultNames.firstName,
    defaultNames.lastName,
  ]);

  const defaultPrimaryCoach = useMemo(
    () => resolveDefaultPrimaryCoach(coachDirectory),
    [coachDirectory]
  );

  const referentCoachName = useMemo(() => {
    const uid = (memberProfile?.referentCoachUid || '').trim();
    if (uid) {
      const matched = coachDirectory.find((c) => c.uid === uid);
      if (matched?.displayName?.trim()) {
        return matched.displayName.trim();
      }
    }
    const savedName = (memberProfile?.referentCoachName || '').trim();
    if (savedName) return savedName;
    return defaultPrimaryCoach.displayName;
  }, [
    coachDirectory,
    defaultPrimaryCoach.displayName,
    memberProfile?.referentCoachName,
    memberProfile?.referentCoachUid,
  ]);

  const todayIso = useMemo(() => toLocalDateInputValue(new Date()), []);
  const computedAge = useMemo(
    () => calculateAgeFromBirthDate(birthDate),
    [birthDate]
  );
  const isMemberBirthday = useMemo(
    () =>
      isBirthdayToday(
        birthDate || memberProfile?.birthDate,
        new Date(nowMs)
      ),
    [birthDate, memberProfile?.birthDate, nowMs]
  );

  const eventsById = useMemo(
    () => new Map(events.map((ev) => [ev.id, ev])),
    [events]
  );

  const statsRegistrations = useMemo(
    () =>
      mergeRegistrationsWithArchivedStats(
        registrations,
        customScheduleSessions,
        {
          events,
          memberNotifications,
        }
      ),
    [registrations, customScheduleSessions, events, memberNotifications]
  );

  const confirmedRegistrations = useMemo(
    () =>
      statsRegistrations.filter((r) => {
        if (r.isArchivedStat || r.status !== 'confirmed') return false;
        const matchedEvent = eventsById.get(r.eventId) ?? null;
        return (
          r.cancelledBy !== 'admin' &&
          !r.eventCancelled &&
          matchedEvent?.status !== 'cancelled'
        );
      }),
    [statsRegistrations, eventsById]
  );

  const cancelledRegistrations = useMemo(
    () =>
      statsRegistrations
        .filter((r) => {
          if (r.isArchivedStat || r.status !== 'cancelled') return false;
          const matchedEvent = eventsById.get(r.eventId) ?? null;
          const isAdminCancelled =
            r.cancelledBy === 'admin' ||
            Boolean(r.eventCancelled) ||
            matchedEvent?.status === 'cancelled';
          return !isAdminCancelled;
        })
        .slice()
        .sort((a, b) => {
          const aMs = a.updatedAt?.toMillis?.() ?? a.eventStartAt.toMillis();
          const bMs = b.updatedAt?.toMillis?.() ?? b.eventStartAt.toMillis();
          return bMs - aMs;
        }),
    [statsRegistrations, eventsById]
  );

  useEffect(() => {
    if (trackingTab === 'cancelled' && cancelledRegistrations.length === 0) {
      setTrackingTab('upcoming');
    }
  }, [trackingTab, cancelledRegistrations.length]);

  const upcomingRegistrations = useMemo(
    () =>
      confirmedRegistrations
        .filter((r) => {
          const matchedEvent = eventsById.get(r.eventId) ?? null;
          const isPerm = matchedEvent
            ? isPermanentGeneralEvent(matchedEvent)
            : isPermanentStartAt(r.eventStartAt);
          return isPerm || getRegistrationEndMs(r, matchedEvent) > nowMs;
        })
        .slice()
        .sort((a, b) => a.eventStartAt.toMillis() - b.eventStartAt.toMillis()),
    [confirmedRegistrations, eventsById, nowMs]
  );

  const pastRegistrations = useMemo(
    () =>
      confirmedRegistrations
        .filter((r) => {
          const matchedEvent = eventsById.get(r.eventId) ?? null;
          const isPerm = matchedEvent
            ? isPermanentGeneralEvent(matchedEvent)
            : isPermanentStartAt(r.eventStartAt);
          if (isPerm) return false;
          return getRegistrationEndMs(r, matchedEvent) <= nowMs;
        })
        .slice()
        .sort((a, b) => b.eventStartAt.toMillis() - a.eventStartAt.toMillis()),
    [confirmedRegistrations, eventsById, nowMs]
  );

  const userEmailLower = (user.email ?? '').trim().toLowerCase();

  const endedUnvalidatedRegistrations = useMemo(
    () =>
      pastRegistrations.filter((r) => {
        if (r.email.trim().toLowerCase() !== userEmailLower) return false;
        const matchedEvent = eventsById.get(r.eventId) ?? null;
        return !r.attended && matchedEvent?.status !== 'cancelled';
      }),
    [pastRegistrations, eventsById, userEmailLower]
  );

  const statsTotalRegistrationsCount = useMemo(
    () =>
      statsRegistrations.filter((r) => {
        const matchedEvent = eventsById.get(r.eventId) ?? null;
        const isAdminCancelled =
          r.cancelledBy === 'admin' ||
          Boolean(r.eventCancelled) ||
          matchedEvent?.status === 'cancelled';
        if (isAdminCancelled || r.isArchivedStat) return false;
        return r.status === 'confirmed' || r.status === 'cancelled';
      }).length,
    [statsRegistrations, eventsById]
  );

  const statsPastCount = useMemo(
    () =>
      statsRegistrations.filter((r) => {
        const matchedEvent = eventsById.get(r.eventId) ?? null;
        const isAdminCancelled =
          r.cancelledBy === 'admin' ||
          Boolean(r.eventCancelled) ||
          matchedEvent?.status === 'cancelled';
        if (
          isAdminCancelled ||
          r.isArchivedStat ||
          r.status !== 'confirmed'
        ) {
          return false;
        }
        const isPerm = matchedEvent
          ? isPermanentGeneralEvent(matchedEvent)
          : isPermanentStartAt(r.eventStartAt);
        if (isPerm) return false;
        return getRegistrationEndMs(r, matchedEvent) <= nowMs;
      }).length,
    [statsRegistrations, eventsById, nowMs]
  );

  const attendedCount = useMemo(
    () =>
      statsRegistrations.filter((r) => {
        if (!r.attended || r.email.trim().toLowerCase() !== userEmailLower) {
          return false;
        }
        const matchedEvent = eventsById.get(r.eventId) ?? null;
        const isAdminCancelled =
          r.cancelledBy === 'admin' ||
          Boolean(r.eventCancelled) ||
          matchedEvent?.status === 'cancelled';
        return (
          !isAdminCancelled &&
          !r.isArchivedStat &&
          r.status === 'confirmed'
        );
      }).length,
    [statsRegistrations, eventsById, userEmailLower]
  );

  const badgesSummary = useMemo(
    () =>
      computeMemberBadges({
        registrations: statsRegistrations,
        events,
        disciplines,
        memberEmail: user.email,
        reviewsByRegId,
        nowMs,
      }),
    [statsRegistrations, events, disciplines, user.email, reviewsByRegId, nowMs]
  );

  const fullName =
    `${firstName} ${lastName}`.trim() ||
    user.displayName ||
    user.email ||
    'Mon profil';

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);
    try {
      await upsertMyMemberProfile({
        user,
        firstName,
        lastName,
        phone,
        goal,
        birthDate,
        fitnessLevel,
        photoUrl,
        referentCoachUid:
          memberProfile?.referentCoachUid || defaultPrimaryCoach.uid,
        referentCoachName:
          memberProfile?.referentCoachName || defaultPrimaryCoach.displayName,
        existingProfile: memberProfile,
      });
      setFeedback({
        type: 'success',
        text: 'Votre profil et votre photo ont été enregistrés.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’enregistrer votre profil.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleValidateSession = async (
    reg: Registration,
    options?: { rethrowOnError?: boolean }
  ) => {
    if (!onValidateSession) return;
    setValidationError(null);
    setValidatingRegId(reg.id);
    const beforeSummary = badgesSummary;
    try {
      await onValidateSession(reg);
      const afterRegs = statsRegistrations.map((item) =>
        item.id === reg.id ? { ...item, attended: true } : item
      );
      const afterSummary = computeMemberBadges({
        registrations: afterRegs,
        events,
        disciplines,
        memberEmail: user.email,
        reviewsByRegId,
        nowMs,
      });
      const unlockedNow = getNewlyUnlockedBadges(beforeSummary, afterSummary);
      if (unlockedNow.length > 0) {
        setNewlyUnlockedBadges(unlockedNow);
        setHighlightedBadgeIds(unlockedNow.map((b) => b.id));
        setBadgesExpandNonce((prev) => prev + 1);
      }
      setReviewError(null);
      setReviewingRegId(reg.id);
    } catch (err) {
      let message = 'Impossible de valider cette séance pour le moment.';
      if (err instanceof Error) {
        if (err.message.trim().startsWith('{')) {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            if (parsed.error?.toLowerCase().includes('permission')) {
              message =
                'La validation n’a pas encore été autorisée (vérifiez que la séance est bien terminée).';
            } else if (parsed.error) {
              message = parsed.error;
            }
          } catch {
            message = err.message;
          }
        } else {
          message = err.message;
        }
      }
      setValidationError(message);
      if (options?.rethrowOnError) {
        throw err instanceof Error ? err : new Error(message);
      }
    } finally {
      setValidatingRegId(null);
    }
  };

  const handleConfirmCancelRegistration = async (reg: Registration) => {
    if (!onCancelRegistration) return;
    setCancelFeedback(null);
    setCancellingRegId(reg.id);
    try {
      await onCancelRegistration(reg);
      setConfirmCancelRegId(null);
      const isPaid =
        reg.paymentStatus === 'paid' && (reg.amountCents ?? 0) > 0;
      const isHostedGuest =
        Boolean(reg.isGuest) &&
        (reg.invitedByEmail ?? '').trim().toLowerCase() === userEmailLower;
      const targetLabel = isHostedGuest
        ? `L’inscription de ${reg.firstName} ${reg.lastName} à « ${reg.eventTitle} »`
        : `Votre inscription à « ${reg.eventTitle} »`;
      setCancelFeedback({
        type: 'success',
        text: isPaid
          ? `${targetLabel} a été annulée. Le remboursement de ${formatPriceEuros(reg.amountCents ?? 0)} a été enregistré.`
          : `${targetLabel} a bien été annulée. La place a été libérée.`,
      });
    } catch (err) {
      let message = 'Impossible d’annuler cette inscription pour le moment.';
      if (err instanceof Error) {
        if (err.message.trim().startsWith('{')) {
          try {
            const parsed = JSON.parse(err.message) as { error?: string };
            if (parsed.error?.toLowerCase().includes('permission')) {
              message =
                nowMs >= reg.eventStartAt.toMillis()
                  ? 'L’annulation n’est plus autorisée car la séance a déjà commencé.'
                  : 'Autorisation refusée lors de l’annulation. Vérifiez que vous êtes bien connecté avec le compte utilisé pour l’inscription.';
            } else if (parsed.error) {
              message = parsed.error;
            }
          } catch {
            message = err.message;
          }
        } else {
          message = err.message;
        }
      }
      setCancelFeedback({ type: 'error', text: message });
    } finally {
      setCancellingRegId(null);
    }
  };

  const displayedRegistrations =
    trackingTab === 'upcoming'
      ? upcomingRegistrations
      : trackingTab === 'history'
        ? pastRegistrations
        : cancelledRegistrations;

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-[var(--ios-separator)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4 min-w-0">
          <ProfileAvatar
            name={fullName}
            photoUrl={photoUrl}
            size="lg"
            isBirthday={isMemberBirthday}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="ios-title-1 font-bold text-black dark:text-white truncate">
                {fullName}
              </h2>
              {isMemberBirthday && (
                <span className="inline-flex items-center gap-1 rounded-[12px] bg-[#FF9500]/15 px-2.5 py-1 text-[11px] font-semibold text-[#FF9500] dark:bg-[#FF9F0A]/20 dark:text-[#FF9F0A]">
                  <Cake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Joyeux anniversaire !
                </span>
              )}
            </div>
            <p className="ios-subheadline mt-0.5 text-[var(--ios-label-secondary)] truncate">
              Coach référent : {referentCoachName}
            </p>
          </div>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-2 divide-y divide-[var(--ios-separator)] rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#1C1C1E] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4 sm:px-5">
          <p className="ios-footnote text-[var(--ios-label-secondary)]">
            Inscriptions totales
          </p>
          <p className="ios-title-2 mt-1 font-semibold text-black dark:text-white tabular-nums">
            {statsTotalRegistrationsCount}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="ios-footnote text-[var(--ios-label-secondary)]">Séances à venir</p>
          <p className="ios-title-2 mt-1 font-semibold text-[#007AFF] dark:text-[#0A84FF] tabular-nums">
            {upcomingRegistrations.length}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="ios-footnote text-[var(--ios-label-secondary)]">Séances passées</p>
          <p className="ios-title-2 mt-1 font-semibold text-black dark:text-white tabular-nums">
            {statsPastCount}
          </p>
        </div>
        <div className="p-4 sm:px-5">
          <p className="ios-footnote text-[var(--ios-label-secondary)]">
            Présences validées
          </p>
          <p className="ios-title-2 mt-1 font-semibold text-[#34C759] dark:text-[#30D158] tabular-nums">
            {attendedCount}
          </p>
          <p className="ios-caption-2 mt-0.5 text-[var(--ios-label-secondary)] tabular-nums">
            {badgesSummary.unlockedCount} badge
            {badgesSummary.unlockedCount > 1 ? 's' : ''} validé
            {badgesSummary.unlockedCount > 1 ? 's' : ''}
          </p>
        </div>
      </div>

      {newlyUnlockedBadges.length > 0 && (
        <div
          role="status"
          aria-live="polite"
          className="mt-5 flex flex-col gap-3 rounded-[16px] border border-[#34C759]/30 bg-[#34C759]/10 p-4 text-black dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-white sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <Sparkles
              className="mt-0.5 h-4 w-4 shrink-0 text-[#248A3D] dark:text-[#30D158]"
              aria-hidden="true"
            />
            <div className="min-w-0 text-[13px]">
              <p className="font-semibold">
                {newlyUnlockedBadges.length === 1
                  ? `Félicitations ! Nouveau badge débloqué : ${newlyUnlockedBadges[0].title}`
                  : `Félicitations ! ${newlyUnlockedBadges.length} nouveaux badges débloqués`}
              </p>
              <p className="mt-0.5 text-[rgba(60,60,67,0.75)] dark:text-[rgba(235,235,245,0.75)]">
                {newlyUnlockedBadges.map((b) => b.title).join(' · ')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setBadgesExpandNonce((prev) => prev + 1);
                document
                  .getElementById('member-badges-section')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
              }}
              className="inline-flex min-h-[40px] items-center rounded-[12px] bg-[#34C759] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#2DB84E] dark:bg-[#30D158] dark:text-black dark:hover:bg-[#28BC4D] whitespace-nowrap cursor-pointer"
            >
              Voir mes badges
            </button>
            <button
              type="button"
              onClick={() => setNewlyUnlockedBadges([])}
              aria-label="Fermer la notification de badge"
              className="flex h-10 w-10 items-center justify-center rounded-[12px] text-[#248A3D] hover:bg-[#34C759]/15 dark:text-[#30D158] dark:hover:bg-[#30D158]/20 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Personal Weekly Schedule (Custom Program + Self-Registered Events) */}
      <div id="member-program-schedule-section" className="mt-6">
        <MemberWeeklyScheduleCard
          mode="member"
          memberEmail={user.email ?? ''}
          memberName={fullName}
          currentUserUid={user.uid}
          customSessions={customScheduleSessions}
          trainingPrograms={trainingPrograms}
          registrations={registrations}
          events={events}
          disciplines={disciplines}
          coachDirectory={coachDirectory}
          nowMs={nowMs}
          defaultExpanded
          onSelectEvent={onSelectEvent}
          onRequestCoachProgram={onRequestCoachProgram}
          onValidateEventSession={
            onValidateSession
              ? (reg) => handleValidateSession(reg, { rethrowOnError: true })
              : undefined
          }
          validatingEventRegId={validatingRegId}
        />
      </div>

      {/* Personal Event Tracking + Member Badges */}
      <div className="mt-6 space-y-6">
          {/* Event Tracking Card */}
          <div className="rounded-[16px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-5 dark:bg-[#1C1C1E]">
          <div
            className={
              trackingExpanded
                ? 'border-b border-[var(--ios-separator)] pb-4'
                : ''
            }
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="ios-headline text-black dark:text-white">
                  Mon suivi des événements
                </h3>
                <p className="ios-footnote mt-0.5 text-[var(--ios-label-secondary)]">
                  Retrouvez vos séances réservées et l’historique de vos présences.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTrackingExpanded((prev) => !prev)}
                aria-expanded={trackingExpanded}
                aria-controls="member-tracking-details"
                aria-label={
                  trackingExpanded
                    ? 'Replier le suivi des événements'
                    : 'Déplier le suivi des événements'
                }
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-white text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
              >
                <ChevronDown
                  className={`h-5 w-5 transition-transform duration-200 ${
                    trackingExpanded ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {trackingExpanded && (
              <div className="mt-3 flex flex-wrap items-center">
                <div
                  role="group"
                  aria-label="Filtrer mes événements"
                  className="inline-flex flex-wrap items-center gap-1 rounded-[12px] bg-white p-1 dark:bg-[#2C2C2E]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setTrackingTab('upcoming');
                      setConfirmCancelRegId(null);
                    }}
                    className={`min-h-[38px] rounded-[10px] px-3 py-1 text-[13px] font-semibold whitespace-nowrap cursor-pointer ${
                      trackingTab === 'upcoming'
                        ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                        : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
                    }`}
                  >
                    À venir ({upcomingRegistrations.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackingTab('history');
                      setConfirmCancelRegId(null);
                    }}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] px-3 py-1 text-[13px] font-semibold whitespace-nowrap cursor-pointer ${
                      trackingTab === 'history'
                        ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                        : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
                    }`}
                  >
                    <span>Historique ({pastRegistrations.length})</span>
                    {endedUnvalidatedRegistrations.length > 0 && (
                      <span
                        aria-label={`${endedUnvalidatedRegistrations.length} séance(s) à valider`}
                        className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#FF3B30] px-1 text-[11px] font-semibold text-white tabular-nums dark:bg-[#FF453A]"
                      >
                        {endedUnvalidatedRegistrations.length}
                      </span>
                    )}
                  </button>
                  {cancelledRegistrations.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setTrackingTab('cancelled');
                        setConfirmCancelRegId(null);
                      }}
                      className={`min-h-[38px] rounded-[10px] px-3 py-1 text-[13px] font-semibold whitespace-nowrap cursor-pointer ${
                        trackingTab === 'cancelled'
                          ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                          : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
                      }`}
                    >
                      Annulées ({cancelledRegistrations.length})
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {trackingExpanded && (
          <div id="member-tracking-details">
          {endedUnvalidatedRegistrations.length > 0 && (
            <div className="mt-4 flex flex-col gap-2.5 rounded-[12px] border border-[#FF9500]/35 bg-[#FF9500]/12 p-3.5 dark:border-[#FF9F0A]/40 dark:bg-[#FF9F0A]/15 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 min-w-0">
                <BellRing
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#C93400] dark:text-[#FF9F0A]"
                  aria-hidden="true"
                />
                <div className="text-[13px] text-black dark:text-white">
                  <p className="font-semibold">
                    {endedUnvalidatedRegistrations.length === 1
                      ? '1 séance terminée attend votre validation'
                      : `${endedUnvalidatedRegistrations.length} séances terminées attendent votre validation`}
                  </p>
                  <p className="mt-0.5 text-[rgba(60,60,67,0.75)] dark:text-[rgba(235,235,245,0.75)]">
                    Pensez à valider les séances que vous venez d’effectuer.
                  </p>
                </div>
              </div>
              {trackingTab !== 'history' && (
                <button
                  type="button"
                  onClick={() => setTrackingTab('history')}
                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-[12px] bg-[#FF9500] px-3.5 py-1.5 text-[13px] font-semibold text-white hover:opacity-90 dark:bg-[#FF9F0A] dark:text-black whitespace-nowrap cursor-pointer"
                >
                  Valider dans l’historique
                </button>
              )}
            </div>
          )}

          {validationError && (
            <div className="mt-3 rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-3 text-[13px] text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]">
              {validationError}
            </div>
          )}

          {cancelFeedback && (
            <div
              role="status"
              className={`mt-3 rounded-[12px] border p-3 text-[13px] ${
                cancelFeedback.type === 'success'
                  ? 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                  : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]'
              }`}
            >
              {cancelFeedback.text}
            </div>
          )}

          <div className="mt-4">
            <MemberRegularityChart
              registrations={statsRegistrations}
              events={events}
              nowMs={nowMs}
              memberEmail={user.email ?? undefined}
              title="Ma régularité"
              subtitle="Suivi en camembert de vos événements inscrits, validés et annulés."
              onExploreCalendar={onExploreCalendar}
            />
          </div>

          {displayedRegistrations.length === 0 ? (
            <div className="py-10 text-center">
              <UserCheck
                className="mx-auto h-9 w-9 text-[rgba(60,60,67,0.3)] dark:text-[rgba(235,235,245,0.3)]"
                aria-hidden="true"
              />
              <h4 className="ios-headline mt-3 text-black dark:text-white">
                {trackingTab === 'upcoming'
                  ? 'Aucune séance réservée à venir'
                  : trackingTab === 'history'
                    ? 'Aucune séance passée pour le moment'
                    : 'Aucune inscription annulée'}
              </h4>
              <p className="mt-1 text-[13px] text-[var(--ios-label-secondary)]">
                {trackingTab === 'upcoming'
                  ? 'Parcourez le calendrier pour réserver votre prochaine séance sportive.'
                  : trackingTab === 'history'
                    ? 'Vos séances effectuées et présences validées par le coach apparaîtront ici.'
                    : 'Vos réservations annulées apparaîtront ici si vous vous désinscrivez d’une séance.'}
              </p>
              {trackingTab === 'upcoming' && (
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={onExploreCalendar}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[14px] font-semibold text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] cursor-pointer"
                  >
                    <CalendarDays className="h-4 w-4" aria-hidden="true" />
                    Explorer le calendrier
                  </button>
                  {onExploreNearby && (
                    <button
                      type="button"
                      onClick={onExploreNearby}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-4 py-2 text-[14px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 cursor-pointer"
                    >
                      <LocateFixed className="h-4 w-4" aria-hidden="true" />
                      Autour de moi
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {displayedRegistrations.map((reg) => {
                const matchedEvent = eventsById.get(reg.eventId) ?? null;
                const startDate = reg.eventStartAt.toDate();
                const startMs = reg.eventStartAt.toMillis();
                const endMs = getRegistrationEndMs(reg, matchedEvent);
                const durationForDisplay = matchedEvent
                  ? getEventDurationMinutes(matchedEvent)
                  : reg.eventDurationMinutes;
                const discName = matchedEvent?.discipline || reg.discipline;
                const discStyle = discName
                  ? getDisciplineStyle(discName, disciplines)
                  : null;
                const isRegCancelled = reg.status === 'cancelled';
                const isEventCancelled =
                  Boolean(reg.eventCancelled) ||
                  matchedEvent?.status === 'cancelled';
                const isAdminCancelled =
                  reg.cancelledBy === 'admin' || isEventCancelled;
                const isCancelled = isRegCancelled || isAdminCancelled;
                const isPermanentReg = matchedEvent
                  ? isPermanentGeneralEvent(matchedEvent)
                  : isPermanentStartAt(reg.eventStartAt);
                const isEnded = !isPermanentReg && endMs <= nowMs;
                const isOngoing =
                  !isPermanentReg && !isCancelled && startMs <= nowMs && !isEnded;
                const isOwnRegistration =
                  Boolean(user.email) &&
                  reg.email.trim().toLowerCase() === userEmailLower;
                const isHostedGuest =
                  Boolean(reg.isGuest) &&
                  Boolean(user.email) &&
                  (reg.invitedByEmail ?? '').trim().toLowerCase() === userEmailLower;
                const canValidateNow =
                  !isPermanentReg &&
                  Boolean(onValidateSession) &&
                  !reg.isArchivedStat &&
                  isOwnRegistration &&
                  isEnded &&
                  !isCancelled &&
                  !reg.attended;
                const canCancelReg =
                  Boolean(onCancelRegistration) &&
                  !reg.isArchivedStat &&
                  (isOwnRegistration || isHostedGuest) &&
                  trackingTab === 'upcoming' &&
                  !isCancelled &&
                  !reg.attended &&
                  (isPermanentReg || nowMs < startMs);
                const isConfirmingCancel = confirmCancelRegId === reg.id;
                const isCancelling = cancellingRegId === reg.id;
                const isValidating = validatingRegId === reg.id;
                const payInfo = getRegistrationPaymentBadgeInfo(reg);
                const hasReceipt =
                  typeof reg.amountCents === 'number' &&
                  reg.amountCents > 0 &&
                  Boolean(reg.paymentReference);

                return (
                  <div
                    key={reg.id}
                    className="rounded-[16px] border border-[var(--ios-separator)] bg-white p-4 transition-colors dark:bg-[#2C2C2E]"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {discName && discStyle && (
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 text-[11px] font-semibold ${discStyle.softBg} ${discStyle.border} ${discStyle.text}`}
                            >
                              <DisciplineIcon
                                disciplineName={discName}
                                catalog={disciplines}
                                className="h-3 w-3 shrink-0"
                              />
                              {discName}
                            </span>
                          )}

                          {isCancelled ? (
                            <span className="inline-flex flex-wrap items-center gap-1.5 text-[12px] font-semibold text-[#D70015] dark:text-[#FF6961]">
                              <span>Annulé par vous-même</span>
                            </span>
                          ) : reg.attended ? (
                            <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#248A3D] dark:text-[#30D158]">
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Séance validée
                            </span>
                          ) : isOngoing ? (
                            <span className="text-[12px] font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                              Séance en cours
                            </span>
                          ) : trackingTab === 'upcoming' ? (
                            <span className="text-[12px] font-semibold text-[#248A3D] dark:text-[#30D158]">
                              {isPermanentReg ? 'Accès permanent' : 'Place confirmée'}
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-[8px] border border-[#FF9500]/35 bg-[#FF9500]/12 px-2 py-0.5 text-[11px] font-semibold text-[#C93400] dark:border-[#FF9F0A]/40 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]">
                              À valider
                            </span>
                          )}

                          <span
                            className={`inline-flex items-center rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                              payInfo.status === 'paid'
                                ? 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                                : payInfo.status === 'pending'
                                  ? 'border-[#FF9500]/35 bg-[#FF9500]/12 text-[#C93400] dark:border-[#FF9F0A]/40 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]'
                                  : payInfo.status === 'refunded'
                                    ? 'border-[#FF3B30]/30 bg-[#FF3B30]/12 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]'
                                    : 'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] dark:bg-[#1C1C1E]'
                            }`}
                          >
                            {payInfo.shortLabel}
                          </span>

                          {isHostedGuest && (
                            <span className="inline-flex items-center rounded-[8px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
                              Invité : {reg.firstName} {reg.lastName}
                            </span>
                          )}
                          {!isHostedGuest && reg.isGuest && reg.invitedByName && (
                            <span className="inline-flex items-center rounded-[8px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
                              Invité par {reg.invitedByName}
                            </span>
                          )}
                        </div>

                        <h4 className="ios-headline text-black dark:text-white">
                          {matchedEvent?.title || reg.eventTitle}
                        </h4>

                        {isHostedGuest && (
                          <p className="text-[12px] text-[#007AFF] dark:text-[#0A84FF]">
                            Accompagnant inscrit : {reg.firstName} {reg.lastName}
                            {reg.email && !isTechnicalGuestEmail(reg.email)
                              ? ` (${reg.email})`
                              : ''}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[var(--ios-label-secondary)]">
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <Clock className="h-3.5 w-3.5 text-[var(--ios-label-secondary)]" aria-hidden="true" />
                            {isPermanentReg ? (
                              'Accès permanent · Sans date ni horaire'
                            ) : (
                              <span className="capitalize">
                                {typeof durationForDisplay === 'number' &&
                                durationForDisplay > 0
                                  ? `${formatFrenchDateShort(startDate)} · ${formatTimeRange(
                                      startDate,
                                      durationForDisplay
                                    )}`
                                  : `${formatFrenchDateLong(startDate)} · ${formatFrenchTime(
                                      startDate
                                    )}`}
                              </span>
                            )}
                          </span>

                          {matchedEvent && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-[var(--ios-label-secondary)]" aria-hidden="true" />
                              {isPermanentReg
                                ? 'Accessible partout · Sans ville ni limite'
                                : `${matchedEvent.location} · ${matchedEvent.city}`}
                            </span>
                          )}

                          {reg.paymentReference && (
                            <span className="text-[12px] text-[var(--ios-label-secondary)] tabular-nums">
                              Réf. {reg.paymentReference}
                            </span>
                          )}
                          {matchedEvent &&
                            ratingSummaryByEventId?.get(matchedEvent.id) && (
                              <EventRatingInline
                                summary={ratingSummaryByEventId.get(
                                  matchedEvent.id
                                )}
                              />
                            )}
                        </div>
                      </div>

                      {(matchedEvent ||
                        canValidateNow ||
                        canCancelReg ||
                        hasReceipt) && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {matchedEvent &&
                            matchedEvent.status === 'published' &&
                            onShareEvent && (
                              <EventShareButton
                                compact
                                eventTitle={matchedEvent.title}
                                onClick={() => onShareEvent(matchedEvent)}
                              />
                            )}
                          {canValidateNow && (
                            <button
                              type="button"
                              disabled={isValidating}
                              onClick={() => void handleValidateSession(reg)}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#34C759] px-4 py-2 text-[15px] font-semibold text-white hover:bg-[#2DB84E] dark:bg-[#30D158] dark:text-black dark:hover:bg-[#28BC4D] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                            >
                              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                              {isValidating ? 'Validation...' : 'Valider ma séance'}
                            </button>
                          )}
                          {hasReceipt && (
                            <button
                              type="button"
                              onClick={() =>
                                downloadPaymentReceipt({
                                  event: matchedEvent ?? {
                                    id: reg.eventId,
                                    title: reg.eventTitle,
                                    discipline: 'Séance sportive',
                                    location: '',
                                    city: '',
                                    startAt: reg.eventStartAt,
                                    coachName: 'Coach GetFitNow',
                                    isPermanent: isPermanentReg,
                                  },
                                  memberName: `${reg.firstName} ${reg.lastName}`.trim(),
                                  memberEmail: reg.email,
                                  amountCents: reg.amountCents ?? 0,
                                  method:
                                    reg.paymentMethod === 'onsite'
                                      ? 'onsite'
                                      : 'card',
                                  status:
                                    payInfo.status === 'paid' ||
                                    payInfo.status === 'refunded'
                                      ? payInfo.status
                                      : 'pending',
                                  reference: reg.paymentReference ?? '',
                                  cardBrand: reg.cardBrand,
                                  cardLast4: reg.cardLast4,
                                })
                              }
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-1.5 text-[13px] font-medium text-black hover:opacity-85 dark:bg-[#1C1C1E] dark:text-white cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                              Reçu
                            </button>
                          )}
                          {matchedEvent &&
                            !isPermanentReg &&
                            trackingTab === 'upcoming' &&
                            !isCancelled && (
                            <button
                              type="button"
                              onClick={() => downloadEventIcs(matchedEvent)}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-1.5 text-[13px] font-medium text-black hover:opacity-85 dark:bg-[#1C1C1E] dark:text-white cursor-pointer"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                              Agenda .ics
                            </button>
                          )}
                          {matchedEvent && (
                            <button
                              type="button"
                              onClick={() => onSelectEvent(matchedEvent)}
                              className="inline-flex min-h-[40px] items-center rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-3 py-1.5 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 cursor-pointer"
                            >
                              {isPermanentReg ? 'Voir la séance' : 'Détails & carte'}
                            </button>
                          )}
                          {canCancelReg && !isConfirmingCancel && (
                            <button
                              type="button"
                              onClick={() => {
                                setCancelFeedback(null);
                                setConfirmCancelRegId(reg.id);
                              }}
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 px-3 py-1.5 text-[13px] font-medium text-[#D70015] hover:bg-[#FF3B30]/15 dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961] dark:hover:bg-[#FF453A]/25 cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Annuler
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {(() => {
                      const canReviewReg =
                        isOwnRegistration &&
                        !isCancelled &&
                        isEnded &&
                        reg.attended;
                      if (!canReviewReg) {
                        if (isOwnRegistration && !isCancelled && isEnded && !reg.attended) {
                          return (
                            <p className="mt-3 border-t border-[var(--ios-separator)] pt-2.5 text-[13px] text-[var(--ios-label-secondary)]">
                              Validez votre séance pour pouvoir laisser un avis et un commentaire.
                            </p>
                          );
                        }
                        return null;
                      }
                      const myReview = reviewsByRegId?.get(reg.id) ?? null;
                      const isComposerOpen = reviewingRegId === reg.id;
                      const isSubmittingThis = submittingReviewRegId === reg.id;
                      const isConfirmingReviewDel =
                        Boolean(myReview) &&
                        confirmDeleteReviewId === myReview?.id;
                      const isDeletingThis =
                        Boolean(myReview) && deletingReviewId === myReview?.id;

                      return (
                        <div className="mt-3 border-t border-[var(--ios-separator)] pt-3">
                          {isComposerOpen ? (
                            <EventReviewComposer
                              initialRating={myReview?.rating ?? 5}
                              initialComment={myReview?.comment ?? ''}
                              isEditing={Boolean(myReview)}
                              submitting={isSubmittingThis}
                              errorMsg={reviewError}
                              onSubmit={async (rating, comment) => {
                                setReviewError(null);
                                setSubmittingReviewRegId(reg.id);
                                try {
                                  await upsertEventReview({
                                    registration: reg,
                                    matchedEvent,
                                    authorUid: user.uid,
                                    rating,
                                    comment,
                                    fallbackDisplayName: fullName,
                                  });
                                  setReviewingRegId(null);
                                } catch (err) {
                                  setReviewError(
                                    err instanceof Error
                                      ? err.message
                                      : 'Impossible de publier votre avis.'
                                  );
                                } finally {
                                  setSubmittingReviewRegId(null);
                                }
                              }}
                              onCancel={() => {
                                setReviewError(null);
                                setReviewingRegId(null);
                              }}
                            />
                          ) : myReview ? (
                            <div className="space-y-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3 dark:bg-[#1C1C1E]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <span className="text-[13px] font-semibold text-black dark:text-white">
                                    Votre avis
                                  </span>
                                  <StarRatingDisplay rating={myReview.rating} />
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReviewError(null);
                                      setReviewingRegId(reg.id);
                                    }}
                                    className="min-h-[34px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] font-medium text-black hover:opacity-85 dark:bg-[#2C2C2E] dark:text-white cursor-pointer"
                                  >
                                    Modifier
                                  </button>
                                  {!isConfirmingReviewDel && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDeleteReviewId(myReview.id)
                                      }
                                      aria-label="Supprimer mon avis"
                                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/40 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#2C2C2E] dark:hover:text-[#FF6961] cursor-pointer"
                                    >
                                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                                      Supprimer
                                    </button>
                                  )}
                                </div>
                              </div>
                              <p className="text-[13px] leading-relaxed text-black dark:text-white whitespace-pre-line break-words">
                                {myReview.comment}
                              </p>
                              {isConfirmingReviewDel && (
                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ios-separator)] pt-2 text-[12px]">
                                  <span className="text-[#D70015] dark:text-[#FF6961]">
                                    Supprimer définitivement votre avis ?
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={isDeletingThis}
                                      onClick={async () => {
                                        setDeletingReviewId(myReview.id);
                                        try {
                                          await deleteEventReview(myReview.id);
                                          setConfirmDeleteReviewId(null);
                                        } catch (err) {
                                          setReviewError(
                                            err instanceof Error
                                              ? err.message
                                              : 'Impossible de supprimer votre avis.'
                                          );
                                        } finally {
                                          setDeletingReviewId(null);
                                        }
                                      }}
                                      className="min-h-[32px] rounded-[8px] bg-[#FF3B30] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer"
                                    >
                                      {isDeletingThis
                                        ? 'Suppression...'
                                        : 'Confirmer'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isDeletingThis}
                                      onClick={() =>
                                        setConfirmDeleteReviewId(null)
                                      }
                                      className="min-h-[32px] rounded-[8px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-[12px] text-black dark:bg-[#2C2C2E] dark:text-white cursor-pointer"
                                    >
                                      Non
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[13px] text-[var(--ios-label-secondary)]">
                                Comment s’est passée cette séance ?
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setReviewError(null);
                                  setReviewingRegId(reg.id);
                                }}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-3 py-1.5 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 cursor-pointer"
                              >
                                <MessageSquare
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                Donner mon avis
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {isConfirmingCancel && canCancelReg && (
                      <div className="mt-3 flex flex-col gap-2.5 rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-3 dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-[13px] text-black dark:text-white">
                          <strong>Confirmer l’annulation ?</strong>{' '}
                          {isHostedGuest
                            ? `La place de ${reg.firstName} ${reg.lastName} sera libérée.`
                            : 'Votre place sera libérée.'}
                          {reg.paymentStatus === 'paid' && (reg.amountCents ?? 0) > 0
                            ? ` Le paiement de ${formatPriceEuros(reg.amountCents ?? 0)} sera marqué comme remboursé.`
                            : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() => void handleConfirmCancelRegistration(reg)}
                            className="inline-flex min-h-[38px] items-center justify-center rounded-[12px] bg-[#FF3B30] px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer"
                          >
                            {isCancelling ? 'Annulation...' : 'Confirmer l’annulation'}
                          </button>
                          <button
                            type="button"
                            disabled={isCancelling}
                            onClick={() => setConfirmCancelRegId(null)}
                            className="inline-flex min-h-[38px] items-center justify-center rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 py-1.5 text-[13px] font-medium text-black hover:opacity-85 dark:bg-[#1C1C1E] dark:text-white cursor-pointer"
                          >
                            Conserver ma place
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          </div>
          )}
        </div>

          {/* Member Badges Card */}
          <div id="member-badges-section">
            <MemberBadgesCard
              summary={badgesSummary}
              disciplines={disciplines}
              forceExpandNonce={badgesExpandNonce}
              highlightedBadgeIds={highlightedBadgeIds}
            />
          </div>
      </div>

      {profileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-profile-modal-title"
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
          onClick={() => setProfileModalOpen(false)}
        >
          <div
            id="member-profile-modal"
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[24px] border border-[var(--ios-separator)] bg-white shadow-2xl dark:bg-[#1C1C1E] sm:max-w-xl sm:rounded-[24px]"
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--ios-separator)] px-5 py-4">
              <div className="flex min-w-0 items-start gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/20 dark:text-[#0A84FF]">
                  <UserCheck className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h3
                    id="member-profile-modal-title"
                    className="ios-headline text-black dark:text-white"
                  >
                    Mon profil adhérent
                  </h3>
                  <p className="ios-footnote mt-0.5 text-[var(--ios-label-secondary)]">
                    Ces informations pré-remplissent vos réservations et apparaissent sur votre suivi coach.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="Fermer la fenêtre du profil"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-4">
              <form
                id="member-profile-details-form"
                onSubmit={handleSaveProfile}
                className="space-y-4"
              >
                <PhotoUploadField
                  label="Photo de profil"
                  name={fullName}
                  photoUrl={photoUrl}
                  onChange={setPhotoUrl}
                  stacked
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="my-member-firstname"
                      className="block text-[13px] font-semibold text-black dark:text-white"
                    >
                      Prénom *
                    </label>
                    <input
                      id="my-member-firstname"
                      type="text"
                      required
                      minLength={VALIDATION_LIMITS.FIRST_NAME_MIN}
                      maxLength={VALIDATION_LIMITS.FIRST_NAME_MAX}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[rgba(60,60,67,0.4)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:placeholder:text-[rgba(235,235,245,0.4)] dark:focus:border-[#0A84FF]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="my-member-lastname"
                      className="block text-[13px] font-semibold text-black dark:text-white"
                    >
                      Nom *
                    </label>
                    <input
                      id="my-member-lastname"
                      type="text"
                      required
                      minLength={VALIDATION_LIMITS.LAST_NAME_MIN}
                      maxLength={VALIDATION_LIMITS.LAST_NAME_MAX}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[rgba(60,60,67,0.4)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:placeholder:text-[rgba(235,235,245,0.4)] dark:focus:border-[#0A84FF]"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="my-member-email"
                    className="block text-[13px] font-semibold text-black dark:text-white"
                  >
                    Adresse email connectée
                  </label>
                  <input
                    id="my-member-email"
                    type="email"
                    readOnly
                    value={user.email || ''}
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7]/70 px-3.5 text-[15px] text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]/60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="my-member-phone"
                    className="block text-[13px] font-semibold text-black dark:text-white"
                  >
                    Téléphone
                  </label>
                  <input
                    id="my-member-phone"
                    type="tel"
                    maxLength={VALIDATION_LIMITS.PHONE_MAX}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="06 12 34 56 78"
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[rgba(60,60,67,0.4)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:placeholder:text-[rgba(235,235,245,0.4)] dark:focus:border-[#0A84FF]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="my-member-birthdate"
                      className="block text-[13px] font-semibold text-black dark:text-white"
                    >
                      Date de naissance
                    </label>
                    <input
                      id="my-member-birthdate"
                      type="date"
                      min="1900-01-01"
                      max={todayIso}
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <span className="block text-[13px] font-semibold text-black dark:text-white">
                      Âge (auto)
                    </span>
                    <div className="mt-1 flex min-h-[44px] items-center rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7]/70 px-3.5 text-[15px] font-semibold text-black tabular-nums dark:bg-[#2C2C2E]/60 dark:text-white">
                      {computedAge !== null ? `${computedAge} ans` : '—'}
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="my-member-fitness-level"
                    className="block text-[13px] font-semibold text-black dark:text-white"
                  >
                    Niveau sportif
                  </label>
                  <select
                    id="my-member-fitness-level"
                    value={fitnessLevel}
                    onChange={(e) =>
                      setFitnessLevel(e.target.value as FitnessLevel | '')
                    }
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:focus:border-[#0A84FF]"
                  >
                    <option value="">Sélectionner votre niveau</option>
                    {FITNESS_LEVEL_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="my-member-goal"
                    className="block text-[13px] font-semibold text-black dark:text-white"
                  >
                    Objectif sportif
                  </label>
                  <input
                    id="my-member-goal"
                    type="text"
                    maxLength={VALIDATION_LIMITS.GOAL_MAX}
                    value={goal}
                    onChange={(e) => setGoal(e.target.value)}
                    placeholder="Ex. Remise en forme, endurance, mobilité..."
                    className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 text-[15px] text-black placeholder:text-[rgba(60,60,67,0.4)] focus:border-[#007AFF] focus:outline-none dark:bg-[#2C2C2E] dark:text-white dark:placeholder:text-[rgba(235,235,245,0.4)] dark:focus:border-[#0A84FF]"
                  />
                </div>

                {feedback && (
                  <div
                    className={`rounded-[12px] border p-3 text-[13px] ${
                      feedback.type === 'success'
                        ? 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                        : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]'
                    }`}
                  >
                    {feedback.text}
                  </div>
                )}

                <div className="flex flex-col-reverse gap-2.5 pt-2 pb-[env(safe-area-inset-bottom)] sm:flex-row sm:items-center sm:justify-end sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setProfileModalOpen(false)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-[12px] bg-[#F2F2F7] px-5 py-2.5 text-[15px] font-semibold text-black hover:bg-[#E5E5EA] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] cursor-pointer"
                  >
                    Fermer
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-[#0066D6] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="h-4 w-4" aria-hidden="true" />
                    {saving ? 'Enregistrement...' : 'Enregistrer mon profil'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
