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
import { Compass, Layers, MapPin, Navigation, Search, X } from 'lucide-react';
import {
  BULAN_DIRECTORY,
  BULAN_FALLBACK_CENTER,
  BULAN_MAP_BOUNDS,
  isNearBulan,
  triggerQuotaBannerIfNeeded,
  useBulanMapContext,
} from './BulanMapContext';
import type { BulanDirectoryItem, BulanPlaceMarker } from './BulanMapContext';

interface BulanMapPanelProps {
  title?: string;
  subtitle?: string;
  heightClassName?: string;
  onSelectLocation?: (locationLabel: string, place?: BulanPlaceMarker | null) => void;
  focusQuery?: string | null;
}

interface PlaceMarkerWithWindowProps {
  place: BulanPlaceMarker;
  isSelected: boolean;
  onSelect: (place: BulanPlaceMarker) => void;
  onCloseInfo: () => void;
  onPickLocation?: (locationLabel: string, place?: BulanPlaceMarker | null) => void;
}

function getPinColors(category: BulanPlaceMarker['category']) {
  switch (category) {
    case 'zone':
      return {
        background: '#800000',
        borderColor: '#4c0000',
        glyphColor: '#f3ea7c',
      };
    case 'barangay':
      return {
        background: '#b45309',
        borderColor: '#78350f',
        glyphColor: '#ffffff',
      };
    case 'campus':
      return {
        background: '#991b1b',
        borderColor: '#4c0000',
        glyphColor: '#ffffff',
      };
    case 'terminal':
      return {
        background: '#a16207',
        borderColor: '#713f12',
        glyphColor: '#ffffff',
      };
    case 'landmark':
      return {
        background: '#3f3f46',
        borderColor: '#18181b',
        glyphColor: '#f3ea7c',
      };
    case 'search':
      return {
        background: '#18181b',
        borderColor: '#09090b',
        glyphColor: '#f3ea7c',
      };
    default:
      return {
        background: '#52525b',
        borderColor: '#27272a',
        glyphColor: '#ffffff',
      };
  }
}

