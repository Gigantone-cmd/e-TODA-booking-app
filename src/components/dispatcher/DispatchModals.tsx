import type { FormEvent } from 'react';
import type { DriverQueueItem, EnrichedBooking } from '../../types/etoda';
import { formatDateTime } from '../common/StatusText';

interface AssignDriverModalProps {
  booking: EnrichedBooking | null;
  availableDrivers: DriverQueueItem[];
  selectedDriverId: number | '';
  assigning: boolean;
  onSelectDriver: (id: number | '') => void;
  onClose: () => void;
  onSubmit: (e: FormEvent) => Promise<void>;
}

export function AssignDriverModal({
  booking,
  availableDrivers,
  selectedDriverId,
  assigning,
  onSelectDriver,
  onClose,
  onSubmit,
}: AssignDriverModalProps) {
  if (!booking) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40">
      <div
        className="w-full max-w-md bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-label="Assign available driver"
      >
        <h3 className="text-base font-semibold text-zinc-900">
          Assign Driver to {booking.referenceCode}
        </h3>
        <p className="mt-1.5 text-xs text-zinc-600">
          {booking.studentName} · {booking.pickupPoint} → {booking.destination}
        </p>
        <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
          Scheduled {formatDateTime(booking.scheduledAt)}
        </p>

        {availableDrivers.length === 0 ? (
          <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
            No drivers are currently <span className="font-mono font-semibold">AVAILABLE</span>.
            Keep this booking <span className="font-mono font-semibold">PENDING</span> or
            mark a driver available in the Driver Queue first.
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-zinc-700 bg-white border border-zinc-200 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 space-y-4">
            <div>
              <label
                htmlFor="assign-driver-select"
                className="block text-xs font-medium text-zinc-700 mb-1.5"
              >
                Select Available Driver
              </label>
              <select
                id="assign-driver-select"
                value={selectedDriverId}
                onChange={(e) =>
                  onSelectDriver(e.target.value ? Number(e.target.value) : '')
                }
                className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
              >
                {availableDrivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} ({d.licenseNumber}) —{' '}
                    {d.averageRating !== null
                      ? `★ ${d.averageRating.toFixed(1)} (${d.reviewCount})`
                      : 'No ratings yet'}{' '}
                    · {d.activeAssignments} active
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={assigning}
                className="px-4 py-2 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={assigning || !selectedDriverId}
                className="px-4 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg disabled:opacity-60"
              >
                {assigning ? 'Assigning...' : 'Confirm Assignment'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

interface ReasonActionModalProps {
  modal: {
    type: 'reject' | 'cancel-assignment';
    booking: EnrichedBooking;
  } | null;
  reasonText: string;
  submitting: boolean;
  onChangeReason: (text: string) => void;
  onClose: () => void;
  onSubmit: (e: FormEvent) => Promise<void>;
}

export function ReasonActionModal({
  modal,
  reasonText,
  submitting,
  onChangeReason,
  onClose,
  onSubmit,
}: ReasonActionModalProps) {
  if (!modal) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-900/40">
      <div
        className="w-full max-w-md bg-white border border-zinc-200 rounded-xl p-4 sm:p-6 shadow-xl max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-label="Booking cancellation or rejection"
      >
        <h3 className="text-base font-semibold text-zinc-900">
          {modal.type === 'reject'
            ? `Reject booking ${modal.booking.referenceCode}?`
            : `Cancel assignment for ${modal.booking.referenceCode}?`}
        </h3>
        <p className="mt-1.5 text-xs text-zinc-600">
          {modal.type === 'reject'
            ? 'This transitions the booking to REJECTED and notifies the student.'
            : 'This transitions the assigned booking to CANCELLED and notifies both student and driver.'}
        </p>
        <form onSubmit={onSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="reason-input"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Reason / Note (Optional)
            </label>
            <input
              id="reason-input"
              type="text"
              value={reasonText}
              onChange={(e) => onChangeReason(e.target.value)}
              placeholder="e.g. Outside campus service hours"
              className="w-full px-3 py-2 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
            />
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-60"
            >
              {submitting
                ? 'Updating...'
                : modal.type === 'reject'
                ? 'Confirm Reject'
                : 'Confirm Cancel'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
