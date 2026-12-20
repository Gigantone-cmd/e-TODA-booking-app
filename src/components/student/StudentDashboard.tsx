import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Banknote,
  CheckCircle2,
  ClipboardList,
  Clock,
  Eye,
  Gauge,
  GraduationCap,
  MapPin,
  Navigation,
  Search,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import { api } from '../../api/client';
import type {
  BookingStatus,
  DriverQueueItem,
  EnrichedBooking,
  SosAlertView,
  StudentProfile,
} from '../../types/etoda';
import { BookingDetailModal } from '../common/BookingDetailModal';
import { BulanMapPanel } from '../common/BulanMapPanel';
import { PaymentModal } from '../common/PaymentModal';
import { SosEmergencyControl } from '../common/SosEmergencyControl';
import {
  BookingStatusText,
  PaymentStatusText,
  formatCurrencyPeso,
  formatDateTime,
  formatPaymentMethod,
} from '../common/StatusText';
import { BookingForm } from './BookingForm';
import {
  FareMatrixCalculator,
  type CalculatorBookingPrefill,
} from './FareMatrixCalculator';
import { estimateBulanTravelTime } from '../../../shared/bulanFares';

type StudentFilter = 'ALL' | BookingStatus | 'ARCHIVED';

const ARCHIVABLE_STATUSES = new Set<BookingStatus>([
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
]);

const STAR_RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very Good',
  5: 'Excellent',
};

interface StudentDashboardProps {
  activeTab: string;
  studentProfile: StudentProfile | null;
  bookings: EnrichedBooking[];
  sosAlerts?: SosAlertView[];
  onRefresh: () => Promise<void>;
  onNavigateTab?: (tabId: string) => void;
}

