import {
  BookingStatus,
  PaymentMethod,
  PaymentStatus,
  TripStatus,
  UserRole,
  VALID_BOOKING_TRANSITIONS,
} from '../domain/enums.ts';
import type {
  Booking,
  DriverReview,
  DriverReviewView,
  EnrichedBooking,
} from '../domain/types.ts';
import { persistence } from '../infrastructure/database.ts';
import { ServiceError } from './authService.ts';
import { notificationService } from './notificationService.ts';
import { estimateBulanFare, estimateBulanTravelTime } from '../../shared/bulanFares.ts';

export function formatBookingReference(id: number): string {
  return `#BK-${String(id).padStart(4, '0')}`;
}

export function canTransitionBooking(from: BookingStatus, to: BookingStatus): boolean {
  return VALID_BOOKING_TRANSITIONS[from].includes(to);
}

export function splitBookingRoute(
  pickupPoint: string,
  destination?: string,
): { pickupPoint: string; destination: string } {
  const cleanDest = (destination || '').trim();
  const cleanPickup = (pickupPoint || '').trim();
  if (cleanDest) {
    return { pickupPoint: cleanPickup, destination: cleanDest };
  }
  const arrowParts = cleanPickup.split(/\s*->\s*/);
  if (arrowParts.length >= 2) {
    return {
      pickupPoint: arrowParts[0].trim(),
      destination: arrowParts.slice(1).join(' -> ').trim(),
    };
  }
  return {
    pickupPoint: cleanPickup,
    destination: 'Not specified',
  };
}

export async function buildReviewViewsBatch(
  reviewsList: DriverReview[],
): Promise<DriverReviewView[]> {
  if (reviewsList.length === 0) return [];
  const [allBookings, allProfiles, allUsers] = await Promise.all([
    persistence.listBookings(),
    persistence.listStudentProfiles(),
    persistence.listUsers(),
  ]);
  const bookingMap = new Map(allBookings.map((b) => [b.id, b]));
  const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
  const userMap = new Map(allUsers.map((u) => [u.id, u]));

  return reviewsList.map((review) => {
    const booking = bookingMap.get(review.bookingId);
    const profile = profileMap.get(review.studentProfileId);
    const studentUser = profile ? userMap.get(profile.userId) : undefined;
    const route = booking
      ? splitBookingRoute(booking.pickupPoint, booking.destination)
      : { pickupPoint: 'Bulan', destination: 'SorSU Campus' };

    return {
      id: review.id,
      bookingId: review.bookingId,
      referenceCode: formatBookingReference(review.bookingId),
      driverId: review.driverId,
      studentName: studentUser?.fullName || 'Student Commuter',
      rating: review.rating,
      comment: review.comment,
      routeLabel: `${route.pickupPoint} -> ${route.destination}`,
      createdAt: review.createdAt,
    };
  });
}

export async function enrichBookingsBatch(
  bookingsList: Booking[],
): Promise<EnrichedBooking[]> {
  if (bookingsList.length === 0) return [];

  const [allUsers, allProfiles, allDrivers, allTrips, allReviews] = await Promise.all([
    persistence.listUsers(),
    persistence.listStudentProfiles(),
    persistence.listDrivers(),
    persistence.listTrips(),
    persistence.listDriverReviews(),
  ]);

  const userMap = new Map(allUsers.map((u) => [u.id, u]));
  const profileMap = new Map(allProfiles.map((p) => [p.id, p]));
  const driverMap = new Map(allDrivers.map((d) => [d.id, d]));
  const tripMap = new Map(allTrips.map((t) => [t.bookingId, t]));
  const reviewMap = new Map(allReviews.map((r) => [r.bookingId, r]));
  const driverRatingTotals = new Map<number, { sum: number; count: number }>();
  for (const r of allReviews) {
    const prev = driverRatingTotals.get(r.driverId) || { sum: 0, count: 0 };
    prev.sum += r.rating;
    prev.count += 1;
    driverRatingTotals.set(r.driverId, prev);
  }

  return bookingsList.map((booking) => {
    const profile = profileMap.get(booking.studentProfileId);
    const studentUser = profile ? userMap.get(profile.userId) : undefined;
    const driver =
      booking.assignedDriverId !== null
        ? driverMap.get(booking.assignedDriverId)
        : undefined;
    const driverUser = driver ? userMap.get(driver.userId) : undefined;
    const driverStats = driver ? driverRatingTotals.get(driver.id) : undefined;
    const driverAverageRating =
      driverStats && driverStats.count > 0
        ? Number((driverStats.sum / driverStats.count).toFixed(1))
        : null;
    const driverReviewCount = driverStats?.count ?? 0;
    const archivedByUser =
      booking.archivedByUserId != null
        ? userMap.get(booking.archivedByUserId)
        : undefined;
    const trip = tripMap.get(booking.id) || null;
    const rawReview = reviewMap.get(booking.id);
    const route = splitBookingRoute(booking.pickupPoint, booking.destination);
    const travelTime = estimateBulanTravelTime(route.pickupPoint, route.destination, {
      status: booking.status,
      startedAt: trip?.startedAt ?? null,
      actualSpeedKmh: trip?.actualSpeedKmh ?? null,
      averageSpeedKmh: trip?.averageSpeedKmh ?? null,
    });

    return {
      ...booking,
      pickupPoint: route.pickupPoint,
      destination: route.destination,
      referenceCode: formatBookingReference(booking.id),
      studentName: studentUser?.fullName || 'Unknown Student',
      studentNumber: profile?.studentNumber || 'N/A',
      studentEmail: studentUser?.email || '',
      driverName: driverUser?.fullName || null,
      driverLicenseNumber: driver?.licenseNumber || null,
      driverAvailability: driver?.availability || null,
      driverAverageRating,
      driverReviewCount,
      trip,
      estimatedTravelMinutes: travelTime.estimatedMinutes,
      fareAmount: booking.fareAmount ?? 20,
      paymentMethod: booking.paymentMethod ?? PaymentMethod.CASH,
      paymentStatus: booking.paymentStatus ?? PaymentStatus.UNPAID,
      paymentReference: booking.paymentReference ?? null,
      paidAt: booking.paidAt ?? null,
      isArchived: Boolean(booking.isArchived),
      archivedAt: booking.archivedAt || null,
      archivedByUserId: booking.archivedByUserId ?? null,
      archivedByName: archivedByUser?.fullName || null,
      review: rawReview
        ? {
            id: rawReview.id,
            bookingId: rawReview.bookingId,
            referenceCode: formatBookingReference(rawReview.bookingId),
            driverId: rawReview.driverId,
            studentName: studentUser?.fullName || 'Student Commuter',
            rating: rawReview.rating,
            comment: rawReview.comment,
            routeLabel: `${route.pickupPoint} -> ${route.destination}`,
            createdAt: rawReview.createdAt,
          }
        : null,
    };
  });
}

