import fs from 'node:fs';
import path from 'node:path';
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
  StudentProfile,
  Trip,
  User,
} from '../domain/types.ts';
import { hashPassword } from './password.ts';

type StoredUser = User & { uid?: string };

interface JsonStoreState {
  counters: {
    users: number;
    emailOtpChallenges: number;
    phoneOtpChallenges: number;
    studentProfiles: number;
    drivers: number;
    dispatcherProfiles: number;
    bookings: number;
    trips: number;
    notifications: number;
    driverReviews: number;
    sosAlerts: number;
  };
  users: StoredUser[];
  emailOtpChallenges: EmailOtpChallenge[];
  phoneOtpChallenges: PhoneOtpChallenge[];
  studentProfiles: StudentProfile[];
  drivers: Driver[];
  dispatcherProfiles: DispatcherProfile[];
  bookings: Booking[];
  trips: Trip[];
  notifications: InAppNotification[];
  driverReviews: DriverReview[];
  sosAlerts: SosAlert[];
}

function createInitialSeedState(): JsonStoreState {
  const now = Date.now();
  const iso = (offsetMinutes: number) => new Date(now + offsetMinutes * 60_000).toISOString();
  const demoPass = hashPassword('etoda2026');

  return {
    counters: {
      users: 7,
      emailOtpChallenges: 0,
      phoneOtpChallenges: 0,
      studentProfiles: 3,
      drivers: 3,
      dispatcherProfiles: 1,
      bookings: 5,
      trips: 3,
      notifications: 5,
      driverReviews: 0,
      sosAlerts: 0,
    },
    users: [
      {
        id: 1,
        uid: 'seed-dispatcher-1',
        fullName: 'Niño Gigantone',
        email: 'dispatcher@sorsu-etoda.ph',
        passwordHash: demoPass,
        role: UserRole.DISPATCHER,
        contactNumber: '09171234500',
        phoneVerified: false,
        emailVerified: true,
        profilePictureUrl: null,
        createdAt: iso(-1440),
      },
      {
        id: 2,
        uid: 'seed-student-1',
        fullName: 'Julius Glomar',
        email: 'student1@sorsu.edu.ph',
        passwordHash: demoPass,
        role: UserRole.STUDENT,
        contactNumber: '09171234501',
        phoneVerified: false,
        emailVerified: true,
        profilePictureUrl: null,
        createdAt: iso(-1300),
      },
      {
        id: 3,
        uid: 'seed-student-2',
        fullName: 'Clarisse Mendoza',
        email: 'student2@sorsu.edu.ph',
        passwordHash: demoPass,
        role: UserRole.STUDENT,
        contactNumber: '09182345612',
        phoneVerified: false,
        emailVerified: true,
        profilePictureUrl: null,
        createdAt: iso(-1200),
      },
      {
        id: 4,
        uid: 'seed-student-3',
        fullName: 'Marco Villareal',
        email: 'student3@sorsu.edu.ph',
        passwordHash: demoPass,
        role: UserRole.STUDENT,
        contactNumber: '09993456723',
        phoneVerified: false,
        emailVerified: true,
        profilePictureUrl: null,
        createdAt: iso(-1100),
      },
      {
        id: 5,
        uid: 'seed-driver-1',
        fullName: 'Arwin Gojo',
        email: 'driver1@sorsu-etoda.ph',
        passwordHash: demoPass,
        role: UserRole.DRIVER,
        contactNumber: '09175551101',
        phoneVerified: false,
        emailVerified: true,
        profilePictureUrl: null,
        createdAt: iso(-1000),
      },
      {
        id: 6,
        uid: 'seed-driver-2',
        fullName: 'Jamel Bitancor',
        email: 'driver2@sorsu-etoda.ph',
        passwordHash: demoPass,
        role: UserRole.DRIVER,
        contactNumber: '09175551102',
        phoneVerified: false,
        emailVerified: true,
        profilePictureUrl: null,
        createdAt: iso(-950),
      },
      {
        id: 7,
        uid: 'seed-driver-3',
        fullName: 'Ramon Escober',
        email: 'driver3@sorsu-etoda.ph',
        passwordHash: demoPass,
        role: UserRole.DRIVER,
        contactNumber: '09175551103',
        phoneVerified: false,
        emailVerified: true,
        profilePictureUrl: null,
        createdAt: iso(-900),
      },
    ],
    emailOtpChallenges: [],
    phoneOtpChallenges: [],
    studentProfiles: [
      {
        id: 1,
        userId: 2,
        studentNumber: '2023-0412-B',
        pickupAddress: 'Zone 8 Boarding House, Bulan',
      },
      {
        id: 2,
        userId: 3,
        studentNumber: '2024-0189-B',
        pickupAddress: 'Zone 4 Poblacion Gate, Bulan',
      },
      {
        id: 3,
        userId: 4,
        studentNumber: '2022-0731-B',
        pickupAddress: 'Fabrica Road Dormitory, Bulan',
      },
    ],
    drivers: [
      {
        id: 1,
        userId: 5,
        licenseNumber: 'D04-21-008412',
        availability: DriverAvailability.AVAILABLE,
      },
      {
        id: 2,
        userId: 6,
        licenseNumber: 'D04-20-005931',
        availability: DriverAvailability.AVAILABLE,
      },
      {
        id: 3,
        userId: 7,
        licenseNumber: 'D04-19-003118',
        availability: DriverAvailability.UNAVAILABLE,
      },
    ],
    dispatcherProfiles: [
      {
        id: 1,
        userId: 1,
        dispatcherCode: 'DISP-BULAN-01',
        assignedTerminal: 'SorSU Bulan Main Gate Terminal',
        contactNumber: '09171234500',
      },
    ],
    bookings: [
      {
        id: 1,
        studentProfileId: 1,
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
        archivedAt: null,
        archivedByUserId: null,
      },
      {
        id: 2,
        studentProfileId: 2,
        assignedDriverId: 1,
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
        archivedAt: null,
        archivedByUserId: null,
      },
      {
        id: 3,
        studentProfileId: 3,
        assignedDriverId: 2,
        pickupPoint: 'Fabrica Road Dormitory',
        destination: 'SorSU Bulan Main Gate',
        scheduledAt: iso(5),
        contactNumber: '09993456723',
        status: BookingStatus.IN_PROGRESS,
        notes: 'Front gate waiting shed',
        createdAt: iso(-65),
        fareAmount: 25,
        paymentMethod: PaymentMethod.CASH,
        paymentStatus: PaymentStatus.UNPAID,
        paymentReference: null,
        paidAt: null,
        isArchived: false,
        archivedAt: null,
        archivedByUserId: null,
      },
      {
        id: 4,
        studentProfileId: 1,
        assignedDriverId: 1,
        pickupPoint: 'SorSU Bulan Main Gate',
        destination: 'Bulan Public Market Terminal',
        scheduledAt: iso(-180),
        contactNumber: '09171234501',
        status: BookingStatus.COMPLETED,
        notes: 'Afternoon dismissal trip',
        createdAt: iso(-240),
        fareAmount: 20,
        paymentMethod: PaymentMethod.CASH,
        paymentStatus: PaymentStatus.PAID,
        paymentReference: 'CASH-SEED-0004',
        paidAt: iso(-164),
        isArchived: false,
        archivedAt: null,
        archivedByUserId: null,
      },
      {
        id: 5,
        studentProfileId: 2,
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
        archivedAt: null,
        archivedByUserId: null,
      },
    ],
    trips: [
      {
        id: 1,
        bookingId: 2,
        driverArrivedAt: null,
        startedAt: null,
        driverDroppedOffAt: null,
        completedAt: null,
        arrivedConfirmedAt: null,
        dropoffIssueNote: null,
        dropoffIssueReportedAt: null,
        status: TripStatus.SCHEDULED,
      },
      {
        id: 2,
        bookingId: 3,
        driverArrivedAt: iso(-6),
        startedAt: iso(-4),
        driverDroppedOffAt: null,
        completedAt: null,
        arrivedConfirmedAt: null,
        dropoffIssueNote: null,
        dropoffIssueReportedAt: null,
        status: TripStatus.IN_PROGRESS,
      },
      {
        id: 3,
        bookingId: 4,
        driverArrivedAt: iso(-180),
        startedAt: iso(-178),
        driverDroppedOffAt: iso(-165),
        completedAt: iso(-164),
        arrivedConfirmedAt: iso(-164),
        dropoffIssueNote: null,
        dropoffIssueReportedAt: null,
        status: TripStatus.COMPLETED,
      },
    ],
    notifications: [
      {
        id: 1,
        userId: 1,
        bookingId: 1,
        message:
          'New pending advance booking #BK-0001 from Julius Glomar (Zone 8 Boarding House -> SorSU Bulan Main Gate).',
        createdAt: iso(-18),
        isRead: false,
      },
      {
        id: 2,
        userId: 3,
        bookingId: 2,
        message: 'Driver Arwin Gojo (D04-21-008412) has been assigned to your booking #BK-0002.',
        createdAt: iso(-35),
        isRead: false,
      },
      {
        id: 3,
        userId: 5,
        bookingId: 2,
        message:
          'You have been assigned to booking #BK-0002: Zone 4 Poblacion Gate -> CICT Building.',
        createdAt: iso(-35),
        isRead: false,
      },
      {
        id: 4,
        userId: 4,
        bookingId: 3,
        message: 'Your trip #BK-0003 with driver Jamel Bitancor is now IN_PROGRESS.',
        createdAt: iso(-4),
        isRead: false,
      },
      {
        id: 5,
        userId: 2,
        bookingId: 4,
        message: 'Your trip #BK-0004 has been marked COMPLETED by driver Arwin Gojo.',
        createdAt: iso(-164),
        isRead: true,
      },
    ],
    driverReviews: [],
    sosAlerts: [],
  };
}

