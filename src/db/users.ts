import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db, hasDatabaseConfig } from './index.ts';
import { dispatcherProfiles, drivers, studentProfiles, users } from './schema.ts';
import { persistence } from '../../server/infrastructure/database.ts';
import { DriverAvailability, UserRole } from '../../server/domain/enums.ts';

export async function getOrCreateFirebaseUser(input: {
  uid: string;
  email: string;
  fullName?: string;
  emailVerified?: boolean;
  preferredRole?: 'STUDENT' | 'DRIVER' | 'DISPATCHER';
}) {
  if (!hasDatabaseConfig()) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const displayName =
      (input.fullName || '').trim() ||
      normalizedEmail.split('@')[0] ||
      'Campus User';
    let userRecord = await persistence.findUserByEmail(normalizedEmail);
    if (userRecord) {
      if (input.emailVerified && !userRecord.emailVerified) {
        userRecord =
          (await persistence.updateUser(userRecord.id, {
            uid: input.uid,
            emailVerified: true,
          })) || userRecord;
      }
    } else {
      const role =
        input.preferredRole === 'DISPATCHER'
          ? UserRole.DISPATCHER
          : input.preferredRole === 'DRIVER'
          ? UserRole.DRIVER
          : UserRole.STUDENT;
      userRecord = await persistence.createUser({
        uid: input.uid,
        email: normalizedEmail,
        fullName: displayName,
        passwordHash: crypto.randomBytes(24).toString('hex'),
        role,
        emailVerified: Boolean(input.emailVerified),
        createdAt: new Date().toISOString(),
      });
    }
    if (userRecord.role === UserRole.STUDENT) {
      const existing = await persistence.findStudentProfileByUserId(userRecord.id);
      if (!existing) {
        await persistence.createStudentProfile({
          userId: userRecord.id,
          studentNumber: `SSU-${String(userRecord.id).padStart(4, '0')}`,
          pickupAddress: 'SorSU Bulan Campus',
        });
      }
    } else if (userRecord.role === UserRole.DRIVER) {
      const existing = await persistence.findDriverByUserId(userRecord.id);
      if (!existing) {
        await persistence.createDriver({
          userId: userRecord.id,
          licenseNumber: `D04-${String(userRecord.id).padStart(6, '0')}`,
          availability: DriverAvailability.AVAILABLE,
        });
      }
    } else if (userRecord.role === UserRole.DISPATCHER) {
      const existing = await persistence.findDispatcherProfileByUserId(userRecord.id);
      if (!existing) {
        await persistence.createDispatcherProfile({
          userId: userRecord.id,
          dispatcherCode: `DISP-${String(userRecord.id).padStart(4, '0')}`,
          assignedTerminal: 'SorSU Bulan Main Gate Terminal',
          contactNumber: '09171234500',
        });
      }
    }
    return userRecord;
  }

  try {
    const normalizedEmail = input.email.trim().toLowerCase();
    const displayName =
      (input.fullName || '').trim() ||
      normalizedEmail.split('@')[0] ||
      'Campus User';

    const existingByEmail = await db
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    let userRecord = existingByEmail[0];

    if (userRecord) {
      const updates: Partial<typeof users.$inferInsert> = {};
      if (userRecord.uid !== input.uid) updates.uid = input.uid;
      if (input.emailVerified && !userRecord.emailVerified) {
        updates.emailVerified = true;
      }
      if (Object.keys(updates).length > 0) {
        const updated = await db
          .update(users)
          .set(updates)
          .where(eq(users.id, userRecord.id))
          .returning();
        userRecord = updated[0] || userRecord;
      }
    } else {
      const role =
        input.preferredRole === 'DISPATCHER'
          ? 'DISPATCHER'
          : input.preferredRole === 'DRIVER'
          ? 'DRIVER'
          : 'STUDENT';
      const createdAt = new Date().toISOString();
      const placeholderHash = crypto.randomBytes(24).toString('hex');

      const upserted = await db
        .insert(users)
        .values({
          uid: input.uid,
          email: normalizedEmail,
          fullName: displayName,
          passwordHash: placeholderHash,
          role,
          emailVerified: Boolean(input.emailVerified),
          createdAt,
        })
        .onConflictDoUpdate({
          target: users.uid,
          set: {
            email: normalizedEmail,
            fullName: displayName,
            ...(input.emailVerified ? { emailVerified: true } : {}),
          },
        })
        .returning();

      userRecord = upserted[0];
    }

    if (userRecord.role === 'STUDENT') {
      const existingProfile = await db
        .select()
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, userRecord.id))
        .limit(1);
      if (!existingProfile[0]) {
        await db
          .insert(studentProfiles)
          .values({
            userId: userRecord.id,
            studentNumber: `SSU-${String(userRecord.id).padStart(4, '0')}`,
            pickupAddress: 'SorSU Bulan Campus',
          })
          .onConflictDoNothing();
      }
    } else if (userRecord.role === 'DRIVER') {
      const existingDriver = await db
        .select()
        .from(drivers)
        .where(eq(drivers.userId, userRecord.id))
        .limit(1);
      if (!existingDriver[0]) {
        await db
          .insert(drivers)
          .values({
            userId: userRecord.id,
            licenseNumber: `D04-${String(userRecord.id).padStart(6, '0')}`,
            availability: 'AVAILABLE',
          })
          .onConflictDoNothing();
      }
    } else if (userRecord.role === 'DISPATCHER') {
      const existingDispatcher = await db
        .select()
        .from(dispatcherProfiles)
        .where(eq(dispatcherProfiles.userId, userRecord.id))
        .limit(1);
      if (!existingDispatcher[0]) {
        await db
          .insert(dispatcherProfiles)
          .values({
            userId: userRecord.id,
            dispatcherCode: `DISP-${String(userRecord.id).padStart(4, '0')}`,
            assignedTerminal: 'SorSU Bulan Main Gate Terminal',
            contactNumber: '09171234500',
          })
          .onConflictDoNothing();
      }
    }

    return userRecord;
  } catch (error) {
    console.error('Database query failed in getOrCreateFirebaseUser:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
