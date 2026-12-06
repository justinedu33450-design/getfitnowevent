import {
  BookingAvailabilityState,
  EventPaymentMode,
  FitnessLevel,
  PaymentStatus,
  Registration,
  SportEvent,
  VALIDATION_LIMITS,
} from '../types';
import {
  isAppleMobileDevice,
  isStandaloneApplePwa,
} from './deviceGeolocation';

export function getEventCoachNames(
  event: Pick<SportEvent, 'coachName' | 'coachNames'>
): string[] {
  if (Array.isArray(event.coachNames) && event.coachNames.length > 0) {
    const cleaned = event.coachNames
      .map((name) => name.trim())
      .filter(Boolean);
    if (cleaned.length > 0) return cleaned;
  }
  const split = (event.coachName || '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  return split.length > 0 ? split : [];
}

export function formatEventCoachesLabel(
  event: Pick<SportEvent, 'coachName' | 'coachNames'>
): string {
  const names = getEventCoachNames(event);
  if (names.length === 0) return 'Coach';
  return names.join(', ');
}

export function getEventCoachFirstName(
  event: Pick<SportEvent, 'coachName' | 'coachNames' | 'coachUids'> | null | undefined,
  actingCoachUid?: string | null,
  fallbackCoachName?: string | null
): string {
  let targetName = '';
  if (event) {
    const names = getEventCoachNames(event);
    if (
      actingCoachUid &&
      Array.isArray(event.coachUids) &&
      event.coachUids.length > 0
    ) {
      const idx = event.coachUids.indexOf(actingCoachUid);
      if (idx >= 0 && names[idx]) {
        targetName = names[idx];
      }
    }
    if (!targetName && names.length > 0) {
      targetName = names[0];
    }
  }
  if (!targetName && fallbackCoachName) {
    targetName = fallbackCoachName.trim();
  }
  const firstToken = targetName.trim().split(/\s+/)[0] || '';
  return firstToken || 'Votre coach';
}

export function buildRegistrationAckMessage(coachFirstName: string): string {
  return `${coachFirstName} a bien pris en compte votre inscription à l'événement.`;
}

export function isRegistrationAckMessage(text?: string | null): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return (
    lower.includes('a bien pris en compte votre inscription') ||
    lower.includes("a bien pris en compte l'inscription")
  );
}

export function hasEventDuration(
  event: Pick<SportEvent, 'durationMinutes' | 'isDurationDisabled'> | null | undefined
): boolean {
  return Boolean(
    event &&
      !event.isDurationDisabled &&
      typeof event.durationMinutes === 'number' &&
      Number.isFinite(event.durationMinutes) &&
      event.durationMinutes > 0
  );
}

export function getEventDurationMinutes(
  event: Pick<SportEvent, 'durationMinutes' | 'isDurationDisabled'> | null | undefined
): number {
  return hasEventDuration(event) ? Math.round(event!.durationMinutes) : 0;
}

export function getEventEndMs(
  event: Pick<SportEvent, 'startAt' | 'durationMinutes' | 'isDurationDisabled'>
): number {
  return event.startAt.toMillis() + getEventDurationMinutes(event) * 60 * 1000;
}

export const PERMANENT_EVENT_SENTINEL_ISO = '2099-12-31T12:00:00.000Z';
export const PERMANENT_EVENT_SENTINEL_DATE = new Date(PERMANENT_EVENT_SENTINEL_ISO);
export const PERMANENT_EVENT_LOCATION = 'Accès libre';
export const PERMANENT_EVENT_CITY = 'Partout';

export function isPermanentStartAt(
  ts?: { toDate?: () => Date } | null
): boolean {
  const year = ts?.toDate?.()?.getUTCFullYear?.() ?? 0;
  return year >= 2090;
}

export function isPermanentGeneralEvent(
  event?:
    | (Pick<SportEvent, 'startAt'> &
        Partial<
          Pick<
            SportEvent,
            | 'isPermanent'
            | 'isUnlimitedCapacity'
            | 'isDurationDisabled'
            | 'durationMinutes'
            | 'city'
          >
        >)
    | null
): boolean {
  if (!event) return false;
  if (event.isPermanent === true) return true;
  const cleanCity = (event.city || '').trim().toLowerCase();
  return (
    Boolean(event.isUnlimitedCapacity) &&
    isPermanentStartAt(event.startAt) &&
    (cleanCity === 'partout' ||
      cleanCity === 'accès partout' ||
      cleanCity === 'acces partout' ||
      cleanCity === 'sans ville')
  );
}