export async function enrichBooking(booking: Booking): Promise<EnrichedBooking> {
  const [enriched] = await enrichBookingsBatch([booking]);
  return enriched;
}

export const bookingService = {
  async listBookingsForUser(userId: number, role: UserRole): Promise<EnrichedBooking[]> {
    const allBookings = await persistence.listBookings();
    if (role === UserRole.DISPATCHER) {
      return enrichBookingsBatch(allBookings);
    }
    if (role === UserRole.STUDENT) {
      const profile = await persistence.findStudentProfileByUserId(userId);
      if (!profile) return [];
      return enrichBookingsBatch(
        allBookings.filter((b) => b.studentProfileId === profile.id),
      );
    }
    if (role === UserRole.DRIVER) {
      const driver = await persistence.findDriverByUserId(userId);
      if (!driver) return [];
      return enrichBookingsBatch(
        allBookings.filter((b) => b.assignedDriverId === driver.id),
      );
    }
    return [];
  },

  async getBookingForUser(
    bookingId: number,
    userId: number,
    role: UserRole,
  ): Promise<EnrichedBooking> {
    const booking = await persistence.findBookingById(bookingId);
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (role === UserRole.STUDENT) {
      const profile = await persistence.findStudentProfileByUserId(userId);
      if (!profile || booking.studentProfileId !== profile.id) {
        throw new ServiceError(403, 'You do not have access to this booking.');
      }
    } else if (role === UserRole.DRIVER) {
      const driver = await persistence.findDriverByUserId(userId);
      if (!driver || booking.assignedDriverId !== driver.id) {
        throw new ServiceError(403, 'You do not have access to this booking.');
      }
    }
    return enrichBooking(booking);
  },

  async submitBooking(
    userId: number,
    input: {
      pickupPoint?: string;
      destination?: string;
      scheduledAt?: string;
      contactNumber?: string;
      notes?: string;
      fareAmount?: number;
      paymentMethod?: string;
      paymentReference?: string;
      markPaidNow?: boolean;
    },
  ): Promise<EnrichedBooking> {
    const user = await persistence.findUserById(userId);
    if (!user || user.role !== UserRole.STUDENT) {
      throw new ServiceError(403, 'Only students or boarders can submit advance bookings.');
    }

    const profile = await persistence.findStudentProfileByUserId(userId);
    if (!profile) {
      throw new ServiceError(400, 'Student profile record is missing.');
    }

    const fieldErrors: Record<string, string> = {};
    const pickupPoint = (input.pickupPoint || '').trim();
    const destination = (input.destination || '').trim();
    const scheduledAtRaw = (input.scheduledAt || '').trim();
    const contactNumber = (input.contactNumber || '').trim();
    const notes = (input.notes || '').trim();

    if (pickupPoint.length < 3) {
      fieldErrors.pickupPoint =
        'Pickup point must be at least 3 characters (e.g. Zone 8 Boarding House).';
    }
    if (destination.length < 3) {
      fieldErrors.destination =
        'Destination must be at least 3 characters (e.g. SorSU Bulan Main Gate).';
    }

    let scheduledDate: Date | null = null;
    if (!scheduledAtRaw) {
      fieldErrors.scheduledAt = 'Scheduled pickup date and time is required.';
    } else {
      scheduledDate = new Date(scheduledAtRaw);
      if (Number.isNaN(scheduledDate.getTime())) {
        fieldErrors.scheduledAt = 'Invalid scheduled date and time format.';
      } else if (scheduledDate.getTime() < Date.now() - 5 * 60_000) {
        fieldErrors.scheduledAt = 'Scheduled pickup time cannot be in the past.';
      }
    }

    const normalizedPhone = contactNumber.replace(/[\s-]/g, '');
    if (!/^(\+?63|0)9\d{9}$/.test(normalizedPhone)) {
      fieldErrors.contactNumber = 'Enter a valid PH mobile number (e.g. 09171234567).';
    }

    const rawFare =
      input.fareAmount === undefined || input.fareAmount === null
        ? estimateBulanFare(pickupPoint, destination).fareAmount
        : Number(input.fareAmount);
    if (!Number.isFinite(rawFare) || !Number.isInteger(rawFare) || rawFare < 10 || rawFare > 2000) {
      fieldErrors.fareAmount = 'Fare amount must be a whole peso amount between ₱10 and ₱2,000.';
    }

    const methodCandidate = String(input.paymentMethod || PaymentMethod.CASH)
      .trim()
      .toUpperCase();
    const validMethods: readonly string[] = [PaymentMethod.CASH];
    if (!validMethods.includes(methodCandidate)) {
      fieldErrors.paymentMethod = 'Only Cash payment is accepted.';
    }
    const paymentMethod = PaymentMethod.CASH;

    const paymentReference = (input.paymentReference || '').trim().slice(0, 100);

    if (Object.keys(fieldErrors).length > 0) {
      throw new ServiceError(400, 'Booking details failed validation.', fieldErrors);
    }

    const nowIso = new Date().toISOString();
    const paymentStatus = PaymentStatus.UNPAID;

    const booking = await persistence.createBooking({
      studentProfileId: profile.id,
      assignedDriverId: null,
      pickupPoint,
      destination,
      scheduledAt: scheduledDate!.toISOString(),
      contactNumber: normalizedPhone,
      status: BookingStatus.PENDING,
      notes: notes || undefined,
      createdAt: nowIso,
      fareAmount: rawFare,
      paymentMethod,
      paymentStatus,
      paymentReference: paymentReference || null,
      paidAt: null,
    });

    const ref = formatBookingReference(booking.id);
    const paymentLabel = ` · ₱${booking.fareAmount} (${paymentMethod})`;

    await notificationService.notifyDispatchers(
      booking.id,
      `New pending advance booking ${ref} from ${user.fullName} (${pickupPoint} -> ${destination})${paymentLabel}.`,
    );

    await notificationService.notifyUser(
      user.id,
      booking.id,
      `Booking ${ref} received and marked PENDING (${paymentMethod}, ₱${booking.fareAmount}). A TODA dispatcher will assign an available driver.`,
    );

    return enrichBooking(booking);
  },

  async recordBookingPayment(
    bookingId: number,
    actorUserId: number,
    actorRole: UserRole,
    input: {
      fareAmount?: number;
      paymentMethod?: string;
      paymentStatus?: string;
      paymentReference?: string;
    },
  ): Promise<EnrichedBooking> {
    const [actorUser, booking] = await Promise.all([
      persistence.findUserById(actorUserId),
      persistence.findBookingById(bookingId),
    ]);
    if (!actorUser) {
      throw new ServiceError(401, 'Authenticated user record not found.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }

    if (actorRole === UserRole.STUDENT) {
      const profile = await persistence.findStudentProfileByUserId(actorUserId);
      if (!profile || booking.studentProfileId !== profile.id) {
        throw new ServiceError(403, 'You can only update payment for your own bookings.');
      }
    } else if (actorRole === UserRole.DRIVER) {
      const driver = await persistence.findDriverByUserId(actorUserId);
      if (!driver || booking.assignedDriverId !== driver.id) {
        throw new ServiceError(403, 'You can only record payment for trips assigned to you.');
      }
    } else if (actorRole !== UserRole.DISPATCHER) {
      throw new ServiceError(403, 'You are not permitted to update booking payment.');
    }

    if (
      booking.status === BookingStatus.CANCELLED ||
      booking.status === BookingStatus.REJECTED
    ) {
      throw new ServiceError(
        409,
        `Cannot record payment for a ${booking.status} booking.`,
      );
    }

    const fieldErrors: Record<string, string> = {};

    const nextFare =
      input.fareAmount !== undefined && input.fareAmount !== null
        ? Number(input.fareAmount)
        : booking.fareAmount;
    if (
      !Number.isFinite(nextFare) ||
      !Number.isInteger(nextFare) ||
      nextFare < 10 ||
      nextFare > 2000
    ) {
      fieldErrors.fareAmount = 'Fare amount must be a whole peso amount between ₱10 and ₱2,000.';
    }

    const validMethods: readonly string[] = [PaymentMethod.CASH];
    const nextMethodRaw = (input.paymentMethod ?? booking.paymentMethod)
      .trim()
      .toUpperCase();
    if (!validMethods.includes(nextMethodRaw)) {
      fieldErrors.paymentMethod = 'Only Cash payment is supported.';
    }
    const nextMethod = PaymentMethod.CASH;

    const validStatuses: readonly string[] = [
      PaymentStatus.PAID,
      PaymentStatus.UNPAID,
    ];
    const nextStatusRaw = (input.paymentStatus ?? PaymentStatus.PAID)
      .trim()
      .toUpperCase();
    if (!validStatuses.includes(nextStatusRaw)) {
      fieldErrors.paymentStatus = 'Payment status must be PAID or UNPAID.';
    }
    const nextStatus = (
      validStatuses.includes(nextStatusRaw) ? nextStatusRaw : PaymentStatus.PAID
    ) as PaymentStatus;

    if (
      actorRole === UserRole.STUDENT &&
      booking.paymentStatus === PaymentStatus.PAID &&
      nextStatus === PaymentStatus.UNPAID
    ) {
      throw new ServiceError(
        403,
        'Only a driver or dispatcher can revert a confirmed payment back to UNPAID.',
      );
    }

    const nextReference =
      input.paymentReference !== undefined
        ? String(input.paymentReference || '').trim().slice(0, 100)
        : booking.paymentReference || '';

    if (Object.keys(fieldErrors).length > 0) {
      throw new ServiceError(400, 'Payment details failed validation.', fieldErrors);
    }

    const wasPaid = booking.paymentStatus === PaymentStatus.PAID;
    const nextPaidAt =
      nextStatus === PaymentStatus.PAID
        ? booking.paidAt || new Date().toISOString()
        : null;

    const updated = await persistence.updateBooking(booking.id, {
      fareAmount: nextFare,
      paymentMethod: nextMethod,
      paymentStatus: nextStatus,
      paymentReference: nextReference || null,
      paidAt: nextPaidAt,
    });

    if (nextStatus === PaymentStatus.PAID && !wasPaid) {
      const ref = formatBookingReference(booking.id);
      const refNote = nextReference ? ` (Ref: ${nextReference})` : '';
      const message = `Payment confirmed for booking ${ref}: ₱${nextFare} via ${nextMethod}${refNote} — recorded by ${actorUser.fullName}.`;

      const studentProfile = await persistence.findStudentProfileById(
        booking.studentProfileId,
      );
      if (studentProfile && studentProfile.userId !== actorUserId) {
        await notificationService.notifyUser(studentProfile.userId, booking.id, message);
      }
      if (booking.assignedDriverId !== null) {
        const assignedDriver = await persistence.findDriverById(
          booking.assignedDriverId,
        );
        if (assignedDriver && assignedDriver.userId !== actorUserId) {
          await notificationService.notifyUser(assignedDriver.userId, booking.id, message);
        }
      }
      if (actorRole !== UserRole.DISPATCHER) {
        await notificationService.notifyDispatchers(booking.id, message);
      }
    }

    return enrichBooking(updated!);
  },

  async cancelPendingBooking(userId: number, bookingId: number): Promise<EnrichedBooking> {
    const [profile, user, booking] = await Promise.all([
      persistence.findStudentProfileByUserId(userId),
      persistence.findUserById(userId),
      persistence.findBookingById(bookingId),
    ]);
    if (!profile || !user) {
      throw new ServiceError(403, 'Only the booking student can cancel a pending booking.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (booking.studentProfileId !== profile.id) {
      throw new ServiceError(403, 'You can only cancel your own bookings.');
    }
    if (
      booking.status !== BookingStatus.PENDING ||
      !canTransitionBooking(booking.status, BookingStatus.CANCELLED)
    ) {
      throw new ServiceError(
        409,
        `Cannot cancel booking in ${booking.status} state. Students may only cancel PENDING bookings.`,
      );
    }

    const updated = await persistence.updateBooking(booking.id, {
      status: BookingStatus.CANCELLED,
    });
    const ref = formatBookingReference(booking.id);

    await notificationService.notifyDispatchers(
      booking.id,
      `Booking ${ref} was cancelled by student ${user.fullName}.`,
    );

    return enrichBooking(updated!);
  },

  async markDriverArrived(driverUserId: number, bookingId: number): Promise<EnrichedBooking> {
    const [driver, driverUser, booking] = await Promise.all([
      persistence.findDriverByUserId(driverUserId),
      persistence.findUserById(driverUserId),
      persistence.findBookingById(bookingId),
    ]);
    if (!driver || !driverUser) {
      throw new ServiceError(403, 'Only tricycle drivers can mark arrival at pickup.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (booking.assignedDriverId !== driver.id) {
      throw new ServiceError(403, 'This booking is not assigned to you.');
    }
    if (booking.status !== BookingStatus.ASSIGNED) {
      throw new ServiceError(
        409,
        `Cannot mark arrival at pickup when booking is ${booking.status}. Expected ASSIGNED.`,
      );
    }

    const existingTrip = await persistence.findTripByBookingId(booking.id);
    if (existingTrip?.driverArrivedAt) {
      throw new ServiceError(
        409,
        'Pickup arrival has already been marked for this booking.',
      );
    }

    const nowIso = new Date().toISOString();
    if (existingTrip) {
      await persistence.updateTripByBookingId(booking.id, {
        driverArrivedAt: nowIso,
      });
    } else {
      await persistence.createTrip({
        bookingId: booking.id,
        driverArrivedAt: nowIso,
        startedAt: null,
        completedAt: null,
        arrivedConfirmedAt: null,
        status: TripStatus.SCHEDULED,
      });
    }

    const ref = formatBookingReference(booking.id);
    const profile = await persistence.findStudentProfileById(booking.studentProfileId);
    if (profile) {
      await notificationService.notifyUser(
        profile.userId,
        booking.id,
        `Driver ${driverUser.fullName} has arrived at your pickup point (${booking.pickupPoint}) for ${ref}.`,
      );
    }
    await notificationService.notifyDispatchers(
      booking.id,
      `Driver ${driverUser.fullName} arrived at pickup (${booking.pickupPoint}) for ${ref}.`,
    );

    return enrichBooking(booking);
  },

  async startTrip(driverUserId: number, bookingId: number): Promise<EnrichedBooking> {
    const [driver, driverUser, booking] = await Promise.all([
      persistence.findDriverByUserId(driverUserId),
      persistence.findUserById(driverUserId),
      persistence.findBookingById(bookingId),
    ]);
    if (!driver || !driverUser) {
      throw new ServiceError(403, 'Only tricycle drivers can start trips.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (booking.assignedDriverId !== driver.id) {
      throw new ServiceError(403, 'This booking is not assigned to you.');
    }
    if (!canTransitionBooking(booking.status, BookingStatus.IN_PROGRESS)) {
      throw new ServiceError(
        409,
        `Cannot start trip when booking is ${booking.status}. Expected ASSIGNED.`,
      );
    }

    const nowIso = new Date().toISOString();
    const updatedBooking = await persistence.updateBooking(booking.id, {
      status: BookingStatus.IN_PROGRESS,
    });

    const existingTrip = await persistence.findTripByBookingId(booking.id);
    if (existingTrip) {
      await persistence.updateTripByBookingId(booking.id, {
        startedAt: nowIso,
        status: TripStatus.IN_PROGRESS,
      });
    } else {
      await persistence.createTrip({
        bookingId: booking.id,
        startedAt: nowIso,
        completedAt: null,
        status: TripStatus.IN_PROGRESS,
      });
    }

    const ref = formatBookingReference(booking.id);
    const profile = await persistence.findStudentProfileById(booking.studentProfileId);
    if (profile) {
      await notificationService.notifyUser(
        profile.userId,
        booking.id,
        `Driver ${driverUser.fullName} started your trip (${ref}). Status is now IN_PROGRESS.`,
      );
    }
    await notificationService.notifyDispatchers(
      booking.id,
      `Trip ${ref} started by driver ${driverUser.fullName} (IN_PROGRESS).`,
    );

    return enrichBooking(updatedBooking!);
  },

  async completeTrip(driverUserId: number, bookingId: number): Promise<EnrichedBooking> {
    const [driver, driverUser, booking] = await Promise.all([
      persistence.findDriverByUserId(driverUserId),
      persistence.findUserById(driverUserId),
      persistence.findBookingById(bookingId),
    ]);
    if (!driver || !driverUser) {
      throw new ServiceError(403, 'Only tricycle drivers can mark drop-off.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (booking.assignedDriverId !== driver.id) {
      throw new ServiceError(403, 'This booking is not assigned to you.');
    }
    if (booking.status !== BookingStatus.IN_PROGRESS) {
      throw new ServiceError(
        409,
        `Cannot mark drop-off when booking is ${booking.status}. Expected IN_PROGRESS.`,
      );
    }

    const existingTrip = await persistence.findTripByBookingId(booking.id);
    if (
      existingTrip?.driverDroppedOffAt &&
      (!existingTrip.dropoffIssueReportedAt ||
        existingTrip.driverDroppedOffAt >= existingTrip.dropoffIssueReportedAt)
    ) {
      throw new ServiceError(
        409,
        'Drop-off has already been marked. Waiting for the commuter to confirm arrival at their destination.',
      );
    }

    const nowIso = new Date().toISOString();
    if (existingTrip) {
      await persistence.updateTripByBookingId(booking.id, {
        driverDroppedOffAt: nowIso,
        dropoffIssueNote: null,
        dropoffIssueReportedAt: null,
        status: TripStatus.IN_PROGRESS,
      });
    } else {
      await persistence.createTrip({
        bookingId: booking.id,
        startedAt: nowIso,
        driverDroppedOffAt: nowIso,
        completedAt: null,
        arrivedConfirmedAt: null,
        dropoffIssueNote: null,
        dropoffIssueReportedAt: null,
        status: TripStatus.IN_PROGRESS,
      });
    }

    const ref = formatBookingReference(booking.id);
    const profile = await persistence.findStudentProfileById(booking.studentProfileId);
    if (profile) {
      await notificationService.notifyUser(
        profile.userId,
        booking.id,
        `Driver ${driverUser.fullName} marked you dropped off at ${booking.destination} (${ref}). Confirm safe arrival at your exact booked destination to complete the trip.`,
      );
    }
    await notificationService.notifyDispatchers(
      booking.id,
      `Driver ${driverUser.fullName} marked drop-off at ${booking.destination} for ${ref}; awaiting commuter confirmation.`,
    );

    return enrichBooking(booking);
  },

  async markBookingCompletedByStaff(
    bookingId: number,
    actorUserId: number,
    actorRole: UserRole,
  ): Promise<EnrichedBooking> {
    if (actorRole !== UserRole.DRIVER && actorRole !== UserRole.DISPATCHER) {
      throw new ServiceError(
        403,
        'Only assigned drivers or TODA dispatchers can mark bookings completed.',
      );
    }

    const [actorUser, booking] = await Promise.all([
      persistence.findUserById(actorUserId),
      persistence.findBookingById(bookingId),
    ]);
    if (!actorUser) {
      throw new ServiceError(401, 'Authenticated user record not found.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }

    if (actorRole === UserRole.DRIVER) {
      const driver = await persistence.findDriverByUserId(actorUserId);
      if (!driver || booking.assignedDriverId !== driver.id) {
        throw new ServiceError(403, 'This booking is not assigned to you.');
      }
    }

    if (booking.status === BookingStatus.COMPLETED) {
      throw new ServiceError(409, 'Booking is already marked as COMPLETED.');
    }
    if (booking.status !== BookingStatus.IN_PROGRESS) {
      throw new ServiceError(
        409,
        `Cannot mark booking completed when status is ${booking.status}. Expected IN_PROGRESS.`,
      );
    }

    const existingTrip = await persistence.findTripByBookingId(booking.id);
    if (actorRole === UserRole.DRIVER) {
      const droppedOffAfterAnyIssue =
        Boolean(existingTrip?.driverDroppedOffAt) &&
        (!existingTrip?.dropoffIssueReportedAt ||
          existingTrip.driverDroppedOffAt! >= existingTrip.dropoffIssueReportedAt);
      if (!droppedOffAfterAnyIssue) {
        throw new ServiceError(
          409,
          'Please mark that the commuter has been dropped off at their booked destination before marking the trip Completed.',
        );
      }
    }

    const nowIso = new Date().toISOString();
    const updatedBooking = (await persistence.updateBooking(booking.id, {
      status: BookingStatus.COMPLETED,
    }))!;

    if (existingTrip) {
      await persistence.updateTripByBookingId(booking.id, {
        driverDroppedOffAt: existingTrip.driverDroppedOffAt ?? nowIso,
        completedAt: existingTrip.completedAt ?? nowIso,
        dropoffIssueNote: null,
        dropoffIssueReportedAt: null,
        status: TripStatus.COMPLETED,
      });
    } else {
      await persistence.createTrip({
        bookingId: booking.id,
        driverArrivedAt: null,
        startedAt: nowIso,
        driverDroppedOffAt: nowIso,
        completedAt: nowIso,
        arrivedConfirmedAt: null,
        dropoffIssueNote: null,
        dropoffIssueReportedAt: null,
        status: TripStatus.COMPLETED,
      });
    }

    const ref = formatBookingReference(booking.id);
    const actorLabel = actorRole === UserRole.DRIVER ? 'driver' : 'dispatcher';
    const profile = await persistence.findStudentProfileById(booking.studentProfileId);
    if (profile) {
      await notificationService.notifyUser(
        profile.userId,
        booking.id,
        `Trip ${ref} (${booking.destination}) has been marked COMPLETED by ${actorLabel} ${actorUser.fullName}.`,
      );
    }
    if (actorRole === UserRole.DISPATCHER && booking.assignedDriverId !== null) {
      const driver = await persistence.findDriverById(booking.assignedDriverId);
      if (driver) {
        await notificationService.notifyUser(
          driver.userId,
          booking.id,
          `Trip ${ref} (${booking.destination}) was marked COMPLETED by dispatcher ${actorUser.fullName}.`,
        );
      }
    }
    if (actorRole === UserRole.DRIVER) {
      await notificationService.notifyDispatchers(
        booking.id,
        `Trip ${ref} (${booking.destination}) was marked COMPLETED by driver ${actorUser.fullName}.`,
      );
    }

    return enrichBooking(updatedBooking);
  },

  async confirmPassengerArrived(
    studentUserId: number,
    bookingId: number,
  ): Promise<EnrichedBooking> {
    const [profile, user, booking] = await Promise.all([
      persistence.findStudentProfileByUserId(studentUserId),
      persistence.findUserById(studentUserId),
      persistence.findBookingById(bookingId),
    ]);
    if (!profile || !user) {
      throw new ServiceError(403, 'Only students can confirm trip arrival.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (booking.studentProfileId !== profile.id) {
      throw new ServiceError(403, 'You may only confirm arrival for your own booking.');
    }
    if (
      booking.status !== BookingStatus.IN_PROGRESS &&
      booking.status !== BookingStatus.COMPLETED
    ) {
      throw new ServiceError(
        409,
        `Cannot confirm arrival when booking is ${booking.status}. Expected IN_PROGRESS or COMPLETED.`,
      );
    }

    const existingTrip = await persistence.findTripByBookingId(booking.id);
    if (existingTrip?.arrivedConfirmedAt) {
      throw new ServiceError(409, 'Arrival has already been confirmed for this booking.');
    }

    const nowIso = new Date().toISOString();
    let updatedBooking = booking;
    if (booking.status === BookingStatus.IN_PROGRESS) {
      updatedBooking = (await persistence.updateBooking(booking.id, {
        status: BookingStatus.COMPLETED,
      }))!;
    }

    if (existingTrip) {
      await persistence.updateTripByBookingId(booking.id, {
        completedAt: existingTrip.completedAt ?? nowIso,
        arrivedConfirmedAt: nowIso,
        dropoffIssueNote: null,
        dropoffIssueReportedAt: null,
        status: TripStatus.COMPLETED,
      });
    } else {
      await persistence.createTrip({
        bookingId: booking.id,
        driverArrivedAt: null,
        startedAt: nowIso,
        driverDroppedOffAt: null,
        completedAt: nowIso,
        arrivedConfirmedAt: nowIso,
        dropoffIssueNote: null,
        dropoffIssueReportedAt: null,
        status: TripStatus.COMPLETED,
      });
    }

    const ref = formatBookingReference(booking.id);
    if (booking.assignedDriverId !== null) {
      const driver = await persistence.findDriverById(booking.assignedDriverId);
      if (driver) {
        await notificationService.notifyUser(
          driver.userId,
          booking.id,
          `Passenger ${user.fullName} confirmed safe drop-off at ${booking.destination} for ${ref}. Trip is now COMPLETED.`,
        );
      }
    }
    await notificationService.notifyDispatchers(
      booking.id,
      `Passenger ${user.fullName} confirmed safe drop-off at ${booking.destination} for ${ref} (COMPLETED).`,
    );

    return enrichBooking(updatedBooking);
  },

  async reportDropoffIssue(
    studentUserId: number,
    bookingId: number,
    rawNote: unknown,
  ): Promise<EnrichedBooking> {
    const [profile, user, booking] = await Promise.all([
      persistence.findStudentProfileByUserId(studentUserId),
      persistence.findUserById(studentUserId),
      persistence.findBookingById(bookingId),
    ]);
    if (!profile || !user) {
      throw new ServiceError(403, 'Only students can report a drop-off issue.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (booking.studentProfileId !== profile.id) {
      throw new ServiceError(403, 'You may only report a drop-off issue for your own booking.');
    }
    if (booking.status !== BookingStatus.IN_PROGRESS) {
      throw new ServiceError(
        409,
        `Cannot report a drop-off issue when booking is ${booking.status}. Expected IN_PROGRESS.`,
      );
    }

    const cleanNote = typeof rawNote === 'string' ? rawNote.trim().slice(0, 300) : '';
    if (cleanNote.length < 3) {
      throw new ServiceError(
        400,
        'Please describe where you were dropped off or what went wrong (at least 3 characters).',
        { note: 'Enter at least 3 characters explaining the drop-off location issue.' },
      );
    }

    const nowIso = new Date().toISOString();
    const existingTrip = await persistence.findTripByBookingId(booking.id);
    if (existingTrip) {
      await persistence.updateTripByBookingId(booking.id, {
        dropoffIssueNote: cleanNote,
        dropoffIssueReportedAt: nowIso,
        status: TripStatus.IN_PROGRESS,
      });
    } else {
      await persistence.createTrip({
        bookingId: booking.id,
        driverArrivedAt: null,
        startedAt: nowIso,
        driverDroppedOffAt: null,
        completedAt: null,
        arrivedConfirmedAt: null,
        dropoffIssueNote: cleanNote,
        dropoffIssueReportedAt: nowIso,
        status: TripStatus.IN_PROGRESS,
      });
    }

    const ref = formatBookingReference(booking.id);
    if (booking.assignedDriverId !== null) {
      const driver = await persistence.findDriverById(booking.assignedDriverId);
      if (driver) {
        await notificationService.notifyUser(
          driver.userId,
          booking.id,
          `Passenger ${user.fullName} reported they were NOT dropped off at exact destination (${booking.destination}) for ${ref}: "${cleanNote}"`,
        );
      }
    }
    await notificationService.notifyDispatchers(
      booking.id,
      `Drop-off issue reported by ${user.fullName} for ${ref} (destination: ${booking.destination}): "${cleanNote}"`,
    );

    return enrichBooking(booking);
  },

  async updateTripSpeed(
    driverUserId: number,
    bookingId: number,
    rawSpeed: unknown,
  ): Promise<EnrichedBooking> {
    const [driver, booking] = await Promise.all([
      persistence.findDriverByUserId(driverUserId),
      persistence.findBookingById(bookingId),
    ]);
    if (!driver) {
      throw new ServiceError(403, 'Only tricycle drivers can report trip speed.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (booking.assignedDriverId !== driver.id) {
      throw new ServiceError(403, 'This booking is not assigned to you.');
    }
    if (
      booking.status !== BookingStatus.ASSIGNED &&
      booking.status !== BookingStatus.IN_PROGRESS
    ) {
      throw new ServiceError(
        409,
        `Cannot report speed when booking is ${booking.status}.`,
      );
    }

    const parsedSpeed = Number(rawSpeed);
    if (!Number.isFinite(parsedSpeed) || parsedSpeed < 0 || parsedSpeed > 120) {
      throw new ServiceError(400, 'Actual speed must be between 0 and 120 km/h.', {
        speedKmh: 'Enter a valid tricycle speed between 0 and 120 km/h.',
      });
    }

    const roundedSpeed = Math.round(parsedSpeed);
    const nowIso = new Date().toISOString();
    const existingTrip = await persistence.findTripByBookingId(booking.id);

    if (existingTrip) {
      const prevAvg = existingTrip.averageSpeedKmh;
      const nextAverage =
        prevAvg === null || prevAvg === undefined
          ? roundedSpeed
          : prevAvg === 0 && roundedSpeed > 0
          ? roundedSpeed
          : Math.round((prevAvg * 2 + roundedSpeed) / 3);

      await persistence.updateTripByBookingId(booking.id, {
        actualSpeedKmh: roundedSpeed,
        averageSpeedKmh: nextAverage,
        speedUpdatedAt: nowIso,
      });
    } else {
      await persistence.createTrip({
        bookingId: booking.id,
        startedAt: booking.status === BookingStatus.IN_PROGRESS ? nowIso : null,
        completedAt: null,
        status:
          booking.status === BookingStatus.IN_PROGRESS
            ? TripStatus.IN_PROGRESS
            : TripStatus.SCHEDULED,
        actualSpeedKmh: roundedSpeed,
        averageSpeedKmh: roundedSpeed,
        speedUpdatedAt: nowIso,
      });
    }

    return enrichBooking(booking);
  },

  async archiveBooking(
    bookingId: number,
    actorUserId: number,
    actorRole: UserRole,
  ): Promise<EnrichedBooking> {
    const booking = await this.getBookingForUser(bookingId, actorUserId, actorRole);
    const archivableStatuses: readonly BookingStatus[] = [
      BookingStatus.COMPLETED,
      BookingStatus.CANCELLED,
      BookingStatus.REJECTED,
    ];
    if (!archivableStatuses.includes(booking.status)) {
      throw new ServiceError(
        409,
        `Cannot archive booking in ${booking.status} state. Only COMPLETED, CANCELLED, or REJECTED transactions can be archived.`,
      );
    }

    if (booking.isArchived) {
      return booking;
    }

    const updated = await persistence.updateBooking(booking.id, {
      isArchived: true,
      archivedAt: new Date().toISOString(),
      archivedByUserId: actorUserId,
    });
    return enrichBooking(updated!);
  },

  async unarchiveBooking(
    bookingId: number,
    actorUserId: number,
    actorRole: UserRole,
  ): Promise<EnrichedBooking> {
    const booking = await this.getBookingForUser(bookingId, actorUserId, actorRole);
    if (!booking.isArchived) {
      return booking;
    }

    const updated = await persistence.updateBooking(booking.id, {
      isArchived: false,
      archivedAt: null,
      archivedByUserId: null,
    });
    return enrichBooking(updated!);
  },

  async archiveClosedBookings(actorUserId: number, actorRole: UserRole): Promise<number> {
    if (actorRole !== UserRole.DISPATCHER) {
      throw new ServiceError(
        403,
        'Only TODA dispatchers can bulk-archive closed transactions.',
      );
    }
    const archivableStatuses: readonly BookingStatus[] = [
      BookingStatus.COMPLETED,
      BookingStatus.CANCELLED,
      BookingStatus.REJECTED,
    ];
    const nowIso = new Date().toISOString();
    const allBookings = await persistence.listBookings();
    let count = 0;
    for (const booking of allBookings) {
      if (!booking.isArchived && archivableStatuses.includes(booking.status)) {
        await persistence.updateBooking(booking.id, {
          isArchived: true,
          archivedAt: nowIso,
          archivedByUserId: actorUserId,
        });
        count += 1;
      }
    }
    return count;
  },

  async deleteBooking(
    bookingId: number,
    actorUserId: number,
    actorRole: UserRole,
  ): Promise<void> {
    if (actorRole === UserRole.DRIVER) {
      throw new ServiceError(403, 'Drivers cannot delete booking transactions.');
    }
    const booking = await this.getBookingForUser(bookingId, actorUserId, actorRole);
    const deletableStatuses: readonly BookingStatus[] = [
      BookingStatus.COMPLETED,
      BookingStatus.CANCELLED,
      BookingStatus.REJECTED,
    ];
    if (!deletableStatuses.includes(booking.status)) {
      throw new ServiceError(
        409,
        `Cannot delete booking in ${booking.status} state. Only COMPLETED, CANCELLED, or REJECTED transactions can be deleted.`,
      );
    }

    const deleted = await persistence.deleteBooking(booking.id);
    if (!deleted) {
      throw new ServiceError(404, 'Booking not found.');
    }
  },

  async submitDriverReview(
    bookingId: number,
    studentUserId: number,
    ratingInput: unknown,
    commentInput: unknown,
  ): Promise<EnrichedBooking> {
    const [profile, studentUser, booking] = await Promise.all([
      persistence.findStudentProfileByUserId(studentUserId),
      persistence.findUserById(studentUserId),
      persistence.findBookingById(bookingId),
    ]);
    if (!profile || !studentUser || studentUser.role !== UserRole.STUDENT) {
      throw new ServiceError(403, 'Only students can submit driver reviews.');
    }
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (booking.studentProfileId !== profile.id) {
      throw new ServiceError(403, 'You can only review trips from your own bookings.');
    }
    if (booking.status !== BookingStatus.COMPLETED) {
      throw new ServiceError(409, 'Only COMPLETED trips can be reviewed.');
    }
    if (booking.assignedDriverId === null) {
      throw new ServiceError(409, 'No driver is associated with this booking.');
    }
    if (await persistence.findDriverReviewByBookingId(booking.id)) {
      throw new ServiceError(409, 'A review has already been submitted for this trip.');
    }

    const rating = Number(ratingInput);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new ServiceError(400, 'Please select a star rating from 1 to 5.');
    }

    const comment =
      typeof commentInput === 'string' ? commentInput.trim().slice(0, 300) : '';
    const driver = await persistence.findDriverById(booking.assignedDriverId);
    if (!driver) {
      throw new ServiceError(404, 'Assigned driver record no longer exists.');
    }

    await persistence.createDriverReview({
      bookingId: booking.id,
      driverId: driver.id,
      studentProfileId: profile.id,
      rating,
      comment,
      createdAt: new Date().toISOString(),
    });

    const ref = formatBookingReference(booking.id);
    await notificationService.notifyUser(
      driver.userId,
      booking.id,
      `You received a ${rating}/5 review from ${studentUser.fullName} for trip ${ref}.`,
    );
    await notificationService.notifyDispatchers(
      booking.id,
      `New ${rating}/5 driver review submitted by ${studentUser.fullName} for trip ${ref}.`,
    );

    return enrichBooking(booking);
  },
};
