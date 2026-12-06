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
          'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]',
        showEventTime: true,
        icon: UserPlus,
      };
    case 'registration_cancelled':
      return {
        label: 'Désinscription',
        badgeClass:
          'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
        showEventTime: true,
        icon: UserMinus,
      };
    case 'session_validated':
      return {
        label: 'Séance validée',
        badgeClass:
          'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]',
        showEventTime: true,
        icon: CheckCircle2,
      };
    case 'event_review':
      return {
        label: 'Avis adhérent',
        badgeClass:
          'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
        showEventTime: true,
        icon: Star,
      };
    case 'event_liked':
      return {
        label: 'J’aime',
        badgeClass:
          'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
        showEventTime: true,
        icon: Heart,
      };
    case 'member_message':
      return {
        label: 'Message reçu',
        badgeClass:
          'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
        showEventTime: false,
        icon: MessageSquare,
      };
    case 'profile_updated':
      return {
        label: 'Profil modifié',
        badgeClass:
          'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
        showEventTime: false,
        icon: UserCog,
      };
    case 'referent_coach_changed':
      return {
        label: 'Coach référent',
        badgeClass:
          'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
        showEventTime: false,
        icon: UserCheck,
      };
    case 'custom_session_completed':
      return {
        label: 'Séance réalisée',
        badgeClass:
          'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]',
        showEventTime: true,
        icon: Dumbbell,
      };
    case 'custom_session_paid':
      return {
        label: 'Séance réglée',
        badgeClass:
          'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
        showEventTime: true,
        icon: CreditCard,
      };
    case 'program_paid':
      return {
        label: 'Programme réglé',
        badgeClass:
          'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
        showEventTime: false,
        icon: CreditCard,
      };
    case 'vma_submitted':
      return {
        label: 'Test VMA',
        badgeClass:
          'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300',
        showEventTime: false,
        icon: Gauge,
      };
    case 'program_session_completed':
      return {
        label: 'Séance programme',
        badgeClass:
          'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80]',
        showEventTime: false,
        icon: Activity,
      };
    case 'session_rescheduled':
      return {
        label: 'Séance déplacée',
        badgeClass:
          'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
        showEventTime: true,
        icon: CalendarClock,
      };
    case 'member_birthday':
      return {
        label: 'Anniversaire',
        badgeClass:
          'border-rose-200 bg-gradient-to-r from-rose-50 via-amber-50 to-pink-50 text-rose-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-200',
        showEventTime: false,
        icon: Cake,
      };
    default:
      return {
        label: 'Activité',
        badgeClass:
          'border-slate-200 bg-slate-50 text-slate-700 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#A3A3A3]',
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
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs dark:bg-black/75 sm:items-center sm:p-4"
      onClick={onClosePanel}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-t-[20px] border border-slate-200 bg-white shadow-2xl dark:border-[#262626] dark:bg-[#161616] sm:max-w-2xl sm:rounded-[20px]"
      >
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-slate-100 bg-emerald-50/70 px-5 py-4 dark:border-[#262626] dark:bg-[#1A1A1A] sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-emerald-100 text-emerald-800 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]">
              <Bell className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="coach-notifications-modal-title"
                className="font-display text-base font-bold text-slate-900 dark:text-[#E5E5E5]"
              >
                {unread.length > 0
                  ? unread.length === 1
                    ? '1 nouvelle activité adhérent'
                    : `${unread.length} nouvelles activités adhérents`
                  : 'Notifications d’activité adhérents'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-[#A3A3A3]">
                Inscriptions, annulations, validations, avis, paiements, messages, tests VMA, anniversaires et mises à jour de profil.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            {unread.length > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 dark:border-[#4ADE80]/30 dark:bg-[#1F1F1F] dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/15 whitespace-nowrap cursor-pointer"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Tout marquer comme lu
              </button>
            )}
            <button
              type="button"
              onClick={onClosePanel}
              aria-label="Fermer les notifications"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#A3A3A3] dark:hover:bg-[#262626] dark:hover:text-[#E5E5E5] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 dark:border-[#262626] dark:bg-[#141414] sm:px-5">
          {filterTabs.map((tab) => {
            const isActive = categoryFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setCategoryFilter(tab.key)}
                className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'border-emerald-300 bg-emerald-600 text-white dark:border-[#4ADE80]/40 dark:bg-[#4ADE80] dark:text-[#0F172A]'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#A3A3A3] dark:hover:bg-[#262626]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums rounded-[6px] px-1.5 py-0.2 text-[10px] font-bold ${
                    isActive
                      ? 'bg-white/20 text-white dark:bg-[#0F172A]/15 dark:text-[#0F172A]'
                      : 'bg-slate-100 text-slate-700 dark:bg-[#262626] dark:text-[#E5E5E5]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {filteredNotifications.length === 0 ? (
            <div className="rounded-[12px] border border-slate-200/80 bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#8E8E8E]">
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
                    className={`flex flex-col gap-2.5 rounded-[12px] border px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between ${
                      notif.read
                        ? 'border-slate-200 bg-white/85 dark:border-[#262626] dark:bg-[#1F1F1F]/70'
                        : isBirthday
                          ? 'border-amber-300 bg-gradient-to-r from-amber-50/60 via-rose-50/40 to-white shadow-2xs dark:border-amber-500/45 dark:from-amber-950/30 dark:via-rose-950/20 dark:to-[#1F1F1F]'
                          : 'border-emerald-300 bg-emerald-50/35 shadow-2xs dark:border-[#4ADE80]/40 dark:bg-[#1F1F1F]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                        >
                          <TypeIcon className="h-3 w-3" aria-hidden="true" />
                          {meta.label}
                        </span>
                        {!notif.read && (
                          <span
                            title="Non lue"
                            className="inline-block h-2 w-2 rounded-full bg-rose-500"
                          />
                        )}
                        <span className="text-sm font-semibold text-slate-900 dark:text-[#E5E5E5]">
                          {notif.memberName}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-[#8E8E8E] truncate">
                          ({notif.memberEmail})
                        </span>
                        {notif.invitedByName && (
                          <span className="inline-flex items-center rounded-[6px] border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                            Invité par {notif.invitedByName}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-[#A3A3A3]">
                        <span className="font-medium text-slate-800 dark:text-[#E5E5E5]">
                          {notif.eventTitle}
                        </span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <CalendarClock
                            className="h-3.5 w-3.5 text-slate-400 dark:text-[#8E8E8E]"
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
                        <p className="text-xs leading-relaxed text-slate-600 dark:text-[#B5B5B5]">
                          {notif.details}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isBirthday ? (
                        <>
                          {onOpenMemberConversation && (
                            <button
                              type="button"
                              onClick={() => {
                                if (!notif.read) onMarkRead(notif.id);
                                onOpenMemberConversation(notif);
                              }}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-900/50 whitespace-nowrap cursor-pointer"
                            >
                              <Cake
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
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
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] whitespace-nowrap cursor-pointer"
                            >
                              <UserCheck
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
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
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 dark:border-[#4ADE80]/30 dark:bg-[#4ADE80]/10 dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/20 whitespace-nowrap cursor-pointer"
                        >
                          <Users className="h-3.5 w-3.5" aria-hidden="true" />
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
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300 dark:hover:bg-sky-900/60 whitespace-nowrap cursor-pointer"
                        >
                          <MessageSquare
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          Ouvrir la discussion
                        </button>
                      ) : onOpenMemberProfile ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!notif.read) onMarkRead(notif.id);
                            onOpenMemberProfile(notif);
                          }}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[10px] border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-[#262626] dark:bg-[#1F1F1F] dark:text-[#E5E5E5] dark:hover:bg-[#262626] whitespace-nowrap cursor-pointer"
                        >
                          <UserCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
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
                          className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-slate-200 bg-white text-emerald-700 hover:bg-emerald-50 disabled:opacity-60 dark:border-[#262626] dark:bg-[#161616] dark:text-[#4ADE80] dark:hover:bg-[#4ADE80]/15 cursor-pointer"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDelete(notif.id)}
                        title="Supprimer la notification"
                        aria-label={`Supprimer la notification de ${notif.memberName}`}
                        className="flex h-[36px] w-[36px] items-center justify-center rounded-[10px] border border-slate-200 bg-white text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-[#262626] dark:bg-[#161616] dark:text-[#8E8E8E] dark:hover:border-rose-800 dark:hover:bg-rose-950/50 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {feedback && (
            <div
              className={`mt-3 flex items-center justify-between gap-3 rounded-[10px] border px-3 py-2 text-xs ${
                feedback.type === 'error'
                  ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200'
                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-[#4ADE80]/30 dark:bg-[#1F1F1F] dark:text-[#E5E5E5]'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Fermer le message de confirmation"
                className="text-slate-500 hover:text-slate-800 dark:text-[#8E8E8E] dark:hover:text-[#E5E5E5] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
