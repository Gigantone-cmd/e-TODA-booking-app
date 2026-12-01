import crypto from 'node:crypto';
import { getOrCreateFirebaseUser } from '../../src/db/users.ts';
import { BookingStatus, DriverAvailability, UserRole } from '../domain/enums.ts';
import type {
  DispatcherProfile,
  Driver,
  PublicUser,
  StudentProfile,
  User,
} from '../domain/types.ts';
import { persistence } from '../infrastructure/database.ts';
import { hashPassword, verifyPassword } from '../infrastructure/password.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET ||
  crypto.createHash('sha256').update(process.cwd() + '_etoda_bulan_secret').digest('hex');

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface SessionPayload {
  userId: number;
  role: UserRole;
  exp: number;
}

export interface AuthSessionResult {
  token: string;
  user: PublicUser;
  studentProfile: StudentProfile | null;
  driver: Driver | null;
  dispatcherProfile?: DispatcherProfile | null;
  loginAllowed?: boolean;
  message?: string;
}

export class ServiceError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;

  constructor(status: number, message: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    profilePictureUrl: user.profilePictureUrl ?? null,
    createdAt: user.createdAt,
  };
}

function signToken(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8'),
    ) as SessionPayload;
    if (typeof decoded.userId !== 'number' || typeof decoded.exp !== 'number') return null;
    if (Date.now() > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

export const authService = {
  async register(input: {
    fullName?: string;
    email?: string;
    password?: string;
    role?: UserRole;
    studentNumber?: string;
    pickupAddress?: string;
    licenseNumber?: string;
    dispatcherCode?: string;
    assignedTerminal?: string;
    contactNumber?: string;
  }): Promise<AuthSessionResult> {
    const fieldErrors: Record<string, string> = {};
    const fullName = (input.fullName || '').trim();
    const email = (input.email || '').trim().toLowerCase();
    const password = input.password || '';
    const role: UserRole =
      input.role === UserRole.DISPATCHER
        ? UserRole.DISPATCHER
        : input.role === UserRole.DRIVER
        ? UserRole.DRIVER
        : UserRole.STUDENT;

    if (fullName.length < 2) {
      fieldErrors.fullName = 'Full name must be at least 2 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      fieldErrors.email = 'Please enter a valid email address.';
    } else if (await persistence.findUserByEmail(email)) {
      fieldErrors.email = 'An account with this email already exists.';
    }
    if (password.length < 6) {
      fieldErrors.password = 'Password must be at least 6 characters.';
    }

    const studentNumber = (input.studentNumber || '').trim();
    const pickupAddress = (input.pickupAddress || '').trim();
    const licenseNumber = (input.licenseNumber || '').trim();
    const dispatcherCode = (input.dispatcherCode || '').trim();
    const assignedTerminal = (input.assignedTerminal || '').trim();
    const contactNumber = (input.contactNumber || '').replace(/[\s-]/g, '');

    if (role === UserRole.STUDENT) {
      if (studentNumber.length < 3) {
        fieldErrors.studentNumber =
          'Student number is required (e.g. 2024-0102-B).';
      }
      if (pickupAddress.length < 4) {
        fieldErrors.pickupAddress = 'Default pickup / boarding address is required.';
      }
    }

    if (role === UserRole.DRIVER) {
      if (licenseNumber.length < 5) {
        fieldErrors.licenseNumber = 'Driver license number is required.';
      }
    }

    if (role === UserRole.DISPATCHER) {
      if (dispatcherCode.length < 3) {
        fieldErrors.dispatcherCode =
          'Dispatcher / TODA ID is required (e.g. DISP-2026-01).';
      }
      if (assignedTerminal.length < 3) {
        fieldErrors.assignedTerminal =
          'Assigned TODA terminal / station is required (e.g. SorSU Bulan Main Gate).';
      }
      if (!/^(\+?63|0)9\d{9}$/.test(contactNumber)) {
        fieldErrors.contactNumber =
          'Enter a valid PH mobile number (e.g. 09171234567).';
      }
    }

    if (Object.keys(fieldErrors).length > 0) {
      throw new ServiceError(
        400,
        'Please correct the highlighted registration fields.',
        fieldErrors,
      );
    }

    const user = await persistence.createUser({
      fullName,
      email,
      passwordHash: hashPassword(password),
      role,
      createdAt: new Date().toISOString(),
    });

    let studentProfile: StudentProfile | null = null;
    let driver: Driver | null = null;
    let dispatcherProfile: DispatcherProfile | null = null;

    if (role === UserRole.STUDENT) {
      studentProfile = await persistence.createStudentProfile({
        userId: user.id,
        studentNumber,
        pickupAddress,
      });
    } else if (role === UserRole.DRIVER) {
      driver = await persistence.createDriver({
        userId: user.id,
        licenseNumber,
        availability: DriverAvailability.AVAILABLE,
      });
    } else if (role === UserRole.DISPATCHER) {
      dispatcherProfile = await persistence.createDispatcherProfile({
        userId: user.id,
        dispatcherCode,
        assignedTerminal,
        contactNumber,
      });
    }

    const token = signToken({
      userId: user.id,
      role: user.role,
      exp: Date.now() + SESSION_TTL_MS,
    });

    return {
      token,
      user: toPublicUser(user),
      studentProfile,
      driver,
      dispatcherProfile,
    };
  },

  async login(input: { email?: string; password?: string }): Promise<AuthSessionResult> {
    const email = (input.email || '').trim().toLowerCase();
    const password = input.password || '';

    const fieldErrors: Record<string, string> = {};
    if (!email) fieldErrors.email = 'Email is required.';
    if (!password) fieldErrors.password = 'Password is required.';
    if (Object.keys(fieldErrors).length > 0) {
      throw new ServiceError(400, 'Email and password are required.', fieldErrors);
    }

    const user = await persistence.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new ServiceError(401, 'Invalid email or password.');
    }

    const token = signToken({
      userId: user.id,
      role: user.role,
      exp: Date.now() + SESSION_TTL_MS,
    });

    const [studentProfile, driver, dispatcherProfile] = await Promise.all([
      persistence.findStudentProfileByUserId(user.id),
      persistence.findDriverByUserId(user.id),
      persistence.findDispatcherProfileByUserId(user.id),
    ]);

    return {
      token,
      user: toPublicUser(user),
      studentProfile: studentProfile || null,
      driver: driver || null,
      dispatcherProfile: dispatcherProfile || null,
    };
  },

  async loginWithFirebase(input: {
    uid: string;
    email: string;
    fullName?: string;
    preferredRole?: UserRole;
  }): Promise<AuthSessionResult> {
    await persistence.ensureSeeded();
    const dbUser = await getOrCreateFirebaseUser({
      uid: input.uid,
      email: input.email,
      fullName: input.fullName,
      preferredRole:
        input.preferredRole === UserRole.DISPATCHER
          ? 'DISPATCHER'
          : input.preferredRole === UserRole.DRIVER
          ? 'DRIVER'
          : 'STUDENT',
    });

    const role = dbUser.role as UserRole;
    const token = signToken({
      userId: dbUser.id,
      role,
      exp: Date.now() + SESSION_TTL_MS,
    });

    const [studentProfile, driver, dispatcherProfile] = await Promise.all([
      persistence.findStudentProfileByUserId(dbUser.id),
      persistence.findDriverByUserId(dbUser.id),
      persistence.findDispatcherProfileByUserId(dbUser.id),
    ]);

    return {
      token,
      user: {
        id: dbUser.id,
        fullName: dbUser.fullName,
        email: dbUser.email,
        role,
        profilePictureUrl: dbUser.profilePictureUrl ?? null,
        createdAt: dbUser.createdAt,
      },
      studentProfile: studentProfile || null,
      driver: driver || null,
      dispatcherProfile: dispatcherProfile || null,
    };
  },

  async getSessionContext(
    userId: number,
  ): Promise<Omit<AuthSessionResult, 'token'> | null> {
    const user = await persistence.findUserById(userId);
    if (!user) return null;
    const [studentProfile, driver, dispatcherProfile] = await Promise.all([
      persistence.findStudentProfileByUserId(user.id),
      persistence.findDriverByUserId(user.id),
      persistence.findDispatcherProfileByUserId(user.id),
    ]);
    return {
      user: toPublicUser(user),
      studentProfile: studentProfile || null,
      driver: driver || null,
      dispatcherProfile: dispatcherProfile || null,
    };
  },

  async updateOwnProfile(
    userId: number,
    input: {
      fullName?: string;
      profilePictureUrl?: string | null;
      studentNumber?: string;
      pickupAddress?: string;
      licenseNumber?: string;
      dispatcherCode?: string;
      assignedTerminal?: string;
      contactNumber?: string;
    },
  ): Promise<Omit<AuthSessionResult, 'token'>> {
    const user = await persistence.findUserById(userId);
    if (!user) {
      throw new ServiceError(404, 'Account not found.');
    }

    const fieldErrors: Record<string, string> = {};
    const fullName = input.fullName !== undefined ? input.fullName.trim() : user.fullName;
    if (fullName.length < 2) {
      fieldErrors.fullName = 'Full name must be at least 2 characters.';
    }

    let nextProfilePictureUrl: string | null | undefined = undefined;
    if (input.profilePictureUrl !== undefined) {
      if (input.profilePictureUrl === null || input.profilePictureUrl.trim() === '') {
        nextProfilePictureUrl = null;
      } else {
        const trimmedPic = input.profilePictureUrl.trim();
        const isDataImage =
          /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmedPic) &&
          trimmedPic.length <= 600_000;
        const isSafeUrl =
          (/^(https:\/\/|\/assets\/)/i.test(trimmedPic) && trimmedPic.length <= 2048);
        if (!isDataImage && !isSafeUrl) {
          fieldErrors.profilePictureUrl =
            'Please upload a valid PNG, JPEG, WebP, or GIF profile image under 400 KB.';
        } else {
          nextProfilePictureUrl = trimmedPic;
        }
      }
    }

    const userPatch: Partial<Pick<User, 'fullName' | 'profilePictureUrl'>> = {};
    if (input.fullName !== undefined) userPatch.fullName = fullName;
    if (nextProfilePictureUrl !== undefined) userPatch.profilePictureUrl = nextProfilePictureUrl;

    if (user.role === UserRole.STUDENT) {
      const existingStudent = await persistence.findStudentProfileByUserId(userId);
      const studentNumber =
        input.studentNumber !== undefined
          ? input.studentNumber.trim()
          : existingStudent?.studentNumber || '';
      const pickupAddress =
        input.pickupAddress !== undefined
          ? input.pickupAddress.trim()
          : existingStudent?.pickupAddress || '';

      if (studentNumber.length < 3) {
        fieldErrors.studentNumber = 'Student number must be at least 3 characters.';
      }
      if (pickupAddress.length < 4) {
        fieldErrors.pickupAddress = 'Default pickup / boarding address is required.';
      }

      if (Object.keys(fieldErrors).length > 0) {
        throw new ServiceError(400, 'Please correct the highlighted profile fields.', fieldErrors);
      }

      if (Object.keys(userPatch).length > 0) {
        await persistence.updateUser(userId, userPatch);
      }
      if (existingStudent) {
        await persistence.updateStudentProfile(userId, { studentNumber, pickupAddress });
      } else {
        await persistence.createStudentProfile({
          userId,
          studentNumber,
          pickupAddress,
        });
      }
    } else if (user.role === UserRole.DRIVER) {
      const existingDriver = await persistence.findDriverByUserId(userId);
      const licenseNumber =
        input.licenseNumber !== undefined
          ? input.licenseNumber.trim()
          : existingDriver?.licenseNumber || '';

      if (licenseNumber.length < 5) {
        fieldErrors.licenseNumber = 'Driver license number must be at least 5 characters.';
      }

      if (Object.keys(fieldErrors).length > 0) {
        throw new ServiceError(400, 'Please correct the highlighted profile fields.', fieldErrors);
      }

      if (Object.keys(userPatch).length > 0) {
        await persistence.updateUser(userId, userPatch);
      }
      if (existingDriver) {
        await persistence.updateDriver(existingDriver.id, { licenseNumber });
      } else {
        await persistence.createDriver({
          userId,
          licenseNumber,
          availability: DriverAvailability.AVAILABLE,
        });
      }
    } else if (user.role === UserRole.DISPATCHER) {
      const existingDispatcher = await persistence.findDispatcherProfileByUserId(userId);
      const dispatcherCode =
        input.dispatcherCode !== undefined
          ? input.dispatcherCode.trim()
          : existingDispatcher?.dispatcherCode || '';
      const assignedTerminal =
        input.assignedTerminal !== undefined
          ? input.assignedTerminal.trim()
          : existingDispatcher?.assignedTerminal || '';
      const contactNumber =
        input.contactNumber !== undefined
          ? input.contactNumber.replace(/[\s-]/g, '')
          : existingDispatcher?.contactNumber || '';

      if (dispatcherCode.length < 3) {
        fieldErrors.dispatcherCode = 'Dispatcher / TODA ID must be at least 3 characters.';
      }
      if (assignedTerminal.length < 3) {
        fieldErrors.assignedTerminal = 'Assigned terminal / station is required.';
      }
      if (!/^(\+?63|0)9\d{9}$/.test(contactNumber)) {
        fieldErrors.contactNumber = 'Enter a valid PH mobile number (e.g. 09171234567).';
      }

      if (Object.keys(fieldErrors).length > 0) {
        throw new ServiceError(400, 'Please correct the highlighted profile fields.', fieldErrors);
      }

      if (Object.keys(userPatch).length > 0) {
        await persistence.updateUser(userId, userPatch);
      }
      if (existingDispatcher) {
        await persistence.updateDispatcherProfile(userId, {
          dispatcherCode,
          assignedTerminal,
          contactNumber,
        });
      } else {
        await persistence.createDispatcherProfile({
          userId,
          dispatcherCode,
          assignedTerminal,
          contactNumber,
        });
      }
    } else {
      if (Object.keys(fieldErrors).length > 0) {
        throw new ServiceError(400, 'Please correct the highlighted profile fields.', fieldErrors);
      }
      if (Object.keys(userPatch).length > 0) {
        await persistence.updateUser(userId, userPatch);
      }
    }

    const context = await this.getSessionContext(userId);
    if (!context) {
      throw new ServiceError(404, 'Account not found.');
    }
    return context;
  },

  async deleteOwnAccount(userId: number, confirmation?: string): Promise<void> {
    if ((confirmation || '').trim().toUpperCase() !== 'DELETE') {
      throw new ServiceError(
        400,
        'Please type DELETE to confirm permanent account deletion.',
        { confirmation: 'Type DELETE to confirm.' },
      );
    }

    const user = await persistence.findUserById(userId);
    if (!user) {
      throw new ServiceError(404, 'Account not found.');
    }

    if (user.role === UserRole.STUDENT) {
      const profile = await persistence.findStudentProfileByUserId(userId);
      if (profile) {
        const bookings = await persistence.listBookings();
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
            'Please cancel or complete your active bookings before deleting your account.',
          );
        }
      }
    } else if (user.role === UserRole.DRIVER) {
      const driver = await persistence.findDriverByUserId(userId);
      if (driver) {
        const bookings = await persistence.listBookings();
        const hasActive = bookings.some(
          (b) =>
            b.assignedDriverId === driver.id &&
            (b.status === BookingStatus.ASSIGNED || b.status === BookingStatus.IN_PROGRESS),
        );
        if (hasActive) {
          throw new ServiceError(
            409,
            'Please complete or cancel your assigned trips before deleting your account.',
          );
        }
      }
    } else if (user.role === UserRole.DISPATCHER) {
      const allUsers = await persistence.listUsers();
      const otherDispatchers = allUsers.filter(
        (u) => u.role === UserRole.DISPATCHER && u.id !== userId,
      );
      if (otherDispatchers.length === 0) {
        throw new ServiceError(
          409,
          'Cannot delete the last TODA Dispatcher account. Register another dispatcher first.',
        );
      }
    }

    const deleted = await persistence.deleteUser(userId);
    if (!deleted) {
      throw new ServiceError(404, 'Account not found.');
    }
  },
};
