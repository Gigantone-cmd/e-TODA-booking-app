import crypto from 'node:crypto';
import { getOrCreateFirebaseUser } from '../../src/db/users.ts';
import { adminAuth } from '../../src/lib/firebase-admin.ts';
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
import {
  formatVerifiedPhoneNumber,
  normalizePhMobileNumber,
} from '../infrastructure/phoneNumber.ts';
import { emailOtpService } from './emailOtpService.ts';

const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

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
  otpChallengeId?: string | null;
  otpDeliveryAvailable?: boolean;
}

export class ServiceError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;
  details?: Record<string, unknown>;

  constructor(
    status: number,
    message: string,
    fieldErrors?: Record<string, string>,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.details = details;
  }
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    contactNumber: user.contactNumber ?? null,
    phoneVerified: Boolean(user.phoneVerified),
    emailVerified: Boolean(user.emailVerified),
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

<<<<<<< HEAD
/**
 * When REQUIRE_LOGIN_OTP=true and SMTP is configured, every email/password
 * login must be confirmed with a 6-digit code sent to the user's email.
 */
function loginOtpRequired(): boolean {
  return process.env.REQUIRE_LOGIN_OTP === 'true' && emailOtpService.isConfigured();
}

=======
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
export const authService = {
  async validateRegistration(input: {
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
  }) {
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
    const rawContact = (input.contactNumber || '').trim();
    const normalizedContactNumber = rawContact
      ? normalizePhMobileNumber(rawContact)
      : null;

    if (role === UserRole.STUDENT) {
      if (studentNumber.length < 3) {
        fieldErrors.studentNumber =
          'Student number is required (e.g. 2024-0102-B).';
      }
      if (pickupAddress.length < 4) {
        fieldErrors.pickupAddress = 'Default pickup / boarding address is required.';
      }
      if (rawContact && !normalizedContactNumber) {
        fieldErrors.contactNumber =
          'Enter a valid PH mobile number (e.g. 09171234567).';
      }
    }

    if (role === UserRole.DRIVER) {
      if (licenseNumber.length < 5) {
        fieldErrors.licenseNumber = 'Driver license number is required.';
      }
      if (rawContact && !normalizedContactNumber) {
        fieldErrors.contactNumber =
          'Enter a valid PH mobile number (e.g. 09171234567).';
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
      if (!normalizedContactNumber) {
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

    return {
      fullName,
      email,
      password,
      role,
      studentNumber,
      pickupAddress,
      licenseNumber,
      dispatcherCode,
      assignedTerminal,
      normalizedContactNumber,
    };
  },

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
    firebaseUid?: string;
    firebaseEmailVerified?: boolean;
  }): Promise<AuthSessionResult> {
    const {
      fullName,
      email,
      password,
      role,
      studentNumber,
      pickupAddress,
      licenseNumber,
      dispatcherCode,
      assignedTerminal,
      normalizedContactNumber,
    } = await this.validateRegistration(input);

    const isFirebaseLinked = Boolean(input.firebaseUid);
    const isEmailVerified = isFirebaseLinked ? Boolean(input.firebaseEmailVerified) : false;

    const user = await persistence.createUser({
      uid: input.firebaseUid,
      fullName,
      email,
      passwordHash: hashPassword(password),
      role,
      contactNumber: normalizedContactNumber,
      phoneVerified: false,
      emailVerified: isEmailVerified,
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
        contactNumber: normalizedContactNumber!,
      });
    }

    const token = signToken({
      userId: user.id,
      role: user.role,
      exp: Date.now() + SESSION_TTL_MS,
    });

    const loginAllowed = !isFirebaseLinked || isEmailVerified;
    const otpDeliveryAvailable = emailOtpService.isConfigured();
    let otpChallengeId: string | null = null;

    if (!loginAllowed && otpDeliveryAvailable) {
      try {
        const otp = await emailOtpService.sendOtp(email, fullName);
        otpChallengeId = otp.challengeId;
      } catch {
        // Non-blocking: Firebase verification link remains active if SMTP fails.
      }
    }

    return {
      token: loginAllowed ? token : '',
      user: toPublicUser(user),
      studentProfile,
      driver,
      dispatcherProfile,
      loginAllowed,
      otpChallengeId,
      otpDeliveryAvailable,
      message: loginAllowed
        ? undefined
        : otpChallengeId
        ? `A 6-digit verification code and inbox link have been sent to ${email}. Enter the 6-digit code below or click the link in your email to activate your account.`
        : `Verification email sent to ${email}. Enter a 6-digit verification code or click the link in your inbox before continuing.`,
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

    let user = await persistence.findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new ServiceError(401, 'Invalid email or password.');
    }

    if (!user.emailVerified) {
      try {
        const firebaseRecord = await adminAuth.getUserByEmail(user.email);
        if (firebaseRecord.emailVerified) {
          user =
            (await persistence.updateUser(user.id, {
              emailVerified: true,
              uid: firebaseRecord.uid,
            })) || user;
        } else {
          throw new ServiceError(
            403,
            `Please verify your email address (${user.email}) first. Check your inbox for the verification link.`,
            undefined,
            { verificationRequired: true, email: user.email },
          );
        }
      } catch (err) {
        if (err instanceof ServiceError) throw err;
        // Seeded/local accounts without a Firebase Auth user continue to work normally.
      }
    }

<<<<<<< HEAD
    // Login OTP (2FA): password was correct, now require the emailed 6-digit code.
    // No session token is issued here; /api/auth/email/verify-otp issues it.
    if (loginOtpRequired()) {
      const otp = await emailOtpService.sendOtp(user.email, user.fullName);
      return {
        token: '',
        user: toPublicUser(user),
        studentProfile: null,
        driver: null,
        dispatcherProfile: null,
        loginAllowed: false,
        otpChallengeId: otp.challengeId,
        otpDeliveryAvailable: true,
        message: `A 6-digit login code was sent to ${user.email}. Enter it below to sign in.`,
      };
    }

=======
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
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

  async verifyFirebaseEmailForUser(input: {
    uid: string;
    email: string;
    emailVerified: boolean;
  }): Promise<AuthSessionResult> {
    if (!input.emailVerified) {
      throw new ServiceError(
        400,
        'Your email address is not verified yet. Please click the verification link sent to your inbox first.',
      );
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    let user =
      (await persistence.findUserByUid(input.uid)) ||
      (normalizedEmail ? await persistence.findUserByEmail(normalizedEmail) : undefined);

    if (!user) {
      throw new ServiceError(404, 'Account not found. Please register first.');
    }

    user =
      (await persistence.updateUser(user.id, {
        uid: input.uid,
        emailVerified: true,
      })) || user;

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
      loginAllowed: true,
    };
  },

  async sendEmailOtpForAccount(
    emailInput: unknown,
  ): Promise<{ challengeId: string; expiresAt: string; email: string }> {
    const email = typeof emailInput === 'string' ? emailInput.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ServiceError(400, 'Please enter a valid email address.');
    }

    const user = await persistence.findUserByEmail(email);
    if (!user) {
      throw new ServiceError(404, 'Account not found. Please register first.');
    }
<<<<<<< HEAD
    // Allow resending for already-verified accounts when login OTP is enabled.
    if (user.emailVerified && !loginOtpRequired()) {
=======
    if (user.emailVerified) {
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
      throw new ServiceError(
        400,
        'This email address is already verified. You can sign in now.',
      );
    }

    const { challengeId, expiresAt } = await emailOtpService.sendOtp(
      user.email,
      user.fullName,
    );
    return { challengeId, expiresAt, email: user.email };
  },

  async verifyEmailOtpForUser(input: {
    email?: unknown;
    code?: unknown;
    challengeId?: unknown;
  }): Promise<AuthSessionResult> {
    const normalizedEmail =
      typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    const code = typeof input.code === 'string' ? input.code.trim() : '';
    const challengeId =
      typeof input.challengeId === 'string' && input.challengeId.trim()
        ? input.challengeId.trim()
        : undefined;

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new ServiceError(400, 'Please enter a valid email address.');
    }

    let user = await persistence.findUserByEmail(normalizedEmail);
    if (!user) {
      throw new ServiceError(404, 'Account not found. Please register first.');
    }

    await emailOtpService.verifyOtp({
      email: normalizedEmail,
      code,
      challengeId,
    });

    user =
      (await persistence.updateUser(user.id, {
        emailVerified: true,
      })) || user;

    try {
      const fbRecord = await adminAuth.getUserByEmail(user.email);
      if (!fbRecord.emailVerified) {
        await adminAuth.updateUser(fbRecord.uid, { emailVerified: true });
      }
    } catch {
      // Best-effort sync with Firebase Auth; database verification already succeeded.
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
      loginAllowed: true,
    };
  },

  async loginWithFirebase(input: {
    uid: string;
    email: string;
    fullName?: string;
    emailVerified?: boolean;
    preferredRole?: UserRole;
  }): Promise<AuthSessionResult> {
    await persistence.ensureSeeded();
    const dbUser = await getOrCreateFirebaseUser({
      uid: input.uid,
      email: input.email,
      fullName: input.fullName,
      emailVerified: input.emailVerified,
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
        contactNumber: dbUser.contactNumber ?? null,
        phoneVerified: Boolean(dbUser.phoneVerified),
        emailVerified: Boolean(dbUser.emailVerified),
        profilePictureUrl: dbUser.profilePictureUrl ?? null,
        createdAt: dbUser.createdAt,
      },
      studentProfile: studentProfile || null,
      driver: driver || null,
      dispatcherProfile: dispatcherProfile || null,
    };
  },

  async loginWithFirebasePhone(input: {
    uid: string;
    phoneNumber: string;
    email?: string;
    fullName?: string;
    preferredRole?: UserRole;
  }): Promise<AuthSessionResult> {
    await persistence.ensureSeeded();
    const formattedPhone = formatVerifiedPhoneNumber(input.phoneNumber);
    if (!formattedPhone) {
      throw new ServiceError(400, 'Verified Firebase phone number is required.');
    }

    let user =
      (await persistence.findUserByUid(input.uid)) ||
      (await persistence.findUserByContactNumber(formattedPhone)) ||
      (await persistence.findUserByContactNumber(input.phoneNumber.trim()));

    if (user) {
      if (!user.phoneVerified || user.contactNumber !== formattedPhone) {
        user =
          (await persistence.updateUser(user.id, {
            contactNumber: formattedPhone,
            phoneVerified: true,
          })) || user;
      }
    } else {
      const role: UserRole =
        input.preferredRole === UserRole.DISPATCHER
          ? UserRole.DISPATCHER
          : input.preferredRole === UserRole.DRIVER
          ? UserRole.DRIVER
          : UserRole.STUDENT;

      const cleanDigits = formattedPhone.replace(/\D/g, '');
      const fallbackEmail =
        (input.email || '').trim().toLowerCase() ||
        `phone-${cleanDigits || input.uid.slice(0, 10)}@phone.etoda.local`;
      const existingByEmail = await persistence.findUserByEmail(fallbackEmail);
      const uniqueEmail = existingByEmail
        ? `phone-${input.uid.slice(0, 12)}@phone.etoda.local`
        : fallbackEmail;

      const displayName =
        (input.fullName || '').trim() || `Commuter ${formattedPhone.slice(-4)}`;

      user = await persistence.createUser({
        uid: input.uid,
        fullName: displayName,
        email: uniqueEmail,
        passwordHash: crypto.randomBytes(24).toString('hex'),
        role,
        contactNumber: formattedPhone,
        phoneVerified: true,
        emailVerified: false,
        createdAt: new Date().toISOString(),
      });

      if (role === UserRole.STUDENT) {
        await persistence.createStudentProfile({
          userId: user.id,
          studentNumber: `SSU-${String(user.id).padStart(4, '0')}`,
          pickupAddress: 'SorSU Bulan Campus',
        });
      } else if (role === UserRole.DRIVER) {
        await persistence.createDriver({
          userId: user.id,
          licenseNumber: `D04-${String(user.id).padStart(6, '0')}`,
          availability: DriverAvailability.AVAILABLE,
        });
      } else if (role === UserRole.DISPATCHER) {
        await persistence.createDispatcherProfile({
          userId: user.id,
          dispatcherCode: `DISP-${String(user.id).padStart(4, '0')}`,
          assignedTerminal: 'SorSU Bulan Main Gate Terminal',
          contactNumber: normalizePhMobileNumber(formattedPhone) || formattedPhone,
        });
      }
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

  async verifyFirebasePhoneForUser(
    userId: number,
    phoneNumber: string,
  ): Promise<Omit<AuthSessionResult, 'token'>> {
    const user = await persistence.findUserById(userId);
    if (!user) {
      throw new ServiceError(404, 'Account not found.');
    }

    const formattedPhone = formatVerifiedPhoneNumber(phoneNumber);
    if (!formattedPhone) {
      throw new ServiceError(400, 'Verified Firebase phone number is required.');
    }

    const existingOwner = await persistence.findUserByContactNumber(formattedPhone);
    if (existingOwner && existingOwner.id !== userId && existingOwner.phoneVerified) {
      throw new ServiceError(
        409,
        'This mobile number is already verified on another e-TODA account.',
      );
    }

    await persistence.updateUser(userId, {
      contactNumber: formattedPhone,
      phoneVerified: true,
    });

    if (user.role === UserRole.DISPATCHER) {
      const normalizedPh = normalizePhMobileNumber(formattedPhone);
      if (normalizedPh) {
        await persistence.updateDispatcherProfile(userId, {
          contactNumber: normalizedPh,
        });
      }
    }

    const context = await this.getSessionContext(userId);
    if (!context) {
      throw new ServiceError(404, 'Account not found.');
    }
    return context;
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
      const normalizedInputContact =
        input.contactNumber !== undefined
          ? normalizePhMobileNumber(input.contactNumber)
          : null;
      const contactNumber =
        input.contactNumber !== undefined
          ? normalizedInputContact || input.contactNumber.replace(/[\s()-]/g, '')
          : existingDispatcher?.contactNumber || '';

      if (dispatcherCode.length < 3) {
        fieldErrors.dispatcherCode = 'Dispatcher / TODA ID must be at least 3 characters.';
      }
      if (assignedTerminal.length < 3) {
        fieldErrors.assignedTerminal = 'Assigned terminal / station is required.';
      }
      if (
        input.contactNumber !== undefined
          ? !normalizedInputContact
          : !/^(\+?63|0)9\d{9}$/.test(contactNumber)
      ) {
        fieldErrors.contactNumber = 'Enter a valid PH mobile number (e.g. 09171234567).';
      }

      if (Object.keys(fieldErrors).length > 0) {
        throw new ServiceError(400, 'Please correct the highlighted profile fields.', fieldErrors);
      }

      const dispatcherUserPatch: Partial<
        Pick<User, 'fullName' | 'profilePictureUrl' | 'contactNumber' | 'phoneVerified'>
      > = { ...userPatch };
      if (input.contactNumber !== undefined && contactNumber !== user.contactNumber) {
        dispatcherUserPatch.contactNumber = contactNumber;
        dispatcherUserPatch.phoneVerified = false;
      }

      if (Object.keys(dispatcherUserPatch).length > 0) {
        await persistence.updateUser(userId, dispatcherUserPatch);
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
<<<<<<< HEAD
};
=======
};
>>>>>>> 9a7eb11d5fc74cc0cbb7ffde6cbf53bb2c270fb2
