import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Ban,
  Banknote,
  CheckCircle2,
  Eye,
  MapPin,
  Navigation,
  Search,
  Star,
  Trash2,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type { BookingStatus, EnrichedBooking } from '../../types/etoda';
import {
  BookingStatusText,
  PaymentStatusText,
  formatCurrencyPeso,
  formatDateTime,
  formatPaymentMethod,
} from '../common/StatusText';

type DispatchFilter = 'ALL' | BookingStatus | 'ARCHIVED';

const ARCHIVABLE_STATUSES = new Set<BookingStatus>([
  'COMPLETED',
  'CANCELLED',
  'REJECTED',
]);

interface DispatchQueueTableProps {
  bookings: EnrichedBooking[];
  archivingId: number | null;
  archivingAll: boolean;
  completingId?: number | null;
  onAssign: (booking: EnrichedBooking) => void;
  onReject: (booking: EnrichedBooking) => void;
  onCancelAssignment: (booking: EnrichedBooking) => void;
  onMarkCompleted?: (booking: EnrichedBooking) => Promise<void> | void;
  onArchive: (booking: EnrichedBooking) => Promise<void>;
  onUnarchive: (booking: EnrichedBooking) => Promise<void>;
  onArchiveAllClosed: () => Promise<void>;
  onViewTransit?: (booking: EnrichedBooking) => void;
  onInspect: (booking: EnrichedBooking) => void;
  onRecordPayment?: (booking: EnrichedBooking) => void;
  onDelete: (booking: EnrichedBooking) => void;
}