export function getRegistrationEndMs(
  reg: Registration,
  matchedEvent?: SportEvent | null
): number {
  if (matchedEvent) {
    return getEventEndMs(matchedEvent);
  }
  if (reg.eventEndAt) {
    return reg.eventEndAt.toMillis();
  }
  if (
    typeof reg.eventDurationMinutes === 'number' &&
    reg.eventDurationMinutes > 0
  ) {
    return reg.eventStartAt.toMillis() + reg.eventDurationMinutes * 60 * 1000;
  }
  return reg.eventStartAt.toMillis();
}

export function normalizeBookingCutoffMinutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  const rounded = Math.round(value);
  if (rounded <= VALIDATION_LIMITS.BOOKING_CUTOFF_MINUTES_MIN) return 0;
  if (rounded >= VALIDATION_LIMITS.BOOKING_CUTOFF_MINUTES_MAX) {
    return VALIDATION_LIMITS.BOOKING_CUTOFF_MINUTES_MAX;
  }
  return rounded;
}

export function formatBookingCutoffLabel(minutes: number): string {
  const safe = normalizeBookingCutoffMinutes(minutes);
  if (safe === 0) return 'au début de la séance';
  if (safe < 60) return `${safe} min`;
  if (safe % 1440 === 0) {
    const days = safe / 1440;
    return `${days} jour${days > 1 ? 's' : ''}`;
  }
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${String(mins).padStart(2, '0')}`;
}

export interface BookingEvaluation {
  state: BookingAvailabilityState;
  isAutoCancelledNoRegistrants: boolean;
  isUnlimited: boolean;
  remainingSpots: number | null;
  startMs: number;
  endMs: number;
  cutoffMinutes: number;
  cutoffMs: number;
  msUntilCutoff: number;
  msUntilStart: number;
  statusLabel: string;
  helperText: string;
  capacityLabel: string;
}

export function evaluateEventBooking(
  event: SportEvent,
  nowMs: number = Date.now(),
  options?: { hideRegisteredCount?: boolean }
): BookingEvaluation {
  const hideRegisteredCount = Boolean(options?.hideRegisteredCount);
  const startMs = event.startAt.toMillis();
  const effectiveDuration = getEventDurationMinutes(event);
  const endMs = startMs + effectiveDuration * 60 * 1000;
  const isPermanent = isPermanentGeneralEvent(event);

  if (isPermanent) {
    const permanentCapacityLabel = hideRegisteredCount
      ? event.status === 'cancelled'
        ? 'Séance annulée'
        : 'Places illimitées · Accessible partout'
      : `${event.registeredCount} inscrit${event.registeredCount > 1 ? 's' : ''} · Places illimitées`;

    if (event.status === 'cancelled') {
      return {
        state: 'cancelled',
        isAutoCancelledNoRegistrants: false,
        isUnlimited: true,
        remainingSpots: null,
        startMs,
        endMs,
        cutoffMinutes: 0,
        cutoffMs: startMs,
        msUntilCutoff: startMs - nowMs,
        msUntilStart: startMs - nowMs,
        statusLabel: 'Inscriptions clôturées · Séance annulée',
        helperText: 'Inscriptions clôturées : cette séance est actuellement suspendue.',
        capacityLabel: permanentCapacityLabel,
      };
    }

    return {
      state: 'open',
      isAutoCancelledNoRegistrants: false,
      isUnlimited: true,
      remainingSpots: null,
      startMs,
      endMs,
      cutoffMinutes: 0,
      cutoffMs: startMs,
      msUntilCutoff: startMs - nowMs,
      msUntilStart: startMs - nowMs,
      statusLabel: 'Accès permanent',
      helperText: !event.isPaid
        ? 'Séance en accès permanent libre, sans date, sans ville, sans limite et sans identification.'
        : 'Séance accessible en permanence, sans date imposée, sans ville et sans limite de places.',
      capacityLabel: permanentCapacityLabel,
    };
  }

  const cutoffMinutes = normalizeBookingCutoffMinutes(event.bookingCutoffMinutes);
  const cutoffMs = startMs - cutoffMinutes * 60 * 1000;
  const msUntilCutoff = cutoffMs - nowMs;
  const msUntilStart = startMs - nowMs;
  const isUnlimited = Boolean(event.isUnlimitedCapacity);
  const remainingSpots = isUnlimited
    ? null
    : Math.max(0, event.maxCapacity - event.registeredCount);

  const isClosedZeroRegistrants =
    event.status === 'published' &&
    cutoffMinutes > 0 &&
    nowMs >= cutoffMs &&
    event.registeredCount === 0;

  const isAutoCancelledNoRegistrants =
    (event.status === 'cancelled' && event.cancelReason === 'no_registrants') ||
    isClosedZeroRegistrants;

  const capacityLabel = hideRegisteredCount
    ? isAutoCancelledNoRegistrants
      ? 'Pas d’inscrit · Séance annulée'
      : event.status === 'cancelled'
        ? 'Séance annulée'
        : isUnlimited
          ? 'Places illimitées'
          : (remainingSpots ?? 0) <= 0
            ? 'Séance complète'
            : nowMs >= startMs || (remainingSpots ?? 0) <= 3
              ? 'Places limitées'
              : 'Places disponibles'
    : isUnlimited
      ? `${event.registeredCount} inscrit${event.registeredCount > 1 ? 's' : ''} · Places illimitées`
      : `${event.registeredCount}/${event.maxCapacity} inscrits · ${remainingSpots} place${(remainingSpots ?? 0) > 1 ? 's' : ''} restante${(remainingSpots ?? 0) > 1 ? 's' : ''}`;

  if (isAutoCancelledNoRegistrants) {
    const cutoffDate = new Date(cutoffMs);
    const cutoffTimeLabel = formatFrenchTime(cutoffDate);
    return {
      state: 'cancelled',
      isAutoCancelledNoRegistrants: true,
      isUnlimited,
      remainingSpots,
      startMs,
      endMs,
      cutoffMinutes,
      cutoffMs,
      msUntilCutoff,
      msUntilStart,
      statusLabel: 'Inscriptions clôturées · Séance annulée',
      helperText:
        isClosedZeroRegistrants
          ? `Inscriptions clôturées (${formatBookingCutoffLabel(cutoffMinutes)} avant le début, à ${cutoffTimeLabel}) — pas d’inscrit à cette séance, séance annulée.`
          : 'Inscriptions clôturées — pas d’inscrit à cette séance, séance annulée.',
      capacityLabel,
    };
  }

  if (event.status === 'cancelled') {
    return {
      state: 'cancelled',
      isAutoCancelledNoRegistrants: false,
      isUnlimited,
      remainingSpots,
      startMs,
      endMs,
      cutoffMinutes,
      cutoffMs,
      msUntilCutoff,
      msUntilStart,
      statusLabel: 'Inscriptions clôturées · Séance annulée',
      helperText: 'Inscriptions clôturées : séance annulée.',
      capacityLabel,
    };
  }

  if (nowMs >= startMs) {
    const isOngoing = effectiveDuration > 0 && nowMs < endMs;
    return {
      state: 'past',
      isAutoCancelledNoRegistrants: false,
      isUnlimited,
      remainingSpots,
      startMs,
      endMs,
      cutoffMinutes,
      cutoffMs,
      msUntilCutoff,
      msUntilStart,
      statusLabel: isOngoing ? 'En cours' : 'Terminée',
      helperText: isOngoing
        ? 'Inscriptions fermées — la séance est actuellement en cours.'
        : 'Inscriptions fermées — cette séance est terminée.',
      capacityLabel,
    };
  }

  if (cutoffMinutes > 0 && nowMs >= cutoffMs) {
    const cutoffDate = new Date(cutoffMs);
    const cutoffTimeLabel = formatFrenchTime(cutoffDate);
    return {
      state: 'closed',
      isAutoCancelledNoRegistrants: false,
      isUnlimited,
      remainingSpots,
      startMs,
      endMs,
      cutoffMinutes,
      cutoffMs,
      msUntilCutoff,
      msUntilStart,
      statusLabel: 'Inscriptions clôturées',
      helperText: `Inscriptions clôturées (${formatBookingCutoffLabel(cutoffMinutes)} avant le début, à ${cutoffTimeLabel}).`,
      capacityLabel,
    };
  }

  if (!isUnlimited && (remainingSpots ?? 0) <= 0) {
    return {
      state: 'full',
      isAutoCancelledNoRegistrants: false,
      isUnlimited,
      remainingSpots: 0,
      startMs,
      endMs,
      cutoffMinutes,
      cutoffMs,
      msUntilCutoff,
      msUntilStart,
      statusLabel: 'Complet',
      helperText: 'Toutes les places disponibles ont été réservées.',
      capacityLabel,
    };
  }

  const startTimeLabel = formatFrenchTime(new Date(startMs));
  const cutoffTimeLabel = formatFrenchTime(new Date(cutoffMs));
  const helperText =
    cutoffMinutes > 0
      ? `Inscriptions ouvertes · Clôture ${formatBookingCutoffLabel(cutoffMinutes)} avant le début (${cutoffTimeLabel}, ${formatDurationRemaining(msUntilCutoff)} restant).`
      : `Inscriptions ouvertes jusqu’au début de la séance à ${startTimeLabel} (${formatDurationRemaining(msUntilStart)} restant).`;

  return {
    state: 'open',
    isAutoCancelledNoRegistrants: false,
    isUnlimited,
    remainingSpots,
    startMs,
    endMs,
    cutoffMinutes,
    cutoffMs,
    msUntilCutoff,
    msUntilStart,
    statusLabel: 'Inscriptions ouvertes',
    helperText,
    capacityLabel,
  };
}

export function canMemberMessageEventCoach(
  event: SportEvent,
  nowMs: number = Date.now(),
  evaluation?: BookingEvaluation
): boolean {
  const hasCoachTarget = Boolean(event.coachUids?.[0] || event.createdBy);
  if (!hasCoachTarget) return false;
  const evalInfo = evaluation ?? evaluateEventBooking(event, nowMs);
  if (nowMs >= evalInfo.startMs) return false;
  if (evalInfo.state === 'cancelled' && !evalInfo.isAutoCancelledNoRegistrants) {
    return false;
  }
  return true;
}

export function formatCapacityCompact(event: SportEvent): string {
  if (event.isUnlimitedCapacity) {
    return `${event.registeredCount} · Illimité`;
  }
  return `${event.registeredCount}/${event.maxCapacity}`;
}

export function formatDurationRemaining(ms: number): string {
  if (ms <= 0) return '0 min';
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `${days}j ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${String(minutes).padStart(2, '0')}m`;
  }
  return `${minutes} min`;
}

export function formatFrenchTime(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatFrenchDateShort(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date);
}

export function formatFrenchDateLong(date: Date): string {
  return new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatTimeRange(start: Date, durationMinutes: number): string {
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) {
    return formatFrenchTime(start);
  }
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  return `${formatFrenchTime(start)} – ${formatFrenchTime(end)}`;
}

export function toLocalDateInputValue(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toLocalTimeInputValue(date: Date): string {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function isSameCalendarDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function getMonthDaysGrid(year: number, monthIndex: number): Date[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDayOffset = (firstOfMonth.getDay() + 6) % 7;
  const gridStart = new Date(year, monthIndex, 1 - startDayOffset);
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const totalCells = Math.ceil((startDayOffset + daysInMonth) / 7) * 7;

  const days: Date[] = [];
  for (let i = 0; i < totalCells; i++) {
    days.push(
      new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + i
      )
    );
  }
  return days;
}

export function getWeekDays(anchorDate: Date): Date[] {
  const dayOffset = (anchorDate.getDay() + 6) % 7;
  const monday = new Date(
    anchorDate.getFullYear(),
    anchorDate.getMonth(),
    anchorDate.getDate() - dayOffset
  );
  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    days.push(
      new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)
    );
  }
  return days;
}

function sha256HexFallback(bytes: Uint8Array): string {
  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
    0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
    0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
    0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
    0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
    0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const s1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + s1 + ch + k[i] + w[i]) >>> 0;
      const s0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + maj) >>> 0;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  return h.map((val) => val.toString(16).padStart(8, '0')).join('');
}

export async function hashEmailKey(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const encoded = new TextEncoder().encode(normalized);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', encoded);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hex = hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
    return hex.slice(0, 24);
  }
  return sha256HexFallback(encoded).slice(0, 24);
}

export function downloadEventIcs(event: SportEvent): void {
  if (isPermanentGeneralEvent(event)) {
    return;
  }
  const start = event.startAt.toDate();
  const effectiveDuration = getEventDurationMinutes(event);
  const end =
    effectiveDuration > 0
      ? new Date(start.getTime() + effectiveDuration * 60 * 1000)
      : null;
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const escapeIcs = (text: string) =>
    text.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  const safeExternalUrl = getSafeExternalHref(event.externalUrl);
  const fullLocation = [event.location, event.city, event.region]
    .filter(Boolean)
    .join(', ');
  const baseDescription = `${event.description || 'Séance sportive'} — ${formatEventCoachesLabel(event)}`;
  const fullDescription = safeExternalUrl
    ? `${baseDescription}\nLien : ${safeExternalUrl}`
    : baseDescription;

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//GetFitNow Event//FR',
    'BEGIN:VEVENT',
    `UID:${event.id}@getfitnow-event`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    ...(end ? [`DTEND:${fmt(end)}`] : []),
    `SUMMARY:${escapeIcs(`${event.title} (${event.discipline})`)}`,
    `LOCATION:${escapeIcs(fullLocation)}`,
    `DESCRIPTION:${escapeIcs(fullDescription)}`,
    ...(safeExternalUrl ? [`URL:${safeExternalUrl}`] : []),
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const icsContent = icsLines.join('\r\n');

  if (isAppleMobileDevice()) {
    const dataUrl = `data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent)}`;
    const link = document.createElement('a');
    link.href = dataUrl;
    if (!isStandaloneApplePwa()) {
      link.download = `seance-${event.id}.ics`;
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    return;
  }

  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `seance-${event.id}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function exportCsv(filename: string, headers: string[], rows: string[][]): void {
  const escapeCell = (val: string) => {
    const safe = val.replace(/"/g, '""');
    return `"${safe}"`;
  };
  const csvLines = [
    headers.map(escapeCell).join(';'),
    ...rows.map((r) => r.map(escapeCell).join(';')),
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function formatPriceEuros(priceCents: number): string {
  const safeCents = Math.max(0, Math.round(priceCents));
  if (safeCents === 0) return '0 €';
  const isWhole = safeCents % 100 === 0;
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safeCents / 100);
}

export function formatEventPrice(
  event: Pick<SportEvent, 'isPaid' | 'priceCents'>
): string {
  if (event.isPaid && typeof event.priceCents === 'number' && event.priceCents > 0) {
    return formatPriceEuros(event.priceCents);
  }
  return 'Gratuit';
}

export function formatPaymentModeLabel(mode?: EventPaymentMode): string {
  if (mode === 'onsite') return 'Sur place';
  if (mode === 'both') return 'Carte ou sur place';
  return 'Carte en ligne';
}

export function getRegistrationPaymentBadgeInfo(
  reg: Pick<
    Registration,
    'amountCents' | 'paymentStatus' | 'paymentMethod' | 'cardBrand' | 'cardLast4'
  >
): {
  status: PaymentStatus;
  label: string;
  shortLabel: string;
  amountLabel: string;
} {
  const amount = typeof reg.amountCents === 'number' ? reg.amountCents : 0;
  const amountLabel = amount > 0 ? formatPriceEuros(amount) : 'Gratuit';
  const status: PaymentStatus =
    reg.paymentStatus ?? (amount > 0 ? 'pending' : 'free');

  if (status === 'free' || amount <= 0) {
    return {
      status: 'free',
      label: 'Gratuit',
      shortLabel: 'Gratuit',
      amountLabel: 'Gratuit',
    };
  }

  if (status === 'paid') {
    const cardDetails =
      reg.paymentMethod === 'card' && reg.cardLast4
        ? ` · ${reg.cardBrand || 'CB'} •••• ${reg.cardLast4}`
        : reg.paymentMethod === 'onsite'
          ? ' · Sur place'
          : '';
    return {
      status: 'paid',
      label: `Payé (${amountLabel})${cardDetails}`,
      shortLabel: `Payé · ${amountLabel}`,
      amountLabel,
    };
  }

  if (status === 'refunded') {
    return {
      status: 'refunded',
      label: `Remboursé (${amountLabel})`,
      shortLabel: `Remboursé · ${amountLabel}`,
      amountLabel,
    };
  }

  return {
    status: 'pending',
    label: `À régler sur place (${amountLabel})`,
    shortLabel: `Sur place · ${amountLabel}`,
    amountLabel,
  };
}

export const FITNESS_LEVEL_OPTIONS: ReadonlyArray<{
  value: FitnessLevel;
  label: string;
  shortLabel: string;
  frequency: string;
}> = [
  {
    value: 'beginner',
    label: 'Débutant (0/1 fois par semaine)',
    shortLabel: 'Débutant (0/1×/sem.)',
    frequency: '0/1 fois par semaine',
  },
  {
    value: 'intermediate',
    label: 'Intermédiaire (2/4 fois par semaine)',
    shortLabel: 'Intermédiaire (2/4×/sem.)',
    frequency: '2/4 fois par semaine',
  },
  {
    value: 'advanced',
    label: 'Avancé (5 fois et + par semaine)',
    shortLabel: 'Avancé (5+×/sem.)',
    frequency: '5 fois et + par semaine',
  },
];

export function formatFitnessLevelLabel(
  level?: FitnessLevel | '' | null,
  short = false
): string {
  if (!level) return '';
  const match = FITNESS_LEVEL_OPTIONS.find((opt) => opt.value === level);
  if (!match) return '';
  return short ? match.shortLabel : match.label;
}

export function isValidBirthDateString(birthDate?: string | null): boolean {
  const clean = (birthDate ?? '').trim();
  if (!clean) return false;
  if (!VALIDATION_LIMITS.BIRTH_DATE_REGEX.test(clean)) return false;
  const [yStr, mStr, dStr] = clean.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1900 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return false;
  }
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return false;
  }
  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return parsed.getTime() <= todayMidnight.getTime();
}

