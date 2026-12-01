import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  Clock,
  Compass,
  Eye,
  Gauge,
  Layers,
  MapPin,
  Navigation,
  Phone,
  Route,
  User,
  XCircle,
} from 'lucide-react';
import type { EnrichedBooking } from '../../types/etoda';
import { estimateBulanTravelTime } from '../../../shared/bulanFares';
import {
  BULAN_MAP_BOUNDS,
  triggerQuotaBannerIfNeeded,
  useBulanMapContext,
} from '../common/BulanMapContext';
import {
  BookingStatusText,
  formatDateTime,
  formatRelativeTime,
} from '../common/StatusText';
import { TricycleIcon } from '../common/TricycleIcon';

interface DispatcherTransitViewProps {
  bookings: EnrichedBooking[];
  initialBookingId?: number | null;
  completingId?: number | null;
  onInspect: (booking: EnrichedBooking) => void;
  onMarkCompleted?: (booking: EnrichedBooking) => Promise<void> | void;
  onCancelAssignment: (booking: EnrichedBooking) => void;
}

interface ResolvedPoint {
  name: string;
  address: string;
  position: google.maps.LatLngLiteral;
}

interface RouteSummary {
  distanceText: string;
  durationText: string | null;
  speedText: string | null;
  mode: 'directions' | 'corridor';
}

function formatElapsedSince(isoString?: string | null): string | null {
  if (!isoString) return null;
  const startedMs = new Date(isoString).getTime();
  if (Number.isNaN(startedMs)) return null;
  const diffMins = Math.max(0, Math.round((Date.now() - startedMs) / 60_000));
  if (diffMins < 1) return 'Just started';
  if (diffMins < 60) return `${diffMins} min in transit`;
  const hrs = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  return `${hrs}h ${mins}m in transit`;
}

