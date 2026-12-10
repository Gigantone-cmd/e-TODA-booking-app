import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  ExternalLink,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../../api/client';
import type { SosAlertView } from '../../types/etoda';
import { formatSosEmergencyLabel } from '../common/SosEmergencyControl';
import { formatRelativeTime } from '../common/StatusText';

interface DispatcherSosAlertsBannerProps {
  alerts: SosAlertView[];
  onUpdated: () => Promise<void>;
}

export function DispatcherSosAlertsBanner({
  alerts,
  onUpdated,
}: DispatcherSosAlertsBannerProps) {
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resolveNoteDrafts, setResolveNoteDrafts] = useState<Record<number, string>>({});

  const openAlerts = useMemo(
    () => alerts.filter((a) => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED'),
    [alerts],
  );

  if (openAlerts.length === 0) return null;

  async function handleAcknowledge(alertId: number) {
    setBusyId(alertId);
    setError(null);
    try {
      await api.acknowledgeSosAlert(alertId);
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to acknowledge SOS alert.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleResolve(alertId: number) {
    setBusyId(alertId);
    setError(null);
    try {
      await api.resolveSosAlert(alertId, resolveNoteDrafts[alertId]);
      setResolveNoteDrafts((prev) => {
        const copy = { ...prev };
        delete copy[alertId];
        return copy;
      });
      await onUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resolve SOS alert.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section
      aria-label="Active Urgent Roadside SOS Alerts"
      className="bg-red-50 dark:bg-red-950/60 border-2 border-red-500 dark:border-red-700 rounded-xl overflow-hidden shadow-sm"
    >
      <div className="px-4 sm:px-6 py-3.5 bg-red-600 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertOctagon className="w-5 h-5 shrink-0" aria-hidden="true" />
          <h2 className="text-sm sm:text-base font-bold">
            Urgent Roadside SOS Alerts ({openAlerts.length})
          </h2>
        </div>
        <span className="text-xs font-medium text-red-100">
          Immediate TODA dispatcher coordination required
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mx-4 sm:mx-6 mt-4 p-3 text-xs text-red-800 dark:text-red-200 bg-white dark:bg-zinc-900 border border-red-300 dark:border-red-700 rounded-lg"
        >
          {error}
        </div>
      )}

      <div className="divide-y divide-red-200 dark:divide-red-900/70">
        {openAlerts.map((alert) => {
          const isDriver = alert.senderRole === 'DRIVER';
          const hasCoords = Boolean(alert.latitude && alert.longitude);
          return (
            <div
              key={alert.id}
              className="p-4 sm:px-6 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-xs"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-red-700 dark:text-red-300 tabular-nums">
                    SOS-{String(alert.id).padStart(4, '0')}
                  </span>
                  <span className="font-bold text-zinc-900 dark:text-zinc-100">
                    {formatSosEmergencyLabel(alert.emergencyType)}
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400">·</span>
                  <span
                    className={`font-semibold ${
                      alert.status === 'ACTIVE'
                        ? 'text-red-700 dark:text-red-300'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {alert.status === 'ACTIVE'
                      ? 'Needs Immediate Response'
                      : `Acknowledged by ${alert.acknowledgedByName || 'Dispatcher'}`}
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400 tabular-nums">
                    · {formatRelativeTime(alert.createdAt)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-zinc-800 dark:text-zinc-200">
                  <span>
                    <span className="font-semibold">
                      {isDriver ? 'Tricycle Driver' : 'Student Commuter'}:
                    </span>{' '}
                    {alert.senderName}
                    {alert.senderIdentifier ? (
                      <span className="font-mono text-zinc-600 dark:text-zinc-400 ml-1">
                        ({alert.senderIdentifier})
                      </span>
                    ) : null}
                  </span>

                  {alert.senderContactNumber && (
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      <Phone className="w-3 h-3 text-red-600 dark:text-red-400" aria-hidden="true" />
                      <span>{alert.senderContactNumber}</span>
                    </span>
                  )}

                  {alert.bookingReferenceCode && (
                    <span className="font-mono text-zinc-700 dark:text-zinc-300">
                      Trip {alert.bookingReferenceCode} ({alert.bookingRouteLabel})
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-zinc-800 dark:text-zinc-200">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <MapPin className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
                    <span>{alert.locationLabel}</span>
                  </span>
                  {hasCoords && (
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${alert.latitude}&mlon=${alert.longitude}#map=16/${alert.latitude}/${alert.longitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-ssu-maroon-700 dark:text-rose-300 hover:underline tabular-nums"
                    >
                      <span>
                        GPS: {alert.latitude}, {alert.longitude}
                      </span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </div>

                {alert.details && (
                  <p className="text-zinc-700 dark:text-zinc-300 bg-white/80 dark:bg-zinc-900/80 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
                    {alert.details}
                  </p>
                )}
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  {alert.status === 'ACTIVE' && (
                    <button
                      type="button"
                      disabled={busyId === alert.id}
                      onClick={() => void handleAcknowledge(alert.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{busyId === alert.id ? 'Updating...' : 'Acknowledge SOS'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === alert.id}
                    onClick={() => void handleResolve(alert.id)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{busyId === alert.id ? 'Saving...' : 'Mark Resolved'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  maxLength={200}
                  value={resolveNoteDrafts[alert.id] || ''}
                  onChange={(e) =>
                    setResolveNoteDrafts((prev) => ({
                      ...prev,
                      [alert.id]: e.target.value,
                    }))
                  }
                  placeholder="Optional resolution note..."
                  aria-label={`Resolution note for SOS-${alert.id}`}
                  className="w-full sm:w-56 px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-red-200 dark:border-red-800 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