function normalizeLoadedState(raw: Partial<JsonStoreState>): JsonStoreState {
  const seed = createInitialSeedState();
  const usersList: StoredUser[] = Array.isArray(raw.users) && raw.users.length > 0
    ? raw.users.map((u) => ({
        ...u,
        emailVerified: u.emailVerified ?? true,
        phoneVerified: u.phoneVerified ?? false,
        contactNumber: u.contactNumber ?? null,
        profilePictureUrl: u.profilePictureUrl ?? null,
      }))
    : seed.users;

  const bookingsList: Booking[] = Array.isArray(raw.bookings)
    ? raw.bookings.map((b) => ({
        ...b,
        destination: b.destination || 'SorSU Bulan Main Gate',
        fareAmount: typeof b.fareAmount === 'number' ? b.fareAmount : 20,
        paymentMethod: b.paymentMethod || PaymentMethod.CASH,
        paymentStatus: b.paymentStatus || PaymentStatus.UNPAID,
        paymentReference: b.paymentReference ?? null,
        paidAt: b.paidAt ?? null,
        isArchived: Boolean(b.isArchived),
        archivedAt: b.archivedAt ?? null,
        archivedByUserId: b.archivedByUserId ?? null,
      }))
    : seed.bookings;

  const maxId = <T extends { id: number }>(items: T[], fallback: number) =>
    items.reduce((acc, item) => Math.max(acc, Number(item.id) || 0), fallback);

  const studentProfiles = Array.isArray(raw.studentProfiles)
    ? raw.studentProfiles
    : seed.studentProfiles;
  const drivers = Array.isArray(raw.drivers) ? raw.drivers : seed.drivers;
  const dispatcherProfiles =
    Array.isArray(raw.dispatcherProfiles) && raw.dispatcherProfiles.length > 0
      ? raw.dispatcherProfiles
      : seed.dispatcherProfiles;
  const trips = Array.isArray(raw.trips) ? raw.trips : seed.trips;
  const notifications = Array.isArray(raw.notifications)
    ? raw.notifications
    : seed.notifications;
  const emailOtpChallenges = Array.isArray(raw.emailOtpChallenges)
    ? raw.emailOtpChallenges
    : [];
  const phoneOtpChallenges = Array.isArray(raw.phoneOtpChallenges)
    ? raw.phoneOtpChallenges
    : [];
  const driverReviews = Array.isArray(raw.driverReviews) ? raw.driverReviews : [];
  const sosAlerts = Array.isArray(raw.sosAlerts) ? raw.sosAlerts : [];

  return {
    counters: {
      users: Math.max(raw.counters?.users || 0, maxId(usersList, 0)),
      emailOtpChallenges: Math.max(
        raw.counters?.emailOtpChallenges || 0,
        maxId(emailOtpChallenges, 0),
      ),
      phoneOtpChallenges: Math.max(
        raw.counters?.phoneOtpChallenges || 0,
        maxId(phoneOtpChallenges, 0),
      ),
      studentProfiles: Math.max(
        raw.counters?.studentProfiles || 0,
        maxId(studentProfiles, 0),
      ),
      drivers: Math.max(raw.counters?.drivers || 0, maxId(drivers, 0)),
      dispatcherProfiles: Math.max(
        raw.counters?.dispatcherProfiles || 0,
        maxId(dispatcherProfiles, 0),
      ),
      bookings: Math.max(raw.counters?.bookings || 0, maxId(bookingsList, 0)),
      trips: Math.max(raw.counters?.trips || 0, maxId(trips, 0)),
      notifications: Math.max(
        raw.counters?.notifications || 0,
        maxId(notifications, 0),
      ),
      driverReviews: Math.max(
        raw.counters?.driverReviews || 0,
        maxId(driverReviews, 0),
      ),
      sosAlerts: Math.max(raw.counters?.sosAlerts || 0, maxId(sosAlerts, 0)),
    },
    users: usersList,
    emailOtpChallenges,
    phoneOtpChallenges,
    studentProfiles,
    drivers,
    dispatcherProfiles,
    bookings: bookingsList,
    trips,
    notifications,
    driverReviews,
    sosAlerts,
  };
}