export function DispatchQueueTable({
  bookings,
  archivingId,
  archivingAll,
  completingId = null,
  onAssign,
  onReject,
  onCancelAssignment,
  onMarkCompleted,
  onArchive,
  onUnarchive,
  onArchiveAllClosed,
  onViewTransit,
  onInspect,
  onRecordPayment,
  onDelete,
}: DispatchQueueTableProps) {
  const [statusFilter, setStatusFilter] = useState<DispatchFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const archivedCount = useMemo(
    () => bookings.filter((b) => b.isArchived).length,
    [bookings],
  );

  const archivableClosedCount = useMemo(
    () =>
      bookings.filter((b) => !b.isArchived && ARCHIVABLE_STATUSES.has(b.status))
        .length,
    [bookings],
  );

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
        b.studentName.toLowerCase().includes(q) ||
        b.studentNumber.toLowerCase().includes(q) ||
        b.pickupPoint.toLowerCase().includes(q) ||
        b.destination.toLowerCase().includes(q) ||
        (b.driverName || '').toLowerCase().includes(q)
      );
    });
  }, [bookings, statusFilter, searchQuery]);

  return (
    <section className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Advance Booking Dispatch Queue
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Assign available drivers to pending bookings, manage active dispatches, or
              archive closed transactions.
            </p>
          </div>

          {archivableClosedCount > 0 && statusFilter !== 'ARCHIVED' && (
            <button
              type="button"
              disabled={archivingAll}
              onClick={onArchiveAllClosed}
              className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <Archive className="w-3.5 h-3.5 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
              <span className="tabular-nums">
                {archivingAll
                  ? 'Archiving...'
                  : `Archive Closed (${archivableClosedCount})`}
              </span>
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 min-w-0">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search student, #BK, route..."
              className="pl-8 pr-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 w-full sm:w-56"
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
                'REJECTED',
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

      {filteredBookings.length === 0 ? (
        <div className="px-4 sm:px-6 py-14 text-center">
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {statusFilter === 'ARCHIVED'
              ? 'No archived transactions'
              : 'No bookings in this view'}
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            {statusFilter === 'ARCHIVED'
              ? 'Completed, cancelled, or rejected bookings that you archive will appear here.'
              : 'Try clearing the search query or selecting All statuses.'}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile Card List (< md) */}
          <div className="md:hidden divide-y divide-zinc-100 dark:divide-zinc-800">
            {filteredBookings.map((booking) => {
              const isClosed = ARCHIVABLE_STATUSES.has(booking.status);
              const isBusy = archivingId === booking.id;
              return (
                <div key={booking.id} className="p-4 space-y-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-mono font-bold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {booking.referenceCode}
                      </div>
                      <div className="font-medium text-zinc-900 dark:text-zinc-100 mt-0.5">
                        {booking.studentName}{' '}
                        <span className="font-mono text-zinc-500 dark:text-zinc-400 font-normal">
                          ({booking.studentNumber})
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums">
                        {booking.contactNumber} · {formatDateTime(booking.scheduledAt)}
                      </div>
                    </div>
                    <BookingStatusText status={booking.status} />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700 rounded-lg p-3">
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Pickup</div>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                        {booking.pickupPoint}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">Destination</div>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                        {booking.destination}
                      </div>
                    </div>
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
                    <div className="text-zinc-600 dark:text-zinc-400">
                      {booking.driverName ? (
                        <span>
                          Driver:{' '}
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {booking.driverName}
                          </span>
                        </span>
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-500">Unassigned</span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => onInspect(booking)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View</span>
                    </button>
                    {onRecordPayment &&
                      booking.status !== 'CANCELLED' &&
                      booking.status !== 'REJECTED' && (
                        <button
                          type="button"
                          onClick={() => onRecordPayment(booking)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                            booking.paymentStatus === 'PAID'
                              ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                              : 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                          }`}
                        >
                          <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {booking.paymentStatus === 'PAID' ? 'Payment' : 'Confirm Pay'}
                          </span>
                        </button>
                      )}
                    {booking.status === 'PENDING' && !booking.isArchived && (
                      <>
                        <button
                          type="button"
                          onClick={() => onAssign(booking)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors"
                        >
                          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Assign Driver</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onReject(booking)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors"
                        >
                          <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}
                    {(booking.status === 'IN_PROGRESS' ||
                      booking.status === 'ASSIGNED') &&
                      !booking.isArchived &&
                      onViewTransit && (
                        <button
                          type="button"
                          onClick={() => onViewTransit(booking)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 dark:text-rose-300 hover:bg-ssu-maroon-50 dark:hover:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 rounded-lg transition-colors"
                        >
                          <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Transit</span>
                        </button>
                      )}
                    {booking.status === 'IN_PROGRESS' &&
                      !booking.isArchived &&
                      onMarkCompleted && (
                        <button
                          type="button"
                          disabled={completingId === booking.id}
                          onClick={() => void onMarkCompleted(booking)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {completingId === booking.id ? 'Completing...' : 'Completed'}
                          </span>
                        </button>
                      )}
                    {booking.status === 'ASSIGNED' && !booking.isArchived && (
                      <button
                        type="button"
                        onClick={() => onCancelAssignment(booking)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Cancel Assignment</span>
                      </button>
                    )}
                    {isClosed && !booking.isArchived && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onArchive(booking)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors disabled:opacity-60"
                      >
                        <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isBusy ? 'Archiving...' : 'Archive'}</span>
                      </button>
                    )}
                    {booking.isArchived && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onUnarchive(booking)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 dark:text-rose-300 hover:bg-ssu-maroon-50 dark:hover:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 rounded-lg transition-colors disabled:opacity-60"
                      >
                        <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isBusy ? 'Restoring...' : 'Restore'}</span>
                      </button>
                    )}
                    {isClosed && (
                      <button
                        type="button"
                        onClick={() => onDelete(booking)}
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
                <th className="py-3 px-6 whitespace-nowrap">Ref</th>
                <th className="py-3 px-4">Student / Boarder</th>
                <th className="py-3 px-4">Pickup Point</th>
                <th className="py-3 px-4">Destination</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 whitespace-nowrap">Payment</th>
                <th className="py-3 px-4">Driver</th>
                <th className="py-3 px-6 text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-sm">
              {filteredBookings.map((booking) => {
                const isClosed = ARCHIVABLE_STATUSES.has(booking.status);
                const isBusy = archivingId === booking.id;
                return (
                  <tr key={booking.id} className="hover:bg-zinc-50/60 dark:hover:bg-zinc-800/50 transition-colors">
                    <td className="py-3.5 px-6 font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                      {booking.referenceCode}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {booking.studentName}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                        {booking.studentNumber} · {booking.contactNumber}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {booking.pickupPoint}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                        Pickup {formatDateTime(booking.scheduledAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="text-sm text-zinc-900 dark:text-zinc-100">{booking.destination}</div>
                      {booking.notes && (
                        <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{booking.notes}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <BookingStatusText status={booking.status} />
                      {booking.status === 'IN_PROGRESS' && booking.trip?.dropoffIssueNote && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                          <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          <span>Drop-off issue reported</span>
                        </div>
                      )}
                      {booking.status === 'IN_PROGRESS' &&
                        !booking.trip?.dropoffIssueNote &&
                        booking.trip?.driverDroppedOffAt && (
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-300 tabular-nums">
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            <span>Awaiting commuter confirmation</span>
                          </div>
                        )}
                      {booking.trip?.arrivedConfirmedAt && (
                        <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 tabular-nums">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          <span>Commuter confirmed arrival</span>
                        </div>
                      )}
                      {booking.isArchived && booking.archivedAt && (
                        <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-0.5 tabular-nums">
                          Archived {formatDateTime(booking.archivedAt)}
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
                          <div className="font-medium text-zinc-900 dark:text-zinc-100">
                            {booking.driverName}
                          </div>
                          <div className="text-zinc-500 dark:text-zinc-400 font-mono mt-0.5">
                            {booking.driverLicenseNumber}
                          </div>
                          {booking.review ? (
                            <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-300 tabular-nums">
                              <Star
                                className="w-3 h-3 fill-amber-500 text-amber-500"
                                aria-hidden="true"
                              />
                              <span>Trip rated {booking.review.rating}/5</span>
                            </div>
                          ) : (
                            booking.driverAverageRating !== null && (
                              <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-zinc-600 dark:text-zinc-400 tabular-nums">
                                <Star
                                  className="w-3 h-3 fill-amber-500 text-amber-500"
                                  aria-hidden="true"
                                />
                                <span>
                                  {booking.driverAverageRating.toFixed(1)} (
                                  {booking.driverReviewCount})
                                </span>
                              </div>
                            )
                          )}
                        </div>
                      ) : (
                        <span className="text-zinc-400 dark:text-zinc-500">Unassigned</span>
                      )}
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onInspect(booking)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>View</span>
                        </button>
                        {onRecordPayment &&
                          booking.status !== 'CANCELLED' &&
                          booking.status !== 'REJECTED' && (
                            <button
                              type="button"
                              onClick={() => onRecordPayment(booking)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                                booking.paymentStatus === 'PAID'
                                  ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                                  : 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 hover:bg-amber-100 dark:hover:bg-amber-900/60'
                              }`}
                            >
                              <Banknote className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {booking.paymentStatus === 'PAID' ? 'Payment' : 'Confirm Pay'}
                              </span>
                            </button>
                          )}
                        {booking.status === 'PENDING' && !booking.isArchived && (
                          <>
                            <button
                              type="button"
                              onClick={() => onAssign(booking)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Assign Driver</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onReject(booking)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        {(booking.status === 'IN_PROGRESS' ||
                          booking.status === 'ASSIGNED') &&
                          !booking.isArchived &&
                          onViewTransit && (
                            <button
                              type="button"
                              onClick={() => onViewTransit(booking)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 dark:text-rose-300 hover:bg-ssu-maroon-50 dark:hover:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 rounded-lg transition-colors whitespace-nowrap"
                            >
                              <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Transit</span>
                            </button>
                          )}
                        {booking.status === 'IN_PROGRESS' &&
                          !booking.isArchived &&
                          onMarkCompleted && (
                            <button
                              type="button"
                              disabled={completingId === booking.id}
                              onClick={() => void onMarkCompleted(booking)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {completingId === booking.id ? 'Completing...' : 'Completed'}
                              </span>
                            </button>
                          )}
                        {booking.status === 'ASSIGNED' && !booking.isArchived && (
                          <button
                            type="button"
                            onClick={() => onCancelAssignment(booking)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Cancel Assignment</span>
                          </button>
                        )}
                        {isClosed && !booking.isArchived && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onArchive(booking)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                          >
                            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isBusy ? 'Archiving...' : 'Archive'}</span>
                          </button>
                        )}
                        {booking.isArchived && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onUnarchive(booking)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-ssu-maroon-700 dark:text-rose-300 hover:bg-ssu-maroon-50 dark:hover:bg-ssu-maroon-950/60 border border-ssu-maroon-200 dark:border-rose-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                          >
                            <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isBusy ? 'Restoring...' : 'Restore'}</span>
                          </button>
                        )}
                        {isClosed && (
                          <button
                            type="button"
                            onClick={() => onDelete(booking)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg transition-colors whitespace-nowrap"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
}
