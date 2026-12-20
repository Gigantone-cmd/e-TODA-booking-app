import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Banknote,
  CheckCircle2,
  Clock,
  Eye,
  Gauge,
  MapPin,
  Navigation,
  Phone,
  Star,
  User,
} from 'lucide-react';
import { estimateBulanTravelTime } from '../../../shared/bulanFares';
import { api } from '../../api/client';
import type {
  Driver,
  DriverAvailability,
  DriverReviewView,
  EnrichedBooking,
  SosAlertView,
} from '../../types/etoda';
import { BookingDetailModal } from '../common/BookingDetailModal';
import { BulanMapPanel } from '../common/BulanMapPanel';
import { PaymentModal } from '../common/PaymentModal';
import { SosEmergencyControl } from '../common/SosEmergencyControl';
import { DriverEarningsChart } from './DriverEarningsChart';
import {
  AvailabilityText,
  BookingStatusText,
  PaymentStatusText,
  formatCurrencyPeso,
  formatDateTime,
  formatPaymentMethod,
} from '../common/StatusText';

interface DriverDashboardProps {
  activeTab: string;
  driver: Driver | null;
  bookings: EnrichedBooking[];
  sosAlerts?: SosAlertView[];
  onRefresh: () => Promise<void>;
}

export function DriverDashboard({
  activeTab,
  driver,
  bookings,
  sosAlerts = [],
  onRefresh,
}: DriverDashboardProps) {
  const [updatingBookingId, setUpdatingBookingId] = useState<number | null>(null);
  const [markingArrivedId, setMarkingArrivedId] = useState<number | null>(null);
  const [updatingAvailability, setUpdatingAvailability] = useState(false);
  const [archivingId, setArchivingId] = useState<number | null>(null);
  const [historyFilter, setHistoryFilter] = useState<'RECENT' | 'ARCHIVED'>('RECENT');
  const [detailTarget, setDetailTarget] = useState<EnrichedBooking | null>(null);
  const [paymentTarget, setPaymentTarget] = useState<EnrichedBooking | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focusedPickup, setFocusedPickup] = useState<string | null>(null);
  const [liveGpsSpeedKmh, setLiveGpsSpeedKmh] = useState<number | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'tracking' | 'unavailable'>('idle');
  const [speedDrafts, setSpeedDrafts] = useState<Record<number, string>>({});
  const [savingSpeedId, setSavingSpeedId] = useState<number | null>(null);
  const lastGpsSampleRef = useRef<{ lat: number; lng: number; ts: number } | null>(null);
  const lastSpeedSyncRef = useRef<number>(0);
  const [reviewSummary, setReviewSummary] = useState<{
    averageRating: number | null;
    reviewCount: number;
    reviews: DriverReviewView[];
  }>({ averageRating: null, reviewCount: 0, reviews: [] });

  useEffect(() => {
    let active = true;
    api
      .getMyDriverReviews()
      .then((res) => {
        if (active) setReviewSummary(res);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [bookings]);

  const activeTrips = useMemo(
    () =>
      bookings.filter(
        (b) => !b.isArchived && (b.status === 'ASSIGNED' || b.status === 'IN_PROGRESS'),
      ),
    [bookings],
  );

  const inProgressTrip = useMemo(
    () => activeTrips.find((b) => b.status === 'IN_PROGRESS') || null,
    [activeTrips],
  );

  useEffect(() => {
    if (!inProgressTrip || typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('idle');
      setLiveGpsSpeedKmh(null);
      lastGpsSampleRef.current = null;
      return;
    }

    setGpsStatus('tracking');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        let computedSpeedKmh: number | null = null;
        if (typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0) {
          computedSpeedKmh = Math.min(120, Math.round(pos.coords.speed * 3.6));
        } else {
          const prev = lastGpsSampleRef.current;
          const nowTs = pos.timestamp || Date.now();
          if (prev && nowTs > prev.ts + 1000) {
            const toRad = (d: number) => (d * Math.PI) / 180;
            const dLat = toRad(pos.coords.latitude - prev.lat);
            const dLng = toRad(pos.coords.longitude - prev.lng);
            const a =
              Math.sin(dLat / 2) ** 2 +
              Math.cos(toRad(prev.lat)) *
                Math.cos(toRad(pos.coords.latitude)) *
                Math.sin(dLng / 2) ** 2;
            const distKm = 2 * 6371 * Math.asin(Math.sqrt(a));
            const hours = (nowTs - prev.ts) / 3_600_000;
            if (hours > 0) {
              const kmh = Math.round(distKm / hours);
              if (kmh >= 0 && kmh <= 120) {
                computedSpeedKmh = kmh;
              }
            }
          }
          lastGpsSampleRef.current = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            ts: nowTs,
          };
        }

        if (computedSpeedKmh !== null) {
          setLiveGpsSpeedKmh(computedSpeedKmh);
          const nowMs = Date.now();
          if (nowMs - lastSpeedSyncRef.current >= 8000) {
            lastSpeedSyncRef.current = nowMs;
            void api
              .reportTripSpeed(inProgressTrip.id, computedSpeedKmh)
              .then(() => onRefresh())
              .catch(() => undefined);
          }
        }
      },
      () => {
        setGpsStatus('unavailable');
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [inProgressTrip, onRefresh]);

  const recentHistoryTrips = useMemo(
    () =>
      bookings.filter(
        (b) => !b.isArchived && (b.status === 'COMPLETED' || b.status === 'CANCELLED'),
      ),
    [bookings],
  );

  const archivedHistoryTrips = useMemo(
    () => bookings.filter((b) => b.isArchived),
    [bookings],
  );

  const visibleHistoryTrips =
    historyFilter === 'ARCHIVED' ? archivedHistoryTrips : recentHistoryTrips;

  async function handleAvailabilityChange(next: DriverAvailability) {
    setUpdatingAvailability(true);
    setError(null);
    try {
      await api.setMyDriverAvailability(next);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update availability.',
      );
    } finally {
      setUpdatingAvailability(false);
    }
  }

  async function handleMarkDriverArrived(bookingId: number) {
    setMarkingArrivedId(bookingId);
    setError(null);
    try {
      await api.markDriverArrived(bookingId);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to mark arrival at pickup.',
      );
    } finally {
      setMarkingArrivedId(null);
    }
  }

  async function handleStartTrip(bookingId: number) {
    setUpdatingBookingId(bookingId);
    setError(null);
    try {
      await api.startTrip(bookingId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start trip.');
    } finally {
      setUpdatingBookingId(null);
    }
  }

  async function handleCompleteTrip(bookingId: number) {
    setUpdatingBookingId(bookingId);
    setError(null);
    try {
      await api.completeTrip(bookingId);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record drop-off.');
    } finally {
      setUpdatingBookingId(null);
    }
  }

  async function handleMarkBookingCompleted(bookingId: number) {
    setUpdatingBookingId(bookingId);
    setError(null);
    try {
      const updated = await api.markDriverTripCompleted(bookingId);
      if (detailTarget?.id === bookingId) {
        setDetailTarget(updated);
      }
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to mark booking as completed.',
      );
    } finally {
      setUpdatingBookingId(null);
    }
  }

  async function handleReportSpeed(booking: EnrichedBooking) {
    const raw = speedDrafts[booking.id];
    const parsed = Number(raw);
    if (raw === undefined || raw.trim() === '' || !Number.isFinite(parsed) || parsed < 0 || parsed > 120) {
      setError('Enter an actual speed between 0 and 120 km/h.');
      return;
    }
    setSavingSpeedId(booking.id);
    setError(null);
    try {
      await api.reportTripSpeed(booking.id, Math.round(parsed));
      setSpeedDrafts((prev) => ({ ...prev, [booking.id]: '' }));
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update actual speed.');
    } finally {
      setSavingSpeedId(null);
    }
  }

  async function handleArchiveTrip(booking: EnrichedBooking) {
    setArchivingId(booking.id);
    setError(null);
    try {
      const updated = await api.archiveBooking(booking.id);
      if (detailTarget?.id === booking.id) {
        setDetailTarget(updated);
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to archive transaction.');
    } finally {
      setArchivingId(null);
    }
  }

  async function handleUnarchiveTrip(booking: EnrichedBooking) {
    setArchivingId(booking.id);
    setError(null);
    try {
      const updated = await api.unarchiveBooking(booking.id);
      if (detailTarget?.id === booking.id) {
        setDetailTarget(updated);
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restore transaction.');
    } finally {
      setArchivingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Driver Status & Availability Card */}
      <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Driver Duty Status
            </h2>
            {driver && <AvailabilityText availability={driver.availability} />}
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            License Number:{' '}
            <span className="font-mono text-zinc-900 dark:text-zinc-100 font-medium">
              {driver?.licenseNumber || 'N/A'}
            </span>{' '}
            ·{' '}
            <span className="tabular-nums">
              {activeTrips.length} active assignment{activeTrips.length === 1 ? '' : 's'}
            </span>
            {' · '}
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Star
                className={`w-3.5 h-3.5 ${
                  reviewSummary.averageRating !== null
                    ? 'fill-amber-500 text-amber-500'
                    : 'text-zinc-300 dark:text-zinc-600'
                }`}
                aria-hidden="true"
              />
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {reviewSummary.averageRating !== null
                  ? `${reviewSummary.averageRating.toFixed(1)} (${reviewSummary.reviewCount} review${reviewSummary.reviewCount === 1 ? '' : 's'})`
                  : 'No reviews yet'}
              </span>
            </span>
            {inProgressTrip && (
              <>
                {' · '}
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                  <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Actual Speed:{' '}
                    {liveGpsSpeedKmh !== null
                      ? `${liveGpsSpeedKmh} km/h (GPS)`
                      : inProgressTrip.trip?.actualSpeedKmh !== null &&
                        inProgressTrip.trip?.actualSpeedKmh !== undefined
                      ? `${inProgressTrip.trip.actualSpeedKmh} km/h`
                      : gpsStatus === 'tracking'
                      ? 'Acquiring GPS...'
                      : 'Ready'}
                  </span>
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {driver && (
            <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg">
              <button
                type="button"
                disabled={updatingAvailability}
                onClick={() => handleAvailabilityChange('AVAILABLE')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  driver.availability === 'AVAILABLE'
                    ? 'bg-white dark:bg-zinc-700 text-emerald-700 dark:text-emerald-400 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Available
              </button>
              <button
                type="button"
                disabled={updatingAvailability}
                onClick={() => handleAvailabilityChange('UNAVAILABLE')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                  driver.availability === 'UNAVAILABLE'
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Unavailable
              </button>
            </div>
          )}

          <SosEmergencyControl
            role="DRIVER"
            bookings={bookings}
            sosAlerts={sosAlerts}
            defaultLocation="SorSU Bulan Campus / National Highway"
            onAlertSent={onRefresh}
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
            className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-900 dark:text-red-100 flex flex-wrap items-center justify-between gap-2"
          >
            <span>
              <span className="font-bold">
                {activeSos.status === 'ACKNOWLEDGED'
                  ? `SOS Acknowledged by ${activeSos.acknowledgedByName || 'TODA Dispatch'}`
                  : 'Active SOS Alert Sent to Dispatchers'}
              </span>{' '}
              — {activeSos.locationLabel}
            </span>
          </div>
        );
      })()}

      {error && (
        <div
          role="alert"
          className="p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg"
        >
          {error}
        </div>
      )}

      {/* Active Assigned Bookings Section */}
      {activeTab === 'assigned' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Assigned Bookings & Active Trips
            </h2>
            <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
              {activeTrips.length} active
            </span>
          </div>

          {activeTrips.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-6 py-14 text-center">
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                No active bookings assigned
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                Keep your duty status set to Available so the TODA dispatcher can assign
                incoming student bookings to you.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-4">
              {activeTrips.map((booking) => (
                <div
                  key={booking.id}
                  className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 flex flex-col justify-between gap-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                      <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {booking.referenceCode}
                      </span>
                      <BookingStatusText status={booking.status} />
                    </div>

                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Pickup Point</div>
                        <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {booking.pickupPoint}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Destination</div>
                        <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {booking.destination}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div>
                        <div className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                          <User className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Passenger</span>
                        </div>
                        <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {booking.studentName}
                        </div>
                        <div className="font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {booking.studentNumber}
                        </div>
                      </div>

                      <div>
                        <div className="text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Contact & Time</span>
                        </div>
                        <div className="font-mono font-medium text-zinc-900 dark:text-zinc-100 mt-0.5 tabular-nums">
                          {booking.contactNumber}
                        </div>
                        <div className="text-zinc-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                          {formatDateTime(booking.scheduledAt)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {formatCurrencyPeso(booking.fareAmount)}
                        </span>
                        <span className="text-zinc-500 dark:text-zinc-400">
                          · {formatPaymentMethod(booking.paymentMethod)}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        {(() => {
                          const eta = estimateBulanTravelTime(
                            booking.pickupPoint,
                            booking.destination,
                            {
                              status: booking.status,
                              startedAt: booking.trip?.startedAt,
                              actualSpeedKmh:
                                liveGpsSpeedKmh ?? booking.trip?.actualSpeedKmh,
                              averageSpeedKmh: booking.trip?.averageSpeedKmh,
                            },
                          );
                          return (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 tabular-nums">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              <span>
                                {booking.status === 'IN_PROGRESS'
                                  ? `${eta.duringTripLabel} (${eta.estimatedMinutes} min est.)`
                                  : `Est. ${eta.estimatedMinutes} min`}
                              </span>
                            </span>
                          );
                        })()}
                        <PaymentStatusText
                          status={booking.paymentStatus}
                          method={booking.paymentMethod}
                        />
                      </div>
                    </div>

                    <div className="mt-3 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                      <div className="flex items-center gap-2">
                        <Gauge className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                        <span className="font-medium text-zinc-700 dark:text-zinc-300">Actual Speed:</span>
                        <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {booking.status === 'IN_PROGRESS' && liveGpsSpeedKmh !== null
                            ? `${liveGpsSpeedKmh} km/h`
                            : booking.trip?.actualSpeedKmh !== null &&
                              booking.trip?.actualSpeedKmh !== undefined
                            ? `${booking.trip.actualSpeedKmh} km/h`
                            : '—'}
                        </span>
                        {booking.trip?.averageSpeedKmh !== null &&
                          booking.trip?.averageSpeedKmh !== undefined && (
                            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                              (Avg {booking.trip.averageSpeedKmh} km/h)
                            </span>
                          )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={120}
                          step={1}
                          aria-label={`Actual speed km/h for ${booking.referenceCode}`}
                          value={speedDrafts[booking.id] ?? ''}
                          onChange={(e) =>
                            setSpeedDrafts((prev) => ({
                              ...prev,
                              [booking.id]: e.target.value,
                            }))
                          }
                          placeholder="km/h"
                          className="w-16 px-2 py-1 text-xs font-mono bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-md focus:outline-none focus:ring-1 focus:ring-ssu-maroon-700"
                        />
                        <button
                          type="button"
                          disabled={savingSpeedId === booking.id}
                          onClick={() => void handleReportSpeed(booking)}
                          className="px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-md transition-colors disabled:opacity-60"
                        >
                          {savingSpeedId === booking.id ? 'Saving...' : 'Set Speed'}
                        </button>
                      </div>
                    </div>

                    {booking.notes && (
                      <div className="mt-2.5 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 text-xs text-zinc-600 dark:text-zinc-400">
                        Note: {booking.notes}
                      </div>
                    )}

                    {booking.status === 'IN_PROGRESS' && booking.trip?.dropoffIssueNote && (
                      <div className="mt-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
                        <div className="font-semibold">
                          Commuter reported a drop-off issue (trip remains In Progress):
                        </div>
                        <p className="mt-1 leading-relaxed">{booking.trip.dropoffIssueNote}</p>
                        {booking.trip.dropoffIssueReportedAt && (
                          <div className="mt-1 text-[11px] text-amber-700 dark:text-amber-400 tabular-nums">
                            Reported {formatDateTime(booking.trip.dropoffIssueReportedAt)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDetailTarget(booking)}
                      className="px-3 py-2.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors shrink-0"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setPaymentTarget(booking);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors shrink-0 ${
                        booking.paymentStatus === 'PAID'
                          ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
                          : 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                      }`}
                    >
                      <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {booking.paymentStatus === 'PAID' ? 'Paid' : 'Mark Paid'}
                      </span>
                    </button>
                    {booking.status === 'ASSIGNED' ? (
                      <>
                        {booking.trip?.driverArrivedAt ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg shrink-0 tabular-nums">
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              At Pickup · {formatDateTime(booking.trip.driverArrivedAt)}
                            </span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={markingArrivedId === booking.id}
                            onClick={() => void handleMarkDriverArrived(booking.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 hover:bg-teal-100 dark:hover:bg-teal-900/50 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors shrink-0 disabled:opacity-60"
                          >
                            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {markingArrivedId === booking.id
                                ? 'Marking...'
                                : 'Arrived at Pickup'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={updatingBookingId === booking.id}
                          onClick={() => handleStartTrip(booking.id)}
                          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60"
                        >
                          <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {updatingBookingId === booking.id
                              ? 'Starting Trip...'
                              : 'Pick Up Student & Start Trip'}
                          </span>
                        </button>
                      </>
                    ) : booking.trip?.driverDroppedOffAt &&
                      (!booking.trip.dropoffIssueReportedAt ||
                        booking.trip.driverDroppedOffAt >=
                          booking.trip.dropoffIssueReportedAt) ? (
                      <div className="flex-1 flex flex-wrap items-center gap-2">
                        <div className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 rounded-lg text-center tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Dropped Off · Ready for Completion</span>
                        </div>
                        <button
                          type="button"
                          disabled={updatingBookingId === booking.id}
                          onClick={() => void handleMarkBookingCompleted(booking.id)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {updatingBookingId === booking.id
                              ? 'Completing...'
                              : 'Completed'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={updatingBookingId === booking.id}
                        onClick={() => handleCompleteTrip(booking.id)}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {updatingBookingId === booking.id
                            ? 'Recording Drop-off...'
                            : booking.trip?.dropoffIssueNote
                            ? 'Re-mark Dropped Off at Destination'
                            : 'Mark Dropped Off at Destination'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'map' && (
        <div className="space-y-4">
          <BulanMapPanel
            title="Bulan, Sorsogon Driver Route & Zone Map"
            subtitle="Locate Zone 1–8, Managa-naga, Obrero, Libertad, San Vicente, Immaculate, Villa Las Palmas, and assigned passenger pickup points."
            heightClassName="h-[280px] sm:h-[380px] lg:h-[460px]"
            focusQuery={focusedPickup}
          />
          {activeTrips.length > 0 && (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                Active Assigned Pickups
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeTrips.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setFocusedPickup(b.pickupPoint)}
                    className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                      focusedPickup === b.pickupPoint
                        ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-900 dark:text-rose-200'
                        : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                    }`}
                  >
                    <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                      {b.referenceCode} · {b.studentName}
                    </div>
                    <div className="truncate mt-0.5">
                      {b.pickupPoint} → {b.destination}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Earnings Summary Chart (Visible on Assigned Overview & Dedicated Earnings Tab) */}
      {(activeTab === 'earnings' || activeTab === 'assigned') && (
        <DriverEarningsChart bookings={bookings} />
      )}

      {/* Completed / Past Trip History */}
      {(activeTab === 'assigned' || activeTab === 'history' || activeTab === 'earnings') && (
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">Trip History</h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Completed and cancelled assignments with recorded trip timestamps.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setHistoryFilter('RECENT')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  historyFilter === 'RECENT'
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Recent ({recentHistoryTrips.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryFilter('ARCHIVED')}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
                  historyFilter === 'ARCHIVED'
                    ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                }`}
              >
                Archived ({archivedHistoryTrips.length})
              </button>
            </div>
          </div>

          {visibleHistoryTrips.length === 0 ? (
            <div className="px-4 sm:px-6 py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
              {historyFilter === 'ARCHIVED'
                ? 'No archived trips recorded yet.'
                : 'No completed or cancelled trips recorded yet.'}
            </div>
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
                {visibleHistoryTrips.map((booking) => (
                  <div key={booking.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {booking.referenceCode}
                        </div>
                        <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {booking.studentName}{' '}
                          <span className="font-mono text-zinc-500 dark:text-zinc-400 font-normal">
                            ({booking.studentNumber})
                          </span>
                        </div>
                      </div>
                      <BookingStatusText status={booking.status} />
                    </div>

                    <div className="text-zinc-700 dark:text-zinc-300">
                      {booking.pickupPoint} → {booking.destination}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {formatCurrencyPeso(booking.fareAmount)}
                        </span>
                        <PaymentStatusText
                          status={booking.paymentStatus}
                          method={booking.paymentMethod}
                        />
                      </div>
                      {booking.review ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                          <Star
                            className="w-3 h-3 fill-amber-500 text-amber-500"
                            aria-hidden="true"
                          />
                          <span>{booking.review.rating}/5</span>
                        </span>
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-500">No review</span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(booking)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View</span>
                      </button>
                      {booking.status === 'COMPLETED' &&
                        booking.paymentStatus === 'UNPAID' && (
                          <button
                            type="button"
                            onClick={() => {
                              setError(null);
                              setPaymentTarget(booking);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                          >
                            <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Mark Paid</span>
                          </button>
                        )}
                      {!booking.isArchived ? (
                        <button
                          type="button"
                          disabled={archivingId === booking.id}
                          onClick={() => handleArchiveTrip(booking)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors disabled:opacity-60"
                        >
                          <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{archivingId === booking.id ? 'Archiving...' : 'Archive'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={archivingId === booking.id}
                          onClick={() => handleUnarchiveTrip(booking)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 dark:text-rose-300 hover:bg-ssu-maroon-50 dark:hover:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 rounded-lg transition-colors disabled:opacity-60"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{archivingId === booking.id ? 'Restoring...' : 'Restore'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    <th className="py-3 px-6">Ref</th>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Pickup Point</th>
                    <th className="py-3 px-4">Destination</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Payment</th>
                    <th className="py-3 px-4">Feedback</th>
                    <th className="py-3 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
                  {visibleHistoryTrips.map((booking) => (
                    <tr key={booking.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/50 transition-colors">
                      <td className="py-3.5 px-6 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                        {booking.referenceCode}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">{booking.studentName}</div>
                        <div className="text-zinc-500 dark:text-zinc-400 font-mono mt-0.5">
                          {booking.studentNumber}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-sm text-zinc-900 dark:text-zinc-100">
                        {booking.pickupPoint}
                      </td>
                      <td className="py-3.5 px-4 text-sm text-zinc-900 dark:text-zinc-100">
                        {booking.destination}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <BookingStatusText status={booking.status} />
                        {booking.trip?.arrivedConfirmedAt && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            <span>Passenger confirmed arrival</span>
                          </div>
                        )}
                        {booking.trip?.actualSpeedKmh !== null &&
                          booking.trip?.actualSpeedKmh !== undefined && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                              <Gauge className="w-3 h-3 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                              <span>
                                {booking.trip.averageSpeedKmh ?? booking.trip.actualSpeedKmh}{' '}
                                km/h
                              </span>
                            </div>
                          )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                            {formatCurrencyPeso(booking.fareAmount)}
                          </span>
                          <PaymentStatusText
                            status={booking.paymentStatus}
                            method={booking.paymentMethod}
                          />
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {formatPaymentMethod(booking.paymentMethod)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {booking.review ? (
                          <div>
                            <div className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                              <Star
                                className="w-3 h-3 fill-amber-500 text-amber-500"
                                aria-hidden="true"
                              />
                              <span>{booking.review.rating}/5</span>
                            </div>
                            {booking.review.comment && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[160px] mt-0.5">
                                “{booking.review.comment}”
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-500">No review</span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDetailTarget(booking)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>View</span>
                          </button>
                          {booking.status === 'COMPLETED' &&
                            booking.paymentStatus === 'UNPAID' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setError(null);
                                  setPaymentTarget(booking);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                              >
                                <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Mark Paid</span>
                              </button>
                            )}
                          {!booking.isArchived ? (
                            <button
                              type="button"
                              disabled={archivingId === booking.id}
                              onClick={() => handleArchiveTrip(booking)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {archivingId === booking.id ? 'Archiving...' : 'Archive'}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={archivingId === booking.id}
                              onClick={() => handleUnarchiveTrip(booking)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 dark:text-rose-300 hover:bg-ssu-maroon-50 dark:hover:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {archivingId === booking.id ? 'Restoring...' : 'Restore'}
                              </span>
                            </button>
                          )}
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
      )}

      {/* Passenger Reviews & Rating Breakdown Section */}
      {(activeTab === 'assigned' || activeTab === 'reviews') && (
        <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Driver Ratings &amp; Passenger Feedback
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Star ratings and written feedback submitted by commuters after completed trips.
              </p>
            </div>
            {reviewSummary.averageRating !== null && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                <Star
                  className="w-4 h-4 fill-amber-500 text-amber-500"
                  aria-hidden="true"
                />
                <span>{reviewSummary.averageRating.toFixed(1)} / 5.0</span>
                <span className="text-zinc-500 dark:text-zinc-400 font-normal">
                  ({reviewSummary.reviewCount} review{reviewSummary.reviewCount === 1 ? '' : 's'})
                </span>
              </div>
            )}
          </div>

          {reviewSummary.reviewCount > 0 && (
            <div className="px-4 sm:px-6 py-4 bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
              <div className="md:col-span-4 flex items-center gap-4">
                <div className="text-3xl font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {reviewSummary.averageRating?.toFixed(1) ?? '0.0'}
                </div>
                <div>
                  <div className="inline-flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-4 h-4 ${
                          star <= Math.round(reviewSummary.averageRating ?? 0)
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-zinc-300 dark:text-zinc-600'
                        }`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                    Based on {reviewSummary.reviewCount} trip rating
                    {reviewSummary.reviewCount === 1 ? '' : 's'}
                  </div>
                </div>
              </div>

              <div className="md:col-span-8 space-y-1.5">
                {[5, 4, 3, 2, 1].map((stars) => {
                  const count = reviewSummary.reviews.filter(
                    (r) => r.rating === stars,
                  ).length;
                  const pct =
                    reviewSummary.reviewCount > 0
                      ? Math.round((count / reviewSummary.reviewCount) * 100)
                      : 0;
                  return (
                    <div key={stars} className="flex items-center gap-2.5 text-xs">
                      <span className="w-8 font-mono text-zinc-600 dark:text-zinc-400 tabular-nums">
                        {stars}★
                      </span>
                      <div className="flex-1 h-2 bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="w-8 text-right font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {count}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {reviewSummary.reviews.length === 0 ? (
            <div className="px-4 sm:px-6 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No passenger reviews submitted yet.
            </div>
          ) : (
            <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {reviewSummary.reviews.map((review) => (
                <div key={review.id} className="px-4 sm:px-6 py-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= review.rating
                                ? 'fill-amber-500 text-amber-500'
                                : 'text-zinc-200 dark:text-zinc-700'
                            }`}
                            aria-hidden="true"
                          />
                        ))}
                      </div>
                      <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        {review.referenceCode}
                      </span>
                      <span className="text-zinc-500 dark:text-zinc-400">by {review.studentName}</span>
                    </div>
                    <span className="text-zinc-400 dark:text-zinc-500 tabular-nums">
                      {formatDateTime(review.createdAt)}
                    </span>
                  </div>
                  <div className="text-zinc-500 dark:text-zinc-400 mt-1">{review.routeLabel}</div>
                  {review.comment && (
                    <p className="mt-2 text-zinc-700 dark:text-zinc-300 leading-relaxed">{review.comment}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <BookingDetailModal
        booking={detailTarget}
        onClose={() => setDetailTarget(null)}
        onMarkCompleted={
          detailTarget?.status === 'IN_PROGRESS' &&
          Boolean(detailTarget.trip?.driverDroppedOffAt) &&
          (!detailTarget.trip?.dropoffIssueReportedAt ||
            detailTarget.trip.driverDroppedOffAt! >=
              detailTarget.trip.dropoffIssueReportedAt)
            ? (b) => handleMarkBookingCompleted(b.id)
            : undefined
        }
        onArchive={handleArchiveTrip}
        onUnarchive={handleUnarchiveTrip}
        onRecordPayment={(b) => {
          setDetailTarget(null);
          setPaymentTarget(b);
        }}
        archiving={archivingId !== null && detailTarget?.id === archivingId}
        completing={
          updatingBookingId !== null && detailTarget?.id === updatingBookingId
        }
      />

      <PaymentModal
        booking={paymentTarget}
        actorRole="DRIVER"
        onClose={() => setPaymentTarget(null)}
        onSaved={async (updated) => {
          if (detailTarget?.id === updated.id) {
            setDetailTarget(updated);
          }
          await onRefresh();
        }}
      />
    </div>
  );
}