function PlaceMarkerWithWindow({
  place,
  isSelected,
  onSelect,
  onCloseInfo,
  onPickLocation,
}: PlaceMarkerWithWindowProps) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const colors = getPinColors(place.category);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.position}
        title={place.name}
        onClick={() => onSelect(place)}
      >
        <Pin
          background={colors.background}
          borderColor={colors.borderColor}
          glyphColor={colors.glyphColor}
          glyphText={place.badge}
          scale={isSelected ? 1.2 : 1}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onCloseInfo}>
          <div className="p-1 text-zinc-900">
            <div className="text-xs font-semibold text-zinc-900">{place.name}</div>
            <div className="text-[11px] text-zinc-600 mt-1 leading-snug">
              {place.address}
            </div>
            <div className="text-[10px] font-mono text-zinc-400 mt-1.5 tabular-nums">
              {place.position.lat.toFixed(5)}, {place.position.lng.toFixed(5)}
            </div>
            {onPickLocation && (
              <button
                type="button"
                onClick={() => onPickLocation(place.name, place)}
                className="mt-2.5 w-full px-2.5 py-1.5 text-[11px] font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded transition-colors"
              >
                Use Location in Booking
              </button>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function BulanMapViewportController({
  mapId,
  selectedPlace,
}: {
  mapId: string;
  selectedPlace: BulanPlaceMarker | null;
}) {
  const map = useMap(mapId);

  useEffect(() => {
    if (!map || !selectedPlace) return;
    if (selectedPlace.viewport) {
      map.fitBounds(selectedPlace.viewport);
    } else {
      map.panTo(selectedPlace.position);
      const currentZoom = map.getZoom() ?? 14;
      if (currentZoom < 15) {
        map.setZoom(16);
      }
    }
  }, [map, selectedPlace]);

  return null;
}

type DirectoryFilterTab = 'zones_barangays' | 'campus_terminals' | 'landmarks' | 'all';

function BulanMapInner({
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
    clearPlacesError,
  } = useBulanMapContext();

  const mapInstanceId = useId();
  const map = useMap(mapInstanceId);
  const placesLib = useMapsLibrary('places');
  const loadingStatus = useApiLoadingStatus();

  const [mapTypeId, setMapTypeId] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [directoryTab, setDirectoryTab] =
    useState<DirectoryFilterTab>('zones_barangays');
  const [selectedPlace, setSelectedPlace] = useState<BulanPlaceMarker | null>(null);
  const [selectedDirectoryItem, setSelectedDirectoryItem] =
    useState<BulanDirectoryItem | null>(null);
  const [searchedMarkers, setSearchedMarkers] = useState<BulanPlaceMarker[]>([]);

  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFocusQueryRef = useRef<string | null>(null);

  useEffect(() => {
    if (!placesLib || !focusQuery || focusQuery === lastFocusQueryRef.current) return;
    lastFocusQueryRef.current = focusQuery;
    let active = true;
    locateTextQuery(focusQuery).then((marker) => {
      if (!active || !marker) return;
      setSelectedPlace(marker);
    });
    return () => {
      active = false;
    };
  }, [placesLib, focusQuery, locateTextQuery]);

  useEffect(() => {
    if (!placesLib) return;
    const trimmed = searchInput.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
    if (!sessionTokenRef.current) {
      sessionTokenRef.current = new AutocompleteSessionToken();
    }

    const timer = window.setTimeout(() => {
      setSearchLoading(true);
      setSearchError(null);
      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current ?? undefined,
        locationRestriction: BULAN_MAP_BOUNDS,
        includedRegionCodes: ['ph'],
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      })
        .then((res: { suggestions: google.maps.places.AutocompleteSuggestion[] }) => {
          setSuggestions(res.suggestions || []);
        })
        .catch((err: unknown) => {
          triggerQuotaBannerIfNeeded(err);
          setSearchError('Unable to fetch place suggestions right now.');
          setSuggestions([]);
        })
        .finally(() => {
          setSearchLoading(false);
        });
    }, 220);

    return () => window.clearTimeout(timer);
  }, [placesLib, searchInput]);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      setSearchLoading(true);
      setSearchError(null);
      clearPlacesError();
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
        });

        sessionTokenRef.current = null;
        setSuggestions([]);

        if (!place.location) {
          setSearchError('Selected place does not include map coordinates.');
          return;
        }

        const coords = { lat: place.location.lat(), lng: place.location.lng() };
        if (!isNearBulan(coords, bulanCenter)) {
          setSearchError('Please select a location within Bulan, Sorsogon.');
          return;
        }

        const marker: BulanPlaceMarker = {
          id: place.id || `search-${Date.now()}`,
          name:
            place.displayName ||
            suggestion.placePrediction.text.text ||
            'Selected Location',
          badge: '•',
          address: place.formattedAddress || 'Bulan, Sorsogon',
          category: 'search',
          position: coords,
          viewport: place.viewport ?? null,
        };

        setSearchedMarkers((prev) => {
          const filtered = prev.filter((m) => m.id !== marker.id);
          return [...filtered, marker];
        });
        setSelectedDirectoryItem(null);
        setSelectedPlace(marker);
        setSearchInput(marker.name);
      } catch (err) {
        triggerQuotaBannerIfNeeded(err);
        setSearchError('Unable to load coordinates for the selected place.');
      } finally {
        setSearchLoading(false);
      }
    },
    [placesLib, bulanCenter, clearPlacesError],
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
    if (!map) return;
    map.panTo(bulanCenter);
    map.setZoom(15);
    setSelectedPlace(null);
  }, [map, bulanCenter]);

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

  const apiFailed =
    loadingStatus === APILoadingStatus.FAILED ||
    loadingStatus === APILoadingStatus.AUTH_FAILURE;

  const activeLocationName =
    selectedPlace?.name || selectedDirectoryItem?.name || null;

  return (
    <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
      <div className="px-4 sm:px-5 py-4 border-b border-zinc-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h3 className="text-base font-semibold text-zinc-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-ssu-maroon-700 shrink-0" aria-hidden="true" />
            <span>{title}</span>
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search zone, barangay, or street..."
              className="w-full pl-8 pr-8 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:bg-white"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setSuggestions([]);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                aria-label="Clear place search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {suggestions.length > 0 && (
              <ul className="absolute left-0 right-0 mt-1 bg-white border border-zinc-200 rounded-lg shadow-lg z-30 max-h-60 overflow-y-auto divide-y divide-zinc-100">
                {suggestions.map((suggestion, idx) => (
                  <li key={suggestion.placePrediction?.placeId || idx}>
                    <button
                      type="button"
                      onClick={() => void handleSelectSuggestion(suggestion)}
                      className="w-full text-left px-3 py-2 text-xs hover:bg-zinc-50 transition-colors"
                    >
                      <div className="font-medium text-zinc-900 truncate">
                        {suggestion.placePrediction?.mainText?.text ||
                          suggestion.placePrediction?.text.text}
                      </div>
                      {suggestion.placePrediction?.secondaryText?.text && (
                        <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                          {suggestion.placePrediction.secondaryText.text}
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
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-zinc-500" aria-hidden="true" />
            <span>{mapTypeId === 'roadmap' ? 'Satellite' : 'Street Map'}</span>
          </button>

          <button
            type="button"
            onClick={handleRecenterBulan}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5 text-ssu-maroon-700" aria-hidden="true" />
            <span>Center Bulan</span>
          </button>
        </div>
      </div>

      {(placesError || searchError || apiFailed) && (
        <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
          {apiFailed
            ? 'Google Maps failed to initialize. Verify that your Maps API key and quota are active.'
            : searchError || placesError}
        </div>
      )}

      <div className={`relative w-full ${heightClassName} bg-zinc-100`}>
        <GoogleMap
          id={mapInstanceId}
          mapId="DEMO_MAP_ID"
          defaultCenter={BULAN_FALLBACK_CENTER}
          defaultZoom={15}
          minZoom={12}
          restriction={{
            latLngBounds: BULAN_MAP_BOUNDS,
            strictBounds: false,
          }}
          mapTypeId={mapTypeId}
          gestureHandling="cooperative"
          streetViewControl={false}
          mapTypeControl={false}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          className="w-full h-full"
        >
          <BulanMapViewportController
            mapId={mapInstanceId}
            selectedPlace={selectedPlace}
          />
          {allMarkers.map((place) => (
            <PlaceMarkerWithWindow
              key={place.id}
              place={place}
              isSelected={selectedPlace?.id === place.id}
              onSelect={(target) => {
                setSelectedDirectoryItem(null);
                setSelectedPlace(target);
              }}
              onCloseInfo={() => setSelectedPlace(null)}
              onPickLocation={onSelectLocation}
            />
          ))}
        </GoogleMap>

        {(locatingId || searchLoading) && (
          <div className="absolute top-3 left-3 z-10 bg-white/95 border border-zinc-200 rounded-lg px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-sm">
            Locating place in Bulan, Sorsogon...
          </div>
        )}
      </div>

      <div className="px-4 sm:px-5 py-4 bg-zinc-50 border-t border-zinc-200">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-zinc-600">
              Bulan Zones, Barangays &amp; Landmarks ({BULAN_DIRECTORY.length})
            </span>
            <div className="flex flex-wrap items-center gap-1 p-0.5 bg-zinc-200/70 rounded-md">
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
                      ? 'bg-white text-zinc-900 shadow-sm'
                      : 'text-zinc-600 hover:text-zinc-900'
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

        <p className="text-[11px] text-zinc-500 mb-2.5">
          Click any Zone (Zone 1–8), Barangay, or Landmark below to pin and focus its location on the Google Map.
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
                    ? 'border-ssu-maroon-700 bg-ssu-maroon-50/80'
                    : 'border-zinc-200 bg-white hover:bg-zinc-50'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-semibold text-zinc-900 truncate">
                    {item.name}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                      pinned
                        ? 'bg-ssu-maroon-700 text-white'
                        : 'bg-zinc-100 text-zinc-600'
                    }`}
                  >
                    {isLocating ? '...' : item.badge}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                  {pinned ? 'Pinned on map' : item.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function BulanMapPanel(props: BulanMapPanelProps) {
  const { apiKey, resolvingKey } = useBulanMapContext();
  const heightClass = props.heightClassName || 'h-[280px] sm:h-[380px] lg:h-[440px]';

  if (resolvingKey) {
    return (
      <div
        className={`bg-white border border-zinc-200 rounded-xl flex items-center justify-center ${heightClass}`}
      >
        <span className="text-xs font-medium text-zinc-500">
          Loading map of Bulan, Sorsogon...
        </span>
      </div>
    );
  }

  if (!apiKey) {
    return (
      <div
        className={`bg-white border border-zinc-200 rounded-xl p-6 flex flex-col items-center justify-center text-center ${heightClass}`}
      >
        <MapPin className="w-6 h-6 text-zinc-400 mb-2" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-zinc-900">
          Google Maps API Key Required
        </h3>
        <p className="text-xs text-zinc-500 mt-1 max-w-md leading-relaxed">
          To display the live interactive map of Bulan, Sorsogon, ensure Google Maps is
          enabled or set <span className="font-mono">VITE_GOOGLE_MAPS_API_KEY</span> in
          your environment.
        </p>
      </div>
    );
  }

  return <BulanMapInner {...props} />;
}
