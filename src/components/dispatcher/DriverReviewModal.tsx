import { useState } from 'react';
import { Star, Trash2, X } from 'lucide-react';
import type {
  DriverAvailability,
  DriverQueueItem,
  EnrichedBooking,
} from '../../types/etoda';
import { AvailabilityText, BookingStatusText, formatDateTime } from '../common/StatusText';
import { TricycleIcon } from '../common/TricycleIcon';

interface DriverReviewModalProps {
  driver: DriverQueueItem | null;
  bookings: EnrichedBooking[];
  togglingAvailability: boolean;
  deletingDriver: boolean;
  deletingReviewId: number | null;
  onClose: () => void;
  onToggleAvailability: (driverId: number, next: DriverAvailability) => Promise<void>;
  onDeleteDriver: (driver: DriverQueueItem) => void;
  onDeleteReview: (reviewId: number) => Promise<void>;
}

export function DriverReviewModal({
  driver,
  bookings,
  togglingAvailability,
  deletingDriver,
  deletingReviewId,
  onClose,
  onToggleAvailability,
  onDeleteDriver,
  onDeleteReview,
}: DriverReviewModalProps) {
  const [confirmReviewId, setConfirmReviewId] = useState<number | null>(null);

  if (!driver) return null;

  const isAvailable = driver.availability === 'AVAILABLE';
  const driverTrips = bookings
    .filter((b) => b.assignedDriverId === driver.id)
    .slice(0, 6);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40 dark:bg-black/65">
      <div
        className="w-full max-w-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-label={`Driver performance review for ${driver.fullName}`}
      >
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-ssu-maroon-50 dark:bg-ssu-maroon-950/70 border border-ssu-maroon-100 dark:border-rose-900 flex items-center justify-center shrink-0">
              <TricycleIcon className="w-5 h-5 text-ssu-maroon-700 dark:text-rose-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  {driver.fullName}
                </h3>
                <AvailabilityText availability={driver.availability} />
              </div>
              <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono truncate">
                {driver.licenseNumber} · {driver.email}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-md transition-colors shrink-0"
            aria-label="Close driver review"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-6 overflow-y-auto text-sm">
          {/* Metrics Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Average Rating</div>
              <div className="mt-1 flex items-center gap-1.5 font-bold text-lg text-zinc-900 dark:text-zinc-100 tabular-nums">
                <Star
                  className={`w-4 h-4 ${
                    driver.averageRating !== null
                      ? 'fill-amber-500 text-amber-500'
                      : 'text-zinc-300 dark:text-zinc-600'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {driver.averageRating !== null
                    ? driver.averageRating.toFixed(1)
                    : 'N/A'}
                </span>
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {driver.reviewCount} review{driver.reviewCount === 1 ? '' : 's'}
              </div>
            </div>
            <div className="p-3.5 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Active Assignments</div>
              <div className="mt-1 font-bold text-lg text-ssu-maroon-700 dark:text-rose-300 tabular-nums">
                {driver.activeAssignments}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Assigned / in transit
              </div>
            </div>
            <div className="p-3.5 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">Completed Trips</div>
              <div className="mt-1 font-bold text-lg text-emerald-700 dark:text-emerald-400 tabular-nums">
                {driver.completedTrips}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Verified TODA trips
              </div>
            </div>
          </div>

          {/* Student Reviews Section */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                Passenger Reviews ({driver.reviews.length})
              </h4>
            </div>
            {driver.reviews.length === 0 ? (
              <div className="p-4 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs text-zinc-500 dark:text-zinc-400">
                No student reviews have been submitted for this driver yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {driver.reviews.map((review) => {
                  const confirming = confirmReviewId === review.id;
                  const deletingThis = deletingReviewId === review.id;
                  return (
                    <div
                      key={review.id}
                      className="p-3.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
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
                            <span className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {review.referenceCode}
                            </span>
                            <span className="text-xs text-zinc-500 dark:text-zinc-400">
                              by {review.studentName}
                            </span>
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                            {review.routeLabel} · {formatDateTime(review.createdAt)}
                          </div>
                        </div>

                        {confirming ? (
                          <div className="inline-flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={deletingThis}
                              onClick={async () => {
                                await onDeleteReview(review.id);
                                setConfirmReviewId(null);
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 hover:bg-red-700 rounded transition-colors disabled:opacity-60"
                            >
                              {deletingThis ? 'Deleting...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={deletingThis}
                              onClick={() => setConfirmReviewId(null)}
                              className="px-2 py-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded transition-colors"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmReviewId(review.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded transition-colors shrink-0"
                            title="Delete review"
                          >
                            <Trash2 className="w-3 h-3" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                      {review.comment && (
                        <p className="mt-2 text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                          {review.comment}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Trips */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-3">
              Recent Assigned Trips ({driverTrips.length})
            </h4>
            {driverTrips.length === 0 ? (
              <div className="p-4 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg text-xs text-zinc-500 dark:text-zinc-400">
                No trips assigned to this driver yet.
              </div>
            ) : (
              <div className="border border-zinc-200 dark:border-zinc-700 rounded-lg divide-y divide-zinc-100 dark:divide-zinc-800">
                {driverTrips.map((trip) => (
                  <div
                    key={trip.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                          {trip.referenceCode}
                        </span>
                        <span className="text-zinc-600 dark:text-zinc-400 truncate">
                          {trip.pickupPoint} → {trip.destination}
                        </span>
                      </div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                        {trip.studentName} · {formatDateTime(trip.scheduledAt)}
                      </div>
                    </div>
                    <BookingStatusText status={trip.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-3.5 bg-zinc-50 dark:bg-zinc-800/70 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={togglingAvailability}
              onClick={() =>
                onToggleAvailability(
                  driver.id,
                  isAvailable ? 'UNAVAILABLE' : 'AVAILABLE',
                )
              }
              className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors disabled:opacity-60 ${
                isAvailable
                  ? 'text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  : 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
              }`}
            >
              {isAvailable ? 'Mark Unavailable' : 'Mark Available'}
            </button>
            <button
              type="button"
              disabled={deletingDriver || driver.activeAssignments > 0}
              onClick={() => onDeleteDriver(driver)}
              title={
                driver.activeAssignments > 0
                  ? 'Cannot delete a driver with active trips'
                  : 'Delete driver record'
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-400 bg-white dark:bg-zinc-900 border border-red-200 dark:border-red-800 hover:bg-red-50 dark:hover:bg-red-950/50 rounded-lg transition-colors disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Delete Driver</span>
            </button>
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
