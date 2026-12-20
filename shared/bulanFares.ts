export type BulanFareTier =
  | 'CAMPUS'
  | 'POBLACION_CORE'
  | 'POBLACION_EDGE'
  | 'TERMINAL'
  | 'BARANGAY';

export interface BulanTariffZone {
  id: string;
  name: string;
  district: string;
  tier: BulanFareTier;
  baseFare: number;
  aliases: string[];
}

export interface FareEstimateResult {
  fareAmount: number;
  pickupZone: string | null;
  destinationZone: string | null;
  ruleLabel: string;
  isMatched: boolean;
}

export interface TravelTimeEstimate {
  estimatedMinutes: number;
  remainingMinutes: number;
  elapsedMinutes: number;
  distanceKm: number;
  isArrivingSoon: boolean;
  beforeTripLabel: string;
  duringTripLabel: string;
  routeSummary: string;
}

export const BULAN_TARIFF_ZONES: readonly BulanTariffZone[] = [
  // Campus & Adjacent Zone 7 / Zone 8
  {
    id: 'sorsu-campus',
    name: 'SorSU Bulan Campus',
    district: 'Zone 8 (Loyo)',
    tier: 'CAMPUS',
    baseFare: 20,
    aliases: [
      'sorsu bulan main gate',
      'sorsu main gate',
      'sorsu bulan campus',
      'sorsogon state university',
      'cict building',
      'sorsu',
      'fabrica road',
      'fabrica',
    ],
  },
  {
    id: 'zone-8',
    name: 'Zone 8',
    district: 'Loyo / SorSU Campus',
    tier: 'CAMPUS',
    baseFare: 20,
    aliases: ['zone 8', 'zone viii', 'barangay zone viii', 'zone 8 boarding'],
  },
  {
    id: 'zone-7',
    name: 'Zone 7',
    district: 'Iraya',
    tier: 'CAMPUS',
    baseFare: 20,
    aliases: ['zone 7', 'zone vii', 'barangay zone vii'],
  },

  // Poblacion Core Zones 3, 4, 5 & Town Parish / Commercial Landmarks
  {
    id: 'zone-3',
    name: 'Zone 3',
    district: 'Central',
    tier: 'POBLACION_CORE',
    baseFare: 20,
    aliases: ['zone 3', 'zone iii', 'barangay zone iii'],
  },
  {
    id: 'zone-4',
    name: 'Zone 4',
    district: 'Central Business District',
    tier: 'POBLACION_CORE',
    baseFare: 20,
    aliases: ['zone 4', 'zone iv', 'barangay zone iv'],
  },
  {
    id: 'zone-5',
    name: 'Zone 5',
    district: 'Canipaan',
    tier: 'POBLACION_CORE',
    baseFare: 20,
    aliases: ['zone 5', 'zone v', 'barangay zone v'],
  },
  {
    id: 'immaculate',
    name: 'Immaculate',
    district: 'Poblacion Parish Center',
    tier: 'POBLACION_CORE',
    baseFare: 20,
    aliases: ['immaculate conception', 'immaculate'],
  },
  {
    id: 'poblacion-landmarks',
    name: 'Poblacion Town Center',
    district: 'Central Bulan',
    tier: 'POBLACION_CORE',
    baseFare: 20,
    aliases: [
      'lcc supermarket',
      'lcc',
      'jollibee',
      'jeaness',
      'pnb',
      'bdo',
      'bulan church',
      'freedom park',
      'karls',
      'osave',
      'lbc',
      'south star drug',
      'southstar drug',
    ],
  },

  // Poblacion Edge Zones 1, 2, 6 (across town / coastal side from SorSU)
  {
    id: 'zone-1',
    name: 'Zone 1',
    district: 'Ilawod',
    tier: 'POBLACION_EDGE',
    baseFare: 25,
    aliases: ['zone 1', 'zone i', 'barangay zone i'],
  },
  {
    id: 'zone-2',
    name: 'Zone 2',
    district: 'Sabang',
    tier: 'POBLACION_EDGE',
    baseFare: 25,
    aliases: ['zone 2', 'zone ii', 'barangay zone ii'],
  },
  {
    id: 'zone-6',
    name: 'Zone 6',
    district: 'Baybay',
    tier: 'POBLACION_EDGE',
    baseFare: 25,
    aliases: ['zone 6', 'zone vi', 'barangay zone vi'],
  },

  // Terminals & Town Commercial Hubs
  {
    id: 'public-market',
    name: 'Bulan Public Market',
    district: 'Town Terminal',
    tier: 'TERMINAL',
    baseFare: 25,
    aliases: [
      'bulan public market terminal',
      'bulan public market',
      'public market',
      'bulan transco terminal',
      'transco terminal',
      'transco',
      'bulan boulevard',
    ],
  },

  // Barangays & Subdivisions (ordered by Bulan road distance from SorSU / Poblacion)
  {
    id: 'libertad',
    name: 'Libertad',
    district: 'Calle Putol (~1.5 km)',
    tier: 'BARANGAY',
    baseFare: 25,
    aliases: ['libertad', 'libertand'],
  },
  {
    id: 'san-vicente',
    name: 'San Vicente',
    district: 'Brgy. San Vicente (~2 km)',
    tier: 'BARANGAY',
    baseFare: 25,
    aliases: ['san vicente'],
  },
  {
    id: 'sabang',
    name: 'Sabang',
    district: 'Brgy. Sabang (~2 km)',
    tier: 'BARANGAY',
    baseFare: 25,
    aliases: ['sabang'],
  },
  {
    id: 'obrero',
    name: 'Obrero',
    district: 'Brgy. Obrero (~2.5 km)',
    tier: 'BARANGAY',
    baseFare: 30,
    aliases: ['obrero'],
  },
  {
    id: 'aquino',
    name: 'Aquino',
    district: 'Brgy. Aquino (~2.5 km)',
    tier: 'BARANGAY',
    baseFare: 30,
    aliases: ['aquino'],
  },
  {
    id: 'somagongsong',
    name: 'Somagongsong',
    district: 'Brgy. Somagongsong (~2.5 km)',
    tier: 'BARANGAY',
    baseFare: 30,
    aliases: ['somagongsong'],
  },
  {
    id: 'polot',
    name: 'Polot',
    district: 'Brgy. Polot (~3 km)',
    tier: 'BARANGAY',
    baseFare: 30,
    aliases: ['polot'],
  },
  {
    id: 'managanaga',
    name: 'Managa-naga',
    district: 'Brgy. Managa-naga (~3.5 km)',
    tier: 'BARANGAY',
    baseFare: 35,
    aliases: ['managa-naga', 'managanaga', 'managa naga'],
  },
  {
    id: 'namo',
    name: 'Namo',
    district: 'Brgy. Namo (~3.5 km)',
    tier: 'BARANGAY',
    baseFare: 35,
    aliases: ['namo'],
  },
  {
    id: 'san-isidro',
    name: 'San Isidro',
    district: 'Brgy. San Isidro (~3.5 km)',
    tier: 'BARANGAY',
    baseFare: 35,
    aliases: ['san isidro'],
  },
  {
    id: 'pawa',
    name: 'Pawa',
    district: 'Brgy. Pawa (~3.5 km)',
    tier: 'BARANGAY',
    baseFare: 35,
    aliases: ['pawa'],
  },
  {
    id: 'villa-las-palmas',
    name: 'Villa Las Palmas',
    district: 'Brgy. Sta. Remedios (~4.5 km)',
    tier: 'BARANGAY',
    baseFare: 40,
    aliases: ['villa las palmas', 'villa laspalmas', 'las palmas'],
  },
  {
    id: 'santa-remedios',
    name: 'Santa Remedios',
    district: 'Brgy. Sta. Remedios (~4.5 km)',
    tier: 'BARANGAY',
    baseFare: 40,
    aliases: ['santa remedios', 'sta. remedios', 'sta remedios'],
  },
  {
    id: 'gate',
    name: 'Gate',
    district: 'Brgy. Gate (~4 km)',
    tier: 'BARANGAY',
    baseFare: 40,
    aliases: ['barangay gate'],
  },
  {
    id: 'sagrada',
    name: 'Sagrada',
    district: 'Brgy. Sagrada (~4 km)',
    tier: 'BARANGAY',
    baseFare: 40,
    aliases: ['sagrada'],
  },
  {
    id: 'san-juan',
    name: 'San Juan',
    district: 'Brgy. San Juan (~4 km)',
    tier: 'BARANGAY',
    baseFare: 40,
    aliases: ['san juan bag-o', 'san juan daan', 'san juan'],
  },
  {
    id: 'beguin',
    name: 'Beguin',
    district: 'Brgy. Beguin (~4.5 km)',
    tier: 'BARANGAY',
    baseFare: 40,
    aliases: ['beguin'],
  },
  {
    id: 'calomagon',
    name: 'Calomagon',
    district: 'Brgy. Calomagon (~5 km)',
    tier: 'BARANGAY',
    baseFare: 45,
    aliases: ['calomagon'],
  },
  {
    id: 'san-francisco',
    name: 'San Francisco',
    district: 'Brgy. San Francisco (~5 km)',
    tier: 'BARANGAY',
    baseFare: 45,
    aliases: ['san francisco'],
  },
  {
    id: 'marinab',
    name: 'Marinab',
    district: 'Brgy. Marinab (~5 km)',
    tier: 'BARANGAY',
    baseFare: 45,
    aliases: ['marinab'],
  },
  {
    id: 'bonga',
    name: 'Bonga',
    district: 'Brgy. Bonga (~6 km)',
    tier: 'BARANGAY',
    baseFare: 50,
    aliases: ['bonga'],
  },
  {
    id: 'butag',
    name: 'Butag',
    district: 'Brgy. Butag (~8 km)',
    tier: 'BARANGAY',
    baseFare: 60,
    aliases: ['butag'],
  },
];

