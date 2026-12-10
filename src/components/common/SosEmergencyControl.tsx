import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  Crosshair,
  MapPin,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ApiClientError, api } from '../../api/client';
import type {
  EnrichedBooking,
  SosAlertView,
  SosEmergencyType,
} from '../../types/etoda';
import { formatRelativeTime } from './StatusText';

interface SosEmergencyControlProps {
  role: 'STUDENT' | 'DRIVER';
  bookings: EnrichedBooking[];
  sosAlerts?: SosAlertView[];
  defaultLocation?: string;
  onAlertSent: () => Promise<void>;
  compact?: boolean;
}

const EMERGENCY_OPTIONS: Array<{
  type: SosEmergencyType;
  label: string;
  hint: string;
}> = [
  {
    type: 'ROADSIDE_BREAKDOWN',
    label: 'Roadside Breakdown',
    hint: 'Flat tire, engine stall, or stranded tricycle',
  },
  {
    type: 'ACCIDENT_OR_INJURY',
    label: 'Accident / Collision',
    hint: 'Road collision or passenger/driver injury',
  },
  {
    type: 'SAFETY_THREAT',
    label: 'Safety / Security Threat',
    hint: 'Harassment, threat, or unsafe situation',
  },
  {
    type: 'MEDICAL_URGENT',
    label: 'Medical Emergency',
    hint: 'Urgent health assistance needed',
  },
  {
    type: 'OTHER',
    label: 'Other Urgent Situation',
    hint: 'Immediate TODA dispatcher help needed',
  },
];

export function formatSosEmergencyLabel(type: SosEmergencyType): string {
  return (
    EMERGENCY_OPTIONS.find((item) => item.type === type)?.label ||
    'Urgent Roadside Situation'
  );
}

