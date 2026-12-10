import { UserRole } from '../domain/enums.ts';
import type {
  SosAlert,
  SosAlertStatus,
  SosAlertView,
  SosEmergencyType,
} from '../domain/types.ts';
import { persistence } from '../infrastructure/database.ts';
import { ServiceError } from './authService.ts';
import { notificationService } from './notificationService.ts';

const ALLOWED_EMERGENCY_TYPES = new Set<SosEmergencyType>([
  'ROADSIDE_BREAKDOWN',
  'ACCIDENT_OR_INJURY',
  'SAFETY_THREAT',
  'MEDICAL_URGENT',
  'OTHER',
]);

const EMERGENCY_LABELS: Record<SosEmergencyType, string> = {
  ROADSIDE_BREAKDOWN: 'Roadside Breakdown',
  ACCIDENT_OR_INJURY: 'Accident / Collision',
  SAFETY_THREAT: 'Safety / Security Threat',
  MEDICAL_URGENT: 'Medical Emergency',
  OTHER: 'Urgent Roadside Situation',
};

const STATUS_PRIORITY: Record<SosAlertStatus, number> = {
  ACTIVE: 0,
  ACKNOWLEDGED: 1,
  RESOLVED: 2,
};

function sanitizeCoord(raw: unknown, min: number, max: number): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num.toFixed(6);
}

async function enrichSosAlerts(alerts: SosAlert[]): Promise<SosAlertView[]> {
  if (alerts.length === 0) return [];

  const [users, studentProfiles, drivers, bookings] = await Promise.all([
    persistence.listUsers(),
    persistence.listStudentProfiles(),
    persistence.listDrivers(),
    persistence.listBookings(),
  ]);

  const userById = new Map(users.map((u) => [u.id, u]));
  const studentByUserId = new Map(studentProfiles.map((s) => [s.userId, s]));
  const driverByUserId = new Map(drivers.map((d) => [d.userId, d]));
  const bookingById = new Map(bookings.map((b) => [b.id, b]));

  return alerts.map((alert) => {
    const sender = userById.get(alert.senderUserId);
    const studentProfile = studentByUserId.get(alert.senderUserId);
    const driver = driverByUserId.get(alert.senderUserId);
    const booking = alert.bookingId ? bookingById.get(alert.bookingId) : undefined;
    const acknowledger = alert.acknowledgedByUserId
      ? userById.get(alert.acknowledgedByUserId)
      : undefined;

    const senderIdentifier =
      alert.senderRole === UserRole.DRIVER
        ? driver?.licenseNumber || null
        : studentProfile?.studentNumber || null;

    const senderContactNumber =
      sender?.contactNumber || booking?.contactNumber || null;

    return {
      ...alert,
      senderName: sender?.fullName || 'e-TODA User',
      senderEmail: sender?.email || '',
      senderContactNumber,
      senderIdentifier,
      bookingReferenceCode: booking
        ? `BK-${String(booking.id).padStart(4, '0')}`
        : null,
      bookingRouteLabel: booking
        ? `${booking.pickupPoint} → ${booking.destination || 'SorSU Bulan Campus'}`
        : null,
      acknowledgedByName: acknowledger?.fullName || null,
    };
  });
}