function computeStraightLineKm(
  a: google.maps.LatLngLiteral,
  b: google.maps.LatLngLiteral,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function TransitPointMarker({
  point,
  roleLabel,
  glyphText,
  colors,
  isSelected,
  onSelect,
  onClose,
}: {
  point: ResolvedPoint;
  roleLabel: string;
  glyphText: string;
  colors: { background: string; borderColor: string; glyphColor: string };
  isSelected: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={point.position}
        title={`${roleLabel}: ${point.name}`}
        onClick={onSelect}
      >
        <Pin
          background={colors.background}
          borderColor={colors.borderColor}
          glyphColor={colors.glyphColor}
          glyphText={glyphText}
          scale={1.15}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={250} onCloseClick={onClose}>
          <div className="p-1 text-zinc-900">
            <div className="text-[10px] font-semibold uppercase tracking-wide text-ssu-maroon-700">
              {roleLabel}
            </div>
            <div className="text-xs font-semibold text-zinc-900 mt-0.5">
              {point.name}
            </div>
            <div className="text-[11px] text-zinc-600 mt-0.5 leading-snug">
              {point.address}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function TransitRouteMap({
  selectedBooking,
}: {
  selectedBooking: EnrichedBooking | null;
}) {
  const {
    apiKey,
    resolvingKey,
    bulanCenter,
    resolvedMarkers,
    locateTextQuery,
  } = useBulanMapContext();

  const mapInstanceId = useId();
  const map = useMap(mapInstanceId);
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');
  const loadingStatus = useApiLoadingStatus();

  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [pickupPoint, setPickupPoint] = useState<ResolvedPoint | null>(null);
  const [destinationPoint, setDestinationPoint] = useState<ResolvedPoint | null>(null);
  const [activeInfo, setActiveInfo] = useState<'pickup' | 'destination' | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [resolvingRoute, setResolvingRoute] = useState(false);

  const geocodeCacheRef = useRef<Record<string, ResolvedPoint>>({});
  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);
  const fallbackPolylineRef = useRef<google.maps.Polyline | null>(null);
  const initialFramedRef = useRef(false);

  useEffect(() => {
    if (!map || initialFramedRef.current) return;
    const campus = resolvedMarkers.find((l) => l.category === 'campus');
    if (campus) {
      map.setCenter(campus.position);
      map.setZoom(14);
      initialFramedRef.current = true;
    } else if (bulanCenter) {
      map.setCenter(bulanCenter);
      map.setZoom(14);
      initialFramedRef.current = true;
    }
  }, [map, bulanCenter, resolvedMarkers]);

  const resolveBulanPlace = useCallback(
    async (rawQuery: string): Promise<ResolvedPoint | null> => {
      if (!placesLib) return null;
      const clean = rawQuery.trim();
      if (!clean) return null;

      const cacheKey = clean.toLowerCase();
      const cached = geocodeCacheRef.current[cacheKey];
      if (cached) return cached;

      const markerMatch = resolvedMarkers.find(
        (l) =>
          l.name.toLowerCase().includes(cacheKey) ||
          cacheKey.includes(l.name.toLowerCase()),
      );
      if (markerMatch) {
        const pt: ResolvedPoint = {
          name: clean,
          address: markerMatch.address,
          position: markerMatch.position,
        };
        geocodeCacheRef.current[cacheKey] = pt;
        return pt;
      }

      const located = await locateTextQuery(clean, clean);
      if (located) {
        const pt: ResolvedPoint = {
          name: clean,
          address: located.address,
          position: located.position,
        };
        geocodeCacheRef.current[cacheKey] = pt;
        return pt;
      }

      const queryText = clean.toLowerCase().includes('bulan')
        ? clean
        : `${clean}, Bulan, Sorsogon`;

      const res = await placesLib.Place.searchByText({
        textQuery: queryText,
        fields: ['displayName', 'formattedAddress', 'location'],
        locationBias: BULAN_MAP_BOUNDS,
        language: 'en',
        region: 'ph',
        maxResultCount: 1,
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });

      const found = res.places?.[0];
      if (!found?.location) return null;
      const resolved: ResolvedPoint = {
        name: clean,
        address: found.formattedAddress || 'Bulan, Sorsogon',
        position: { lat: found.location.lat(), lng: found.location.lng() },
      };
      geocodeCacheRef.current[cacheKey] = resolved;
      return resolved;
    },
    [placesLib, resolvedMarkers, locateTextQuery],
  );

  const clearRouteOverlays = useCallback(() => {
    if (routePolylinesRef.current.length > 0) {
      for (const poly of routePolylinesRef.current) {
        poly.setMap(null);
      }
      routePolylinesRef.current = [];
    }
    if (fallbackPolylineRef.current) {
      fallbackPolylineRef.current.setMap(null);
      fallbackPolylineRef.current = null;
    }
  }, []);

  const fitTransitBounds = useCallback(
    (p1: ResolvedPoint | null, p2: ResolvedPoint | null) => {
      if (!map) return;
      if (p1 && p2) {
        const bounds = new google.maps.LatLngBounds();
        bounds.extend(p1.position);
        bounds.extend(p2.position);
        map.fitBounds(bounds, { top: 56, right: 56, bottom: 56, left: 56 });
      } else if (p1) {
        map.panTo(p1.position);
        map.setZoom(15);
      } else if (p2) {
        map.panTo(p2.position);
        map.setZoom(15);
      }
    },
    [map],
  );

  useEffect(() => {
    clearRouteOverlays();
    setRouteSummary(null);
    setActiveInfo(null);

    if (!selectedBooking || !placesLib) {
      setPickupPoint(null);
      setDestinationPoint(null);
      return;
    }

    let cancelled = false;
    setResolvingRoute(true);

    (async () => {
      try {
        const [pPt, dPt] = await Promise.all([
          resolveBulanPlace(selectedBooking.pickupPoint),
          resolveBulanPlace(selectedBooking.destination),
        ]);
        if (cancelled) return;

        setPickupPoint(pPt);
        setDestinationPoint(dPt);

        if (map && pPt && dPt) {
          fitTransitBounds(pPt, dPt);

          if (routesLib?.Route) {
            try {
              const { routes } = await routesLib.Route.computeRoutes({
                origin: pPt.position,
                destination: dPt.position,
                travelMode: google.maps.TravelMode.DRIVING,
                fields: [
                  'path',
                  'distanceMeters',
                  'durationMillis',
                  'localizedValues',
                  'viewport',
                ],
                internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
              });
              if (cancelled) return;

              const route = routes?.[0];
              if (route) {
                const polylines = route.createPolylines({
                  polylineOptions: {
                    strokeColor: '#800000',
                    strokeWeight: 4,
                    strokeOpacity: 0.9,
                  },
                });
                for (const poly of polylines) {
                  poly.setMap(map);
                }
                routePolylinesRef.current = polylines;

                if (route.viewport) {
                  map.fitBounds(route.viewport, {
                    top: 56,
                    right: 56,
                    bottom: 56,
                    left: 56,
                  });
                }

                const distMeters = route.distanceMeters;
                const durMillis = route.durationMillis;
                const distLabel =
                  route.localizedValues?.distance ||
                  (typeof distMeters === 'number'
                    ? `${(distMeters / 1000).toFixed(1)} km`
                    : `${computeStraightLineKm(pPt.position, dPt.position).toFixed(1)} km`);
                const durLabel =
                  route.localizedValues?.duration ||
                  (typeof durMillis === 'number'
                    ? `${Math.max(1, Math.round(durMillis / 60_000))} min`
                    : null);
                const paceKmh =
                  typeof distMeters === 'number' &&
                  typeof durMillis === 'number' &&
                  durMillis > 0
                    ? Math.round((distMeters / 1000) / (durMillis / 3_600_000))
                    : null;

                setRouteSummary({
                  distanceText: distLabel,
                  durationText: durLabel,
                  speedText: paceKmh ? `~${paceKmh} km/h route pace` : null,
                  mode: 'directions',
                });
                return;
              }
            } catch (routeErr) {
              triggerQuotaBannerIfNeeded(routeErr);
              // Fallback to direct corridor polyline if Routes API is restricted
            }
          }

          const corridorLine = new google.maps.Polyline({
            map,
            path: [pPt.position, dPt.position],
            geodesic: true,
            strokeColor: '#800000',
            strokeOpacity: 0.85,
            strokeWeight: 3.5,
          });
          fallbackPolylineRef.current = corridorLine;
          const km = computeStraightLineKm(pPt.position, dPt.position);
          setRouteSummary({
            distanceText: `~${km.toFixed(1)} km corridor`,
            durationText: null,
            speedText: null,
            mode: 'corridor',
          });
        } else {
          fitTransitBounds(pPt, dPt);
        }
      } catch (err) {
        if (!cancelled) triggerQuotaBannerIfNeeded(err);
      } finally {
        if (!cancelled) setResolvingRoute(false);
      }
    })();

    return () => {
      cancelled = true;
      clearRouteOverlays();
    };
  }, [
    selectedBooking,
    placesLib,
    routesLib,
    map,
    resolveBulanPlace,
    clearRouteOverlays,
    fitTransitBounds,
  ]);

  const apiFailed =
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE;

  if (resolvingKey) {
    return (
      <div className="bg-white border border-zinc-200 rounded-xl h-[280px] sm:h-[380px] lg:h-[460px] flex items-center justify-center">
        <span className="text-xs font-medium text-zinc-500">
          Loading Bulan transit map...
        </span>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div className="bg-white border border-zinc-200 rounded-xl h-[280px] sm:h-[380px] lg:h-[460px] p-6 flex flex-col items-center justify-center text-center">
        <MapPin className="w-6 h-6 text-zinc-400 mb-2" aria-hidden="true" />
        <div className="text-sm font-semibold text-zinc-900">
          Google Maps API Key Required
        </div>
        <p className="text-xs text-zinc-500 mt-1 max-w-sm">
          Enable Google Maps to preview live pickup-to-destination transit corridors in Bulan.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col">
      <div className="px-4 sm:px-5 py-4 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-ssu-maroon-700 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-zinc-900 truncate">
              {selectedBooking
                ? `Transit Corridor · ${selectedBooking.referenceCode}`
                : 'Bulan Live Transit Corridor Map'}
            </h3>
          </div>
          {selectedBooking ? (
            <p className="text-xs text-zinc-500 mt-0.5 truncate">
              {selectedBooking.pickupPoint} → {selectedBooking.destination}
              {routeSummary && (
                <span className="font-mono text-ssu-maroon-700 font-medium ml-2 tabular-nums">
                  ({routeSummary.distanceText}
                  {routeSummary.durationText ? ` · ${routeSummary.durationText}` : ''}
                  {routeSummary.speedText ? ` · ${routeSummary.speedText}` : ''})
                </span>
              )}
            </p>
          ) : (
            <p className="text-xs text-zinc-500 mt-0.5">
              Select an active trip to view pickup and destination markers across Bulan.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              setMapTypeId((prev) => (prev === 'roadmap' ? 'hybrid' : 'roadmap'))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
            <span>{mapTypeId === 'roadmap' ? 'Satellite' : 'Street Map'}</span>
          </button>
          <button
            type="button"
            onClick={() => fitTransitBounds(pickupPoint, destinationPoint)}
            disabled={!pickupPoint && !destinationPoint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Compass className="w-3.5 h-3.5 text-ssu-maroon-700" aria-hidden="true" />
            <span>Center Route</span>
          </button>
        </div>
      </div>

      {apiFailed && (
        <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
          Google Maps failed to initialize. Verify that your Maps API key and quota are active.
        </div>
      )}

      <div className="relative w-full h-[280px] sm:h-[380px] lg:h-[440px] bg-zinc-100">
        <GoogleMap
          id={mapInstanceId}
          mapId="DEMO_MAP_ID"
          defaultCenter={{ lat: 12.6687, lng: 123.8758 }}
          defaultZoom={14}
          mapTypeId={mapTypeId}
          gestureHandling="cooperative"
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          className="w-full h-full"
        >
          {pickupPoint && (
            <TransitPointMarker
              point={pickupPoint}
              roleLabel="Pickup Point"
              glyphText="P"
              colors={{
                background: '#800000',
                borderColor: '#4c0000',
                glyphColor: '#f3ea7c',
              }}
              isSelected={activeInfo === 'pickup'}
              onSelect={() => setActiveInfo('pickup')}
              onClose={() => setActiveInfo(null)}
            />
          )}
          {destinationPoint && (
            <TransitPointMarker
              point={destinationPoint}
              roleLabel="Destination"
              glyphText="D"
              colors={{
                background: '#a16207',
                borderColor: '#713f12',
                glyphColor: '#ffffff',
              }}
              isSelected={activeInfo === 'destination'}
              onSelect={() => setActiveInfo('destination')}
              onClose={() => setActiveInfo(null)}
            />
          )}
        </GoogleMap>

        {resolvingRoute && (
          <div className="absolute top-3 left-3 z-10 bg-white/95 border border-zinc-200 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-sm">
            Mapping transit corridor...
          </div>
        )}
      </div>

      <div className="px-4 sm:px-5 py-3 bg-zinc-50 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-600">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-ssu-maroon-700 inline-block" />
            <span>Pickup (P)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-ssu-gold-700 inline-block" />
            <span>Destination (D)</span>
          </span>
        </div>
        {selectedBooking?.driverName && (
          <div className="flex flex-wrap items-center gap-3 text-zinc-700 font-medium">
            {selectedBooking.trip?.actualSpeedKmh !== null &&
              selectedBooking.trip?.actualSpeedKmh !== undefined && (
                <span className="inline-flex items-center gap-1 font-mono text-teal-700 font-semibold tabular-nums">
                  <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Actual Speed: {selectedBooking.trip.actualSpeedKmh} km/h
                    {selectedBooking.trip.averageSpeedKmh !== null &&
                    selectedBooking.trip.averageSpeedKmh !== undefined
                      ? ` (Avg ${selectedBooking.trip.averageSpeedKmh} km/h)`
                      : ''}
                  </span>
                </span>
              )}
            <div className="flex items-center gap-1.5">
              <TricycleIcon className="w-3.5 h-3.5 text-ssu-maroon-700" aria-hidden="true" />
              <span>
                {selectedBooking.driverName} ({selectedBooking.driverLicenseNumber})
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function DispatcherTransitView({
  bookings,
  initialBookingId,
  completingId = null,
  onInspect,
  onMarkCompleted,
  onCancelAssignment,
}: DispatcherTransitViewProps) {
  const [filter, setFilter] = useState<'ALL' | 'IN_PROGRESS' | 'ASSIGNED'>('ALL');

  const activeBookings = useMemo(() => {
    const list = bookings.filter(
      (b) => !b.isArchived && (b.status === 'IN_PROGRESS' || b.status === 'ASSIGNED'),
    );
    return [...list].sort((a, b) => {
      if (a.status === 'IN_PROGRESS' && b.status !== 'IN_PROGRESS') return -1;
      if (b.status === 'IN_PROGRESS' && a.status !== 'IN_PROGRESS') return 1;
      return new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
    });
  }, [bookings]);

  const inProgressCount = useMemo(
    () => activeBookings.filter((b) => b.status === 'IN_PROGRESS').length,
    [activeBookings],
  );
  const assignedCount = useMemo(
    () => activeBookings.filter((b) => b.status === 'ASSIGNED').length,
    [activeBookings],
  );

  const filteredBookings = useMemo(() => {
    if (filter === 'ALL') return activeBookings;
    return activeBookings.filter((b) => b.status === filter);
  }, [activeBookings, filter]);

  const [selectedId, setSelectedId] = useState<number | null>(
    initialBookingId ?? null,
  );

  useEffect(() => {
    if (initialBookingId) {
      setSelectedId(initialBookingId);
    }
  }, [initialBookingId]);

  const selectedBooking = useMemo(() => {
    if (filteredBookings.length === 0) return null;
    return (
      filteredBookings.find((b) => b.id === selectedId) || filteredBookings[0]
    );
  }, [filteredBookings, selectedId]);

  return (
    <div className="space-y-6">
      <section className="bg-white border border-zinc-200 rounded-xl px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 flex items-center gap-2">
            <Navigation className="w-4 h-4 text-ssu-maroon-700" aria-hidden="true" />
            <span>Live Transit Monitor</span>
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            View tricycles currently in transit, assigned pickup schedules, and route
            corridors across Bulan.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg self-start sm:self-auto max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
              filter === 'ALL'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            All Active ({activeBookings.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('IN_PROGRESS')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
              filter === 'IN_PROGRESS'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            In Transit ({inProgressCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('ASSIGNED')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
              filter === 'ASSIGNED'
                ? 'bg-white text-zinc-900 shadow-sm'
                : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            Assigned ({assignedCount})
          </button>
        </div>
      </section>

      {filteredBookings.length === 0 ? (
        <div className="bg-white border border-zinc-200 rounded-xl px-6 py-14 text-center">
          <TricycleIcon
            className="w-7 h-7 text-zinc-400 mx-auto mb-2.5"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-zinc-900">
            No active trips in transit
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            When a driver is assigned or starts a trip, their live transit status and
            route corridor will appear here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6 items-start">
          <div className="xl:col-span-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-3">
            {filteredBookings.map((booking) => {
              const isSelected = selectedBooking?.id === booking.id;
              const elapsed =
                booking.status === 'IN_PROGRESS'
                  ? formatElapsedSince(booking.trip?.startedAt)
                  : null;

              return (
                <div
                  key={booking.id}
                  onClick={() => setSelectedId(booking.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(booking.id);
                    }
                  }}
                  className={`w-full text-left bg-white rounded-xl p-4 sm:p-5 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-ssu-maroon-700 ring-1 ring-ssu-maroon-700'
                      : 'border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-zinc-900 tabular-nums">
                        {booking.referenceCode}
                      </span>
                      <BookingStatusText status={booking.status} />
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {booking.status === 'ASSIGNED' && booking.trip?.driverArrivedAt && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 tabular-nums">
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          <span>Driver at pickup</span>
                        </span>
                      )}
                      {booking.status === 'IN_PROGRESS' && booking.trip?.dropoffIssueNote && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 tabular-nums">
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          <span>Drop-off issue reported</span>
                        </span>
                      )}
                      {booking.status === 'IN_PROGRESS' &&
                        !booking.trip?.dropoffIssueNote &&
                        booking.trip?.driverDroppedOffAt && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 tabular-nums">
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            <span>Dropped off · awaiting commuter</span>
                          </span>
                        )}
                      {booking.trip?.actualSpeedKmh !== null &&
                        booking.trip?.actualSpeedKmh !== undefined && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-teal-700 tabular-nums">
                            <Gauge className="w-3 h-3" aria-hidden="true" />
                            <span>
                              {booking.trip.actualSpeedKmh} km/h
                              {booking.trip.speedUpdatedAt
                                ? ` · ${formatRelativeTime(booking.trip.speedUpdatedAt)}`
                                : ''}
                            </span>
                          </span>
                        )}
                      {(() => {
                        const eta = estimateBulanTravelTime(
                          booking.pickupPoint,
                          booking.destination,
                          {
                            status: booking.status,
                            startedAt: booking.trip?.startedAt,
                            actualSpeedKmh: booking.trip?.actualSpeedKmh,
                            averageSpeedKmh: booking.trip?.averageSpeedKmh,
                          },
                        );
                        return (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 tabular-nums">
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>
                              {booking.status === 'IN_PROGRESS'
                                ? `${eta.duringTripLabel} (${eta.estimatedMinutes} min est.)`
                                : `Est. ${eta.estimatedMinutes} min`}
                            </span>
                          </span>
                        );
                      })()}
                      {elapsed && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 tabular-nums">
                          <span>{elapsed}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-zinc-500">Pickup Point</div>
                      <div className="font-semibold text-zinc-900 mt-0.5">
                        {booking.pickupPoint}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500">Destination</div>
                      <div className="font-semibold text-zinc-900 mt-0.5">
                        {booking.destination}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-zinc-500 flex items-center gap-1">
                        <TricycleIcon className="w-3.5 h-3.5 text-ssu-maroon-700" aria-hidden="true" />
                        <span>Driver</span>
                      </div>
                      <div className="font-medium text-zinc-900 mt-0.5 truncate">
                        {booking.driverName || 'Assigned Driver'}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500">
                        {booking.driverLicenseNumber}
                      </div>
                    </div>

                    <div>
                      <div className="text-zinc-500 flex items-center gap-1">
                        <User className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Passenger</span>
                      </div>
                      <div className="font-medium text-zinc-900 mt-0.5 truncate">
                        {booking.studentName}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500 flex items-center gap-1 tabular-nums">
                        <Phone className="w-3 h-3" aria-hidden="true" />
                        <span>{booking.contactNumber}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-zinc-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-500 tabular-nums">
                      {booking.status === 'IN_PROGRESS' && booking.trip?.startedAt
                        ? `Started ${formatDateTime(booking.trip.startedAt)}`
                        : `Pickup ${formatDateTime(booking.scheduledAt)}`}
                    </span>

                    <div
                      className="inline-flex flex-wrap items-center gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onInspect(booking)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 border border-zinc-200 rounded-md transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View</span>
                      </button>
                      {booking.status === 'IN_PROGRESS' && onMarkCompleted && (
                        <button
                          type="button"
                          disabled={completingId === booking.id}
                          onClick={() => void onMarkCompleted(booking)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {completingId === booking.id ? 'Completing...' : 'Completed'}
                          </span>
                        </button>
                      )}
                      {booking.status === 'ASSIGNED' && (
                        <button
                          type="button"
                          onClick={() => onCancelAssignment(booking)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 border border-zinc-200 rounded-md transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="xl:col-span-7 xl:sticky xl:top-20">
            <TransitRouteMap selectedBooking={selectedBooking} />
          </div>
        </div>
      )}
    </div>
  );
}
