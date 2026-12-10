import {
  Ban,
  Banknote,
  CheckCircle2,
  Clock,
  Navigation,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  BookingStatus,
  DriverAvailability,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../types/etoda';

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-PH', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60_000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return `${days}d ago`;
}

const BOOKING_STATUS_META: Record<
  BookingStatus,
  { label: string; colorClass: string; Icon: typeof Clock }
> = {
  PENDING: {
    label: 'Pending',
    colorClass: 'text-amber-700 dark:text-amber-400',
    Icon: Clock,
  },
  ASSIGNED: {
    label: 'Assigned',
    colorClass: 'text-ssu-maroon-700 dark:text-rose-400',
    Icon: UserCheck,
  },
  IN_PROGRESS: {
    label: 'In Progress',
    colorClass: 'text-teal-700 dark:text-teal-400',
    Icon: Navigation,
  },
  COMPLETED: {
    label: 'Completed',
    colorClass: 'text-emerald-700 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  CANCELLED: {
    label: 'Cancelled',
    colorClass: 'text-zinc-500 dark:text-zinc-400',
    Icon: XCircle,
  },
  REJECTED: {
    label: 'Rejected',
    colorClass: 'text-red-700 dark:text-red-400',
    Icon: Ban,
  },
};

export function BookingStatusText({ status }: { status: BookingStatus }) {
  const meta = BOOKING_STATUS_META[status];
  const Icon = meta.Icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${meta.colorClass}`}>
      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

export function AvailabilityText({ availability }: { availability: DriverAvailability }) {
  const isAvailable = availability === 'AVAILABLE';
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
        isAvailable
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-zinc-500 dark:text-zinc-400'
      }`}
    >
      {isAvailable ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{isAvailable ? 'Available' : 'Unavailable'}</span>
    </span>
  );
}

export function formatRoleLabel(role: UserRole): string {
  if (role === 'DISPATCHER') return 'TODA Dispatcher';
  if (role === 'DRIVER') return 'Tricycle Driver';
  return 'Student / Boarder';
}

export function formatCurrencyPeso(amount: number | null | undefined): string {
  const safe = typeof amount === 'number' && Number.isFinite(amount) ? amount : 20;
  return `₱${safe.toLocaleString('en-PH')}`;
}

export function formatPaymentMethod(_method?: PaymentMethod): string {
  return 'Cash';
}

export function PaymentStatusText({
  status,
}: {
  status: PaymentStatus;
  method?: PaymentMethod;
}) {
  const isPaid = status === 'PAID';
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap ${
        isPaid
          ? 'text-emerald-700 dark:text-emerald-400'
          : 'text-amber-700 dark:text-amber-400'
      }`}
    >
      {isPaid ? (
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      ) : (
        <Banknote className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      )}
      <span>{isPaid ? 'Paid' : 'Unpaid'}</span>
    </span>
  );
}
