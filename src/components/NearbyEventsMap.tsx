/// <reference types="google.maps" />
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APILoadingStatus,
  Circle,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  Clock,
  Compass,
  Crosshair,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Minus,
  Navigation,
  Plus,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { DisciplineItem, SportEvent } from '../types';
import {
  evaluateEventBooking,
  formatEventCoachesLabel,
  formatEventPrice,
  formatFrenchDateShort,
  formatFrenchTime,
  formatTimeRange,
  isPermanentGeneralEvent,
} from '../utils/dateAndValidation';
import { getDisciplineStyle } from '../utils/disciplineColors';
import {
  consumePrimedGeolocation,
  fetchApproximateNetworkLocation,
  GeolocationAttemptResult,
  isAppleMobileDevice,
  isEmbeddedIframe,
  requestGeolocationSynchronously,
} from '../utils/deviceGeolocation';
import { forceRefreshAppCache } from '../utils/pwaRefresh';
import { DisciplineIcon } from './DisciplineIcon';
import {
  buildMapsDirectionsUrl,
  getExternalMapLinkProps,
  isQuotaError,
  MAPS_ATTRIBUTION_IDS,
  useIsDarkTheme,
  useMapRenderError,
} from './EventLocationMap';
import { PlaceAutocompleteInput, PlaceSelection } from './PlaceAutocompleteInput';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface SearchCenter extends GeoPoint {
  label: string;
  source: 'gps' | 'network' | 'manual';
}

export interface NearbyEventEntry {
  event: SportEvent;
  pos: GeoPoint;
  distanceKm: number | null;
}

const RADIUS_OPTIONS_KM = [5, 10, 25, 50, 100] as const;
const MIN_RADIUS_KM = 1;
const MAX_RADIUS_KM = 150;
const DEFAULT_FRANCE_CENTER: GeoPoint = { lat: 46.603354, lng: 1.888334 };

function computeZoomForRadiusKm(
  radiusKm: number,
  lat: number,
  widthPx: number,
  heightPx: number
): number {
  const safeMinDim = Math.max(
    220,
    Math.min(widthPx || 360, heightPx || 360) - 48
  );
  const diameterMeters = Math.max(500, radiusKm * 2000);
  const cosLat = Math.max(0.15, Math.cos((lat * Math.PI) / 180));
  const rawZoom = Math.log2(
    (safeMinDim * 156543.03392 * cosLat) / diameterMeters
  );
  return Math.max(4, Math.min(16, Number(rawZoom.toFixed(2))));
}

// Ephemeral in-memory session cache only (never persisted to storage or DB)
const sessionResolvedCoordsCache: Record<string, GeoPoint | null> = {};

function buildEventGeoCacheKey(ev: SportEvent): string {
  return `${ev.id}::${ev.location.trim()}::${ev.city.trim()}::${(ev.region || '').trim()}`;
}

export function calculateDistanceKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return earthRadiusKm * c;
}

export function formatDistanceKm(km: number): string {
  if (km < 1) {
    const meters = Math.max(10, Math.round((km * 1000) / 10) * 10);
    return `${meters} m`;
  }
  if (km < 10) {
    return `${km.toFixed(1).replace('.', ',')} km`;
  }
  return `${Math.round(km)} km`;
}

function buildDirectionsUrl(
  origin: SearchCenter | null,
  dest: GeoPoint,
  event: SportEvent
): string {
  return buildMapsDirectionsUrl({
    origin: origin ? { lat: origin.lat, lng: origin.lng } : null,
    originSource: origin?.source,
    dest,
    location: event.location,
    city: event.city,
  });
}

interface QuickStartCity {
  city: string;
  lat: number;
  lng: number;
  count: number;
}

interface NearbyEventsMapProps {
  events: SportEvent[];
  disciplines?: DisciplineItem[];
  nowMs: number;
  isCoach?: boolean;
  registeredEventIds?: Set<string>;
  hasMapsApiKey: boolean;
  autoLocateOnMount?: boolean;
  onSelectEvent: (event: SportEvent) => void;
}

