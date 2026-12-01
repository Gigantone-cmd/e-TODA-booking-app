import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';

export type BulanPlaceCategory =
  | 'zone'
  | 'barangay'
  | 'campus'
  | 'terminal'
  | 'landmark'
  | 'search';

export interface BulanDirectoryItem {
  id: string;
  name: string;
  badge: string;
  subtitle: string;
  category: Exclude<BulanPlaceCategory, 'search'>;
  queries: string[];
}

export interface BulanPlaceMarker {
  id: string;
  directoryId?: string;
  name: string;
  badge: string;
  address: string;
  category: BulanPlaceCategory;
  position: google.maps.LatLngLiteral;
  viewport?: google.maps.LatLngBounds | google.maps.LatLngBoundsLiteral | null;
}

interface BulanMapContextValue {
  apiKey: string;
  resolvingKey: boolean;
  bulanCenter: google.maps.LatLngLiteral;
  resolvedMarkers: BulanPlaceMarker[];
  locatingId: string | null;
  placesError: string | null;
  locateDirectoryItem: (item: BulanDirectoryItem) => Promise<BulanPlaceMarker | null>;
  locateTextQuery: (query: string, label?: string) => Promise<BulanPlaceMarker | null>;
  clearPlacesError: () => void;
}

export const BULAN_FALLBACK_CENTER: google.maps.LatLngLiteral = {
  lat: 12.6687,
  lng: 123.8758,
};

export const BULAN_MAP_BOUNDS: google.maps.LatLngBoundsLiteral = {
  north: 12.775,
  south: 12.575,
  east: 123.985,
  west: 123.795,
};

