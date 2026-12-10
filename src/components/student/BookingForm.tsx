import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Calculator, Banknote, CalendarPlus, CheckCircle2, ChevronDown, ChevronUp, Clock, MapPin, RotateCcw } from 'lucide-react';
import { ApiClientError, api } from '../../api/client';
import type { EnrichedBooking, SosAlertView, StudentProfile } from '../../types/etoda';
import { BulanMapPanel } from '../common/BulanMapPanel';
import { SosEmergencyControl } from '../common/SosEmergencyControl';
import type { CalculatorBookingPrefill } from './FareMatrixCalculator';
import {
  FEATURED_BARANGAY_TARIFFS,
  estimateBulanFare,
  estimateBulanTravelTime,
  getBarangayPresetFare,
} from '../../../shared/bulanFares';

interface BookingFormProps {
  studentProfile: StudentProfile | null;
  bookings?: EnrichedBooking[];
  sosAlerts?: SosAlertView[];
  onCreated: () => Promise<void>;
  prefillRoute?: CalculatorBookingPrefill | null;
  onPrefillConsumed?: () => void;
  onOpenFareCalculator?: () => void;
}

const ROUTE_PRESETS: Array<{
  label: string;
  pickupPoint: string;
  destination: string;
  suggestedFare: number;
}> = [
  {
    label: 'Zone 8 Boarding House -> SorSU Main Gate',
    pickupPoint: 'Zone 8 Boarding House',
    destination: 'SorSU Bulan Main Gate',
    suggestedFare: 20,
  },
  {
    label: 'Fabrica Road Dormitory -> SorSU Main Gate',
    pickupPoint: 'Fabrica Road Dormitory',
    destination: 'SorSU Bulan Main Gate',
    suggestedFare: 20,
  },
  {
    label: 'Obrero -> SorSU Main Gate',
    pickupPoint: 'Obrero',
    destination: 'SorSU Bulan Main Gate',
    suggestedFare: 30,
  },
  {
    label: 'Managanaga -> SorSU Main Gate',
    pickupPoint: 'Managanaga',
    destination: 'SorSU Bulan Main Gate',
    suggestedFare: 35,
  },
  {
    label: 'Zone 7 -> SorSU Main Gate',
    pickupPoint: 'Zone 7',
    destination: 'SorSU Bulan Main Gate',
    suggestedFare: 20,
  },
];

const PICKUP_PRESETS = [
  'Zone 1',
  'Zone 2',
  'Zone 3',
  'Zone 4',
  'Zone 5',
  'Zone 6',
  'Zone 7',
  'Zone 8',
  'Managa-naga',
  'Obrero',
  'Libertad',
  'San Vicente',
  'Immaculate',
  'Villa Las Palmas',
];

const DESTINATION_PRESETS = [
  'SorSU Bulan Main Gate',
  'Bulan Transco Terminal',
];

const BULAN_LANDMARK_PRESETS = [
  'LCC Supermarket',
  'Jeaness',
  'Jollibee',
  'Bulan Transco Terminal',
  'PNB',
  'BDO',
  'Bulan Church',
  'Freedom Park',
  'Karls',
  'OSave',
  'Bulan Boulevard',
  'LBC',
  'South Star Drug',
];

