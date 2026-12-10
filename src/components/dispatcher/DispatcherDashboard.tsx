import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Navigation, Star, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import type {
  DriverAvailability,
  DriverQueueItem,
  EnrichedBooking,
  SosAlertView,
  UserRecordView,
} from '../../types/etoda';
import { BookingDetailModal } from '../common/BookingDetailModal';
import { BulanMapPanel } from '../common/BulanMapPanel';
import { PaymentModal } from '../common/PaymentModal';
import { formatCurrencyPeso, formatDateTime } from '../common/StatusText';
import { TricycleIcon } from '../common/TricycleIcon';
import { AssignDriverModal, ReasonActionModal } from './DispatchModals';
import { DispatcherSosAlertsBanner } from './DispatcherSosAlertsBanner';
import { DispatchQueueTable } from './DispatchQueueTable';
import { DispatcherTransitView } from './DispatcherTransitView';
import { DriverQueueTable } from './DriverQueueTable';
import { DriverReviewModal } from './DriverReviewModal';
import { UserRecordsTable } from './UserRecordsTable';

interface DispatcherDashboardProps {
  activeTab: string;
  currentUserId?: number;
  bookings: EnrichedBooking[];
  drivers: DriverQueueItem[];
  users: UserRecordView[];
  sosAlerts?: SosAlertView[];
  onRefresh: () => Promise<void>;
  onNavigateTab?: (tabId: string) => void;
}

