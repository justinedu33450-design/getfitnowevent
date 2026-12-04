import { fetchApproximateNetworkLocation } from './deviceGeolocation';

export interface SolarCoordinates {
  lat: number;
  lng: number;
}

export interface SolarSchedule {
  theme: 'light' | 'dark';
  sunriseMs: number | null;
  sunsetMs: number | null;
  sunriseLabel: string | null;
  sunsetLabel: string | null;
  polarState: 'normal' | 'always-day' | 'always-night';
}

const SOLAR_COORDS_STORAGE_KEY = 'gfn_solar_coords_v1';
const SOLAR_COORDS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const ZENITH_OFFICIAL = 90.833333;

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function normalizeHours(hours: number): number {
  return ((hours % 24) + 24) % 24;
}

function isValidCoordPair(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function getDayOfYear(year: number, month1To12: number, day: number): number {
  const n1 = Math.floor((275 * month1To12) / 9);
  const n2 = Math.floor((month1To12 + 9) / 12);
  const n3 = 1 + Math.floor((year - 4 * Math.floor(year / 4) + 2) / 3);
  return n1 - n2 * n3 + day - 30;
}

type SolarEventResult =
  | { kind: 'time'; ms: number }
  | { kind: 'always-day' }
  | { kind: 'always-night' };

function computeSolarEventMs(
  year: number,
  month1To12: number,
  day: number,
  lat: number,
  lng: number,
  isSunrise: boolean
): SolarEventResult {
  const n = getDayOfYear(year, month1To12, day);
  const lngHour = lng / 15;
  const t = isSunrise ? n + (6 - lngHour) / 24 : n + (18 - lngHour) / 24;

  const meanAnomaly = 0.9856 * t - 3.289;
  const trueLongitude = normalizeDeg(
    meanAnomaly +
      1.916 * Math.sin(meanAnomaly * DEG_TO_RAD) +
      0.02 * Math.sin(2 * meanAnomaly * DEG_TO_RAD) +
      282.634
  );

  let rightAscension = normalizeDeg(
    RAD_TO_DEG * Math.atan(0.91764 * Math.tan(trueLongitude * DEG_TO_RAD))
  );
  const lQuadrant = Math.floor(trueLongitude / 90) * 90;
  const raQuadrant = Math.floor(rightAscension / 90) * 90;
  rightAscension = (rightAscension + (lQuadrant - raQuadrant)) / 15;

  const sinDec = 0.39782 * Math.sin(trueLongitude * DEG_TO_RAD);
  const cosDec = Math.cos(Math.asin(sinDec));

  const cosH =
    (Math.cos(ZENITH_OFFICIAL * DEG_TO_RAD) -
      sinDec * Math.sin(lat * DEG_TO_RAD)) /
    (cosDec * Math.cos(lat * DEG_TO_RAD));

  if (cosH > 1) {
    return { kind: 'always-night' };
  }
  if (cosH < -1) {
    return { kind: 'always-day' };
  }

  const acosH = RAD_TO_DEG * Math.acos(cosH);
  const localHour = (isSunrise ? 360 - acosH : acosH) / 15;
  const localMeanTime = normalizeHours(
    localHour + rightAscension - 0.06571 * t - 6.622
  );

  const utcMidnightMs = Date.UTC(year, month1To12 - 1, day, 0, 0, 0, 0);
  const utcMs = utcMidnightMs + (localMeanTime - lngHour) * 3_600_000;
  return { kind: 'time', ms: utcMs };
}

function getDaySunWindow(
  baseDate: Date,
  dayOffset: number,
  lat: number,
  lng: number
):
  | { polarState: 'normal'; sunriseMs: number; sunsetMs: number }
  | { polarState: 'always-day' | 'always-night'; sunriseMs: null; sunsetMs: null } {
  const target = new Date(
    baseDate.getFullYear(),
    baseDate.getMonth(),
    baseDate.getDate() + dayOffset,
    12,
    0,
    0,
    0
  );
  const y = target.getFullYear();
  const m = target.getMonth() + 1;
  const d = target.getDate();

  const rise = computeSolarEventMs(y, m, d, lat, lng, true);
  const set = computeSolarEventMs(y, m, d, lat, lng, false);

  if (rise.kind === 'always-night' || set.kind === 'always-night') {
    return { polarState: 'always-night', sunriseMs: null, sunsetMs: null };
  }
  if (rise.kind === 'always-day' || set.kind === 'always-day') {
    return { polarState: 'always-day', sunriseMs: null, sunsetMs: null };
  }

  let sunsetMs = set.ms;
  if (sunsetMs <= rise.ms) {
    sunsetMs += 24 * 60 * 60 * 1000;
  }
  return { polarState: 'normal', sunriseMs: rise.ms, sunsetMs };
}

function formatClockTime(ms: number): string {
  try {
    return new Intl.DateTimeFormat('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    const d = new Date(ms);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  }
}

export function getFallbackSolarCoords(): SolarCoordinates {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz === 'Europe/Paris') {
      return { lat: 48.8566, lng: 2.3522 };
    }
  } catch {
    // Ignore Intl errors
  }
  const offsetHours = -new Date().getTimezoneOffset() / 60;
  const lng = Math.max(-180, Math.min(180, offsetHours * 15));
  return { lat: 46.5, lng };
}

export function getCachedSolarCoords(): SolarCoordinates | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SOLAR_COORDS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      lat?: unknown;
      lng?: unknown;
      updatedAt?: unknown;
    };
    const updatedAt = Number(parsed.updatedAt);
    if (
      !Number.isFinite(updatedAt) ||
      Date.now() - updatedAt > SOLAR_COORDS_TTL_MS
    ) {
      return null;
    }
    if (isValidCoordPair(parsed.lat, parsed.lng)) {
      return { lat: Number(parsed.lat), lng: Number(parsed.lng) };
    }
  } catch {
    // Ignore storage errors
  }
  return null;
}