export const BULAN_DIRECTORY: BulanDirectoryItem[] = [
  // Poblacion Zones 1 - 8
  {
    id: 'zone-1',
    name: 'Zone 1',
    badge: 'Z1',
    subtitle: 'Poblacion Zone 1, Bulan',
    category: 'zone',
    queries: ['Zone 1, Bulan, Sorsogon', 'Barangay Zone I Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-2',
    name: 'Zone 2',
    badge: 'Z2',
    subtitle: 'Poblacion Zone 2, Bulan',
    category: 'zone',
    queries: ['Zone 2, Bulan, Sorsogon', 'Barangay Zone II Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-3',
    name: 'Zone 3',
    badge: 'Z3',
    subtitle: 'Poblacion Zone 3, Bulan',
    category: 'zone',
    queries: ['Zone 3, Bulan, Sorsogon', 'Barangay Zone III Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-4',
    name: 'Zone 4',
    badge: 'Z4',
    subtitle: 'Poblacion Zone 4, Bulan',
    category: 'zone',
    queries: ['Zone 4, Bulan, Sorsogon', 'Barangay Zone IV Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-5',
    name: 'Zone 5',
    badge: 'Z5',
    subtitle: 'Poblacion Zone 5, Bulan',
    category: 'zone',
    queries: ['Zone 5, Bulan, Sorsogon', 'Barangay Zone V Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-6',
    name: 'Zone 6',
    badge: 'Z6',
    subtitle: 'Poblacion Zone 6, Bulan',
    category: 'zone',
    queries: ['Zone 6, Bulan, Sorsogon', 'Barangay Zone VI Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-7',
    name: 'Zone 7',
    badge: 'Z7',
    subtitle: 'Poblacion Zone 7, Bulan',
    category: 'zone',
    queries: ['Zone 7, Bulan, Sorsogon', 'Barangay Zone VII Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-8',
    name: 'Zone 8',
    badge: 'Z8',
    subtitle: 'Poblacion Zone 8, Bulan',
    category: 'zone',
    queries: ['Zone 8, Bulan, Sorsogon', 'Barangay Zone VIII Poblacion, Bulan, Sorsogon'],
  },

  // Barangays & Subdivisions
  {
    id: 'brgy-managanaga',
    name: 'Managa-naga',
    badge: 'MN',
    subtitle: 'Barangay Managa-naga, Bulan',
    category: 'barangay',
    queries: ['Managanaga, Bulan, Sorsogon', 'Barangay Managa-naga, Bulan, Sorsogon'],
  },
  {
    id: 'brgy-obrero',
    name: 'Obrero',
    badge: 'OB',
    subtitle: 'Barangay Obrero, Bulan',
    category: 'barangay',
    queries: ['Barangay Obrero, Bulan, Sorsogon', 'Obrero, Bulan, Sorsogon'],
  },
  {
    id: 'brgy-libertad',
    name: 'Libertad',
    badge: 'LB',
    subtitle: 'Barangay Libertad, Bulan',
    category: 'barangay',
    queries: ['Barangay Libertad, Bulan, Sorsogon', 'Libertad, Bulan, Sorsogon'],
  },
  {
    id: 'brgy-san-vicente',
    name: 'San Vicente',
    badge: 'SV',
    subtitle: 'Barangay San Vicente, Bulan',
    category: 'barangay',
    queries: ['Barangay San Vicente, Bulan, Sorsogon', 'San Vicente, Bulan, Sorsogon'],
  },
  {
    id: 'brgy-immaculate',
    name: 'Immaculate',
    badge: 'IM',
    subtitle: 'Immaculate Conception, Bulan',
    category: 'barangay',
    queries: [
      'Immaculate Conception, Bulan, Sorsogon',
      'Barangay Immaculate Conception, Bulan, Sorsogon',
    ],
  },
  {
    id: 'subd-villa-las-palmas',
    name: 'Villa Las Palmas',
    badge: 'VP',
    subtitle: 'Villa Las Palmas Subdivision, Bulan',
    category: 'barangay',
    queries: [
      'Villa Las Palmas, Bulan, Sorsogon',
      'Villa Las Palmas Subdivision, Bulan, Sorsogon',
    ],
  },

  // Campus & Terminals
  {
    id: 'campus-sorsu',
    name: 'SorSU – Bulan Campus',
    badge: 'SU',
    subtitle: 'Zone 8 Campus Gate',
    category: 'campus',
    queries: ['Sorsogon State University Bulan Campus, Bulan, Sorsogon'],
  },
  {
    id: 'term-transco',
    name: 'Bulan Transco Terminal',
    badge: 'TT',
    subtitle: 'Transport Terminal',
    category: 'terminal',
    queries: ['Bulan Transco Terminal, Bulan, Sorsogon'],
  },
  {
    id: 'term-market',
    name: 'Bulan Public Market',
    badge: 'PM',
    subtitle: 'Public Market Terminal',
    category: 'terminal',
    queries: ['Bulan Public Market, Bulan, Sorsogon'],
  },

  // Town Landmarks
  {
    id: 'lm-lcc',
    name: 'LCC Supermarket',
    badge: 'LC',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    queries: ['LCC Supermarket Bulan, Sorsogon'],
  },
  {
    id: 'lm-jollibee',
    name: 'Jollibee',
    badge: 'JB',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    queries: ['Jollibee Bulan, Sorsogon'],
  },
  {
    id: 'lm-jeaness',
    name: 'Jeaness',
    badge: 'JN',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    queries: ['Jeaness Bulan, Sorsogon'],
  },
  {
    id: 'lm-pnb',
    name: 'PNB',
    badge: 'PN',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    queries: ['PNB Bulan, Sorsogon'],
  },
  {
    id: 'lm-bdo',
    name: 'BDO',
    badge: 'BD',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    queries: ['BDO Bulan, Sorsogon'],
  },
  {
    id: 'lm-church',
    name: 'Bulan Church',
    badge: 'BC',
    subtitle: 'Immaculate Conception Parish',
    category: 'landmark',
    queries: ['Immaculate Conception Parish Church Bulan, Sorsogon'],
  },
  {
    id: 'lm-freedom-park',
    name: 'Freedom Park',
    badge: 'FP',
    subtitle: 'Town Plaza',
    category: 'landmark',
    queries: ['Freedom Park Bulan, Sorsogon'],
  },
  {
    id: 'lm-karls',
    name: 'Karls',
    badge: 'KL',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    queries: ['Karls Bulan, Sorsogon'],
  },
  {
    id: 'lm-osave',
    name: 'OSave',
    badge: 'OS',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    queries: ['OSave Bulan, Sorsogon'],
  },
  {
    id: 'lm-boulevard',
    name: 'Bulan Boulevard',
    badge: 'BB',
    subtitle: 'Coastal Promenade',
    category: 'landmark',
    queries: ['Bulan Boulevard, Bulan, Sorsogon'],
  },
  {
    id: 'lm-lbc',
    name: 'LBC',
    badge: 'LB',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    queries: ['LBC Bulan, Sorsogon'],
  },
  {
    id: 'lm-southstar',
    name: 'South Star Drug',
    badge: 'SS',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    queries: ['Southstar Drug Bulan, Sorsogon'],
  },
];

export function isNearBulan(
  pos: google.maps.LatLngLiteral,
  center: google.maps.LatLngLiteral = BULAN_FALLBACK_CENTER,
): boolean {
  return (
    Math.abs(pos.lat - center.lat) <= 0.12 &&
    Math.abs(pos.lng - center.lng) <= 0.12
  );
}

const BulanMapContext = createContext<BulanMapContextValue>({
  apiKey: '',
  resolvingKey: true,
  bulanCenter: BULAN_FALLBACK_CENTER,
  resolvedMarkers: [],
  locatingId: null,
  placesError: null,
  locateDirectoryItem: async () => null,
  locateTextQuery: async () => null,
  clearPlacesError: () => undefined,
});

export function isMapsQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    const str = String(err || '');
    return (
      str.includes('RESOURCE_EXHAUSTED') ||
      str.includes('OVER_QUERY_LIMIT') ||
      str.includes('OverQuotaMapError') ||
      str.includes('QuotaExceeded')
    );
  }
  const obj = err as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: { status?: unknown; code?: unknown; message?: unknown };
  };
  const status = obj.status ?? obj.code ?? obj.error?.status ?? obj.error?.code;
  if (status === 429 || status === 'RESOURCE_EXHAUSTED' || status === 'OVER_QUERY_LIMIT') {
    return true;
  }
  const msg = String(obj.message || obj.error?.message || '');
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceeded') ||
    msg.includes('429')
  );
}

export function triggerQuotaBannerIfNeeded(err: unknown): boolean {
  if (isMapsQuotaError(err)) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

function toLatLngLiteral(
  loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined,
): google.maps.LatLngLiteral | null {
  if (!loc) return null;
  if (typeof (loc as google.maps.LatLng).lat === 'function') {
    const ll = loc as google.maps.LatLng;
    return { lat: ll.lat(), lng: ll.lng() };
  }
  const lit = loc as google.maps.LatLngLiteral;
  if (typeof lit.lat === 'number' && typeof lit.lng === 'number') {
    return { lat: lit.lat, lng: lit.lng };
  }
  return null;
}

interface BulanPlacesLoaderProps {
  apiKey: string;
  resolvingKey: boolean;
  children: ReactNode;
}

function BulanPlacesLoader({ apiKey, resolvingKey, children }: BulanPlacesLoaderProps) {
  const placesLib = useMapsLibrary('places');
  const [resolvedMarkers, setResolvedMarkers] = useState<BulanPlaceMarker[]>([]);
  const [locatingId, setLocatingId] = useState<string | null>(null);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const markerCacheRef = useRef<Record<string, BulanPlaceMarker>>({});
  const queryCacheRef = useRef<Record<string, BulanPlaceMarker>>({});

  const upsertMarker = useCallback((marker: BulanPlaceMarker) => {
    setResolvedMarkers((prev) => {
      const idx = prev.findIndex(
        (m) =>
          m.id === marker.id ||
          (marker.directoryId && m.directoryId === marker.directoryId),
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = marker;
        return next;
      }
      return [...prev, marker];
    });
  }, []);

  const searchPlaceOnce = useCallback(
    async (textQuery: string): Promise<google.maps.places.Place | null> => {
      if (!placesLib) return null;
      const res = await placesLib.Place.searchByText({
        textQuery,
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'viewport'],
        locationBias: BULAN_MAP_BOUNDS,
        language: 'en',
        region: 'ph',
        maxResultCount: 1,
        internalUsageAttributionIds: ['gmp_mcp_codeassist_v1_aistudio'],
      });
      return res.places?.[0] ?? null;
    },
    [placesLib],
  );

  const locateDirectoryItem = useCallback(
    async (item: BulanDirectoryItem): Promise<BulanPlaceMarker | null> => {
      const cached = markerCacheRef.current[item.id];
      if (cached) return cached;
      if (!placesLib) return null;

      setLocatingId(item.id);
      setPlacesError(null);

      try {
        let bestPlace: google.maps.places.Place | null = null;
        let bestPos: google.maps.LatLngLiteral | null = null;

        for (const query of item.queries) {
          const p = await searchPlaceOnce(query);
          const pos = toLatLngLiteral(p?.location);
          if (!p || !pos || !isNearBulan(pos, BULAN_FALLBACK_CENTER)) continue;

          bestPlace = p;
          bestPos = pos;

          // If the Places API returned the generic municipality "Bulan", try the next more specific query
          const normalizedName = (p.displayName || '').trim().toLowerCase();
          if (normalizedName !== 'bulan' && normalizedName !== 'bulan, sorsogon') {
            break;
          }
        }

        if (!bestPlace || !bestPos) {
          setPlacesError(
            `No distinct Google Maps coordinate was returned for "${item.name}" in Bulan, Sorsogon.`,
          );
          return null;
        }

        const marker: BulanPlaceMarker = {
          id: `dir-${item.id}`,
          directoryId: item.id,
          name: item.name,
          badge: item.badge,
          address: bestPlace.formattedAddress || item.subtitle,
          category: item.category,
          position: bestPos,
          viewport: bestPlace.viewport ?? null,
        };

        markerCacheRef.current[item.id] = marker;
        upsertMarker(marker);
        return marker;
      } catch (err) {
        if (triggerQuotaBannerIfNeeded(err)) {
          setPlacesError(
            'Unable to locate this zone right now due to Google Maps API quota limits.',
          );
        } else {
          setPlacesError(
            err instanceof Error ? err.message : `Unable to locate ${item.name}.`,
          );
        }
        return null;
      } finally {
        setLocatingId(null);
      }
    },
    [placesLib, searchPlaceOnce, upsertMarker],
  );

  const locateTextQuery = useCallback(
    async (query: string, label?: string): Promise<BulanPlaceMarker | null> => {
      const cleanTarget = query.split('->')[0].trim();
      const cacheKey = cleanTarget.toLowerCase();

      // Match against a known directory item first so we reuse its cached pin if present
      const matchedDir = BULAN_DIRECTORY.find(
        (d) =>
          cacheKey === d.name.toLowerCase() ||
          cacheKey.startsWith(d.name.toLowerCase() + ' '),
      );
      if (matchedDir) {
        return locateDirectoryItem(matchedDir);
      }

      const cached = queryCacheRef.current[cacheKey];
      if (cached) return cached;
      if (!placesLib) return null;

      const queryText = cacheKey.includes('bulan')
        ? cleanTarget
        : `${cleanTarget}, Bulan, Sorsogon`;

      setLocatingId(`query:${cacheKey}`);
      setPlacesError(null);

      try {
        const p = await searchPlaceOnce(queryText);
        const pos = toLatLngLiteral(p?.location);
        if (!p || !pos || !isNearBulan(pos, BULAN_FALLBACK_CENTER)) {
          setPlacesError(`Could not find "${cleanTarget}" within Bulan, Sorsogon.`);
          return null;
        }

        const marker: BulanPlaceMarker = {
          id: p.id || `focus-${Date.now()}`,
          name: label || p.displayName || cleanTarget,
          badge: '•',
          address: p.formattedAddress || 'Bulan, Sorsogon',
          category: 'search',
          position: pos,
          viewport: p.viewport ?? null,
        };

        queryCacheRef.current[cacheKey] = marker;
        upsertMarker(marker);
        return marker;
      } catch (err) {
        if (triggerQuotaBannerIfNeeded(err)) {
          setPlacesError(
            'Unable to locate this address right now due to Google Maps API quota limits.',
          );
        } else {
          setPlacesError(
            err instanceof Error ? err.message : 'Unable to locate this address.',
          );
        }
        return null;
      } finally {
        setLocatingId(null);
      }
    },
    [locateDirectoryItem, placesLib, searchPlaceOnce, upsertMarker],
  );

  const clearPlacesError = useCallback(() => setPlacesError(null), []);

  return (
    <BulanMapContext.Provider
      value={{
        apiKey,
        resolvingKey,
        bulanCenter: BULAN_FALLBACK_CENTER,
        resolvedMarkers,
        locatingId,
        placesError,
        locateDirectoryItem,
        locateTextQuery,
        clearPlacesError,
      }}
    >
      {children}
    </BulanMapContext.Provider>
  );
}

function normalizeMapsKey(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (
    !trimmed ||
    trimmed === 'MY_GOOGLE_MAPS_API_KEY' ||
    trimmed === 'YOUR_GOOGLE_MAPS_API_KEY'
  ) {
    return '';
  }
  return trimmed;
}

export function BulanMapProvider({ children }: { children: ReactNode }) {
  const envKey = normalizeMapsKey(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);
  const [apiKey, setApiKey] = useState(envKey);
  const [resolvingKey, setResolvingKey] = useState(!envKey);

  useEffect(() => {
    if (envKey) {
      setApiKey(envKey);
      setResolvingKey(false);
      return;
    }

    let active = true;
    fetch('/api/config/maps')
      .then((res) => (res.ok ? res.json() : { apiKey: '' }))
      .then((data: { apiKey?: string }) => {
        if (!active) return;
        setApiKey(normalizeMapsKey(data.apiKey));
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setResolvingKey(false);
      });

    return () => {
      active = false;
    };
  }, [envKey]);

  if (!apiKey) {
    return (
      <BulanMapContext.Provider
        value={{
          apiKey: '',
          resolvingKey,
          bulanCenter: BULAN_FALLBACK_CENTER,
          resolvedMarkers: [],
          locatingId: null,
          placesError: null,
          locateDirectoryItem: async () => null,
          locateTextQuery: async () => null,
          clearPlacesError: () => undefined,
        }}
      >
        {children}
      </BulanMapContext.Provider>
    );
  }

  return (
    <APIProvider apiKey={apiKey} libraries={['places', 'marker']} language="en" region="PH">
      <BulanPlacesLoader apiKey={apiKey} resolvingKey={resolvingKey}>
        {children}
      </BulanPlacesLoader>
    </APIProvider>
  );
}

export function useBulanMapContext() {
  return useContext(BulanMapContext);
}
