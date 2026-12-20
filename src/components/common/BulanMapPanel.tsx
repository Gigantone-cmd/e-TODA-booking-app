import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Compass, Layers, MapPin, Navigation, Search, X } from 'lucide-react';
import {
  BULAN_DIRECTORY,
  BULAN_FALLBACK_CENTER,
  BULAN_MAP_BOUNDS,
  useBulanMapContext,
} from './BulanMapContext';
import type {
  BulanDirectoryItem,
  BulanPlaceMarker,
  BulanSearchSuggestion,
} from './BulanMapContext';

interface BulanMapPanelProps {
  title?: string;
  subtitle?: string;
  heightClassName?: string;
  onSelectLocation?: (locationLabel: string, place?: BulanPlaceMarker | null) => void;
  focusQuery?: string | null;
}

function getPinColors(category: BulanPlaceMarker['category']) {
  switch (category) {
    case 'zone':
      return { background: '#800000', borderColor: '#4c0000', glyphColor: '#f3ea7c' };
    case 'barangay':
      return { background: '#b45309', borderColor: '#78350f', glyphColor: '#ffffff' };
    case 'campus':
      return { background: '#991b1b', borderColor: '#4c0000', glyphColor: '#ffffff' };
    case 'terminal':
      return { background: '#a16207', borderColor: '#713f12', glyphColor: '#ffffff' };
    case 'landmark':
      return { background: '#3f3f46', borderColor: '#18181b', glyphColor: '#f3ea7c' };
    case 'search':
      return { background: '#18181b', borderColor: '#09090b', glyphColor: '#f3ea7c' };
    default:
      return { background: '#52525b', borderColor: '#27272a', glyphColor: '#ffffff' };
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createBadgeDivIcon(place: BulanPlaceMarker, isSelected: boolean): L.DivIcon {
  const colors = getPinColors(place.category);
  const size = isSelected ? 32 : 26;
  const fontSize = place.badge.length > 2 ? 9 : 10;
  return L.divIcon({
    className: 'etoda-leaflet-pin',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2 + 2)],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${colors.background};border:2px solid ${colors.borderColor};color:${colors.glyphColor};display:flex;align-items:center;justify-content:center;font-weight:700;font-size:${fontSize}px;line-height:1;box-shadow:0 2px 6px rgba(0,0,0,0.28);transform:${isSelected ? 'scale(1.08)' : 'scale(1)'};transition:transform 120ms ease;">${escapeHtml(place.badge)}</div>`,
  });
}

type DirectoryFilterTab = 'zones_barangays' | 'campus_terminals' | 'landmarks' | 'all';