export function saveCachedSolarCoords(coords: SolarCoordinates): void {
  if (typeof window === 'undefined') return;
  if (!isValidCoordPair(coords.lat, coords.lng)) return;
  try {
    window.localStorage.setItem(
      SOLAR_COORDS_STORAGE_KEY,
      JSON.stringify({
        lat: coords.lat,
        lng: coords.lng,
        updatedAt: Date.now(),
      })
    );
  } catch {
    // Ignore storage errors
  }
}

export function getInitialSolarCoords(): SolarCoordinates {
  return getCachedSolarCoords() ?? getFallbackSolarCoords();
}

export async function resolveSolarCoords(options?: {
  requestIpIfMissing?: boolean;
}): Promise<SolarCoordinates> {
  if (
    typeof navigator !== 'undefined' &&
    'geolocation' in navigator &&
    typeof navigator.permissions?.query === 'function'
  ) {
    try {
      const perm = await navigator.permissions.query({ name: 'geolocation' });
      if (perm.state === 'granted') {
        const gpsCoords = await new Promise<SolarCoordinates | null>(
          (resolve) => {
            navigator.geolocation.getCurrentPosition(
              (pos) =>
                resolve({
                  lat: pos.coords.latitude,
                  lng: pos.coords.longitude,
                }),
              () => resolve(null),
              { enableHighAccuracy: false, timeout: 4000, maximumAge: 600_000 }
            );
          }
        );
        if (gpsCoords && isValidCoordPair(gpsCoords.lat, gpsCoords.lng)) {
          saveCachedSolarCoords(gpsCoords);
          return gpsCoords;
        }
      }
    } catch {
      // Ignore permissions API errors
    }
  }

  const cached = getCachedSolarCoords();
  if (cached) return cached;

  if (options?.requestIpIfMissing) {
    const networkLoc = await fetchApproximateNetworkLocation();
    if (networkLoc && isValidCoordPair(networkLoc.coords.lat, networkLoc.coords.lng)) {
      saveCachedSolarCoords(networkLoc.coords);
      return networkLoc.coords;
    }
  }

  return getFallbackSolarCoords();
}

export function getSolarSchedule(
  nowMs: number,
  coords: SolarCoordinates
): SolarSchedule {
  const safeLat = Math.max(-89.9, Math.min(89.9, coords.lat));
  const safeLng = Math.max(-180, Math.min(180, coords.lng));
  const nowDate = new Date(nowMs);

  const yesterday = getDaySunWindow(nowDate, -1, safeLat, safeLng);
  const today = getDaySunWindow(nowDate, 0, safeLat, safeLng);
  const tomorrow = getDaySunWindow(nowDate, 1, safeLat, safeLng);

  if (today.polarState !== 'normal') {
    return {
      theme: today.polarState === 'always-day' ? 'light' : 'dark',
      sunriseMs: null,
      sunsetMs: null,
      sunriseLabel: null,
      sunsetLabel: null,
      polarState: today.polarState,
    };
  }

  const windows = [yesterday, today, tomorrow].filter(
    (w): w is { polarState: 'normal'; sunriseMs: number; sunsetMs: number } =>
      w.polarState === 'normal'
  );

  const isDaylight = windows.some(
    (w) => nowMs >= w.sunriseMs && nowMs < w.sunsetMs
  );

  return {
    theme: isDaylight ? 'light' : 'dark',
    sunriseMs: today.sunriseMs,
    sunsetMs: today.sunsetMs,
    sunriseLabel: formatClockTime(today.sunriseMs),
    sunsetLabel: formatClockTime(today.sunsetMs),
    polarState: 'normal',
  };
}
