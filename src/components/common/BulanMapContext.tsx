import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';

export interface LatLngLiteral {
  lat: number;
  lng: number;
}

export interface LatLngBoundsLiteral {
  north: number;
  south: number;
  east: number;
  west: number;
}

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
  position: LatLngLiteral;
  queries: string[];
}

export interface BulanPlaceMarker {
  id: string;
  directoryId?: string;
  name: string;
  badge: string;
  address: string;
  category: BulanPlaceCategory;
  position: LatLngLiteral;
}

export interface BulanSearchSuggestion {
  id: string;
  mainText: string;
  secondaryText: string;
  position: LatLngLiteral;
  marker?: BulanPlaceMarker;
}

interface BulanMapContextValue {
  bulanCenter: LatLngLiteral;
  resolvedMarkers: BulanPlaceMarker[];
  locatingId: string | null;
  placesError: string | null;
  locateDirectoryItem: (item: BulanDirectoryItem) => Promise<BulanPlaceMarker | null>;
  locateTextQuery: (query: string, label?: string) => Promise<BulanPlaceMarker | null>;
  searchBulanSuggestions: (query: string) => Promise<BulanSearchSuggestion[]>;
  clearPlacesError: () => void;
}

export const BULAN_FALLBACK_CENTER: LatLngLiteral = {
  lat: 12.6697,
  lng: 123.8764,
};