export function SosEmergencyControl({
  role,
  bookings,
  sosAlerts = [],
  defaultLocation = '',
  onAlertSent,
  compact = false,
}: SosEmergencyControlProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [emergencyType, setEmergencyType] =
    useState<SosEmergencyType>('ROADSIDE_BREAKDOWN');
  const [selectedBookingId, setSelectedBookingId] = useState<string>('');
  const [locationLabel, setLocationLabel] = useState('');
  const [latitude, setLatitude] = useState<string | null>(null);
  const [longitude, setLongitude] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState<string | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSentAlert, setJustSentAlert] = useState<SosAlertView | null>(null);

  const linkableBookings = useMemo(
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

  const activeOpenAlerts = useMemo(
    () => sosAlerts.filter((a) => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED'),
    [sosAlerts],
  );

  function captureGpsCoordinates() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatusText('GPS unavailable on this device — enter your landmark above.');
      return;
    }
    setGpsLoading(true);
    setGpsStatusText('Acquiring GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude.toFixed(6);
        const lng = pos.coords.longitude.toFixed(6);
        setLatitude(lat);
        setLongitude(lng);
        setGpsLoading(false);
        setGpsStatusText(`GPS locked: ${lat}, ${lng}`);
      },
      () => {
        setGpsLoading(false);
        setGpsStatusText('GPS permission declined — dispatchers will use your typed location.');
      },
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 15000 },
    );
  }

  function openSosModal() {
    setError(null);
    const prioritized =
      linkableBookings.find((b) => b.status === 'IN_PROGRESS') ||
      linkableBookings.find((b) => b.status === 'ASSIGNED') ||
      linkableBookings[0] ||
      null;

    if (prioritized) {
      setSelectedBookingId(String(prioritized.id));
      setLocationLabel(`${prioritized.pickupPoint} → ${prioritized.destination}`);
    } else {
      setSelectedBookingId('');
      setLocationLabel(
        defaultLocation.trim() || 'SorSU – Bulan Campus / Zone 8 Road',
      );
    }

    setEmergencyType('ROADSIDE_BREAKDOWN');
    setDetails('');
    setLatitude(null);
    setLongitude(null);
    setGpsStatusText(null);
    setModalOpen(true);
  }

  useEffect(() => {
    if (!modalOpen) return;
    captureGpsCoordinates();
  }, [modalOpen]);

  async function handleSubmitSos(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      const created = await api.triggerSosAlert({
        emergencyType,
        locationLabel: locationLabel.trim(),
        bookingId: selectedBookingId ? Number(selectedBookingId) : null,
        latitude,
        longitude,
        details: details.trim() || undefined,
      });
      setJustSentAlert(created);
      setModalOpen(false);
      await onAlertSent();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to send SOS alert. Please try again or call emergency services.');
      }
    } finally {
      setSending(false);
    }
  }

  const latestActive = activeOpenAlerts[0] || justSentAlert;

  return (
    <>
      <button
        type="button"
        onClick={openSosModal}
        aria-label="Send SOS Emergency Alert to TODA Dispatchers"
        className={`inline-flex items-center justify-center gap-1.5 font-bold text-white bg-red-600 hover:bg-red-700 active:bg-red-800 border border-red-700 shadow-sm rounded-lg transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2 text-xs'
        }`}
      >
        <AlertOctagon className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>SOS Emergency</span>
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/65 dark:bg-black/80 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sos-modal-title"
        >
          <div className="w-full max-w-lg bg-white dark:bg-zinc-900 border-2 border-red-500 dark:border-red-700 rounded-xl shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto">
            <div className="px-4 sm:px-6 py-4 bg-red-600 text-white flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <h3 id="sos-modal-title" className="text-base font-bold">
                    Roadside SOS Emergency Alert
                  </h3>
                  <p className="text-xs text-red-100 mt-0.5">
                    Immediately alerts all online TODA dispatchers with your{' '}
                    {role === 'DRIVER' ? 'driver' : 'student'} identity, route, and location.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={sending}
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-red-100 hover:text-white hover:bg-red-700/70 transition-colors"
                aria-label="Close SOS modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitSos} className="p-4 sm:p-6 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 rounded-lg"
                >
                  {error}
                </div>
              )}

              <div>
                <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-2">
                  1. Emergency Type
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {EMERGENCY_OPTIONS.map((option) => {
                    const selected = emergencyType === option.type;
                    return (
                      <button
                        key={option.type}
                        type="button"
                        onClick={() => setEmergencyType(option.type)}
                        className={`text-left px-3 py-2.5 rounded-lg border transition-colors ${
                          selected
                            ? 'border-red-600 dark:border-red-500 bg-red-50 dark:bg-red-950/60 text-red-900 dark:text-red-100'
                            : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <div className="text-xs font-bold">{option.label}</div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {option.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {linkableBookings.length > 0 && (
                <div>
                  <label
                    htmlFor="sos-booking-select"
                    className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                  >
                    2. Linked Trip (Optional)
                  </label>
                  <select
                    id="sos-booking-select"
                    value={selectedBookingId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedBookingId(val);
                      const found = linkableBookings.find((b) => String(b.id) === val);
                      if (found) {
                        setLocationLabel(`${found.pickupPoint} → ${found.destination}`);
                      }
                    }}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
                  >
                    <option value="">General Roadside (Not tied to a specific booking)</option>
                    {linkableBookings.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.referenceCode} ({b.status}) — {b.pickupPoint} → {b.destination}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="sos-location-input"
                    className="block text-xs font-bold text-zinc-900 dark:text-zinc-100"
                  >
                    Current Road / Barangay / Landmark
                  </label>
                  <button
                    type="button"
                    disabled={gpsLoading}
                    onClick={captureGpsCoordinates}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-400 hover:underline disabled:opacity-60"
                  >
                    <Crosshair className="w-3 h-3" aria-hidden="true" />
                    <span>{gpsLoading ? 'Locating...' : 'Refresh GPS'}</span>
                  </button>
                </div>
                <input
                  id="sos-location-input"
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  placeholder="e.g. Near Obrero Junction, Bulan National Highway"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
                />
                {gpsStatusText && (
                  <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400 flex items-center gap-1 font-mono tabular-nums">
                    <MapPin className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
                    <span>{gpsStatusText}</span>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="sos-details-input"
                  className="block text-xs font-bold text-zinc-900 dark:text-zinc-100 mb-1"
                >
                  Additional Details for Dispatcher (Optional)
                </label>
                <textarea
                  id="sos-details-input"
                  rows={2}
                  maxLength={300}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="Describe what happened or what roadside help is needed..."
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-300 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-600"
                />
              </div>

              <div className="pt-1 flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={sending || locationLabel.trim().length < 3}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors disabled:opacity-60"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {sending ? 'Sending Urgent Alert...' : 'Send SOS Alert to Dispatchers'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {latestActive && latestActive.status !== 'RESOLVED' && !compact && (
        <div
          role="status"
          className="mt-3 p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-300 dark:border-red-800 text-xs text-red-900 dark:text-red-100 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" aria-hidden="true" />
            <span>
              <span className="font-bold">
                {latestActive.status === 'ACKNOWLEDGED'
                  ? `SOS Acknowledged by ${latestActive.acknowledgedByName || 'TODA Dispatch'}`
                  : 'Active SOS Alert Sent'}
              </span>{' '}
              — {formatSosEmergencyLabel(latestActive.emergencyType)} at{' '}
              <span className="font-semibold">{latestActive.locationLabel}</span> (
              {formatRelativeTime(latestActive.createdAt)})
            </span>
          </div>
        </div>
      )}
    </>
  );
}