export function BulanMapPanel({
  title = 'Map of Bulan, Sorsogon',
  subtitle = 'Explore Poblacion Zones 1–8, Bulan barangays (Managa-naga, Obrero, Libertad, San Vicente, Immaculate, Villa Las Palmas), and SorSU campus routes.',
  heightClassName = 'h-[280px] sm:h-[380px] lg:h-[440px]',
  onSelectLocation,
  focusQuery,
}: BulanMapPanelProps) {
  const {
    bulanCenter,
    resolvedMarkers,
    locatingId,
    placesError,
    locateDirectoryItem,
    locateTextQuery,
    searchBulanSuggestions,
    clearPlacesError,
  } = useBulanMapContext();

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const satelliteLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerInstancesRef = useRef<Record<string, L.Marker>>({});
  const onSelectLocationRef = useRef(onSelectLocation);
  onSelectLocationRef.current = onSelectLocation;

  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [directoryTab, setDirectoryTab] =
    useState<DirectoryFilterTab>('zones_barangays');
  const [selectedPlace, setSelectedPlace] = useState<BulanPlaceMarker | null>(null);
  const [selectedDirectoryItem, setSelectedDirectoryItem] =
    useState<BulanDirectoryItem | null>(null);
  const [searchedMarkers, setSearchedMarkers] = useState<BulanPlaceMarker[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState<BulanSearchSuggestion[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const lastFocusQueryRef = useRef<string | null>(null);

  // Initialize Leaflet map instance
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const bounds = L.latLngBounds(
      [BULAN_MAP_BOUNDS.south, BULAN_MAP_BOUNDS.west],
      [BULAN_MAP_BOUNDS.north, BULAN_MAP_BOUNDS.east],
    );

    const map = L.map(container, {
      center: [BULAN_FALLBACK_CENTER.lat, BULAN_FALLBACK_CENTER.lng],
      zoom: 15,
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
    const markersGroup = L.layerGroup().addTo(map);

    mapRef.current = map;
    streetLayerRef.current = streetLayer;
    satelliteLayerRef.current = satelliteLayer;
    markersLayerRef.current = markersGroup;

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
      markersLayerRef.current = null;
      markerInstancesRef.current = {};
    };
  }, []);

  // Switch between OpenStreetMap Street and Esri Satellite tile layers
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

  // Focus external query if provided
  useEffect(() => {
    if (!focusQuery || focusQuery === lastFocusQueryRef.current) return;
    lastFocusQueryRef.current = focusQuery;
    let active = true;
    locateTextQuery(focusQuery).then((marker) => {
      if (!active || !marker) return;
      setSelectedPlace(marker);
    });
    return () => {
      active = false;
    };
  }, [focusQuery, locateTextQuery]);

  // Debounced search using local directory + OpenStreetMap Nominatim
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    const timer = window.setTimeout(() => {
      setSearchLoading(true);
      setSearchError(null);
      searchBulanSuggestions(trimmed)
        .then((res) => {
          setSuggestions(res);
        })
        .catch(() => {
          setSearchError('Unable to fetch place suggestions right now.');
          setSuggestions([]);
        })
        .finally(() => {
          setSearchLoading(false);
        });
    }, 240);

    return () => window.clearTimeout(timer);
  }, [searchInput, searchBulanSuggestions]);

  const allMarkers = useMemo(() => {
    const byId: Record<string, BulanPlaceMarker> = {};
    for (const m of resolvedMarkers) {
      byId[m.id] = m;
    }
    for (const m of searchedMarkers) {
      byId[m.id] = m;
    }
    return Object.values(byId);
  }, [resolvedMarkers, searchedMarkers]);

  // Render Leaflet markers & popups
  useEffect(() => {
    const map = mapRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markerInstancesRef.current = {};

    for (const place of allMarkers) {
      const isSelected = selectedPlace?.id === place.id;
      const marker = L.marker([place.position.lat, place.position.lng], {
        icon: createBadgeDivIcon(place, isSelected),
        title: place.name,
      });

      const buttonHtml = onSelectLocationRef.current
        ? `<button type="button" data-etoda-pick="1" style="margin-top:8px;width:100%;padding:6px 10px;font-size:11px;font-weight:600;color:#ffffff;background:#800000;border:none;border-radius:6px;cursor:pointer;">Use Location in Booking</button>`
        : '';

      const popupHtml = `
        <div class="etoda-map-popup">
          <div class="etoda-map-popup-title">${escapeHtml(place.name)}</div>
          <div class="etoda-map-popup-address">${escapeHtml(place.address)}</div>
          <div class="etoda-map-popup-coords">${place.position.lat.toFixed(5)}, ${place.position.lng.toFixed(5)}</div>
          ${buttonHtml}
        </div>
      `;

      marker.bindPopup(popupHtml, { maxWidth: 260 });

      marker.on('click', () => {
        setSelectedDirectoryItem(null);
        setSelectedPlace(place);
      });

      marker.on('popupopen', (e) => {
        const popupEl = e.popup.getElement();
        if (!popupEl) return;
        const btn = popupEl.querySelector<HTMLButtonElement>('[data-etoda-pick="1"]');
        if (btn) {
          btn.onclick = () => {
            onSelectLocationRef.current?.(place.name, place);
          };
        }
      });

      marker.addTo(group);
      markerInstancesRef.current[place.id] = marker;
    }
  }, [allMarkers, selectedPlace]);

  // Pan/zoom and open popup when selectedPlace changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedPlace) return;
    const targetZoom = Math.max(map.getZoom(), 16);
    map.setView([selectedPlace.position.lat, selectedPlace.position.lng], targetZoom, {
      animate: true,
    });
    const instance = markerInstancesRef.current[selectedPlace.id];
    if (instance) {
      instance.openPopup();
    }
  }, [selectedPlace]);

  const handleSelectSuggestion = useCallback(
    (suggestion: BulanSearchSuggestion) => {
      clearPlacesError();
      setSearchError(null);
      setSuggestions([]);

      const marker: BulanPlaceMarker = suggestion.marker || {
        id: suggestion.id,
        name: suggestion.mainText,
        badge: '•',
        address: suggestion.secondaryText,
        category: 'search',
        position: suggestion.position,
      };

      setSearchedMarkers((prev) => {
        const filtered = prev.filter((m) => m.id !== marker.id);
        return [...filtered, marker];
      });
      setSelectedDirectoryItem(null);
      setSelectedPlace(marker);
      setSearchInput(marker.name);
    },
    [clearPlacesError],
  );

  const handleSelectDirectoryCard = useCallback(
    async (item: BulanDirectoryItem) => {
      setSelectedDirectoryItem(item);
      setSearchError(null);
      const existing = resolvedMarkers.find((m) => m.directoryId === item.id);
      if (existing) {
        clearPlacesError();
        setSelectedPlace(existing);
        return;
      }
      const located = await locateDirectoryItem(item);
      if (located) {
        setSelectedPlace(located);
      }
    },
    [resolvedMarkers, locateDirectoryItem, clearPlacesError],
  );

  const handleRecenterBulan = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    map.closePopup();
    map.setView([bulanCenter.lat, bulanCenter.lng], 15, { animate: true });
    setSelectedPlace(null);
  }, [bulanCenter]);

  const visibleDirectoryItems = useMemo(() => {
    switch (directoryTab) {
      case 'zones_barangays':
        return BULAN_DIRECTORY.filter(
          (item) => item.category === 'zone' || item.category === 'barangay',
        );
      case 'campus_terminals':
        return BULAN_DIRECTORY.filter(
          (item) => item.category === 'campus' || item.category === 'terminal',
        );
      case 'landmarks':
        return BULAN_DIRECTORY.filter((item) => item.category === 'landmark');
      case 'all':
      default:
        return BULAN_DIRECTORY;
    }
  }, [directoryTab]);

  const activeLocationName =
    selectedPlace?.name || selectedDirectoryItem?.name || null;

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
      <div className="px-4 sm:px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <MapPin
              className="w-4 h-4 text-ssu-maroon-700 dark:text-rose-400 shrink-0"
              aria-hidden="true"
            />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search zone, barangay, or street..."
              className="w-full pl-8 pr-8 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:bg-white dark:focus:bg-zinc-950"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSuggestions([]);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                aria-label="Clear place search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {suggestions.length > 0 && (
              <ul className="absolute left-0 right-0 mt-1 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-lg z-30 max-h-60 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
                {suggestions.map((suggestion) => (
                  <li key={suggestion.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectSuggestion(suggestion)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors"
                    >
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {suggestion.mainText}
                      </div>
                      {suggestion.secondaryText && (
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                          {suggestion.secondaryText}
                        </div>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              setMapTypeId((prev) => (prev === 'roadmap' ? 'hybrid' : 'roadmap'))
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
            <span>{mapTypeId === 'roadmap' ? 'Satellite' : 'Street Map'}</span>
          </button>

          <button
            type="button"
            onClick={handleRecenterBulan}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Compass
              className="w-3.5 h-3.5 text-ssu-maroon-700 dark:text-rose-400"
              aria-hidden="true"
            />
            <span>Center Bulan</span>
          </button>
        </div>
      </div>

      {(placesError || searchError) && (
        <div className="px-5 py-2.5 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
          {searchError || placesError}
        </div>
      )}

      <div
        className={`relative w-full ${heightClassName} bg-zinc-100 dark:bg-zinc-950 ${
          mapTypeId === 'roadmap' ? 'etoda-map-street' : ''
        }`}
      >
        <div ref={mapContainerRef} className="w-full h-full" />

        {(locatingId || searchLoading) && (
          <div className="absolute top-3 left-12 z-[500] bg-white/95 dark:bg-zinc-900/95 border border-zinc-200 dark:border-zinc-700 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 shadow-sm">
            Locating place in Bulan, Sorsogon...
          </div>
        )}
      </div>

      <div className="px-4 sm:px-5 py-4 bg-zinc-50 dark:bg-zinc-950/60 border-t border-zinc-200 dark:border-zinc-800">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
              Bulan Zones, Barangays &amp; Landmarks ({BULAN_DIRECTORY.length})
            </span>
            <div className="flex flex-wrap items-center gap-1 p-0.5 bg-zinc-200/70 dark:bg-zinc-800 rounded-md">
              {(
                [
                  { id: 'zones_barangays', label: 'Zones & Barangays (14)' },
                  { id: 'campus_terminals', label: 'Campus & Terminals (3)' },
                  { id: 'landmarks', label: 'Town Landmarks (12)' },
                  { id: 'all', label: 'All (29)' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDirectoryTab(tab.id)}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                    directoryTab === tab.id
                      ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {activeLocationName && onSelectLocation && (
            <button
              type="button"
              onClick={() => onSelectLocation(activeLocationName, selectedPlace)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-md transition-colors"
            >
              <Navigation className="w-3 h-3" aria-hidden="true" />
              <span>Use “{activeLocationName}”</span>
            </button>
          )}
        </div>

        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mb-2.5">
          Click any Zone (Zone 1–8), Barangay, or Landmark below or click any pin on the Leaflet map to inspect and select it.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2 max-h-64 overflow-y-auto pr-0.5">
          {visibleDirectoryItems.map((item) => {
            const pinned = resolvedMarkers.find((m) => m.directoryId === item.id);
            const isSelected =
              (pinned && selectedPlace?.id === pinned.id) ||
              selectedDirectoryItem?.id === item.id;
            const isLocating = locatingId === item.id;

            return (
              <button
                key={item.id}
                type="button"
                disabled={Boolean(locatingId)}
                onClick={() => void handleSelectDirectoryCard(item)}
                className={`text-left px-3 py-2 rounded-lg border transition-colors disabled:opacity-70 ${
                  isSelected
                    ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50/80 dark:bg-ssu-maroon-950/60'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {item.name}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                      isSelected
                        ? 'bg-ssu-maroon-700 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    {isLocating ? '...' : item.badge}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                  {item.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
