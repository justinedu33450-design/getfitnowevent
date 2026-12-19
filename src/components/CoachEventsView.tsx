import { FormEvent, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Check,
  ChevronDown,
  Copy,
  Download,
  Dumbbell,
  Edit3,
  ExternalLink,
  History,
  MapPin,
  Maximize2,
  MessageSquare,
  Palette,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  DisciplineColorKey,
  DisciplineIconKey,
  DisciplineItem,
  EventRatingSummary,
  Registration,
  SportEvent,
  VALIDATION_LIMITS,
} from '../types';
import {
  createCustomDiscipline,
  deleteCustomDiscipline,
  deleteEvent,
  seedDemoEvents,
  updateCustomDisciplineColor,
  updateCustomDisciplineIcon,
} from '../services/firestoreService';
import {
  evaluateEventBooking,
  exportCsv,
  formatBookingCutoffLabel,
  formatCapacityCompact,
  formatEventCoachesLabel,
  formatEventPrice,
  formatExternalUrlLabel,
  formatFrenchDateShort,
  formatPaymentModeLabel,
  formatPriceEuros,
  formatTimeRange,
  getEventCoachNames,
  getEventEndMs,
  getSafeEventCoverImageSrc,
  getSafeExternalHref,
  hasEventDuration,
  isPermanentGeneralEvent,
  normalizeCoverImagePosition,
} from '../utils/dateAndValidation';
import {
  DISCIPLINE_COLOR_KEYS,
  DISCIPLINE_COLOR_PRESETS,
  DISCIPLINE_ICON_KEYS,
  DISCIPLINE_ICON_PRESETS,
  getDisciplineStyle,
  inferDisciplineIconKey,
  pickNextUnusedColorKey,
} from '../utils/disciplineColors';
import { DisciplineIcon } from './DisciplineIcon';
import { EventRatingInline, EventShareButton } from './EventEngagementWidgets';
import { EventImageLightbox } from './EventImageLightbox';

interface CoachEventsViewProps {
  coachUid: string;
  coachEmail: string;
  coachName: string;
  events: SportEvent[];
  registrations: Registration[];
  disciplines: DisciplineItem[];
  nowMs: number;
  ratingSummaryByEventId?: Map<string, EventRatingSummary>;
  isCoachAdmin?: boolean;
  pendingCoachRequestsCount?: number;
  onOpenCoachesAdmin?: () => void;
  onCreateEvent: () => void;
  onEditEvent: (event: SportEvent) => void;
  onDuplicateEvent: (event: SportEvent) => void;
  onOpenRoster: (event: SportEvent, initialTab?: 'roster' | 'reviews') => void;
  onShareEvent?: (event: SportEvent) => void;
}

