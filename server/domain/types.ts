import type {
  BookingStatus,
  DriverAvailability,
  PaymentMethod,
  PaymentStatus,
  TripStatus,
  UserRole,
} from './enums.ts';

export interface User {
  id: number;
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  contactNumber?: string | null;
  phoneVerified?: boolean;
  emailVerified?: boolean;
  profilePictureUrl?: string | null;
  createdAt: string;
}

export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  contactNumber?: string | null;
  phoneVerified?: boolean;
  emailVerified?: boolean;
  profilePictureUrl?: string | null;
  createdAt: string;
}

export interface EmailOtpChallenge {
  id: number;
  challengeId: string;
  email: string;
  otpHash: string;
  salt: string;
  attempts: number;
  expiresAt: string;
  consumedAt: string | null;
  createdAt: string;
}

export interface PhoneOtpChallenge {
  id: number;
  challengeId: string;
  contactNumber: string;
  otpHash: string;
  salt: string;
  attempts: number;
  expiresAt: string;
  consumedAt: string | null;
  createdAt: string;
}

export interface StudentProfile {
  id: number;
  userId: number;
  studentNumber: string;
  pickupAddress: string;
}

export interface Driver {
  id: number;
  userId: number;
  licenseNumber: string;
  availability: DriverAvailability;
}

export interface DispatcherProfile {
  id: number;
  userId: number;
  dispatcherCode: string;
  assignedTerminal: string;
  contactNumber: string;
}

export interface Booking {
  id: number;
  studentProfileId: number;
  assignedDriverId: number | null;
  pickupPoint: string;
  destination?: string;
  scheduledAt: string;
  contactNumber: string;
  status: BookingStatus;
  notes?: string;
  createdAt: string;
  fareAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference?: string | null;
  paidAt?: string | null;
  isArchived?: boolean;
  archivedAt?: string | null;
  archivedByUserId?: number | null;
}

export interface Trip {
  id: number;
  bookingId: number;
  driverArrivedAt?: string | null;
  startedAt: string | null;
  driverDroppedOffAt?: string | null;
  completedAt: string | null;
  arrivedConfirmedAt?: string | null;
  dropoffIssueNote?: string | null;
  dropoffIssueReportedAt?: string | null;
  status: TripStatus;
  actualSpeedKmh?: number | null;
  averageSpeedKmh?: number | null;
  speedUpdatedAt?: string | null;
}

export interface InAppNotification {
  id: number;
  userId: number;
  bookingId: number;
  message: string;
  createdAt: string;
  isRead: boolean;
}

export interface DriverReview {
  id: number;
  bookingId: number;
  driverId: number;
  studentProfileId: number;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface DriverReviewView {
  id: number;
  bookingId: number;
  referenceCode: string;
  driverId: number;
  studentName: string;
  rating: number;
  comment: string;
  routeLabel: string;
  createdAt: string;
}

export interface EnrichedBooking extends Booking {
  destination: string;
  referenceCode: string;
  studentName: string;
  studentNumber: string;
  studentEmail: string;
  driverName: string | null;
  driverLicenseNumber: string | null;
  driverAvailability: DriverAvailability | null;
  driverAverageRating: number | null;
  driverReviewCount: number;
  trip: Trip | null;
  estimatedTravelMinutes: number;
  fareAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentReference: string | null;
  paidAt: string | null;
  isArchived: boolean;
  archivedAt: string | null;
  archivedByUserId: number | null;
  archivedByName: string | null;
  review: DriverReviewView | null;
}

export interface DriverQueueItem {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  licenseNumber: string;
  availability: DriverAvailability;
  activeAssignments: number;
  completedTrips: number;
  averageRating: number | null;
  reviewCount: number;
  reviews: DriverReviewView[];
}

export interface UserRecordView {
  id: number;
  fullName: string;
  email: string;
  role: UserRole;
  profilePictureUrl?: string | null;
  createdAt: string;
  studentProfile: StudentProfile | null;
  driver: Driver | null;
  dispatcherProfile?: DispatcherProfile | null;
}

export type SosEmergencyType =
  | 'ROADSIDE_BREAKDOWN'
  | 'ACCIDENT_OR_INJURY'
  | 'SAFETY_THREAT'
  | 'MEDICAL_URGENT'
  | 'OTHER';

export type SosAlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';

export interface SosAlert {
  id: number;
  senderUserId: number;
  senderRole: UserRole;
  bookingId: number | null;
  emergencyType: SosEmergencyType;
  locationLabel: string;
  latitude: string | null;
  longitude: string | null;
  details: string | null;
  status: SosAlertStatus;
  acknowledgedByUserId: number | null;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
}

export interface SosAlertView extends SosAlert {
  senderName: string;
  senderEmail: string;
  senderContactNumber: string | null;
  senderIdentifier: string | null;
  bookingReferenceCode: string | null;
  bookingRouteLabel: string | null;
  acknowledgedByName: string | null;
}