export function calculateAgeFromBirthDate(
  birthDate?: string | null,
  referenceDate: Date = new Date()
): number | null {
  const clean = (birthDate ?? '').trim();
  if (!isValidBirthDateString(clean)) return null;
  const [yStr, mStr, dStr] = clean.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  let age = referenceDate.getFullYear() - year;
  const currentMonth = referenceDate.getMonth() + 1;
  const currentDay = referenceDate.getDate();
  if (currentMonth < month || (currentMonth === month && currentDay < day)) {
    age -= 1;
  }
  if (age < 0 || age > 125) return null;
  return age;
}

export function isBirthdayToday(
  birthDate?: string | null,
  referenceDate: Date = new Date()
): boolean {
  const clean = (birthDate ?? '').trim();
  if (!isValidBirthDateString(clean)) return false;
  const [, mStr, dStr] = clean.split('-');
  const birthMonth = Number(mStr);
  const birthDay = Number(dStr);
  return (
    referenceDate.getMonth() + 1 === birthMonth &&
    referenceDate.getDate() === birthDay
  );
}

export function formatBirthDateFrench(birthDate?: string | null): string {
  const clean = (birthDate ?? '').trim();
  if (!isValidBirthDateString(clean)) return '';
  const [yStr, mStr, dStr] = clean.split('-');
  const date = new Date(Number(yStr), Number(mStr) - 1, Number(dStr));
  return new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date);
}

