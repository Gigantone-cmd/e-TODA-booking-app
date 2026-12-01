import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Banknote, CheckCircle2, X } from 'lucide-react';
import { ApiClientError, api } from '../../api/client';
import type {
  EnrichedBooking,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../../types/etoda';
import { formatCurrencyPeso } from './StatusText';

interface PaymentModalProps {
  booking: EnrichedBooking | null;
  actorRole: UserRole;
  onClose: () => void;
  onSaved: (updated: EnrichedBooking) => Promise<void> | void;
}

export function PaymentModal({
  booking,
  actorRole,
  onClose,
  onSaved,
}: PaymentModalProps) {
  const [fareAmount, setFareAmount] = useState<string>('20');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('PAID');
  const [paymentReference, setPaymentReference] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!booking) return;
    setFareAmount(String(booking.fareAmount ?? 20));
    setPaymentMethod('CASH');
    setPaymentStatus('PAID');
    setPaymentReference(booking.paymentReference ?? '');
    setError(null);
    setFieldErrors({});
  }, [booking]);

  if (!booking) return null;

  const canRevertToUnpaid = actorRole === 'DISPATCHER' || actorRole === 'DRIVER';
  const canEditFare = actorRole === 'DISPATCHER' || actorRole === 'DRIVER' || booking.status === 'PENDING';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!booking) return;
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      const updated = await api.recordPayment(booking.id, {
        fareAmount: Number(fareAmount),
        paymentMethod,
        paymentStatus,
        paymentReference,
      });
      await onSaved(updated);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors || {});
      } else {
        setError('Unable to record payment. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-zinc-900/40">
      <div
        className="w-full max-w-md bg-white border border-zinc-200 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-label={`Record payment for ${booking.referenceCode}`}
      >
        <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-semibold text-zinc-900 truncate">
              Commuter Payment — {booking.referenceCode}
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5 truncate">
              {booking.pickupPoint} → {booking.destination}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-md transition-colors shrink-0"
            aria-label="Close payment modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
          {error && (
            <div
              role="alert"
              className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="modal-fare-amount"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Tricycle Fare (PHP)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-zinc-500">
                ₱
              </span>
              <input
                id="modal-fare-amount"
                type="number"
                min={10}
                max={2000}
                step={1}
                disabled={!canEditFare}
                value={fareAmount}
                onChange={(e) => setFareAmount(e.target.value)}
                className="w-full pl-8 pr-3.5 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700 disabled:bg-zinc-100 disabled:text-zinc-600"
              />
            </div>
            {fieldErrors.fareAmount && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.fareAmount}</p>
            )}
            {!canEditFare && (
              <p className="mt-1 text-[11px] text-zinc-500">
                Fare locked at {formatCurrencyPeso(booking.fareAmount)} after dispatch.
              </p>
            )}
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-700 mb-1.5">
              Payment Method
            </span>
            <div className="p-3 rounded-lg border border-ssu-maroon-700 bg-ssu-maroon-50 text-ssu-maroon-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Banknote className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Cash</span>
              </div>
              <span className="text-[11px] text-ssu-maroon-700">
                Pay driver upon pickup or drop-off
              </span>
            </div>
          </div>

          {canRevertToUnpaid && (
            <div>
              <span className="block text-xs font-medium text-zinc-700 mb-1.5">
                Payment Status
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentStatus('PAID')}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    paymentStatus === 'PAID'
                      ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  Paid
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentStatus('UNPAID')}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    paymentStatus === 'UNPAID'
                      ? 'border-amber-700 bg-amber-50 text-amber-800'
                      : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50'
                  }`}
                >
                  Unpaid
                </button>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="modal-payment-ref"
              className="block text-xs font-medium text-zinc-700 mb-1.5"
            >
              Receipt / Payment Note (Optional)
            </label>
            <input
              id="modal-payment-ref"
              type="text"
              maxLength={100}
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder="e.g. Paid exact cash to driver"
              className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-ssu-maroon-700"
            />
            {fieldErrors.paymentReference && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.paymentReference}</p>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-ssu-maroon-700 hover:bg-ssu-maroon-800 rounded-lg transition-colors disabled:opacity-60"
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {saving
                  ? 'Saving...'
                  : paymentStatus === 'PAID'
                  ? 'Confirm Payment'
                  : 'Update Payment'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
