import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Cake,
  CalendarClock,
  Check,
  CheckCheck,
  CheckCircle2,
  CreditCard,
  Dumbbell,
  Gauge,
  Heart,
  MessageSquare,
  Star,
  Trash2,
  UserCheck,
  UserCog,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  CoachNotification,
  CoachNotificationType,
  SportEvent,
} from '../types';
import {
  formatFrenchDateShort,
  formatFrenchTime,
  isPermanentStartAt,
} from '../utils/dateAndValidation';

type NotificationCategoryFilter =
  | 'all'
  | 'unread'
  | 'events'
  | 'members'
  | 'messages';

interface CoachNotificationsBarProps {
  notifications: CoachNotification[];
  events: SportEvent[];
  panelOpen: boolean;
  onClosePanel: () => void;
  onMarkRead: (notificationId: string) => void;
  onAcknowledgeNotification?: (
    notification: CoachNotification
  ) => Promise<{ sent: boolean; messageText: string }>;
  onMarkAllRead: () => void;
  onDelete: (notificationId: string) => void;
  onOpenEventRoster: (eventId: string) => void;
  onOpenMemberProfile?: (notification: CoachNotification) => void;
  onOpenMemberConversation?: (notification: CoachNotification) => void;
}

const EVENT_TYPES = new Set<CoachNotificationType>([
  'new_registration',
  'registration_cancelled',
  'session_validated',
  'event_review',
  'event_liked',
]);

const MEMBER_TRACKING_TYPES = new Set<CoachNotificationType>([
  'profile_updated',
  'referent_coach_changed',
  'custom_session_completed',
  'custom_session_paid',
  'program_paid',
  'vma_submitted',
  'program_session_completed',
  'session_rescheduled',
  'member_birthday',
]);

function getNotificationCategory(
  type: CoachNotificationType
): 'events' | 'members' | 'messages' {
  if (type === 'member_message') return 'messages';
  if (EVENT_TYPES.has(type)) return 'events';
  if (MEMBER_TRACKING_TYPES.has(type)) return 'members';
  return 'events';
}

interface NotificationVisualMeta {
  label: string;
  badgeClass: string;
  showEventTime: boolean;
  icon: typeof Bell;
}

