import {
  BookingStatus,
  DriverAvailability,
  TripStatus,
  UserRole,
} from '../domain/enums.ts';
import type {
  DriverQueueItem,
  EnrichedBooking,
  UserRecordView,
} from '../domain/types.ts';
import { persistence } from '../infrastructure/database.ts';
import { hashPassword } from '../infrastructure/password.ts';
import { ServiceError } from './authService.ts';
import {
  buildReviewViewsBatch,
  canTransitionBooking,
  enrichBooking,
  formatBookingReference,
  splitBookingRoute,
} from './bookingService.ts';
import { notificationService } from './notificationService.ts';

export const dispatchService = {
  async listDriverQueue(): Promise<DriverQueueItem[]> {
    const [bookings, drivers, allUsers, allReviews] = await Promise.all([
      persistence.listBookings(),
      persistence.listDrivers(),
      persistence.listUsers(),
      persistence.listDriverReviews(),
    ]);

    const userMap = new Map(allUsers.map((u) => [u.id, u]));
    const reviewViews = await buildReviewViewsBatch(allReviews);

    return drivers.map((driver) => {
      const user = userMap.get(driver.userId);
      const activeAssignments = bookings.filter(
        (b) =>
          b.assignedDriverId === driver.id &&
          (b.status === BookingStatus.ASSIGNED || b.status === BookingStatus.IN_PROGRESS),
      ).length;
      const completedTrips = bookings.filter(
        (b) => b.assignedDriverId === driver.id && b.status === BookingStatus.COMPLETED,
      ).length;
      const driverReviews = reviewViews.filter((r) => r.driverId === driver.id);
      const reviewCount = driverReviews.length;
      const averageRating =
        reviewCount > 0
          ? Number(
              (
                driverReviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount
              ).toFixed(1),
            )
          : null;

      return {
        id: driver.id,
        userId: driver.userId,
        fullName: user?.fullName || 'Unknown Driver',
        email: user?.email || '',
        licenseNumber: driver.licenseNumber,
        availability: driver.availability,
        activeAssignments,
        completedTrips,
        averageRating,
        reviewCount,
        reviews: driverReviews,
      };
    });
  },

  async listPublicDriverRatings(): Promise<DriverQueueItem[]> {
    const queue = await this.listDriverQueue();
    return queue.map((item) => ({
      ...item,
      email: '',
    }));
  },

  async setDriverAvailability(
    actorUserId: number,
    actorRole: UserRole,
    driverId: number,
    availability: DriverAvailability,
  ): Promise<DriverQueueItem> {
    if (
      availability !== DriverAvailability.AVAILABLE &&
      availability !== DriverAvailability.UNAVAILABLE
    ) {
      throw new ServiceError(400, 'Invalid availability value.');
    }

    const driver = await persistence.findDriverById(driverId);
    if (!driver) {
      throw new ServiceError(404, 'Driver record not found.');
    }

    if (actorRole === UserRole.DRIVER && driver.userId !== actorUserId) {
      throw new ServiceError(403, 'Drivers can only update their own availability.');
    }
    if (actorRole === UserRole.STUDENT) {
      throw new ServiceError(403, 'Students cannot modify driver availability.');
    }

    await persistence.updateDriver(driver.id, { availability });
    const queue = await this.listDriverQueue();
    return queue.find((d) => d.id === driver.id)!;
  },

  async assignDriver(bookingId: number, driverId: number): Promise<EnrichedBooking> {
    const [booking, driver] = await Promise.all([
      persistence.findBookingById(bookingId),
      persistence.findDriverById(driverId),
    ]);
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (!canTransitionBooking(booking.status, BookingStatus.ASSIGNED)) {
      throw new ServiceError(
        409,
        `Cannot assign driver when booking is ${booking.status}. Booking must be PENDING.`,
      );
    }
    if (!driver) {
      throw new ServiceError(404, 'Selected driver not found.');
    }
    if (driver.availability !== DriverAvailability.AVAILABLE) {
      throw new ServiceError(
        409,
        'Selected driver is currently UNAVAILABLE. Keep booking PENDING or choose an AVAILABLE driver.',
      );
    }

    const driverUser = await persistence.findUserById(driver.userId);
    const updatedBooking = await persistence.updateBooking(booking.id, {
      assignedDriverId: driver.id,
      status: BookingStatus.ASSIGNED,
    });

    const existingTrip = await persistence.findTripByBookingId(booking.id);
    if (!existingTrip) {
      await persistence.createTrip({
        bookingId: booking.id,
        startedAt: null,
        completedAt: null,
        status: TripStatus.SCHEDULED,
      });
    } else {
      await persistence.updateTripByBookingId(booking.id, { status: TripStatus.SCHEDULED });
    }

    const ref = formatBookingReference(booking.id);
    const profile = await persistence.findStudentProfileById(booking.studentProfileId);
    if (profile) {
      await notificationService.notifyUser(
        profile.userId,
        booking.id,
        `Driver ${driverUser?.fullName || 'TODA Driver'} (${driver.licenseNumber}) has been assigned to booking ${ref}.`,
      );
    }
    if (driverUser) {
      const route = splitBookingRoute(booking.pickupPoint, booking.destination);
      await notificationService.notifyUser(
        driverUser.id,
        booking.id,
        `New assignment ${ref}: ${route.pickupPoint} -> ${route.destination} at ${new Date(booking.scheduledAt).toLocaleString()}.`,
      );
    }

    return enrichBooking(updatedBooking!);
  },

  async rejectBooking(bookingId: number, reason?: string): Promise<EnrichedBooking> {
    const booking = await persistence.findBookingById(bookingId);
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (!canTransitionBooking(booking.status, BookingStatus.REJECTED)) {
      throw new ServiceError(
        409,
        `Cannot reject booking in ${booking.status} state. Only PENDING bookings can be rejected.`,
      );
    }

    const cleanReason = (reason || '').trim();
    const updatedBooking = await persistence.updateBooking(booking.id, {
      status: BookingStatus.REJECTED,
      notes: cleanReason
        ? `${booking.notes ? `${booking.notes} · ` : ''}Dispatcher note: ${cleanReason}`
        : booking.notes,
    });

    const ref = formatBookingReference(booking.id);
    const profile = await persistence.findStudentProfileById(booking.studentProfileId);
    if (profile) {
      await notificationService.notifyUser(
        profile.userId,
        booking.id,
        `Booking ${ref} was REJECTED by the dispatcher.${cleanReason ? ` Reason: ${cleanReason}` : ''}`,
      );
    }

    return enrichBooking(updatedBooking!);
  },

  async cancelAssignment(bookingId: number, reason?: string): Promise<EnrichedBooking> {
    const booking = await persistence.findBookingById(bookingId);
    if (!booking) {
      throw new ServiceError(404, 'Booking not found.');
    }
    if (
      booking.status !== BookingStatus.ASSIGNED ||
      !canTransitionBooking(booking.status, BookingStatus.CANCELLED)
    ) {
      throw new ServiceError(
        409,
        `Cannot cancel assignment in ${booking.status} state. Only ASSIGNED bookings can have their assignment cancelled.`,
      );
    }

    const cleanReason = (reason || '').trim();
    const previousDriver =
      booking.assignedDriverId !== null
        ? await persistence.findDriverById(booking.assignedDriverId)
        : undefined;

    const updatedBooking = await persistence.updateBooking(booking.id, {
      status: BookingStatus.CANCELLED,
      notes: cleanReason
        ? `${booking.notes ? `${booking.notes} · ` : ''}Cancellation note: ${cleanReason}`
        : booking.notes,
    });

    if (await persistence.findTripByBookingId(booking.id)) {
      await persistence.updateTripByBookingId(booking.id, { status: TripStatus.CANCELLED });
    }

    const ref = formatBookingReference(booking.id);
    const profile = await persistence.findStudentProfileById(booking.studentProfileId);
    if (profile) {
      await notificationService.notifyUser(
        profile.userId,
        booking.id,
        `Assignment for booking ${ref} was CANCELLED by the dispatcher.${cleanReason ? ` Note: ${cleanReason}` : ''}`,
      );
    }
    if (previousDriver) {
      const route = splitBookingRoute(booking.pickupPoint, booking.destination);
      await notificationService.notifyUser(
        previousDriver.userId,
        booking.id,
        `Assignment ${ref} (${route.pickupPoint} -> ${route.destination}) has been cancelled by the dispatcher.`,
      );
    }

    return enrichBooking(updatedBooking!);
  },

  async listUserRecords(): Promise<UserRecordView[]> {
    const [allUsers, allProfiles, allDrivers, allDispatchers] = await Promise.all([
      persistence.listUsers(),
      persistence.listStudentProfiles(),
      persistence.listDrivers(),
      persistence.listDispatcherProfiles(),
    ]);
    const profileByUser = new Map(allProfiles.map((p) => [p.userId, p]));
    const driverByUser = new Map(allDrivers.map((d) => [d.userId, d]));
    const dispatcherByUser = new Map(allDispatchers.map((dp) => [dp.userId, dp]));

    return allUsers.map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      profilePictureUrl: u.profilePictureUrl ?? null,
      createdAt: u.createdAt,
      studentProfile: profileByUser.get(u.id) || null,
      driver: driverByUser.get(u.id) || null,
      dispatcherProfile: dispatcherByUser.get(u.id) || null,
    }));
  },

  async createUserRecord(input: {
    fullName?: string;
    email?: string;
    password?: string;
    role?: UserRole;
    studentNumber?: string;
    pickupAddress?: string;
    licenseNumber?: string;
    availability?: DriverAvailability;
    dispatcherCode?: string;
    assignedTerminal?: string;
    contactNumber?: string;
  }): Promise<UserRecordView> {
    const fieldErrors: Record<string, string> = {};
    const fullName = (input.fullName || '').trim();
    const email = (input.email || '').trim().toLowerCase();
    const password = input.password || 'etoda2026';
    const role = input.role;

    if (fullName.length < 2) fieldErrors.fullName = 'Full name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      fieldErrors.email = 'Valid email is required.';
    } else if (await persistence.findUserByEmail(email)) {
      fieldErrors.email = 'Email already exists.';
    }
    if (!role || !Object.values(UserRole).includes(role)) {
      fieldErrors.role = 'Valid role is required.';
    }
    if (role === UserRole.STUDENT && !(input.studentNumber || '').trim()) {
      fieldErrors.studentNumber = 'Student number is required for student accounts.';
    }
    if (role === UserRole.DRIVER && !(input.licenseNumber || '').trim()) {
      fieldErrors.licenseNumber = 'License number is required for driver accounts.';
    }
    if (role === UserRole.DISPATCHER) {
      if (!(input.dispatcherCode || '').trim()) {
        fieldErrors.dispatcherCode = 'Dispatcher ID / TODA badge is required.';
      }
      if (!(input.assignedTerminal || '').trim()) {
        fieldErrors.assignedTerminal = 'Assigned terminal / station is required.';
      }
      const contact = (input.contactNumber || '').replace(/[\s-]/g, '');
      if (!/^(\+?63|0)9\d{9}$/.test(contact)) {
        fieldErrors.contactNumber = 'Enter a valid PH mobile number (e.g. 09171234567).';
      }
    }
    if (Object.keys(fieldErrors).length > 0) {
      throw new ServiceError(400, 'Invalid user record details.', fieldErrors);
    }

    const user = await persistence.createUser({
      fullName,
      email,
      passwordHash: hashPassword(password),
      role: role!,
      createdAt: new Date().toISOString(),
    });

    let studentProfile = null;
    let driver = null;
    let dispatcherProfile = null;

    if (role === UserRole.STUDENT) {
      studentProfile = await persistence.createStudentProfile({
        userId: user.id,
        studentNumber: (input.studentNumber || '').trim(),
        pickupAddress: (input.pickupAddress || 'SorSU Bulan Campus').trim(),
      });
    } else if (role === UserRole.DRIVER) {
      driver = await persistence.createDriver({
        userId: user.id,
        licenseNumber: (input.licenseNumber || '').trim(),
        availability:
          input.availability === DriverAvailability.UNAVAILABLE
            ? DriverAvailability.UNAVAILABLE
            : DriverAvailability.AVAILABLE,
      });
    } else if (role === UserRole.DISPATCHER) {
      dispatcherProfile = await persistence.createDispatcherProfile({
        userId: user.id,
        dispatcherCode: (input.dispatcherCode || '').trim(),
        assignedTerminal: (input.assignedTerminal || '').trim(),
        contactNumber: (input.contactNumber || '').replace(/[\s-]/g, ''),
      });
    }

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      studentProfile,
      driver,
      dispatcherProfile,
    };
  },

  async updateUserRecord(
    userId: number,
    input: {
      fullName?: string;
      studentNumber?: string;
      pickupAddress?: string;
      licenseNumber?: string;
      availability?: DriverAvailability;
      dispatcherCode?: string;
      assignedTerminal?: string;
      contactNumber?: string;
    },
  ): Promise<UserRecordView> {
    const user = await persistence.findUserById(userId);
    if (!user) {
      throw new ServiceError(404, 'User not found.');
    }
    if (input.fullName !== undefined && input.fullName.trim().length >= 2) {
      await persistence.updateUser(userId, { fullName: input.fullName.trim() });
    }
    if (user.role === UserRole.STUDENT) {
      await persistence.updateStudentProfile(userId, {
        studentNumber: input.studentNumber?.trim(),
        pickupAddress: input.pickupAddress?.trim(),
      });
    }
    if (user.role === UserRole.DRIVER) {
      const driver = await persistence.findDriverByUserId(userId);
      if (driver) {
        await persistence.updateDriver(driver.id, {
          licenseNumber: input.licenseNumber?.trim(),
          availability: input.availability,
        });
      }
    }
    if (user.role === UserRole.DISPATCHER) {
      const existingDispatcher = await persistence.findDispatcherProfileByUserId(userId);
      if (existingDispatcher) {
        await persistence.updateDispatcherProfile(userId, {
          dispatcherCode: input.dispatcherCode?.trim(),
          assignedTerminal: input.assignedTerminal?.trim(),
          contactNumber: input.contactNumber?.replace(/[\s-]/g, ''),
        });
      } else if (
        input.dispatcherCode?.trim() ||
        input.assignedTerminal?.trim() ||
        input.contactNumber?.trim()
      ) {
        await persistence.createDispatcherProfile({
          userId,
          dispatcherCode: (input.dispatcherCode || `DISP-${userId}`).trim(),
          assignedTerminal: (
            input.assignedTerminal || 'SorSU Bulan Main Gate Terminal'
          ).trim(),
          contactNumber: (input.contactNumber || '09171234500').replace(/[\s-]/g, ''),
        });
      }
    }

    const [updated, studentProfile, driver, dispatcherProfile] = await Promise.all([
      persistence.findUserById(userId),
      persistence.findStudentProfileByUserId(userId),
      persistence.findDriverByUserId(userId),
      persistence.findDispatcherProfileByUserId(userId),
    ]);
    return {
      id: updated!.id,
      fullName: updated!.fullName,
      email: updated!.email,
      role: updated!.role,
      createdAt: updated!.createdAt,
      studentProfile: studentProfile || null,
      driver: driver || null,
      dispatcherProfile: dispatcherProfile || null,
    };
  },

  async deleteUserRecord(userId: number, actorUserId: number): Promise<void> {
    if (userId === actorUserId) {
      throw new ServiceError(409, 'You cannot delete your own active dispatcher account.');
    }
    const user = await persistence.findUserById(userId);
    if (!user) {
      throw new ServiceError(404, 'User record not found.');
    }

    const bookings = await persistence.listBookings();
    if (user.role === UserRole.DRIVER) {
      const driver = await persistence.findDriverByUserId(userId);
      if (driver) {
        const hasActive = bookings.some(
          (b) =>
            b.assignedDriverId === driver.id &&
            (b.status === BookingStatus.ASSIGNED || b.status === BookingStatus.IN_PROGRESS),
        );
        if (hasActive) {
          throw new ServiceError(
            409,
            'Cannot delete a driver who has active ASSIGNED or IN_PROGRESS trips.',
          );
        }
      }
    }

    if (user.role === UserRole.STUDENT) {
      const profile = await persistence.findStudentProfileByUserId(userId);
      if (profile) {
        const hasActive = bookings.some(
          (b) =>
            b.studentProfileId === profile.id &&
            (b.status === BookingStatus.PENDING ||
              b.status === BookingStatus.ASSIGNED ||
              b.status === BookingStatus.IN_PROGRESS),
        );
        if (hasActive) {
          throw new ServiceError(
            409,
            'Cannot delete a student who has active PENDING, ASSIGNED, or IN_PROGRESS bookings.',
          );
        }
      }
    }

    await persistence.deleteUser(userId);
  },

  async deleteDriverRecord(driverId: number, actorUserId: number): Promise<void> {
    const driver = await persistence.findDriverById(driverId);
    if (!driver) {
      throw new ServiceError(404, 'Driver record not found.');
    }
    await this.deleteUserRecord(driver.userId, actorUserId);
  },

  async listReviewsForDriverUser(driverUserId: number) {
    const driver = await persistence.findDriverByUserId(driverUserId);
    if (!driver) {
      throw new ServiceError(404, 'Driver profile not found.');
    }
    const rawReviews = await persistence.listDriverReviewsByDriverId(driver.id);
    const reviews = await buildReviewViewsBatch(rawReviews);
    const reviewCount = reviews.length;
    const averageRating =
      reviewCount > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(1))
        : null;
    return { averageRating, reviewCount, reviews };
  },

  async deleteDriverReview(reviewId: number): Promise<void> {
    const deleted = await persistence.deleteDriverReview(reviewId);
    if (!deleted) {
      throw new ServiceError(404, 'Driver review not found.');
    }
  },
};
