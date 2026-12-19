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
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-0 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
      onClick={onClosePanel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[24px] border border-[var(--ios-separator)] bg-white shadow-2xl dark:bg-[#1C1C1E] sm:max-w-2xl sm:rounded-[24px]"
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        <div className="flex flex-col gap-3 border-b border-[var(--ios-separator)] bg-[#F2F2F7] px-5 py-4 dark:bg-[#1C1C1E] sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] ${
                isCancellationAlert
                  ? 'bg-[#FF3B30]/12 text-[#FF3B30] dark:bg-[#FF453A]/15 dark:text-[#FF453A]'
                  : isProgramFocused || isAckFocused
                    ? 'bg-[#34C759]/12 text-[#248A3D] dark:bg-[#30D158]/15 dark:text-[#30D158]'
                    : 'bg-[#FF9500]/12 text-[#B25000] dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]'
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
                className={`ios-headline ${
                  isCancellationAlert
                    ? 'text-[#D70015] dark:text-[#FF453A]'
                    : 'text-black dark:text-white'
                }`}
              >
                {headerTitle}
              </h2>
              <p className="mt-0.5 ios-footnote text-[var(--ios-label-secondary)]">
                {headerSubtitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenMyTracking}
              className="inline-flex min-h-[44px] items-center rounded-[12px] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] hover:bg-black/5 dark:bg-[#2C2C2E] dark:text-[#0A84FF] dark:hover:bg-[#3A3A3C] whitespace-nowrap cursor-pointer"
            >
              Voir mon suivi
            </button>
            {hasAnyUnread && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-white px-3.5 py-2 text-[13px] font-semibold text-black hover:bg-black/5 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                Tout marquer comme lu
              </button>
            )}
            <button
              type="button"
              onClick={onClosePanel}
              aria-label="Fermer les notifications"
              className="inline-flex h-11 w-11 items-center justify-center rounded-[12px] bg-white text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto bg-[#F2F2F7] p-4 dark:bg-black sm:p-5">
          {errorMsg && (
            <div className="mb-3 rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 px-3.5 py-2.5 text-[13px] text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF453A]">
              {errorMsg}
            </div>
          )}

          {itemsToShow.length === 0 &&
          programItemsToShow.length === 0 &&
          coachAckNotifications.length === 0 ? (
            <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white px-4 py-10 text-center ios-footnote text-[var(--ios-label-secondary)] dark:bg-[#1C1C1E]">
              Aucune notification pour le moment.
            </div>
          ) : (
            <div className="space-y-2.5">
            {coachAckNotifications.map((ack) => (
              <div
                key={ack.id}
                className="flex flex-col gap-3 rounded-[16px] border border-[#34C759]/35 bg-white px-4 py-3.5 dark:border-[#30D158]/35 dark:bg-[#1C1C1E] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#34C759]/12 px-2 py-0.5 text-[11px] font-semibold text-[#248A3D] dark:bg-[#30D158]/15 dark:text-[#30D158]">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Inscription prise en compte
                    </span>
                    <span className="text-[13px] font-medium text-[var(--ios-label-secondary)]">
                      Coach : {ack.coachName}
                    </span>
                  </div>
                  <p className="text-[15px] font-medium text-black dark:text-white">
                    {ack.messageText}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {onOpenCoachAckMessage && (
                    <button
                      type="button"
                      onClick={() => onOpenCoachAckMessage(ack)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3.5 py-2 text-[13px] font-semibold text-white hover:opacity-90 dark:bg-[#0A84FF] whitespace-nowrap cursor-pointer"
                    >
                      <MessageSquare className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      Voir le message
                    </button>
                  )}
                  {onMarkCoachAckRead && (
                    <button
                      type="button"
                      onClick={() => onMarkCoachAckRead(ack.conversationId)}
                      title="Marquer comme lu"
                      aria-label={`Marquer comme lue la confirmation de ${ack.coachName}`}
                      className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[#34C759] hover:bg-[#34C759]/15 dark:bg-[#2C2C2E] dark:text-[#30D158] cursor-pointer"
                    >
                      <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            ))}

            {programItemsToShow.map((pNotif) => {
              const badgeLabel =
                pNotif.kind === 'program_week'
                  ? `Semaine ${pNotif.weekNumber ?? 2} envoyée`
                  : pNotif.kind === 'custom_program'
                    ? 'Séance personnalisée'
                    : 'Nouveau programme';

              return (
                <div
                  key={pNotif.id}
                  className={`flex flex-col gap-3 rounded-[16px] border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                    pNotif.read
                      ? 'border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]'
                      : 'border-[#007AFF]/40 bg-white dark:border-[#0A84FF]/45 dark:bg-[#1C1C1E]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-[8px] px-2 py-0.5 text-[11px] font-semibold ${
                          pNotif.read
                            ? 'bg-[#F2F2F7] text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]'
                            : 'bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]'
                        }`}
                      >
                        {pNotif.kind === 'program_week' ? (
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                        ) : pNotif.kind === 'custom_program' ? (
                          <Dumbbell className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Footprints className="h-3 w-3" aria-hidden="true" />
                        )}
                        {badgeLabel}
                      </span>
                      <span className="text-[15px] font-semibold text-black dark:text-white truncate">
                        {pNotif.title}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--ios-label-secondary)]">
                      <span className="inline-flex items-center gap-1 tabular-nums capitalize">
                        <CalendarClock
                          className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)]"
                          aria-hidden="true"
                        />
                        Début {formatFrenchDateShort(pNotif.startDate)}
                      </span>
                      <span>Envoyé par {pNotif.coachName}</span>
                      <span className="text-[#248A3D] dark:text-[#30D158] font-medium">
                        {pNotif.summary}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (onOpenProgramNotification) {
                          onOpenProgramNotification(pNotif);
                        } else {
                          onOpenMyTracking();
                        }
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-3.5 py-2 text-[13px] font-semibold text-white hover:opacity-90 dark:bg-[#0A84FF] whitespace-nowrap cursor-pointer"
                    >
                      <Footprints className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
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
                        className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[#34C759] hover:bg-[#34C759]/15 dark:bg-[#2C2C2E] dark:text-[#30D158] cursor-pointer"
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
                        className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:bg-[#FF3B30]/12 hover:text-[#FF3B30] dark:bg-[#2C2C2E] dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF453A] cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {itemsToShow.map((notif) => {
              const startDate = notif.eventStartAt.toDate();
              const endDate = notif.eventEndAt.toDate();
              const isBusy = validatingId === notif.id;
              const isCancelledNotif = notif.type === 'event_cancelled';

              return (
                <div
                  key={notif.id}
                  className={`flex flex-col gap-3 rounded-[16px] border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                    isCancelledNotif
                      ? notif.read
                        ? 'border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]'
                        : 'border-[#FF3B30]/40 bg-white dark:border-[#FF453A]/45 dark:bg-[#1C1C1E]'
                      : notif.validated || notif.read
                        ? 'border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]'
                        : 'border-[#FF9500]/45 bg-white dark:border-[#FF9F0A]/45 dark:bg-[#1C1C1E]'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {isCancelledNotif ? (
                        <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#FF3B30]/12 px-2 py-0.5 text-[11px] font-semibold text-[#D70015] dark:bg-[#FF453A]/15 dark:text-[#FF453A]">
                          <Ban className="h-3 w-3" aria-hidden="true" />
                          Séance annulée
                        </span>
                      ) : notif.validated ? (
                        <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#34C759]/12 px-2 py-0.5 text-[11px] font-semibold text-[#248A3D] dark:bg-[#30D158]/15 dark:text-[#30D158]">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Séance validée
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-[8px] bg-[#FF9500]/12 px-2 py-0.5 text-[11px] font-semibold text-[#B25000] dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]">
                          À valider
                        </span>
                      )}
                      <span className="text-[15px] font-semibold text-black dark:text-white truncate">
                        {notif.eventTitle}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--ios-label-secondary)]">
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <CalendarClock
                          className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)]"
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
                        <span className="text-[#D70015] dark:text-[#FF453A] font-medium">
                          Annulée par le coach
                          {notif.coachName ? ` (${notif.coachName})` : ''} · Votre
                          inscription a été annulée
                          {notif.wasPaid
                            ? ' et le remboursement a été enregistré.'
                            : '.'}
                        </span>
                      ) : (
                        !notif.validated && (
                          <span className="text-[#B25000] dark:text-[#FF9F0A] font-medium">
                            Pensez à valider la séance que vous venez d’effectuer.
                          </span>
                        )
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {!isCancelledNotif && !notif.validated && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleValidate(notif)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#34C759] px-3.5 py-2 text-[13px] font-semibold text-white hover:opacity-90 dark:bg-[#30D158] dark:text-black disabled:opacity-60 whitespace-nowrap cursor-pointer"
                      >
                        <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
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
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF]/12 px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/20 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquare className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          Donner mon avis
                        </button>
                      )}

                    {isCancelledNotif && !notif.read && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(notif.id)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#FF3B30]/12 px-3.5 py-2 text-[13px] font-semibold text-[#D70015] hover:bg-[#FF3B30]/20 dark:bg-[#FF453A]/15 dark:text-[#FF453A] whitespace-nowrap cursor-pointer"
                      >
                        <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                        Marquer comme lu
                      </button>
                    )}

                    {!isCancelledNotif && !notif.read && !notif.validated && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(notif.id)}
                        title="Marquer comme lu"
                        aria-label={`Marquer comme lue la notification pour ${notif.eventTitle}`}
                        className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[#34C759] hover:bg-[#34C759]/15 dark:bg-[#2C2C2E] dark:text-[#30D158] cursor-pointer"
                      >
                        <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDelete(notif.id)}
                      title="Supprimer la notification"
                      aria-label={`Supprimer la notification pour ${notif.eventTitle}`}
                      className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:bg-[#FF3B30]/12 hover:text-[#FF3B30] dark:bg-[#2C2C2E] dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF453A] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