export function CoachEventsView({
  coachUid,
  coachEmail,
  coachName,
  events,
  registrations,
  disciplines,
  nowMs,
  ratingSummaryByEventId,
  isCoachAdmin = false,
  pendingCoachRequestsCount = 0,
  onOpenCoachesAdmin,
  onCreateEvent,
  onEditEvent,
  onDuplicateEvent,
  onOpenRoster,
  onShareEvent,
}: CoachEventsViewProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [eventActionFeedback, setEventActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [pastEventsExpanded, setPastEventsExpanded] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    title: string;
  } | null>(null);

  // Discipline management drawer/panel
  const [showDisciplinesPanel, setShowDisciplinesPanel] = useState(false);
  const [newDiscName, setNewDiscName] = useState('');
  const [manualDiscColor, setManualDiscColor] =
    useState<DisciplineColorKey | null>(null);
  const [manualDiscIcon, setManualDiscIcon] =
    useState<DisciplineIconKey | null>(null);
  const [editingIconDiscId, setEditingIconDiscId] = useState<string | null>(
    null
  );
  const [confirmDeleteDiscId, setConfirmDeleteDiscId] = useState<string | null>(
    null
  );
  const [discBusy, setDiscBusy] = useState(false);
  const [discFeedback, setDiscFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const usedDisciplineColorKeys = new Set(disciplines.map((d) => d.colorKey));
  const selectedNewDiscColor =
    manualDiscColor ?? pickNextUnusedColorKey(disciplines);
  const selectedNewDiscIcon =
    manualDiscIcon ?? inferDisciplineIconKey(newDiscName);

  const handleConfirmDelete = async (ev: SportEvent) => {
    setEventActionFeedback(null);
    setActionBusyId(ev.id);
    try {
      const result = await deleteEvent(ev.id);
      setConfirmDeleteId(null);
      if (result.notificationsSent > 0) {
        setEventActionFeedback({
          type: 'success',
          text: `La séance « ${ev.title} » a été supprimée. ${result.notificationsSent} notification${
            result.notificationsSent > 1 ? 's ont été envoyées' : ' a été envoyée'
          } aux adhérents inscrits.`,
        });
      } else {
        setEventActionFeedback({
          type: 'success',
          text: `La séance « ${ev.title} » a été supprimée et retirée du planning.`,
        });
      }
    } catch (err) {
      setEventActionFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible de supprimer cet événement pour le moment.',
      });
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDemoEvents(coachUid, coachName);
    } finally {
      setSeeding(false);
    }
  };

  const handleAddDiscipline = async (e: FormEvent) => {
    e.preventDefault();
    setDiscFeedback(null);
    setDiscBusy(true);
    try {
      const added = await createCustomDiscipline({
        name: newDiscName,
        colorKey: selectedNewDiscColor,
        iconKey: selectedNewDiscIcon,
        coachUid,
        existingDisciplines: disciplines,
      });
      setNewDiscName('');
      setManualDiscColor(null);
      setManualDiscIcon(null);
      setDiscFeedback({
        type: 'success',
        text: `Discipline « ${added} » ajoutée au planning.`,
      });
    } catch (err) {
      setDiscFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Impossible d’ajouter cette discipline.',
      });
    } finally {
      setDiscBusy(false);
    }
  };

  const getCollectedCents = (eventId: string): number =>
    registrations
      .filter(
        (r) =>
          r.eventId === eventId &&
          r.status === 'confirmed' &&
          r.paymentStatus === 'paid' &&
          typeof r.amountCents === 'number'
      )
      .reduce((sum, r) => sum + (r.amountCents ?? 0), 0);

  const handleExportEvents = () => {
    exportCsv(
      'evenements-sportifs.csv',
      [
        'Titre',
        'Discipline',
        'Date',
        'Horaire',
        'Ville',
        'Région',
        'Lieu',
        'Coach(s)',
        'Tarif',
        'Mode paiement',
        'Encaissé (€)',
        'Inscrits',
        'Capacité',
        'Statut',
      ],
      events.map((ev) => {
        const isPerm = isPermanentGeneralEvent(ev);
        const regCount = registrations.filter(
          (r) => r.eventId === ev.id && r.status === 'confirmed'
        ).length;
        const effectiveEvent =
          ev.registeredCount === regCount
            ? ev
            : { ...ev, registeredCount: regCount };
        return [
          ev.title,
          ev.discipline,
          isPerm ? 'Permanent' : formatFrenchDateShort(ev.startAt.toDate()),
          isPerm
            ? 'Sans date ni horaire'
            : formatTimeRange(ev.startAt.toDate(), ev.durationMinutes),
          isPerm ? 'Partout' : ev.city || '',
          isPerm ? '' : ev.region || '',
          isPerm ? 'Accessible à tous' : ev.location,
          getEventCoachNames(ev).join(', ') || ev.coachName,
          formatEventPrice(ev),
          ev.isPaid ? formatPaymentModeLabel(ev.paymentMode) : 'Gratuit',
          ev.isPaid ? formatPriceEuros(getCollectedCents(ev.id)) : '0 €',
          String(regCount),
          isPerm || ev.isUnlimitedCapacity ? 'Illimité' : String(ev.maxCapacity),
          evaluateEventBooking(effectiveEvent, nowMs).statusLabel,
        ];
      })
    );
  };

  const { upcomingEvents, pastEvents } = useMemo(() => {
    const upcoming: SportEvent[] = [];
    const past: SportEvent[] = [];
    events.forEach((ev) => {
      if (isPermanentGeneralEvent(ev)) {
        upcoming.push(ev);
        return;
      }
      const endMs = getEventEndMs(ev);
      if (endMs <= nowMs) {
        past.push(ev);
      } else {
        upcoming.push(ev);
      }
    });
    upcoming.sort((a, b) => {
      const aPerm = isPermanentGeneralEvent(a);
      const bPerm = isPermanentGeneralEvent(b);
      if (aPerm !== bPerm) return aPerm ? -1 : 1;
      if (aPerm && bPerm) {
        return a.title.localeCompare(b.title, 'fr', { sensitivity: 'base' });
      }
      return a.startAt.toMillis() - b.startAt.toMillis();
    });
    past.sort((a, b) => b.startAt.toMillis() - a.startAt.toMillis());
    return { upcomingEvents: upcoming, pastEvents: past };
  }, [events, nowMs]);

  const renderMobileEventCard = (ev: SportEvent) => {
    const discStyle = getDisciplineStyle(ev.discipline, disciplines);
    const regCount = registrations.filter(
      (r) => r.eventId === ev.id && r.status === 'confirmed'
    ).length;
    const effectiveEvent =
      ev.registeredCount === regCount
        ? ev
        : { ...ev, registeredCount: regCount };
    const evalInfo = evaluateEventBooking(effectiveEvent, nowMs);
    const presentCount = registrations.filter(
      (r) =>
        r.eventId === ev.id &&
        r.status === 'confirmed' &&
        r.attended
    ).length;

    const isPerm = isPermanentGeneralEvent(ev);
    const coverImageSrc = getSafeEventCoverImageSrc(ev.coverImageUrl);
    const coverImagePosition = normalizeCoverImagePosition(
      ev.coverImagePosition
    );

    return (
      <div
        key={ev.id}
        className="overflow-hidden rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]"
      >
        {coverImageSrc && (
          <button
            type="button"
            onClick={() =>
              setLightboxImage({ src: coverImageSrc, title: ev.title })
            }
            aria-label={`Agrandir le visuel de ${ev.title}`}
            className="group relative block aspect-[16/7] w-full overflow-hidden border-b border-[var(--ios-separator)] bg-black cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#007AFF] dark:focus-visible:ring-[#0A84FF]"
          >
            <img
              src={coverImageSrc}
              alt={ev.title}
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
              style={{ objectPosition: coverImagePosition }}
              loading="lazy"
            />
            <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-[8px] bg-black/65 px-2 py-1 text-[11px] font-medium text-white backdrop-blur-md transition-colors group-hover:bg-black/80">
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
              Agrandir
            </span>
          </button>
        )}
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {isPerm ? (
              <p className="text-xs font-semibold text-[#248A3D] dark:text-[#30D158]">
                Accès permanent · Sans date ni limite
              </p>
            ) : (
              <p className="text-xs font-semibold capitalize text-[var(--ios-label-secondary)]">
                {formatFrenchDateShort(ev.startAt.toDate())} ·{' '}
                <span className="tabular-nums">
                  {formatTimeRange(ev.startAt.toDate(), ev.durationMinutes)}
                </span>
              </p>
            )}
            <h3 className="mt-1 ios-headline text-[var(--ios-label)]">
              {ev.title}
            </h3>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold ${discStyle.softBg} ${discStyle.border} ${discStyle.text}`}
              >
                <DisciplineIcon
                  disciplineName={ev.discipline}
                  catalog={disciplines}
                  className="h-3 w-3 shrink-0"
                />
                {ev.discipline}
              </span>
              {hasEventDuration(ev) && (
                <span className="text-xs text-[var(--ios-label-secondary)] tabular-nums">
                  {ev.durationMinutes} min
                </span>
              )}
              <span
                className={`inline-flex items-center rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                  ev.isPaid
                    ? 'border-[#FF9500]/30 bg-[#FF9500]/12 text-[#C93400] dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]'
                    : 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                }`}
              >
                {formatEventPrice(ev)}
              </span>
              {Array.isArray(ev.exercises) && ev.exercises.length > 0 && (
                <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] tabular-nums">
                  <Dumbbell className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Sur mesure · {ev.exercises.length} ex.
                </span>
              )}
            </div>
            {ev.isPaid && (
              <p className="mt-1.5 text-[11px] text-[var(--ios-label-secondary)] tabular-nums">
                {formatPaymentModeLabel(ev.paymentMode)} · Encaissé :{' '}
                <span className="font-semibold text-[#248A3D] dark:text-[#30D158]">
                  {formatPriceEuros(getCollectedCents(ev.id))}
                </span>
              </p>
            )}
            <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-[var(--ios-label-secondary)]">
              <UserCheck
                className="h-3.5 w-3.5 shrink-0 text-[var(--ios-label-tertiary)]"
                aria-hidden="true"
              />
              <span>{getEventCoachNames(ev).join(', ') || 'Coach'}</span>
            </p>
            {(() => {
              const safeExternalUrl = getSafeExternalHref(ev.externalUrl);
              if (!safeExternalUrl) return null;
              return (
                <p className="mt-1">
                  <a
                    href={safeExternalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1 text-xs font-medium text-[#007AFF] hover:underline dark:text-[#0A84FF]"
                  >
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{formatExternalUrlLabel(safeExternalUrl)}</span>
                  </a>
                </p>
              );
            })()}
          </div>
          <div className="shrink-0 text-right">
            <span
              className={`text-xs font-semibold ${
                evalInfo.state === 'open'
                  ? 'text-[#248A3D] dark:text-[#30D158]'
                  : evalInfo.state === 'closed'
                    ? 'text-[#C93400] dark:text-[#FF9F0A]'
                    : evalInfo.state === 'full' || evalInfo.state === 'cancelled'
                      ? 'text-[#D70015] dark:text-[#FF6961]'
                      : 'text-[var(--ios-label-secondary)]'
              }`}
            >
              {evalInfo.statusLabel}
            </span>
            {evalInfo.isAutoCancelledNoRegistrants ? (
              <p className="mt-0.5 text-[11px] font-medium text-[#D70015] dark:text-[#FF6961]">
                Pas d’inscrit à cette séance
              </p>
            ) : evalInfo.cutoffMinutes > 0 && evalInfo.state !== 'cancelled' ? (
              <p className="mt-0.5 text-[11px] text-[var(--ios-label-secondary)]">
                Clôture {formatBookingCutoffLabel(evalInfo.cutoffMinutes)} avant
              </p>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--ios-separator)] pt-3 text-xs text-[var(--ios-label-secondary)]">
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <MapPin
              className="h-3.5 w-3.5 shrink-0 text-[var(--ios-label-tertiary)]"
              aria-hidden="true"
            />
            <span className="truncate">
              {isPerm
                ? 'Accessible partout · Sans ville ni limite'
                : `${ev.city ? `${ev.city}${ev.region ? ` (${ev.region})` : ''} — ` : ''}${ev.location}`}
            </span>
          </span>
          <div className="flex items-center gap-3 shrink-0">
            <EventRatingInline summary={ratingSummaryByEventId?.get(ev.id)} />
            <span className="font-semibold text-[var(--ios-label)] tabular-nums">
              {formatCapacityCompact(effectiveEvent)}
              {regCount > 0 && ` (${presentCount} prés.)`}
            </span>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenRoster(effectiveEvent, 'roster')}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-xs font-semibold text-[var(--ios-label)] hover:bg-black/5 dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Inscrits ({regCount})
          </button>
          <button
            type="button"
            onClick={() => onOpenRoster(ev, 'reviews')}
            title="Consulter les avis"
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 py-2 text-xs font-semibold text-[var(--ios-label)] hover:bg-[#F2F2F7] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            Avis ({ratingSummaryByEventId?.get(ev.id)?.count ?? 0})
          </button>

          {evalInfo.state !== 'cancelled' && onShareEvent && (
            <EventShareButton
              compact
              eventTitle={ev.title}
              onClick={() => onShareEvent(ev)}
            />
          )}

          <button
            type="button"
            onClick={() => onDuplicateEvent(ev)}
            title={
              isPerm
                ? 'Créer une copie datée'
                : 'Dupliquer sur une autre date'
            }
            aria-label={`Dupliquer ${ev.title}`}
            className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] border border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
          >
            <Copy className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onEditEvent(ev)}
            aria-label={`Modifier ${ev.title}`}
            className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] border border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
          </button>

          {confirmDeleteId === ev.id ? (
            <div className="flex w-full flex-col gap-2 rounded-[12px] border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-2.5 dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15">
              <p className="text-xs text-[#D70015] dark:text-[#FF6961]">
                Supprimer cette séance ?{' '}
                {regCount > 0
                  ? `${regCount} adhérent${regCount > 1 ? 's inscrits recevront' : ' inscrit recevra'} une notification.`
                  : 'Aucun inscrit à notifier.'}
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={actionBusyId === ev.id}
                  onClick={() => void handleConfirmDelete(ev)}
                  className="min-h-[40px] flex-1 rounded-[10px] bg-[#FF3B30] px-3 text-xs font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 cursor-pointer transition-colors"
                >
                  {actionBusyId === ev.id
                    ? 'Suppression...'
                    : regCount > 0
                      ? 'Supprimer & notifier'
                      : 'Confirmer la suppression'}
                </button>
                <button
                  type="button"
                  disabled={actionBusyId === ev.id}
                  onClick={() => setConfirmDeleteId(null)}
                  className="min-h-[40px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-3 text-xs font-medium text-[var(--ios-label)] dark:bg-[#1C1C1E] cursor-pointer"
                >
                  Non
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(ev.id)}
              title="Supprimer la séance et notifier les inscrits"
              aria-label={`Supprimer ${ev.title} et notifier les inscrits`}
              className="flex h-[44px] w-[44px] items-center justify-center rounded-[12px] border border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/35 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#2C2C2E] dark:hover:border-[#FF453A]/35 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF6961] cursor-pointer transition-colors"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        </div>
      </div>
    );
  };

  const renderDesktopEventRow = (ev: SportEvent) => {
    const discStyle = getDisciplineStyle(ev.discipline, disciplines);
    const regCount = registrations.filter(
      (r) => r.eventId === ev.id && r.status === 'confirmed'
    ).length;
    const effectiveEvent =
      ev.registeredCount === regCount
        ? ev
        : { ...ev, registeredCount: regCount };
    const evalInfo = evaluateEventBooking(effectiveEvent, nowMs);
    const isPerm = isPermanentGeneralEvent(ev);
    const presentCount = registrations.filter(
      (r) =>
        r.eventId === ev.id &&
        r.status === 'confirmed' &&
        r.attended
    ).length;

    return (
      <tr key={ev.id} className="hover:bg-[#F2F2F7]/60 dark:hover:bg-[#2C2C2E]/60 transition-colors">
        <td className="px-3 py-3 lg:px-4 lg:py-3.5 align-top whitespace-nowrap">
          {isPerm ? (
            <>
              <p className="font-semibold text-[#248A3D] dark:text-[#30D158]">
                Accès permanent
              </p>
              <p className="text-xs text-[var(--ios-label-secondary)]">
                Sans date ni horaire
              </p>
            </>
          ) : (
            <>
              <p className="font-medium capitalize text-[var(--ios-label)]">
                {formatFrenchDateShort(ev.startAt.toDate())}
              </p>
              <p className="text-xs text-[var(--ios-label-secondary)] tabular-nums">
                {formatTimeRange(ev.startAt.toDate(), ev.durationMinutes)}
              </p>
            </>
          )}
        </td>

        <td className="px-3 py-3 lg:px-4 lg:py-3.5 align-top min-w-[200px]">
          <p className="font-semibold text-[var(--ios-label)]">
            {ev.title}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold ${discStyle.softBg} ${discStyle.border} ${discStyle.text}`}
            >
              <DisciplineIcon
                disciplineName={ev.discipline}
                catalog={disciplines}
                className="h-3 w-3 shrink-0"
              />
              {ev.discipline}
            </span>
            {hasEventDuration(ev) && (
              <span className="text-xs text-[var(--ios-label-secondary)] tabular-nums whitespace-nowrap">
                {ev.durationMinutes} min
              </span>
            )}
            <span
              className={`inline-flex items-center rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                ev.isPaid
                  ? 'border-[#FF9500]/30 bg-[#FF9500]/12 text-[#C93400] dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]'
                  : 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
              }`}
            >
              {formatEventPrice(ev)}
            </span>
            {Array.isArray(ev.exercises) && ev.exercises.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-semibold text-[#007AFF] dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF] tabular-nums whitespace-nowrap">
                <Dumbbell className="h-3 w-3 shrink-0" aria-hidden="true" />
                Sur mesure · {ev.exercises.length} ex.
              </span>
            )}
          </div>
          {ev.isPaid && (
            <p className="mt-1 text-[11px] text-[var(--ios-label-secondary)] tabular-nums">
              {formatPaymentModeLabel(ev.paymentMode)} · Encaissé :{' '}
              <span className="font-semibold text-[#248A3D] dark:text-[#30D158]">
                {formatPriceEuros(getCollectedCents(ev.id))}
              </span>
            </p>
          )}
          <p className="mt-1 flex items-center gap-1 text-xs text-[var(--ios-label-secondary)]">
            <UserCheck
              className="h-3.5 w-3.5 shrink-0 text-[var(--ios-label-tertiary)]"
              aria-hidden="true"
            />
            <span>{formatEventCoachesLabel(ev)}</span>
          </p>
          {(() => {
            const safeExternalUrl = getSafeExternalHref(ev.externalUrl);
            if (!safeExternalUrl) return null;
            return (
              <p className="mt-1">
                <a
                  href={safeExternalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 text-xs font-medium text-[#007AFF] hover:underline dark:text-[#0A84FF]"
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{formatExternalUrlLabel(safeExternalUrl)}</span>
                </a>
              </p>
            );
          })()}
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs">
            <EventRatingInline summary={ratingSummaryByEventId?.get(ev.id)} />
          </div>
        </td>

        <td className="px-3 py-3 lg:px-4 lg:py-3.5 align-top text-xs text-[var(--ios-label-secondary)] max-w-[160px] lg:max-w-[210px]">
          {isPerm ? (
            <>
              <p className="font-semibold text-[var(--ios-label)] truncate">
                Accessible partout
              </p>
              <p className="truncate">Sans ville ni limite</p>
            </>
          ) : (
            <>
              {ev.city && (
                <p className="font-semibold text-[var(--ios-label)] truncate">
                  {ev.city}
                  {ev.region ? ` · ${ev.region}` : ''}
                </p>
              )}
              <p className="truncate">{ev.location}</p>
            </>
          )}
        </td>

        <td className="px-3 py-3 lg:px-4 lg:py-3.5 align-top text-right tabular-nums whitespace-nowrap">
          <p className="font-semibold text-[var(--ios-label)]">
            {formatCapacityCompact(effectiveEvent)}
          </p>
          {regCount > 0 && (
            <p className="text-[11px] text-[var(--ios-label-secondary)]">
              {presentCount} présent{presentCount > 1 ? 's' : ''}
            </p>
          )}
        </td>

        <td className="px-3 py-3 lg:px-4 lg:py-3.5 align-top">
          <span
            className={`block whitespace-nowrap text-xs font-semibold ${
              evalInfo.state === 'open'
                ? 'text-[#248A3D] dark:text-[#30D158]'
                : evalInfo.state === 'closed'
                  ? 'text-[#C93400] dark:text-[#FF9F0A]'
                  : evalInfo.state === 'full' || evalInfo.state === 'cancelled'
                    ? 'text-[#D70015] dark:text-[#FF6961]'
                    : 'text-[var(--ios-label-secondary)]'
            }`}
          >
            {evalInfo.statusLabel}
          </span>
          {evalInfo.isAutoCancelledNoRegistrants ? (
            <span className="mt-0.5 block text-[11px] font-medium text-[#D70015] dark:text-[#FF6961]">
              Pas d’inscrit à cette séance
            </span>
          ) : evalInfo.cutoffMinutes > 0 && evalInfo.state !== 'cancelled' ? (
            <span className="mt-0.5 block text-[11px] text-[var(--ios-label-secondary)]">
              Clôture {formatBookingCutoffLabel(evalInfo.cutoffMinutes)} avant
            </span>
          ) : null}
        </td>

        <td className="px-3 py-3 lg:px-4 lg:py-3.5 align-top">
          <div className="flex flex-wrap items-center justify-end gap-1.5 xl:flex-nowrap">
            <button
              type="button"
              onClick={() => onOpenRoster(effectiveEvent, 'roster')}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ios-label)] hover:bg-[#F2F2F7] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] whitespace-nowrap cursor-pointer transition-colors"
            >
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Inscrits
            </button>

            <button
              type="button"
              onClick={() => onOpenRoster(ev, 'reviews')}
              title="Consulter les avis"
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 py-1 text-xs font-medium text-[var(--ios-label)] hover:bg-[#F2F2F7] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] whitespace-nowrap cursor-pointer transition-colors"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Avis ({ratingSummaryByEventId?.get(ev.id)?.count ?? 0})
            </button>

            {evalInfo.state !== 'cancelled' && onShareEvent && (
              <EventShareButton
                compact
                eventTitle={ev.title}
                onClick={() => onShareEvent(ev)}
              />
            )}

            <button
              type="button"
              onClick={() => onDuplicateEvent(ev)}
              title={
                isPerm
                  ? 'Créer une copie datée'
                  : 'Dupliquer sur une autre date'
              }
              aria-label={`Dupliquer ${ev.title}`}
              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onEditEvent(ev)}
              title="Modifier"
              aria-label={`Modifier ${ev.title}`}
              className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
            >
              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            {confirmDeleteId === ev.id ? (
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  disabled={actionBusyId === ev.id}
                  onClick={() => void handleConfirmDelete(ev)}
                  title={
                    regCount > 0
                      ? `Supprimer la séance et notifier les ${regCount} inscrit(s)`
                      : 'Supprimer la séance'
                  }
                  className="min-h-[34px] rounded-[10px] bg-[#FF3B30] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] disabled:opacity-60 whitespace-nowrap cursor-pointer transition-colors"
                >
                  {actionBusyId === ev.id
                    ? 'Envoi...'
                    : regCount > 0
                      ? `Suppr. (${regCount} notif.)`
                      : 'Suppr.'}
                </button>
                <button
                  type="button"
                  disabled={actionBusyId === ev.id}
                  onClick={() => setConfirmDeleteId(null)}
                  className="min-h-[34px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-2 py-1 text-xs text-[var(--ios-label)] dark:bg-[#2C2C2E] whitespace-nowrap cursor-pointer"
                >
                  Non
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(ev.id)}
                title="Supprimer la séance et notifier les inscrits"
                aria-label={`Supprimer ${ev.title} et notifier les inscrits`}
                className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/35 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#2C2C2E] dark:hover:border-[#FF453A]/35 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF6961] cursor-pointer transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Workspace Toolbar */}
      <div className="flex flex-col gap-4 border-b border-[var(--ios-separator)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="ios-title-2 font-bold tracking-tight text-[var(--ios-label)] sm:text-[26px]">
            Gestion des événements sportifs
          </h2>
          <p className="mt-1 text-sm text-[var(--ios-label-secondary)]">
            Connecté en tant que coach ({coachEmail}) · Gérez vos créneaux, disciplines, couleurs et listes d’inscrits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowDisciplinesPanel((prev) => !prev)}
            className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
              showDisciplinesPanel
                ? 'border-[#007AFF] bg-[#007AFF] text-white font-semibold dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label)] hover:bg-[#F2F2F7] dark:bg-[#1C1C1E] dark:hover:bg-[#2C2C2E]'
            }`}
          >
            <Palette className="h-3.5 w-3.5" aria-hidden="true" />
            Disciplines ({disciplines.length})
          </button>

          <button
            type="button"
            onClick={handleExportEvents}
            disabled={events.length === 0}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white px-3.5 py-2 text-xs font-medium text-[var(--ios-label)] hover:bg-[#F2F2F7] dark:bg-[#1C1C1E] dark:hover:bg-[#2C2C2E] disabled:opacity-50 cursor-pointer transition-colors"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Exporter CSV
          </button>

          <button
            type="button"
            onClick={onCreateEvent}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] cursor-pointer transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Nouvel événement
          </button>
        </div>
      </div>

      {/* Collapsible Disciplines & Color Coding Panel */}
      {showDisciplinesPanel && (
        <div className="mt-5 rounded-[16px] border border-[var(--ios-separator)] bg-white p-5 space-y-5 dark:bg-[#1C1C1E]">
          <div className="flex flex-col gap-2 border-b border-[var(--ios-separator)] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="ios-headline text-[var(--ios-label)]">
                Disciplines sportives & code couleur
              </h3>
              <p className="mt-0.5 text-xs text-[var(--ios-label-secondary)]">
                Ajoutez de nouvelles disciplines ou personnalisez la couleur appliquée dans le calendrier, la liste et sur Google Maps.
              </p>
            </div>
          </div>

          {/* Add custom discipline form */}
          <form
            onSubmit={handleAddDiscipline}
            className="rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] p-4 space-y-3 dark:bg-[#2C2C2E]"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <label
                  htmlFor="new-discipline-name"
                  className="block text-xs font-semibold text-[var(--ios-label)]"
                >
                  Ajouter une discipline *
                </label>
                <input
                  id="new-discipline-name"
                  type="text"
                  required
                  minLength={VALIDATION_LIMITS.DISCIPLINE_MIN}
                  maxLength={VALIDATION_LIMITS.DISCIPLINE_MAX}
                  value={newDiscName}
                  onChange={(e) => setNewDiscName(e.target.value)}
                  placeholder="Ex. CrossFit, Yoga Vinyasa, Boxe anglaise..."
                  className="mt-1 min-h-[44px] w-full rounded-[12px] border border-[var(--ios-separator)] bg-white px-3 text-sm text-[var(--ios-label)] placeholder:text-[var(--ios-label-tertiary)] focus:border-[#007AFF] focus:outline-none dark:bg-[#1C1C1E] dark:focus:border-[#0A84FF]"
                />
              </div>

              <button
                type="submit"
                disabled={discBusy}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] disabled:opacity-60 shrink-0 cursor-pointer transition-colors"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {discBusy ? 'Ajout...' : 'Ajouter la discipline'}
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--ios-label-secondary)]">
                  Code couleur :{' '}
                  <strong className="text-[var(--ios-label)]">
                    {DISCIPLINE_COLOR_PRESETS[selectedNewDiscColor].label}
                  </strong>
                </span>
                <span className="text-[11px] text-[var(--ios-label-secondary)]">
                  {!manualDiscColor && !usedDisciplineColorKeys.has(selectedNewDiscColor)
                    ? 'Couleur disponible attribuée automatiquement'
                    : usedDisciplineColorKeys.has(selectedNewDiscColor)
                      ? 'Couleur déjà utilisée par une autre discipline'
                      : 'Couleur disponible'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {DISCIPLINE_COLOR_KEYS.map((key) => {
                  const preset = DISCIPLINE_COLOR_PRESETS[key];
                  const selected = selectedNewDiscColor === key;
                  const isUsed = usedDisciplineColorKeys.has(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setManualDiscColor(key)}
                      title={`${preset.label}${isUsed ? ' (déjà utilisée)' : ' (disponible)'}`}
                      aria-label={`Choisir la couleur ${preset.label}${isUsed ? ' (déjà utilisée)' : ''}`}
                      className={`relative flex h-7 w-7 items-center justify-center rounded-[8px] cursor-pointer transition-transform ${preset.swatchBg} ${
                        selected
                          ? 'ring-2 ring-[#007AFF] ring-offset-2 dark:ring-[#0A84FF] dark:ring-offset-[#2C2C2E] scale-105'
                          : isUsed
                            ? 'opacity-45 hover:opacity-90'
                            : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      {selected && (
                        <Check className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--ios-label-secondary)]">
                  Picto de la discipline :{' '}
                  <strong className="text-[var(--ios-label)]">
                    {DISCIPLINE_ICON_PRESETS[selectedNewDiscIcon].label}
                  </strong>
                </span>
                {!manualDiscIcon && newDiscName.trim().length >= 2 && (
                  <span className="text-[11px] text-[#007AFF] dark:text-[#0A84FF]">
                    Suggestion automatique
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {DISCIPLINE_ICON_KEYS.map((iconKey) => {
                  const meta = DISCIPLINE_ICON_PRESETS[iconKey];
                  const selected = selectedNewDiscIcon === iconKey;
                  const activePreset =
                    DISCIPLINE_COLOR_PRESETS[selectedNewDiscColor];
                  return (
                    <button
                      key={iconKey}
                      type="button"
                      onClick={() => setManualDiscIcon(iconKey)}
                      title={meta.label}
                      aria-label={`Picto ${meta.label}`}
                      aria-pressed={selected}
                      className={`flex h-9 w-9 items-center justify-center rounded-[10px] border cursor-pointer transition-colors ${
                        selected
                          ? `${activePreset.softBg} ${activePreset.border} ${activePreset.text} ring-2 ring-[#007AFF]/25 dark:ring-[#0A84FF]/35`
                          : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:bg-black/5 hover:text-[var(--ios-label)] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C]'
                      }`}
                    >
                      <DisciplineIcon iconKey={iconKey} className="h-4 w-4" />
                    </button>
                  );
                })}
              </div>
            </div>

            {discFeedback && (
              <p
                className={`text-xs font-medium ${
                  discFeedback.type === 'success'
                    ? 'text-[#248A3D] dark:text-[#30D158]'
                    : 'text-[#D70015] dark:text-[#FF6961]'
                }`}
              >
                {discFeedback.text}
              </p>
            )}
          </form>

          {/* Disciplines alphabetical list */}
          {disciplines.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-[var(--ios-separator)] bg-[#F2F2F7] p-6 text-center text-xs text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]">
              Aucune discipline enregistrée pour le moment. Ajoutez votre première discipline ci-dessus.
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--ios-label-secondary)]">
                Liste des disciplines (ordre alphabétique) :
              </p>
              <ul className="divide-y divide-[var(--ios-separator)] overflow-hidden rounded-[12px] border border-[var(--ios-separator)] bg-white dark:bg-[#2C2C2E]">
                {disciplines.map((item) => {
                  const preset = DISCIPLINE_COLOR_PRESETS[item.colorKey];
                  const isConfirming = confirmDeleteDiscId === item.id;
                  const isEditingIcon = editingIconDiscId === item.id;
                  return (
                    <li
                      key={item.id}
                      className="p-3.5"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border ${preset.softBg} ${preset.border} ${preset.text}`}
                            title={DISCIPLINE_ICON_PRESETS[item.iconKey].label}
                          >
                            <DisciplineIcon
                              iconKey={item.iconKey}
                              className="h-4 w-4"
                            />
                          </span>
                          <span className="font-semibold text-sm text-[var(--ios-label)] truncate">
                            {item.name}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:justify-end">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {DISCIPLINE_COLOR_KEYS.map((key) => {
                              const c = DISCIPLINE_COLOR_PRESETS[key];
                              const active = item.colorKey === key;
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() =>
                                    void updateCustomDisciplineColor({
                                      name: item.name,
                                      slug: item.id,
                                      colorKey: key,
                                      iconKey: item.iconKey,
                                      coachUid,
                                    })
                                  }
                                  title={`Appliquer ${c.label} à ${item.name}`}
                                  aria-label={`Couleur ${c.label} pour ${item.name}`}
                                  className={`h-5 w-5 rounded-[6px] cursor-pointer ${c.swatchBg} ${
                                    active
                                      ? 'ring-2 ring-[#007AFF] ring-offset-1 dark:ring-[#0A84FF] dark:ring-offset-[#2C2C2E]'
                                      : 'opacity-55 hover:opacity-100'
                                  }`}
                                />
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setEditingIconDiscId((prev) =>
                                prev === item.id ? null : item.id
                              )
                            }
                            aria-expanded={isEditingIcon}
                            title={`Changer le picto de ${item.name}`}
                            className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-[10px] border px-2.5 text-xs font-medium cursor-pointer transition-colors ${
                              isEditingIcon
                                ? 'border-[#007AFF] bg-[#007AFF] text-white font-semibold dark:border-[#0A84FF] dark:bg-[#0A84FF]'
                                : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label)] hover:bg-[#F2F2F7] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C]'
                            }`}
                          >
                            <DisciplineIcon
                              iconKey={item.iconKey}
                              className="h-3.5 w-3.5"
                            />
                            Picto
                          </button>

                          {isConfirming ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteCustomDiscipline(item.id);
                                  setConfirmDeleteDiscId(null);
                                }}
                                className="min-h-[34px] rounded-[10px] bg-[#FF3B30] px-2.5 text-xs font-semibold text-white hover:bg-[#D70015] dark:bg-[#FF453A] cursor-pointer transition-colors"
                              >
                                Supprimer
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteDiscId(null)}
                                className="min-h-[34px] rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-xs text-[var(--ios-label)] hover:bg-[#F2F2F7] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C] cursor-pointer"
                              >
                                Annuler
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDiscId(item.id)}
                              title={`Supprimer ${item.name}`}
                              aria-label={`Supprimer la discipline ${item.name}`}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-white px-2.5 text-xs font-medium text-[var(--ios-label-secondary)] hover:border-[#FF3B30]/35 hover:bg-[#FF3B30]/10 hover:text-[#D70015] dark:bg-[#1C1C1E] dark:hover:border-[#FF453A]/35 dark:hover:bg-[#FF453A]/15 dark:hover:text-[#FF6961] cursor-pointer transition-colors"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Supprimer
                            </button>
                          )}
                        </div>
                      </div>

                      {isEditingIcon && (
                        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--ios-separator)] pt-3">
                          <span className="mr-1 text-[11px] font-medium text-[var(--ios-label-secondary)]">
                            Choisir un picto :
                          </span>
                          {DISCIPLINE_ICON_KEYS.map((iconKey) => {
                            const meta = DISCIPLINE_ICON_PRESETS[iconKey];
                            const active = item.iconKey === iconKey;
                            return (
                              <button
                                key={iconKey}
                                type="button"
                                onClick={async () => {
                                  await updateCustomDisciplineIcon({
                                    name: item.name,
                                    slug: item.id,
                                    colorKey: item.colorKey,
                                    iconKey,
                                    coachUid,
                                  });
                                  setEditingIconDiscId(null);
                                }}
                                title={meta.label}
                                aria-label={`${meta.label} pour ${item.name}`}
                                className={`flex h-8 w-8 items-center justify-center rounded-[10px] border cursor-pointer transition-colors ${
                                  active
                                    ? `${preset.softBg} ${preset.border} ${preset.text} ring-2 ring-[#007AFF]/25 dark:ring-[#0A84FF]/35`
                                    : 'border-[var(--ios-separator)] bg-white text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:bg-[#1C1C1E] dark:hover:bg-[#3A3A3C]'
                                }`}
                              >
                                <DisciplineIcon
                                  iconKey={iconKey}
                                  className="h-4 w-4"
                                />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}

      {isCoachAdmin && pendingCoachRequestsCount > 0 && onOpenCoachesAdmin && (
        <div className="mt-5 flex flex-col gap-3 rounded-[16px] border border-[#FF9500]/30 bg-[#FF9500]/12 p-4 dark:border-[#FF9F0A]/35 dark:bg-[#FF9F0A]/15 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 text-sm text-[#C93400] dark:text-[#FF9F0A]">
            <ShieldCheck className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>
              <strong>
                {pendingCoachRequestsCount} demande
                {pendingCoachRequestsCount > 1 ? 's' : ''} en attente
              </strong>{' '}
              de validation administrateur (accès coach ou nomination).
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenCoachesAdmin}
            className="min-h-[40px] rounded-[12px] bg-[#FF9500] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#E08600] dark:bg-[#FF9F0A] dark:text-black dark:hover:bg-[#FFB340] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Examiner les demandes
          </button>
        </div>
      )}

      {eventActionFeedback && (
        <div
          role="status"
          className={`mt-5 flex items-center justify-between gap-3 rounded-[12px] border px-4 py-3 text-xs font-medium ${
            eventActionFeedback.type === 'success'
              ? 'border-[#34C759]/30 bg-[#34C759]/12 text-[#248A3D] dark:border-[#30D158]/35 dark:bg-[#30D158]/15 dark:text-[#30D158]'
              : 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#D70015] dark:border-[#FF453A]/35 dark:bg-[#FF453A]/15 dark:text-[#FF6961]'
          }`}
        >
          <span>{eventActionFeedback.text}</span>
          <button
            type="button"
            onClick={() => setEventActionFeedback(null)}
            className="shrink-0 font-semibold underline cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Content */}
      {events.length === 0 ? (
        <div className="mt-8 rounded-[16px] border border-dashed border-[var(--ios-separator)] bg-white p-8 text-center dark:bg-[#1C1C1E] sm:p-12">
          <CalendarPlus className="mx-auto h-10 w-10 text-[var(--ios-label-tertiary)]" aria-hidden="true" />
          <h3 className="mt-3 ios-title-3 font-semibold text-[var(--ios-label)]">
            Aucun événement sportif programmé
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--ios-label-secondary)]">
            Créez votre première séance sportive ou générez un planning d’exemple pour démarrer immédiatement.
          </p>
          <div className="mt-6 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onCreateEvent}
              className="min-h-[44px] rounded-[12px] bg-[#007AFF] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#0070E0] cursor-pointer transition-colors"
            >
              + Créer ma première séance
            </button>
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="min-h-[44px] rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-4 py-2 text-sm font-medium text-[var(--ios-label)] hover:bg-black/5 dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] disabled:opacity-60 cursor-pointer transition-colors"
            >
              {seeding ? 'Création en cours...' : 'Générer 5 séances d’exemple'}
            </button>
          </div>
        </div>
      ) : (
        <>
          {upcomingEvents.length === 0 ? (
            <div className="mt-5 rounded-[16px] border border-dashed border-[var(--ios-separator)] bg-white p-6 text-center dark:bg-[#1C1C1E]">
              <p className="ios-headline text-[var(--ios-label)]">
                Aucun événement sportif à venir
              </p>
              <p className="mt-1 text-xs text-[var(--ios-label-secondary)]">
                Planifiez une nouvelle séance ou dépliez vos événements passés ci-dessous.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="mt-5 space-y-3 md:hidden">
                {upcomingEvents.map(renderMobileEventCard)}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="mt-6 hidden overflow-hidden rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E] md:block">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead className="border-b border-[var(--ios-separator)] bg-[#F2F2F7] text-xs font-semibold text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]">
                      <tr>
                        <th className="px-3 py-3 lg:px-4 lg:py-3.5 whitespace-nowrap">Date & Horaire</th>
                        <th className="px-3 py-3 lg:px-4 lg:py-3.5">Séance & Discipline</th>
                        <th className="px-3 py-3 lg:px-4 lg:py-3.5">Ville & Lieu</th>
                        <th className="px-3 py-3 lg:px-4 lg:py-3.5 text-right whitespace-nowrap">Inscrits</th>
                        <th className="px-3 py-3 lg:px-4 lg:py-3.5 whitespace-nowrap">Statut</th>
                        <th className="px-3 py-3 lg:px-4 lg:py-3.5 text-right whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ios-separator)]">
                      {upcomingEvents.map(renderDesktopEventRow)}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* Collapsible Past Events Section */}
          {pastEvents.length > 0 && (
            <div className="mt-6 rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]">
              <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <button
                  type="button"
                  onClick={() => setPastEventsExpanded((prev) => !prev)}
                  aria-expanded={pastEventsExpanded}
                  aria-controls="coach-past-events-body"
                  className="flex flex-1 items-center gap-3 text-left min-w-0 cursor-pointer"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#F2F2F7] text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]">
                    <History className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--ios-label)]">
                      Événements passés ({pastEvents.length})
                    </p>
                    <p className="text-xs text-[var(--ios-label-secondary)]">
                      {pastEventsExpanded
                        ? 'Séances dont la date est passée — cliquez pour replier'
                        : 'Séances dont la date est passée — cliquez pour déplier'}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setPastEventsExpanded((prev) => !prev)}
                  aria-expanded={pastEventsExpanded}
                  aria-controls="coach-past-events-body"
                  aria-label={
                    pastEventsExpanded
                      ? 'Replier les événements passés'
                      : 'Déplier les événements passés'
                  }
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--ios-separator)] text-[var(--ios-label-secondary)] hover:bg-[#F2F2F7] hover:text-[var(--ios-label)] dark:bg-[#2C2C2E] dark:hover:bg-[#3A3A3C] cursor-pointer transition-colors"
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform duration-200 ${
                      pastEventsExpanded ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {pastEventsExpanded && (
                <div
                  id="coach-past-events-body"
                  className="border-t border-[var(--ios-separator)] p-3 sm:p-4"
                >
                  {/* Mobile Past Events (< md) */}
                  <div className="space-y-3 md:hidden">
                    {pastEvents.map(renderMobileEventCard)}
                  </div>

                  {/* Desktop Past Events Table (>= md) */}
                  <div className="hidden overflow-hidden rounded-[12px] border border-[var(--ios-separator)] md:block">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead className="border-b border-[var(--ios-separator)] bg-[#F2F2F7] text-xs font-semibold text-[var(--ios-label-secondary)] dark:bg-[#2C2C2E]">
                          <tr>
                            <th className="px-3 py-3 lg:px-4 lg:py-3.5 whitespace-nowrap">Date & Horaire</th>
                            <th className="px-3 py-3 lg:px-4 lg:py-3.5">Séance & Discipline</th>
                            <th className="px-3 py-3 lg:px-4 lg:py-3.5">Ville & Lieu</th>
                            <th className="px-3 py-3 lg:px-4 lg:py-3.5 text-right whitespace-nowrap">Inscrits</th>
                            <th className="px-3 py-3 lg:px-4 lg:py-3.5 whitespace-nowrap">Statut</th>
                            <th className="px-3 py-3 lg:px-4 lg:py-3.5 text-right whitespace-nowrap">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--ios-separator)]">
                          {pastEvents.map(renderDesktopEventRow)}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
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