export function NearbyEventsMap({
  events,
  disciplines = [],
  nowMs,
  isCoach = false,
  registeredEventIds,
  hasMapsApiKey,
  autoLocateOnMount = true,
  onSelectEvent,
}: NearbyEventsMapProps) {
  const [searchCenter, setSearchCenter] = useState<SearchCenter | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [manualAddressText, setManualAddressText] = useState('');
  const [showManualPicker, setShowManualPicker] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [recenterNonce, setRecenterNonce] = useState(0);
  const [resolvedVersion, setResolvedVersion] = useState(0);
  const [resolvingPlaces, setResolvingPlaces] = useState(false);
  const mappableEvents = useMemo(
    () => events.filter((ev) => !isPermanentGeneralEvent(ev)),
    [events]
  );
  const hasAutoLocatedRef = useRef(false);
  const userClearedRef = useRef(false);
  const isMountedRef = useRef(true);
  const geoRequestSeqRef = useRef(0);
  const mapWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      geoRequestSeqRef.current += 1;
    };
  }, []);

  const applyGeolocationResult = useCallback(
    async (
      result: GeolocationAttemptResult,
      requestSeq: number,
      isAuto: boolean
    ) => {
      if (!isMountedRef.current || geoRequestSeqRef.current !== requestSeq) {
        return;
      }
      if (result.ok) {
        setLocating(false);
        setSearchCenter({
          lat: result.coords.lat,
          lng: result.coords.lng,
          label: 'Position actuelle de votre appareil',
          source: 'gps',
        });
        setGeoError(null);
        setShowManualPicker(false);
        setRecenterNonce((n) => n + 1);
        return;
      }

      // Automatic fallback to approximate network/IP location when GPS is blocked on iOS/iframe
      const approx = await fetchApproximateNetworkLocation();
      if (!isMountedRef.current || geoRequestSeqRef.current !== requestSeq) {
        return;
      }
      setLocating(false);

      if (approx) {
        setSearchCenter({
          lat: approx.coords.lat,
          lng: approx.coords.lng,
          label: approx.city
            ? `Position approximative (${approx.city})`
            : 'Position approximative (réseau)',
          source: 'network',
        });
        setShowManualPicker(false);
        setRecenterNonce((n) => n + 1);
        if (result.reason === 'denied' || !isAuto) {
          setGeoError(
            isEmbeddedIframe()
              ? 'GPS exact bloqué dans ce cadre intégré : position approximative activée. Ouvrez dans Safari/un onglet pour le GPS exact, ou touchez la carte pour ajuster.'
              : 'GPS exact indisponible sur cet appareil : position approximative activée. Touchez la carte ou choisissez une adresse pour affiner.'
          );
        } else {
          setGeoError(null);
        }
        return;
      }

      if (isAuto && isAppleMobileDevice() && result.reason !== 'denied') {
        setGeoError(
          'Appuyez sur « Me localiser (GPS) » pour autoriser la position sur iPhone/iPad, ou choisissez une ville ci-dessous.'
        );
      } else {
        setGeoError(result.message);
      }
      setShowManualPicker(true);
    },
    []
  );

  // IMPORTANT: Must invoke requestGeolocationSynchronously synchronously inside tap handlers for iOS Safari/PWA
  const requestDeviceLocation = useCallback(() => {
    const requestSeq = ++geoRequestSeqRef.current;
    userClearedRef.current = false;
    setLocating(true);
    setGeoError(null);

    const promise = requestGeolocationSynchronously({
      highAccuracyFirst: !isAppleMobileDevice(),
    });
    void promise.then((result) => {
      void applyGeolocationResult(result, requestSeq, false);
    });
  }, [applyGeolocationResult]);

  useEffect(() => {
    if (hasAutoLocatedRef.current || userClearedRef.current) {
      return;
    }
    hasAutoLocatedRef.current = true;

    const primed = consumePrimedGeolocation();
    if (primed) {
      const requestSeq = ++geoRequestSeqRef.current;
      setLocating(true);
      void primed.then((result) => {
        void applyGeolocationResult(result, requestSeq, true);
      });
      return;
    }

    if (!autoLocateOnMount) {
      return;
    }

    if (isAppleMobileDevice()) {
      // On iOS Safari / standalone PWA, un-gestured getCurrentPosition on mount is blocked by WebKit;
      // only pre-center via approximate IP if at least one known event is nearby (carrier 4G/5G IP
      // frequently resolves to another city like Paris and would hide all local events).
      const requestSeq = ++geoRequestSeqRef.current;
      setLocating(true);
      void fetchApproximateNetworkLocation().then((approx) => {
        if (!isMountedRef.current || geoRequestSeqRef.current !== requestSeq) {
          return;
        }
        setLocating(false);
        if (approx) {
          const locatedEvents = mappableEvents.filter((ev) => ev.hasCoords);
          const hasNearbyKnownEvent =
            locatedEvents.length === 0 ||
            locatedEvents.some(
              (ev) =>
                calculateDistanceKm(approx.coords, {
                  lat: ev.lat,
                  lng: ev.lng,
                }) <= radiusKm
            );
          if (hasNearbyKnownEvent) {
            setSearchCenter({
              lat: approx.coords.lat,
              lng: approx.coords.lng,
              label: approx.city
                ? `Position approximative (${approx.city})`
                : 'Position approximative (réseau)',
              source: 'network',
            });
            setRecenterNonce((n) => n + 1);
          } else {
            setShowManualPicker(true);
          }
        } else {
          setShowManualPicker(true);
        }
      });
      return;
    }

    const requestSeq = ++geoRequestSeqRef.current;
    setLocating(true);
    void requestGeolocationSynchronously({ highAccuracyFirst: false }).then(
      (result) => {
        void applyGeolocationResult(result, requestSeq, true);
      }
    );
  }, [autoLocateOnMount, applyGeolocationResult]);

  const handleClearLocation = () => {
    userClearedRef.current = true;
    setSearchCenter(null);
    setGeoError(null);
    setManualAddressText('');
    setSelectedEventId(null);
    setRecenterNonce((n) => n + 1);
  };

  const handleSelectManualPlace = (place: PlaceSelection) => {
    setManualAddressText(place.location);
    if (place.hasCoords) {
      userClearedRef.current = false;
      setSearchCenter({
        lat: place.lat,
        lng: place.lng,
        label: place.city ? `${place.city}` : place.location,
        source: 'manual',
      });
      setGeoError(null);
      setShowManualPicker(false);
      setRecenterNonce((n) => n + 1);
    }
  };

  const handleSelectQuickCity = (cityItem: QuickStartCity) => {
    userClearedRef.current = false;
    setManualAddressText(cityItem.city);
    setSearchCenter({
      lat: cityItem.lat,
      lng: cityItem.lng,
      label: cityItem.city,
      source: 'manual',
    });
    setGeoError(null);
    setShowManualPicker(false);
    setRecenterNonce((n) => n + 1);
  };

  // Resolve coordinates for events that don't have stored lat/lng yet
  const eventsWithPos = useMemo(() => {
    void resolvedVersion;
    const mapped: NearbyEventEntry[] = [];
    let unlocatedCount = 0;

    mappableEvents.forEach((ev) => {
      const cacheKey = buildEventGeoCacheKey(ev);
      const pos = ev.hasCoords
        ? { lat: ev.lat, lng: ev.lng }
        : sessionResolvedCoordsCache[cacheKey] ?? null;

      if (pos) {
        const distanceKm = searchCenter
          ? calculateDistanceKm(searchCenter, pos)
          : null;
        mapped.push({ event: ev, pos, distanceKm });
      } else {
        unlocatedCount += 1;
      }
    });

    return { mapped, unlocatedCount };
  }, [mappableEvents, searchCenter, resolvedVersion]);

  const quickStartCities = useMemo<QuickStartCity[]>(() => {
    const groups = new Map<
      string,
      { city: string; sumLat: number; sumLng: number; count: number }
    >();
    eventsWithPos.mapped.forEach(({ event, pos }) => {
      const rawCity = event.city?.trim();
      if (!rawCity) return;
      const key = rawCity.toLowerCase();
      const existing = groups.get(key);
      if (existing) {
        existing.sumLat += pos.lat;
        existing.sumLng += pos.lng;
        existing.count += 1;
      } else {
        groups.set(key, {
          city: rawCity,
          sumLat: pos.lat,
          sumLng: pos.lng,
          count: 1,
        });
      }
    });
    return Array.from(groups.values())
      .map((g) => ({
        city: g.city,
        lat: g.sumLat / g.count,
        lng: g.sumLng / g.count,
        count: g.count,
      }))
      .sort((a, b) => a.city.localeCompare(b.city, 'fr'))
      .slice(0, 10);
  }, [eventsWithPos.mapped]);

  const { nearbyEvents, closestOutside } = useMemo(() => {
    if (!searchCenter) {
      const sorted = eventsWithPos.mapped
        .slice()
        .sort((a, b) => a.event.startAt.toMillis() - b.event.startAt.toMillis());
      return {
        nearbyEvents: sorted,
        closestOutside: null as NearbyEventEntry | null,
      };
    }

    const inside: NearbyEventEntry[] = [];
    let nearestOutside: NearbyEventEntry | null = null;

    eventsWithPos.mapped.forEach((entry) => {
      const dist = entry.distanceKm ?? Infinity;
      if (dist <= radiusKm) {
        inside.push(entry);
      } else if (
        !nearestOutside ||
        dist < (nearestOutside.distanceKm ?? Infinity)
      ) {
        nearestOutside = entry;
      }
    });

    inside.sort((a, b) => {
      const da = a.distanceKm ?? Infinity;
      const db = b.distanceKm ?? Infinity;
      if (Math.abs(da - db) > 0.05) return da - db;
      return a.event.startAt.toMillis() - b.event.startAt.toMillis();
    });

    return {
      nearbyEvents: inside,
      closestOutside: nearestOutside,
    };
  }, [eventsWithPos.mapped, searchCenter, radiusKm]);

  useEffect(() => {
    if (
      selectedEventId &&
      !nearbyEvents.some((entry) => entry.event.id === selectedEventId)
    ) {
      setSelectedEventId(null);
    }
  }, [nearbyEvents, selectedEventId]);

  const suggestedLargerRadius = useMemo(() => {
    if (!closestOutside || closestOutside.distanceKm === null) return null;
    const candidates = [5, 10, 25, 50, 100, 150];
    return (
      candidates.find(
        (r) => r > radiusKm && r >= (closestOutside.distanceKm ?? 0)
      ) ?? null
    );
  }, [closestOutside, radiusKm]);

  const updateRadiusKm = useCallback((nextKm: number) => {
    const clamped = Math.max(MIN_RADIUS_KM, Math.min(MAX_RADIUS_KM, Math.round(nextKm)));
    setRadiusKm(clamped);
    setRecenterNonce((n) => n + 1);
  }, []);

  const handleDecreaseRadius = useCallback(() => {
    const step = radiusKm > 50 ? 10 : radiusKm > 10 ? 5 : 1;
    updateRadiusKm(radiusKm - step);
  }, [radiusKm, updateRadiusKm]);

  const handleIncreaseRadius = useCallback(() => {
    const step = radiusKm >= 50 ? 10 : radiusKm >= 10 ? 5 : 1;
    updateRadiusKm(radiusKm + step);
  }, [radiusKm, updateRadiusKm]);

  const handleFocusEventOnMap = (eventId: string) => {
    setSelectedEventId(eventId);
    mapWrapperRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  return (
    <div className="space-y-4">
      {hasMapsApiKey && (
        <NearbyPlaceResolver
          events={mappableEvents}
          onResolvedUpdate={() => setResolvedVersion((v) => v + 1)}
          onResolvingChange={setResolvingPlaces}
        />
      )}

      {/* Location & Radius Control Card */}
      <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white p-4 dark:bg-[#1C1C1E] sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          {/* Device Geolocation Controls */}
          <div className="flex flex-col gap-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={requestDeviceLocation}
                disabled={locating}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0062CC] disabled:opacity-60 dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer whitespace-nowrap touch-manipulation"
              >
                {locating ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LocateFixed className="h-4 w-4" aria-hidden="true" />
                )}
                {locating
                  ? 'Localisation en cours...'
                  : searchCenter?.source === 'gps'
                    ? 'Actualiser ma position'
                    : 'Me localiser (GPS)'}
              </button>

              <button
                type="button"
                onClick={() => setShowManualPicker((prev) => !prev)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3.5 py-2 text-[13px] font-medium text-black transition-colors hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
              >
                <MapPin className="h-3.5 w-3.5 text-[var(--ios-label-secondary)]" aria-hidden="true" />
                {showManualPicker ? 'Fermer la saisie' : 'Autre adresse de départ'}
              </button>

              {searchCenter && (
                <>
                  <button
                    type="button"
                    onClick={() => setRecenterNonce((n) => n + 1)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-medium text-black transition-colors hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer whitespace-nowrap"
                    title="Recentrer la carte sur le rayon"
                  >
                    <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                    Recentrer
                  </button>
                  <button
                    type="button"
                    onClick={handleClearLocation}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-medium text-[var(--ios-label-secondary)] transition-colors hover:bg-black/[0.06] hover:text-black dark:bg-[#2C2C2E] dark:hover:bg-white/[0.12] dark:hover:text-white cursor-pointer whitespace-nowrap"
                    title="Effacer la position utilisée"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Effacer ma position
                  </button>
                </>
              )}
            </div>

            {searchCenter ? (
              <p className="flex items-center gap-1.5 text-[12px] text-[#007AFF] dark:text-[#0A84FF]">
                <Navigation className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate font-medium">
                  Centre actif : {searchCenter.label}
                  {searchCenter.source === 'network'
                    ? ' · Touchez la carte pour affiner'
                    : ''}
                </span>
              </p>
            ) : (
              <p className="text-[12px] text-[var(--ios-label-secondary)]">
                Activez la localisation de votre appareil, saisissez un lieu ou touchez directement la carte pour filtrer par rayon.
              </p>
            )}
          </div>

          {/* Radius Selector */}
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
            <span className="text-[13px] font-semibold text-black dark:text-white whitespace-nowrap">
              Rayon de recherche :
            </span>
            <div
              role="group"
              aria-label="Choisir le rayon en kilomètres"
              className="flex flex-col gap-2 rounded-[12px] bg-[#F2F2F7] p-1.5 dark:border dark:border-[var(--ios-separator)] dark:bg-[#2C2C2E]"
            >
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={handleDecreaseRadius}
                  disabled={radiusKm <= MIN_RADIUS_KM}
                  aria-label="Réduire le rayon et agrandir le zoom sur la carte"
                  title="Réduire le rayon (zoom avant)"
                  className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-white text-black transition-colors hover:bg-black/[0.04] disabled:opacity-40 dark:bg-[#1C1C1E] dark:text-white dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                {RADIUS_OPTIONS_KM.map((km) => (
                  <button
                    key={km}
                    type="button"
                    onClick={() => updateRadiusKm(km)}
                    className={`min-h-[34px] rounded-[8px] px-2.5 py-1 text-[12px] font-semibold tabular-nums whitespace-nowrap cursor-pointer transition-colors ${
                      radiusKm === km
                        ? 'bg-white text-[#007AFF] shadow-xs dark:bg-[#1C1C1E] dark:text-[#0A84FF]'
                        : 'text-[var(--ios-label-secondary)] hover:text-black dark:hover:text-white'
                    }`}
                  >
                    {km} km
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleIncreaseRadius}
                  disabled={radiusKm >= MAX_RADIUS_KM}
                  aria-label="Agrandir le rayon et réduire le zoom sur la carte"
                  title="Agrandir le rayon (zoom arrière)"
                  className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[8px] border border-[var(--ios-separator)] bg-white text-black transition-colors hover:bg-black/[0.04] disabled:opacity-40 dark:bg-[#1C1C1E] dark:text-white dark:hover:bg-white/[0.08] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="flex items-center gap-2.5 px-1">
                <input
                  type="range"
                  min={MIN_RADIUS_KM}
                  max={MAX_RADIUS_KM}
                  step={1}
                  value={radiusKm}
                  onChange={(e) => updateRadiusKm(Number(e.target.value))}
                  aria-label="Ajuster le rayon de recherche pour réduire ou agrandir la carte"
                  className="min-h-[44px] flex-1 cursor-pointer py-2 touch-pan-y accent-[#007AFF] dark:accent-[#0A84FF]"
                />
                <span className="min-w-[52px] text-right text-[12px] font-bold text-[#007AFF] tabular-nums dark:text-[#0A84FF]">
                  {radiusKm} km
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Manual starting address fallback & 1-tap city chips for iOS/Android */}
        {showManualPicker && (
          <ManualStartingPointPanel
            value={manualAddressText}
            hasMapsApiKey={hasMapsApiKey}
            quickStartCities={quickStartCities}
            onChangeText={setManualAddressText}
            onSelectPlace={handleSelectManualPlace}
            onSelectQuickCity={handleSelectQuickCity}
          />
        )}

        {/* Geolocation Error Banner */}
        {geoError && (
          <div
            role="status"
            className="mt-3 flex flex-col gap-2.5 rounded-[12px] border border-[#FF9500]/30 bg-[#FF9500]/10 px-3.5 py-3 text-[13px] text-[#C93400] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A] sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#FF9500] dark:text-[#FF9F0A]"
                aria-hidden="true"
              />
              <div className="space-y-2 min-w-0">
                <p className="leading-relaxed">{geoError}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={requestDeviceLocation}
                    disabled={locating}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] bg-[#FF9500] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#E08600] disabled:opacity-60 dark:bg-[#FF9F0A] dark:text-black dark:hover:bg-[#FFB340] cursor-pointer touch-manipulation"
                  >
                    <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                    Réessayer (GPS)
                  </button>
                  {isEmbeddedIframe() && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[#FF9500]/30 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#C93400] transition-colors hover:bg-[#FF9500]/10 dark:border-[var(--ios-separator)] dark:bg-[#1C1C1E] dark:text-[#FF9F0A] dark:hover:bg-[#2C2C2E] touch-manipulation"
                    >
                      Ouvrir dans {isAppleMobileDevice() ? 'Safari' : 'un onglet'}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setGeoError(null)}
              aria-label="Fermer le message de localisation"
              className="inline-flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center self-end rounded-[8px] text-[#C93400] transition-colors hover:bg-[#FF9500]/15 dark:text-[#FF9F0A] dark:hover:bg-[#FF9F0A]/20 cursor-pointer touch-manipulation sm:self-start"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Interactive Proximity Map */}
      <div ref={mapWrapperRef} className="scroll-mt-20">
        {hasMapsApiKey ? (
          <NearbyGoogleMapCanvas
            entries={nearbyEvents}
            disciplines={disciplines}
            searchCenter={searchCenter}
            radiusKm={radiusKm}
            recenterNonce={recenterNonce}
            selectedEventId={selectedEventId}
            onSelectMarker={setSelectedEventId}
            onSelectEvent={onSelectEvent}
            onPickMapCenter={(coords) => {
              userClearedRef.current = false;
              setSearchCenter({
                lat: coords.lat,
                lng: coords.lng,
                label: 'Point choisi sur la carte',
                source: 'manual',
              });
              setGeoError(null);
              setShowManualPicker(false);
              setRecenterNonce((n) => n + 1);
            }}
            resolvingPlaces={resolvingPlaces}
          />
        ) : (
          <div className="rounded-[16px] border border-[var(--ios-separator)] bg-white p-5 text-center text-[13px] text-[var(--ios-label-secondary)] dark:bg-[#1C1C1E] space-y-3">
            <p>
              L’aperçu carte interactive n’est pas disponible dans cette session (lien sans clé Google Maps ou cache PWA iOS/mobile ancien). La localisation de votre appareil, le rayon en kilomètres et le classement des séances par distance restent actifs ci-dessous.
            </p>
            <button
              type="button"
              onClick={() => void forceRefreshAppCache()}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-4 py-2 text-[13px] font-semibold text-black hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Actualiser l’application
            </button>
          </div>
        )}
      </div>

      {/* Results Summary + Synchronized Sorted List */}
      <div className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="ios-headline text-black dark:text-white">
              {searchCenter
                ? `${nearbyEvents.length} séance${nearbyEvents.length > 1 ? 's' : ''} dans un rayon de ${radiusKm} km`
                : `${nearbyEvents.length} séance${nearbyEvents.length > 1 ? 's' : ''} géolocalisée${nearbyEvents.length > 1 ? 's' : ''}`}
            </h3>
            <p className="text-[13px] text-[var(--ios-label-secondary)]">
              {searchCenter
                ? 'Classées de la plus proche à la plus éloignée autour de votre position.'
                : 'Activez votre position GPS pour filtrer et trier par distance.'}
              {eventsWithPos.unlocatedCount > 0 && !resolvingPlaces
                ? ` · ${eventsWithPos.unlocatedCount} séance${eventsWithPos.unlocatedCount > 1 ? 's' : ''} sans coordonnées exactes`
                : ''}
            </p>
          </div>
          {resolvingPlaces && (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-[var(--ios-label-secondary)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
              Localisation des lieux en cours...
            </span>
          )}
        </div>

        {nearbyEvents.length === 0 ? (
          <div className="rounded-[16px] border border-dashed border-[var(--ios-separator)] bg-white p-8 text-center dark:bg-[#1C1C1E]">
            <Compass
              className="mx-auto h-8 w-8 text-[var(--ios-label-tertiary)]"
              aria-hidden="true"
            />
            <p className="mt-2 ios-headline text-black dark:text-white">
              {searchCenter
                ? `Aucune séance dans un rayon de ${radiusKm} km`
                : 'Aucune séance géolocalisée disponible'}
            </p>
            {searchCenter && closestOutside && closestOutside.distanceKm !== null ? (
              <p className="mt-1 text-[13px] text-[var(--ios-label-secondary)]">
                La séance la plus proche (« {closestOutside.event.title} » à{' '}
                {closestOutside.event.city}) se situe à{' '}
                <strong className="text-black dark:text-white tabular-nums">
                  {formatDistanceKm(closestOutside.distanceKm)}
                </strong>
                .
              </p>
            ) : (
              <p className="mt-1 text-[13px] text-[var(--ios-label-secondary)]">
                Essayez d’élargir le rayon de recherche ou de modifier vos filtres de discipline et de période.
              </p>
            )}
            {searchCenter?.source === 'network' && (
              <p className="mt-2 text-[12px] text-[#C93400] dark:text-[#FF9F0A]">
                La localisation réseau sur mobile peut indiquer une ville distante. Activez le GPS ou choisissez une ville disponible ci-dessous.
              </p>
            )}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={requestDeviceLocation}
                disabled={locating}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0062CC] disabled:opacity-60 dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer touch-manipulation"
              >
                <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                Me localiser (GPS)
              </button>
              {suggestedLargerRadius && (
                <button
                  type="button"
                  onClick={() => {
                    setRadiusKm(suggestedLargerRadius);
                    setRecenterNonce((n) => n + 1);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-4 py-2 text-[13px] font-semibold text-black hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer touch-manipulation"
                >
                  Élargir le rayon à {suggestedLargerRadius} km
                </button>
              )}
              {searchCenter && (
                <button
                  type="button"
                  onClick={handleClearLocation}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-4 py-2 text-[13px] font-medium text-black hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer touch-manipulation"
                >
                  Voir toutes les séances
                </button>
              )}
            </div>
            {quickStartCities.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
                {quickStartCities.map((item) => (
                  <button
                    key={item.city}
                    type="button"
                    onClick={() => handleSelectQuickCity(item)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-1.5 text-[12px] font-medium text-black transition-colors hover:border-[#007AFF]/40 hover:bg-[#007AFF]/10 hover:text-[#007AFF] dark:bg-[#2C2C2E] dark:text-white dark:hover:border-[#0A84FF]/40 dark:hover:bg-[#0A84FF]/15 dark:hover:text-[#0A84FF] cursor-pointer touch-manipulation"
                  >
                    <MapPin className="h-3 w-3 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                    <span>{item.city}</span>
                    <span className="text-[11px] opacity-70 tabular-nums">({item.count})</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {nearbyEvents.map(({ event, pos, distanceKm }) => {
              const discStyle = getDisciplineStyle(event.discipline, disciplines);
              const evalInfo = evaluateEventBooking(event, nowMs, {
                hideRegisteredCount: !isCoach,
              });
              const startDate = event.startAt.toDate();
              const isSelected = selectedEventId === event.id;
              const hasSpots =
                evalInfo.isUnlimited || (evalInfo.remainingSpots ?? 0) > 0;
              const canBook = hasSpots && evalInfo.state === 'open';

              return (
                <article
                  key={event.id}
                  className={`flex flex-col justify-between rounded-[16px] border bg-white p-4 transition-colors dark:bg-[#1C1C1E] ${
                    isSelected
                      ? 'border-[#007AFF] ring-2 ring-[#007AFF]/20 dark:border-[#0A84FF] dark:ring-[#0A84FF]/25'
                      : 'border-[var(--ios-separator)] hover:border-black/20 dark:hover:border-white/20'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {distanceKm !== null && (
                          <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#007AFF]/25 bg-[#007AFF]/10 px-2 py-0.5 text-[11px] font-bold text-[#007AFF] tabular-nums dark:border-[#0A84FF]/30 dark:bg-[#0A84FF]/15 dark:text-[#0A84FF]">
                            <Navigation className="h-3 w-3" aria-hidden="true" />
                            À {formatDistanceKm(distanceKm)}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold ${discStyle.softBg} ${discStyle.border} ${discStyle.text}`}
                        >
                          <DisciplineIcon
                            disciplineName={event.discipline}
                            catalog={disciplines}
                            className="h-3 w-3 shrink-0"
                          />
                          {event.discipline}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-[8px] border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                            event.isPaid
                              ? 'border-[#FF9500]/30 bg-[#FF9500]/10 text-[#C93400] dark:border-[#FF9F0A]/30 dark:bg-[#FF9F0A]/15 dark:text-[#FF9F0A]'
                              : 'border-[#34C759]/30 bg-[#34C759]/10 text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]'
                          }`}
                        >
                          {formatEventPrice(event)}
                        </span>
                        {registeredEventIds?.has(event.id) && (
                          <span className="inline-flex items-center rounded-[8px] border border-[#34C759]/30 bg-[#34C759]/10 px-2 py-0.5 text-[11px] font-semibold text-[#248A3D] dark:border-[#30D158]/30 dark:bg-[#30D158]/15 dark:text-[#30D158]">
                            Inscrit
                          </span>
                        )}
                      </div>

                      <span
                        className={`text-[12px] font-semibold ${
                          evalInfo.state === 'open'
                            ? 'text-[#248A3D] dark:text-[#30D158]'
                            : evalInfo.state === 'closed'
                              ? 'text-[#C93400] dark:text-[#FF9F0A]'
                              : evalInfo.state === 'full' ||
                                  evalInfo.state === 'cancelled'
                                ? 'text-[#D70015] dark:text-[#FF453A]'
                                : 'text-[var(--ios-label-secondary)]'
                        }`}
                      >
                        {evalInfo.statusLabel}
                      </span>
                    </div>

                    <h4 className="mt-2 ios-headline text-black dark:text-white">
                      {event.title}
                    </h4>

                    <div className="mt-2.5 space-y-1 text-[13px] text-[var(--ios-label-secondary)]">
                      <p className="flex items-center gap-1.5 tabular-nums">
                        <Clock
                          className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="capitalize">
                          {formatFrenchDateShort(startDate)} ·{' '}
                          {formatTimeRange(startDate, event.durationMinutes)}
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin
                          className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {event.location} ·{' '}
                          <strong className="font-semibold text-black dark:text-white">
                            {event.city}
                          </strong>
                        </span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <UserCheck
                          className="h-3.5 w-3.5 text-[var(--ios-label-tertiary)] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {formatEventCoachesLabel(event)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--ios-separator)] pt-3">
                    {hasMapsApiKey && (
                      <button
                        type="button"
                        onClick={() => handleFocusEventOnMap(event.id)}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-medium text-black hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] cursor-pointer touch-manipulation"
                      >
                        <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        Centrer
                      </button>
                    )}
                    <a
                      href={buildDirectionsUrl(searchCenter, pos, event)}
                      {...getExternalMapLinkProps()}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[12px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-2 text-[13px] font-medium text-black hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12] touch-manipulation"
                    >
                      Itinéraire
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() => onSelectEvent(event)}
                      className={`flex-1 min-h-[44px] rounded-[12px] px-3.5 py-2 text-[13px] font-semibold transition-colors cursor-pointer touch-manipulation ${
                        canBook
                          ? 'bg-[#007AFF] text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF]'
                          : 'border border-[var(--ios-separator)] bg-[#F2F2F7] text-black hover:bg-black/[0.06] dark:bg-[#2C2C2E] dark:text-white dark:hover:bg-white/[0.12]'
                      }`}
                    >
                      {canBook ? 'Voir & réserver' : 'Voir détails'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function NearbyPlaceResolver({
  events,
  onResolvedUpdate,
  onResolvingChange,
}: {
  events: SportEvent[];
  onResolvedUpdate: () => void;
  onResolvingChange: (resolving: boolean) => void;
}) {
  const placesLib = useMapsLibrary('places');

  useEffect(() => {
    if (!placesLib || events.length === 0) {
      onResolvingChange(false);
      return;
    }

    const toResolve = events.filter((ev) => {
      if (ev.hasCoords) return false;
      const key = buildEventGeoCacheKey(ev);
      return !(key in sessionResolvedCoordsCache);
    });

    if (toResolve.length === 0) {
      onResolvingChange(false);
      return;
    }

    let cancelled = false;
    onResolvingChange(true);

    const resolveBatch = async () => {
      let quotaHit = false;
      const batch = toResolve.slice(0, 12);
      for (const ev of batch) {
        if (cancelled || quotaHit) break;
        const key = buildEventGeoCacheKey(ev);
        const primaryQuery = [ev.location, ev.city, ev.region]
          .filter(Boolean)
          .join(', ');
        const cityFallbackQuery = [ev.city, ev.region]
          .filter(Boolean)
          .join(', ');

        try {
          const res = await placesLib.Place.searchByText({
            textQuery: primaryQuery,
            fields: ['location'],
            language: 'fr',
            region: 'fr',
            maxResultCount: 1,
          });
          let loc = res.places?.[0]?.location;
          if (!loc && cityFallbackQuery && cityFallbackQuery !== primaryQuery) {
            const fallbackRes = await placesLib.Place.searchByText({
              textQuery: cityFallbackQuery,
              fields: ['location'],
              language: 'fr',
              region: 'fr',
              maxResultCount: 1,
            });
            loc = fallbackRes.places?.[0]?.location;
          }
          sessionResolvedCoordsCache[key] = loc
            ? { lat: loc.lat(), lng: loc.lng() }
            : null;
        } catch (err: unknown) {
          if (isQuotaError(err)) {
            quotaHit = true;
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          } else {
            sessionResolvedCoordsCache[key] = null;
          }
        }
      }

      if (!cancelled) {
        onResolvingChange(false);
        onResolvedUpdate();
      }
    };

    void resolveBatch();

    return () => {
      cancelled = true;
    };
  }, [events, placesLib, onResolvedUpdate, onResolvingChange]);

  return null;
}

function NearbyGoogleMapCanvas({
  entries,
  disciplines,
  searchCenter,
  radiusKm,
  recenterNonce,
  selectedEventId,
  onSelectMarker,
  onSelectEvent,
  onPickMapCenter,
  resolvingPlaces,
}: {
  entries: NearbyEventEntry[];
  disciplines: DisciplineItem[];
  searchCenter: SearchCenter | null;
  radiusKm: number;
  recenterNonce: number;
  selectedEventId: string | null;
  onSelectMarker: (eventId: string | null) => void;
  onSelectEvent: (event: SportEvent) => void;
  onPickMapCenter: (coords: GeoPoint) => void;
  resolvingPlaces: boolean;
}) {
  const isDark = useIsDarkTheme();
  const status = useApiLoadingStatus();
  const { hasRenderError, containerRef } = useMapRenderError();
  const [userInfoOpen, setUserInfoOpen] = useState(false);

  const selectedEntry = useMemo(
    () => entries.find((m) => m.event.id === selectedEventId) ?? null,
    [entries, selectedEventId]
  );

  useEffect(() => {
    setUserInfoOpen(false);
  }, [searchCenter?.lat, searchCenter?.lng]);

  if (
    hasRenderError ||
    status === APILoadingStatus.FAILED ||
    status === APILoadingStatus.AUTH_FAILURE
  ) {
    return (
      <div className="rounded-[16px] border border-[#FF9500]/30 bg-[#FF9500]/10 p-5 text-center text-[13px] text-[#C93400] dark:border-[#FF9F0A]/30 dark:bg-[#1C1C1E] dark:text-[#FF9F0A]">
        Impossible d’afficher la carte interactive Google Maps pour le moment. Les séances situées dans votre rayon restent listées et triées par distance ci-dessous.
      </div>
    );
  }

  const initialCenter =
    searchCenter ?? entries[0]?.pos ?? DEFAULT_FRANCE_CENTER;
  const initialZoom = searchCenter ? 11 : entries.length > 1 ? 6 : 5;

  return (
    <div className="overflow-hidden rounded-[16px] border border-[var(--ios-separator)] bg-white dark:bg-[#1C1C1E]">
      <div
        ref={containerRef}
        className="relative h-[300px] w-full sm:h-[420px] lg:h-[460px]"
      >
        <GoogleMap
          id="nearby-events-map"
          key={isDark ? 'nearby-dark' : 'nearby-light'}
          mapId="DEMO_MAP_ID"
          defaultCenter={initialCenter}
          defaultZoom={initialZoom}
          colorScheme={isDark ? 'DARK' : 'LIGHT'}
          gestureHandling="greedy"
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={MAPS_ATTRIBUTION_IDS}
          style={{ width: '100%', height: '100%' }}
          onClick={(e) => {
            if (selectedEventId || userInfoOpen) {
              onSelectMarker(null);
              setUserInfoOpen(false);
              return;
            }
            const latLng = e.detail?.latLng;
            if (latLng) {
              onPickMapCenter({ lat: latLng.lat, lng: latLng.lng });
            }
          }}
        >
          <NearbyBoundsFitter
            searchCenter={searchCenter}
            radiusKm={radiusKm}
            positions={entries.map((e) => e.pos)}
            recenterNonce={recenterNonce}
          />

          {searchCenter && (
            <>
              <Circle
                center={{ lat: searchCenter.lat, lng: searchCenter.lng }}
                radius={radiusKm * 1000}
                strokeColor={isDark ? '#0A84FF' : '#007AFF'}
                strokeOpacity={0.85}
                strokeWeight={2}
                fillColor={isDark ? '#0A84FF' : '#007AFF'}
                fillOpacity={isDark ? 0.14 : 0.1}
                clickable={false}
              />

              <AdvancedMarker
                position={{ lat: searchCenter.lat, lng: searchCenter.lng }}
                title={searchCenter.label}
                zIndex={1000}
                onClick={() => {
                  onSelectMarker(null);
                  setUserInfoOpen((prev) => !prev);
                }}
              >
                <div className="relative flex items-center justify-center">
                  <span className="absolute h-7 w-7 animate-ping rounded-full bg-[#007AFF]/35 dark:bg-[#0A84FF]/35" />
                  <span className="relative flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#007AFF] shadow-md dark:border-[#1C1C1E] dark:bg-[#0A84FF]">
                    <span className="h-2 w-2 rounded-full bg-white" />
                  </span>
                </div>
              </AdvancedMarker>

              {userInfoOpen && (
                <InfoWindow
                  position={{ lat: searchCenter.lat, lng: searchCenter.lng }}
                  onCloseClick={() => setUserInfoOpen(false)}
                  maxWidth={220}
                  headerContent={
                    <span className="text-xs font-bold">
                      {searchCenter.source === 'gps'
                        ? 'Votre position'
                        : searchCenter.source === 'network'
                          ? 'Position approximative'
                          : 'Point de départ'}
                    </span>
                  }
                >
                  <p className="text-[11px] opacity-85 tabular-nums">
                    {searchCenter.label} · Rayon {radiusKm} km
                  </p>
                </InfoWindow>
              )}
            </>
          )}

          {entries.map(({ event, pos, distanceKm }) => {
            const discStyle = getDisciplineStyle(event.discipline, disciplines);
            const isSelected = selectedEventId === event.id;
            return (
              <AdvancedMarker
                key={event.id}
                position={pos}
                title={
                  distanceKm !== null
                    ? `${event.title} — À ${formatDistanceKm(distanceKm)}`
                    : `${event.title} (${event.city})`
                }
                zIndex={isSelected ? 900 : 100}
                onClick={() => {
                  setUserInfoOpen(false);
                  onSelectMarker(event.id);
                }}
              >
                <Pin
                  background={isSelected ? '#1C1C1E' : discStyle.hex}
                  borderColor={isSelected ? '#007AFF' : discStyle.borderHex}
                  glyphColor="#ffffff"
                  scale={isSelected ? 1.18 : 1}
                >
                  <DisciplineIcon
                    disciplineName={event.discipline}
                    catalog={disciplines}
                    className="h-3.5 w-3.5 text-white"
                  />
                </Pin>
              </AdvancedMarker>
            );
          })}

          {selectedEntry && (
            <InfoWindow
              position={selectedEntry.pos}
              onCloseClick={() => onSelectMarker(null)}
              maxWidth={270}
              headerContent={
                <span className="text-xs font-bold leading-snug">
                  {selectedEntry.event.title}
                </span>
              }
            >
              <div className="space-y-1.5 pt-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {selectedEntry.distanceKm !== null && (
                    <span className="inline-flex items-center rounded-[6px] bg-[#007AFF]/10 px-1.5 py-0.5 text-[11px] font-bold text-[#007AFF] tabular-nums">
                      À {formatDistanceKm(selectedEntry.distanceKm)}
                    </span>
                  )}
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold"
                    style={{
                      color: getDisciplineStyle(
                        selectedEntry.event.discipline,
                        disciplines
                      ).hex,
                    }}
                  >
                    <DisciplineIcon
                      disciplineName={selectedEntry.event.discipline}
                      catalog={disciplines}
                      className="h-3 w-3 shrink-0"
                    />
                    {selectedEntry.event.discipline}
                  </span>
                </div>
                <p className="text-xs capitalize opacity-90 tabular-nums">
                  {formatFrenchDateShort(selectedEntry.event.startAt.toDate())} à{' '}
                  {formatFrenchTime(selectedEntry.event.startAt.toDate())}
                </p>
                <p className="text-xs opacity-80">
                  {selectedEntry.event.location} · {selectedEntry.event.city}
                </p>
                <p className="text-[11px] font-medium opacity-90">
                  {formatEventCoachesLabel(selectedEntry.event)} ·{' '}
                  <span className="font-semibold text-[#248A3D] tabular-nums">
                    {formatEventPrice(selectedEntry.event)}
                  </span>
                </p>
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onSelectEvent(selectedEntry.event)}
                    className="min-h-[40px] flex-1 rounded-[10px] bg-[#007AFF] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0062CC] cursor-pointer touch-manipulation"
                  >
                    Voir &amp; réserver
                  </button>
                  <a
                    href={buildDirectionsUrl(
                      searchCenter,
                      selectedEntry.pos,
                      selectedEntry.event
                    )}
                    {...getExternalMapLinkProps()}
                    className="inline-flex min-h-[40px] items-center gap-1 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-2.5 py-1.5 text-xs font-medium text-black hover:bg-black/[0.06] touch-manipulation"
                  >
                    Itinéraire
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </div>
              </div>
            </InfoWindow>
          )}
        </GoogleMap>

        {resolvingPlaces && (
          <div className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-[12px] border border-[var(--ios-separator)] bg-white/95 px-3 py-1.5 text-[11px] font-medium text-black shadow-xs backdrop-blur-md dark:bg-[#1C1C1E]/95 dark:text-white">
            <RefreshCw className="h-3 w-3 animate-spin text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
            Géolocalisation des lieux...
          </div>
        )}
      </div>
    </div>
  );
}

function NearbyBoundsFitter({
  searchCenter,
  radiusKm,
  positions,
  recenterNonce,
}: {
  searchCenter: SearchCenter | null;
  radiusKm: number;
  positions: GeoPoint[];
  recenterNonce: number;
}) {
  const map = useMap('nearby-events-map');
  const coreLib = useMapsLibrary('core');
  const prevRadiusRef = useRef<number>(radiusKm);

  const positionsKey = useMemo(
    () =>
      positions.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|'),
    [positions]
  );

  const applyCamera = useCallback(
    (center: GeoPoint, zoom: number) => {
      if (!map) return;
      const isVector =
        typeof map.getRenderingType === 'function' &&
        map.getRenderingType() === 'VECTOR';
      // iOS Safari / Low Power Mode frequently renders raster tiles where moveCamera fractional zoom can fail
      const targetZoom =
        isVector && !isAppleMobileDevice() ? zoom : Math.round(zoom);
      map.setCenter(center);
      map.setZoom(targetZoom);
    },
    [map]
  );

  const fit = useCallback(() => {
    if (!map) return;
    const radiusChanged = prevRadiusRef.current !== radiusKm;
    prevRadiusRef.current = radiusKm;

    const mapDiv = map.getDiv();
    const widthPx = mapDiv?.offsetWidth ?? 0;
    const heightPx = mapDiv?.offsetHeight ?? 0;

    if (widthPx < 50 || heightPx < 50) {
      window.setTimeout(() => {
        const retryW = map.getDiv()?.offsetWidth ?? 360;
        const retryH = map.getDiv()?.offsetHeight ?? 300;
        if (searchCenter) {
          applyCamera(
            { lat: searchCenter.lat, lng: searchCenter.lng },
            computeZoomForRadiusKm(radiusKm, searchCenter.lat, retryW, retryH)
          );
        }
      }, 140);
      return;
    }

    if (searchCenter) {
      const targetZoom = computeZoomForRadiusKm(
        radiusKm,
        searchCenter.lat,
        widthPx,
        heightPx
      );
      applyCamera(
        { lat: searchCenter.lat, lng: searchCenter.lng },
        targetZoom
      );
      return;
    }

    if (radiusChanged) {
      const currentCenter = map.getCenter();
      const targetCenter = currentCenter
        ? { lat: currentCenter.lat(), lng: currentCenter.lng() }
        : positions[0] ?? DEFAULT_FRANCE_CENTER;
      const targetZoom = computeZoomForRadiusKm(
        radiusKm,
        targetCenter.lat,
        widthPx,
        heightPx
      );
      applyCamera(targetCenter, targetZoom);
      return;
    }

    if (!coreLib || positions.length === 0) return;
    if (positions.length === 1) {
      applyCamera(positions[0], 13);
      return;
    }
    const bounds = new coreLib.LatLngBounds();
    positions.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, 48);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    map,
    coreLib,
    applyCamera,
    searchCenter?.lat,
    searchCenter?.lng,
    radiusKm,
    positionsKey,
    recenterNonce,
  ]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fit();
    }, 35);
    return () => window.clearTimeout(timer);
  }, [fit]);

  return null;
}

function ManualStartingPointPanel({
  value,
  hasMapsApiKey,
  quickStartCities,
  onChangeText,
  onSelectPlace,
  onSelectQuickCity,
}: {
  value: string;
  hasMapsApiKey: boolean;
  quickStartCities: QuickStartCity[];
  onChangeText: (val: string) => void;
  onSelectPlace: (place: PlaceSelection) => void;
  onSelectQuickCity: (city: QuickStartCity) => void;
}) {
  const [lookupError, setLookupError] = useState<string | null>(null);

  const handleFallbackCitySearch = (rawQuery: string): boolean => {
    const q = rawQuery.trim().toLowerCase();
    if (!q) return false;
    const match =
      quickStartCities.find((c) => c.city.toLowerCase() === q) ??
      quickStartCities.find((c) => c.city.toLowerCase().includes(q));
    if (match) {
      setLookupError(null);
      onSelectQuickCity(match);
      return true;
    }
    return false;
  };

  return (
    <div className="mt-3 border-t border-[var(--ios-separator)] pt-3 space-y-3">
      <div>
        <label
          htmlFor="nearby-manual-address"
          className="block text-[13px] font-semibold text-black dark:text-white"
        >
          Choisir un point de départ (adresse ou ville)
        </label>
        {hasMapsApiKey ? (
          <ManualAddressWithPlacesSearch
            value={value}
            onChangeText={(next) => {
              setLookupError(null);
              onChangeText(next);
            }}
            onSelectPlace={(place) => {
              setLookupError(null);
              onSelectPlace(place);
            }}
            onFallbackMatch={handleFallbackCitySearch}
            onLookupError={setLookupError}
          />
        ) : (
          <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center max-w-lg">
            <div className="flex-1">
              <PlaceAutocompleteInput
                inputId="nearby-manual-address"
                required={false}
                value={value}
                hasMapsApiKey={false}
                onChangeText={(next) => {
                  setLookupError(null);
                  onChangeText(next);
                }}
                onSelectPlace={onSelectPlace}
                onSubmitText={(txt) => {
                  if (!handleFallbackCitySearch(txt)) {
                    setLookupError(
                      'Sélectionnez une ville ci-dessous ou activez la localisation GPS.'
                    );
                  }
                }}
                placeholder="Ex. Lyon, Paris..."
                ariaLabel="Choisir une ville de départ"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!handleFallbackCitySearch(value)) {
                  setLookupError(
                    'Sélectionnez une ville ci-dessous ou activez la localisation GPS.'
                  );
                }
              }}
              className="mt-1 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0062CC] dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer touch-manipulation shrink-0"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              Valider
            </button>
          </div>
        )}
        {lookupError && (
          <p className="mt-1.5 text-[12px] font-medium text-[#C93400] dark:text-[#FF9F0A]">
            {lookupError}
          </p>
        )}
      </div>

      {quickStartCities.length > 0 && (
        <div>
          <p className="text-[12px] font-medium text-[var(--ios-label-secondary)]">
            Villes disponibles en 1 appui :
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {quickStartCities.map((item) => (
              <button
                key={item.city}
                type="button"
                onClick={() => {
                  setLookupError(null);
                  onSelectQuickCity(item);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[10px] border border-[var(--ios-separator)] bg-[#F2F2F7] px-3 py-1.5 text-[12px] font-medium text-black transition-colors hover:border-[#007AFF]/40 hover:bg-[#007AFF]/10 hover:text-[#007AFF] dark:bg-[#2C2C2E] dark:text-white dark:hover:border-[#0A84FF]/40 dark:hover:bg-[#0A84FF]/15 dark:hover:text-[#0A84FF] cursor-pointer touch-manipulation"
              >
                <MapPin className="h-3 w-3 text-[#007AFF] dark:text-[#0A84FF]" aria-hidden="true" />
                <span>{item.city}</span>
                <span className="text-[11px] opacity-70 tabular-nums">
                  ({item.count})
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ManualAddressWithPlacesSearch({
  value,
  onChangeText,
  onSelectPlace,
  onFallbackMatch,
  onLookupError,
}: {
  value: string;
  onChangeText: (val: string) => void;
  onSelectPlace: (place: PlaceSelection) => void;
  onFallbackMatch: (query: string) => boolean;
  onLookupError: (msg: string | null) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [searching, setSearching] = useState(false);

  const runTextLookup = async (rawQuery: string) => {
    const trimmed = rawQuery.trim();
    if (trimmed.length < 2 || searching) return;
    onLookupError(null);

    if (!placesLib) {
      if (!onFallbackMatch(trimmed)) {
        onLookupError(
          'Service de recherche d’adresse en cours de chargement. Touchez une ville ci-dessous.'
        );
      }
      return;
    }

    setSearching(true);
    try {
      const res = await placesLib.Place.searchByText({
        textQuery: trimmed,
        fields: ['displayName', 'formattedAddress', 'addressComponents', 'location'],
        language: 'fr',
        region: 'fr',
        maxResultCount: 1,
      });
      const first = res.places?.[0];
      const loc = first?.location;
      if (first && loc) {
        const locality =
          first.addressComponents?.find((c) => c.types.includes('locality'))
            ?.longText || '';
        const regionName =
          first.addressComponents?.find((c) =>
            c.types.includes('administrative_area_level_1')
          )?.longText || '';
        const label =
          first.formattedAddress || first.displayName || trimmed;
        onSelectPlace({
          location: label,
          city: locality,
          region: regionName,
          hasCoords: true,
          lat: loc.lat(),
          lng: loc.lng(),
        });
        return;
      }
      if (!onFallbackMatch(trimmed)) {
        onLookupError(
          'Lieu introuvable. Précisez la ville ou touchez une suggestion.'
        );
      }
    } catch (err: unknown) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      if (!onFallbackMatch(trimmed)) {
        onLookupError(
          'Impossible de rechercher cette adresse pour le moment. Choisissez une ville ci-dessous.'
        );
      }
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="mt-1 flex flex-col gap-2 sm:flex-row sm:items-center max-w-lg">
      <div className="flex-1">
        <PlaceAutocompleteInput
          inputId="nearby-manual-address"
          required={false}
          value={value}
          hasMapsApiKey={true}
          onChangeText={onChangeText}
          onSelectPlace={onSelectPlace}
          onSubmitText={(txt) => void runTextLookup(txt)}
          placeholder="Ex. Lyon, Paris 11e, Parc de la Tête d’Or..."
          ariaLabel="Choisir une adresse ou ville de départ"
        />
      </div>
      <button
        type="button"
        disabled={searching || value.trim().length < 2}
        onClick={() => void runTextLookup(value)}
        className="mt-1 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[12px] bg-[#007AFF] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#0062CC] disabled:opacity-50 dark:bg-[#0A84FF] dark:hover:bg-[#409CFF] cursor-pointer touch-manipulation shrink-0"
      >
        {searching ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        Valider
      </button>
    </div>
  );
}