export function StudentDashboard({
  activeTab,
  studentProfile,
  bookings,
  sosAlerts = [],
  onRefresh,
  onNavigateTab,
}: StudentDashboardProps) {
  const [statusFilter, setStatusFilter] = useState<StudentFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [cancelTarget, setCancelTarget] = useState<EnrichedBooking | null>(null);
  const [detailTarget, setDetailTarget] = useState<EnrichedBooking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [archivingId, setArchivingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EnrichedBooking | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<EnrichedBooking | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [inlineBookingId, setInlineBookingId] = useState<number | null>(null);
  const [inlineRating, setInlineRating] = useState<number>(5);
  const [inlineHoverRating, setInlineHoverRating] = useState<number | null>(null);
  const [inlineComment, setInlineComment] = useState('');
  const [inlineReviewError, setInlineReviewError] = useState<string | null>(null);
  const [inlineReviewSuccess, setInlineReviewSuccess] = useState<string | null>(null);
  const [submittingInlineReview, setSubmittingInlineReview] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<EnrichedBooking | null>(null);
  const [confirmingArrivalId, setConfirmingArrivalId] = useState<number | null>(null);
  const [dropoffTarget, setDropoffTarget] = useState<EnrichedBooking | null>(null);
  const [dropoffIssueMode, setDropoffIssueMode] = useState(false);
  const [dropoffIssueNote, setDropoffIssueNote] = useState('');
  const [dropoffError, setDropoffError] = useState<string | null>(null);
  const [submittingDropoffIssue, setSubmittingDropoffIssue] = useState(false);
  const [publicDrivers, setPublicDrivers] = useState<DriverQueueItem[]>([]);
  const [driverSearch, setDriverSearch] = useState('');
  const [expandedDriverIds, setExpandedDriverIds] = useState<Record<number, boolean>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [focusedPickup, setFocusedPickup] = useState<string | null>(null);
  const [bookingPrefill, setBookingPrefill] =
    useState<CalculatorBookingPrefill | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hasInProgressBooking = useMemo(
    () => bookings.some((b) => !b.isArchived && b.status === 'IN_PROGRESS'),
    [bookings],
  );

  useEffect(() => {
    if (!hasInProgressBooking) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [hasInProgressBooking]);

  const upcomingOrActiveTrips = useMemo(
    () =>
      bookings.filter(
        (b) =>
          !b.isArchived &&
          (b.status === 'IN_PROGRESS' ||
            b.status === 'ASSIGNED' ||
            b.status === 'PENDING'),
      ),
    [bookings],
  );

  const pendingDropoffConfirmations = useMemo(
    () =>
      bookings.filter(
        (b) =>
          !b.isArchived &&
          b.status === 'IN_PROGRESS' &&
          !b.trip?.arrivedConfirmedAt &&
          Boolean(b.trip?.driverDroppedOffAt) &&
          !b.trip?.dropoffIssueNote,
      ),
    [bookings],
  );

  const unreviewedCompletedBookings = useMemo(
    () =>
      bookings.filter(
        (b) => b.status === 'COMPLETED' && Boolean(b.driverName) && !b.review,
      ),
    [bookings],
  );

  const selectedInlineBooking = useMemo(
    () =>
      unreviewedCompletedBookings.find((b) => b.id === inlineBookingId) ??
      unreviewedCompletedBookings[0] ??
      null,
    [unreviewedCompletedBookings, inlineBookingId],
  );

  useEffect(() => {
    let active = true;
    api
      .listPublicDriverRatings()
      .then((list) => {
        if (active) setPublicDrivers(list);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [bookings]);

  const archivedCount = useMemo(
    () => bookings.filter((b) => b.isArchived).length,
    [bookings],
  );

  const stats = useMemo(() => {
    const pending = bookings.filter((b) => !b.isArchived && b.status === 'PENDING').length;
    const active = bookings.filter(
      (b) => !b.isArchived && (b.status === 'ASSIGNED' || b.status === 'IN_PROGRESS'),
    ).length;
    const completed = bookings.filter((b) => b.status === 'COMPLETED').length;
    const unpaidCount = bookings.filter(
      (b) =>
        b.status !== 'CANCELLED' &&
        b.status !== 'REJECTED' &&
        b.paymentStatus === 'UNPAID',
    ).length;
    return { pending, active, completed, unpaidCount, total: bookings.length };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter === 'ARCHIVED') {
        if (!b.isArchived) return false;
      } else {
        if (b.isArchived) return false;
        if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      }
      if (!q) return true;
      return (
        b.referenceCode.toLowerCase().includes(q) ||
        b.pickupPoint.toLowerCase().includes(q) ||
        b.destination.toLowerCase().includes(q) ||
        (b.driverName || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, statusFilter, searchQuery]);

  function openDropoffConfirmation(
    booking: EnrichedBooking,
    initialIssueMode = false,
  ) {
    setDetailTarget(null);
    setDropoffTarget(booking);
    setDropoffIssueMode(initialIssueMode);
    setDropoffIssueNote('');
    setDropoffError(null);
  }

  async function confirmSafeDropoff(target: EnrichedBooking | null = dropoffTarget) {
    if (!target) return;
    setConfirmingArrivalId(target.id);
    setDropoffError(null);
    setActionError(null);
    try {
      const updated = await api.confirmArrived(target.id);
      if (detailTarget?.id === target.id) {
        setDetailTarget(updated);
      }
      setDropoffTarget(null);
      await onRefresh();
      if (!updated.review && updated.driverName) {
        openReviewModal(updated);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to confirm safe drop-off.';
      if (dropoffTarget?.id === target.id) {
        setDropoffError(message);
      } else {
        setActionError(message);
      }
    } finally {
      setConfirmingArrivalId(null);
    }
  }

  async function submitDropoffIssue(e: FormEvent) {
    e.preventDefault();
    if (!dropoffTarget) return;
    setSubmittingDropoffIssue(true);
    setDropoffError(null);
    try {
      const updated = await api.reportDropoffIssue(dropoffTarget.id, dropoffIssueNote);
      if (detailTarget?.id === dropoffTarget.id) {
        setDetailTarget(updated);
      }
      setDropoffTarget(null);
      await onRefresh();
    } catch (err) {
      setDropoffError(
        err instanceof Error ? err.message : 'Unable to submit drop-off issue.',
      );
    } finally {
      setSubmittingDropoffIssue(false);
    }
  }

  async function confirmCancelBooking() {
    if (!cancelTarget) return;
    setCancelling(true);
    setActionError(null);
    try {
      await api.cancelBooking(cancelTarget.id);
      setCancelTarget(null);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to cancel booking.');
    } finally {
      setCancelling(false);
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

  async function confirmDeleteBooking() {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    try {
      await api.deleteBooking(deleteTarget.id);
      if (detailTarget?.id === deleteTarget.id) {
        setDetailTarget(null);
      }
      setDeleteTarget(null);
      await onRefresh();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete booking.',
      );
    } finally {
      setDeleting(false);
    }
  }

  function openReviewModal(booking: EnrichedBooking) {
    setReviewTarget(booking);
    setReviewRating(5);
    setReviewComment('');
    setReviewError(null);
  }

  async function handleSubmitReview(e: FormEvent) {
    e.preventDefault();
    if (!reviewTarget) return;
    setSubmittingReview(true);
    setReviewError(null);
    try {
      const updated = await api.submitDriverReview(reviewTarget.id, {
        rating: reviewRating,
        comment: reviewComment,
      });
      if (detailTarget?.id === reviewTarget.id) {
        setDetailTarget(updated);
      }
      setReviewTarget(null);
      await onRefresh();
    } catch (err) {
      setReviewError(
        err instanceof Error ? err.message : 'Unable to submit driver review.',
      );
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleSubmitInlineReview(e: FormEvent) {
    e.preventDefault();
    if (!selectedInlineBooking) return;
    setSubmittingInlineReview(true);
    setInlineReviewError(null);
    setInlineReviewSuccess(null);
    const ratedTarget = selectedInlineBooking;
    const submittedStars = inlineRating;
    try {
      const updated = await api.submitDriverReview(ratedTarget.id, {
        rating: submittedStars,
        comment: inlineComment,
      });
      if (detailTarget?.id === ratedTarget.id) {
        setDetailTarget(updated);
      }
      setInlineBookingId(null);
      setInlineRating(5);
      setInlineHoverRating(null);
      setInlineComment('');
      setInlineReviewSuccess(
        `Thank you! Your ${submittedStars}/5 rating and feedback for ${
          ratedTarget.driverName || 'your driver'
        } (${ratedTarget.referenceCode}) has been submitted.`,
      );
      await onRefresh();
    } catch (err) {
      setInlineReviewError(
        err instanceof Error ? err.message : 'Unable to submit rating and feedback.',
      );
    } finally {
      setSubmittingInlineReview(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* 4-Column Tabular Summary Row */}
      <div className="bg-zinc-200 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px">
        <div className="p-4 sm:p-5 bg-sky-50 dark:bg-sky-950/70 border-l-4 border-l-sky-600 dark:border-l-sky-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-sky-950 dark:text-sky-100">Student Number</div>
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0"
            >
              <GraduationCap className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-1.5 text-lg font-bold font-mono text-sky-900 dark:text-sky-100 tabular-nums">
            {studentProfile?.studentNumber || 'N/A'}
          </div>
          <div className="mt-0.5 text-xs text-sky-800/80 dark:text-sky-300/80 truncate">
            {studentProfile?.pickupAddress || 'SorSU Bulan Campus'}
          </div>
        </div>
        <div className="p-4 sm:p-5 bg-amber-50 dark:bg-amber-950/60 border-l-4 border-l-amber-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-amber-950 dark:text-amber-100">Pending Requests</div>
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
          <div className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-300/80">Awaiting dispatcher</div>
        </div>
        <div className="p-4 sm:p-5 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/75 border-l-4 border-l-ssu-maroon-700 dark:border-l-rose-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-ssu-maroon-950 dark:text-rose-100">
              Assigned / Active Trips
            </div>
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
          <div className="mt-0.5 text-xs text-ssu-maroon-800/80 dark:text-rose-200/80">
            Driver assigned or en route
          </div>
        </div>
        <div className="p-4 sm:p-5 bg-emerald-50 dark:bg-emerald-950/60 border-l-4 border-l-emerald-500 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-bold text-emerald-950 dark:text-emerald-100">Completed Trips</div>
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0"
            >
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="mt-1.5 text-2xl font-bold text-emerald-800 dark:text-emerald-200 tabular-nums">
            {stats.completed}
          </div>
          <div className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-300/80 tabular-nums">
            {stats.total} total · {stats.unpaidCount} unpaid
          </div>
        </div>
      </div>

      {/* Quick Roadside SOS Strip on non-booking tabs */}
      {activeTab !== 'book' && (
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-zinc-600 dark:text-zinc-300">
            <span className="font-semibold text-zinc-900 dark:text-zinc-100">
              Urgent Roadside Assistance:
            </span>{' '}
            Need immediate help during a ride? Alert TODA dispatchers right away.
          </div>
          <div className="self-start sm:self-auto shrink-0">
            <SosEmergencyControl
              role="STUDENT"
              bookings={bookings}
              sosAlerts={sosAlerts}
              defaultLocation={studentProfile?.pickupAddress || ''}
              onAlertSent={onRefresh}
              compact
            />
          </div>
        </div>
      )}

      {/* Advance Booking Form Section */}
      {activeTab === 'book' && (
        <BookingForm
          studentProfile={studentProfile}
          bookings={bookings}
          sosAlerts={sosAlerts}
          onCreated={onRefresh}
          prefillRoute={bookingPrefill}
          onPrefillConsumed={() => setBookingPrefill(null)}
          onOpenFareCalculator={
            onNavigateTab ? () => onNavigateTab('fares') : undefined
          }
        />
      )}

      {/* Fare Matrix & Estimated Fare Calculator Tab */}
      {activeTab === 'fares' && (
        <FareMatrixCalculator
          defaultPickup={studentProfile?.pickupAddress}
          onBookRoute={(prefill) => {
            setBookingPrefill(prefill);
            onNavigateTab?.('book');
          }}
        />
      )}

      {/* Bulan Campus & Pickup Map Tab */}
      {activeTab === 'map' && (
        <div className="space-y-4">
          <BulanMapPanel
            title="Bulan, Sorsogon Zones, Barangays & Pickup Map"
            subtitle="Locate Zone 1–8, Managa-naga, Obrero, Libertad, San Vicente, Immaculate, Villa Las Palmas, SorSU gates, and town terminals."
            heightClassName="h-[280px] sm:h-[380px] lg:h-[440px]"
            focusQuery={focusedPickup}
          />
          {bookings.length > 0 && (
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-3">
                Locate Your Booking Pickup Point on Map
              </div>
              <div className="flex flex-wrap gap-2">
                {bookings.slice(0, 6).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setFocusedPickup(b.pickupPoint)}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors text-left ${
                      focusedPickup === b.pickupPoint
                        ? 'border-ssu-maroon-700 dark:border-rose-500 bg-ssu-maroon-50 dark:bg-ssu-maroon-950/60 text-ssu-maroon-800 dark:text-rose-200 font-medium'
                        : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700'
                    }`}
                  >
                    <span className="font-mono font-semibold mr-1.5">
                      {b.referenceCode}
                    </span>
                    <span>
                      {b.pickupPoint} → {b.destination}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Driver Ratings & Feedback Section */}
      {activeTab === 'reviews' && (
        <div className="space-y-6">
          <section
            id="rate-and-feedback"
            className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Star className="w-4 h-4 fill-amber-500 text-amber-500" aria-hidden="true" />
                  <span>Rate &amp; Feedback</span>
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Rate your driver from 1 to 5 stars and leave comments or feedback after being dropped off and your trip is marked Completed.
                </p>
              </div>
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums shrink-0">
                {unreviewedCompletedBookings.length} completed ride
                {unreviewedCompletedBookings.length === 1 ? '' : 's'} ready to rate
              </span>
            </div>

            {inlineReviewSuccess && (
              <div className="mx-4 sm:mx-6 mt-5 p-3.5 text-xs text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{inlineReviewSuccess}</span>
              </div>
            )}

            {unreviewedCompletedBookings.length === 0 ? (
              <div className="px-4 sm:px-6 py-8 text-xs text-zinc-600 dark:text-zinc-400 space-y-2">
                <p className="font-medium text-zinc-900 dark:text-zinc-100">
                  No completed rides currently awaiting your rating &amp; feedback.
                </p>
                <p className="text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Once you have been dropped off at your booked destination and the trip is marked{' '}
                  <span className="font-semibold text-zinc-700 dark:text-zinc-200">Completed</span>, this form will
                  unlock so you can rate your driver (1–5 stars) and share service feedback.
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitInlineReview} className="p-4 sm:p-6 space-y-5">
                {unreviewedCompletedBookings.length > 1 && (
                  <div>
                    <label
                      htmlFor="inline-review-booking"
                      className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
                    >
                      Select Completed Ride to Rate
                    </label>
                    <select
                      id="inline-review-booking"
                      value={selectedInlineBooking?.id ?? ''}
                      onChange={(e) => {
                        setInlineBookingId(Number(e.target.value));
                        setInlineReviewError(null);
                        setInlineReviewSuccess(null);
                      }}
                      className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                    >
                      {unreviewedCompletedBookings.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.referenceCode} — {b.driverName} ({b.pickupPoint} → {b.destination})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedInlineBooking && (
                  <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {selectedInlineBooking.referenceCode}
                        </span>
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          Driver: {selectedInlineBooking.driverName}
                        </span>
                        {selectedInlineBooking.driverLicenseNumber && (
                          <span className="font-mono text-zinc-500 dark:text-zinc-400">
                            ({selectedInlineBooking.driverLicenseNumber})
                          </span>
                        )}
                      </div>
                      <div className="text-zinc-600 dark:text-zinc-400">
                        {selectedInlineBooking.pickupPoint} → {selectedInlineBooking.destination}
                      </div>
                    </div>
                    <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium tabular-nums shrink-0">
                      Completed{' '}
                      {formatDateTime(
                        selectedInlineBooking.trip?.arrivedConfirmedAt ||
                          selectedInlineBooking.trip?.completedAt ||
                          selectedInlineBooking.trip?.driverDroppedOffAt ||
                          selectedInlineBooking.scheduledAt,
                      )}
                    </div>
                  </div>
                )}

                {inlineReviewError && (
                  <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg">
                    {inlineReviewError}
                  </div>
                )}

                <div>
                  <div className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-2">
                    Driver Star Rating (1–5 Stars)
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      className="inline-flex items-center gap-1"
                      onMouseLeave={() => setInlineHoverRating(null)}
                    >
                      {[1, 2, 3, 4, 5].map((value) => {
                        const activeValue = inlineHoverRating ?? inlineRating;
                        return (
                          <button
                            key={value}
                            type="button"
                            onMouseEnter={() => setInlineHoverRating(value)}
                            onClick={() => setInlineRating(value)}
                            className="p-1.5 rounded-lg hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors"
                            aria-label={`Rate driver ${value} out of 5 stars`}
                          >
                            <Star
                              className={`w-7 h-7 transition-colors ${
                                value <= activeValue
                                  ? 'fill-amber-500 text-amber-500'
                                  : 'text-zinc-300 dark:text-zinc-600'
                              }`}
                            />
                          </button>
                        );
                      })}
                    </div>
                    <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums ml-1">
                      {inlineRating} / 5 — {STAR_RATING_LABELS[inlineRating]}
                    </span>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="inline-driver-feedback"
                    className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
                  >
                    Comments &amp; Feedback
                  </label>
                  <textarea
                    id="inline-driver-feedback"
                    rows={3}
                    maxLength={300}
                    value={inlineComment}
                    onChange={(e) => setInlineComment(e.target.value)}
                    placeholder="Share your experience with the driver's safety, punctuality, courtesy, and drop-off accuracy..."
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                  />
                  <div className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500 text-right tabular-nums">
                    {inlineComment.length}/300
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Your rating updates this driver&apos;s public service score for other commuters.
                  </span>
                  <button
                    type="submit"
                    disabled={submittingInlineReview || !selectedInlineBooking}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60"
                  >
                    <Star className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {submittingInlineReview ? 'Submitting...' : 'Submit Rate & Feedback'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </section>

          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Your Submitted Driver Ratings &amp; Feedback
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Reviews visible to your tricycle driver and TODA dispatchers.
                </p>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                {bookings.filter((b) => Boolean(b.review)).length} submitted
              </span>
            </div>

            {bookings.filter((b) => Boolean(b.review)).length === 0 ? (
              <div className="px-4 sm:px-6 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                You have not submitted any driver ratings yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {bookings
                  .filter((b) => Boolean(b.review))
                  .map((booking) => (
                    <div key={booking.id} className="px-4 sm:px-6 py-4 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <div className="inline-flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <Star
                                key={star}
                                className={`w-3.5 h-3.5 ${
                                  star <= (booking.review?.rating ?? 0)
                                    ? 'fill-amber-500 text-amber-500'
                                    : 'text-zinc-200 dark:text-zinc-700'
                                }`}
                                aria-hidden="true"
                              />
                            ))}
                          </div>
                          <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100">
                            {booking.referenceCode}
                          </span>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {booking.driverName}
                          </span>
                          {booking.driverLicenseNumber && (
                            <span className="font-mono text-zinc-500 dark:text-zinc-400">
                              ({booking.driverLicenseNumber})
                            </span>
                          )}
                        </div>
                        <span className="text-zinc-400 dark:text-zinc-500 tabular-nums">
                          {formatDateTime(booking.review?.createdAt)}
                        </span>
                      </div>
                      <div className="text-zinc-500 dark:text-zinc-400 mt-1">
                        {booking.pickupPoint} → {booking.destination}
                      </div>
                      <p className="mt-2 text-zinc-700 dark:text-zinc-300 leading-relaxed">
                        {booking.review?.comment || 'No written comment provided.'}
                      </p>
                    </div>
                  ))}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  Driver Performance &amp; Commuter Reviews
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Browse ratings and trip feedback from other commuters to see each TODA driver&apos;s service record.
                </p>
              </div>
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={driverSearch}
                  onChange={(e) => setDriverSearch(e.target.value)}
                  placeholder="Search driver or license..."
                  className="pl-8 pr-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 w-full sm:w-56"
                />
              </div>
            </div>

            {publicDrivers.length === 0 ? (
              <div className="px-4 sm:px-6 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No driver performance profiles available yet.
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {[...publicDrivers]
                  .filter((d) => {
                    const q = driverSearch.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      d.fullName.toLowerCase().includes(q) ||
                      d.licenseNumber.toLowerCase().includes(q)
                    );
                  })
                  .sort((a, b) => {
                    const ratingDiff = (b.averageRating ?? 0) - (a.averageRating ?? 0);
                    if (ratingDiff !== 0) return ratingDiff;
                    return b.reviewCount - a.reviewCount;
                  })
                  .map((driver) => (
                    <div key={driver.id} className="px-4 sm:px-6 py-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                              {driver.fullName}
                            </span>
                            <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                              {driver.licenseNumber}
                            </span>
                            <span
                              className={`text-[11px] font-semibold ${
                                driver.availability === 'AVAILABLE'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-zinc-500 dark:text-zinc-400'
                              }`}
                            >
                              · {driver.availability === 'AVAILABLE' ? 'Available' : 'Unavailable'}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                            {driver.completedTrips} completed trip
                            {driver.completedTrips === 1 ? '' : 's'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs tabular-nums">
                          <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 font-semibold text-amber-800 dark:text-amber-300">
                            <Star
                              className={`w-3.5 h-3.5 ${
                                driver.averageRating !== null
                                  ? 'fill-amber-500 text-amber-500'
                                  : 'text-zinc-300 dark:text-zinc-600'
                              }`}
                              aria-hidden="true"
                            />
                            <span>
                              {driver.averageRating !== null
                                ? `${driver.averageRating.toFixed(1)} / 5.0 (${driver.reviewCount} review${driver.reviewCount === 1 ? '' : 's'})`
                                : 'No ratings yet'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {driver.reviews.length > 0 ? (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            {(expandedDriverIds[driver.id]
                              ? driver.reviews
                              : driver.reviews.slice(0, 4)
                            ).map((rev) => (
                              <div
                                key={rev.id}
                                className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                                    <Star
                                      className="w-3 h-3 fill-amber-500 text-amber-500"
                                      aria-hidden="true"
                                    />
                                    <span>{rev.rating}/5</span>
                                    <span className="font-normal text-zinc-500 dark:text-zinc-400">
                                      · {rev.studentName}
                                    </span>
                                  </div>
                                  <span className="text-[11px] text-zinc-400 dark:text-zinc-500 tabular-nums">
                                    {formatDateTime(rev.createdAt)}
                                  </span>
                                </div>
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">{rev.routeLabel}</div>
                                <p className="text-zinc-700 dark:text-zinc-300 leading-relaxed">
                                  {rev.comment || 'No written comment provided.'}
                                </p>
                              </div>
                            ))}
                          </div>
                          {driver.reviews.length > 4 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedDriverIds((prev) => ({
                                  ...prev,
                                  [driver.id]: !prev[driver.id],
                                }))
                              }
                              className="text-xs font-semibold text-ssu-maroon-700 dark:text-rose-300 hover:text-ssu-maroon-800 dark:hover:text-rose-200 transition-colors"
                            >
                              {expandedDriverIds[driver.id]
                                ? 'Show fewer reviews'
                                : `Show all ${driver.reviews.length} reviews`}
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="text-xs text-zinc-400 dark:text-zinc-500">
                          No commuter feedback submitted for this driver yet.
                        </p>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Action Required: Safe Drop-off Confirmation Banner */}
      {pendingDropoffConfirmations.length > 0 && (
        <section className="space-y-3" aria-label="Safe drop-off confirmation required">
          {pendingDropoffConfirmations.map((booking) => (
            <div
              key={booking.id}
              className="bg-teal-50 dark:bg-teal-950/60 border border-teal-300 dark:border-teal-800 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-900 dark:text-teal-200">
                    <MapPin className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                    <span>Confirm Safe Drop-off at Booked Destination</span>
                  </span>
                  <span className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                    {booking.referenceCode}
                  </span>
                </div>
                <p className="text-xs text-teal-950 dark:text-teal-100 leading-relaxed">
                  {booking.driverName ? `Driver ${booking.driverName}` : 'Your driver'} marked
                  drop-off at{' '}
                  <span className="font-bold">{booking.destination}</span>. This trip will
                  only be marked <span className="font-semibold">Completed</span> after you
                  confirm you were safely dropped off at your exact booked destination.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={confirmingArrivalId === booking.id}
                  onClick={() => void confirmSafeDropoff(booking)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {confirmingArrivalId === booking.id
                      ? 'Completing...'
                      : 'Safely Dropped Off · Completed'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={confirmingArrivalId === booking.id}
                  onClick={() => openDropoffConfirmation(booking, true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                >
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Wrong Destination / Issue</span>
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Active & Upcoming Estimated Travel Time Banner */}
      {activeTab !== 'map' &&
        activeTab !== 'reviews' &&
        activeTab !== 'fares' &&
        upcomingOrActiveTrips.length > 0 && (
          <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                <span>Estimated Travel Time for Your Booked Rides</span>
              </h2>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Updates live during active trips
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {upcomingOrActiveTrips.slice(0, 3).map((tripBooking) => {
                const eta = estimateBulanTravelTime(
                  tripBooking.pickupPoint,
                  tripBooking.destination,
                  {
                    status: tripBooking.status,
                    startedAt: tripBooking.trip?.startedAt,
                    actualSpeedKmh: tripBooking.trip?.actualSpeedKmh,
                    averageSpeedKmh: tripBooking.trip?.averageSpeedKmh,
                    nowMs,
                  },
                );
                const isLive = tripBooking.status === 'IN_PROGRESS';
                return (
                  <div
                    key={tripBooking.id}
                    className={`p-3.5 rounded-lg border text-xs flex flex-col justify-between gap-2 ${
                      isLive
                        ? 'bg-teal-50/70 dark:bg-teal-950/50 border-teal-200 dark:border-teal-800'
                        : 'bg-zinc-50 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {tripBooking.referenceCode}
                      </span>
                      <BookingStatusText status={tripBooking.status} />
                    </div>
                    <div className="text-zinc-700 dark:text-zinc-300 font-medium truncate">
                      {tripBooking.pickupPoint} → {tripBooking.destination}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-200/70 dark:border-zinc-700">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold tabular-nums ${
                          isLive ? 'text-teal-800 dark:text-teal-300' : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                        <span>
                          {isLive
                            ? `${eta.remainingMinutes} min remaining`
                            : `Est. ${eta.estimatedMinutes} min`}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {isLive
                          ? `of ${eta.estimatedMinutes} min total`
                          : `~${eta.distanceKm.toFixed(1)} km`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

      {/* Bookings List & Status View */}
      {activeTab !== 'map' && activeTab !== 'reviews' && activeTab !== 'fares' && (
      <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
              <span>My Booking Status</span>
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Track assigned drivers, trip timestamps, or cancel pending bookings.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 min-w-0">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reference or route..."
                className="pl-8 pr-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 w-full sm:w-52"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-lg max-w-full overflow-x-auto">
              {(
                [
                  'ALL',
                  'PENDING',
                  'ASSIGNED',
                  'IN_PROGRESS',
                  'COMPLETED',
                  'CANCELLED',
                  'ARCHIVED',
                ] as const
              ).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    statusFilter === tab
                      ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {tab === 'ALL'
                    ? 'All'
                    : tab === 'IN_PROGRESS'
                    ? 'In Progress'
                    : tab === 'ARCHIVED'
                    ? `Archived${archivedCount > 0 ? ` (${archivedCount})` : ''}`
                    : tab.charAt(0) + tab.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>
        </div>

        {actionError && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg">
            {actionError}
          </div>
        )}

        {filteredBookings.length === 0 ? (
          <div className="px-4 sm:px-6 py-14 text-center">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">No bookings match this filter</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Submit an advance booking or switch the status filter to view past rides.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
              {filteredBookings.map((booking) => {
                const eta = estimateBulanTravelTime(
                  booking.pickupPoint,
                  booking.destination,
                  {
                    status: booking.status,
                    startedAt: booking.trip?.startedAt,
                    actualSpeedKmh: booking.trip?.actualSpeedKmh,
                    averageSpeedKmh: booking.trip?.averageSpeedKmh,
                    nowMs,
                  },
                );
                return (
                  <div key={booking.id} className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {booking.referenceCode}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                          {formatDateTime(booking.scheduledAt)}
                        </div>
                      </div>
                      <BookingStatusText status={booking.status} />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg p-3">
                      <div className="min-w-0">
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Pickup</div>
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {booking.pickupPoint}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Destination</div>
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                          {booking.destination}
                        </div>
                      </div>
                    </div>

                    {(booking.status === 'PENDING' ||
                      booking.status === 'ASSIGNED' ||
                      booking.status === 'IN_PROGRESS') && (
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 font-medium tabular-nums ${
                            booking.status === 'IN_PROGRESS'
                              ? 'text-teal-700 dark:text-teal-400 font-semibold'
                              : 'text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          <Clock className="w-3 h-3 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                          <span>
                            {booking.status === 'IN_PROGRESS'
                              ? `${eta.duringTripLabel} · ${eta.estimatedMinutes} min est.`
                              : `Est. ${eta.estimatedMinutes} min (~${eta.distanceKm.toFixed(1)} km)`}
                          </span>
                        </span>
                        {booking.trip?.actualSpeedKmh !== null &&
                          booking.trip?.actualSpeedKmh !== undefined && (
                            <span className="inline-flex items-center gap-1 font-mono text-teal-700 dark:text-teal-400 font-medium tabular-nums">
                              <Gauge className="w-3 h-3" aria-hidden="true" />
                              <span>{booking.trip.actualSpeedKmh} km/h</span>
                            </span>
                          )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {formatCurrencyPeso(booking.fareAmount)}
                        </span>
                        <PaymentStatusText
                          status={booking.paymentStatus}
                          method={booking.paymentMethod}
                        />
                      </div>
                      <div className="text-zinc-600 dark:text-zinc-400">
                        {booking.driverName ? (
                          <span>
                            Driver:{' '}
                            <span className="font-medium text-zinc-900 dark:text-zinc-100">
                              {booking.driverName}
                            </span>
                          </span>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-500">
                            {booking.status === 'PENDING'
                              ? 'Awaiting driver'
                              : 'No driver assigned'}
                          </span>
                        )}
                      </div>
                    </div>

                    {booking.status === 'IN_PROGRESS' &&
                      !booking.trip?.dropoffIssueNote &&
                      booking.trip?.driverDroppedOffAt && (
                        <div className="text-[11px] font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          <span>Driver dropped off — confirm destination</span>
                        </div>
                      )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(booking)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>View</span>
                      </button>
                      {booking.status !== 'CANCELLED' &&
                        booking.status !== 'REJECTED' &&
                        booking.paymentStatus === 'UNPAID' && (
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null);
                              setPaymentTarget(booking);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                          >
                            <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pay</span>
                          </button>
                        )}
                      {booking.status === 'PENDING' && !booking.isArchived && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setCancelTarget(booking);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      )}
                      {!booking.isArchived &&
                        !booking.trip?.arrivedConfirmedAt &&
                        (booking.status === 'IN_PROGRESS' ||
                          booking.status === 'COMPLETED') &&
                        (booking.status === 'IN_PROGRESS' &&
                        booking.trip?.driverDroppedOffAt &&
                        !booking.trip?.dropoffIssueNote ? (
                          <>
                            <button
                              type="button"
                              disabled={confirmingArrivalId === booking.id}
                              onClick={() => void confirmSafeDropoff(booking)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {confirmingArrivalId === booking.id
                                  ? 'Completing...'
                                  : 'Completed (Safely Dropped Off)'}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={confirmingArrivalId === booking.id}
                              onClick={() => openDropoffConfirmation(booking, true)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 rounded-lg transition-colors disabled:opacity-60"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Issue</span>
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={confirmingArrivalId === booking.id}
                            onClick={() => openDropoffConfirmation(booking)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {confirmingArrivalId === booking.id
                                ? 'Completing...'
                                : 'Safely Dropped Off · Completed'}
                            </span>
                          </button>
                        ))}
                      {booking.status === 'COMPLETED' &&
                        booking.driverName &&
                        !booking.review && (
                          <button
                            type="button"
                            onClick={() => openReviewModal(booking)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors"
                          >
                            <Star className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Rate &amp; Feedback</span>
                          </button>
                        )}
                      {ARCHIVABLE_STATUSES.has(booking.status) && !booking.isArchived && (
                        <button
                          type="button"
                          disabled={archivingId === booking.id}
                          onClick={() => handleArchiveBooking(booking)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors disabled:opacity-60"
                        >
                          <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{archivingId === booking.id ? 'Archiving...' : 'Archive'}</span>
                        </button>
                      )}
                      {booking.isArchived && (
                        <button
                          type="button"
                          disabled={archivingId === booking.id}
                          onClick={() => handleUnarchiveBooking(booking)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 dark:text-rose-300 hover:bg-ssu-maroon-50 dark:hover:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 rounded-lg transition-colors disabled:opacity-60"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{archivingId === booking.id ? 'Restoring...' : 'Restore'}</span>
                        </button>
                      )}
                      {ARCHIVABLE_STATUSES.has(booking.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            setActionError(null);
                            setDeleteTarget(booking);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  <th className="py-3 px-6 whitespace-nowrap">Reference</th>
                  <th className="py-3 px-4">Pickup Point</th>
                  <th className="py-3 px-4">Destination</th>
                  <th className="py-3 px-4 whitespace-nowrap">Scheduled Time</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Payment</th>
                  <th className="py-3 px-4">Assigned Driver</th>
                  <th className="py-3 px-6 text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
                {filteredBookings.map((booking) => (
                  <tr key={booking.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/50 transition-colors">
                    <td className="py-3.5 px-6 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                      {booking.referenceCode}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {booking.pickupPoint}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                        Contact {booking.contactNumber}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-sm text-zinc-900 dark:text-zinc-100">{booking.destination}</div>
                      {booking.notes && (
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{booking.notes}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-700 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                      {formatDateTime(booking.scheduledAt)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <BookingStatusText status={booking.status} />
                      {(() => {
                        const eta = estimateBulanTravelTime(
                          booking.pickupPoint,
                          booking.destination,
                          {
                            status: booking.status,
                            startedAt: booking.trip?.startedAt,
                            actualSpeedKmh: booking.trip?.actualSpeedKmh,
                            averageSpeedKmh: booking.trip?.averageSpeedKmh,
                            nowMs,
                          },
                        );
                        if (booking.status === 'PENDING' || booking.status === 'ASSIGNED') {
                          return (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
                              <Clock className="w-3 h-3 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                              <span>
                                Est. {eta.estimatedMinutes} min (~{eta.distanceKm.toFixed(1)} km)
                              </span>
                            </div>
                          );
                        }
                        if (booking.status === 'IN_PROGRESS') {
                          return (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              <span>
                                {eta.duringTripLabel} · {eta.estimatedMinutes} min est.
                              </span>
                            </div>
                          );
                        }
                        return null;
                      })()}
                      {booking.status === 'ASSIGNED' && booking.trip?.driverArrivedAt && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                          <MapPin className="w-3 h-3" aria-hidden="true" />
                          <span>Driver at pickup</span>
                        </div>
                      )}
                      {booking.status === 'IN_PROGRESS' && booking.trip?.dropoffIssueNote && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          <span>Drop-off issue reported</span>
                        </div>
                      )}
                      {booking.status === 'IN_PROGRESS' &&
                        !booking.trip?.dropoffIssueNote &&
                        booking.trip?.driverDroppedOffAt && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            <span>Driver dropped off — confirm destination</span>
                          </div>
                        )}
                      {booking.trip?.arrivedConfirmedAt && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>
                            Arrived confirmed · {formatDateTime(booking.trip.arrivedConfirmedAt)}
                          </span>
                        </div>
                      )}
                      {booking.trip?.actualSpeedKmh !== null &&
                        booking.trip?.actualSpeedKmh !== undefined && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-mono text-teal-700 dark:text-teal-400 font-medium tabular-nums">
                            <Gauge className="w-3 h-3" aria-hidden="true" />
                            <span>{booking.trip.actualSpeedKmh} km/h</span>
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
                        {booking.paymentReference ? ` · ${booking.paymentReference}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      {booking.driverName ? (
                        <div>
                          <div className="font-medium text-zinc-900 dark:text-zinc-100">{booking.driverName}</div>
                          <div className="text-zinc-500 dark:text-zinc-400 font-mono mt-0.5">
                            {booking.driverLicenseNumber}
                            {booking.driverAverageRating !== null && (
                              <span className="ml-1.5 font-sans text-zinc-600 dark:text-zinc-400 tabular-nums">
                                · ★ {booking.driverAverageRating.toFixed(1)} (
                                {booking.driverReviewCount})
                              </span>
                            )}
                          </div>
                          {booking.review && (
                            <div className="mt-1 space-y-0.5">
                              <div className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                                <Star
                                  className="w-3 h-3 fill-amber-500 text-amber-500"
                                  aria-hidden="true"
                                />
                                <span>Rated {booking.review.rating}/5</span>
                              </div>
                              {booking.review.comment && (
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate max-w-[200px]">
                                  “{booking.review.comment}”
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-500">
                          {booking.status === 'PENDING'
                            ? 'Waiting for driver assignment'
                            : 'No driver assigned'}
                        </span>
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
                        {booking.status !== 'CANCELLED' &&
                          booking.status !== 'REJECTED' &&
                          booking.paymentStatus === 'UNPAID' && (
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setPaymentTarget(booking);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Pay</span>
                            </button>
                          )}
                        {booking.status === 'PENDING' && !booking.isArchived && (
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null);
                              setCancelTarget(booking);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Cancel</span>
                          </button>
                        )}
                        {!booking.isArchived &&
                          !booking.trip?.arrivedConfirmedAt &&
                          (booking.status === 'IN_PROGRESS' ||
                            booking.status === 'COMPLETED') &&
                          (booking.status === 'IN_PROGRESS' &&
                          booking.trip?.driverDroppedOffAt &&
                          !booking.trip?.dropoffIssueNote ? (
                            <>
                              <button
                                type="button"
                                disabled={confirmingArrivalId === booking.id}
                                onClick={() => void confirmSafeDropoff(booking)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>
                                  {confirmingArrivalId === booking.id
                                    ? 'Completing...'
                                    : 'Completed (Safely Dropped Off)'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={confirmingArrivalId === booking.id}
                                onClick={() => openDropoffConfirmation(booking, true)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Issue</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={confirmingArrivalId === booking.id}
                              onClick={() => openDropoffConfirmation(booking)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {confirmingArrivalId === booking.id
                                  ? 'Completing...'
                                  : 'Safely Dropped Off · Completed'}
                              </span>
                            </button>
                          ))}
                        {booking.status === 'COMPLETED' &&
                          booking.driverName &&
                          !booking.review && (
                            <button
                              type="button"
                              onClick={() => openReviewModal(booking)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Star className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Rate &amp; Feedback</span>
                            </button>
                          )}
                        {ARCHIVABLE_STATUSES.has(booking.status) && !booking.isArchived && (
                          <button
                            type="button"
                            disabled={archivingId === booking.id}
                            onClick={() => handleArchiveBooking(booking)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                          >
                            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {archivingId === booking.id ? 'Archiving...' : 'Archive'}
                            </span>
                          </button>
                        )}
                        {booking.isArchived && (
                          <button
                            type="button"
                            disabled={archivingId === booking.id}
                            onClick={() => handleUnarchiveBooking(booking)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 dark:text-rose-300 hover:bg-ssu-maroon-50 dark:hover:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                          >
                            <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {archivingId === booking.id ? 'Restoring...' : 'Restore'}
                            </span>
                          </button>
                        )}
                        {ARCHIVABLE_STATUSES.has(booking.status) && (
                          <button
                            type="button"
                            onClick={() => {
                              setActionError(null);
                              setDeleteTarget(booking);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete</span>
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

      <BookingDetailModal
        booking={detailTarget}
        onClose={() => setDetailTarget(null)}
        onConfirmArrived={openDropoffConfirmation}
        onArchive={handleArchiveBooking}
        onUnarchive={handleUnarchiveBooking}
        onRecordPayment={(b) => {
          setDetailTarget(null);
          setPaymentTarget(b);
        }}
        onOpenReview={(b) => {
          setDetailTarget(null);
          openReviewModal(b);
        }}
        onDelete={(b) => {
          setActionError(null);
          setDeleteTarget(b);
        }}
        archiving={archivingId !== null && detailTarget?.id === archivingId}
        confirmingArrival={
          confirmingArrivalId !== null && detailTarget?.id === confirmingArrivalId
        }
      />

      <PaymentModal
        booking={paymentTarget}
        actorRole="STUDENT"
        onClose={() => setPaymentTarget(null)}
        onSaved={async (updated) => {
          if (detailTarget?.id === updated.id) {
            setDetailTarget(updated);
          }
          await onRefresh();
        }}
      />

      {/* Cancel Booking Confirmation Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
          <div
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-label="Cancel booking confirmation"
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Cancel booking {cancelTarget.referenceCode}?
            </h3>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              This will cancel your pending request from{' '}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">{cancelTarget.pickupPoint}</span>{' '}
              to{' '}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">{cancelTarget.destination}</span>{' '}
              scheduled at{' '}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">
                {formatDateTime(cancelTarget.scheduledAt)}
              </span>
              . Cancelled bookings cannot be reopened.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                disabled={cancelling}
                className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
              >
                Keep Booking
              </button>
              <button
                type="button"
                onClick={confirmCancelBooking}
                disabled={cancelling}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-60"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Closed Booking Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
          <div
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-label="Delete booking confirmation"
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Delete booking {deleteTarget.referenceCode}?
            </h3>
            <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              This permanently removes your closed booking from{' '}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">{deleteTarget.pickupPoint}</span>{' '}
              to{' '}
              <span className="font-medium text-zinc-900 dark:text-zinc-100">{deleteTarget.destination}</span>{' '}
              from your booking history. This action cannot be undone.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDeleteBooking}
                disabled={deleting}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-60"
              >
                {deleting ? 'Deleting...' : 'Delete Booking'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Driver Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
          <div
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-label={`Review driver for ${reviewTarget.referenceCode}`}
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Review Driver — {reviewTarget.driverName}
            </h3>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Trip <span className="font-mono font-semibold">{reviewTarget.referenceCode}</span>{' '}
              ({reviewTarget.pickupPoint} → {reviewTarget.destination})
            </p>

            {reviewError && (
              <div className="mt-3 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg">
                {reviewError}
              </div>
            )}

            <form onSubmit={handleSubmitReview} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-2">
                  Star Rating
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setReviewRating(value)}
                      className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                      aria-label={`Rate ${value} out of 5 stars`}
                    >
                      <Star
                        className={`w-6 h-6 ${
                          value <= reviewRating
                            ? 'fill-amber-500 text-amber-500'
                            : 'text-zinc-300 dark:text-zinc-600'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 tabular-nums">
                    {reviewRating} / 5
                  </span>
                </div>
              </div>

              <div>
                <label
                  htmlFor="driver-review-comment"
                  className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Feedback Comment (Optional)
                </label>
                <textarea
                  id="driver-review-comment"
                  rows={3}
                  maxLength={300}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share punctuality, safety, or tricycle ride feedback..."
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                />
                <div className="mt-1 text-[11px] text-zinc-400 dark:text-zinc-500 text-right tabular-nums">
                  {reviewComment.length}/300
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setReviewTarget(null)}
                  disabled={submittingReview}
                  className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="px-4 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60"
                >
                  {submittingReview ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Safe Destination Drop-off Confirmation Modal */}
      {dropoffTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
          <div
            className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-label={`Confirm safe drop-off for ${dropoffTarget.referenceCode}`}
          >
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Confirm Safe Drop-off — {dropoffTarget.referenceCode}
            </h3>
            <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Trips are only marked <span className="font-semibold text-zinc-900 dark:text-zinc-100">Completed</span>{' '}
              after you confirm that you were safely dropped off at the exact destination you booked.
            </p>

            <div className="mt-4 p-3.5 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg space-y-2 text-xs">
              <div>
                <div className="text-zinc-500 dark:text-zinc-400">Booked Destination</div>
                <div className="mt-0.5 text-sm font-bold text-zinc-900 dark:text-zinc-100">
                  {dropoffTarget.destination}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-200 dark:border-zinc-700 text-[11px] text-zinc-600 dark:text-zinc-400">
                <span>From: {dropoffTarget.pickupPoint}</span>
                {dropoffTarget.driverName && (
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    Driver: {dropoffTarget.driverName}
                  </span>
                )}
              </div>
            </div>

            {dropoffError && (
              <div className="mt-3 p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg">
                {dropoffError}
              </div>
            )}

            {!dropoffIssueMode ? (
              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={confirmingArrivalId === dropoffTarget.id}
                  onClick={() => void confirmSafeDropoff()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {confirmingArrivalId === dropoffTarget.id
                      ? 'Completing Trip...'
                      : `Yes, Safely Dropped Off at ${dropoffTarget.destination} — Completed`}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={confirmingArrivalId === dropoffTarget.id}
                  onClick={() => {
                    setDropoffIssueMode(true);
                    setDropoffError(null);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/50 border border-amber-200 dark:border-amber-800 rounded-lg transition-colors"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>No, Not Dropped Off at Exact Destination</span>
                </button>
                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setDropoffTarget(null)}
                    disabled={confirmingArrivalId === dropoffTarget.id}
                    className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={submitDropoffIssue} className="mt-4 space-y-3">
                <div>
                  <label
                    htmlFor="dropoff-issue-note"
                    className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                  >
                    Explain Where You Were Dropped Off / What Happened
                  </label>
                  <textarea
                    id="dropoff-issue-note"
                    rows={3}
                    maxLength={300}
                    required
                    value={dropoffIssueNote}
                    onChange={(e) => setDropoffIssueNote(e.target.value)}
                    placeholder={`e.g. Dropped off two blocks before ${dropoffTarget.destination}, or still en route...`}
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
                  />
                  <div className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    Your trip will stay <span className="font-semibold">In Progress</span> and the
                    driver &amp; TODA dispatcher will be alerted immediately.
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDropoffIssueMode(false);
                      setDropoffError(null);
                    }}
                    disabled={submittingDropoffIssue}
                    className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={submittingDropoffIssue}
                    className="px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-lg transition-colors disabled:opacity-60"
                  >
                    {submittingDropoffIssue ? 'Reporting...' : 'Report Drop-off Issue'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