export function DispatcherDashboard({
  activeTab,
  currentUserId,
  bookings,
  drivers,
  users,
  sosAlerts = [],
  onRefresh,
  onNavigateTab,
}: DispatcherDashboardProps) {
  const [actionError, setActionError] = useState<string | null>(null);
  const [detailTarget, setDetailTarget] = useState<EnrichedBooking | null>(null);

  const [assignTarget, setAssignTarget] = useState<EnrichedBooking | null>(null);
  const [selectedDriverId, setSelectedDriverId] = useState<number | ''>('');
  const [assigning, setAssigning] = useState(false);

  const [reasonModal, setReasonModal] = useState<{
    type: 'reject' | 'cancel-assignment';
    booking: EnrichedBooking;
  } | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [submittingReason, setSubmittingReason] = useState(false);

  const [togglingDriverId, setTogglingDriverId] = useState<number | null>(null);
  const [completingId, setCompletingId] = useState<number | null>(null);
  const [archivingId, setArchivingId] = useState<number | null>(null);
  const [archivingAll, setArchivingAll] = useState(false);
  const [focusedPickup, setFocusedPickup] = useState<string | null>(null);
  const [transitBookingId, setTransitBookingId] = useState<number | null>(null);

  const [reviewDriverId, setReviewDriverId] = useState<number | null>(null);
  const [deletingReviewId, setDeletingReviewId] = useState<number | null>(null);
  const [deleteBookingTarget, setDeleteBookingTarget] = useState<EnrichedBooking | null>(null);
  const [deletingBooking, setDeletingBooking] = useState(false);
  const [deleteDriverTarget, setDeleteDriverTarget] = useState<DriverQueueItem | null>(null);
  const [deletingDriver, setDeletingDriver] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<EnrichedBooking | null>(null);

  const [reviewRatingFilter, setReviewRatingFilter] = useState<'ALL' | '5' | '4' | 'LOW'>('ALL');

  const reviewDriver = useMemo(
    () => drivers.find((d) => d.id === reviewDriverId) || null,
    [drivers, reviewDriverId],
  );

  const allDriverReviews = useMemo(() => {
    const flattened = drivers.flatMap((d) =>
      d.reviews.map((review) => ({
        ...review,
        driverName: d.fullName,
        driverLicenseNumber: d.licenseNumber,
      })),
    );
    flattened.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
    if (reviewRatingFilter === '5') {
      return flattened.filter((r) => r.rating === 5);
    }
    if (reviewRatingFilter === '4') {
      return flattened.filter((r) => r.rating === 4);
    }
    if (reviewRatingFilter === 'LOW') {
      return flattened.filter((r) => r.rating <= 3);
    }
    return flattened;
  }, [drivers, reviewRatingFilter]);

  const availableDrivers = useMemo(
    () => drivers.filter((d) => d.availability === 'AVAILABLE'),
    [drivers],
  );

  const stats = useMemo(() => {
    const pending = bookings.filter((b) => !b.isArchived && b.status === 'PENDING').length;
    const active = bookings.filter(
      (b) => !b.isArchived && (b.status === 'ASSIGNED' || b.status === 'IN_PROGRESS'),
    ).length;
    const completed = bookings.filter((b) => b.status === 'COMPLETED').length;
    const archived = bookings.filter((b) => b.isArchived).length;
    const collectedFare = bookings
      .filter((b) => b.paymentStatus === 'PAID')
      .reduce((sum, b) => sum + (b.fareAmount || 0), 0);
    return {
      pending,
      active,
      availableDrivers: availableDrivers.length,
      totalDrivers: drivers.length,
      completed,
      archived,
      collectedFare,
    };
  }, [bookings, availableDrivers.length, drivers.length]);

  async function handleAssignSubmit(e: FormEvent) {
    e.preventDefault();
    if (!assignTarget || !selectedDriverId) return;
    setAssigning(true);
    setActionError(null);
    try {
      await api.assignDriver(assignTarget.id, Number(selectedDriverId));
      setAssignTarget(null);
      setSelectedDriverId('');
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to assign driver.');
    } finally {
      setAssigning(false);
    }
  }

  async function handleReasonSubmit(e: FormEvent) {
    e.preventDefault();
    if (!reasonModal) return;
    setSubmittingReason(true);
    setActionError(null);
    try {
      if (reasonModal.type === 'reject') {
        await api.rejectBooking(reasonModal.booking.id, reasonText);
      } else {
        await api.cancelAssignment(reasonModal.booking.id, reasonText);
      }
      setReasonModal(null);
      setReasonText('');
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setSubmittingReason(false);
    }
  }

  async function handleToggleDriverAvailability(
    driverId: number,
    next: DriverAvailability,
  ) {
    setTogglingDriverId(driverId);
    setActionError(null);
    try {
      await api.setDispatchDriverAvailability(driverId, next);
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update driver availability.',
      );
    } finally {
      setTogglingDriverId(null);
    }
  }

  async function handleMarkCompleted(booking: EnrichedBooking) {
    setCompletingId(booking.id);
    setActionError(null);
    try {
      const updated = await api.markDispatchBookingCompleted(booking.id);
      if (detailTarget?.id === booking.id) {
        setDetailTarget(updated);
      }
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to mark booking as completed.',
      );
    } finally {
      setCompletingId(null);
    }
  }

  async function handleArchiveBooking(booking: EnrichedBooking) {
    setArchivingId(booking.id);
    setActionError(null);
    try {
      const updated = await api.archiveBooking(booking.id);
      if (detailTarget?.id === booking.id) {
        setDetailTarget(updated);
      }
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to archive transaction.');
    } finally {
      setArchivingId(null);
    }
  }

  async function handleUnarchiveBooking(booking: EnrichedBooking) {
    setArchivingId(booking.id);
    setActionError(null);
    try {
      const updated = await api.unarchiveBooking(booking.id);
      if (detailTarget?.id === booking.id) {
        setDetailTarget(updated);
      }
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to restore transaction.');
    } finally {
      setArchivingId(null);
    }
  }

  async function handleArchiveAllClosed() {
    setArchivingAll(true);
    setActionError(null);
    try {
      await api.archiveClosedBookings();
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to archive closed transactions.');
    } finally {
      setArchivingAll(false);
    }
  }

  async function confirmDeleteBooking() {
    if (!deleteBookingTarget) return;
    setDeletingBooking(true);
    setActionError(null);
    try {
      await api.deleteBooking(deleteBookingTarget.id);
      if (detailTarget?.id === deleteBookingTarget.id) {
        setDetailTarget(null);
      }
      setDeleteBookingTarget(null);
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete booking record.',
      );
    } finally {
      setDeletingBooking(false);
    }
  }

  async function confirmDeleteDriver() {
    if (!deleteDriverTarget) return;
    setDeletingDriver(true);
    setActionError(null);
    try {
      await api.deleteDriver(deleteDriverTarget.id);
      if (reviewDriverId === deleteDriverTarget.id) {
        setReviewDriverId(null);
      }
      setDeleteDriverTarget(null);
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete driver record.',
      );
    } finally {
      setDeletingDriver(false);
    }
  }

  async function handleDeleteReview(reviewId: number) {
    setDeletingReviewId(reviewId);
    setActionError(null);
    try {
      await api.deleteDriverReview(reviewId);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete review.');
    } finally {
      setDeletingReviewId(null);
    }
  }

  return (
    <div className="space-y-6">
      <DispatcherSosAlertsBanner alerts={sosAlerts} onUpdated={onRefresh} />

      {/* 4-Column Tabular KPI Strip */}
      <div className="bg-zinc-200 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px">
        <div className="p-4 sm:p-5 bg-amber-50 dark:bg-amber-950/60 border-l-4 border-l-amber-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-amber-900 dark:text-amber-200">Pending Queue</div>
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0"
            >
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-amber-800 dark:text-amber-200 tabular-nums">
            {stats.pending}
          </div>
          <div className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-300/80">Awaiting driver dispatch</div>
        </div>
        <div className="p-4 sm:p-5 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/75 border-l-4 border-l-ssu-maroon-700 dark:border-l-rose-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-ssu-maroon-900 dark:text-rose-200">Active Trips</div>
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-ssu-maroon-700 text-white flex items-center justify-center shrink-0"
            >
              <Navigation className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-ssu-maroon-800 dark:text-rose-200 tabular-nums">
            {stats.active}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ssu-maroon-800/80 dark:text-rose-200/80">
            <span>Assigned or in progress</span>
            {onNavigateTab && activeTab !== 'transit' && (
              <button
                type="button"
                onClick={() => onNavigateTab('transit')}
                className="font-semibold text-ssu-maroon-700 dark:text-rose-300 hover:text-ssu-maroon-900 dark:hover:text-rose-200 underline underline-offset-2 whitespace-nowrap"
              >
                View Transit
              </button>
            )}
          </div>
        </div>
        <div className="p-4 sm:p-5 bg-emerald-50 dark:bg-emerald-950/60 border-l-4 border-l-emerald-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">Available Drivers</div>
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0"
            >
              <TricycleIcon className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
            {stats.availableDrivers}{' '}
            <span className="text-sm font-normal text-emerald-700/70 dark:text-emerald-300/75">
              / {stats.totalDrivers}
            </span>
          </div>
          <div className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-300/80">Ready in TODA queue</div>
        </div>
        <div className="p-4 sm:p-5 bg-sky-50 dark:bg-sky-950/70 border-l-4 border-l-sky-600 dark:border-l-sky-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-semibold text-sky-900 dark:text-sky-200">Completed Trips</div>
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-sky-900 dark:text-sky-200 tabular-nums">
            {stats.completed}
          </div>
          <div className="mt-0.5 text-xs text-sky-800/80 dark:text-sky-300/80 tabular-nums">
            {formatCurrencyPeso(stats.collectedFare)} collected ·{' '}
            {stats.archived > 0
              ? `${stats.archived} archived`
              : `${bookings.length} records`}
          </div>
        </div>
      </div>

      {/* No-Driver-Available Operational Notice */}
      {stats.availableDrivers === 0 && stats.pending > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-xl px-5 py-4 flex items-start gap-3">
          <AlertTriangle
            className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <span className="font-semibold">No drivers currently AVAILABLE.</span> Pending
            bookings will remain in <span className="font-mono font-semibold">PENDING</span>{' '}
            status until a driver becomes available in the Driver Queue.
          </div>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="p-3.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 rounded-lg"
        >
          {actionError}
        </div>
      )}

      {activeTab === 'queue' && (
        <DispatchQueueTable
          bookings={bookings}
          archivingId={archivingId}
          archivingAll={archivingAll}
          completingId={completingId}
          onInspect={(b) => setDetailTarget(b)}
          onRecordPayment={(b) => {
            setActionError(null);
            setPaymentTarget(b);
          }}
          onAssign={(b) => {
            setActionError(null);
            setAssignTarget(b);
            setSelectedDriverId(availableDrivers[0]?.id || '');
          }}
          onReject={(b) => {
            setActionError(null);
            setReasonText('');
            setReasonModal({ type: 'reject', booking: b });
          }}
          onCancelAssignment={(b) => {
            setActionError(null);
            setReasonText('');
            setReasonModal({ type: 'cancel-assignment', booking: b });
          }}
          onMarkCompleted={handleMarkCompleted}
          onArchive={handleArchiveBooking}
          onUnarchive={handleUnarchiveBooking}
          onArchiveAllClosed={handleArchiveAllClosed}
          onViewTransit={(b) => {
            setTransitBookingId(b.id);
            onNavigateTab?.('transit');
          }}
          onDelete={(b) => {
            setActionError(null);
            setDeleteBookingTarget(b);
          }}
        />
      )}

      {activeTab === 'transit' && (
        <DispatcherTransitView
          bookings={bookings}
          initialBookingId={transitBookingId}
          completingId={completingId}
          onInspect={(b) => setDetailTarget(b)}
          onMarkCompleted={handleMarkCompleted}
          onCancelAssignment={(b) => {
            setActionError(null);
            setReasonText('');
            setReasonModal({ type: 'cancel-assignment', booking: b });
          }}
        />
      )}

      {activeTab === 'drivers' && (
        <DriverQueueTable
          drivers={drivers}
          togglingDriverId={togglingDriverId}
          onToggleAvailability={handleToggleDriverAvailability}
          onReviewDriver={(d) => {
            setActionError(null);
            setReviewDriverId(d.id);
          }}
          onDeleteDriver={(d) => {
            setActionError(null);
            setDeleteDriverTarget(d);
          }}
        />
      )}

      {activeTab === 'reviews' && (
        <div className="space-y-6">
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Driver Ratings Overview
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Select a driver to inspect trip reviews, ratings, and queue status.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-4 sm:p-6">
              {drivers.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setReviewDriverId(d.id);
                  }}
                  className="text-left p-4 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-ssu-maroon-700 dark:hover:border-rose-500 hover:bg-ssu-maroon-50/30 dark:hover:bg-ssu-maroon-950/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {d.fullName}
                      </div>
                      <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {d.licenseNumber}
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1 text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums shrink-0">
                      <Star
                        className={`w-3.5 h-3.5 ${
                          d.averageRating !== null
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-zinc-300 dark:text-zinc-600'
                        }`}
                        aria-hidden="true"
                      />
                      <span>
                        {d.averageRating !== null ? d.averageRating.toFixed(1) : 'N/A'}
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    <span>
                      {d.reviewCount} review{d.reviewCount === 1 ? '' : 's'}
                    </span>
                    <span>{d.completedTrips} completed trips</span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Commuter Feedback Feed
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  All passenger star ratings and written feedback across TODA drivers.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg self-start sm:self-auto max-w-full overflow-x-auto">
                {(
                  [
                    { id: 'ALL', label: 'All Ratings' },
                    { id: '5', label: '5 Stars' },
                    { id: '4', label: '4 Stars' },
                    { id: 'LOW', label: '1–3 Stars' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setReviewRatingFilter(tab.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      reviewRatingFilter === tab.id
                        ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {allDriverReviews.length === 0 ? (
              <div className="px-4 sm:px-6 py-12 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No commuter feedback matches this rating filter yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {allDriverReviews.map((review) => (
                  <div key={review.id} className="px-4 sm:px-6 py-4 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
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
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {review.driverName}
                          </span>
                          <span className="font-mono text-zinc-500 dark:text-zinc-400">
                            ({review.driverLicenseNumber})
                          </span>
                          <span className="font-mono font-semibold text-zinc-700 dark:text-zinc-300">
                            · {review.referenceCode}
                          </span>
                        </div>
                        <div className="text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                          {review.routeLabel} · by {review.studentName} ·{' '}
                          {formatDateTime(review.createdAt)}
                        </div>
                      </div>

                      <div className="inline-flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setReviewDriverId(review.driverId);
                          }}
                          className="px-2.5 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md transition-colors"
                        >
                          Inspect Driver
                        </button>
                        <button
                          type="button"
                          disabled={deletingReviewId === review.id}
                          onClick={() => void handleDeleteReview(review.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-md transition-colors disabled:opacity-60"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {deletingReviewId === review.id ? 'Removing...' : 'Delete'}
                          </span>
                        </button>
                      </div>
                    </div>
                    {review.comment && (
                      <p className="mt-2 text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        {review.comment}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'users' && (
        <UserRecordsTable
          users={users}
          currentUserId={currentUserId}
          onRefresh={onRefresh}
        />
      )}

      {activeTab === 'map' && (
        <div className="space-y-4">
          <BulanMapPanel
            title="Bulan, Sorsogon Dispatch Coverage & Zone Map"
            subtitle="Inspect Zone 1–8, Managa-naga, Obrero, Libertad, San Vicente, Immaculate, Villa Las Palmas, SorSU Campus, and town terminals."
            heightClassName="h-[280px] sm:h-[380px] lg:h-[460px]"
            focusQuery={focusedPickup}
          />
          {bookings.length > 0 && (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                Locate Booking Pickup Point in Bulan
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {bookings
                  .filter(
                    (b) =>
                      b.status === 'PENDING' ||
                      b.status === 'ASSIGNED' ||
                      b.status === 'IN_PROGRESS',
                  )
                  .slice(0, 9)
                  .map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setFocusedPickup(b.pickupPoint)}
                      className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${
                        focusedPickup === b.pickupPoint
                          ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-900 dark:text-rose-200'
                          : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                          {b.referenceCode}
                        </span>
                        <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                          {b.status}
                        </span>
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

      <BookingDetailModal
        booking={detailTarget}
        onClose={() => setDetailTarget(null)}
        onMarkCompleted={handleMarkCompleted}
        onArchive={handleArchiveBooking}
        onUnarchive={handleUnarchiveBooking}
        onRecordPayment={(b) => {
          setDetailTarget(null);
          setPaymentTarget(b);
        }}
        onDelete={(b) => {
          setActionError(null);
          setDeleteBookingTarget(b);
        }}
        archiving={archivingId !== null && detailTarget?.id === archivingId}
        completing={completingId !== null && detailTarget?.id === completingId}
      />

      <PaymentModal
        booking={paymentTarget}
        actorRole="DISPATCHER"
        onClose={() => setPaymentTarget(null)}
        onSaved={async (updated) => {
          if (detailTarget?.id === updated.id) {
            setDetailTarget(updated);
          }
          await onRefresh();
        }}
      />

      <DriverReviewModal
        driver={reviewDriver}
        bookings={bookings}
        togglingAvailability={
          togglingDriverId !== null && reviewDriver?.id === togglingDriverId
        }
        deletingDriver={deletingDriver}
        deletingReviewId={deletingReviewId}
        onClose={() => setReviewDriverId(null)}
        onToggleAvailability={handleToggleDriverAvailability}
        onDeleteDriver={(d) => {
          setActionError(null);
          setDeleteDriverTarget(d);
        }}
        onDeleteReview={handleDeleteReview}
      />

      <AssignDriverModal
        booking={assignTarget}
        availableDrivers={availableDrivers}
        selectedDriverId={selectedDriverId}
        assigning={assigning}
        onSelectDriver={setSelectedDriverId}
        onClose={() => setAssignTarget(null)}
        onSubmit={handleAssignSubmit}
      />

      <ReasonActionModal
        modal={reasonModal}
        reasonText={reasonText}
        submitting={submittingReason}
        onChangeReason={setReasonText}
        onClose={() => setReasonModal(null)}
        onSubmit={handleReasonSubmit}
      />

      {/* Delete Booking Confirmation Modal */}
      {deleteBookingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
          <div
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-label="Delete transaction confirmation"
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Delete transaction {deleteBookingTarget.referenceCode}?
            </h3>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              This permanently removes the booking from{' '}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {deleteBookingTarget.pickupPoint}
              </span>{' '}
              to{' '}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {deleteBookingTarget.destination}
              </span>{' '}
              and its trip history. This action cannot be undone.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteBookingTarget(null)}
                disabled={deletingBooking}
                className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteBooking}
                disabled={deletingBooking}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-60"
              >
                {deletingBooking ? 'Deleting...' : 'Delete Transaction'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Driver Confirmation Modal */}
      {deleteDriverTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
          <div
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-label="Delete driver confirmation"
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Delete driver {deleteDriverTarget.fullName}?
            </h3>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              This permanently removes driver account{' '}
              <span className="font-mono text-zinc-900 dark:text-zinc-100">{deleteDriverTarget.licenseNumber}</span> (
              {deleteDriverTarget.email}) from the TODA queue.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteDriverTarget(null)}
                disabled={deletingDriver}
                className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteDriver}
                disabled={deletingDriver}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-60"
              >
                {deletingDriver ? 'Deleting...' : 'Delete Driver'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
