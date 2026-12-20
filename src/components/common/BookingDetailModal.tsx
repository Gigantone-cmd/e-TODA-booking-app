import { useEffect, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Banknote,
  CheckCircle2,
  Clock,
  Gauge,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { EnrichedBooking } from '../../types/etoda';
import { estimateBulanTravelTime } from '../../../shared/bulanFares';
import {
  BookingStatusText,
  PaymentStatusText,
  formatCurrencyPeso,
  formatDateTime,
  formatPaymentMethod,
} from './StatusText';

interface BookingDetailModalProps {
  booking: EnrichedBooking | null;
  onClose: () => void;
  onConfirmArrived?: (booking: EnrichedBooking) => Promise<void> | void;
  onMarkCompleted?: (booking: EnrichedBooking) => Promise<void> | void;
  onArchive?: (booking: EnrichedBooking) => Promise<void> | void;
  onUnarchive?: (booking: EnrichedBooking) => Promise<void> | void;
  onDelete?: (booking: EnrichedBooking) => void;
  onOpenReview?: (booking: EnrichedBooking) => void;
  onRecordPayment?: (booking: EnrichedBooking) => void;
  archiving?: boolean;
  confirmingArrival?: boolean;
  completing?: boolean;
}

const ARCHIVABLE_STATUSES = new Set(['COMPLETED', 'CANCELLED', 'REJECTED']);

export function BookingDetailModal({
  booking,
  onClose,
  onConfirmArrived,
  onMarkCompleted,
  onArchive,
  onUnarchive,
  onDelete,
  onOpenReview,
  onRecordPayment,
  archiving = false,
  confirmingArrival = false,
  completing = false,
}: BookingDetailModalProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!booking || booking.status !== 'IN_PROGRESS') return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [booking]);

  if (!booking) return null;

  const travelEta = estimateBulanTravelTime(booking.pickupPoint, booking.destination, {
    status: booking.status,
    startedAt: booking.trip?.startedAt,
    actualSpeedKmh: booking.trip?.actualSpeedKmh,
    averageSpeedKmh: booking.trip?.averageSpeedKmh,
    nowMs,
  });

  const canMarkCompleted =
    Boolean(onMarkCompleted) &&
    !booking.isArchived &&
    booking.status === 'IN_PROGRESS';
  const canConfirmArrived =
    Boolean(onConfirmArrived) &&
    !booking.isArchived &&
    !booking.trip?.arrivedConfirmedAt &&
    (booking.status === 'IN_PROGRESS' || booking.status === 'COMPLETED');
  const canArchive = ARCHIVABLE_STATUSES.has(booking.status);
  const canReview =
    booking.status === 'COMPLETED' && Boolean(booking.driverName) && !booking.review;
  const canPay =
    booking.status !== 'CANCELLED' &&
    booking.status !== 'REJECTED' &&
    Boolean(onRecordPayment);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
      <div
        className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-label={`Booking details ${booking.referenceCode}`}
      >
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 flex-wrap min-w-0">
            <span className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
              {booking.referenceCode}
            </span>
            <BookingStatusText status={booking.status} />
            {booking.isArchived && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600 dark:text-zinc-400">
                <Archive className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" aria-hidden="true" />
                <span>Archived</span>
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors shrink-0"
            aria-label="Close booking details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 text-sm flex-1 overflow-y-auto">
          <div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Pickup Point</div>
                <div className="mt-1 font-semibold text-zinc-900 dark:text-zinc-100">
                  {booking.pickupPoint}
                </div>
              </div>
              <div>
                <div className="text-xs text-zinc-500 dark:text-zinc-400">Destination</div>
                <div className="mt-1 font-semibold text-zinc-900 dark:text-zinc-100">
                  {booking.destination}
                </div>
              </div>
            </div>
            {booking.notes && (
              <div className="mt-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  Ride Instructions:
                </span>{' '}
                {booking.notes}
              </div>
            )}
            <div
              className={`mt-3 p-3 rounded-lg border flex flex-wrap items-center justify-between gap-2 text-xs ${
                booking.status === 'IN_PROGRESS'
                  ? 'bg-teal-50/70 dark:bg-teal-950/40 border-teal-200 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                  : 'bg-zinc-50 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
                <Clock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" aria-hidden="true" />
                <span>
                  {booking.status === 'IN_PROGRESS'
                    ? `Estimated Time Remaining: ${travelEta.remainingMinutes} min`
                    : `Estimated Travel Time: ${travelEta.estimatedMinutes} min`}
                </span>
              </span>
              <span className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
                {booking.status === 'IN_PROGRESS'
                  ? `Out of ${travelEta.estimatedMinutes} min total · ~${travelEta.distanceKm.toFixed(1)} km`
                  : `~${travelEta.distanceKm.toFixed(1)} km · Bulan tricycle pace`}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800 text-xs">
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">Student / Boarder</div>
              <div className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                {booking.studentName}
              </div>
              <div className="font-mono text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {booking.studentNumber} · {booking.contactNumber}
              </div>
            </div>
            <div>
              <div className="text-zinc-500 dark:text-zinc-400">Assigned Driver</div>
              <div className="mt-1 font-medium text-zinc-900 dark:text-zinc-100">
                {booking.driverName || 'Not yet assigned'}
              </div>
              {booking.driverLicenseNumber && (
                <div className="font-mono text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {booking.driverLicenseNumber}
                </div>
              )}
              {booking.driverName && booking.driverAverageRating !== null && (
                <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                  <Star
                    className="w-3 h-3 fill-amber-500 text-amber-500"
                    aria-hidden="true"
                  />
                  <span>
                    {booking.driverAverageRating.toFixed(1)} ({booking.driverReviewCount}{' '}
                    review{booking.driverReviewCount === 1 ? '' : 's'})
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
            <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-3">
              Trip Lifecycle Timestamps
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg">
                <div className="text-zinc-500 dark:text-zinc-400">Submitted</div>
                <div className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatDateTime(booking.createdAt)}
                </div>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg">
                <div className="text-zinc-500 dark:text-zinc-400">Scheduled Pickup</div>
                <div className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatDateTime(booking.scheduledAt)}
                </div>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg">
                <div className="text-zinc-500 dark:text-zinc-400">Driver at Pickup</div>
                <div className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatDateTime(booking.trip?.driverArrivedAt)}
                </div>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg">
                <div className="text-zinc-500 dark:text-zinc-400">Trip Started</div>
                <div className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatDateTime(booking.trip?.startedAt)}
                </div>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg">
                <div className="text-zinc-500 dark:text-zinc-400">Driver Marked Drop-off</div>
                <div className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatDateTime(booking.trip?.driverDroppedOffAt)}
                </div>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg">
                <div className="text-zinc-500 dark:text-zinc-400">Trip Completed</div>
                <div className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatDateTime(booking.trip?.completedAt)}
                </div>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg col-span-2 sm:col-span-3">
                <div className="text-zinc-500 dark:text-zinc-400">
                  Commuter Confirmed Safe Drop-off
                </div>
                <div className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatDateTime(booking.trip?.arrivedConfirmedAt)}
                </div>
              </div>
            </div>
            {booking.status === 'IN_PROGRESS' &&
              booking.trip?.driverDroppedOffAt &&
              !booking.trip?.dropoffIssueNote && (
                <div className="mt-3 p-3 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 rounded-lg text-xs text-teal-900 dark:text-teal-200">
                  <div className="font-semibold">
                    Driver Marked Drop-off — Awaiting Commuter Confirmation
                  </div>
                  <p className="mt-1 leading-relaxed">
                    Trip stays <span className="font-semibold">In Progress</span> until the
                    commuter confirms safe arrival at{' '}
                    <span className="font-semibold">{booking.destination}</span>.
                  </p>
                </div>
              )}
            {booking.trip?.dropoffIssueNote && (
              <div className="mt-3 p-3 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg text-xs text-amber-900 dark:text-amber-200">
                <div className="font-semibold">Drop-off Discrepancy Reported</div>
                <p className="mt-1 leading-relaxed">{booking.trip.dropoffIssueNote}</p>
                {booking.trip.dropoffIssueReportedAt && (
                  <div className="mt-1 text-[11px] text-amber-700 dark:text-amber-300 tabular-nums">
                    Reported {formatDateTime(booking.trip.dropoffIssueReportedAt)}
                  </div>
                )}
              </div>
            )}
            {(booking.trip?.actualSpeedKmh !== null &&
              booking.trip?.actualSpeedKmh !== undefined) ||
            (booking.trip?.averageSpeedKmh !== null &&
              booking.trip?.averageSpeedKmh !== undefined) ? (
              <div className="mt-3 p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-zinc-700 dark:text-zinc-300">
                  <Gauge className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                  <span>Actual Trip Speed</span>
                </span>
                <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {booking.trip?.actualSpeedKmh ?? booking.trip?.averageSpeedKmh} km/h
                  {booking.trip?.averageSpeedKmh !== null &&
                  booking.trip?.averageSpeedKmh !== undefined
                    ? ` (Avg ${booking.trip.averageSpeedKmh} km/h)`
                    : ''}
                </span>
              </div>
            ) : null}
          </div>

          <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Commuter Fare &amp; Payment
              </span>
              <PaymentStatusText
                status={booking.paymentStatus}
                method={booking.paymentMethod}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg">
                <div className="text-zinc-500 dark:text-zinc-400">Fare Amount</div>
                <div className="mt-0.5 font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatCurrencyPeso(booking.fareAmount)}
                </div>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg">
                <div className="text-zinc-500 dark:text-zinc-400">Method</div>
                <div className="mt-0.5 font-medium text-zinc-900 dark:text-zinc-100">
                  {formatPaymentMethod(booking.paymentMethod)}
                </div>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 rounded-lg">
                <div className="text-zinc-500 dark:text-zinc-400">Paid At</div>
                <div className="mt-0.5 font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatDateTime(booking.paidAt)}
                </div>
              </div>
            </div>
            {booking.paymentReference && (
              <div className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  Reference / Note:
                </span>{' '}
                <span className="font-mono">{booking.paymentReference}</span>
              </div>
            )}
          </div>

          {booking.review && (
            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Student Driver Review
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" aria-hidden="true" />
                  <span>{booking.review.rating}/5</span>
                </span>
              </div>
              <div className="p-3 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs text-zinc-700 dark:text-zinc-300">
                <p className="leading-relaxed">
                  {booking.review.comment || 'No written comment provided.'}
                </p>
                <div className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Reviewed by {booking.review.studentName} ·{' '}
                  {formatDateTime(booking.review.createdAt)}
                </div>
              </div>
            </div>
          )}

          {booking.isArchived && (
            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 text-xs flex flex-wrap items-center justify-between gap-2 sm:gap-4 text-zinc-600 dark:text-zinc-400">
              <div>
                <span className="text-zinc-500 dark:text-zinc-400">Archived on </span>
                <span className="font-mono text-zinc-900 dark:text-zinc-100 tabular-nums">
                  {formatDateTime(booking.archivedAt)}
                </span>
              </div>
              {booking.archivedByName && (
                <div>
                  <span className="text-zinc-500 dark:text-zinc-400">By </span>
                  <span className="font-medium text-zinc-900 dark:text-zinc-100">
                    {booking.archivedByName}
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-4 sm:px-6 py-3.5 bg-zinc-50 dark:bg-zinc-800/60 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            {canArchive && !booking.isArchived && onArchive && (
              <button
                type="button"
                disabled={archiving}
                onClick={() => onArchive(booking)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors disabled:opacity-60"
              >
                <Archive className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
                <span>{archiving ? 'Archiving...' : 'Archive'}</span>
              </button>
            )}
            {booking.isArchived && onUnarchive && (
              <button
                type="button"
                disabled={archiving}
                onClick={() => onUnarchive(booking)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-ssu-maroon-700 dark:text-rose-300 bg-white dark:bg-zinc-900 border border-ssu-maroon-200 dark:border-rose-800 hover:bg-ssu-maroon-50 dark:hover:bg-ssu-maroon-950/60 rounded-lg transition-colors disabled:opacity-60"
              >
                <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{archiving ? 'Restoring...' : 'Restore'}</span>
              </button>
            )}
            {canMarkCompleted && onMarkCompleted && (
              <button
                type="button"
                disabled={completing}
                onClick={() => onMarkCompleted(booking)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{completing ? 'Completing...' : 'Completed'}</span>
              </button>
            )}
            {canConfirmArrived && onConfirmArrived && (
              <button
                type="button"
                disabled={confirmingArrival}
                onClick={() => onConfirmArrived(booking)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {confirmingArrival ? 'Completing...' : 'Safely Dropped Off · Completed'}
                </span>
              </button>
            )}
            {canPay && onRecordPayment && (
              <button
                type="button"
                onClick={() => onRecordPayment(booking)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
              >
                <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {booking.paymentStatus === 'PAID' ? 'Update Payment' : 'Record Payment'}
                </span>
              </button>
            )}
            {canReview && onOpenReview && (
              <button
                type="button"
                onClick={() => onOpenReview(booking)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors"
              >
                <Star className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Rate &amp; Feedback</span>
              </button>
            )}
            {canArchive && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(booking)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300 bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
