import { and, desc, eq } from 'drizzle-orm';
import { db, hasDatabaseConfig, pool } from '../../src/db/index.ts';
import {
  bookings,
  dispatcherProfiles,
  driverReviews,
  drivers,
  emailOtpChallenges,
  notifications,
  phoneOtpChallenges,
  sosAlerts,
  studentProfiles,
  trips,
  users,
} from '../../src/db/schema.ts';
import {
  BookingStatus,
  DriverAvailability,
  PaymentMethod,
  PaymentStatus,
  TripStatus,
  UserRole,
} from '../domain/enums.ts';
import type {
  Booking,
  DispatcherProfile,
  Driver,
  DriverReview,
  EmailOtpChallenge,
  InAppNotification,
  PhoneOtpChallenge,
  SosAlert,
  SosAlertStatus,
  SosEmergencyType,
  StudentProfile,
  Trip,
  User,
} from '../domain/types.ts';
import { hashPassword } from './password.ts';
import { JsonFilePersistence } from './jsonDatabase.ts';

function getPgErrorCode(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const errObj = error as { code?: unknown; cause?: unknown };
  if (typeof errObj.code === 'string') return errObj.code;
  if (errObj.cause && typeof errObj.cause === 'object') {
    const causeCode = (errObj.cause as { code?: unknown }).code;
    if (typeof causeCode === 'string') return causeCode;
  }
  return undefined;
}

function dbError(action: string, error: unknown): Error {
  const errorMessage = error instanceof Error ? error.message : String(error);
  console.error(`Database query failed (${action}):`, errorMessage);
  if (
    error instanceof Error &&
    typeof (error as Error & { status?: unknown }).status === 'number'
  ) {
    return error;
  }
  const code = getPgErrorCode(error);
  if (!hasDatabaseConfig()) {
    return Object.assign(
      new Error(
        'Database is not configured. Configure Cloud SQL (SQL_HOST, SQL_USER, SQL_PASSWORD, SQL_DB_NAME) or add DATABASE_URL in your environment variables.',
      ),
      { status: 503, cause: error },
    );
  }
  if (
    code === 'ECONNREFUSED' ||
    code === 'ENOTFOUND' ||
    code === 'ETIMEDOUT' ||
    code === 'ECONNRESET' ||
    code === 'EPIPE' ||
    code === '57P01' ||
    code === '57P02' ||
    code === '57P03' ||
    code === '28P01' ||
    code === '3D000' ||
    code === 'SELF_SIGNED_CERT_IN_CHAIN' ||
    errorMessage.includes('Connection terminated')
  ) {
    return Object.assign(
      new Error(
        'Unable to connect to PostgreSQL right now. Please try again in a moment.',
      ),
      { status: 503, cause: error },
    );
  }
  return new Error('Database query failed. Please try again later.', { cause: error });
}

