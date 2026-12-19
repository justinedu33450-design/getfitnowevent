import { BellRing, CalendarClock, MapPin, X } from 'lucide-react';
import { DisciplineItem, SportEvent } from '../types';
import {
  evaluateEventBooking,
  formatFrenchDateShort,
  formatTimeRange,
  isPermanentGeneralEvent,
} from '../utils/dateAndValidation';
import { getDisciplineStyle } from '../utils/disciplineColors';
import { DisciplineIcon } from './DisciplineIcon';

interface CancelledEventsNotifierProps {
  events: SportEvent[];
  activeEventIds?: Set<string>;
  disciplines: DisciplineItem[];
  nowMs: number;
  isCoach?: boolean;
  dismissedIds: Set<string>;
  onDismiss: (eventId: string) => void;
  onDismissAll: (eventIds: string[]) => void;
  onSelectEvent: (event: SportEvent) => void;
}

const RECENT_CANCEL_WINDOW_MS = 24 * 60 * 60 * 1000;

export function getAutoCancelledNotificationEvents(
  events: SportEvent[],
  nowMs: number
): SportEvent[] {
  return events.filter((ev) => {
    if (isPermanentGeneralEvent(ev)) return false;
    const evalInfo = evaluateEventBooking(ev, nowMs);
    if (!evalInfo.isAutoCancelledNoRegistrants) return false;
    // Notify for upcoming H-1 window and up to 24h after scheduled start
    return nowMs - evalInfo.startMs <= RECENT_CANCEL_WINDOW_MS;
  });
}

export function CancelledEventsNotifier({
  events,
  activeEventIds,
  disciplines,
  nowMs,
  isCoach = false,
  dismissedIds,
  onDismiss,
  onDismissAll,
  onSelectEvent,
}: CancelledEventsNotifierProps) {
  const autoCancelledEvents = getAutoCancelledNotificationEvents(events, nowMs);
  const visibleNotifications = autoCancelledEvents.filter(
    (ev) => !dismissedIds.has(ev.id)
  );

  if (visibleNotifications.length === 0) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[#FF3B30]/20 bg-[#FF3B30]/8 dark:border-[#FF453A]/25 dark:bg-[#FF453A]/12"
    >
      <div className="mx-auto max-w-7xl px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#FF3B30]/15 text-[#FF3B30] dark:bg-[#FF453A]/20 dark:text-[#FF453A]">
              <BellRing className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="ios-headline text-[15px] text-[#D70015] dark:text-[#FF6961]">
                {visibleNotifications.length === 1
                  ? 'Inscriptions clôturées · Séance annulée'
                  : `Inscriptions clôturées · ${visibleNotifications.length} séances annulées`}
              </p>
              <p className="mt-0.5 text-[13px] text-black/75 dark:text-white/75">
                Inscriptions clôturées — pas d’inscrit à cette séance, séance annulée.
              </p>
            </div>
          </div>

          {visibleNotifications.length > 1 && (
            <button
              type="button"
              onClick={() =>
                onDismissAll(visibleNotifications.map((ev) => ev.id))
              }
              className="min-h-[36px] self-start rounded-[10px] border border-[#FF3B30]/25 bg-white px-3 py-1.5 text-[13px] font-medium text-[#D70015] hover:bg-[#FF3B30]/5 dark:border-[#FF453A]/30 dark:bg-[#1C1C1E] dark:text-[#FF6961] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tout masquer
            </button>
          )}
        </div>

        <div className="mt-3 space-y-2">
          {visibleNotifications.map((ev) => {
            const discStyle = getDisciplineStyle(ev.discipline, disciplines);
            const startDate = ev.startAt.toDate();
            return (
              <div
                key={ev.id}
                className="flex flex-col gap-2.5 rounded-[16px] border border-[var(--ios-separator)] bg-white px-3.5 py-2.5 dark:bg-[#1C1C1E] sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-[8px] border border-[#FF3B30]/25 bg-[#FF3B30]/10 px-2 py-0.5 text-[11px] font-semibold text-[#D70015] dark:border-[#FF453A]/30 dark:bg-[#FF453A]/15 dark:text-[#FF6961]">
                      Inscriptions clôturées · Séance annulée
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-[8px] border px-1.5 py-0.5 text-[11px] font-semibold ${discStyle.softBg} ${discStyle.border} ${discStyle.text}`}
                    >
                      <DisciplineIcon
                        disciplineName={ev.discipline}
                        catalog={disciplines}
                        className="h-3 w-3 shrink-0"
                      />
                      {ev.discipline}
                    </span>
                    <span className="text-[15px] font-semibold text-black dark:text-white truncate">
                      {ev.title}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[var(--ios-label-secondary)]">
                    <span className="inline-flex items-center gap-1 tabular-nums capitalize">
                      <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {formatFrenchDateShort(startDate)} ·{' '}
                      {formatTimeRange(startDate, ev.durationMinutes)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {ev.city} — {ev.location}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeEventIds?.has(ev.id) && (
                    <button
                      type="button"
                      onClick={() => onSelectEvent(ev)}
                      className="min-h-[38px] rounded-[10px] bg-[#007AFF]/10 px-3 py-1.5 text-[13px] font-semibold text-[#007AFF] hover:bg-[#007AFF]/15 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] whitespace-nowrap cursor-pointer"
                    >
                      Voir la séance
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDismiss(ev.id)}
                    aria-label={`Fermer la notification pour ${ev.title}`}
                    className="flex h-[38px] w-[38px] items-center justify-center rounded-[10px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] hover:bg-black/10 hover:text-black dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] dark:hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