// Complete per-zone and per-barangay tariff guide shown in the booking fare matrix
export const FEATURED_BARANGAY_TARIFFS: ReadonlyArray<{
  zone: string;
  fare: number;
  note: string;
}> = [
  { zone: 'Zone 1', fare: 25, note: 'Ilawod ↔ SorSU Campus (₱20 within town)' },
  { zone: 'Zone 2', fare: 25, note: 'Sabang ↔ SorSU Campus (₱20 within town)' },
  { zone: 'Zone 3', fare: 20, note: 'Central Poblacion ↔ Campus / Town' },
  { zone: 'Zone 4', fare: 20, note: 'Central Business District ↔ Campus / Town' },
  { zone: 'Zone 5', fare: 20, note: 'Canipaan ↔ Campus / Town' },
  { zone: 'Zone 6', fare: 25, note: 'Baybay ↔ SorSU Campus (₱20 within town)' },
  { zone: 'Zone 7', fare: 20, note: 'Iraya ↔ SorSU Campus / Poblacion' },
  { zone: 'Zone 8', fare: 20, note: 'Loyo / SorSU Bulan Campus vicinity' },
  { zone: 'Immaculate', fare: 20, note: 'Poblacion Parish Center ↔ Campus / Town' },
  { zone: 'Bulan Transco Terminal', fare: 25, note: 'SorSU Campus ↔ Town Terminal' },
  { zone: 'Libertad', fare: 25, note: 'Calle Putol ↔ SorSU Campus (₱20 to town)' },
  { zone: 'San Vicente', fare: 25, note: 'Brgy. San Vicente ↔ Campus / Town' },
  { zone: 'Obrero', fare: 30, note: 'Brgy. Obrero ↔ SorSU Campus / Town' },
  { zone: 'Managa-naga', fare: 35, note: 'Brgy. Managa-naga ↔ SorSU Campus / Town' },
  { zone: 'Villa Las Palmas', fare: 40, note: 'Brgy. Sta. Remedios ↔ SorSU Campus / Town' },
];

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function matchBulanTariffZone(locationText: string): BulanTariffZone | null {
  const normalized = locationText.trim().toLowerCase();
  if (!normalized) return null;

  let bestZone: BulanTariffZone | null = null;
  let bestAliasLen = 0;

  for (const zone of BULAN_TARIFF_ZONES) {
    for (const alias of zone.aliases) {
      const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(alias)}([^a-z0-9]|$)`, 'i');
      if (pattern.test(normalized) && alias.length > bestAliasLen) {
        bestZone = zone;
        bestAliasLen = alias.length;
      }
    }
  }

  return bestZone;
}

export function getBarangayPresetFare(locationName: string): number {
  const zone = matchBulanTariffZone(locationName);
  return zone ? zone.baseFare : 20;
}

export function estimateBulanFare(
  pickupPoint: string,
  destination: string,
): FareEstimateResult {
  const pickupZone = matchBulanTariffZone(pickupPoint);
  const destinationZone = matchBulanTariffZone(destination);

  if (pickupZone && destinationZone) {
    if (pickupZone.id === destinationZone.id) {
      return {
        fareAmount: 20,
        pickupZone: pickupZone.name,
        destinationZone: destinationZone.name,
        ruleLabel: `Within ${pickupZone.name} (₱20 base fare)`,
        isMatched: true,
      };
    }

    // Both outer barangays: combine distance beyond the ₱20 base
    if (pickupZone.tier === 'BARANGAY' && destinationZone.tier === 'BARANGAY') {
      const combined = Math.min(120, pickupZone.baseFare + destinationZone.baseFare - 20);
      return {
        fareAmount: combined,
        pickupZone: pickupZone.name,
        destinationZone: destinationZone.name,
        ruleLabel: `${pickupZone.name} ↔ ${destinationZone.name} cross-barangay rate`,
        isMatched: true,
      };
    }

    // Outer barangay <-> Campus / Poblacion / Terminal
    if (pickupZone.tier === 'BARANGAY' || destinationZone.tier === 'BARANGAY') {
      const barangay = pickupZone.tier === 'BARANGAY' ? pickupZone : destinationZone;
      const other = pickupZone.tier === 'BARANGAY' ? destinationZone : pickupZone;

      // Nearby Libertad (Calle Putol) into Poblacion Core / Market is ₱20, to Campus is ₱25
      if (
        barangay.id === 'libertad' &&
        (other.tier === 'POBLACION_CORE' || other.tier === 'POBLACION_EDGE' || other.tier === 'TERMINAL')
      ) {
        return {
          fareAmount: 20,
          pickupZone: pickupZone.name,
          destinationZone: destinationZone.name,
          ruleLabel: `${barangay.name} ↔ ${other.name} town-edge rate`,
          isMatched: true,
        };
      }

      return {
        fareAmount: barangay.baseFare,
        pickupZone: pickupZone.name,
        destinationZone: destinationZone.name,
        ruleLabel: `${barangay.name} ↔ ${other.name} barangay tariff`,
        isMatched: true,
      };
    }

    // Poblacion Edge (Zone 1 Ilawod, Zone 2 Sabang, Zone 6 Baybay) <-> Campus / Terminal
    if (pickupZone.tier === 'POBLACION_EDGE' || destinationZone.tier === 'POBLACION_EDGE') {
      const edge = pickupZone.tier === 'POBLACION_EDGE' ? pickupZone : destinationZone;
      const other = pickupZone.tier === 'POBLACION_EDGE' ? destinationZone : pickupZone;
      const fare = other.tier === 'CAMPUS' ? 25 : 20;
      return {
        fareAmount: fare,
        pickupZone: pickupZone.name,
        destinationZone: destinationZone.name,
        ruleLabel: `${edge.name} (${edge.district}) ↔ ${other.name} rate`,
        isMatched: true,
      };
    }

    // Campus <-> Market / Transco Terminal
    if (
      (pickupZone.tier === 'CAMPUS' && destinationZone.tier === 'TERMINAL') ||
      (pickupZone.tier === 'TERMINAL' && destinationZone.tier === 'CAMPUS')
    ) {
      return {
        fareAmount: 25,
        pickupZone: pickupZone.name,
        destinationZone: destinationZone.name,
        ruleLabel: `${pickupZone.name} ↔ ${destinationZone.name} terminal rate`,
        isMatched: true,
      };
    }

    // Standard Poblacion Core / Campus town ride
    return {
      fareAmount: 20,
      pickupZone: pickupZone.name,
      destinationZone: destinationZone.name,
      ruleLabel: `${pickupZone.name} ↔ ${destinationZone.name} town/campus rate`,
      isMatched: true,
    };
  }

  const singleMatch = pickupZone || destinationZone;
  if (singleMatch) {
    return {
      fareAmount: singleMatch.baseFare,
      pickupZone: pickupZone?.name ?? null,
      destinationZone: destinationZone?.name ?? null,
      ruleLabel: `${singleMatch.name} (${singleMatch.district}) base rate`,
      isMatched: true,
    };
  }

  return {
    fareAmount: 20,
    pickupZone: null,
    destinationZone: null,
    ruleLabel: 'Standard Bulan minimum tricycle fare',
    isMatched: false,
  };
}

export const ZONE_DISTANCE_KM: Record<string, number> = {
  'sorsu-campus': 0.8,
  'zone-8': 0.9,
  'zone-7': 1.1,
  'zone-3': 1.5,
  'zone-4': 1.6,
  'zone-5': 1.6,
  immaculate: 1.6,
  'poblacion-landmarks': 1.6,
  'zone-1': 2.1,
  'zone-2': 2.1,
  'zone-6': 2.1,
  'public-market': 2.2,
  libertad: 1.6,
  'san-vicente': 2.0,
  sabang: 2.0,
  obrero: 2.6,
  aquino: 2.6,
  somagongsong: 2.6,
  polot: 3.0,
  managanaga: 3.6,
  namo: 3.6,
  'san-isidro': 3.6,
  pawa: 3.6,
  'villa-las-palmas': 4.6,
  'santa-remedios': 4.6,
  gate: 4.1,
  sagrada: 4.1,
  'san-juan': 4.1,
  beguin: 4.6,
  calomagon: 5.2,
  'san-francisco': 5.2,
  marinab: 5.2,
  bonga: 6.2,
  butag: 8.0,
};

export interface CampusFareMatrixRow {
  id: string;
  name: string;
  district: string;
  tier: BulanFareTier;
  tierLabel: string;
  campusFare: number;
  townCoreFare: number;
  distanceKm: number;
  estimatedMinutes: number;
}

const TIER_LABELS: Record<BulanFareTier, string> = {
  CAMPUS: 'Campus Vicinity',
  POBLACION_CORE: 'Poblacion Core',
  POBLACION_EDGE: 'Poblacion Edge',
  TERMINAL: 'Town Terminal',
  BARANGAY: 'Town Barangay',
};

export function getCampusFareMatrixRows(): CampusFareMatrixRow[] {
  return BULAN_TARIFF_ZONES.map((zone) => {
    const campusEstimate = estimateBulanFare('SorSU Bulan Campus', zone.name);
    const townEstimate = estimateBulanFare('Zone 4', zone.name);
    const travel = estimateBulanTravelTime('SorSU Bulan Campus', zone.name);
    return {
      id: zone.id,
      name: zone.name,
      district: zone.district,
      tier: zone.tier,
      tierLabel: TIER_LABELS[zone.tier],
      campusFare: campusEstimate.fareAmount,
      townCoreFare: townEstimate.fareAmount,
      distanceKm: travel.distanceKm,
      estimatedMinutes: travel.estimatedMinutes,
    };
  });
}

function estimateRouteDistanceKm(pickupPoint: string, destination: string): number {
  const pickupZone = matchBulanTariffZone(pickupPoint);
  const destinationZone = matchBulanTariffZone(destination);

  if (pickupZone && destinationZone) {
    if (pickupZone.id === destinationZone.id) {
      return 0.9;
    }
    if (pickupZone.tier === 'CAMPUS' && destinationZone.tier === 'CAMPUS') {
      return 1.1;
    }
    if (pickupZone.tier === 'POBLACION_CORE' && destinationZone.tier === 'POBLACION_CORE') {
      return 1.0;
    }
    if (
      (pickupZone.tier === 'CAMPUS' && destinationZone.tier === 'POBLACION_CORE') ||
      (pickupZone.tier === 'POBLACION_CORE' && destinationZone.tier === 'CAMPUS')
    ) {
      return 1.6;
    }
    if (
      (pickupZone.tier === 'CAMPUS' &&
        (destinationZone.tier === 'POBLACION_EDGE' || destinationZone.tier === 'TERMINAL')) ||
      (destinationZone.tier === 'CAMPUS' &&
        (pickupZone.tier === 'POBLACION_EDGE' || pickupZone.tier === 'TERMINAL'))
    ) {
      return 2.2;
    }
    if (
      pickupZone.tier !== 'BARANGAY' &&
      destinationZone.tier !== 'BARANGAY'
    ) {
      return 1.4;
    }
    if (pickupZone.tier === 'BARANGAY' && destinationZone.tier === 'BARANGAY') {
      const kmA = ZONE_DISTANCE_KM[pickupZone.id] ?? 3.0;
      const kmB = ZONE_DISTANCE_KM[destinationZone.id] ?? 3.0;
      return Number(Math.min(12, Math.max(2.0, (kmA + kmB) * 0.72)).toFixed(1));
    }
    const barangay = pickupZone.tier === 'BARANGAY' ? pickupZone : destinationZone;
    const other = pickupZone.tier === 'BARANGAY' ? destinationZone : pickupZone;
    const baseKm = ZONE_DISTANCE_KM[barangay.id] ?? 3.0;
    const extra = other.tier === 'POBLACION_EDGE' || other.tier === 'TERMINAL' ? 0.5 : 0.1;
    return Number((baseKm + extra).toFixed(1));
  }

  const single = pickupZone || destinationZone;
  if (single) {
    return Number(Math.max(1.4, (ZONE_DISTANCE_KM[single.id] ?? 2.0) * 0.85).toFixed(1));
  }

  return 1.8;
}

export function estimateBulanTravelTime(
  pickupPoint: string,
  destination: string,
  options?: {
    status?: string;
    startedAt?: string | null;
    actualSpeedKmh?: number | null;
    averageSpeedKmh?: number | null;
    nowMs?: number;
  },
): TravelTimeEstimate {
  const distanceKm = estimateRouteDistanceKm(pickupPoint, destination);
  const baseMinutes = Math.max(3, Math.round((distanceKm / 22) * 60 + 1.5));

  const liveSpeed =
    typeof options?.actualSpeedKmh === 'number' && options.actualSpeedKmh >= 8
      ? options.actualSpeedKmh
      : typeof options?.averageSpeedKmh === 'number' && options.averageSpeedKmh >= 8
      ? options.averageSpeedKmh
      : null;

  const adjustedTotalMinutes =
    options?.status === 'IN_PROGRESS' && liveSpeed !== null
      ? Math.max(
          2,
          Math.round(baseMinutes * Math.min(1.6, Math.max(0.65, 22 / liveSpeed))),
        )
      : baseMinutes;

  let elapsedMinutes = 0;
  if (options?.status === 'IN_PROGRESS' && options?.startedAt) {
    const startedMs = new Date(options.startedAt).getTime();
    if (!Number.isNaN(startedMs)) {
      const refNow = options.nowMs ?? Date.now();
      elapsedMinutes = Math.max(0, Math.floor((refNow - startedMs) / 60_000));
    }
  }

  const isInProgress = options?.status === 'IN_PROGRESS';
  const remainingMinutes = isInProgress
    ? Math.max(1, adjustedTotalMinutes - elapsedMinutes)
    : adjustedTotalMinutes;
  const isArrivingSoon = isInProgress && elapsedMinutes >= adjustedTotalMinutes - 1;

  return {
    estimatedMinutes: adjustedTotalMinutes,
    remainingMinutes,
    elapsedMinutes,
    distanceKm,
    isArrivingSoon,
    beforeTripLabel: `Est. ${adjustedTotalMinutes} min`,
    duringTripLabel: isArrivingSoon
      ? '~1 min left (arriving soon)'
      : `~${remainingMinutes} min left`,
    routeSummary: `~${distanceKm.toFixed(1)} km · Bulan tricycle pace`,
  };
}