export function formatPublicAuthorName(
  firstName?: string | null,
  lastName?: string | null,
  fallbackDisplayName?: string | null
): string {
  const first = (firstName ?? '').trim();
  const last = (lastName ?? '').trim();
  let candidate = '';
  if (first && last) {
    candidate = `${first} ${last.charAt(0).toUpperCase()}.`;
  } else if (first) {
    candidate = first;
  } else if (fallbackDisplayName && fallbackDisplayName.trim()) {
    const parts = fallbackDisplayName.trim().split(/\s+/);
    if (parts.length >= 2) {
      candidate = `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
    } else {
      candidate = parts[0];
    }
  }
  const clean = candidate
    .trim()
    .slice(0, VALIDATION_LIMITS.REVIEW_AUTHOR_NAME_MAX);
  return clean.length >= VALIDATION_LIMITS.REVIEW_AUTHOR_NAME_MIN
    ? clean
    : 'Adhérent';
}

export function normalizeEventExternalUrl(raw?: string | null): {
  url: string;
  error?: string;
} {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    return { url: '' };
  }
  if (/\s/.test(trimmed)) {
    return {
      url: '',
      error: 'Le lien ne doit pas contenir d’espaces.',
    };
  }
  if (trimmed.startsWith('/')) {
    return {
      url: '',
      error: 'Veuillez saisir une adresse web complète commençant par https:// ou http://.',
    };
  }

  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  if (hasExplicitScheme && !/^https?:\/\//i.test(trimmed)) {
    return {
      url: '',
      error: 'Le lien doit utiliser le protocole https:// ou http://.',
    };
  }

  const candidate = hasExplicitScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        url: '',
        error: 'Le lien doit utiliser le protocole https:// ou http://.',
      };
    }
    if (
      !parsed.hostname ||
      !parsed.hostname.includes('.') ||
      parsed.hostname.startsWith('.') ||
      parsed.hostname.endsWith('.')
    ) {
      return {
        url: '',
        error: 'Veuillez saisir une adresse web valide (ex. https://exemple.fr).',
      };
    }
    const finalUrl = parsed.href;
    if (finalUrl.length > VALIDATION_LIMITS.EVENT_URL_MAX || /\s/.test(finalUrl)) {
      return {
        url: '',
        error: `Le lien ne doit pas dépasser ${VALIDATION_LIMITS.EVENT_URL_MAX} caractères.`,
      };
    }
    return { url: finalUrl };
  } catch {
    return {
      url: '',
      error: 'Veuillez saisir une adresse web valide (ex. https://exemple.fr).',
    };
  }
}

export function getSafeExternalHref(raw?: string | null): string | null {
  const trimmed = (raw ?? '').trim();
  if (
    !trimmed ||
    trimmed.length > VALIDATION_LIMITS.EVENT_URL_MAX ||
    /\s/.test(trimmed)
  ) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (!parsed.hostname) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function formatExternalUrlLabel(safeHref: string): string {
  try {
    const parsed = new URL(safeHref);
    const host = parsed.hostname.replace(/^www\./i, '');
    const path =
      parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '';
    const combined = `${host}${path}`;
    return combined.length > 42 ? `${combined.slice(0, 39)}…` : combined;
  } catch {
    return 'Voir le lien';
  }
}

export function getSafeEventCoverImageSrc(raw?: string | null): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed.length > VALIDATION_LIMITS.EVENT_COVER_IMAGE_MAX) {
    return null;
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  return getSafeExternalHref(trimmed);
}

export function parseCoverImagePosition(raw?: string | null): {
  x: number;
  y: number;
} {
  const match = (raw ?? '').trim().match(/^(\d{1,3})%\s+(\d{1,3})%$/);
  if (!match) {
    return { x: 50, y: 50 };
  }
  const x = Math.max(0, Math.min(100, Math.round(Number(match[1]))));
  const y = Math.max(0, Math.min(100, Math.round(Number(match[2]))));
  return { x, y };
}

export function normalizeCoverImagePosition(raw?: string | null): string {
  const { x, y } = parseCoverImagePosition(raw);
  return `${x}% ${y}%`;
}

const TECHNICAL_GUEST_EMAIL_DOMAIN = 'invite.getfitnow.local';

export function isTechnicalGuestEmail(email?: string | null): boolean {
  const clean = (email ?? '').trim().toLowerCase();
  return clean.endsWith(`@${TECHNICAL_GUEST_EMAIL_DOMAIN}`);
}

export function generateTechnicalGuestEmail(
  firstName: string,
  lastName: string,
  index = 0
): string {
  const slug = `${firstName}-${lastName}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 32);
  const prefix = slug || 'invite';
  const nonce = `${Date.now().toString(36)}${Math.random()
    .toString(36)
    .slice(2, 7)}${index > 0 ? `i${index}` : ''}`;
  return `${prefix}.${nonce}@${TECHNICAL_GUEST_EMAIL_DOMAIN}`.slice(
    0,
    VALIDATION_LIMITS.EMAIL_MAX
  );
}