export const sosService = {
  async listAlertsForUser(userId: number, role: UserRole): Promise<SosAlertView[]> {
    const rawAlerts =
      role === UserRole.DISPATCHER
        ? await persistence.listSosAlerts()
        : await persistence.listSosAlertsBySenderUserId(userId);

    const enriched = await enrichSosAlerts(rawAlerts);
    if (role === UserRole.DISPATCHER) {
      enriched.sort((a, b) => {
        const statusDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
        if (statusDiff !== 0) return statusDiff;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
    return enriched;
  },

  async createAlert(
    userId: number,
    role: UserRole,
    input: {
      emergencyType?: string;
      locationLabel?: string;
      bookingId?: number | null;
      latitude?: string | number | null;
      longitude?: string | number | null;
      details?: string;
    },
  ): Promise<SosAlertView> {
    if (role !== UserRole.STUDENT && role !== UserRole.DRIVER) {
      throw new ServiceError(
        403,
        'Only Student Commuters and Tricycle Drivers can trigger roadside SOS alerts.',
      );
    }

    const user = await persistence.findUserById(userId);
    if (!user) {
      throw new ServiceError(404, 'Account not found.');
    }

    const rawType = String(input.emergencyType || 'ROADSIDE_BREAKDOWN')
      .trim()
      .toUpperCase() as SosEmergencyType;
    const emergencyType: SosEmergencyType = ALLOWED_EMERGENCY_TYPES.has(rawType)
      ? rawType
      : 'OTHER';

    const locationLabel = String(input.locationLabel || '').trim();
    if (locationLabel.length < 3 || locationLabel.length > 160) {
      throw new ServiceError(
        400,
        'Please enter your current road, zone, or landmark (at least 3 characters).',
        { locationLabel: 'Location or nearby landmark is required.' },
      );
    }

    const details = String(input.details || '').trim().slice(0, 300) || null;
    const latitude = sanitizeCoord(input.latitude, -90, 90);
    const longitude = sanitizeCoord(input.longitude, -180, 180);

    let validatedBookingId: number | null = null;
    if (input.bookingId !== undefined && input.bookingId !== null) {
      const parsedId = Number(input.bookingId);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        throw new ServiceError(400, 'Invalid booking reference selected.');
      }
      const booking = await persistence.findBookingById(parsedId);
      if (!booking) {
        throw new ServiceError(404, 'Selected booking was not found.');
      }
      if (role === UserRole.STUDENT) {
        const profile = await persistence.findStudentProfileByUserId(userId);
        if (!profile || booking.studentProfileId !== profile.id) {
          throw new ServiceError(403, 'You cannot link another commuter booking to SOS.');
        }
      } else if (role === UserRole.DRIVER) {
        const driver = await persistence.findDriverByUserId(userId);
        if (!driver || booking.assignedDriverId !== driver.id) {
          throw new ServiceError(403, 'You cannot link an unassigned trip to SOS.');
        }
      }
      validatedBookingId = booking.id;
    }

    const created = await persistence.createSosAlert({
      senderUserId: userId,
      senderRole: role,
      bookingId: validatedBookingId,
      emergencyType,
      locationLabel,
      latitude,
      longitude,
      details,
      status: 'ACTIVE',
      acknowledgedByUserId: null,
      acknowledgedAt: null,
      resolvedAt: null,
      resolutionNote: null,
      createdAt: new Date().toISOString(),
    });

    if (validatedBookingId) {
      const refCode = `BK-${String(validatedBookingId).padStart(4, '0')}`;
      const roleLabel = role === UserRole.DRIVER ? 'Driver' : 'Student';
      const issueLabel = EMERGENCY_LABELS[emergencyType];
      await notificationService.notifyDispatchers(
        validatedBookingId,
        `URGENT SOS (${issueLabel}): ${roleLabel} ${user.fullName} reported an emergency at ${locationLabel} on trip ${refCode}.${details ? ` Details: ${details}` : ''}`,
      );
    }

    const [enriched] = await enrichSosAlerts([created]);
    return enriched;
  },

  async acknowledgeAlert(alertId: number, dispatcherUserId: number): Promise<SosAlertView> {
    const existing = await persistence.findSosAlertById(alertId);
    if (!existing) {
      throw new ServiceError(404, 'SOS alert not found.');
    }
    if (existing.status === 'RESOLVED') {
      throw new ServiceError(409, 'This SOS alert has already been resolved.');
    }

    const now = new Date().toISOString();
    const updated =
      (await persistence.updateSosAlert(alertId, {
        status: 'ACKNOWLEDGED',
        acknowledgedByUserId: dispatcherUserId,
        acknowledgedAt: existing.acknowledgedAt || now,
      })) || existing;

    if (updated.bookingId) {
      await notificationService.notifyUser(
        updated.senderUserId,
        updated.bookingId,
        `TODA Dispatcher acknowledged your SOS emergency alert at ${updated.locationLabel} and is coordinating assistance.`,
      );
    }

    const [enriched] = await enrichSosAlerts([updated]);
    return enriched;
  },

  async resolveAlert(
    alertId: number,
    dispatcherUserId: number,
    resolutionNote?: string,
  ): Promise<SosAlertView> {
    const existing = await persistence.findSosAlertById(alertId);
    if (!existing) {
      throw new ServiceError(404, 'SOS alert not found.');
    }
    if (existing.status === 'RESOLVED') {
      throw new ServiceError(409, 'This SOS alert is already marked resolved.');
    }

    const now = new Date().toISOString();
    const cleanNote = String(resolutionNote || '').trim().slice(0, 240) || null;
    const updated =
      (await persistence.updateSosAlert(alertId, {
        status: 'RESOLVED',
        acknowledgedByUserId: existing.acknowledgedByUserId || dispatcherUserId,
        acknowledgedAt: existing.acknowledgedAt || now,
        resolvedAt: now,
        resolutionNote: cleanNote,
      })) || existing;

    if (updated.bookingId) {
      await notificationService.notifyUser(
        updated.senderUserId,
        updated.bookingId,
        `Your SOS alert at ${updated.locationLabel} was marked Resolved by TODA Dispatch.${cleanNote ? ` Note: ${cleanNote}` : ''}`,
      );
    }

    const [enriched] = await enrichSosAlerts([updated]);
    return enriched;
  },
};
