import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  CalendarPlus,
  Clock,
  MapPin,
  Search,
  Table2,
} from 'lucide-react';
import {
  BULAN_TARIFF_ZONES,
  estimateBulanFare,
  estimateBulanTravelTime,
  getCampusFareMatrixRows,
  type BulanFareTier,
  type CampusFareMatrixRow,
} from '../../../shared/bulanFares';

export interface CalculatorBookingPrefill {
  pickupPoint: string;
  destination: string;
  fareAmount: number;
  notes?: string;
}

interface FareMatrixCalculatorProps {
  defaultPickup?: string;
  onBookRoute: (prefill: CalculatorBookingPrefill) => void;
}

type CalculatorDirection = 'TO_CAMPUS' | 'FROM_CAMPUS' | 'CUSTOM';
type MatrixFilter = 'ALL' | 'CAMPUS_ZONES' | 'POBLACION_TERMINALS' | 'BARANGAY';
type MatrixSort = 'FARE_ASC' | 'NAME_ASC';

const CAMPUS_STOP_LABEL = 'SorSU Bulan Main Gate';

const TIER_GROUP_OPTIONS: Array<{
  label: string;
  tiers: BulanFareTier[];
}> = [
  { label: 'SSU Bulan Campus & Adjacent Zones', tiers: ['CAMPUS'] },
  {
    label: 'Poblacion & Town Terminals',
    tiers: ['POBLACION_CORE', 'POBLACION_EDGE', 'TERMINAL'],
  },
  { label: 'Town Barangays', tiers: ['BARANGAY'] },
];