function getNotificationMeta(
  type: CoachNotificationType
): NotificationVisualMeta {
  switch (type) {
    case 'new_registration':
      return {
        label: 'Nouvel inscrit',
        badgeClass:
          'border-[#34C759]/25 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]',
        showEventTime: true,
        icon: UserPlus,
      };
    case 'registration_cancelled':
      return {
        label: 'Désinscription',
        badgeClass:
          'border-[#FF3B30]/25 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/15 dark:text-[#FF453A]',
        showEventTime: true,
        icon: UserMinus,
      };
    case 'session_validated':
      return {
        label: 'Séance validée',
        badgeClass:
          'border-[#34C759]/25 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]',
        showEventTime: true,
        icon: CheckCircle2,
      };
    case 'event_review':
      return {
        label: 'Avis adhérent',
        badgeClass:
          'border-[#FF9500]/25 bg-[#FF9500]/10 text-[#B25000] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]',
        showEventTime: true,
        icon: Star,
      };
    case 'event_liked':
      return {
        label: 'J’aime',
        badgeClass:
          'border-[#FF3B30]/25 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/15 dark:text-[#FF453A]',
        showEventTime: true,
        icon: Heart,
      };
    case 'member_message':
      return {
        label: 'Message reçu',
        badgeClass:
          'border-[#007AFF]/25 bg-[#007AFF]/10 text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]',
        showEventTime: false,
        icon: MessageSquare,
      };
    case 'profile_updated':
      return {
        label: 'Profil modifié',
        badgeClass:
          'border-[#5856D6]/25 bg-[#5856D6]/10 text-[#5856D6] dark:border-[#5E5CE6]/30 dark:bg-[#5E5CE6]/15 dark:text-[#5E5CE6]',
        showEventTime: false,
        icon: UserCog,
      };
    case 'referent_coach_changed':
      return {
        label: 'Coach référent',
        badgeClass:
          'border-[#007AFF]/25 bg-[#007AFF]/10 text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]',
        showEventTime: false,
        icon: UserCheck,
      };
    case 'custom_session_completed':
      return {
        label: 'Séance réalisée',
        badgeClass:
          'border-[#34C759]/25 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]',
        showEventTime: true,
        icon: Dumbbell,
      };
    case 'custom_session_paid':
      return {
        label: 'Séance réglée',
        badgeClass:
          'border-[#FF9500]/25 bg-[#FF9500]/10 text-[#B25000] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]',
        showEventTime: true,
        icon: CreditCard,
      };
    case 'program_paid':
      return {
        label: 'Programme réglé',
        badgeClass:
          'border-[#FF9500]/25 bg-[#FF9500]/10 text-[#B25000] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]',
        showEventTime: false,
        icon: CreditCard,
      };
    case 'vma_submitted':
      return {
        label: 'Test VMA',
        badgeClass:
          'border-[#5856D6]/25 bg-[#5856D6]/10 text-[#5856D6] dark:border-[#5E5CE6]/30 dark:bg-[#5E5CE6]/15 dark:text-[#5E5CE6]',
        showEventTime: false,
        icon: Gauge,
      };
    case 'program_session_completed':
      return {
        label: 'Séance programme',
        badgeClass:
          'border-[#34C759]/25 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]',
        showEventTime: false,
        icon: Activity,
      };
    case 'session_rescheduled':
      return {
        label: 'Séance déplacée',
        badgeClass:
          'border-[#007AFF]/25 bg-[#007AFF]/10 text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]',
        showEventTime: true,
        icon: CalendarClock,
      };
    case 'member_birthday':
      return {
        label: 'Anniversaire',
        badgeClass:
          'border-[#FF9500]/30 bg-[#FF9500]/12 text-[#B25000] dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]',
        showEventTime: false,
        icon: Cake,
      };
    default:
      return {
        label: 'Activité',
        badgeClass:
          'border-[var(--ios-separator)] bg-[#F2F2F7] text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]',
        showEventTime: false,
        icon: Bell,
      };
  }
}