function getDefaultScheduleInput(): string {
  const target = new Date(Date.now() + 30 * 60_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

export function BookingForm({
  studentProfile,
  bookings = [],
  sosAlerts = [],
  onCreated,
  prefillRoute,
  onPrefillConsumed,
  onOpenFareCalculator,
}: BookingFormProps) {
  const [pickupPoint, setPickupPoint] = useState(
    studentProfile?.pickupAddress || ROUTE_PRESETS[0].pickupPoint,
  );
  const [destination, setDestination] = useState(ROUTE_PRESETS[0].destination);
  const [scheduledAt, setScheduledAt] = useState(getDefaultScheduleInput);
  const [contactNumber, setContactNumber] = useState('09171234501');
  const [notes, setNotes] = useState('');
  const [fareAmount, setFareAmount] = useState<string>(() =>
    String(
      estimateBulanFare(
        studentProfile?.pickupAddress || ROUTE_PRESETS[0].pickupPoint,
        ROUTE_PRESETS[0].destination,
      ).fareAmount,
    ),
  );
  const [manualFareOverride, setManualFareOverride] = useState(false);
  const [showFareMatrix, setShowFareMatrix] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdRef, setCreatedRef] = useState<string | null>(null);
  const [mapPickerTarget, setMapPickerTarget] = useState<'pickup' | 'destination' | null>(
    null,
  );
  const [landmarkFillTarget, setLandmarkFillTarget] = useState<'pickup' | 'destination'>(
    'destination',
  );

  const fareEstimate = useMemo(
    () => estimateBulanFare(pickupPoint, destination),
    [pickupPoint, destination],
  );

  const travelEstimate = useMemo(
    () => estimateBulanTravelTime(pickupPoint, destination),
    [pickupPoint, destination],
  );

  useEffect(() => {
    if (!prefillRoute) return;
    setPickupPoint(prefillRoute.pickupPoint);
    setDestination(prefillRoute.destination);
    setFareAmount(String(prefillRoute.fareAmount));
    setManualFareOverride(false);
    if (prefillRoute.notes) {
      setNotes(prefillRoute.notes);
    }
    onPrefillConsumed?.();
  }, [prefillRoute, onPrefillConsumed]);

  useEffect(() => {
    if (!manualFareOverride) {
      setFareAmount(String(fareEstimate.fareAmount));
    }
  }, [fareEstimate.fareAmount, manualFareOverride]);

  async function handleSubmitBooking(e: FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setFieldErrors({});
    setCreatedRef(null);
    setSubmitting(true);
    try {
      const booking = await api.submitBooking({
        pickupPoint,
        destination,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : '',
        contactNumber,
        notes,
        fareAmount: Number(fareAmount),
        paymentMethod: 'CASH',
      });
      setCreatedRef(booking.referenceCode);
      setNotes('');
      setManualFareOverride(false);
      setScheduledAt(getDefaultScheduleInput());
      await onCreated();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setSubmitError(err.message);
        setFieldErrors(err.fieldErrors || {});
      } else {
        setSubmitError('Failed to submit booking. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6">
      <div className="pb-5 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <CalendarPlus className="w-4 h-4 text-ssu-maroon-700 dark:text-rose-400" aria-hidden="true" />
              <span>Submit Advance Tricycle Booking</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Enter your pickup point and drop-off destination separately. A TODA dispatcher
              will assign an available driver to your request.
            </p>
          </div>
          <div className="self-start sm:self-auto shrink-0">
            <SosEmergencyControl
              role="STUDENT"
              bookings={bookings}
              sosAlerts={sosAlerts}
              defaultLocation={studentProfile?.pickupAddress || ''}
              onAlertSent={onCreated}
              compact
            />
          </div>
        </div>
        {(() => {
          const activeSos = sosAlerts.find(
            (a) => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED',
          );
          if (!activeSos) return null;
          return (
            <div
              role="status"
              className="mt-3 p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-900 dark:text-red-100"
            >
              <span className="font-bold">
                {activeSos.status === 'ACKNOWLEDGED'
                  ? `SOS Acknowledged by ${activeSos.acknowledgedByName || 'TODA Dispatch'}`
                  : 'Active SOS Alert Sent'}
              </span>{' '}
              — {activeSos.locationLabel}
            </div>
          );
        })()}
      </div>

      {createdRef && (
        <div className="mt-5 p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-start gap-3">
          <CheckCircle2
            className="w-4 h-4 text-emerald-700 dark:text-emerald-400 mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div className="text-xs text-emerald-900 dark:text-emerald-200">
            <span className="font-semibold">Booking {createdRef} received</span> — status is
            now <span className="font-mono font-semibold">PENDING</span>. You will receive
            an in-app notification once a driver is assigned.
          </div>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="mt-5 p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg"
        >
          {submitError}
        </div>
      )}

      <form onSubmit={handleSubmitBooking} className="mt-5 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="booking-pickup"
                className="block text-xs font-bold text-zinc-900 dark:text-zinc-100"
              >
                Pickup Point
              </label>
              <button
                type="button"
                onClick={() =>
                  setMapPickerTarget((prev) => (prev === 'pickup' ? null : 'pickup'))
                }
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border transition-colors ${
                  mapPickerTarget === 'pickup'
                    ? 'border-ssu-maroon-700 bg-ssu-maroon-700 text-white font-medium'
                    : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                }`}
              >
                <MapPin className="w-3 h-3" aria-hidden="true" />
                <span>{mapPickerTarget === 'pickup' ? 'Close Map' : 'Pick on Map'}</span>
              </button>
            </div>
            <input
              id="booking-pickup"
              type="text"
              value={pickupPoint}
              onChange={(e) => setPickupPoint(e.target.value)}
              placeholder="e.g. Zone 8 Boarding House"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
            />
            {fieldErrors.pickupPoint && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.pickupPoint}</p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PICKUP_PRESETS.map((pickup) => (
                <button
                  key={pickup}
                  type="button"
                  onClick={() => {
                    setPickupPoint(pickup);
                    setManualFareOverride(false);
                  }}
                  className={`px-2 py-0.5 text-[11px] rounded border transition-colors ${
                    pickupPoint === pickup
                      ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-800 dark:text-rose-200 font-medium'
                      : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                  }`}
                >
                  <span>{pickup}</span>
                  <span className="ml-1 font-mono text-[10px] opacity-75">
                    ₱{getBarangayPresetFare(pickup)}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="booking-destination"
                className="block text-xs font-bold text-zinc-900 dark:text-zinc-100"
              >
                Destination
              </label>
              <button
                type="button"
                onClick={() =>
                  setMapPickerTarget((prev) =>
                    prev === 'destination' ? null : 'destination',
                  )
                }
                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border transition-colors ${
                  mapPickerTarget === 'destination'
                    ? 'border-ssu-maroon-700 bg-ssu-maroon-700 text-white font-medium'
                    : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700'
                }`}
              >
                <MapPin className="w-3 h-3" aria-hidden="true" />
                <span>
                  {mapPickerTarget === 'destination' ? 'Close Map' : 'Pick on Map'}
                </span>
              </button>
            </div>
            <input
              id="booking-destination"
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. SorSU Bulan Main Gate"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
            />
            {fieldErrors.destination && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.destination}</p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DESTINATION_PRESETS.map((dest) => (
                <button
                  key={dest}
                  type="button"
                  onClick={() => {
                    setDestination(dest);
                    setManualFareOverride(false);
                  }}
                  className={`px-2 py-0.5 text-[11px] rounded border transition-colors ${
                    destination === dest
                      ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-800 dark:text-rose-200 font-medium'
                      : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                  }`}
                >
                  {dest}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="text-[11px] font-bold text-zinc-900 dark:text-zinc-100 mb-1.5">
            Quick Campus Route Presets
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {ROUTE_PRESETS.map((preset) => {
              const active =
                pickupPoint === preset.pickupPoint &&
                destination === preset.destination;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setPickupPoint(preset.pickupPoint);
                    setDestination(preset.destination);
                    setManualFareOverride(false);
                  }}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    active
                      ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-800 dark:text-rose-200 font-medium'
                      : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <span className="text-[11px] font-bold text-zinc-900 dark:text-zinc-100">
              Bulan Landmarks (Quick Fill)
            </span>
            <div className="flex items-center gap-1 p-0.5 bg-zinc-100 dark:bg-zinc-800 rounded-md">
              <button
                type="button"
                onClick={() => setLandmarkFillTarget('pickup')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                  landmarkFillTarget === 'pickup'
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Set Pickup
              </button>
              <button
                type="button"
                onClick={() => setLandmarkFillTarget('destination')}
                className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors ${
                  landmarkFillTarget === 'destination'
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Set Destination
              </button>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {BULAN_LANDMARK_PRESETS.map((landmark) => {
              const active =
                landmarkFillTarget === 'pickup'
                  ? pickupPoint === landmark
                  : destination === landmark;
              return (
                <button
                  key={landmark}
                  type="button"
                  onClick={() => {
                    if (landmarkFillTarget === 'pickup') {
                      setPickupPoint(landmark);
                    } else {
                      setDestination(landmark);
                    }
                    setManualFareOverride(false);
                  }}
                  className={`px-2.5 py-1 text-xs rounded-md border transition-colors ${
                    active
                      ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-800 dark:text-rose-200 font-medium'
                      : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                  }`}
                >
                  {landmark}
                </button>
              );
            })}
          </div>
        </div>

        {mapPickerTarget && (
          <div>
            <BulanMapPanel
              title={
                mapPickerTarget === 'pickup'
                  ? 'Select Pickup Point in Bulan, Sorsogon'
                  : 'Select Destination in Bulan, Sorsogon'
              }
              subtitle={
                mapPickerTarget === 'pickup'
                  ? 'Search a boarding house or street in Bulan or click a pin to set your pickup point.'
                  : 'Search a campus gate or terminal in Bulan or click a pin to set your destination.'
              }
              heightClassName="h-[260px] sm:h-[340px]"
              onSelectLocation={(label) => {
                if (mapPickerTarget === 'pickup') {
                  setPickupPoint(label);
                } else {
                  setDestination(label);
                }
                setManualFareOverride(false);
                setMapPickerTarget(null);
              }}
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="booking-scheduled"
              className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1.5"
            >
              Scheduled Pickup Date &amp; Time
            </label>
            <input
              id="booking-scheduled"
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700 [color-scheme:light] dark:[color-scheme:dark]"
            />
            {fieldErrors.scheduledAt && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.scheduledAt}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="booking-contact"
              className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1.5"
            >
              Contact Number
            </label>
            <input
              id="booking-contact"
              type="tel"
              value={contactNumber}
              onChange={(e) => setContactNumber(e.target.value)}
              placeholder="09171234501"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
            />
            {fieldErrors.contactNumber && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.contactNumber}</p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="booking-notes"
            className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1.5"
          >
            Passenger &amp; Ride Instructions (Optional)
          </label>
          <input
            id="booking-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. 2 passengers, carrying project box, text on arrival"
            className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
          />
          <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
            Specify passenger count, baggage, or driver arrival cues without repeating your
            pickup or destination.
          </p>
        </div>

        {/* Commuter Fare, Travel Time & Payment Section */}
        <div className="p-3.5 sm:p-4 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Commuter Fare, Estimated Travel Time &amp; Cash Payment
              </h3>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Automatically priced by Bulan zone &amp; barangay; paid in cash to your TODA driver.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {onOpenFareCalculator && (
                <button
                  type="button"
                  onClick={onOpenFareCalculator}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-ssu-maroon-700 dark:text-rose-300 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 hover:bg-ssu-maroon-100 dark:hover:bg-ssu-maroon-900/60 rounded-md transition-colors"
                >
                  <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Fare Calculator</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowFareMatrix((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors"
              >
                <span>Barangay Fare Matrix</span>
                {showFareMatrix ? (
                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{travelEstimate.estimatedMinutes} min</span>
              </span>
              <span className="font-mono text-sm font-bold text-ssu-maroon-700 dark:text-rose-300 tabular-nums">
                ₱{Number(fareAmount) || fareEstimate.fareAmount}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="booking-fare"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Estimated Fare (PHP)
                </label>
                {manualFareOverride ? (
                  <button
                    type="button"
                    onClick={() => {
                      setManualFareOverride(false);
                      setFareAmount(String(fareEstimate.fareAmount));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-ssu-maroon-700 dark:text-rose-300 hover:text-ssu-maroon-800 dark:hover:text-rose-200"
                  >
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    <span>Use Auto (₱{fareEstimate.fareAmount})</span>
                  </button>
                ) : (
                  <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    Auto-priced by barangay
                  </span>
                )}
              </div>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
                  ₱
                </span>
                <input
                  id="booking-fare"
                  type="number"
                  min={10}
                  max={2000}
                  step={1}
                  value={fareAmount}
                  onChange={(e) => {
                    setManualFareOverride(true);
                    setFareAmount(e.target.value);
                  }}
                  className="w-full pl-8 pr-3.5 py-2 text-sm font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 focus:border-ssu-maroon-700"
                />
              </div>
              <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                {fareEstimate.ruleLabel}
              </p>
              {fieldErrors.fareAmount && (
                <p className="mt-1 text-xs text-red-600 dark:text-red-400">{fieldErrors.fareAmount}</p>
              )}
            </div>

            <div>
              <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Estimated Travel Time
              </span>
              <div className="px-3.5 py-2 rounded-lg border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums">
                  <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                  <span>{travelEstimate.estimatedMinutes} minutes</span>
                </span>
                <span className="font-mono text-[11px] text-teal-700 dark:text-teal-300 tabular-nums">
                  ~{travelEstimate.distanceKm.toFixed(1)} km
                </span>
              </div>
              <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                {travelEstimate.routeSummary}
              </p>
            </div>

            <div>
              <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Payment Method
              </span>
              <div className="px-3.5 py-2 rounded-lg border border-ssu-maroon-700 dark:border-rose-500/70 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-900 dark:text-rose-200 text-xs font-semibold flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Banknote className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Cash on Pickup / Drop-off</span>
                </span>
              </div>
            </div>
          </div>

          {showFareMatrix && (
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-700">
              <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-2">
                Automated Barangay &amp; Zone Fare Matrix (Bulan, Sorsogon)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {FEATURED_BARANGAY_TARIFFS.map((row) => (
                  <div
                    key={row.zone}
                    className="flex items-center justify-between gap-2 px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">{row.zone}</div>
                      <div className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">{row.note}</div>
                    </div>
                    <span className="font-mono font-bold text-ssu-maroon-700 dark:text-rose-300 tabular-nums shrink-0">
                      ₱{row.fare}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto px-5 py-2.5 text-sm font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {submitting ? 'Submitting Booking...' : 'Submit Advance Booking'}
          </button>
        </div>
      </form>
    </section>
  );
}
