import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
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
  BULAN_FALLBACK_CENTER,
  BULAN_MAP_BOUNDS,
  useBulanMapContext,
} from '../common/BulanMapContext';
import type { LatLngLiteral } from '../common/BulanMapContext';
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
  position: LatLngLiteral;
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

function computeStraightLineKm(a: LatLngLiteral, b: LatLngLiteral): number {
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

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createTransitPinIcon(
  label: string,
  colors: { background: string; borderColor: string; glyphColor: string },
): L.DivIcon {
  return L.divIcon({
    className: 'etoda-transit-pin',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
    html: `<div style="width:30px;height:30px;border-radius:9999px;background:${colors.background};border:2px solid ${colors.borderColor};color:${colors.glyphColor};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:12px;line-height:1;box-shadow:0 2px 6px rgba(0,0,0,0.3);">${escapeHtml(label)}</div>`,
  });
}

function TransitRouteMap({
  selectedBooking,
}: {
  selectedBooking: EnrichedBooking | null;
}) {
  const { bulanCenter, resolvedMarkers, locateTextQuery } = useBulanMapContext();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const satelliteLayerRef = useRef<L.TileLayer | null>(null);
  const overlayGroupRef = useRef<L.LayerGroup | null>(null);
  const geocodeCacheRef = useRef<Record<string, ResolvedPoint>>({});

  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [pickupPoint, setPickupPoint] = useState<ResolvedPoint | null>(null);
  const [destinationPoint, setDestinationPoint] = useState<ResolvedPoint | null>(null);
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [resolvingRoute, setResolvingRoute] = useState(false);

  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const bounds = L.latLngBounds(
      [BULAN_MAP_BOUNDS.south, BULAN_MAP_BOUNDS.west],
      [BULAN_MAP_BOUNDS.north, BULAN_MAP_BOUNDS.east],
    );

    const map = L.map(container, {
      center: [BULAN_FALLBACK_CENTER.lat, BULAN_FALLBACK_CENTER.lng],
      zoom: 14,
      minZoom: 12,
      maxZoom: 19,
      maxBounds: bounds.pad(0.05),
      zoomControl: true,
    });

    const streetLayer = L.tileLayer(
      'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
      {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      },
    );

    const satelliteLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19,
      },
    );

    streetLayer.addTo(map);
    const overlayGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    streetLayerRef.current = streetLayer;
    satelliteLayerRef.current = satelliteLayer;
    overlayGroupRef.current = overlayGroup;

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      streetLayerRef.current = null;
      satelliteLayerRef.current = null;
      overlayGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const street = streetLayerRef.current;
    const sat = satelliteLayerRef.current;
    if (!map || !street || !sat) return;

    if (mapTypeId === 'roadmap') {
      if (map.hasLayer(sat)) map.removeLayer(sat);
      if (!map.hasLayer(street)) street.addTo(map);
    } else {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(sat)) sat.addTo(map);
    }
  }, [mapTypeId]);

  const resolveBulanPlace = useCallback(
    async (rawQuery: string): Promise<ResolvedPoint | null> => {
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

      return {
        name: clean,
        address: `${clean}, Bulan, Sorsogon`,
        position: bulanCenter,
      };
    },
    [resolvedMarkers, locateTextQuery, bulanCenter],
  );

  const fitTransitBounds = useCallback(
    (p1: ResolvedPoint | null, p2: ResolvedPoint | null) => {
      const map = mapRef.current;
      if (!map) return;
      if (p1 && p2) {
        const bounds = L.latLngBounds(
          [p1.position.lat, p1.position.lng],
          [p2.position.lat, p2.position.lng],
        );
        map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
      } else if (p1) {
        map.setView([p1.position.lat, p1.position.lng], 15);
      } else if (p2) {
        map.setView([p2.position.lat, p2.position.lng], 15);
      }
    },
    [],
  );

  useEffect(() => {
    const group = overlayGroupRef.current;
    const map = mapRef.current;
    if (group) group.clearLayers();
    setRouteSummary(null);

    if (!selectedBooking) {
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

        if (group && pPt) {
          L.marker([pPt.position.lat, pPt.position.lng], {
            icon: createTransitPinIcon('P', {
              background: '#800000',
              borderColor: '#4c0000',
              glyphColor: '#f3ea7c',
            }),
            title: `Pickup Point: ${pPt.name}`,
          })
            .bindPopup(
              `<div class="etoda-map-popup"><div class="etoda-map-popup-tag">Pickup Point</div><div class="etoda-map-popup-title">${escapeHtml(pPt.name)}</div><div class="etoda-map-popup-address">${escapeHtml(pPt.address)}</div></div>`,
            )
            .addTo(group);
        }

        if (group && dPt) {
          L.marker([dPt.position.lat, dPt.position.lng], {
            icon: createTransitPinIcon('D', {
              background: '#a16207',
              borderColor: '#713f12',
              glyphColor: '#ffffff',
            }),
            title: `Destination: ${dPt.name}`,
          })
            .bindPopup(
              `<div class="etoda-map-popup"><div class="etoda-map-popup-tag etoda-map-popup-tag--gold">Destination</div><div class="etoda-map-popup-title">${escapeHtml(dPt.name)}</div><div class="etoda-map-popup-address">${escapeHtml(dPt.address)}</div></div>`,
            )
            .addTo(group);
        }

        if (map && group && pPt && dPt) {
          fitTransitBounds(pPt, dPt);

          try {
            const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${pPt.position.lng},${pPt.position.lat};${dPt.position.lng},${dPt.position.lat}?overview=full&geometries=geojson`;
            const res = await fetch(osrmUrl);
            if (res.ok) {
              const data = (await res.json()) as {
                routes?: Array<{
                  distance?: number;
                  duration?: number;
                  geometry?: { coordinates?: Array<[number, number]> };
                }>;
              };
              const route = data.routes?.[0];
              const coords = route?.geometry?.coordinates;
              if (!cancelled && route && Array.isArray(coords) && coords.length > 1) {
                const latLngs: L.LatLngExpression[] = coords.map(([lng, lat]) => [lat, lng]);
                const polyline = L.polyline(latLngs, {
                  color: '#800000',
                  weight: 4,
                  opacity: 0.9,
                }).addTo(group);
                map.fitBounds(polyline.getBounds(), { padding: [48, 48], maxZoom: 16 });

                const distMeters = route.distance;
                const durSec = route.duration;
                const distLabel =
                  typeof distMeters === 'number'
                    ? `${(distMeters / 1000).toFixed(1)} km`
                    : `${computeStraightLineKm(pPt.position, dPt.position).toFixed(1)} km`;
                const durLabel =
                  typeof durSec === 'number'
                    ? `${Math.max(1, Math.round(durSec / 60))} min`
                    : null;
                const paceKmh =
                  typeof distMeters === 'number' && typeof durSec === 'number' && durSec > 0
                    ? Math.round((distMeters / 1000) / (durSec / 3600))
                    : null;

                setRouteSummary({
                  distanceText: distLabel,
                  durationText: durLabel,
                  speedText: paceKmh ? `~${paceKmh} km/h route pace` : null,
                  mode: 'directions',
                });
                return;
              }
            }
          } catch {
            // Fall back to direct corridor polyline if OSRM is unavailable
          }

          if (cancelled) return;
          L.polyline(
            [
              [pPt.position.lat, pPt.position.lng],
              [dPt.position.lat, dPt.position.lng],
            ],
            {
              color: '#800000',
              weight: 3.5,
              opacity: 0.85,
              dashArray: '6 6',
            },
          ).addTo(group);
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
      } finally {
        if (!cancelled) setResolvingRoute(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [selectedBooking, resolveBulanPlace, fitTransitBounds]);

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden flex flex-col">
      <div className="px-4 sm:px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Route className="w-4 h-4 text-ssu-maroon-700 dark:text-rose-400 shrink-0" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {selectedBooking
                ? `Transit Corridor · ${selectedBooking.referenceCode}`
                : 'Bulan Live Transit Corridor Map'}
            </h3>
          </div>
          {selectedBooking ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
              {selectedBooking.pickupPoint} → {selectedBooking.destination}
              {routeSummary && (
                <span className="font-mono text-ssu-maroon-700 dark:text-rose-300 font-medium ml-2 tabular-nums">
                  ({routeSummary.distanceText}
                  {routeSummary.durationText ? ` · ${routeSummary.durationText}` : ''}
                  {routeSummary.speedText ? ` · ${routeSummary.speedText}` : ''})
                </span>
              )}
            </p>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
            <span>{mapTypeId === 'roadmap' ? 'Satellite' : 'Street Map'}</span>
          </button>
          <button
            type="button"
            onClick={() => fitTransitBounds(pickupPoint, destinationPoint)}
            disabled={!pickupPoint && !destinationPoint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-50"
          >
            <Compass className="w-3.5 h-3.5 text-ssu-maroon-700 dark:text-rose-400" aria-hidden="true" />
            <span>Center Route</span>
          </button>
        </div>
      </div>

      <div
        className={`relative w-full h-[280px] sm:h-[380px] lg:h-[440px] bg-zinc-100 dark:bg-zinc-950 ${
          mapTypeId === 'roadmap' ? 'etoda-map-street' : ''
        }`}
      >
        <div ref={mapContainerRef} className="w-full h-full" />

        {resolvingRoute && (
          <div className="absolute top-3 left-12 z-[500] bg-white/95 dark:bg-zinc-900/95 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 shadow-sm">
            Mapping transit corridor...
          </div>
        )}
      </div>

      <div className="px-4 sm:px-5 py-3 bg-zinc-50 dark:bg-zinc-800/70 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-600 dark:text-zinc-400">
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
          <div className="flex flex-wrap items-center gap-3 text-zinc-700 dark:text-zinc-200 font-medium">
            {selectedBooking.trip?.actualSpeedKmh !== null &&
              selectedBooking.trip?.actualSpeedKmh !== undefined && (
                <span className="inline-flex items-center gap-1 font-mono text-teal-700 dark:text-teal-300 font-semibold tabular-nums">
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
              <TricycleIcon className="w-3.5 h-3.5 text-ssu-maroon-700 dark:text-rose-400" aria-hidden="true" />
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
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <Navigation className="w-4 h-4 text-ssu-maroon-700 dark:text-rose-400" aria-hidden="true" />
            <span>Live Transit Monitor</span>
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            View tricycles currently in transit, assigned pickup schedules, and route
            corridors across Bulan.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg self-start sm:self-auto max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setFilter('ALL')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
              filter === 'ALL'
                ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            All Active ({activeBookings.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('IN_PROGRESS')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
              filter === 'IN_PROGRESS'
                ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            In Transit ({inProgressCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('ASSIGNED')}
            className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
              filter === 'ASSIGNED'
                ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
            }`}
          >
            Assigned ({assignedCount})
          </button>
        </div>
      </section>

      {filteredBookings.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-6 py-14 text-center">
          <TricycleIcon
            className="w-7 h-7 text-zinc-400 dark:text-zinc-500 mx-auto mb-2.5"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            No active trips in transit
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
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
                  className={`w-full text-left bg-white dark:bg-zinc-900 rounded-xl p-4 sm:p-5 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-ssu-maroon-700 dark:border-rose-500 ring-1 ring-ssu-maroon-700 dark:ring-rose-500'
                      : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {booking.referenceCode}
                      </span>
                      <BookingStatusText status={booking.status} />
                    </div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      {booking.status === 'ASSIGNED' && booking.trip?.driverArrivedAt && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          <span>Driver at pickup</span>
                        </span>
                      )}
                      {booking.status === 'IN_PROGRESS' && booking.trip?.dropoffIssueNote && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          <span>Drop-off issue reported</span>
                        </span>
                      )}
                      {booking.status === 'IN_PROGRESS' &&
                        !booking.trip?.dropoffIssueNote &&
                        booking.trip?.driverDroppedOffAt && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-300 tabular-nums">
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            <span>Dropped off · awaiting commuter</span>
                          </span>
                        )}
                      {booking.trip?.actualSpeedKmh !== null &&
                        booking.trip?.actualSpeedKmh !== undefined && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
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
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-300 tabular-nums">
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
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
                          <span>{elapsed}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400">Pickup Point</div>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                        {booking.pickupPoint}
                      </div>
                    </div>
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400">Destination</div>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                        {booking.destination}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                        <TricycleIcon className="w-3.5 h-3.5 text-ssu-maroon-700 dark:text-rose-400" aria-hidden="true" />
                        <span>Driver</span>
                      </div>
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 truncate">
                        {booking.driverName || 'Assigned Driver'}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {booking.driverLicenseNumber}
                      </div>
                    </div>

                    <div>
                      <div className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                        <User className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Passenger</span>
                      </div>
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 truncate">
                        {booking.studentName}
                      </div>
                      <div className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 tabular-nums">
                        <Phone className="w-3 h-3" aria-hidden="true" />
                        <span>{booking.contactNumber}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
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
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md transition-colors"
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
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md transition-colors"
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
