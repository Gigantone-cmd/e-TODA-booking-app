import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role').notNull(),
  contactNumber: text('contact_number'),
  phoneVerified: boolean('phone_verified').notNull().default(false),
  emailVerified: boolean('email_verified').notNull().default(false),
  profilePictureUrl: text('profile_picture_url'),
  createdAt: text('created_at').notNull(),
});

export const emailOtpChallenges = pgTable('email_otp_challenges', {
  id: serial('id').primaryKey(),
  challengeId: text('challenge_id').notNull().unique(),
  email: text('email').notNull(),
  otpHash: text('otp_hash').notNull(),
  salt: text('salt').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: text('expires_at').notNull(),
  consumedAt: text('consumed_at'),
  createdAt: text('created_at').notNull(),
});

export const phoneOtpChallenges = pgTable('phone_otp_challenges', {
  id: serial('id').primaryKey(),
  challengeId: text('challenge_id').notNull().unique(),
  contactNumber: text('contact_number').notNull(),
  otpHash: text('otp_hash').notNull(),
  salt: text('salt').notNull(),
  attempts: integer('attempts').notNull().default(0),
  expiresAt: text('expires_at').notNull(),
  consumedAt: text('consumed_at'),
  createdAt: text('created_at').notNull(),
});

export const studentProfiles = pgTable('student_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  studentNumber: text('student_number').notNull(),
  pickupAddress: text('pickup_address').notNull(),
});

export const drivers = pgTable('drivers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  licenseNumber: text('license_number').notNull(),
  availability: text('availability').notNull(),
});

export const dispatcherProfiles = pgTable('dispatcher_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  dispatcherCode: text('dispatcher_code').notNull(),
  assignedTerminal: text('assigned_terminal').notNull(),
  contactNumber: text('contact_number').notNull(),
});

export const bookings = pgTable('bookings', {
  id: serial('id').primaryKey(),
  studentProfileId: integer('student_profile_id')
    .notNull()
    .references(() => studentProfiles.id, { onDelete: 'cascade' }),
  assignedDriverId: integer('assigned_driver_id').references(() => drivers.id, {
    onDelete: 'set null',
  }),
  pickupPoint: text('pickup_point').notNull(),
  destination: text('destination').notNull(),
  scheduledAt: text('scheduled_at').notNull(),
  contactNumber: text('contact_number').notNull(),
  status: text('status').notNull(),
  notes: text('notes'),
  createdAt: text('created_at').notNull(),
  fareAmount: integer('fare_amount').notNull().default(20),
  paymentMethod: text('payment_method').notNull().default('CASH'),
  paymentStatus: text('payment_status').notNull().default('UNPAID'),
  paymentReference: text('payment_reference'),
  paidAt: text('paid_at'),
  isArchived: boolean('is_archived').notNull().default(false),
  archivedAt: text('archived_at'),
  archivedByUserId: integer('archived_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
});

export const trips = pgTable('trips', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id')
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  driverArrivedAt: text('driver_arrived_at'),
  startedAt: text('started_at'),
  driverDroppedOffAt: text('driver_dropped_off_at'),
  completedAt: text('completed_at'),
  arrivedConfirmedAt: text('arrived_confirmed_at'),
  dropoffIssueNote: text('dropoff_issue_note'),
  dropoffIssueReportedAt: text('dropoff_issue_reported_at'),
  status: text('status').notNull(),
  actualSpeedKmh: integer('actual_speed_kmh'),
  averageSpeedKmh: integer('average_speed_kmh'),
  speedUpdatedAt: text('speed_updated_at'),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  bookingId: integer('booking_id')
    .notNull()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  message: text('message').notNull(),
  createdAt: text('created_at').notNull(),
  isRead: boolean('is_read').notNull().default(false),
});

export const driverReviews = pgTable('driver_reviews', {
  id: serial('id').primaryKey(),
  bookingId: integer('booking_id')
    .notNull()
    .unique()
    .references(() => bookings.id, { onDelete: 'cascade' }),
  driverId: integer('driver_id')
    .notNull()
    .references(() => drivers.id, { onDelete: 'cascade' }),
  studentProfileId: integer('student_profile_id')
    .notNull()
    .references(() => studentProfiles.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  comment: text('comment').notNull(),
  createdAt: text('created_at').notNull(),
});

export const sosAlerts = pgTable('sos_alerts', {
  id: serial('id').primaryKey(),
  senderUserId: integer('sender_user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  senderRole: text('sender_role').notNull(),
  bookingId: integer('booking_id').references(() => bookings.id, {
    onDelete: 'set null',
  }),
  emergencyType: text('emergency_type').notNull(),
  locationLabel: text('location_label').notNull(),
  latitude: text('latitude'),
  longitude: text('longitude'),
  details: text('details'),
  status: text('status').notNull().default('ACTIVE'),
  acknowledgedByUserId: integer('acknowledged_by_user_id').references(() => users.id, {
    onDelete: 'set null',
  }),
  acknowledgedAt: text('acknowledged_at'),
  resolvedAt: text('resolved_at'),
  resolutionNote: text('resolution_note'),
  createdAt: text('created_at').notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  studentProfile: one(studentProfiles, {
    fields: [users.id],
    references: [studentProfiles.userId],
  }),
  driver: one(drivers, {
    fields: [users.id],
    references: [drivers.userId],
  }),
  dispatcherProfile: one(dispatcherProfiles, {
    fields: [users.id],
    references: [dispatcherProfiles.userId],
  }),
  notifications: many(notifications),
}));

export const studentProfilesRelations = relations(studentProfiles, ({ one, many }) => ({
  user: one(users, {
    fields: [studentProfiles.userId],
    references: [users.id],
  }),
  bookings: many(bookings),
  reviews: many(driverReviews),
}));

export const driversRelations = relations(drivers, ({ one, many }) => ({
  user: one(users, {
    fields: [drivers.userId],
    references: [users.id],
  }),
  bookings: many(bookings),
  reviews: many(driverReviews),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  studentProfile: one(studentProfiles, {
    fields: [bookings.studentProfileId],
    references: [studentProfiles.id],
  }),
  assignedDriver: one(drivers, {
    fields: [bookings.assignedDriverId],
    references: [drivers.id],
  }),
  trip: one(trips, {
    fields: [bookings.id],
    references: [trips.bookingId],
  }),
  review: one(driverReviews, {
    fields: [bookings.id],
    references: [driverReviews.bookingId],
  }),
  notifications: many(notifications),
}));

export const tripsRelations = relations(trips, ({ one }) => ({
  booking: one(bookings, {
    fields: [trips.bookingId],
    references: [bookings.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
  booking: one(bookings, {
    fields: [notifications.bookingId],
    references: [bookings.id],
  }),
}));

export const driverReviewsRelations = relations(driverReviews, ({ one }) => ({
  booking: one(bookings, {
    fields: [driverReviews.bookingId],
    references: [bookings.id],
  }),
  driver: one(drivers, {
    fields: [driverReviews.driverId],
    references: [drivers.id],
  }),
  studentProfile: one(studentProfiles, {
    fields: [driverReviews.studentProfileId],
    references: [studentProfiles.id],
  }),
}));

export const sosAlertsRelations = relations(sosAlerts, ({ one }) => ({
  sender: one(users, {
    fields: [sosAlerts.senderUserId],
    references: [users.id],
  }),
  booking: one(bookings, {
    fields: [sosAlerts.bookingId],
    references: [bookings.id],
  }),
}));