export function FareMatrixCalculator({
  defaultPickup,
  onBookRoute,
}: FareMatrixCalculatorProps) {
  const [direction, setDirection] = useState<CalculatorDirection>('TO_CAMPUS');
  const [pickupInput, setPickupInput] = useState(defaultPickup || 'Managa-naga');
  const [destinationInput, setDestinationInput] = useState(CAMPUS_STOP_LABEL);
  const [passengers, setPassengers] = useState(1);
  const [roundTrip, setRoundTrip] = useState(false);

  const [matrixSearch, setMatrixSearch] = useState('');
  const [matrixFilter, setMatrixFilter] = useState<MatrixFilter>('ALL');
  const [matrixSort, setMatrixSort] = useState<MatrixSort>('FARE_ASC');

  const matrixRows = useMemo(() => getCampusFareMatrixRows(), []);

  const effectivePickup =
    direction === 'FROM_CAMPUS' ? CAMPUS_STOP_LABEL : pickupInput;
  const effectiveDestination =
    direction === 'TO_CAMPUS' ? CAMPUS_STOP_LABEL : destinationInput;

  const fareEstimate = useMemo(
    () => estimateBulanFare(effectivePickup, effectiveDestination),
    [effectivePickup, effectiveDestination],
  );

  const travelEstimate = useMemo(
    () => estimateBulanTravelTime(effectivePickup, effectiveDestination),
    [effectivePickup, effectiveDestination],
  );

  const singleRideFare = fareEstimate.fareAmount;
  const tripMultiplier = (roundTrip ? 2 : 1) * passengers;
  const totalEstimatedFare = singleRideFare * tripMultiplier;
  const oneWayGroupFare = singleRideFare * passengers;

  const filteredMatrixRows = useMemo(() => {
    const q = matrixSearch.trim().toLowerCase();
    const list = matrixRows.filter((row) => {
      if (matrixFilter === 'CAMPUS_ZONES') {
        if (
          row.tier !== 'CAMPUS' &&
          row.tier !== 'POBLACION_CORE' &&
          row.tier !== 'POBLACION_EDGE'
        ) {
          return false;
        }
      } else if (matrixFilter === 'POBLACION_TERMINALS') {
        if (
          row.tier !== 'POBLACION_CORE' &&
          row.tier !== 'POBLACION_EDGE' &&
          row.tier !== 'TERMINAL'
        ) {
          return false;
        }
      } else if (matrixFilter === 'BARANGAY') {
        if (row.tier !== 'BARANGAY') return false;
      }

      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        row.district.toLowerCase().includes(q) ||
        row.tierLabel.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (matrixSort === 'NAME_ASC') {
        return a.name.localeCompare(b.name);
      }
      if (a.campusFare !== b.campusFare) {
        return a.campusFare - b.campusFare;
      }
      if (a.distanceKm !== b.distanceKm) {
        return a.distanceKm - b.distanceKm;
      }
      return a.name.localeCompare(b.name);
    });
  }, [matrixRows, matrixSearch, matrixFilter, matrixSort]);

  function handleSwitchDirection(nextDirection: CalculatorDirection) {
    setDirection(nextDirection);
    if (nextDirection === 'TO_CAMPUS') {
      if (pickupInput === CAMPUS_STOP_LABEL || pickupInput === 'SorSU Bulan Campus') {
        setPickupInput(
          destinationInput !== CAMPUS_STOP_LABEL ? destinationInput : 'Obrero',
        );
      }
      setDestinationInput(CAMPUS_STOP_LABEL);
    } else if (nextDirection === 'FROM_CAMPUS') {
      if (
        destinationInput === CAMPUS_STOP_LABEL ||
        destinationInput === 'SorSU Bulan Campus'
      ) {
        setDestinationInput(
          pickupInput !== CAMPUS_STOP_LABEL ? pickupInput : 'Managa-naga',
        );
      }
      setPickupInput(CAMPUS_STOP_LABEL);
    }
  }

  function handleSwapCustomLocations() {
    setDirection('CUSTOM');
    setPickupInput(effectiveDestination);
    setDestinationInput(effectivePickup);
  }

  function handleLoadMatrixRow(row: CampusFareMatrixRow) {
    if (direction === 'FROM_CAMPUS') {
      setPickupInput(CAMPUS_STOP_LABEL);
      setDestinationInput(row.name);
    } else {
      setDirection('TO_CAMPUS');
      setPickupInput(row.name);
      setDestinationInput(CAMPUS_STOP_LABEL);
    }
  }

  function handleBookCalculatedRoute(pickup: string, destination: string, fare: number) {
    const cleanPickup = pickup.trim() || CAMPUS_STOP_LABEL;
    const cleanDestination = destination.trim() || 'Bulan Public Market';
    onBookRoute({
      pickupPoint: cleanPickup,
      destination: cleanDestination,
      fareAmount: fare,
      notes:
        passengers > 1
          ? `${passengers} passengers${roundTrip ? ' (round-trip inquiry)' : ''}`
          : undefined,
    });
  }

  return (
    <div className="space-y-6">
      {/* Interactive Estimated Fare Calculator */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Calculator
                className="w-4 h-4 text-ssu-maroon-700 dark:text-rose-400 shrink-0"
                aria-hidden="true"
              />
              <span>Estimated Tricycle Fare Calculator</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Estimate your fare and travel time between SSU Bulan Campus and town
              zones or barangays before submitting a booking.
            </p>
          </div>

          <div
            className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg self-start lg:self-auto"
            role="group"
            aria-label="Calculator trip direction"
          >
            {(
              [
                { id: 'TO_CAMPUS', label: 'To SSU Campus' },
                { id: 'FROM_CAMPUS', label: 'From SSU Campus' },
                { id: 'CUSTOM', label: 'Custom Route' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSwitchDirection(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  direction === item.id
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Inputs */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-end">
              <div className="sm:col-span-5 space-y-1.5">
                <label
                  htmlFor="calc-pickup-select"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100"
                >
                  Pickup Zone / Barangay
                </label>
                {direction === 'FROM_CAMPUS' ? (
                  <div className="px-3.5 py-2.5 text-sm font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg flex items-center gap-2">
                    <MapPin
                      className="w-3.5 h-3.5 text-ssu-maroon-700 dark:text-rose-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{CAMPUS_STOP_LABEL}</span>
                  </div>
                ) : (
                  <>
                    <select
                      id="calc-pickup-select"
                      value={
                        BULAN_TARIFF_ZONES.some((z) => z.name === pickupInput)
                          ? pickupInput
                          : '__CUSTOM__'
                      }
                      onChange={(e) => {
                        if (e.target.value !== '__CUSTOM__') {
                          setPickupInput(e.target.value);
                        }
                      }}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    >
                      {!BULAN_TARIFF_ZONES.some((z) => z.name === pickupInput) && (
                        <option value="__CUSTOM__">Custom: {pickupInput || 'Enter below'}</option>
                      )}
                      {TIER_GROUP_OPTIONS.map((group) => (
                        <optgroup key={group.label} label={group.label}>
                          {BULAN_TARIFF_ZONES.filter((z) => group.tiers.includes(z.tier)).map(
                            (zone) => (
                              <option key={zone.id} value={zone.name}>
                                {zone.name} ({zone.district})
                              </option>
                            ),
                          )}
                        </optgroup>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={pickupInput}
                      onChange={(e) => setPickupInput(e.target.value)}
                      placeholder="Or type boarding house / street..."
                      aria-label="Custom pickup location"
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    />
                  </>
                )}
              </div>

              <div className="sm:col-span-1 flex sm:justify-center pb-1">
                <button
                  type="button"
                  onClick={handleSwapCustomLocations}
                  title="Swap pickup and destination"
                  aria-label="Swap pickup and destination"
                  className="p-2 text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="sm:col-span-5 space-y-1.5">
                <label
                  htmlFor="calc-dest-select"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100"
                >
                  Destination Zone / Barangay
                </label>
                {direction === 'TO_CAMPUS' ? (
                  <div className="px-3.5 py-2.5 text-sm font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-lg flex items-center gap-2">
                    <MapPin
                      className="w-3.5 h-3.5 text-ssu-maroon-700 dark:text-rose-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{CAMPUS_STOP_LABEL}</span>
                  </div>
                ) : (
                  <>
                    <select
                      id="calc-dest-select"
                      value={
                        BULAN_TARIFF_ZONES.some((z) => z.name === destinationInput)
                          ? destinationInput
                          : '__CUSTOM__'
                      }
                      onChange={(e) => {
                        if (e.target.value !== '__CUSTOM__') {
                          setDestinationInput(e.target.value);
                        }
                      }}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    >
                      {!BULAN_TARIFF_ZONES.some((z) => z.name === destinationInput) && (
                        <option value="__CUSTOM__">
                          Custom: {destinationInput || 'Enter below'}
                        </option>
                      )}
                      {TIER_GROUP_OPTIONS.map((group) => (
                        <optgroup key={group.label} label={group.label}>
                          {BULAN_TARIFF_ZONES.filter((z) => group.tiers.includes(z.tier)).map(
                            (zone) => (
                              <option key={zone.id} value={zone.name}>
                                {zone.name} ({zone.district})
                              </option>
                            ),
                          )}
                        </optgroup>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={destinationInput}
                      onChange={(e) => setDestinationInput(e.target.value)}
                      placeholder="Or type exact drop-off point..."
                      aria-label="Custom destination location"
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    />
                  </>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1.5">
                  Passengers
                </div>
                <div
                  className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg"
                  role="group"
                  aria-label="Passenger count"
                >
                  {[1, 2, 3, 4].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPassengers(count)}
                      className={`flex-1 py-1.5 text-xs font-mono font-semibold rounded-md transition-colors tabular-nums ${
                        passengers === count
                          ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                          : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      {count} {count === 1 ? 'Pax' : 'Pax'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1.5">
                  Trip Option
                </div>
                <div
                  className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg"
                  role="group"
                  aria-label="One-way or round-trip"
                >
                  <button
                    type="button"
                    onClick={() => setRoundTrip(false)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      !roundTrip
                        ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    One-Way
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoundTrip(true)}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      roundTrip
                        ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    Round-Trip
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Right Result Readout */}
          <div className="lg:col-span-5 p-4 sm:p-5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  {roundTrip || passengers > 1
                    ? 'Estimated Total Trip Cost'
                    : 'Standard One-Way Fare'}
                </div>
                <div className="mt-1 text-3xl font-bold font-mono text-ssu-maroon-700 dark:text-rose-300 tabular-nums">
                  ₱{totalEstimatedFare}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                  Est. Travel Time
                </div>
                <div className="mt-1 inline-flex items-center gap-1 text-sm font-semibold font-mono text-teal-700 dark:text-teal-300 tabular-nums">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{travelEstimate.estimatedMinutes} min</span>
                </div>
                <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                  ~{travelEstimate.distanceKm.toFixed(1)} km
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-700 space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 dark:text-zinc-400">Route</span>
                <span className="font-medium text-zinc-900 dark:text-zinc-100 text-right truncate max-w-[240px]">
                  {effectivePickup || 'Pickup'} → {effectiveDestination || 'Destination'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-500 dark:text-zinc-400">Base Rate (1 Pax)</span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                  ₱{singleRideFare}
                </span>
              </div>
              {(passengers > 1 || roundTrip) && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-500 dark:text-zinc-400">Breakdown</span>
                  <span className="font-mono text-zinc-700 dark:text-zinc-300 tabular-nums">
                    ₱{singleRideFare} × {passengers} pax
                    {roundTrip ? ` (₱${oneWayGroupFare} each way)` : ''}
                  </span>
                </div>
              )}
              <div className="pt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                {fareEstimate.ruleLabel}
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                handleBookCalculatedRoute(
                  effectivePickup,
                  effectiveDestination,
                  singleRideFare,
                )
              }
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <CalendarPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Book This Route (₱{singleRideFare})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Complete SSU Bulan Campus <-> Barangays Fare Matrix */}
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <Table2
                className="w-4 h-4 text-zinc-600 dark:text-zinc-400 shrink-0"
                aria-hidden="true"
              />
              <span>SSU Bulan Campus &amp; Town Barangay Fare Matrix</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              Standardized one-way tricycle tariff guide for {matrixRows.length} Bulan
              zones, landmarks, and barangays.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={matrixSearch}
                onChange={(e) => setMatrixSearch(e.target.value)}
                placeholder="Search barangay or zone..."
                className="pl-8 pr-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 w-full sm:w-52"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg overflow-x-auto">
              {(
                [
                  { id: 'ALL', label: 'All' },
                  { id: 'CAMPUS_ZONES', label: 'Zones 1–8' },
                  { id: 'POBLACION_TERMINALS', label: 'Poblacion & Terminal' },
                  { id: 'BARANGAY', label: 'Barangays' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMatrixFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    matrixFilter === tab.id
                      ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setMatrixSort((prev) =>
                  prev === 'FARE_ASC' ? 'NAME_ASC' : 'FARE_ASC',
                )
              }
              className="px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Sort: {matrixSort === 'FARE_ASC' ? 'Fare / Distance' : 'A–Z'}
            </button>
          </div>
        </div>

        {filteredMatrixRows.length === 0 ? (
          <div className="px-4 sm:px-6 py-12 text-center">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              No barangays or zones match your search
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Clear the search filter or switch categories to browse all Bulan tariff
              rates.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Compact Matrix Cards (< md) */}
            <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
              {filteredMatrixRows.map((row) => (
                <div key={row.id} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {row.name}
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {row.tierLabel} · {row.district}
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-ssu-maroon-700 dark:text-rose-300 tabular-nums shrink-0">
                      ₱{row.campusFare}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
                    <span className="font-mono">
                      ~{row.distanceKm.toFixed(1)} km · {row.estimatedMinutes} min · Town
                      Core ₱{row.townCoreFare}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleLoadMatrixRow(row)}
                        className="px-2.5 py-1 text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800"
                      >
                        Calculate
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleBookCalculatedRoute(
                            row.name === 'SorSU Bulan Campus'
                              ? 'Zone 8 Boarding House'
                              : row.name,
                            CAMPUS_STOP_LABEL,
                            row.campusFare,
                          )
                        }
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-md"
                      >
                        Book
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop High-Density Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    <th className="py-3 px-6">Zone / Barangay</th>
                    <th className="py-3 px-4">Classification</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Est. Distance</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Est. Time</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      SSU Campus ↔ Fare
                    </th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      Town Core Fare
                    </th>
                    <th className="py-3 px-6 text-right whitespace-nowrap">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
                  {filteredMatrixRows.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/50 transition-colors"
                    >
                      <td className="py-3 px-6">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                          {row.name}
                        </div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">
                          {row.district}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-zinc-600 dark:text-zinc-300 whitespace-nowrap">
                        {row.tierLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                        ~{row.distanceKm.toFixed(1)} km
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-teal-700 dark:text-teal-300 tabular-nums whitespace-nowrap">
                        {row.estimatedMinutes} min
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-sm font-bold text-ssu-maroon-700 dark:text-rose-300 tabular-nums whitespace-nowrap">
                        ₱{row.campusFare}
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                        ₱{row.townCoreFare}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleLoadMatrixRow(row)}
                            className="px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                          >
                            Calculate
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleBookCalculatedRoute(
                                row.name === 'SorSU Bulan Campus'
                                  ? 'Zone 8 Boarding House'
                                  : row.name,
                                CAMPUS_STOP_LABEL,
                                row.campusFare,
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors"
                          >
                            Book
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