export class JsonFilePersistence {
  private state: JsonStoreState | null = null;
  private storagePath: string | null = null;

  private loadState(): JsonStoreState {
    if (this.state) return this.state;

    const workspaceDbPath = path.resolve(process.cwd(), 'data', 'etoda-db.json');
    const tmpDbPath = path.join('/tmp', 'etoda-db.json');

    for (const candidate of [tmpDbPath, workspaceDbPath]) {
      try {
        if (fs.existsSync(candidate)) {
          const parsed = JSON.parse(
            fs.readFileSync(candidate, 'utf-8'),
          ) as Partial<JsonStoreState>;
          this.state = normalizeLoadedState(parsed);
          this.storagePath = candidate;
          return this.state;
        }
      } catch {
        // Ignore corrupt JSON candidate and fall back.
      }
    }

    this.state = createInitialSeedState();
    this.storagePath = tmpDbPath;
    this.saveState();
    return this.state;
  }

  private saveState(): void {
    if (!this.state) return;
    const workspaceDbPath = path.resolve(process.cwd(), 'data', 'etoda-db.json');
    const tmpDbPath = path.join('/tmp', 'etoda-db.json');
    const targets = this.storagePath
      ? [this.storagePath, tmpDbPath]
      : [workspaceDbPath, tmpDbPath];

    for (const target of targets) {
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, JSON.stringify(this.state, null, 2), 'utf-8');
        this.storagePath = target;
        return;
      } catch {
        // Try next writable location.
      }
    }
  }

  async ensureSeeded(): Promise<void> {
    this.loadState();
  }

  async findUserById(id: number): Promise<User | undefined> {
    const state = this.loadState();
    const found = state.users.find((u) => u.id === id);
    return found ? { ...found } : undefined;
  }

  async findUserByEmail(email: string): Promise<User | undefined> {
    const state = this.loadState();
    const normalized = email.trim().toLowerCase();
    const found = state.users.find((u) => u.email.trim().toLowerCase() === normalized);
    return found ? { ...found } : undefined;
  }

  async findUserByUid(uid: string): Promise<User | undefined> {
    const state = this.loadState();
    const trimmed = uid.trim();
    if (!trimmed) return undefined;
    const found = state.users.find((u) => u.uid === trimmed);
    return found ? { ...found } : undefined;
  }

  async findUserByContactNumber(contactNumber: string): Promise<User | undefined> {
    const state = this.loadState();
    const trimmed = contactNumber.trim();
    if (!trimmed) return undefined;
    const found = state.users.find((u) => u.contactNumber === trimmed);
    return found ? { ...found } : undefined;
  }

  async listUsers(): Promise<User[]> {
    const state = this.loadState();
    return [...state.users].sort((a, b) => a.id - b.id).map((u) => ({ ...u }));
  }

  async createUser(input: Omit<User, 'id'> & { uid?: string }): Promise<User> {
    const state = this.loadState();
    const id = ++state.counters.users;
    const uid = input.uid || `local-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const created: StoredUser = {
      id,
      uid,
      fullName: input.fullName,
      email: input.email.trim().toLowerCase(),
      passwordHash: input.passwordHash,
      role: input.role,
      contactNumber: input.contactNumber ?? null,
      phoneVerified: Boolean(input.phoneVerified),
      emailVerified: Boolean(input.emailVerified),
      profilePictureUrl: input.profilePictureUrl ?? null,
      createdAt: input.createdAt,
    };
    state.users.push(created);
    this.saveState();
    return { ...created };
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
    const state = this.loadState();
    const idx = state.users.findIndex((u) => u.id === id);
    if (idx === -1) return undefined;
    const updated: StoredUser = { ...state.users[idx], ...patch };
    state.users[idx] = updated;
    this.saveState();
    return { ...updated };
  }

  async createEmailOtpChallenge(
    input: Omit<EmailOtpChallenge, 'id'>,
  ): Promise<EmailOtpChallenge> {
    const state = this.loadState();
    const created: EmailOtpChallenge = {
      id: ++state.counters.emailOtpChallenges,
      ...input,
    };
    state.emailOtpChallenges.push(created);
    this.saveState();
    return { ...created };
  }

  async findEmailOtpChallengeByChallengeId(
    challengeId: string,
  ): Promise<EmailOtpChallenge | undefined> {
    const state = this.loadState();
    const found = state.emailOtpChallenges.find((c) => c.challengeId === challengeId);
    return found ? { ...found } : undefined;
  }

  async findLatestEmailOtpChallengeByEmail(
    email: string,
  ): Promise<EmailOtpChallenge | undefined> {
    const state = this.loadState();
    const normalized = email.trim().toLowerCase();
    const matches = state.emailOtpChallenges
      .filter((c) => c.email.trim().toLowerCase() === normalized)
      .sort(
        (a, b) =>
          b.createdAt.localeCompare(a.createdAt) || b.id - a.id,
      );
    return matches[0] ? { ...matches[0] } : undefined;
  }

  async incrementEmailOtpAttempts(challengeId: string, nextAttempts: number): Promise<void> {
    const state = this.loadState();
    const found = state.emailOtpChallenges.find((c) => c.challengeId === challengeId);
    if (found) {
      found.attempts = nextAttempts;
      this.saveState();
    }
  }

  async consumeEmailOtpChallenge(challengeId: string, consumedAt: string): Promise<void> {
    const state = this.loadState();
    const found = state.emailOtpChallenges.find((c) => c.challengeId === challengeId);
    if (found) {
      found.consumedAt = consumedAt;
      this.saveState();
    }
  }

  async deleteEmailOtpChallenge(challengeId: string): Promise<void> {
    const state = this.loadState();
    state.emailOtpChallenges = state.emailOtpChallenges.filter(
      (c) => c.challengeId !== challengeId,
    );
    this.saveState();
  }

  async createPhoneOtpChallenge(
    input: Omit<PhoneOtpChallenge, 'id'>,
  ): Promise<PhoneOtpChallenge> {
    const state = this.loadState();
    const created: PhoneOtpChallenge = {
      id: ++state.counters.phoneOtpChallenges,
      ...input,
    };
    state.phoneOtpChallenges.push(created);
    this.saveState();
    return { ...created };
  }

  async findPhoneOtpChallengeByChallengeId(
    challengeId: string,
  ): Promise<PhoneOtpChallenge | undefined> {
    const state = this.loadState();
    const found = state.phoneOtpChallenges.find((c) => c.challengeId === challengeId);
    return found ? { ...found } : undefined;
  }

  async findLatestPhoneOtpChallengeByNumber(
    contactNumber: string,
  ): Promise<PhoneOtpChallenge | undefined> {
    const state = this.loadState();
    const matches = state.phoneOtpChallenges
      .filter((c) => c.contactNumber === contactNumber)
      .sort(
        (a, b) =>
          b.createdAt.localeCompare(a.createdAt) || b.id - a.id,
      );
    return matches[0] ? { ...matches[0] } : undefined;
  }

  async incrementPhoneOtpAttempts(challengeId: string, nextAttempts: number): Promise<void> {
    const state = this.loadState();
    const found = state.phoneOtpChallenges.find((c) => c.challengeId === challengeId);
    if (found) {
      found.attempts = nextAttempts;
      this.saveState();
    }
  }

  async consumePhoneOtpChallenge(challengeId: string, consumedAt: string): Promise<void> {
    const state = this.loadState();
    const found = state.phoneOtpChallenges.find((c) => c.challengeId === challengeId);
    if (found) {
      found.consumedAt = consumedAt;
      this.saveState();
    }
  }

  async findStudentProfileById(id: number): Promise<StudentProfile | undefined> {
    const state = this.loadState();
    const found = state.studentProfiles.find((s) => s.id === id);
    return found ? { ...found } : undefined;
  }

  async findStudentProfileByUserId(userId: number): Promise<StudentProfile | undefined> {
    const state = this.loadState();
    const found = state.studentProfiles.find((s) => s.userId === userId);
    return found ? { ...found } : undefined;
  }

  async listStudentProfiles(): Promise<StudentProfile[]> {
    const state = this.loadState();
    return state.studentProfiles.map((s) => ({ ...s }));
  }

  async createStudentProfile(
    input: Omit<StudentProfile, 'id'>,
  ): Promise<StudentProfile> {
    const state = this.loadState();
    const created: StudentProfile = {
      id: ++state.counters.studentProfiles,
      ...input,
    };
    state.studentProfiles.push(created);
    this.saveState();
    return { ...created };
  }

  async updateStudentProfile(
    userId: number,
    patch: Partial<Pick<StudentProfile, 'studentNumber' | 'pickupAddress'>>,
  ): Promise<StudentProfile | undefined> {
    const state = this.loadState();
    const idx = state.studentProfiles.findIndex((s) => s.userId === userId);
    if (idx === -1) return undefined;
    state.studentProfiles[idx] = { ...state.studentProfiles[idx], ...patch };
    this.saveState();
    return { ...state.studentProfiles[idx] };
  }

  async findDriverById(id: number): Promise<Driver | undefined> {
    const state = this.loadState();
    const found = state.drivers.find((d) => d.id === id);
    return found ? { ...found } : undefined;
  }

  async findDriverByUserId(userId: number): Promise<Driver | undefined> {
    const state = this.loadState();
    const found = state.drivers.find((d) => d.userId === userId);
    return found ? { ...found } : undefined;
  }

  async listDrivers(): Promise<Driver[]> {
    const state = this.loadState();
    return [...state.drivers].sort((a, b) => a.id - b.id).map((d) => ({ ...d }));
  }

  async createDriver(input: Omit<Driver, 'id'>): Promise<Driver> {
    const state = this.loadState();
    const created: Driver = {
      id: ++state.counters.drivers,
      ...input,
    };
    state.drivers.push(created);
    this.saveState();
    return { ...created };
  }

  async updateDriver(
    id: number,
    patch: Partial<Pick<Driver, 'licenseNumber' | 'availability'>>,
  ): Promise<Driver | undefined> {
    const state = this.loadState();
    const idx = state.drivers.findIndex((d) => d.id === id);
    if (idx === -1) return undefined;
    state.drivers[idx] = { ...state.drivers[idx], ...patch };
    this.saveState();
    return { ...state.drivers[idx] };
  }

  async findDispatcherProfileByUserId(
    userId: number,
  ): Promise<DispatcherProfile | undefined> {
    const state = this.loadState();
    const found = state.dispatcherProfiles.find((d) => d.userId === userId);
    return found ? { ...found } : undefined;
  }

  async listDispatcherProfiles(): Promise<DispatcherProfile[]> {
    const state = this.loadState();
    return state.dispatcherProfiles.map((d) => ({ ...d }));
  }

  async createDispatcherProfile(
    input: Omit<DispatcherProfile, 'id'>,
  ): Promise<DispatcherProfile> {
    const state = this.loadState();
    const created: DispatcherProfile = {
      id: ++state.counters.dispatcherProfiles,
      ...input,
    };
    state.dispatcherProfiles.push(created);
    this.saveState();
    return { ...created };
  }

  async updateDispatcherProfile(
    userId: number,
    patch: Partial<
      Pick<DispatcherProfile, 'dispatcherCode' | 'assignedTerminal' | 'contactNumber'>
    >,
  ): Promise<DispatcherProfile | undefined> {
    const state = this.loadState();
    const idx = state.dispatcherProfiles.findIndex((d) => d.userId === userId);
    if (idx === -1) return undefined;
    state.dispatcherProfiles[idx] = { ...state.dispatcherProfiles[idx], ...patch };
    this.saveState();
    return { ...state.dispatcherProfiles[idx] };
  }

  async findBookingById(id: number): Promise<Booking | undefined> {
    const state = this.loadState();
    const found = state.bookings.find((b) => b.id === id);
    return found ? { ...found } : undefined;
  }

  async listBookings(): Promise<Booking[]> {
    const state = this.loadState();
    return [...state.bookings]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map((b) => ({ ...b }));
  }

  async createBooking(input: Omit<Booking, 'id'>): Promise<Booking> {
    const state = this.loadState();
    const created: Booking = {
      id: ++state.counters.bookings,
      ...input,
      destination: input.destination || 'Not specified',
      notes: input.notes ?? undefined,
      paymentReference: input.paymentReference ?? null,
      paidAt: input.paidAt ?? null,
      isArchived: Boolean(input.isArchived),
      archivedAt: input.archivedAt ?? null,
      archivedByUserId: input.archivedByUserId ?? null,
    };
    state.bookings.push(created);
    this.saveState();
    return { ...created };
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
    const state = this.loadState();
    const idx = state.bookings.findIndex((b) => b.id === id);
    if (idx === -1) return undefined;
    state.bookings[idx] = { ...state.bookings[idx], ...patch };
    this.saveState();
    return { ...state.bookings[idx] };
  }

  async findTripByBookingId(bookingId: number): Promise<Trip | undefined> {
    const state = this.loadState();
    const found = state.trips.find((t) => t.bookingId === bookingId);
    return found ? { ...found } : undefined;
  }

  async listTrips(): Promise<Trip[]> {
    const state = this.loadState();
    return state.trips.map((t) => ({ ...t }));
  }

  async createTrip(input: Omit<Trip, 'id'>): Promise<Trip> {
    const state = this.loadState();
    const created: Trip = {
      id: ++state.counters.trips,
      ...input,
    };
    state.trips.push(created);
    this.saveState();
    return { ...created };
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
    const state = this.loadState();
    const idx = state.trips.findIndex((t) => t.bookingId === bookingId);
    if (idx === -1) return undefined;
    state.trips[idx] = { ...state.trips[idx], ...patch };
    this.saveState();
    return { ...state.trips[idx] };
  }

  async listNotificationsForUser(userId: number): Promise<InAppNotification[]> {
    const state = this.loadState();
    return state.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map((n) => ({ ...n }));
  }

  async createNotification(
    input: Omit<InAppNotification, 'id'>,
  ): Promise<InAppNotification> {
    const state = this.loadState();
    const created: InAppNotification = {
      id: ++state.counters.notifications,
      ...input,
    };
    state.notifications.push(created);
    this.saveState();
    return { ...created };
  }

  async markNotificationRead(
    id: number,
    userId: number,
  ): Promise<InAppNotification | undefined> {
    const state = this.loadState();
    const idx = state.notifications.findIndex((n) => n.id === id && n.userId === userId);
    if (idx === -1) return undefined;
    state.notifications[idx].isRead = true;
    this.saveState();
    return { ...state.notifications[idx] };
  }

  async markAllNotificationsRead(userId: number): Promise<number> {
    const state = this.loadState();
    let count = 0;
    for (const notif of state.notifications) {
      if (notif.userId === userId && !notif.isRead) {
        notif.isRead = true;
        count++;
      }
    }
    if (count > 0) this.saveState();
    return count;
  }

  async deleteBooking(id: number): Promise<boolean> {
    const state = this.loadState();
    const before = state.bookings.length;
    state.bookings = state.bookings.filter((b) => b.id !== id);
    if (state.bookings.length === before) return false;
    state.trips = state.trips.filter((t) => t.bookingId !== id);
    state.notifications = state.notifications.filter((n) => n.bookingId !== id);
    state.driverReviews = state.driverReviews.filter((r) => r.bookingId !== id);
    for (const alert of state.sosAlerts) {
      if (alert.bookingId === id) alert.bookingId = null;
    }
    this.saveState();
    return true;
  }

  async deleteUser(userId: number): Promise<boolean> {
    const state = this.loadState();
    const before = state.users.length;
    state.users = state.users.filter((u) => u.id !== userId);
    if (state.users.length === before) return false;

    const studentIds = new Set(
      state.studentProfiles.filter((s) => s.userId === userId).map((s) => s.id),
    );
    const driverIds = new Set(
      state.drivers.filter((d) => d.userId === userId).map((d) => d.id),
    );
    state.studentProfiles = state.studentProfiles.filter((s) => s.userId !== userId);
    state.drivers = state.drivers.filter((d) => d.userId !== userId);
    state.dispatcherProfiles = state.dispatcherProfiles.filter((d) => d.userId !== userId);

    const removedBookingIds = new Set(
      state.bookings
        .filter((b) => studentIds.has(b.studentProfileId))
        .map((b) => b.id),
    );
    state.bookings = state.bookings
      .filter((b) => !removedBookingIds.has(b.id))
      .map((b) =>
        b.assignedDriverId && driverIds.has(b.assignedDriverId)
          ? { ...b, assignedDriverId: null }
          : b,
      );
    state.trips = state.trips.filter((t) => !removedBookingIds.has(t.bookingId));
    state.notifications = state.notifications.filter(
      (n) => n.userId !== userId && !removedBookingIds.has(n.bookingId),
    );
    state.driverReviews = state.driverReviews.filter(
      (r) =>
        !removedBookingIds.has(r.bookingId) &&
        !studentIds.has(r.studentProfileId) &&
        !driverIds.has(r.driverId),
    );
    state.sosAlerts = state.sosAlerts
      .filter((a) => a.senderUserId !== userId)
      .map((a) => ({
        ...a,
        bookingId: a.bookingId && removedBookingIds.has(a.bookingId) ? null : a.bookingId,
        acknowledgedByUserId:
          a.acknowledgedByUserId === userId ? null : a.acknowledgedByUserId,
      }));
    this.saveState();
    return true;
  }

  async listDriverReviews(): Promise<DriverReview[]> {
    const state = this.loadState();
    return [...state.driverReviews]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map((r) => ({ ...r }));
  }

  async findDriverReviewByBookingId(
    bookingId: number,
  ): Promise<DriverReview | undefined> {
    const state = this.loadState();
    const found = state.driverReviews.find((r) => r.bookingId === bookingId);
    return found ? { ...found } : undefined;
  }

  async listDriverReviewsByDriverId(driverId: number): Promise<DriverReview[]> {
    const state = this.loadState();
    return state.driverReviews
      .filter((r) => r.driverId === driverId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map((r) => ({ ...r }));
  }

  async createDriverReview(input: Omit<DriverReview, 'id'>): Promise<DriverReview> {
    const state = this.loadState();
    const created: DriverReview = {
      id: ++state.counters.driverReviews,
      ...input,
    };
    state.driverReviews.push(created);
    this.saveState();
    return { ...created };
  }

  async deleteDriverReview(id: number): Promise<boolean> {
    const state = this.loadState();
    const before = state.driverReviews.length;
    state.driverReviews = state.driverReviews.filter((r) => r.id !== id);
    if (state.driverReviews.length === before) return false;
    this.saveState();
    return true;
  }

  async createSosAlert(input: Omit<SosAlert, 'id'>): Promise<SosAlert> {
    const state = this.loadState();
    const created: SosAlert = {
      id: ++state.counters.sosAlerts,
      ...input,
    };
    state.sosAlerts.push(created);
    this.saveState();
    return { ...created };
  }

  async listSosAlerts(): Promise<SosAlert[]> {
    const state = this.loadState();
    return [...state.sosAlerts]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map((a) => ({ ...a }));
  }

  async listSosAlertsBySenderUserId(senderUserId: number): Promise<SosAlert[]> {
    const state = this.loadState();
    return state.sosAlerts
      .filter((a) => a.senderUserId === senderUserId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id)
      .map((a) => ({ ...a }));
  }

  async findSosAlertById(id: number): Promise<SosAlert | undefined> {
    const state = this.loadState();
    const found = state.sosAlerts.find((a) => a.id === id);
    return found ? { ...found } : undefined;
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
    const state = this.loadState();
    const idx = state.sosAlerts.findIndex((a) => a.id === id);
    if (idx === -1) return undefined;
    state.sosAlerts[idx] = { ...state.sosAlerts[idx], ...patch };
    this.saveState();
    return { ...state.sosAlerts[idx] };
  }
}