export const BULAN_MAP_BOUNDS: LatLngBoundsLiteral = {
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
    subtitle: 'Poblacion Zone 1 (Ilawod), Bulan',
    category: 'zone',
    position: { lat: 12.6695, lng: 123.8732 },
    queries: ['Zone 1, Bulan, Sorsogon', 'Barangay Zone I Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-2',
    name: 'Zone 2',
    badge: 'Z2',
    subtitle: 'Poblacion Zone 2 (Sabang), Bulan',
    category: 'zone',
    position: { lat: 12.6718, lng: 123.8726 },
    queries: ['Zone 2, Bulan, Sorsogon', 'Barangay Zone II Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-3',
    name: 'Zone 3',
    badge: 'Z3',
    subtitle: 'Poblacion Zone 3 (Central), Bulan',
    category: 'zone',
    position: { lat: 12.6708, lng: 123.8768 },
    queries: ['Zone 3, Bulan, Sorsogon', 'Barangay Zone III Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-4',
    name: 'Zone 4',
    badge: 'Z4',
    subtitle: 'Poblacion Zone 4 (CBD), Bulan',
    category: 'zone',
    position: { lat: 12.6715, lng: 123.8755 },
    queries: ['Zone 4, Bulan, Sorsogon', 'Barangay Zone IV Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-5',
    name: 'Zone 5',
    badge: 'Z5',
    subtitle: 'Poblacion Zone 5 (Canipaan), Bulan',
    category: 'zone',
    position: { lat: 12.6730, lng: 123.8778 },
    queries: ['Zone 5, Bulan, Sorsogon', 'Barangay Zone V Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-6',
    name: 'Zone 6',
    badge: 'Z6',
    subtitle: 'Poblacion Zone 6 (Baybay), Bulan',
    category: 'zone',
    position: { lat: 12.6682, lng: 123.8720 },
    queries: ['Zone 6, Bulan, Sorsogon', 'Barangay Zone VI Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-7',
    name: 'Zone 7',
    badge: 'Z7',
    subtitle: 'Poblacion Zone 7 (Iraya), Bulan',
    category: 'zone',
    position: { lat: 12.6675, lng: 123.8805 },
    queries: ['Zone 7, Bulan, Sorsogon', 'Barangay Zone VII Poblacion, Bulan, Sorsogon'],
  },
  {
    id: 'zone-8',
    name: 'Zone 8',
    badge: 'Z8',
    subtitle: 'Poblacion Zone 8 (Loyo), Bulan',
    category: 'zone',
    position: { lat: 12.6650, lng: 123.8825 },
    queries: ['Zone 8, Bulan, Sorsogon', 'Barangay Zone VIII Poblacion, Bulan, Sorsogon'],
  },

  // Barangays & Subdivisions
  {
    id: 'brgy-managanaga',
    name: 'Managa-naga',
    badge: 'MN',
    subtitle: 'Barangay Managa-naga, Bulan',
    category: 'barangay',
    position: { lat: 12.6598, lng: 123.8915 },
    queries: ['Managanaga, Bulan, Sorsogon', 'Barangay Managa-naga, Bulan, Sorsogon'],
  },
  {
    id: 'brgy-obrero',
    name: 'Obrero',
    badge: 'OB',
    subtitle: 'Barangay Obrero, Bulan',
    category: 'barangay',
    position: { lat: 12.6768, lng: 123.8762 },
    queries: ['Barangay Obrero, Bulan, Sorsogon', 'Obrero, Bulan, Sorsogon'],
  },
  {
    id: 'brgy-libertad',
    name: 'Libertad',
    badge: 'LB',
    subtitle: 'Barangay Libertad, Bulan',
    category: 'barangay',
    position: { lat: 12.6660, lng: 123.8765 },
    queries: ['Barangay Libertad, Bulan, Sorsogon', 'Libertad, Bulan, Sorsogon'],
  },
  {
    id: 'brgy-san-vicente',
    name: 'San Vicente',
    badge: 'SV',
    subtitle: 'Barangay San Vicente, Bulan',
    category: 'barangay',
    position: { lat: 12.6752, lng: 123.8805 },
    queries: ['Barangay San Vicente, Bulan, Sorsogon', 'San Vicente, Bulan, Sorsogon'],
  },
  {
    id: 'brgy-immaculate',
    name: 'Immaculate',
    badge: 'IM',
    subtitle: 'Immaculate Conception, Bulan',
    category: 'barangay',
    position: { lat: 12.6712, lng: 123.8748 },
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
    position: { lat: 12.6815, lng: 123.8865 },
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
    subtitle: 'Zone 8 Campus Gate, Bulan',
    category: 'campus',
    position: { lat: 12.6636, lng: 123.8834 },
    queries: ['Sorsogon State University Bulan Campus, Bulan, Sorsogon'],
  },
  {
    id: 'term-transco',
    name: 'Bulan Transco Terminal',
    badge: 'TT',
    subtitle: 'Transport Terminal, Bulan',
    category: 'terminal',
    position: { lat: 12.6732, lng: 123.8746 },
    queries: ['Bulan Transco Terminal, Bulan, Sorsogon'],
  },
  {
    id: 'term-market',
    name: 'Bulan Public Market',
    badge: 'PM',
    subtitle: 'Public Market Terminal, Bulan',
    category: 'terminal',
    position: { lat: 12.6725, lng: 123.8738 },
    queries: ['Bulan Public Market, Bulan, Sorsogon'],
  },

  // Town Landmarks
  {
    id: 'lm-lcc',
    name: 'LCC Supermarket',
    badge: 'LC',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    position: { lat: 12.6719, lng: 123.8754 },
    queries: ['LCC Supermarket Bulan, Sorsogon'],
  },
  {
    id: 'lm-jollibee',
    name: 'Jollibee',
    badge: 'JB',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    position: { lat: 12.6716, lng: 123.8750 },
    queries: ['Jollibee Bulan, Sorsogon'],
  },
  {
    id: 'lm-jeaness',
    name: 'Jeaness',
    badge: 'JN',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    position: { lat: 12.6717, lng: 123.8758 },
    queries: ['Jeaness Bulan, Sorsogon'],
  },
  {
    id: 'lm-pnb',
    name: 'PNB',
    badge: 'PN',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    position: { lat: 12.6713, lng: 123.8756 },
    queries: ['PNB Bulan, Sorsogon'],
  },
  {
    id: 'lm-bdo',
    name: 'BDO',
    badge: 'BD',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    position: { lat: 12.6721, lng: 123.8751 },
    queries: ['BDO Bulan, Sorsogon'],
  },
  {
    id: 'lm-church',
    name: 'Bulan Church',
    badge: 'BC',
    subtitle: 'Immaculate Conception Parish',
    category: 'landmark',
    position: { lat: 12.6711, lng: 123.8746 },
    queries: ['Immaculate Conception Parish Church Bulan, Sorsogon'],
  },
  {
    id: 'lm-freedom-park',
    name: 'Freedom Park',
    badge: 'FP',
    subtitle: 'Town Plaza',
    category: 'landmark',
    position: { lat: 12.6714, lng: 123.8752 },
    queries: ['Freedom Park Bulan, Sorsogon'],
  },
  {
    id: 'lm-karls',
    name: 'Karls',
    badge: 'KL',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    position: { lat: 12.6720, lng: 123.8745 },
    queries: ['Karls Bulan, Sorsogon'],
  },
  {
    id: 'lm-osave',
    name: 'OSave',
    badge: 'OS',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    position: { lat: 12.6705, lng: 123.8765 },
    queries: ['OSave Bulan, Sorsogon'],
  },
  {
    id: 'lm-boulevard',
    name: 'Bulan Boulevard',
    badge: 'BB',
    subtitle: 'Coastal Promenade',
    category: 'landmark',
    position: { lat: 12.6698, lng: 123.8712 },
    queries: ['Bulan Boulevard, Bulan, Sorsogon'],
  },
  {
    id: 'lm-lbc',
    name: 'LBC',
    badge: 'LC2',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    position: { lat: 12.6710, lng: 123.8759 },
    queries: ['LBC Bulan, Sorsogon'],
  },
  {
    id: 'lm-southstar',
    name: 'South Star Drug',
    badge: 'SS',
    subtitle: 'Town Center Landmark',
    category: 'landmark',
    position: { lat: 12.6715, lng: 123.8749 },
    queries: ['Southstar Drug Bulan, Sorsogon'],
  },
];

function directoryToMarker(item: BulanDirectoryItem): BulanPlaceMarker {
  return {
    id: `dir-${item.id}`,
    directoryId: item.id,
    name: item.name,
    badge: item.badge,
    address: `${item.subtitle}, Sorsogon`,
    category: item.category,
    position: item.position,
  };
}

export function isNearBulan(
  pos: LatLngLiteral,
  center: LatLngLiteral = BULAN_FALLBACK_CENTER,
): boolean {
  return (
    Math.abs(pos.lat - center.lat) <= 0.12 &&
    Math.abs(pos.lng - center.lng) <= 0.12
  );
}

function matchDirectoryEntry(rawText: string): BulanDirectoryItem | undefined {
  const normalized = rawText.trim().toLowerCase();
  if (!normalized) return undefined;

  const exact = BULAN_DIRECTORY.find(
    (d) =>
      normalized === d.name.toLowerCase() ||
      normalized.includes(d.name.toLowerCase()) ||
      d.name.toLowerCase().includes(normalized),
  );
  if (exact) return exact;

  if (normalized.includes('sorsu') || normalized.includes('cict') || normalized.includes('fabrica')) {
    return BULAN_DIRECTORY.find((d) => d.id === 'campus-sorsu');
  }
  if (normalized.includes('transco')) {
    return BULAN_DIRECTORY.find((d) => d.id === 'term-transco');
  }
  if (normalized.includes('public market') || normalized.includes('market')) {
    return BULAN_DIRECTORY.find((d) => d.id === 'term-market');
  }
  return undefined;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

async function queryNominatimBulan(query: string, limit = 5): Promise<NominatimResult[]> {
  try {
    const params = new URLSearchParams({
      q: query.toLowerCase().includes('bulan') ? query : `${query}, Bulan, Sorsogon`,
      format: 'jsonv2',
      limit: String(limit),
      countrycodes: 'ph',
      bounded: '1',
      viewbox: `${BULAN_MAP_BOUNDS.west},${BULAN_MAP_BOUNDS.north},${BULAN_MAP_BOUNDS.east},${BULAN_MAP_BOUNDS.south}`,
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as NominatimResult[];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

const BulanMapContext = createContext<BulanMapContextValue>({
  bulanCenter: BULAN_FALLBACK_CENTER,
  resolvedMarkers: BULAN_DIRECTORY.map(directoryToMarker),
  locatingId: null,
  placesError: null,
  locateDirectoryItem: async () => null,
  locateTextQuery: async () => null,
  searchBulanSuggestions: async () => [],
  clearPlacesError: () => undefined,
});

export function BulanMapProvider({ children }: { children: ReactNode }) {
  const initialMarkers = useMemo(() => BULAN_DIRECTORY.map(directoryToMarker), []);
  const [resolvedMarkers, setResolvedMarkers] = useState<BulanPlaceMarker[]>(initialMarkers);
  const [locatingId, setLocatingId] = useState<string | null>(null);
  const [placesError, setPlacesError] = useState<string | null>(null);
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

  const locateDirectoryItem = useCallback(
    async (item: BulanDirectoryItem): Promise<BulanPlaceMarker | null> => {
      setPlacesError(null);
      const existing = resolvedMarkers.find((m) => m.directoryId === item.id);
      if (existing) return existing;
      const marker = directoryToMarker(item);
      upsertMarker(marker);
      return marker;
    },
    [resolvedMarkers, upsertMarker],
  );

  const locateTextQuery = useCallback(
    async (query: string, label?: string): Promise<BulanPlaceMarker | null> => {
      const cleanTarget = query.split('->')[0].trim();
      const cacheKey = cleanTarget.toLowerCase();
      if (!cacheKey) return null;

      const matchedDir = matchDirectoryEntry(cleanTarget);
      if (matchedDir) {
        const baseMarker = directoryToMarker(matchedDir);
        if (label && label !== baseMarker.name) {
          return { ...baseMarker, name: label };
        }
        return locateDirectoryItem(matchedDir);
      }

      const cached = queryCacheRef.current[cacheKey];
      if (cached) return cached;

      setLocatingId(`query:${cacheKey}`);
      setPlacesError(null);

      try {
        const results = await queryNominatimBulan(cleanTarget, 1);
        const first = results[0];
        if (first) {
          const pos = { lat: Number(first.lat), lng: Number(first.lon) };
          if (Number.isFinite(pos.lat) && Number.isFinite(pos.lng) && isNearBulan(pos)) {
            const marker: BulanPlaceMarker = {
              id: `osm-${first.place_id}`,
              name: label || cleanTarget,
              badge: '•',
              address: first.display_name || `${cleanTarget}, Bulan, Sorsogon`,
              category: 'search',
              position: pos,
            };
            queryCacheRef.current[cacheKey] = marker;
            upsertMarker(marker);
            return marker;
          }
        }

        const fallbackMarker: BulanPlaceMarker = {
          id: `bulan-${cacheKey}`,
          name: label || cleanTarget,
          badge: '•',
          address: `${cleanTarget}, Bulan, Sorsogon`,
          category: 'search',
          position: BULAN_FALLBACK_CENTER,
        };
        queryCacheRef.current[cacheKey] = fallbackMarker;
        return fallbackMarker;
      } finally {
        setLocatingId(null);
      }
    },
    [locateDirectoryItem, upsertMarker],
  );

  const searchBulanSuggestions = useCallback(
    async (query: string): Promise<BulanSearchSuggestion[]> => {
      const trimmed = query.trim().toLowerCase();
      if (trimmed.length < 2) return [];

      const localMatches: BulanSearchSuggestion[] = BULAN_DIRECTORY.filter(
        (item) =>
          item.name.toLowerCase().includes(trimmed) ||
          item.subtitle.toLowerCase().includes(trimmed),
      )
        .slice(0, 5)
        .map((item) => {
          const marker = directoryToMarker(item);
          return {
            id: `local-${item.id}`,
            mainText: item.name,
            secondaryText: item.subtitle,
            position: item.position,
            marker,
          };
        });

      const osmResults = await queryNominatimBulan(query, 4);
      const osmSuggestions: BulanSearchSuggestion[] = osmResults
        .map<BulanSearchSuggestion | null>((r) => {
          const pos = { lat: Number(r.lat), lng: Number(r.lon) };
          if (!Number.isFinite(pos.lat) || !Number.isFinite(pos.lng) || !isNearBulan(pos)) {
            return null;
          }
          const parts = r.display_name.split(',');
          const mainText = (parts[0] || r.display_name).trim();
          const secondaryText = parts.slice(1).join(',').trim() || 'Bulan, Sorsogon';
          const marker: BulanPlaceMarker = {
            id: `osm-${r.place_id}`,
            name: mainText,
            badge: '•',
            address: r.display_name,
            category: 'search',
            position: pos,
          };
          return {
            id: `osm-${r.place_id}`,
            mainText,
            secondaryText,
            position: pos,
            marker,
          };
        })
        .filter((s): s is BulanSearchSuggestion => Boolean(s));

      const seenNames = new Set(localMatches.map((m) => m.mainText.toLowerCase()));
      const merged = [...localMatches];
      for (const s of osmSuggestions) {
        if (!seenNames.has(s.mainText.toLowerCase())) {
          merged.push(s);
          seenNames.add(s.mainText.toLowerCase());
        }
      }
      return merged.slice(0, 7);
    },
    [],
  );

  const clearPlacesError = useCallback(() => setPlacesError(null), []);

  return (
    <BulanMapContext.Provider
      value={{
        bulanCenter: BULAN_FALLBACK_CENTER,
        resolvedMarkers,
        locatingId,
        placesError,
        locateDirectoryItem,
        locateTextQuery,
        searchBulanSuggestions,
        clearPlacesError,
      }}
    >
      {children}
    </BulanMapContext.Provider>
  );
}

export function useBulanMapContext() {
  return useContext(BulanMapContext);
}
