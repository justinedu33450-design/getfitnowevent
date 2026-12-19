import { useEffect, useState } from 'react';
import {
  Ban,
  BellRing,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  Dumbbell,
  Footprints,
  MessageSquare,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { HairlineList, HairlineListItem } from './HairlineList';
import {
  MemberCoachAckNotification,
  MemberNotification,
  MemberProgramNotification,
} from '../types';
import {
  formatFrenchDateShort,
  formatFrenchTime,
  isPermanentStartAt,
} from '../utils/dateAndValidation';

interface MemberNotificationsBarProps {
  notifications: MemberNotification[];
  programNotifications?: MemberProgramNotification[];
  coachAckNotifications?: MemberCoachAckNotification[];
  reviewedRegIds?: Set<string>;
  nowMs?: number;
  panelOpen: boolean;
  onClosePanel: () => void;
  onValidateSession: (registrationId: string) => Promise<void>;
  onMarkRead: (notificationId: string) => void;
  onMarkAllRead: () => void;
  onDelete: (notificationId: string) => void;
  onMarkProgramRead?: (notificationId: string) => void;
  onDeleteProgramNotification?: (notificationId: string) => void;
  onOpenProgramNotification?: (notification: MemberProgramNotification) => void;
  onMarkCoachAckRead?: (conversationId: string) => void;
  onOpenCoachAckMessage?: (ack: MemberCoachAckNotification) => void;
  onOpenMyTracking: () => void;
  onOpenReview?: (registrationId: string) => void;
}

export function MemberNotificationsBar({
  notifications,
  programNotifications = [],
  coachAckNotifications = [],
  reviewedRegIds,
  nowMs = Date.now(),
  panelOpen,
  onClosePanel,
  onValidateSession,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onMarkProgramRead,
  onDeleteProgramNotification,
  onOpenProgramNotification,
  onMarkCoachAckRead,
  onOpenCoachAckMessage,
  onOpenMyTracking,
  onOpenReview,
}: MemberNotificationsBarProps) {
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!panelOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClosePanel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [panelOpen, onClosePanel]);

  if (!panelOpen) {
    return null;
  }

  const unread = notifications.filter((n) =>
    n.type === 'event_cancelled' ? !n.read : !n.read && !n.validated
  );
  const unreadCancelled = notifications.filter(
    (n) => n.type === 'event_cancelled' && !n.read
  );
  const unvalidated = notifications.filter(
    (n) => n.type !== 'event_cancelled' && !n.validated
  );
  const unreadPrograms = programNotifications.filter((n) => !n.read);

  const itemsToShow = notifications;
  const programItemsToShow = programNotifications;

  const isCancellationAlert =
    unreadCancelled.length > 0 &&
    unvalidated.length === 0 &&
    unreadPrograms.length === 0;
  const isProgramFocused =
    unreadPrograms.length > 0 &&
    unreadCancelled.length === 0 &&
    unvalidated.length === 0;
  const isAckFocused =
    coachAckNotifications.length > 0 &&
    unreadCancelled.length === 0 &&
    unvalidated.length === 0 &&
    unreadPrograms.length === 0;
  const hasAnyUnread =
    unread.length > 0 ||
    unreadPrograms.length > 0 ||
    coachAckNotifications.length > 0;

  const handleValidate = async (notif: MemberNotification) => {
    setErrorMsg(null);
    setValidatingId(notif.id);
    try {
      await onValidateSession(notif.registrationId);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de valider cette séance pour le moment.'
      );
    } finally {
      setValidatingId(null);
    }
  };

  let headerTitle = 'Notifications adhérent';
  let headerSubtitle =
    'Retrouvez les programmes envoyés par votre coach, les annulations et vos rappels de validation.';

  if (
    unreadPrograms.length > 0 &&
    unreadCancelled.length === 0 &&
    unvalidated.length === 0
  ) {
    headerTitle =
      unreadPrograms.length === 1
        ? unreadPrograms[0].kind === 'program_week'
          ? 'Nouvelle semaine de programme envoyée par votre coach'
          : 'Nouveau programme envoyé par votre coach'
        : `${unreadPrograms.length} nouveaux programmes envoyés par votre coach`;
    headerSubtitle =
      'Consultez votre planning personnalisé dans « Mon suivi » pour découvrir vos séances.';
  } else if (
    unreadPrograms.length > 0 &&
    (unreadCancelled.length > 0 || unvalidated.length > 0)
  ) {
    const parts: string[] = [
      `${unreadPrograms.length} programme${unreadPrograms.length > 1 ? 's' : ''} reçu${unreadPrograms.length > 1 ? 's' : ''}`,
    ];
    if (unreadCancelled.length > 0) {
      parts.push(
        `${unreadCancelled.length} annulation${unreadCancelled.length > 1 ? 's' : ''}`
      );
    }
    if (unvalidated.length > 0) {
      parts.push(
        `${unvalidated.length} séance${unvalidated.length > 1 ? 's' : ''} à valider`
      );
    }
    headerTitle = parts.join(' · ');
    headerSubtitle =
      'Votre coach vous a transmis un programme et d’autres notifications demandent votre attention.';
  } else if (unreadCancelled.length > 0 && unvalidated.length > 0) {
    headerTitle = `${unreadCancelled.length} annulation${unreadCancelled.length > 1 ? 's' : ''} et ${unvalidated.length} séance${unvalidated.length > 1 ? 's' : ''} à valider`;
    headerSubtitle =
      'Un événement auquel vous étiez inscrit a été annulé et des séances terminées attendent votre validation.';
  } else if (unreadCancelled.length > 0) {
    headerTitle =
      unreadCancelled.length === 1
        ? 'Séance annulée par le coach'
        : `${unreadCancelled.length} séances annulées par le coach`;
    headerSubtitle =
      'Votre inscription a été annulée automatiquement (et remboursée si la séance était payante).';
  } else if (isAckFocused) {
    headerTitle =
      coachAckNotifications.length === 1
        ? 'Inscription prise en compte par votre coach'
        : `${coachAckNotifications.length} confirmations d’inscription reçues`;
    headerSubtitle =
      'Votre coach a confirmé la prise en compte de votre participation à la séance.';
  } else if (unvalidated.length > 0) {
    headerTitle =
      unvalidated.length === 1
        ? 'Séance terminée : pensez à valider votre séance'
        : `${unvalidated.length} séances terminées à valider`;
    headerSubtitle =
      'Confirmez votre participation dès la fin de votre séance pour mettre à jour votre suivi.';
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-notifications-modal-title"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/65 p-0 sm:items-center sm:p-4"
      onClick={onClosePanel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[28px] border border-[#14181A]/[0.08] bg-white shadow-2xl dark:border-[#F2F5F5]/[0.09] dark:bg-[#252A2E] sm:max-w-2xl sm:rounded-[28px]"
      >
        <div className="flex flex-col gap-3 border-b border-[#14181A]/[0.08] px-5 py-4 dark:border-[#F2F5F5]/[0.08] sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                isCancellationAlert
                  ? 'bg-[#D63638]/15 text-[#D63638] dark:bg-[#FF7A75]/20 dark:text-[#FF7A75]'
                  : isProgramFocused || isAckFocused
                    ? 'bg-[#B8ECE4] text-[#14181A]'
                    : 'bg-[#F5B951]/25 text-[#B86A00] dark:bg-[#F5B951]/20 dark:text-[#F5B951]'
              }`}
            >
              {isCancellationAlert ? (
                <Ban className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              ) : isProgramFocused ? (
                <Footprints className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              ) : isAckFocused ? (
                <CheckCircle2 className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <BellRing className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="member-notifications-modal-title"
                className={`ios-title-3 ${
                  isCancellationAlert
                    ? 'text-[#D63638] dark:text-[#FF7A75]'
                    : 'text-[#14181A] dark:text-[#F2F5F5]'
                }`}
              >
                {headerTitle}
              </h2>
              <p className="mt-0.5 text-[12px] leading-[17px] text-[#546062] dark:text-[#7E8A8F]">
                {headerSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenMyTracking}
              className="inline-flex min-h-[40px] items-center rounded-full bg-[#14181A]/[0.06] px-3.5 py-2 text-[12px] font-semibold text-[#14181A] hover:bg-[#14181A]/[0.12] dark:bg-[#2C3236] dark:text-[#F2F5F5] dark:hover:bg-[#30373B] whitespace-nowrap cursor-pointer"
            >
              Voir mon suivi
            </button>
            {hasAnyUnread && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#B8ECE4] px-3.5 py-2 text-[12px] font-semibold text-[#14181A] hover:bg-[#C5F1EA] whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Tout marquer comme lu
              </button>
            )}
            <button
              type="button"
              onClick={onClosePanel}
              aria-label="Fermer les notifications"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#14181A]/[0.05] text-[#546062] hover:bg-[#14181A]/[0.1] hover:text-[#14181A] dark:bg-[#2C3236] dark:text-[#9BA4A6] dark:hover:bg-[#30373B] dark:hover:text-[#F2F5F5] cursor-pointer"
            >
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {errorMsg && (
            <div className="mx-4 mt-4 rounded-[16px] border border-rose-300/60 bg-rose-50 px-3.5 py-2.5 text-[12px] text-rose-800 dark:border-[#FF7A75]/40 dark:bg-[#FF7A75]/12 dark:text-[#FF7A75]">
              {errorMsg}
            </div>
          )}

          {itemsToShow.length === 0 &&
          programItemsToShow.length === 0 &&
          coachAckNotifications.length === 0 ? (
            <div className="px-6 py-10 text-center text-[13px] text-[#546062] dark:text-[#7E8A8F]">
              Aucune notification pour le moment.
            </div>
          ) : (
            <HairlineList surface="flush" ariaLabel="Liste de vos notifications">
              {coachAckNotifications.map((ack, idx) => {
                const isLastOverall =
                  idx === coachAckNotifications.length - 1 &&
                  programItemsToShow.length === 0 &&
                  itemsToShow.length === 0;
                return (
                  <HairlineListItem
                    key={ack.id}
                    isLast={isLastOverall}
                    dividerInset="content"
                    active
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#B8ECE4] px-2.5 py-0.5 text-[11px] font-semibold text-[#14181A]">
                            <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                            Inscription prise en compte
                          </span>
                          <span className="text-[12px] font-medium text-[#546062] dark:text-[#9BA4A6]">
                            Coach : {ack.coachName}
                          </span>
                        </div>
                        <p className="text-[14px] font-medium text-[#14181A] dark:text-[#F2F5F5]">
                          {ack.messageText}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {onOpenCoachAckMessage && (
                          <button
                            type="button"
                            onClick={() => onOpenCoachAckMessage(ack)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#B8ECE4] px-3.5 py-1.5 text-[12px] font-semibold text-[#14181A] hover:bg-[#C5F1EA] whitespace-nowrap cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            Voir le message
                          </button>
                        )}
                        {onMarkCoachAckRead && (
                          <button
                            type="button"
                            onClick={() => onMarkCoachAckRead(ack.conversationId)}
                            title="Marquer comme lu"
                            aria-label={`Marquer comme lue la confirmation de ${ack.coachName}`}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14181A]/[0.06] text-[#1F6E65] hover:bg-[#B8ECE4] hover:text-[#14181A] dark:bg-[#2C3236] dark:text-[#B8ECE4] dark:hover:bg-[#B8ECE4] dark:hover:text-[#14181A] cursor-pointer"
                          >
                            <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </HairlineListItem>
                );
              })}

              {programItemsToShow.map((pNotif, idx) => {
                const isLastOverall =
                  idx === programItemsToShow.length - 1 && itemsToShow.length === 0;
                const badgeLabel =
                  pNotif.kind === 'program_week'
                    ? `Semaine ${pNotif.weekNumber ?? 2} envoyée`
                    : pNotif.kind === 'custom_program'
                      ? 'Séance personnalisée'
                      : 'Nouveau programme';

                return (
                  <HairlineListItem
                    key={pNotif.id}
                    isLast={isLastOverall}
                    dividerInset="content"
                    active={!pNotif.read}
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              pNotif.read
                                ? 'bg-[#14181A]/[0.06] text-[#546062] dark:bg-[#2C3236] dark:text-[#7E8A8F]'
                                : 'bg-[#B8ECE4] text-[#14181A]'
                            }`}
                          >
                            {pNotif.kind === 'program_week' ? (
                              <Sparkles className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                            ) : pNotif.kind === 'custom_program' ? (
                              <Dumbbell className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                            ) : (
                              <Footprints className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                            )}
                            {badgeLabel}
                          </span>
                          <span className="text-[14px] font-semibold text-[#14181A] dark:text-[#F2F5F5] truncate">
                            {pNotif.title}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#546062] dark:text-[#9BA4A6]">
                          <span className="inline-flex items-center gap-1 tabular-nums capitalize">
                            <CalendarClock
                              className="h-3.5 w-3.5 text-[#546062] dark:text-[#7E8A8F]"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            Début {formatFrenchDateShort(pNotif.startDate)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Envoyé par {pNotif.coachName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-[#1F6E65] dark:text-[#B8ECE4]">
                            {pNotif.summary}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenProgramNotification) {
                              onOpenProgramNotification(pNotif);
                            } else {
                              onOpenMyTracking();
                            }
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#B8ECE4] px-3.5 py-1.5 text-[12px] font-semibold text-[#14181A] hover:bg-[#C5F1EA] whitespace-nowrap cursor-pointer"
                        >
                          <Footprints className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                          {pNotif.requiresPayment
                            ? 'Voir et régler'
                            : 'Voir mon programme'}
                        </button>

                        {!pNotif.read && onMarkProgramRead && (
                          <button
                            type="button"
                            onClick={() => onMarkProgramRead(pNotif.id)}
                            title="Marquer comme lu"
                            aria-label={`Marquer comme lue la notification pour ${pNotif.title}`}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14181A]/[0.06] text-[#1F6E65] hover:bg-[#B8ECE4] hover:text-[#14181A] dark:bg-[#2C3236] dark:text-[#B8ECE4] dark:hover:bg-[#B8ECE4] dark:hover:text-[#14181A] cursor-pointer"
                          >
                            <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}

                        {onDeleteProgramNotification && (
                          <button
                            type="button"
                            onClick={() => onDeleteProgramNotification(pNotif.id)}
                            title="Masquer la notification"
                            aria-label={`Masquer la notification pour ${pNotif.title}`}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14181A]/[0.05] text-[#546062] hover:bg-[#D63638]/12 hover:text-[#D63638] dark:bg-[#2C3236] dark:text-[#7E8A8F] dark:hover:bg-[#FF7A75]/15 dark:hover:text-[#FF7A75] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  </HairlineListItem>
                );
              })}

              {itemsToShow.map((notif, idx) => {
                const startDate = notif.eventStartAt.toDate();
                const endDate = notif.eventEndAt.toDate();
                const isBusy = validatingId === notif.id;
                const isCancelledNotif = notif.type === 'event_cancelled';

                return (
                  <HairlineListItem
                    key={notif.id}
                    isLast={idx === itemsToShow.length - 1}
                    dividerInset="content"
                    active={!notif.read && !notif.validated}
                  >
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {isCancelledNotif ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#D63638]/14 px-2.5 py-0.5 text-[11px] font-semibold text-[#D63638] dark:bg-[#FF7A75]/18 dark:text-[#FF7A75]">
                              <Ban className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                              Séance annulée
                            </span>
                          ) : notif.validated ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#B8ECE4] px-2.5 py-0.5 text-[11px] font-semibold text-[#14181A]">
                              <CheckCircle2 className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                              Séance validée
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F5B951]/25 px-2.5 py-0.5 text-[11px] font-semibold text-[#9A5800] dark:bg-[#F5B951]/20 dark:text-[#F5B951]">
                              À valider
                            </span>
                          )}
                          <span className="text-[14px] font-semibold text-[#14181A] dark:text-[#F2F5F5] truncate">
                            {notif.eventTitle}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-[#546062] dark:text-[#9BA4A6]">
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <CalendarClock
                              className="h-3.5 w-3.5 text-[#546062] dark:text-[#7E8A8F]"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                            {isPermanentStartAt(notif.eventStartAt) ? (
                              'Accès permanent · Sans date'
                            ) : (
                              <span className="capitalize">
                                {formatFrenchDateShort(startDate)} ·{' '}
                                {endDate.getTime() > startDate.getTime()
                                  ? `${formatFrenchTime(startDate)} – ${formatFrenchTime(endDate)}`
                                  : formatFrenchTime(startDate)}
                              </span>
                            )}
                          </span>
                          {isCancelledNotif ? (
                            <span className="text-[#D63638] dark:text-[#FF7A75] font-medium">
                              Annulée par le coach
                              {notif.coachName ? ` (${notif.coachName})` : ''} · Votre
                              inscription a été annulée
                              {notif.wasPaid
                                ? ' et le remboursement a été enregistré.'
                                : '.'}
                            </span>
                          ) : (
                            !notif.validated && (
                              <span className="text-[#9A5800] dark:text-[#F5B951] font-medium">
                                Pensez à valider la séance que vous venez d’effectuer.
                              </span>
                            )
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isCancelledNotif && !notif.validated && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleValidate(notif)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#B8ECE4] px-3.5 py-1.5 text-[12px] font-semibold text-[#14181A] hover:bg-[#C5F1EA] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                            {isBusy ? 'Validation...' : 'Valider ma séance'}
                          </button>
                        )}

                        {!isCancelledNotif &&
                          notif.validated &&
                          notif.eventEndAt.toMillis() <= nowMs &&
                          onOpenReview &&
                          !reviewedRegIds?.has(notif.registrationId) && (
                            <button
                              type="button"
                              onClick={() => onOpenReview(notif.registrationId)}
                              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#14181A]/[0.06] px-3.5 py-1.5 text-[12px] font-semibold text-[#14181A] hover:bg-[#14181A]/[0.12] dark:bg-[#2C3236] dark:text-[#B8ECE4] dark:hover:bg-[#30373B] whitespace-nowrap cursor-pointer"
                            >
                              <MessageSquare className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                              Donner mon avis
                            </button>
                          )}

                        {isCancelledNotif && !notif.read && (
                          <button
                            type="button"
                            onClick={() => onMarkRead(notif.id)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#D63638]/14 px-3.5 py-1.5 text-[12px] font-semibold text-[#D63638] hover:bg-[#D63638]/20 dark:bg-[#FF7A75]/18 dark:text-[#FF7A75] whitespace-nowrap cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                            Marquer comme lu
                          </button>
                        )}

                        {!isCancelledNotif && !notif.read && !notif.validated && (
                          <button
                            type="button"
                            onClick={() => onMarkRead(notif.id)}
                            title="Marquer comme lu"
                            aria-label={`Marquer comme lue la notification pour ${notif.eventTitle}`}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14181A]/[0.06] text-[#1F6E65] hover:bg-[#B8ECE4] hover:text-[#14181A] dark:bg-[#2C3236] dark:text-[#B8ECE4] dark:hover:bg-[#B8ECE4] dark:hover:text-[#14181A] cursor-pointer"
                          >
                            <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onDelete(notif.id)}
                          title="Supprimer la notification"
                          aria-label={`Supprimer la notification pour ${notif.eventTitle}`}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-[#14181A]/[0.05] text-[#546062] hover:bg-[#D63638]/12 hover:text-[#D63638] dark:bg-[#2C3236] dark:text-[#7E8A8F] dark:hover:bg-[#FF7A75]/15 dark:hover:text-[#FF7A75] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </HairlineListItem>
                );
              })}
            </HairlineList>
          )}
        </div>
      </div>
    </div>
  );
}