export function CoachNotificationsBar({
  notifications,
  events,
  panelOpen,
  onClosePanel,
  onMarkRead,
  onAcknowledgeNotification,
  onMarkAllRead,
  onDelete,
  onOpenEventRoster,
  onOpenMemberProfile,
  onOpenMemberConversation,
}: CoachNotificationsBarProps) {
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] =
    useState<NotificationCategoryFilter>('all');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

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

  const counts = useMemo(() => {
    let unread = 0;
    let eventsCount = 0;
    let membersCount = 0;
    let messagesCount = 0;
    notifications.forEach((n) => {
      if (!n.read) unread += 1;
      const cat = getNotificationCategory(n.type);
      if (cat === 'events') eventsCount += 1;
      else if (cat === 'members') membersCount += 1;
      else if (cat === 'messages') messagesCount += 1;
    });
    return {
      all: notifications.length,
      unread,
      events: eventsCount,
      members: membersCount,
      messages: messagesCount,
    };
  }, [notifications]);

  const filteredNotifications = useMemo(() => {
    if (categoryFilter === 'all') return notifications;
    if (categoryFilter === 'unread') {
      return notifications.filter((n) => !n.read);
    }
    return notifications.filter(
      (n) => getNotificationCategory(n.type) === categoryFilter
    );
  }, [notifications, categoryFilter]);

  if (!panelOpen) {
    return null;
  }

  const unread = notifications.filter((n) => !n.read);
  const activeEventIds = new Set(events.map((e) => e.id));

  const handleAcknowledgeClick = async (notif: CoachNotification) => {
    setFeedback(null);
    if (notif.type !== 'new_registration' || !onAcknowledgeNotification) {
      onMarkRead(notif.id);
      return;
    }
    setAcknowledgingId(notif.id);
    try {
      const result = await onAcknowledgeNotification(notif);
      setFeedback({
        type: 'success',
        text: result.sent
          ? `Notification envoyée à ${notif.memberName} : « ${result.messageText} »`
          : `Inscription de ${notif.memberName} marquée comme lue.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’envoyer la notification à l’adhérent.',
      });
    } finally {
      setAcknowledgingId(null);
    }
  };

  const filterTabs: Array<{
    key: NotificationCategoryFilter;
    label: string;
    count: number;
  }> = [
    { key: 'all', label: 'Toutes', count: counts.all },
    { key: 'unread', label: 'Non lues', count: counts.unread },
    { key: 'events', label: 'Événements', count: counts.events },
    { key: 'members', label: 'Suivi & Profil', count: counts.members },
    { key: 'messages', label: 'Messages', count: counts.messages },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="coach-notifications-modal-title"
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-0 backdrop-blur-md dark:bg-black/70 sm:items-center sm:p-4"
      onClick={onClosePanel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[24px] border border-[var(--ios-separator)] bg-white shadow-2xl dark:bg-[#1C1C1E] sm:max-w-2xl sm:rounded-[24px]"
      >
        {/* Mobile grabber */}
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-black/15 dark:bg-white/20 sm:hidden" />

        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-[var(--ios-separator)] bg-[#F2F2F7] px-5 py-4 dark:bg-[#1C1C1E] sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#007AFF]/12 text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
              <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="coach-notifications-modal-title"
                className="ios-headline text-black dark:text-white"
              >
                {unread.length > 0
                  ? unread.length === 1
                    ? '1 nouvelle activité adhérent'
                    : `${unread.length} nouvelles activités adhérents`
                  : 'Notifications d’activité adhérents'}
              </h2>
              <p className="mt-0.5 ios-footnote text-[var(--ios-label-secondary)]">
                Inscriptions, annulations, validations, avis, paiements, messages, tests VMA, anniversaires et mises à jour de profil.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            {unread.length > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-white px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] hover:bg-black/5 dark:bg-[#2C2C2E] dark:text-[#0A84FF] dark:hover:bg-[#3A3A3C] whitespace-nowrap cursor-pointer"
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

        {/* Filter bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[var(--ios-separator)] bg-white px-4 py-2.5 dark:bg-[#1C1C1E] sm:px-5">
          {filterTabs.map((tab) => {
            const isActive = categoryFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[12px] px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#007AFF] text-white dark:bg-[#0A84FF]'
                    : 'bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:text-black dark:bg-[#2C2C2E] dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums rounded-[6px] px-1.5 py-0.5 text-[11px] font-bold ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-white text-black dark:bg-[#1C1C1E] dark:text-white'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-[#F2F2F7] p-4 dark:bg-black sm:p-5">
          {filteredNotifications.length === 0 ? (
            <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white px-4 py-10 text-center ios-footnote text-[var(--ios-label-secondary)] dark:bg-[#1C1C1E]">
              {notifications.length === 0
                ? 'Aucune notification d’activité adhérent pour le moment.'
                : 'Aucune notification dans cette catégorie.'}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredNotifications.map((notif) => {
                const meta = getNotificationMeta(notif.type);
                const TypeIcon = meta.icon;
                const eventDate = notif.eventStartAt?.toDate?.() ?? new Date();
                const createdDate = notif.createdAt?.toDate?.() ?? eventDate;
                const eventStillActive =
                  EVENT_TYPES.has(notif.type) && activeEventIds.has(notif.eventId);
                const isBirthday = notif.type === 'member_birthday';

                return (
                  <div
                    key={notif.id}
                    className={`flex flex-col gap-3 rounded-[16px] border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                      notif.read
                        ? 'border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]'
                        : isBirthday
                          ? 'border-[#FF9500]/45 bg-white shadow-xs dark:border-[#FF9F0A]/45 dark:bg-[#1C1C1E]'
                          : 'border-[#007AFF]/40 bg-white shadow-xs dark:border-[#0A84FF]/45 dark:bg-[#1C1C1E]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          <TypeIcon className="h-3 w-3" aria-hidden="true" />
                          {meta.label}
                        </span>
                        {!notif.read && (
                          <span
                            title="Non lue"
                            className="inline-block h-2 w-2 rounded-full bg-[#FF3B30] dark:bg-[#FF453A]"
                          />
                        )}
                        <span className="text-[15px] font-semibold text-black dark:text-white">
                          {notif.memberName}
                        </span>
                        <span className="text-[13px] text-[var(--ios-label-secondary)] truncate">
                          ({notif.memberEmail})
                        </span>
                        {notif.invitedByName && (
                          <span className="inline-flex items-center rounded-[8px] bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
                            Invité par {notif.invitedByName}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--ios-label-secondary)]">
                        <span className="font-medium text-black dark:text-white">
                          {notif.eventTitle}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <CalendarClock
                            className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)]"
                            aria-hidden="true"
                          />
                          {meta.showEventTime ? (
                            isPermanentStartAt(notif.eventStartAt) ? (
                              'Accès permanent · Sans date'
                            ) : (
                              <span className="capitalize">
                                {formatFrenchDateShort(eventDate)} à {formatFrenchTime(eventDate)}
                              </span>
                            )
                          ) : (
                            <span className="capitalize">
                              {formatFrenchDateShort(createdDate)} à {formatFrenchTime(createdDate)}
                            </span>
                          )}
                        </span>
                      </div>

                      {notif.details && (
                        <p className="text-[13px] leading-relaxed text-[var(--ios-label-secondary)]">
                          {notif.details}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isBirthday ? (
                        <>
                          {onOpenMemberConversation && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!notif.read) onMarkRead(notif.id);
                                onOpenMemberConversation(notif);
                              }}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#FF9500]/12 px-3.5 py-2 text-[13px] font-semibold text-[#B25000] hover:bg-[#FF9500]/20 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A] whitespace-nowrap cursor-pointer"
                            >
                              <Cake className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                              Souhaiter
                            </button>
                          )}
                          {onOpenMemberProfile && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!notif.read) onMarkRead(notif.id);
                                onOpenMemberProfile(notif);
                              }}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-semibold text-black hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] whitespace-nowrap cursor-pointer"
                            >
                              <UserCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                              Fiche
                            </button>
                          )}
                        </>
                      ) : eventStillActive ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!notif.read) onMarkRead(notif.id);
                            onOpenEventRoster(notif.eventId);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF]/12 px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/20 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] whitespace-nowrap cursor-pointer"
                        >
                          <Users className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          Voir les inscrits
                        </button>
                      ) : notif.type === 'member_message' &&
                        onOpenMemberConversation ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!notif.read) onMarkRead(notif.id);
                            onOpenMemberConversation(notif);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF]/12 px-3.5 py-2 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/20 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquare className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          Ouvrir la discussion
                        </button>
                      ) : onOpenMemberProfile ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!notif.read) onMarkRead(notif.id);
                            onOpenMemberProfile(notif);
                          }}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-semibold text-black hover:bg-black/10 dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-[#3A3A3C] whitespace-nowrap cursor-pointer"
                        >
                          <UserCheck className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                          Fiche adhérent
                        </button>
                      ) : null}

                      {!notif.read && (
                        <button
                          type="button"
                          disabled={acknowledgingId === notif.id}
                          onClick={() => void handleAcknowledgeClick(notif)}
                          title={
                            notif.type === 'new_registration'
                              ? 'Marquer comme lu et notifier l’adhérent'
                              : 'Marquer comme lu'
                          }
                          aria-label={
                            notif.type === 'new_registration'
                              ? `Marquer comme lue la notification de ${notif.memberName} et notifier l’adhérent`
                              : `Marquer comme lue la notification de ${notif.memberName}`
                          }
                          className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#34C759]/12 text-[#248A3D] hover:bg-[#34C759]/20 disabled:opacity-60 dark:bg-[#30D158]/15 dark:text-[#30D158] cursor-pointer"
                        >
                          <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDelete(notif.id)}
                        title="Supprimer la notification"
                        aria-label={`Supprimer la notification de ${notif.memberName}`}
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

          {feedback && (
            <div
              className={`mt-3 flex items-center justify-between gap-3 rounded-[12px] border px-3.5 py-2.5 text-[13px] ${
                feedback.type === 'error'
                  ? 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF453A]'
                  : 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Fermer le message de confirmation"
                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