async function ensureExternalTablesExist(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      uid TEXT NOT NULL UNIQUE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      contact_number TEXT,
      phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
      email_verified BOOLEAN NOT NULL DEFAULT FALSE,
      profile_picture_url TEXT,
      created_at TEXT NOT NULL
    );

    ALTER TABLE users ADD COLUMN IF NOT EXISTS contact_number TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;

    CREATE TABLE IF NOT EXISTS email_otp_challenges (
      id SERIAL PRIMARY KEY,
      challenge_id TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS phone_otp_challenges (
      id SERIAL PRIMARY KEY,
      challenge_id TEXT NOT NULL UNIQUE,
      contact_number TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_profiles (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      student_number TEXT NOT NULL,
      pickup_address TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS drivers (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      license_number TEXT NOT NULL,
      availability TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dispatcher_profiles (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      dispatcher_code TEXT NOT NULL,
      assigned_terminal TEXT NOT NULL,
      contact_number TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id SERIAL PRIMARY KEY,
      student_profile_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
      assigned_driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
      pickup_point TEXT NOT NULL,
      destination TEXT NOT NULL,
      scheduled_at TEXT NOT NULL,
      contact_number TEXT NOT NULL,
      status TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL,
      fare_amount INTEGER NOT NULL DEFAULT 20,
      payment_method TEXT NOT NULL DEFAULT 'CASH',
      payment_status TEXT NOT NULL DEFAULT 'UNPAID',
      payment_reference TEXT,
      paid_at TEXT,
      is_archived BOOLEAN NOT NULL DEFAULT FALSE,
      archived_at TEXT,
      archived_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS trips (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
      driver_arrived_at TEXT,
      started_at TEXT,
      driver_dropped_off_at TEXT,
      completed_at TEXT,
      arrived_confirmed_at TEXT,
      dropoff_issue_note TEXT,
      dropoff_issue_reported_at TEXT,
      status TEXT NOT NULL,
      actual_speed_kmh INTEGER,
      average_speed_kmh INTEGER,
      speed_updated_at TEXT
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      is_read BOOLEAN NOT NULL DEFAULT FALSE
    );

    CREATE TABLE IF NOT EXISTS driver_reviews (
      id SERIAL PRIMARY KEY,
      booking_id INTEGER NOT NULL UNIQUE REFERENCES bookings(id) ON DELETE CASCADE,
      driver_id INTEGER NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
      student_profile_id INTEGER NOT NULL REFERENCES student_profiles(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL,
      comment TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sos_alerts (
      id SERIAL PRIMARY KEY,
      sender_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      sender_role TEXT NOT NULL,
      booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
      emergency_type TEXT NOT NULL,
      location_label TEXT NOT NULL,
      latitude TEXT,
      longitude TEXT,
      details TEXT,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      acknowledged_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      acknowledged_at TEXT,
      resolved_at TEXT,
      resolution_note TEXT,
      created_at TEXT NOT NULL
    );
  `);
}

function mapUser(row: typeof users.$inferSelect): User {
  return {
    id: row.id,
    fullName: row.fullName,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role as UserRole,
    contactNumber: row.contactNumber ?? null,
    phoneVerified: Boolean(row.phoneVerified),
    emailVerified: Boolean(row.emailVerified),
    profilePictureUrl: row.profilePictureUrl ?? null,
    createdAt: row.createdAt,
  };
}

function mapEmailOtpChallenge(
  row: typeof emailOtpChallenges.$inferSelect,
): EmailOtpChallenge {
  return {
    id: row.id,
    challengeId: row.challengeId,
    email: row.email,
    otpHash: row.otpHash,
    salt: row.salt,
    attempts: row.attempts,
    expiresAt: row.expiresAt,
    consumedAt: row.consumedAt ?? null,
    createdAt: row.createdAt,
  };
}

function mapPhoneOtpChallenge(
  row: typeof phoneOtpChallenges.$inferSelect,
): PhoneOtpChallenge {
  return {
    id: row.id,
    challengeId: row.challengeId,
    contactNumber: row.contactNumber,
    otpHash: row.otpHash,
    salt: row.salt,
    attempts: row.attempts,
    expiresAt: row.expiresAt,
    consumedAt: row.consumedAt ?? null,
    createdAt: row.createdAt,
  };
}

function mapStudentProfile(row: typeof studentProfiles.$inferSelect): StudentProfile {
  return {
    id: row.id,
    userId: row.userId,
    studentNumber: row.studentNumber,
    pickupAddress: row.pickupAddress,
  };
}

function mapDriver(row: typeof drivers.$inferSelect): Driver {
  return {
    id: row.id,
    userId: row.userId,
    licenseNumber: row.licenseNumber,
    availability: row.availability as DriverAvailability,
  };
}

function mapDispatcherProfile(
  row: typeof dispatcherProfiles.$inferSelect,
): DispatcherProfile {
  return {
    id: row.id,
    userId: row.userId,
    dispatcherCode: row.dispatcherCode,
    assignedTerminal: row.assignedTerminal,
    contactNumber: row.contactNumber,
  };
}

function mapBooking(row: typeof bookings.$inferSelect): Booking {
  return {
    id: row.id,
    studentProfileId: row.studentProfileId,
    assignedDriverId: row.assignedDriverId,
    pickupPoint: row.pickupPoint,
    destination: row.destination,
    scheduledAt: row.scheduledAt,
    contactNumber: row.contactNumber,
    status: row.status as BookingStatus,
    notes: row.notes ?? undefined,
    createdAt: row.createdAt,
    fareAmount: row.fareAmount,
    paymentMethod: (row.paymentMethod === PaymentMethod.CASH
      ? row.paymentMethod
      : PaymentMethod.CASH) as PaymentMethod,
    paymentStatus: row.paymentStatus as PaymentStatus,
    paymentReference: row.paymentReference ?? null,
    paidAt: row.paidAt ?? null,
    isArchived: row.isArchived,
    archivedAt: row.archivedAt,
    archivedByUserId: row.archivedByUserId,
  };
}

function mapTrip(row: typeof trips.$inferSelect): Trip {
  return {
    id: row.id,
    bookingId: row.bookingId,
    driverArrivedAt: row.driverArrivedAt ?? null,
    startedAt: row.startedAt,
    driverDroppedOffAt: row.driverDroppedOffAt ?? null,
    completedAt: row.completedAt,
    arrivedConfirmedAt: row.arrivedConfirmedAt ?? null,
    dropoffIssueNote: row.dropoffIssueNote ?? null,
    dropoffIssueReportedAt: row.dropoffIssueReportedAt ?? null,
    status: row.status as TripStatus,
    actualSpeedKmh: row.actualSpeedKmh ?? null,
    averageSpeedKmh: row.averageSpeedKmh ?? null,
    speedUpdatedAt: row.speedUpdatedAt ?? null,
  };
}

function mapNotification(row: typeof notifications.$inferSelect): InAppNotification {
  return {
    id: row.id,
    userId: row.userId,
    bookingId: row.bookingId,
    message: row.message,
    createdAt: row.createdAt,
    isRead: row.isRead,
  };
}

function mapDriverReview(row: typeof driverReviews.$inferSelect): DriverReview {
  return {
    id: row.id,
    bookingId: row.bookingId,
    driverId: row.driverId,
    studentProfileId: row.studentProfileId,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.createdAt,
  };
}

function mapSosAlert(row: typeof sosAlerts.$inferSelect): SosAlert {
  return {
    id: row.id,
    senderUserId: row.senderUserId,
    senderRole: row.senderRole as UserRole,
    bookingId: row.bookingId ?? null,
    emergencyType: row.emergencyType as SosEmergencyType,
    locationLabel: row.locationLabel,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    details: row.details ?? null,
    status: row.status as SosAlertStatus,
    acknowledgedByUserId: row.acknowledgedByUserId ?? null,
    acknowledgedAt: row.acknowledgedAt ?? null,
    resolvedAt: row.resolvedAt ?? null,
    resolutionNote: row.resolutionNote ?? null,
    createdAt: row.createdAt,
  };
}

class PostgresPersistence {
  private seeded = false;
  private seedingPromise: Promise<void> | null = null;
  private sosTableEnsured = false;

  private async ensureSosTable(): Promise<void> {
    await this.ensureSeeded();
    if (this.sosTableEnsured) return;
    try {
      await db.select({ id: sosAlerts.id }).from(sosAlerts).limit(1);
      this.sosTableEnsured = true;
    } catch (err) {
      if (getPgErrorCode(err) === '42P01') {
        await pool.query(`
          CREATE TABLE IF NOT EXISTS sos_alerts (
            id SERIAL PRIMARY KEY,
            sender_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            sender_role TEXT NOT NULL,
            booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
            emergency_type TEXT NOT NULL,
            location_label TEXT NOT NULL,
            latitude TEXT,
            longitude TEXT,
            details TEXT,
            status TEXT NOT NULL DEFAULT 'ACTIVE',
            acknowledged_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            acknowledged_at TEXT,
            resolved_at TEXT,
            resolution_note TEXT,
            created_at TEXT NOT NULL
          );
        `);
        this.sosTableEnsured = true;
        return;
      }
      throw err;
    }
  }

  async ensureSeeded(): Promise<void> {
    if (this.seeded) return;
    if (this.seedingPromise) {
      await this.seedingPromise;
      return;
    }

    this.seedingPromise = (async () => {
      try {
        let existing: Array<{ id: number }>;
        try {
          existing = await db.select({ id: users.id }).from(users).limit(1);
        } catch (err) {
          if (getPgErrorCode(err) === '42P01') {
            await ensureExternalTablesExist();
            existing = await db.select({ id: users.id }).from(users).limit(1);
          } else {
            throw err;
          }
        }
        if (existing.length > 0) {
          this.seeded = true;
          return;
        }

        const now = Date.now();
        const iso = (offsetMinutes: number) =>
          new Date(now + offsetMinutes * 60_000).toISOString();
        const demoPass = hashPassword('etoda2026');

        await db.transaction(async (tx) => {
          const checkAgain = await tx.select({ id: users.id }).from(users).limit(1);
          if (checkAgain.length > 0) return;

          const insertedUsers = await tx
            .insert(users)
            .values([
              {
                uid: 'seed-dispatcher-1',
                fullName: 'Niño Gigantone',
                email: 'dispatcher@sorsu-etoda.ph',
                passwordHash: demoPass,
                role: UserRole.DISPATCHER,
                createdAt: iso(-1440),
              },
              {
                uid: 'seed-student-1',
                fullName: 'Julius Glomar',
                email: 'student1@sorsu.edu.ph',
                passwordHash: demoPass,
                role: UserRole.STUDENT,
                createdAt: iso(-1300),
              },
              {
                uid: 'seed-student-2',
                fullName: 'Clarisse Mendoza',
                email: 'student2@sorsu.edu.ph',
                passwordHash: demoPass,
                role: UserRole.STUDENT,
                createdAt: iso(-1200),
              },
              {
                uid: 'seed-student-3',
                fullName: 'Marco Villareal',
                email: 'student3@sorsu.edu.ph',
                passwordHash: demoPass,
                role: UserRole.STUDENT,
                createdAt: iso(-1100),
              },
              {
                uid: 'seed-driver-1',
                fullName: 'Arwin Gojo',
                email: 'driver1@sorsu-etoda.ph',
                passwordHash: demoPass,
                role: UserRole.DRIVER,
                createdAt: iso(-1000),
              },
              {
                uid: 'seed-driver-2',
                fullName: 'Jamel Bitancor',
                email: 'driver2@sorsu-etoda.ph',
                passwordHash: demoPass,
                role: UserRole.DRIVER,
                createdAt: iso(-950),
              },
              {
                uid: 'seed-driver-3',
                fullName: 'Ramon Escober',
                email: 'driver3@sorsu-etoda.ph',
                passwordHash: demoPass,
                role: UserRole.DRIVER,
                createdAt: iso(-900),
              },
            ])
            .returning();

          const [dispatcher, st1, st2, st3, dr1, dr2, dr3] = insertedUsers;

          const insertedProfiles = await tx
            .insert(studentProfiles)
            .values([
              {
                userId: st1.id,
                studentNumber: '2023-0412-B',
                pickupAddress: 'Zone 8 Boarding House, Bulan',
              },
              {
                userId: st2.id,
                studentNumber: '2024-0189-B',
                pickupAddress: 'Zone 4 Poblacion Gate, Bulan',
              },
              {
                userId: st3.id,
                studentNumber: '2022-0731-B',
                pickupAddress: 'Fabrica Road Dormitory, Bulan',
              },
            ])
            .returning();

          const [prof1, prof2] = insertedProfiles;

          const insertedDrivers = await tx
            .insert(drivers)
            .values([
              {
                userId: dr1.id,
                licenseNumber: 'D04-21-008412',
                availability: DriverAvailability.AVAILABLE,
              },
              {
                userId: dr2.id,
                licenseNumber: 'D04-20-005931',
                availability: DriverAvailability.AVAILABLE,
              },
              {
                userId: dr3.id,
                licenseNumber: 'D04-19-003118',
                availability: DriverAvailability.UNAVAILABLE,
              },
            ])
            .returning();

          const [driver1] = insertedDrivers;

          await tx.insert(dispatcherProfiles).values({
            userId: dispatcher.id,
            dispatcherCode: 'DISP-BULAN-01',
            assignedTerminal: 'SorSU Bulan Main Gate Terminal',
            contactNumber: '09171234500',
          });

          const insertedBookings = await tx
            .insert(bookings)
            .values([
              {
                studentProfileId: prof1.id,
                assignedDriverId: null,
                pickupPoint: 'Zone 8 Boarding House',
                destination: 'SorSU Bulan Main Gate',
                scheduledAt: iso(45),
                contactNumber: '09171234501',
                status: BookingStatus.PENDING,
                notes: 'Morning 8:00 AM laboratory class',
                createdAt: iso(-18),
                fareAmount: 20,
                paymentMethod: PaymentMethod.CASH,
                paymentStatus: PaymentStatus.UNPAID,
                paymentReference: null,
                paidAt: null,
                isArchived: false,
              },
              {
                studentProfileId: prof2.id,
                assignedDriverId: driver1.id,
                pickupPoint: 'Zone 4 Poblacion Gate',
                destination: 'CICT Building',
                scheduledAt: iso(25),
                contactNumber: '09182345612',
                status: BookingStatus.ASSIGNED,
                notes: '2 passengers with project boards',
                createdAt: iso(-42),
                fareAmount: 20,
                paymentMethod: PaymentMethod.CASH,
                paymentStatus: PaymentStatus.UNPAID,
                paymentReference: null,
                paidAt: null,
                isArchived: false,
              },
              {
                studentProfileId: prof1.id,
                assignedDriverId: driver1.id,
                pickupPoint: 'SorSU Bulan Main Gate',
                destination: 'Bulan Public Market Terminal',
                scheduledAt: iso(-180),
                contactNumber: '09171234501',
                status: BookingStatus.COMPLETED,
                notes: 'Afternoon dismissal trip',
                createdAt: iso(-240),
                fareAmount: 25,
                paymentMethod: PaymentMethod.CASH,
                paymentStatus: PaymentStatus.PAID,
                paymentReference: 'Cash collected on drop-off',
                paidAt: iso(-164),
                isArchived: false,
              },
              {
                studentProfileId: prof2.id,
                assignedDriverId: null,
                pickupPoint: 'Zone 4 Poblacion Gate',
                destination: 'SorSU Bulan Main Gate',
                scheduledAt: iso(-300),
                contactNumber: '09182345612',
                status: BookingStatus.CANCELLED,
                notes: 'Class moved online',
                createdAt: iso(-360),
                fareAmount: 20,
                paymentMethod: PaymentMethod.CASH,
                paymentStatus: PaymentStatus.UNPAID,
                paymentReference: null,
                paidAt: null,
                isArchived: false,
              },
            ])
            .returning();

          const [bk1, bk2, bk4] = insertedBookings;

          await tx.insert(trips).values([
            {
              bookingId: bk2.id,
              startedAt: null,
              completedAt: null,
              status: TripStatus.SCHEDULED,
            },
            {
              bookingId: bk4.id,
              startedAt: iso(-178),
              completedAt: iso(-164),
              status: TripStatus.COMPLETED,
            },
          ]);

          await tx.insert(notifications).values([
            {
              userId: dispatcher.id,
              bookingId: bk1.id,
              message: `New pending advance booking #BK-${String(bk1.id).padStart(4, '0')} from Julius Glomar (Zone 8 Boarding House -> SorSU Bulan Main Gate).`,
              createdAt: iso(-18),
              isRead: false,
            },
            {
              userId: st2.id,
              bookingId: bk2.id,
              message: `Driver Arwin Gojo (D04-21-008412) has been assigned to your booking #BK-${String(bk2.id).padStart(4, '0')}.`,
              createdAt: iso(-35),
              isRead: false,
            },
            {
              userId: dr1.id,
              bookingId: bk2.id,
              message: `You have been assigned to booking #BK-${String(bk2.id).padStart(4, '0')}: Zone 4 Poblacion Gate -> CICT Building.`,
              createdAt: iso(-35),
              isRead: false,
            },
            {
              userId: st1.id,
              bookingId: bk4.id,
              message: `Your trip #BK-${String(bk4.id).padStart(4, '0')} has been marked COMPLETED by driver Arwin Gojo.`,
              createdAt: iso(-164),
              isRead: true,
            },
          ]);

          await tx.insert(driverReviews).values([
            {
              bookingId: bk4.id,
              driverId: driver1.id,
              studentProfileId: prof1.id,
              rating: 5,
              comment:
                'Punctual pickup at SorSU Bulan Main Gate and smooth ride to Public Market.',
              createdAt: iso(-150),
            },
          ]);
        });

        this.seeded = true;
      } catch (error) {
        console.error('Database seed failed:', error);
        throw dbError('ensureSeeded', error);
      } finally {
        this.seedingPromise = null;
      }
    })();

    await this.seedingPromise;
  }

  // UserRepository
  async findUserById(id: number): Promise<User | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
      return rows[0] ? mapUser(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findUserById', error);
    }
  }

  async findUserByEmail(email: string): Promise<User | undefined> {
    await this.ensureSeeded();
    const normalized = email.trim().toLowerCase();
    try {
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.email, normalized))
        .limit(1);
      return rows[0] ? mapUser(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findUserByEmail', error);
    }
  }

  async findUserByUid(uid: string): Promise<User | undefined> {
    await this.ensureSeeded();
    const trimmed = uid.trim();
    if (!trimmed) return undefined;
    try {
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.uid, trimmed))
        .limit(1);
      return rows[0] ? mapUser(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findUserByUid', error);
    }
  }

  async findUserByContactNumber(contactNumber: string): Promise<User | undefined> {
    await this.ensureSeeded();
    const trimmed = contactNumber.trim();
    if (!trimmed) return undefined;
    try {
      const rows = await db
        .select()
        .from(users)
        .where(eq(users.contactNumber, trimmed))
        .limit(1);
      return rows[0] ? mapUser(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findUserByContactNumber', error);
    }
  }

  async listUsers(): Promise<User[]> {
    await this.ensureSeeded();
    try {
      const rows = await db.select().from(users).orderBy(users.id);
      return rows.map(mapUser);
    } catch (error) {
      throw dbError('listUsers', error);
    }
  }

  async createUser(input: Omit<User, 'id'> & { uid?: string }): Promise<User> {
    await this.ensureSeeded();
    const uid = input.uid || `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    try {
      const rows = await db
        .insert(users)
        .values({
          uid,
          fullName: input.fullName,
          email: input.email.trim().toLowerCase(),
          passwordHash: input.passwordHash,
          role: input.role,
          contactNumber: input.contactNumber ?? null,
          phoneVerified: Boolean(input.phoneVerified),
          emailVerified: Boolean(input.emailVerified),
          createdAt: input.createdAt,
        })
        .returning();
      return mapUser(rows[0]);
    } catch (error) {
      throw dbError('createUser', error);
    }
  }

  async updateUser(
    id: number,
    patch: Partial<
      Pick<
        User,
        | 'fullName'
        | 'role'
        | 'passwordHash'
        | 'contactNumber'
        | 'phoneVerified'
        | 'emailVerified'
        | 'profilePictureUrl'
      > & { uid?: string }
    >,
  ): Promise<User | undefined> {
    await this.ensureSeeded();
    const updates: Partial<typeof users.$inferInsert> = {};
    if (patch.uid !== undefined) updates.uid = patch.uid;
    if (patch.fullName !== undefined) updates.fullName = patch.fullName;
    if (patch.role !== undefined) updates.role = patch.role;
    if (patch.passwordHash !== undefined) updates.passwordHash = patch.passwordHash;
    if (patch.contactNumber !== undefined) updates.contactNumber = patch.contactNumber;
    if (patch.phoneVerified !== undefined) updates.phoneVerified = patch.phoneVerified;
    if (patch.emailVerified !== undefined) updates.emailVerified = patch.emailVerified;
    if (patch.profilePictureUrl !== undefined) {
      updates.profilePictureUrl = patch.profilePictureUrl;
    }
    if (Object.keys(updates).length === 0) return this.findUserById(id);

    try {
      const rows = await db
        .update(users)
        .set(updates)
        .where(eq(users.id, id))
        .returning();
      return rows[0] ? mapUser(rows[0]) : undefined;
    } catch (error) {
      throw dbError('updateUser', error);
    }
  }

  // EmailOtpChallengeRepository
  async createEmailOtpChallenge(
    input: Omit<EmailOtpChallenge, 'id'>,
  ): Promise<EmailOtpChallenge> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .insert(emailOtpChallenges)
        .values({
          challengeId: input.challengeId,
          email: input.email,
          otpHash: input.otpHash,
          salt: input.salt,
          attempts: input.attempts,
          expiresAt: input.expiresAt,
          consumedAt: input.consumedAt,
          createdAt: input.createdAt,
        })
        .returning();
      return mapEmailOtpChallenge(rows[0]);
    } catch (error) {
      throw dbError('createEmailOtpChallenge', error);
    }
  }

  async findEmailOtpChallengeByChallengeId(
    challengeId: string,
  ): Promise<EmailOtpChallenge | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(emailOtpChallenges)
        .where(eq(emailOtpChallenges.challengeId, challengeId))
        .limit(1);
      return rows[0] ? mapEmailOtpChallenge(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findEmailOtpChallengeByChallengeId', error);
    }
  }

  async findLatestEmailOtpChallengeByEmail(
    email: string,
  ): Promise<EmailOtpChallenge | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(emailOtpChallenges)
        .where(eq(emailOtpChallenges.email, email.trim().toLowerCase()))
        .orderBy(desc(emailOtpChallenges.createdAt), desc(emailOtpChallenges.id))
        .limit(1);
      return rows[0] ? mapEmailOtpChallenge(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findLatestEmailOtpChallengeByEmail', error);
    }
  }

  async incrementEmailOtpAttempts(challengeId: string, nextAttempts: number): Promise<void> {
    await this.ensureSeeded();
    try {
      await db
        .update(emailOtpChallenges)
        .set({ attempts: nextAttempts })
        .where(eq(emailOtpChallenges.challengeId, challengeId));
    } catch (error) {
      throw dbError('incrementEmailOtpAttempts', error);
    }
  }

  async consumeEmailOtpChallenge(challengeId: string, consumedAt: string): Promise<void> {
    await this.ensureSeeded();
    try {
      await db
        .update(emailOtpChallenges)
        .set({ consumedAt })
        .where(eq(emailOtpChallenges.challengeId, challengeId));
    } catch (error) {
      throw dbError('consumeEmailOtpChallenge', error);
    }
  }

  async deleteEmailOtpChallenge(challengeId: string): Promise<void> {
    await this.ensureSeeded();
    try {
      await db
        .delete(emailOtpChallenges)
        .where(eq(emailOtpChallenges.challengeId, challengeId));
    } catch (error) {
      throw dbError('deleteEmailOtpChallenge', error);
    }
  }

  // PhoneOtpChallengeRepository
  async createPhoneOtpChallenge(
    input: Omit<PhoneOtpChallenge, 'id'>,
  ): Promise<PhoneOtpChallenge> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .insert(phoneOtpChallenges)
        .values({
          challengeId: input.challengeId,
          contactNumber: input.contactNumber,
          otpHash: input.otpHash,
          salt: input.salt,
          attempts: input.attempts,
          expiresAt: input.expiresAt,
          consumedAt: input.consumedAt,
          createdAt: input.createdAt,
        })
        .returning();
      return mapPhoneOtpChallenge(rows[0]);
    } catch (error) {
      throw dbError('createPhoneOtpChallenge', error);
    }
  }

  async findPhoneOtpChallengeByChallengeId(
    challengeId: string,
  ): Promise<PhoneOtpChallenge | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(phoneOtpChallenges)
        .where(eq(phoneOtpChallenges.challengeId, challengeId))
        .limit(1);
      return rows[0] ? mapPhoneOtpChallenge(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findPhoneOtpChallengeByChallengeId', error);
    }
  }

  async findLatestPhoneOtpChallengeByNumber(
    contactNumber: string,
  ): Promise<PhoneOtpChallenge | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(phoneOtpChallenges)
        .where(eq(phoneOtpChallenges.contactNumber, contactNumber))
        .orderBy(desc(phoneOtpChallenges.createdAt), desc(phoneOtpChallenges.id))
        .limit(1);
      return rows[0] ? mapPhoneOtpChallenge(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findLatestPhoneOtpChallengeByNumber', error);
    }
  }

  async incrementPhoneOtpAttempts(challengeId: string, nextAttempts: number): Promise<void> {
    await this.ensureSeeded();
    try {
      await db
        .update(phoneOtpChallenges)
        .set({ attempts: nextAttempts })
        .where(eq(phoneOtpChallenges.challengeId, challengeId));
    } catch (error) {
      throw dbError('incrementPhoneOtpAttempts', error);
    }
  }

  async consumePhoneOtpChallenge(challengeId: string, consumedAt: string): Promise<void> {
    await this.ensureSeeded();
    try {
      await db
        .update(phoneOtpChallenges)
        .set({ consumedAt })
        .where(eq(phoneOtpChallenges.challengeId, challengeId));
    } catch (error) {
      throw dbError('consumePhoneOtpChallenge', error);
    }
  }

  // StudentProfileRepository
  async findStudentProfileById(id: number): Promise<StudentProfile | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(studentProfiles)
        .where(eq(studentProfiles.id, id))
        .limit(1);
      return rows[0] ? mapStudentProfile(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findStudentProfileById', error);
    }
  }

  async findStudentProfileByUserId(userId: number): Promise<StudentProfile | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, userId))
        .limit(1);
      return rows[0] ? mapStudentProfile(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findStudentProfileByUserId', error);
    }
  }

  async listStudentProfiles(): Promise<StudentProfile[]> {
    await this.ensureSeeded();
    try {
      const rows = await db.select().from(studentProfiles);
      return rows.map(mapStudentProfile);
    } catch (error) {
      throw dbError('listStudentProfiles', error);
    }
  }

  async createStudentProfile(input: Omit<StudentProfile, 'id'>): Promise<StudentProfile> {
    await this.ensureSeeded();
    try {
      const rows = await db.insert(studentProfiles).values(input).returning();
      return mapStudentProfile(rows[0]);
    } catch (error) {
      throw dbError('createStudentProfile', error);
    }
  }

  async updateStudentProfile(
    userId: number,
    patch: Partial<Pick<StudentProfile, 'studentNumber' | 'pickupAddress'>>,
  ): Promise<StudentProfile | undefined> {
    await this.ensureSeeded();
    const updates: Partial<typeof studentProfiles.$inferInsert> = {};
    if (patch.studentNumber !== undefined) updates.studentNumber = patch.studentNumber;
    if (patch.pickupAddress !== undefined) updates.pickupAddress = patch.pickupAddress;
    if (Object.keys(updates).length === 0) return this.findStudentProfileByUserId(userId);

    try {
      const rows = await db
        .update(studentProfiles)
        .set(updates)
        .where(eq(studentProfiles.userId, userId))
        .returning();
      return rows[0] ? mapStudentProfile(rows[0]) : undefined;
    } catch (error) {
      throw dbError('updateStudentProfile', error);
    }
  }

  // DriverRepository
  async findDriverById(id: number): Promise<Driver | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db.select().from(drivers).where(eq(drivers.id, id)).limit(1);
      return rows[0] ? mapDriver(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findDriverById', error);
    }
  }

  async findDriverByUserId(userId: number): Promise<Driver | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(drivers)
        .where(eq(drivers.userId, userId))
        .limit(1);
      return rows[0] ? mapDriver(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findDriverByUserId', error);
    }
  }

  async listDrivers(): Promise<Driver[]> {
    await this.ensureSeeded();
    try {
      const rows = await db.select().from(drivers).orderBy(drivers.id);
      return rows.map(mapDriver);
    } catch (error) {
      throw dbError('listDrivers', error);
    }
  }

  async createDriver(input: Omit<Driver, 'id'>): Promise<Driver> {
    await this.ensureSeeded();
    try {
      const rows = await db.insert(drivers).values(input).returning();
      return mapDriver(rows[0]);
    } catch (error) {
      throw dbError('createDriver', error);
    }
  }

  async updateDriver(
    id: number,
    patch: Partial<Pick<Driver, 'licenseNumber' | 'availability'>>,
  ): Promise<Driver | undefined> {
    await this.ensureSeeded();
    const updates: Partial<typeof drivers.$inferInsert> = {};
    if (patch.licenseNumber !== undefined) updates.licenseNumber = patch.licenseNumber;
    if (patch.availability !== undefined) updates.availability = patch.availability;
    if (Object.keys(updates).length === 0) return this.findDriverById(id);

    try {
      const rows = await db
        .update(drivers)
        .set(updates)
        .where(eq(drivers.id, id))
        .returning();
      return rows[0] ? mapDriver(rows[0]) : undefined;
    } catch (error) {
      throw dbError('updateDriver', error);
    }
  }

  // DispatcherProfileRepository
  async findDispatcherProfileByUserId(
    userId: number,
  ): Promise<DispatcherProfile | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(dispatcherProfiles)
        .where(eq(dispatcherProfiles.userId, userId))
        .limit(1);
      return rows[0] ? mapDispatcherProfile(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findDispatcherProfileByUserId', error);
    }
  }

  async listDispatcherProfiles(): Promise<DispatcherProfile[]> {
    await this.ensureSeeded();
    try {
      const rows = await db.select().from(dispatcherProfiles);
      return rows.map(mapDispatcherProfile);
    } catch (error) {
      throw dbError('listDispatcherProfiles', error);
    }
  }

  async createDispatcherProfile(
    input: Omit<DispatcherProfile, 'id'>,
  ): Promise<DispatcherProfile> {
    await this.ensureSeeded();
    try {
      const rows = await db.insert(dispatcherProfiles).values(input).returning();
      return mapDispatcherProfile(rows[0]);
    } catch (error) {
      throw dbError('createDispatcherProfile', error);
    }
  }

  async updateDispatcherProfile(
    userId: number,
    patch: Partial<
      Pick<DispatcherProfile, 'dispatcherCode' | 'assignedTerminal' | 'contactNumber'>
    >,
  ): Promise<DispatcherProfile | undefined> {
    await this.ensureSeeded();
    const updates: Partial<typeof dispatcherProfiles.$inferInsert> = {};
    if (patch.dispatcherCode !== undefined) updates.dispatcherCode = patch.dispatcherCode;
    if (patch.assignedTerminal !== undefined) {
      updates.assignedTerminal = patch.assignedTerminal;
    }
    if (patch.contactNumber !== undefined) updates.contactNumber = patch.contactNumber;
    if (Object.keys(updates).length === 0) {
      return this.findDispatcherProfileByUserId(userId);
    }

    try {
      const rows = await db
        .update(dispatcherProfiles)
        .set(updates)
        .where(eq(dispatcherProfiles.userId, userId))
        .returning();
      return rows[0] ? mapDispatcherProfile(rows[0]) : undefined;
    } catch (error) {
      throw dbError('updateDispatcherProfile', error);
    }
  }

  // BookingRepository
  async findBookingById(id: number): Promise<Booking | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
      return rows[0] ? mapBooking(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findBookingById', error);
    }
  }

  async listBookings(): Promise<Booking[]> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(bookings)
        .orderBy(desc(bookings.createdAt), desc(bookings.id));
      return rows.map(mapBooking);
    } catch (error) {
      throw dbError('listBookings', error);
    }
  }

  async createBooking(input: Omit<Booking, 'id'>): Promise<Booking> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .insert(bookings)
        .values({
          studentProfileId: input.studentProfileId,
          assignedDriverId: input.assignedDriverId,
          pickupPoint: input.pickupPoint,
          destination: input.destination || 'Not specified',
          scheduledAt: input.scheduledAt,
          contactNumber: input.contactNumber,
          status: input.status,
          notes: input.notes ?? null,
          createdAt: input.createdAt,
          fareAmount: input.fareAmount,
          paymentMethod: input.paymentMethod,
          paymentStatus: input.paymentStatus,
          paymentReference: input.paymentReference ?? null,
          paidAt: input.paidAt ?? null,
          isArchived: Boolean(input.isArchived),
          archivedAt: input.archivedAt ?? null,
          archivedByUserId: input.archivedByUserId ?? null,
        })
        .returning();
      return mapBooking(rows[0]);
    } catch (error) {
      throw dbError('createBooking', error);
    }
  }

  async updateBooking(
    id: number,
    patch: Partial<
      Pick<
        Booking,
        | 'assignedDriverId'
        | 'status'
        | 'notes'
        | 'fareAmount'
        | 'paymentMethod'
        | 'paymentStatus'
        | 'paymentReference'
        | 'paidAt'
        | 'isArchived'
        | 'archivedAt'
        | 'archivedByUserId'
      >
    >,
  ): Promise<Booking | undefined> {
    await this.ensureSeeded();
    const updates: Partial<typeof bookings.$inferInsert> = {};
    if (patch.assignedDriverId !== undefined) updates.assignedDriverId = patch.assignedDriverId;
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.notes !== undefined) updates.notes = patch.notes ?? null;
    if (patch.fareAmount !== undefined) updates.fareAmount = patch.fareAmount;
    if (patch.paymentMethod !== undefined) updates.paymentMethod = patch.paymentMethod;
    if (patch.paymentStatus !== undefined) updates.paymentStatus = patch.paymentStatus;
    if (patch.paymentReference !== undefined) {
      updates.paymentReference = patch.paymentReference ?? null;
    }
    if (patch.paidAt !== undefined) updates.paidAt = patch.paidAt ?? null;
    if (patch.isArchived !== undefined) updates.isArchived = patch.isArchived;
    if (patch.archivedAt !== undefined) updates.archivedAt = patch.archivedAt;
    if (patch.archivedByUserId !== undefined) updates.archivedByUserId = patch.archivedByUserId;
    if (Object.keys(updates).length === 0) return this.findBookingById(id);

    try {
      const rows = await db
        .update(bookings)
        .set(updates)
        .where(eq(bookings.id, id))
        .returning();
      return rows[0] ? mapBooking(rows[0]) : undefined;
    } catch (error) {
      throw dbError('updateBooking', error);
    }
  }

  // TripRepository
  async findTripByBookingId(bookingId: number): Promise<Trip | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(trips)
        .where(eq(trips.bookingId, bookingId))
        .limit(1);
      return rows[0] ? mapTrip(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findTripByBookingId', error);
    }
  }

  async listTrips(): Promise<Trip[]> {
    await this.ensureSeeded();
    try {
      const rows = await db.select().from(trips);
      return rows.map(mapTrip);
    } catch (error) {
      throw dbError('listTrips', error);
    }
  }

  async createTrip(input: Omit<Trip, 'id'>): Promise<Trip> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .insert(trips)
        .values({
          bookingId: input.bookingId,
          driverArrivedAt: input.driverArrivedAt ?? null,
          startedAt: input.startedAt,
          driverDroppedOffAt: input.driverDroppedOffAt ?? null,
          completedAt: input.completedAt,
          arrivedConfirmedAt: input.arrivedConfirmedAt ?? null,
          dropoffIssueNote: input.dropoffIssueNote ?? null,
          dropoffIssueReportedAt: input.dropoffIssueReportedAt ?? null,
          status: input.status,
          actualSpeedKmh: input.actualSpeedKmh ?? null,
          averageSpeedKmh: input.averageSpeedKmh ?? null,
          speedUpdatedAt: input.speedUpdatedAt ?? null,
        })
        .returning();
      return mapTrip(rows[0]);
    } catch (error) {
      throw dbError('createTrip', error);
    }
  }

  async updateTripByBookingId(
    bookingId: number,
    patch: Partial<
      Pick<
        Trip,
        | 'driverArrivedAt'
        | 'startedAt'
        | 'driverDroppedOffAt'
        | 'completedAt'
        | 'arrivedConfirmedAt'
        | 'dropoffIssueNote'
        | 'dropoffIssueReportedAt'
        | 'status'
        | 'actualSpeedKmh'
        | 'averageSpeedKmh'
        | 'speedUpdatedAt'
      >
    >,
  ): Promise<Trip | undefined> {
    await this.ensureSeeded();
    const updates: Partial<typeof trips.$inferInsert> = {};
    if (patch.driverArrivedAt !== undefined) updates.driverArrivedAt = patch.driverArrivedAt;
    if (patch.startedAt !== undefined) updates.startedAt = patch.startedAt;
    if (patch.driverDroppedOffAt !== undefined) {
      updates.driverDroppedOffAt = patch.driverDroppedOffAt;
    }
    if (patch.completedAt !== undefined) updates.completedAt = patch.completedAt;
    if (patch.arrivedConfirmedAt !== undefined) {
      updates.arrivedConfirmedAt = patch.arrivedConfirmedAt;
    }
    if (patch.dropoffIssueNote !== undefined) {
      updates.dropoffIssueNote = patch.dropoffIssueNote;
    }
    if (patch.dropoffIssueReportedAt !== undefined) {
      updates.dropoffIssueReportedAt = patch.dropoffIssueReportedAt;
    }
    if (patch.status !== undefined) updates.status = patch.status;
    if (patch.actualSpeedKmh !== undefined) updates.actualSpeedKmh = patch.actualSpeedKmh;
    if (patch.averageSpeedKmh !== undefined) updates.averageSpeedKmh = patch.averageSpeedKmh;
    if (patch.speedUpdatedAt !== undefined) updates.speedUpdatedAt = patch.speedUpdatedAt;
    if (Object.keys(updates).length === 0) return this.findTripByBookingId(bookingId);

    try {
      const rows = await db
        .update(trips)
        .set(updates)
        .where(eq(trips.bookingId, bookingId))
        .returning();
      return rows[0] ? mapTrip(rows[0]) : undefined;
    } catch (error) {
      throw dbError('updateTripByBookingId', error);
    }
  }

  // NotificationRepository
  async listNotificationsForUser(userId: number): Promise<InAppNotification[]> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userId))
        .orderBy(desc(notifications.createdAt), desc(notifications.id));
      return rows.map(mapNotification);
    } catch (error) {
      throw dbError('listNotificationsForUser', error);
    }
  }

  async createNotification(input: Omit<InAppNotification, 'id'>): Promise<InAppNotification> {
    await this.ensureSeeded();
    try {
      const rows = await db.insert(notifications).values(input).returning();
      return mapNotification(rows[0]);
    } catch (error) {
      throw dbError('createNotification', error);
    }
  }

  async markNotificationRead(id: number, userId: number): Promise<InAppNotification | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
        .returning();
      return rows[0] ? mapNotification(rows[0]) : undefined;
    } catch (error) {
      throw dbError('markNotificationRead', error);
    }
  }

  async markAllNotificationsRead(userId: number): Promise<number> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.userId, userId), eq(notifications.isRead, false)))
        .returning({ id: notifications.id });
      return rows.length;
    } catch (error) {
      throw dbError('markAllNotificationsRead', error);
    }
  }

  async deleteBooking(id: number): Promise<boolean> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .delete(bookings)
        .where(eq(bookings.id, id))
        .returning({ id: bookings.id });
      return rows.length > 0;
    } catch (error) {
      throw dbError('deleteBooking', error);
    }
  }

  async deleteUser(userId: number): Promise<boolean> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .delete(users)
        .where(eq(users.id, userId))
        .returning({ id: users.id });
      return rows.length > 0;
    } catch (error) {
      throw dbError('deleteUser', error);
    }
  }

  // DriverReviewRepository
  async listDriverReviews(): Promise<DriverReview[]> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(driverReviews)
        .orderBy(desc(driverReviews.createdAt), desc(driverReviews.id));
      return rows.map(mapDriverReview);
    } catch (error) {
      throw dbError('listDriverReviews', error);
    }
  }

  async findDriverReviewByBookingId(bookingId: number): Promise<DriverReview | undefined> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(driverReviews)
        .where(eq(driverReviews.bookingId, bookingId))
        .limit(1);
      return rows[0] ? mapDriverReview(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findDriverReviewByBookingId', error);
    }
  }

  async listDriverReviewsByDriverId(driverId: number): Promise<DriverReview[]> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .select()
        .from(driverReviews)
        .where(eq(driverReviews.driverId, driverId))
        .orderBy(desc(driverReviews.createdAt), desc(driverReviews.id));
      return rows.map(mapDriverReview);
    } catch (error) {
      throw dbError('listDriverReviewsByDriverId', error);
    }
  }

  async createDriverReview(input: Omit<DriverReview, 'id'>): Promise<DriverReview> {
    await this.ensureSeeded();
    try {
      const rows = await db.insert(driverReviews).values(input).returning();
      return mapDriverReview(rows[0]);
    } catch (error) {
      throw dbError('createDriverReview', error);
    }
  }

  async deleteDriverReview(id: number): Promise<boolean> {
    await this.ensureSeeded();
    try {
      const rows = await db
        .delete(driverReviews)
        .where(eq(driverReviews.id, id))
        .returning({ id: driverReviews.id });
      return rows.length > 0;
    } catch (error) {
      throw dbError('deleteDriverReview', error);
    }
  }

  // SosAlertRepository
  async createSosAlert(input: Omit<SosAlert, 'id'>): Promise<SosAlert> {
    await this.ensureSosTable();
    try {
      const rows = await db.insert(sosAlerts).values(input).returning();
      return mapSosAlert(rows[0]);
    } catch (error) {
      throw dbError('createSosAlert', error);
    }
  }

  async listSosAlerts(): Promise<SosAlert[]> {
    await this.ensureSosTable();
    try {
      const rows = await db
        .select()
        .from(sosAlerts)
        .orderBy(desc(sosAlerts.createdAt), desc(sosAlerts.id));
      return rows.map(mapSosAlert);
    } catch (error) {
      throw dbError('listSosAlerts', error);
    }
  }

  async listSosAlertsBySenderUserId(senderUserId: number): Promise<SosAlert[]> {
    await this.ensureSosTable();
    try {
      const rows = await db
        .select()
        .from(sosAlerts)
        .where(eq(sosAlerts.senderUserId, senderUserId))
        .orderBy(desc(sosAlerts.createdAt), desc(sosAlerts.id));
      return rows.map(mapSosAlert);
    } catch (error) {
      throw dbError('listSosAlertsBySenderUserId', error);
    }
  }

  async findSosAlertById(id: number): Promise<SosAlert | undefined> {
    await this.ensureSosTable();
    try {
      const rows = await db
        .select()
        .from(sosAlerts)
        .where(eq(sosAlerts.id, id))
        .limit(1);
      return rows[0] ? mapSosAlert(rows[0]) : undefined;
    } catch (error) {
      throw dbError('findSosAlertById', error);
    }
  }

  async updateSosAlert(
    id: number,
    patch: Partial<
      Pick<
        SosAlert,
        'status' | 'acknowledgedByUserId' | 'acknowledgedAt' | 'resolvedAt' | 'resolutionNote'
      >
    >,
  ): Promise<SosAlert | undefined> {
    await this.ensureSosTable();
    try {
      const rows = await db
        .update(sosAlerts)
        .set(patch)
        .where(eq(sosAlerts.id, id))
        .returning();
      return rows[0] ? mapSosAlert(rows[0]) : undefined;
    } catch (error) {
      throw dbError('updateSosAlert', error);
    }
  }
}

export const persistence: PostgresPersistence | JsonFilePersistence =
  hasDatabaseConfig() ? new PostgresPersistence() : new JsonFilePersistence();
