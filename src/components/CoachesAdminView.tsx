import { FormEvent, useMemo, useState } from 'react';
import {
  Award,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  CreditCard,
  FileDown,
  FileText,
  Mail,
  MapPin,
  Phone,
  Power,
  Send,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import { User } from 'firebase/auth';
import {
  CoachAccessRequest,
  CoachAdminInvite,
  CoachAdminRequestStatus,
  CoachAdminUser,
  CoachRole,
  Registration,
  SportEvent,
  VALIDATION_LIMITS,
} from '../types';
import {
  addCoachMember,
  approveCoachAccessRequest,
  deleteCoachAccessRequest,
  deleteCoachAdmin,
  deleteCoachInvite,
  rejectCoachAccessRequest,
  requestCoachAdminPromotion,
  setCoachAdminActive,
  setCoachInviteStatus,
  setCoachRole,
} from '../services/firestoreService';
import {
  downloadEventIcs,
  formatFrenchDateShort,
  formatPriceEuros,
  formatTimeRange,
  getEventDurationMinutes,
  getRegistrationPaymentBadgeInfo,
  isPermanentGeneralEvent,
  isPermanentStartAt,
  isTechnicalGuestEmail,
} from '../utils/dateAndValidation';
import { downloadPaymentReceipt } from '../utils/paymentHelpers';
import {
  getCoachPricingItems,
  hasAnyCoachPricing,
} from '../utils/coachPricingHelpers';
import { ProfileAvatar } from './ProfileAvatar';

interface CoachesAdminViewProps {
  currentAdminUser: User;
  isCoachAdmin: boolean;
  admins: CoachAdminUser[];
  requests: CoachAccessRequest[];
  invites: CoachAdminInvite[];
  myRegistrations?: Registration[];
  events?: SportEvent[];
  nowMs?: number;
  onSelectEvent?: (event: SportEvent) => void;
  onExploreCalendar?: () => void;
  onCancelRegistration?: (registration: Registration) => Promise<void>;
}

export function CoachesAdminView({
  currentAdminUser,
  isCoachAdmin,
  admins,
  requests,
  invites,
  myRegistrations = [],
  events = [],
  nowMs = Date.now(),
  onSelectEvent,
  onExploreCalendar,
  onCancelRegistration,
}: CoachesAdminViewProps) {
  const myAdminRecord = useMemo(
    () => admins.find((a) => a.id === currentAdminUser.uid) ?? null,
    [admins, currentAdminUser.uid]
  );

  const [inspectedCoach, setInspectedCoach] = useState<CoachAdminUser | null>(
    null
  );

  const [nominationName, setNominationName] = useState('');
  const [nominationEmail, setNominationEmail] = useState('');
  const [nominating, setNominating] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteAdminId, setConfirmDeleteAdminId] = useState<string | null>(
    null
  );
  const [confirmDeleteInviteId, setConfirmDeleteInviteId] = useState<
    string | null
  >(null);

  const [requestingAdmin, setRequestingAdmin] = useState(false);
  const [coachBookingsExpanded, setCoachBookingsExpanded] = useState(false);
  const [addCoachExpanded, setAddCoachExpanded] = useState(false);
  const [accessRequestsExpanded, setAccessRequestsExpanded] = useState(false);
  const [adminPromotionsExpanded, setAdminPromotionsExpanded] = useState(false);
  const [confirmCancelRegId, setConfirmCancelRegId] = useState<string | null>(
    null
  );
  const [cancellingRegId, setCancellingRegId] = useState<string | null>(null);
  const [bookingFeedback, setBookingFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const coachEmailLower = (currentAdminUser.email ?? '').trim().toLowerCase();

  const eventsById = useMemo(() => {
    const map = new Map<string, SportEvent>();
    events.forEach((ev) => map.set(ev.id, ev));
    return map;
  }, [events]);

  const ownCoachRegistrations = useMemo(() => {
    return myRegistrations
      .filter((r) => {
        if (r.status !== 'confirmed') return false;
        const emailMatch =
          r.email.trim().toLowerCase() === coachEmailLower && !r.isGuest;
        const invitedMatch =
          Boolean(r.isGuest) &&
          (r.invitedByEmail ?? '').trim().toLowerCase() === coachEmailLower;
        return emailMatch || invitedMatch;
      })
      .sort((a, b) => a.eventStartAt.toMillis() - b.eventStartAt.toMillis());
  }, [myRegistrations, coachEmailLower]);

  const upcomingCoachRegistrations = useMemo(
    () =>
      ownCoachRegistrations.filter((r) => {
        const matchedEvent = eventsById.get(r.eventId) ?? null;
        const isPerm = matchedEvent
          ? isPermanentGeneralEvent(matchedEvent)
          : isPermanentStartAt(r.eventStartAt);
        return isPerm || r.eventStartAt.toMillis() > nowMs;
      }),
    [ownCoachRegistrations, eventsById, nowMs]
  );

  const pastCoachRegistrations = useMemo(
    () =>
      ownCoachRegistrations
        .filter((r) => {
          const matchedEvent = eventsById.get(r.eventId) ?? null;
          const isPerm = matchedEvent
            ? isPermanentGeneralEvent(matchedEvent)
            : isPermanentStartAt(r.eventStartAt);
          return !isPerm && r.eventStartAt.toMillis() <= nowMs;
        })
        .sort((a, b) => b.eventStartAt.toMillis() - a.eventStartAt.toMillis()),
    [ownCoachRegistrations, eventsById, nowMs]
  );

  const handleCancelOwnRegistration = async (reg: Registration) => {
    if (!onCancelRegistration) return;
    setBookingFeedback(null);
    setCancellingRegId(reg.id);
    try {
      await onCancelRegistration(reg);
      setConfirmCancelRegId(null);
      setBookingFeedback({
        type: 'success',
        text: `Votre inscription à « ${reg.eventTitle} » a été annulée.`,
      });
    } catch (err) {
      setBookingFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’annuler cette inscription.',
      });
    } finally {
      setCancellingRegId(null);
    }
  };

  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === 'pending'),
    [requests]
  );

  const pendingAdminPromotions = useMemo(
    () =>
      admins.filter(
        (a) =>
          a.active &&
          !a.isPrimary &&
          a.role === 'coach' &&
          a.adminRequestStatus === 'pending'
      ),
    [admins]
  );

  const processedRequests = useMemo(
    () => requests.filter((r) => r.status !== 'pending'),
    [requests]
  );

  const activeInvites = useMemo(
    () => invites.filter((inv) => inv.status !== 'claimed'),
    [invites]
  );

  const activeCoachesCount = useMemo(
    () => admins.filter((a) => a.active).length,
    [admins]
  );
  const adminCoachesCount = useMemo(
    () =>
      admins.filter((a) => a.active && (a.isPrimary || a.role === 'coach_admin'))
        .length,
    [admins]
  );

  const handleNominate = async (e: FormEvent) => {
    e.preventDefault();
    if (!isCoachAdmin) return;
    setFeedback(null);
    setNominating(true);
    try {
      const outcome = await addCoachMember({
        email: nominationEmail,
        displayName: nominationName,
        adminUser: currentAdminUser,
        existingAdmins: admins,
        existingRequests: requests,
        existingInvites: invites,
      });
      setNominationName('');
      setNominationEmail('');
      if (outcome === 'activated_existing') {
        setFeedback({
          type: 'success',
          text: 'Ce coach existait déjà et son compte vient d’être réactivé (rôle inchangé).',
        });
      } else if (outcome === 'approved_request') {
        setFeedback({
          type: 'success',
          text: 'La demande d’accès correspondante a été approuvée avec le rôle Coach (non administrateur).',
        });
      } else {
        setFeedback({
          type: 'success',
          text: 'Coach ajouté : il recevra le rôle Coach (non administrateur) dès sa connexion avec cette adresse email (après validation de son email).',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’ajouter ce coach.',
      });
    } finally {
      setNominating(false);
    }
  };

  const handleApproveRequest = async (req: CoachAccessRequest) => {
    if (!isCoachAdmin) return;
    setFeedback(null);
    setBusyId(req.id);
    try {
      await approveCoachAccessRequest({
        request: req,
        adminUser: currentAdminUser,
      });
      setFeedback({
        type: 'success',
        text: `${req.displayName} (${req.email}) a été accepté en tant que coach (rôle standard, non administrateur).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la validation de la demande.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSetCoachRole = async (
    target: CoachAdminUser,
    role: CoachRole,
    adminRequestStatus: CoachAdminRequestStatus = 'none'
  ) => {
    if (!isCoachAdmin) return;
    setFeedback(null);
    setBusyId(target.id);
    try {
      await setCoachRole({
        targetAdmin: target,
        role,
        adminRequestStatus,
        currentAdminUid: currentAdminUser.uid,
      });
      if (role === 'coach_admin') {
        setFeedback({
          type: 'success',
          text: `${target.displayName} a été nommé coach administrateur.`,
        });
      } else if (adminRequestStatus === 'rejected') {
        setFeedback({
          type: 'success',
          text: `La demande d’administration de ${target.displayName} a été refusée.`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `Les droits administrateur de ${target.displayName} ont été retirés (rôle Coach conservé).`,
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de modifier le rôle de ce coach.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestAdminPromotion = async () => {
    setFeedback(null);
    setRequestingAdmin(true);
    try {
      await requestCoachAdminPromotion(currentAdminUser.uid);
      setFeedback({
        type: 'success',
        text: 'Votre demande pour devenir coach administrateur a été transmise aux coachs administrateurs.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’envoyer la demande administrateur.',
      });
    } finally {
      setRequestingAdmin(false);
    }
  };

  const handleRejectRequest = async (req: CoachAccessRequest) => {
    setFeedback(null);
    setBusyId(req.id);
    try {
      await rejectCoachAccessRequest({
        requestId: req.id,
        adminUser: currentAdminUser,
      });
      setFeedback({
        type: 'success',
        text: `La demande de ${req.displayName} a été refusée.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Erreur lors du refus de la demande.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleAdminActive = async (target: CoachAdminUser) => {
    setFeedback(null);
    setBusyId(target.id);
    try {
      await setCoachAdminActive({
        targetAdmin: target,
        active: !target.active,
      });
      setFeedback({
        type: 'success',
        text: target.active
          ? `Le coach ${target.displayName} a été désactivé.`
          : `Le coach ${target.displayName} a été réactivé.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de modifier le statut du coach.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteAdmin = async (target: CoachAdminUser) => {
    setFeedback(null);
    setBusyId(target.id);
    try {
      await deleteCoachAdmin({
        targetAdmin: target,
        currentAdminUid: currentAdminUser.uid,
      });
      setConfirmDeleteAdminId(null);
      if (inspectedCoach?.id === target.id) {
        setInspectedCoach(null);
      }
      setFeedback({
        type: 'success',
        text: `Le coach ${target.displayName} a été supprimé de l’application.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de supprimer ce coach.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[var(--ios-separator)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="ios-title-2 font-bold tracking-tight text-[var(--ios-label)] sm:text-[26px]">
            Équipe coachs & fiche personnelle
          </h2>
          <p className="mt-1 text-sm text-[var(--ios-label-secondary)]">
            {isCoachAdmin
              ? `Connecté en tant que coach administrateur (${currentAdminUser.email}) · Personnalisez votre fiche coach et gérez les accès de l’équipe.`
              : `Connecté en tant que coach (${currentAdminUser.email}) · Personnalisez votre fiche coach et consultez l’équipe.`}
          </p>
        </div>
      </div>

      {/* KPI Strip */}
      {isCoachAdmin ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-4">
            <p className="text-xs font-medium text-[var(--ios-label-secondary)]">Coachs actifs</p>
            <p className="mt-1 text-2xl font-bold text-[#248A3D] dark:text-[#30D158] tabular-nums">
              {activeCoachesCount}
            </p>
          </div>
          <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-4">
            <p className="text-xs font-medium text-[var(--ios-label-secondary)]">Administrateurs</p>
            <p className="mt-1 text-2xl font-bold text-[var(--ios-label)] tabular-nums">
              {adminCoachesCount}
            </p>
          </div>
          <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-4">
            <p className="text-xs font-medium text-[var(--ios-label-secondary)]">Demandes en attente</p>
            <p className="mt-1 text-2xl font-bold text-[#C93400] dark:text-[#FF9F0A] tabular-nums">
              {pendingRequests.length + pendingAdminPromotions.length}
            </p>
          </div>
          <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-4">
            <p className="text-xs font-medium text-[var(--ios-label-secondary)]">Invitations en attente</p>
            <p className="mt-1 text-2xl font-bold text-[var(--ios-label)] tabular-nums">
              {activeInvites.filter((i) => i.status === 'pending').length}
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-4">
          <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-4">
            <p className="text-xs font-medium text-[var(--ios-label-secondary)]">Coachs actifs</p>
            <p className="mt-1 text-2xl font-bold text-[#248A3D] dark:text-[#30D158] tabular-nums">
              {activeCoachesCount}
            </p>
          </div>
          <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-4">
            <p className="text-xs font-medium text-[var(--ios-label-secondary)]">Mon statut</p>
            <p className="mt-1 ios-headline text-[var(--ios-label)]">
              {myAdminRecord?.adminRequestStatus === 'pending'
                ? 'Coach (admin demandé)'
                : 'Coach'}
            </p>
          </div>
        </div>
      )}

      {/* Section: Coach's own event registrations (without mixing with Adhérent directory) */}
      <div className="mt-6 rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setCoachBookingsExpanded((prev) => !prev)}
            className="flex flex-1 items-center gap-3 text-left cursor-pointer"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="ios-headline text-[var(--ios-label)]">
                  Mes inscriptions aux événements
                </h3>
                <span className="inline-flex items-center rounded-[8px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E] px-2 py-0.5 text-xs font-semibold text-[var(--ios-label)] tabular-nums">
                  {upcomingCoachRegistrations.length} à venir
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)]">
                Consultez ou annulez les séances auxquelles vous êtes inscrit en tant que participant, sans créer de fiche adhérent.
              </p>
            </div>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] text-[var(--ios-label-secondary)]">
              {coachBookingsExpanded ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
          </button>

          {onExploreCalendar && (
            <button
              type="button"
              onClick={onExploreCalendar}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-3.5 py-1.5 text-xs font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] dark:hover:bg-[#0A84FF]/25 cursor-pointer transition-colors"
            >
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              Voir le calendrier
            </button>
          )}
        </div>

        {coachBookingsExpanded && (
          <div className="mt-4 border-t border-[var(--ios-separator)] pt-4 space-y-4">
            {bookingFeedback && (
              <div
                className={`rounded-[12px] border p-3 text-xs font-medium ${
                  bookingFeedback.type === 'success'
                    ? 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                    : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]'
                }`}
              >
                {bookingFeedback.text}
              </div>
            )}

            {ownCoachRegistrations.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-[var(--ios-separator)] p-6 text-center">
                <p className="text-sm font-medium text-[var(--ios-label)]">
                  Vous n’êtes inscrit à aucun événement pour le moment.
                </p>
                <p className="mt-1 text-xs text-[var(--ios-label-secondary)]">
                  Vous pouvez vous inscrire librement à n’importe quelle séance depuis le calendrier ou la liste des séances.
                </p>
              </div>
            ) : (
              <>
                {upcomingCoachRegistrations.length > 0 && (
                  <div className="space-y-2.5">
                    <p className="text-xs font-semibold text-[var(--ios-label-secondary)]">
                      Séances à venir ({upcomingCoachRegistrations.length})
                    </p>
                    {upcomingCoachRegistrations.map((reg) => {
                      const matchedEvent = eventsById.get(reg.eventId) ?? null;
                      const isPermanentReg = matchedEvent
                        ? isPermanentGeneralEvent(matchedEvent)
                        : isPermanentStartAt(reg.eventStartAt);
                      const startDate = reg.eventStartAt.toDate();
                      const payInfo = getRegistrationPaymentBadgeInfo(reg);
                      const canCancel =
                        Boolean(onCancelRegistration) &&
                        !reg.attended &&
                        (isPermanentReg || reg.eventStartAt.toMillis() > nowMs);
                      const hasReceipt =
                        (reg.amountCents ?? 0) > 0 && Boolean(reg.paymentReference);

                      return (
                        <div
                          key={reg.id}
                          className="rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E] p-3.5"
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-semibold text-sm text-[var(--ios-label)] truncate">
                                  {reg.eventTitle}
                                </p>
                                {reg.isGuest && (
                                  <span className="inline-flex items-center rounded-[8px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
                                    Invité : {reg.firstName} {reg.lastName}
                                  </span>
                                )}
                                {payInfo.status !== 'free' && (
                                  <span className="inline-flex items-center rounded-[8px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-2 py-0.5 text-[11px] font-semibold text-[var(--ios-label)] tabular-nums">
                                    {payInfo.shortLabel}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 flex items-center gap-1.5 text-xs text-[var(--ios-label-secondary)] tabular-nums">
                                <Clock className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0" aria-hidden="true" />
                                {isPermanentReg ? (
                                  'Accès permanent · Sans date · Accessible partout'
                                ) : (
                                  <span className="capitalize">
                                    {formatFrenchDateShort(startDate)} ·{' '}
                                    {formatTimeRange(
                                      startDate,
                                      matchedEvent
                                        ? getEventDurationMinutes(matchedEvent)
                                        : (reg.eventDurationMinutes ?? 60)
                                    )}
                                    {matchedEvent?.city ? ` · ${matchedEvent.city}` : ''}
                                  </span>
                                )}
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                              {matchedEvent && onSelectEvent && (
                                <button
                                  type="button"
                                  onClick={() => onSelectEvent(matchedEvent)}
                                  className="min-h-[38px] rounded-[10px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3 py-1.5 text-xs font-medium text-[var(--ios-label)] hover:bg-black/5 dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                                >
                                  Détails
                                </button>
                              )}
                              {matchedEvent && !isPermanentReg && (
                                <button
                                  type="button"
                                  onClick={() => downloadEventIcs(matchedEvent)}
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3 py-1.5 text-xs font-medium text-[var(--ios-label)] hover:bg-black/5 dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                                >
                                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                  .ics
                                </button>
                              )}
                              {matchedEvent && hasReceipt && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    downloadPaymentReceipt({
                                      event: matchedEvent,
                                      memberName: `${reg.firstName} ${reg.lastName}`.trim(),
                                      memberEmail: isTechnicalGuestEmail(reg.email)
                                        ? reg.invitedByEmail || ''
                                        : reg.email,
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
                                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3 py-1.5 text-xs font-medium text-[var(--ios-label)] hover:bg-black/5 dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                                >
                                  <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                                  Reçu
                                </button>
                              )}
                              {canCancel &&
                                (confirmCancelRegId === reg.id ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={cancellingRegId === reg.id}
                                      onClick={() =>
                                        void handleCancelOwnRegistration(reg)
                                      }
                                      className="min-h-[38px] rounded-[10px] bg-[#FF3B30] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer transition-colors"
                                    >
                                      {cancellingRegId === reg.id
                                        ? 'Annulation...'
                                        : 'Confirmer'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={cancellingRegId === reg.id}
                                      onClick={() => setConfirmCancelRegId(null)}
                                      className="min-h-[38px] rounded-[10px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-2.5 py-1.5 text-xs text-[var(--ios-label)] cursor-pointer"
                                    >
                                      Non
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmCancelRegId(reg.id)}
                                    className="inline-flex min-h-[38px] items-center gap-1 rounded-[10px] border border-[#FF3B30]/30 bg-white dark:bg-[#1C1C1E] px-3 py-1.5 text-xs font-semibold text-[#D70015] dark:border-[#FF453A]/35 dark:text-[#FF6961] hover:bg-[#FF3B30]/10 dark:hover:bg-[#FF453A]/15 cursor-pointer transition-colors"
                                  >
                                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                    Annuler
                                  </button>
                                ))}
                            </div>
                          </div>
                          {confirmCancelRegId === reg.id &&
                            reg.paymentStatus === 'paid' &&
                            (reg.amountCents ?? 0) > 0 && (
                              <p className="mt-2 text-[11px] text-[#D70015] dark:text-[#FF6961]">
                                Le règlement de {formatPriceEuros(reg.amountCents ?? 0)} sera marqué comme remboursé.
                              </p>
                            )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {pastCoachRegistrations.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-xs font-semibold text-[var(--ios-label-secondary)]">
                      Historique récent ({pastCoachRegistrations.length})
                    </p>
                    <div className="space-y-2">
                      {pastCoachRegistrations.slice(0, 6).map((reg) => {
                        const startDate = reg.eventStartAt.toDate();
                        const matchedEvent = eventsById.get(reg.eventId) ?? null;
                        return (
                          <div
                            key={reg.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#2C2C2E] px-3.5 py-2.5 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-semibold text-[var(--ios-label)]">
                                {reg.eventTitle}
                              </span>
                              <span className="ml-2 text-[var(--ios-label-secondary)] tabular-nums">
                                {isPermanentStartAt(reg.eventStartAt)
                                  ? 'Accès permanent'
                                  : formatFrenchDateShort(startDate)}
                              </span>
                              {reg.isGuest && (
                                <span className="ml-2 text-[#007AFF] dark:text-[#0A84FF]">
                                  (Invité : {reg.firstName} {reg.lastName})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-semibold ${
                                  reg.attended
                                    ? 'text-[#248A3D] dark:text-[#30D158]'
                                    : 'text-[var(--ios-label-secondary)]'
                                }`}
                              >
                                {reg.attended ? 'Présent' : 'Terminée'}
                              </span>
                              {matchedEvent && onSelectEvent && (
                                <button
                                  type="button"
                                  onClick={() => onSelectEvent(matchedEvent)}
                                  className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] hover:underline cursor-pointer"
                                >
                                  Voir
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* Section 0c: Standard Coach Admin Status & Promotion Request */}
      {!isCoachAdmin && myAdminRecord && (
        <div className="mt-6 rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-[var(--ios-label-secondary)]">
                <Shield className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="ios-headline text-[var(--ios-label)]">
                  Droits d’administration
                </h3>
                <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)]">
                  Vous disposez actuellement du rôle <strong>Coach</strong>. Seul un coach administrateur peut accepter ou refuser de vous nommer administrateur.
                </p>
                {myAdminRecord.adminRequestStatus === 'pending' && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#C93400] dark:text-[#FF9F0A]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    Demande en attente de validation par un coach administrateur.
                  </p>
                )}
                {myAdminRecord.adminRequestStatus === 'rejected' && (
                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#D70015] dark:text-[#FF6961]">
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Votre précédente demande de nomination administrateur a été refusée.
                  </p>
                )}
              </div>
            </div>

            {myAdminRecord.adminRequestStatus !== 'pending' && (
              <button
                type="button"
                disabled={requestingAdmin}
                onClick={() => void handleRequestAdminPromotion()}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] dark:bg-[#0A84FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0062CC] dark:hover:bg-[#0070E0] disabled:opacity-60 cursor-pointer transition-colors"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                {requestingAdmin
                  ? 'Envoi...'
                  : 'Demander le rôle administrateur'}
              </button>
            )}
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`mt-5 rounded-[12px] border p-3.5 text-sm font-medium ${
            feedback.type === 'success'
              ? 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
              : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Section 1: Add a new Coach (Coach Admin only — added as standard Coach, NOT admin) */}
      {isCoachAdmin && (
        <div className="mt-6 rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-5">
          <div
            className={`flex items-start justify-between gap-3 ${
              addCoachExpanded
                ? 'border-b border-[var(--ios-separator)] pb-4'
                : ''
            }`}
          >
            <button
              type="button"
              onClick={() => setAddCoachExpanded((prev) => !prev)}
              aria-expanded={addCoachExpanded}
              aria-controls="add-coach-form"
              className="flex flex-1 items-start gap-3 text-left min-w-0 cursor-pointer"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
                <UserPlus className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="ios-headline text-[var(--ios-label)]">
                  Ajouter un coach
                </h3>
                <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)]">
                  Ajoutez un nouveau coach par son nom et son adresse email. Il reçoit automatiquement le rôle <strong>Coach</strong> (sans droits administrateur). Seul un coach administrateur pourra ensuite accepter ou refuser de le nommer administrateur.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setAddCoachExpanded((prev) => !prev)}
              aria-expanded={addCoachExpanded}
              aria-controls="add-coach-form"
              aria-label={
                addCoachExpanded
                  ? 'Replier le formulaire d’ajout de coach'
                  : 'Déplier le formulaire d’ajout de coach'
              }
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${
                  addCoachExpanded ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          </div>

          {addCoachExpanded && (
          <form
            id="add-coach-form"
            onSubmit={handleNominate}
            className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-end"
          >
            <div className="sm:col-span-4">
              <label
                htmlFor="nominate-name"
                className="block text-xs font-semibold text-[var(--ios-label)]"
              >
                Nom complet *
              </label>
              <input
                id="nominate-name"
                type="text"
                required
                minLength={VALIDATION_LIMITS.DISPLAY_NAME_MIN}
                maxLength={VALIDATION_LIMITS.DISPLAY_NAME_MAX}
                value={nominationName}
                onChange={(e) => setNominationName(e.target.value)}
                placeholder="Ex. Julien Moreau"
                className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E] px-3 text-sm text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="nominate-email"
                className="block text-xs font-semibold text-[var(--ios-label)]"
              >
                Adresse email *
              </label>
              <input
                id="nominate-email"
                type="email"
                required
                maxLength={VALIDATION_LIMITS.EMAIL_MAX}
                value={nominationEmail}
                onChange={(e) => setNominationEmail(e.target.value)}
                placeholder="coach.partenaire@exemple.fr"
                className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E] px-3 text-sm text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:bg-white dark:focus:border-[#0A84FF] dark:focus:bg-[#1C1C1E] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={nominating}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] dark:bg-[#0A84FF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0062CC] dark:hover:bg-[#0070E0] disabled:opacity-60 cursor-pointer transition-colors"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                {nominating ? 'Ajout en cours...' : 'Ajouter ce coach'}
              </button>
            </div>
          </form>
          )}
        </div>
      )}

      {/* Section 2: Incoming Access Requests & Admin Promotion Requests (Coach Admin only) */}
      {isCoachAdmin && (
        <div className="mt-6 rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-5 space-y-5">
          {/* 2a. New coach access requests */}
          <div>
            <div
              className={`flex items-start justify-between gap-3 ${
                accessRequestsExpanded
                  ? 'border-b border-[var(--ios-separator)] pb-4'
                  : ''
              }`}
            >
              <button
                type="button"
                onClick={() => setAccessRequestsExpanded((prev) => !prev)}
                aria-expanded={accessRequestsExpanded}
                aria-controls="coach-access-requests-panel"
                className="flex flex-1 flex-wrap items-center justify-between gap-2 text-left min-w-0 cursor-pointer"
              >
                <div className="min-w-0">
                  <h3 className="ios-headline text-[var(--ios-label)]">
                    Demandes d’accès de nouveaux coachs
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)]">
                    Seul un coach administrateur peut accepter ou refuser un nouveau coach. L’acceptation attribue le rôle Coach (non administrateur).
                  </p>
                </div>
                {pendingRequests.length > 0 && (
                  <span className="text-xs font-semibold text-[#C93400] dark:text-[#FF9F0A] tabular-nums shrink-0">
                    {pendingRequests.length} en attente
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAccessRequestsExpanded((prev) => !prev)}
                aria-expanded={accessRequestsExpanded}
                aria-controls="coach-access-requests-panel"
                aria-label={
                  accessRequestsExpanded
                    ? 'Replier les demandes d’accès de nouveaux coachs'
                    : 'Déplier les demandes d’accès de nouveaux coachs'
                }
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    accessRequestsExpanded ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {accessRequestsExpanded && (
            <div id="coach-access-requests-panel">
            {pendingRequests.length === 0 ? (
              <div className="py-5 text-center text-sm text-[var(--ios-label-secondary)]">
                Aucune demande d’accès coach en attente pour le moment.
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {pendingRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col gap-3 rounded-[12px] border border-[#FF9500]/30 bg-[#FF9500]/10 dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/12 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--ios-label)]">
                          {req.displayName}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C93400] dark:text-[#FF9F0A]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          En attente
                        </span>
                      </div>
                      <p className="flex items-center gap-1.5 text-xs text-[var(--ios-label-secondary)] break-all">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-[var(--ios-label-tertiary)]" aria-hidden="true" />
                        {req.email}
                      </p>
                      {req.message && (
                        <p className="text-xs text-[var(--ios-label)] bg-white dark:bg-[#1C1C1E] rounded-[10px] border border-[var(--ios-separator)] p-2">
                          « {req.message} »
                        </p>
                      )}
                      {req.createdAt && (
                        <p className="text-[11px] text-[var(--ios-label-secondary)] tabular-nums">
                          Reçue le {formatFrenchDateShort(req.createdAt.toDate())}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleApproveRequest(req)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[12px] bg-[#34C759] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#248A3D] dark:bg-[#30D158] dark:text-black dark:hover:bg-[#34C759] disabled:opacity-60 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Accepter comme coach
                      </button>
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => void handleRejectRequest(req)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3.5 py-2 text-xs font-medium text-[var(--ios-label)] hover:bg-[#FF3B30]/10 dark:hover:bg-[#FF453A]/15 hover:text-[#D70015] dark:hover:text-[#FF6961] hover:border-[#FF3B30]/35 dark:hover:border-[#FF453A]/35 disabled:opacity-60 cursor-pointer transition-colors"
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Refuser
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {processedRequests.length > 0 && (
              <div className="mt-4 border-t border-[var(--ios-separator)] pt-4">
                <p className="text-xs font-semibold text-[var(--ios-label-secondary)] mb-2.5">
                  Historique des demandes d’accès traitées
                </p>
                <div className="space-y-2">
                  {processedRequests.map((req) => (
                    <div
                      key={req.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-semibold text-[var(--ios-label)]">
                          {req.displayName}
                        </span>{' '}
                        <span className="text-[var(--ios-label-secondary)]">({req.email})</span>
                        {req.reviewedByEmail && (
                          <span className="text-[var(--ios-label-secondary)]">
                            {' '}
                            · par {req.reviewedByEmail}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={`font-semibold ${
                            req.status === 'approved'
                              ? 'text-[#248A3D] dark:text-[#30D158]'
                              : 'text-[#D70015] dark:text-[#FF6961]'
                          }`}
                        >
                          {req.status === 'approved' ? 'Approuvée' : 'Refusée'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void deleteCoachAccessRequest(req.id)}
                          aria-label={`Effacer la demande de ${req.displayName}`}
                          title="Effacer de l’historique"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] text-[var(--ios-label-secondary)] hover:text-[#D70015] dark:hover:text-[#FF6961] cursor-pointer transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            </div>
            )}
          </div>

          {/* 2b. Pending admin promotion requests */}
          <div className="border-t border-[var(--ios-separator)] pt-5">
            <div
              className={`flex items-start justify-between gap-3 ${
                adminPromotionsExpanded ? 'pb-3' : ''
              }`}
            >
              <button
                type="button"
                onClick={() => setAdminPromotionsExpanded((prev) => !prev)}
                aria-expanded={adminPromotionsExpanded}
                aria-controls="coach-admin-promotions-panel"
                className="flex flex-1 flex-wrap items-center justify-between gap-2 text-left min-w-0 cursor-pointer"
              >
                <div className="min-w-0">
                  <h4 className="text-sm font-bold text-[var(--ios-label)]">
                    Demandes de nomination administrateur
                  </h4>
                  <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)]">
                    Acceptez ou refusez de nommer un coach existant comme coach administrateur.
                  </p>
                </div>
                {pendingAdminPromotions.length > 0 && (
                  <span className="text-xs font-semibold text-[#C93400] dark:text-[#FF9F0A] tabular-nums shrink-0">
                    {pendingAdminPromotions.length} en attente
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAdminPromotionsExpanded((prev) => !prev)}
                aria-expanded={adminPromotionsExpanded}
                aria-controls="coach-admin-promotions-panel"
                aria-label={
                  adminPromotionsExpanded
                    ? 'Replier les demandes de nomination administrateur'
                    : 'Déplier les demandes de nomination administrateur'
                }
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    adminPromotionsExpanded ? 'rotate-180' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {adminPromotionsExpanded && (
            <div id="coach-admin-promotions-panel">
            {pendingAdminPromotions.length === 0 ? (
              <p className="py-3 text-center text-xs text-[var(--ios-label-secondary)]">
                Aucune demande de rôle administrateur en attente.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingAdminPromotions.map((coach) => (
                  <div
                    key={coach.id}
                    className="flex flex-col gap-3 rounded-[12px] border border-[#FF9500]/30 bg-[#FF9500]/10 dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/12 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ProfileAvatar
                        name={coach.displayName}
                        photoUrl={coach.photoUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[var(--ios-label)] truncate">
                          {coach.displayName}
                        </p>
                        <p className="text-xs text-[var(--ios-label-secondary)] break-all">
                          {coach.email}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === coach.id}
                        onClick={() =>
                          void handleSetCoachRole(coach, 'coach_admin', 'none')
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] bg-[#34C759] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#248A3D] dark:bg-[#30D158] dark:text-black dark:hover:bg-[#34C759] disabled:opacity-60 cursor-pointer transition-colors"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        Accepter administrateur
                      </button>
                      <button
                        type="button"
                        disabled={busyId === coach.id}
                        onClick={() =>
                          void handleSetCoachRole(coach, 'coach', 'rejected')
                        }
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3 py-1.5 text-xs font-medium text-[var(--ios-label)] hover:bg-[#FF3B30]/10 dark:hover:bg-[#FF453A]/15 hover:text-[#D70015] dark:hover:text-[#FF6961] hover:border-[#FF3B30]/35 dark:hover:border-[#FF453A]/35 disabled:opacity-60 cursor-pointer transition-colors"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Refuser
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            </div>
            )}
          </div>
        </div>
      )}

      {/* Section 3: Registered Coaches */}
      <div className="mt-6 rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] p-5">
        <div className="border-b border-[var(--ios-separator)] pb-4">
          <h3 className="ios-headline text-[var(--ios-label)]">
            Coachs de l’application
          </h3>
          <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)]">
            {isCoachAdmin
              ? 'Consultez les fiches de renseignement, nommez ou retirez le rôle administrateur, activez/désactivez ou supprimez l’accès d’un coach.'
              : 'Consultez l’annuaire et les fiches de renseignement des coachs de l’équipe.'}
          </p>
        </div>

        {/* Mobile Cards (< md) */}
        <div className="mt-4 space-y-3 md:hidden">
          {admins.map((admin) => {
            const isSelf = admin.id === currentAdminUser.uid;
            const isProtected = admin.isPrimary;
            const isAdminRole = isProtected || admin.role === 'coach_admin';
            const hasPendingPromo =
              !isAdminRole && admin.adminRequestStatus === 'pending';

            return (
              <div
                key={admin.id}
                className="rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3 min-w-0">
                    <ProfileAvatar
                      name={admin.displayName}
                      photoUrl={admin.photoUrl}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-[var(--ios-label)]">
                          {admin.displayName}
                        </p>
                        {isProtected ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#248A3D] dark:text-[#30D158]">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Admin principal
                          </span>
                        ) : isAdminRole ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#248A3D] dark:text-[#30D158]">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Administrateur
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ios-label-secondary)]">
                            <Shield className="h-3 w-3" aria-hidden="true" />
                            Coach
                          </span>
                        )}
                        {isSelf && (
                          <span className="text-[11px] font-medium text-[var(--ios-label-secondary)]">
                            (Vous)
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)] break-all">
                        {admin.email}
                      </p>
                      {isCoachAdmin && hasPendingPromo && (
                        <p className="mt-1 text-[11px] font-semibold text-[#C93400] dark:text-[#FF9F0A]">
                          Demande à devenir administrateur
                        </p>
                      )}
                      {admin.specialty && (
                        <p className="mt-1 text-xs font-medium text-[var(--ios-label)]">
                          {admin.specialty}
                        </p>
                      )}
                      {(admin.city || admin.phone) && (
                        <p className="mt-0.5 text-[11px] text-[var(--ios-label-secondary)] tabular-nums">
                          {[admin.city, admin.phone].filter(Boolean).join(' · ')}
                        </p>
                      )}
                      {getCoachPricingItems(admin.pricing).length > 0 && (
                        <p className="mt-1 text-[11px] font-semibold text-[#248A3D] dark:text-[#30D158] tabular-nums">
                          {getCoachPricingItems(admin.pricing)
                            .slice(0, 3)
                            .map((p) => `${p.shortLabel} ${p.formattedPrice}`)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 text-xs font-semibold ${
                      admin.active ? 'text-[#248A3D] dark:text-[#30D158]' : 'text-[#D70015] dark:text-[#FF6961]'
                    }`}
                  >
                    {admin.active ? 'Actif' : 'Désactivé'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--ios-separator)] pt-3">
                  <button
                    type="button"
                    onClick={() => setInspectedCoach(admin)}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3 py-2 text-xs font-medium text-[var(--ios-label)] hover:bg-black/5 dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    Fiche
                  </button>

                  {isCoachAdmin && !isProtected && !isSelf && (
                    <>
                      {!isAdminRole ? (
                        hasPendingPromo ? (
                          <>
                            <button
                              type="button"
                              disabled={busyId === admin.id}
                              onClick={() =>
                                void handleSetCoachRole(admin, 'coach_admin', 'none')
                              }
                              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[12px] bg-[#34C759] px-3 py-2 text-xs font-semibold text-white hover:bg-[#248A3D] dark:bg-[#30D158] dark:text-black dark:hover:bg-[#34C759] cursor-pointer transition-colors"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              Accepter admin
                            </button>
                            <button
                              type="button"
                              disabled={busyId === admin.id}
                              onClick={() =>
                                void handleSetCoachRole(admin, 'coach', 'rejected')
                              }
                              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 px-3 py-2 text-xs font-semibold text-[#D70015] dark:text-[#FF6961] hover:bg-[#FF3B30]/15 cursor-pointer transition-colors"
                            >
                              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              Refuser admin
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === admin.id}
                            onClick={() =>
                              void handleSetCoachRole(admin, 'coach_admin', 'none')
                            }
                            className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[12px] border border-[#007AFF]/25 bg-[#007AFF]/10 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 px-3 py-2 text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/15 cursor-pointer transition-colors"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Nommer admin
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === admin.id}
                          onClick={() =>
                            void handleSetCoachRole(admin, 'coach', 'none')
                          }
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3 py-2 text-xs font-medium text-[var(--ios-label)] hover:bg-black/5 dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                        >
                          <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                          Retirer admin
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId === admin.id}
                        onClick={() => void handleToggleAdminActive(admin)}
                        className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-[12px] border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                          admin.active
                            ? 'border-[#FF9500]/30 bg-[#FF9500]/12 text-[#C93400] dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A] hover:bg-[#FF9500]/20'
                            : 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158] hover:bg-[#34C759]/20'
                        }`}
                      >
                        <Power className="h-3.5 w-3.5" aria-hidden="true" />
                        {admin.active ? 'Désactiver' : 'Activer'}
                      </button>

                      {confirmDeleteAdminId === admin.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === admin.id}
                            onClick={() => void handleDeleteAdmin(admin)}
                            className="min-h-[42px] rounded-[12px] bg-[#FF3B30] px-3 text-xs font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] cursor-pointer transition-colors"
                          >
                            Confirmer
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAdminId(null)}
                            className="min-h-[42px] rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3 text-xs text-[var(--ios-label)] cursor-pointer"
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteAdminId(admin.id)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3 py-2 text-xs font-medium text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/35 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:hover:border-[#FF453A]/35 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF6961] cursor-pointer transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Supprimer
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table (>= md) */}
        <div className="mt-4 hidden overflow-x-auto rounded-[12px] border border-[var(--ios-separator)] md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E] text-xs font-semibold text-[var(--ios-label-secondary)]">
              <tr>
                <th className="px-4 py-3">Coach & Spécialité</th>
                <th className="px-4 py-3">Coordonnées</th>
                <th className="px-4 py-3">Rôle & Statut</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ios-separator)]">
              {admins.map((admin) => {
                const isSelf = admin.id === currentAdminUser.uid;
                const isProtected = admin.isPrimary;
                const isAdminRole = isProtected || admin.role === 'coach_admin';
                const hasPendingPromo =
                  !isAdminRole && admin.adminRequestStatus === 'pending';

                return (
                  <tr key={admin.id} className="hover:bg-[#F2F2F7]/60 dark:hover:bg-[#2C2C2E]/60 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ProfileAvatar
                          name={admin.displayName}
                          photoUrl={admin.photoUrl}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--ios-label)]">
                              {admin.displayName}
                            </span>
                            {isSelf && (
                              <span className="text-xs text-[var(--ios-label-secondary)]">(Vous)</span>
                            )}
                          </div>
                          {(admin.specialty || admin.certifications) && (
                            <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)] truncate max-w-xs">
                              {[admin.specialty, admin.certifications]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                          {getCoachPricingItems(admin.pricing).length > 0 && (
                            <p className="mt-0.5 text-[11px] font-semibold text-[#248A3D] dark:text-[#30D158] truncate max-w-xs tabular-nums">
                              {getCoachPricingItems(admin.pricing)
                                .slice(0, 3)
                                .map((p) => `${p.shortLabel} ${p.formattedPrice}`)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[var(--ios-label-secondary)]">
                      <p>{admin.email}</p>
                      {(admin.city || admin.phone) && (
                        <p className="mt-0.5 text-[11px] text-[var(--ios-label-secondary)] tabular-nums">
                          {[admin.city, admin.region, admin.phone]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        {isProtected ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#248A3D] dark:text-[#30D158]">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Admin principal
                          </span>
                        ) : isAdminRole ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#248A3D] dark:text-[#30D158]">
                            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            Administrateur
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ios-label)]">
                            <Shield className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)]" aria-hidden="true" />
                            Coach
                          </span>
                        )}
                        <span
                          className={`text-[11px] font-semibold ${
                            admin.active ? 'text-[#248A3D] dark:text-[#30D158]' : 'text-[#D70015] dark:text-[#FF6961]'
                          }`}
                        >
                          {admin.active ? 'Actif' : 'Désactivé'}
                          {isCoachAdmin && hasPendingPromo
                            ? ' · Demande admin'
                            : ''}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setInspectedCoach(admin)}
                          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border border-[var(--ios-separator)] bg-white dark:bg-[#2C2C2E] px-2.5 py-1 text-xs font-medium text-[var(--ios-label)] hover:bg-[#F2F2F7] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                        >
                          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                          Fiche
                        </button>

                        {isCoachAdmin &&
                          (isProtected ? (
                            <span className="text-xs text-[var(--ios-label-tertiary)]">
                              Protégé
                            </span>
                          ) : isSelf ? (
                            <span className="text-xs text-[var(--ios-label-tertiary)]">
                              Session actuelle
                            </span>
                          ) : (
                            <>
                              {!isAdminRole ? (
                                hasPendingPromo ? (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busyId === admin.id}
                                      onClick={() =>
                                        void handleSetCoachRole(
                                          admin,
                                          'coach_admin',
                                          'none'
                                        )
                                      }
                                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[10px] bg-[#34C759] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#248A3D] dark:bg-[#30D158] dark:text-black dark:hover:bg-[#34C759] cursor-pointer transition-colors"
                                    >
                                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                      Accepter admin
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyId === admin.id}
                                      onClick={() =>
                                        void handleSetCoachRole(
                                          admin,
                                          'coach',
                                          'rejected'
                                        )
                                      }
                                      className="inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 px-2.5 py-1 text-xs font-semibold text-[#D70015] dark:text-[#FF6961] hover:bg-[#FF3B30]/15 cursor-pointer transition-colors"
                                    >
                                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                      Refuser admin
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busyId === admin.id}
                                    onClick={() =>
                                      void handleSetCoachRole(
                                        admin,
                                        'coach_admin',
                                        'none'
                                      )
                                    }
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border border-[#007AFF]/25 bg-[#007AFF]/10 dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 px-2.5 py-1 text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF] hover:bg-[#007AFF]/15 cursor-pointer transition-colors"
                                  >
                                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                    Nommer admin
                                  </button>
                                )
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId === admin.id}
                                  onClick={() =>
                                    void handleSetCoachRole(
                                      admin,
                                      'coach',
                                      'none'
                                    )
                                  }
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white dark:bg-[#2C2C2E] px-2.5 py-1 text-xs font-medium text-[var(--ios-label)] hover:bg-[#F2F2F7] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                                >
                                  <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                                  Retirer admin
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={busyId === admin.id}
                                onClick={() => void handleToggleAdminActive(admin)}
                                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                                  admin.active
                                    ? 'border-[#FF9500]/30 bg-[#FF9500]/12 text-[#C93400] dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A] hover:bg-[#FF9500]/20'
                                    : 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158] hover:bg-[#34C759]/20'
                                }`}
                              >
                                <Power className="h-3.5 w-3.5" aria-hidden="true" />
                                {admin.active ? 'Désactiver' : 'Activer'}
                              </button>

                              {confirmDeleteAdminId === admin.id ? (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busyId === admin.id}
                                    onClick={() => void handleDeleteAdmin(admin)}
                                    className="min-h-[34px] rounded-[10px] bg-[#FF3B30] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] cursor-pointer transition-colors"
                                  >
                                    Confirmer
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteAdminId(null)}
                                    className="min-h-[34px] rounded-[10px] border border-[var(--ios-separator)] bg-white dark:bg-[#2C2C2E] px-2 py-1 text-xs text-[var(--ios-label)] cursor-pointer"
                                  >
                                    Non
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteAdminId(admin.id)}
                                  className="inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white dark:bg-[#2C2C2E] px-2.5 py-1 text-xs font-medium text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/35 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:hover:border-[#FF453A]/35 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF6961] cursor-pointer transition-colors"
                                >
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  Supprimer
                                </button>
                              )}
                            </>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pending Email Invitations (Coach Admin only) */}
        {isCoachAdmin && activeInvites.length > 0 && (
          <div className="mt-6 border-t border-[var(--ios-separator)] pt-5">
            <h4 className="text-xs font-semibold text-[var(--ios-label-secondary)]">
              Invitations en attente de première connexion ({activeInvites.length})
            </h4>
            <div className="mt-3 space-y-2.5">
              {activeInvites.map((invite) => (
                <div
                  key={invite.id}
                  className="flex flex-col gap-3 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-[var(--ios-label)]">
                        {invite.displayName}
                      </span>
                      <span className="text-[11px] font-medium text-[var(--ios-label-secondary)]">
                        · Rôle :{' '}
                        {invite.role === 'coach_admin'
                          ? 'Administrateur'
                          : 'Coach'}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          invite.status === 'pending'
                            ? 'text-[#248A3D] dark:text-[#30D158]'
                            : 'text-[#D70015] dark:text-[#FF6961]'
                        }`}
                      >
                        {invite.status === 'pending'
                          ? 'Active (en attente de connexion)'
                          : 'Désactivée'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)] break-all">
                      {invite.email} · ajouté par {invite.invitedByEmail}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        void setCoachInviteStatus({
                          inviteId: invite.id,
                          status:
                            invite.status === 'pending' ? 'disabled' : 'pending',
                        })
                      }
                      className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[12px] border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                        invite.status === 'pending'
                          ? 'border-[#FF9500]/30 bg-[#FF9500]/12 text-[#C93400] dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A] hover:bg-[#FF9500]/20'
                          : 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158] hover:bg-[#34C759]/20'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      {invite.status === 'pending' ? 'Désactiver' : 'Activer'}
                    </button>

                    {confirmDeleteInviteId === invite.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteCoachInvite(invite.id);
                            setConfirmDeleteInviteId(null);
                          }}
                          className="min-h-[38px] rounded-[12px] bg-[#FF3B30] px-3 text-xs font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] cursor-pointer transition-colors"
                        >
                          Confirmer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteInviteId(null)}
                          className="min-h-[38px] rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-2.5 text-xs text-[var(--ios-label)] cursor-pointer"
                        >
                          Non
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteInviteId(invite.id)}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] px-3 py-1.5 text-xs font-medium text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/35 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:hover:border-[#FF453A]/35 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF6961] cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Supprimer
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Coach Info Sheet Detail Modal */}
      {inspectedCoach && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="coach-sheet-modal-title"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
          onClick={() => setInspectedCoach(null)}
        >
          <div
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] shadow-2xl sm:rounded-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mt-2.5 h-1 w-9 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />
            <div className="flex items-start justify-between gap-4 border-b border-[var(--ios-separator)] p-4 sm:p-5">
              <div className="flex items-center gap-3.5 min-w-0">
                <ProfileAvatar
                  name={inspectedCoach.displayName}
                  photoUrl={inspectedCoach.photoUrl}
                  size="lg"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#007AFF] dark:text-[#0A84FF]">
                    Fiche de renseignement coach
                  </p>
                  <h3
                    id="coach-sheet-modal-title"
                    className="mt-0.5 ios-title-3 font-bold text-[var(--ios-label)] truncate"
                  >
                    {inspectedCoach.displayName}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedCoach(null)}
                aria-label="Fermer"
                className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:hover:bg-[#2C2C2E] cursor-pointer transition-colors"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4 p-4 sm:p-5 text-sm">
              <div className="space-y-2.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] dark:bg-[#2C2C2E] p-4 text-xs text-[var(--ios-label)]">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4 text-[var(--ios-label-secondary)] shrink-0" aria-hidden="true" />
                  <span className="break-all">{inspectedCoach.email}</span>
                </div>
                {inspectedCoach.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-[var(--ios-label-secondary)] shrink-0" aria-hidden="true" />
                    <span className="tabular-nums">{inspectedCoach.phone}</span>
                  </div>
                )}
                {(inspectedCoach.city || inspectedCoach.region) && (
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[var(--ios-label-secondary)] shrink-0" aria-hidden="true" />
                    <span>
                      {[inspectedCoach.city, inspectedCoach.region]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                )}
                {inspectedCoach.certifications && (
                  <div className="flex items-center gap-2">
                    <Award className="h-4 w-4 text-[var(--ios-label-secondary)] shrink-0" aria-hidden="true" />
                    <span>{inspectedCoach.certifications}</span>
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-[var(--ios-label-secondary)]">
                  Spécialités sportives
                </p>
                <p className="mt-1 text-sm text-[var(--ios-label)]">
                  {inspectedCoach.specialty?.trim() || 'Non renseignées'}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-[var(--ios-label-secondary)]">
                  Présentation & approche
                </p>
                <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-[var(--ios-label-secondary)]">
                  {inspectedCoach.bio?.trim() ||
                    'Aucune présentation renseignée pour le moment.'}
                </p>
              </div>

              <div className="rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-3.5 dark:bg-[#2C2C2E]">
                <div className="flex items-center gap-1.5">
                  <CreditCard
                    className="h-3.5 w-3.5 text-[#007AFF] dark:text-[#0A84FF]"
                    aria-hidden="true"
                  />
                  <p className="text-xs font-bold text-[var(--ios-label)]">
                    Tarifs proposés par ce coach
                  </p>
                </div>
                {hasAnyCoachPricing(inspectedCoach.pricing) ? (
                  <div className="mt-2.5 space-y-2">
                    {getCoachPricingItems(inspectedCoach.pricing).length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        {getCoachPricingItems(inspectedCoach.pricing).map((item) => (
                          <div
                            key={item.key}
                            className="flex items-center justify-between gap-2 rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1.5 text-xs dark:bg-[#1C1C1E]"
                          >
                            <span className="text-[var(--ios-label-secondary)] truncate">
                              {item.label}
                            </span>
                            <span className="font-bold text-[#248A3D] dark:text-[#30D158] tabular-nums shrink-0">
                              {item.formattedPrice}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {inspectedCoach.pricing?.pricingNotes?.trim() && (
                      <p className="whitespace-pre-line text-xs leading-relaxed text-[var(--ios-label-secondary)]">
                        {inspectedCoach.pricing.pricingNotes.trim()}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="mt-1.5 text-xs text-[var(--ios-label-secondary)]">
                    Tarifs personnalisés non renseignés (tarifs standards appliqués par défaut).
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
