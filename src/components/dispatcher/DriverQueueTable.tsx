import { ClipboardCheck, Star, Trash2 } from 'lucide-react';
import type { DriverAvailability, DriverQueueItem } from '../../types/etoda';
import { AvailabilityText } from '../common/StatusText';
import { TricycleIcon } from '../common/TricycleIcon';

interface DriverQueueTableProps {
  drivers: DriverQueueItem[];
  togglingDriverId: number | null;
  onToggleAvailability: (driverId: number, next: DriverAvailability) => Promise<void>;
  onReviewDriver: (driver: DriverQueueItem) => void;
  onDeleteDriver: (driver: DriverQueueItem) => void;
}

export function DriverQueueTable({
  drivers,
  togglingDriverId,
  onToggleAvailability,
  onReviewDriver,
  onDeleteDriver,
}: DriverQueueTableProps) {
  return (
    <section className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <TricycleIcon
            className="w-5 h-5 text-ssu-maroon-700 shrink-0"
            aria-hidden="true"
          />
          <div>
            <h2 className="text-base font-semibold text-zinc-900">
              TODA Driver Availability Queue
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Inspect driver ratings and passenger reviews, toggle duty status, or remove
              inactive driver records.
            </p>
          </div>
        </div>
      </div>

      {/* Mobile Card List (< md) */}
      <div className="md:hidden divide-y divide-zinc-100">
        {drivers.length === 0 ? (
          <div className="px-4 py-12 text-center text-xs text-zinc-500">
            No tricycle drivers registered yet. Add a driver in Users &amp; Drivers.
          </div>
        ) : (
          drivers.map((driver) => {
            const isAvailable = driver.availability === 'AVAILABLE';
            return (
              <div key={driver.id} className="p-4 space-y-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-zinc-900 truncate">
                      {driver.fullName}
                    </div>
                    <div className="text-zinc-500 truncate mt-0.5">{driver.email}</div>
                    <div className="font-mono text-zinc-700 mt-0.5">
                      {driver.licenseNumber}
                    </div>
                  </div>
                  <AvailabilityText availability={driver.availability} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-50 border border-zinc-200 rounded-lg px-3 py-2">
                  <div>
                    {driver.averageRating !== null ? (
                      <button
                        type="button"
                        onClick={() => onReviewDriver(driver)}
                        className="inline-flex items-center gap-1 text-zinc-900 hover:text-ssu-maroon-700"
                      >
                        <Star
                          className="w-3.5 h-3.5 fill-amber-500 text-amber-500"
                          aria-hidden="true"
                        />
                        <span className="font-semibold tabular-nums">
                          {driver.averageRating.toFixed(1)}
                        </span>
                        <span className="text-zinc-500 tabular-nums">
                          ({driver.reviewCount})
                        </span>
                      </button>
                    ) : (
                      <span className="text-zinc-400">No reviews</span>
                    )}
                  </div>
                  <div className="font-mono text-zinc-600 tabular-nums">
                    {driver.activeAssignments} active · {driver.completedTrips} completed
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onReviewDriver(driver)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 hover:bg-ssu-maroon-50 border border-ssu-maroon-200 rounded-lg transition-colors"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Review</span>
                  </button>
                  <button
                    type="button"
                    disabled={togglingDriverId === driver.id}
                    onClick={() =>
                      onToggleAvailability(
                        driver.id,
                        isAvailable ? 'UNAVAILABLE' : 'AVAILABLE',
                      )
                    }
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors disabled:opacity-60 ${
                      isAvailable
                        ? 'text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                        : 'text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                    }`}
                  >
                    {isAvailable ? 'Set Unavailable' : 'Set Available'}
                  </button>
                  <button
                    type="button"
                    disabled={driver.activeAssignments > 0}
                    onClick={() => onDeleteDriver(driver)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 border border-red-200 rounded-lg transition-colors disabled:opacity-45"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-zinc-50 border-b border-zinc-200 text-xs font-medium text-zinc-500">
              <th className="py-3 px-6">Driver</th>
              <th className="py-3 px-4">License Number</th>
              <th className="py-3 px-4">Availability</th>
              <th className="py-3 px-4">Rating & Reviews</th>
              <th className="py-3 px-4 text-right tabular-nums">Active Trips</th>
              <th className="py-3 px-4 text-right tabular-nums">Completed</th>
              <th className="py-3 px-6 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-100 text-sm">
            {drivers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center text-xs text-zinc-500">
                  No tricycle drivers registered yet. Add a driver in Users & Drivers.
                </td>
              </tr>
            ) : (
              drivers.map((driver) => {
                const isAvailable = driver.availability === 'AVAILABLE';
                return (
                  <tr key={driver.id} className="hover:bg-zinc-50/60 transition-colors">
                    <td className="py-3.5 px-6">
                      <div className="font-medium text-zinc-900">{driver.fullName}</div>
                      <div className="text-xs text-zinc-500 mt-0.5">{driver.email}</div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-700">
                      {driver.licenseNumber}
                    </td>
                    <td className="py-3.5 px-4">
                      <AvailabilityText availability={driver.availability} />
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      {driver.averageRating !== null ? (
                        <button
                          type="button"
                          onClick={() => onReviewDriver(driver)}
                          className="inline-flex items-center gap-1.5 text-zinc-900 hover:text-ssu-maroon-700 transition-colors"
                        >
                          <Star
                            className="w-3.5 h-3.5 fill-amber-500 text-amber-500"
                            aria-hidden="true"
                          />
                          <span className="font-semibold tabular-nums">
                            {driver.averageRating.toFixed(1)}
                          </span>
                          <span className="text-zinc-500 tabular-nums">
                            ({driver.reviewCount})
                          </span>
                        </button>
                      ) : (
                        <span className="text-zinc-400">No reviews</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-zinc-900">
                      {driver.activeAssignments}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-zinc-900">
                      {driver.completedTrips}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onReviewDriver(driver)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 hover:bg-ssu-maroon-50 border border-ssu-maroon-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Review</span>
                        </button>
                        <button
                          type="button"
                          disabled={togglingDriverId === driver.id}
                          onClick={() =>
                            onToggleAvailability(
                              driver.id,
                              isAvailable ? 'UNAVAILABLE' : 'AVAILABLE',
                            )
                          }
                          className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap disabled:opacity-60 ${
                            isAvailable
                              ? 'text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                              : 'text-emerald-700 border-emerald-200 bg-emerald-50 hover:bg-emerald-100'
                          }`}
                        >
                          {isAvailable ? 'Set Unavailable' : 'Set Available'}
                        </button>
                        <button
                          type="button"
                          disabled={driver.activeAssignments > 0}
                          onClick={() => onDeleteDriver(driver)}
                          title={
                            driver.activeAssignments > 0
                              ? 'Cannot delete a driver with active assignments'
                              : `Delete driver ${driver.fullName}`
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 border border-red-200 rounded-lg transition-colors whitespace-nowrap disabled:opacity-45 disabled:hover:bg-transparent"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
