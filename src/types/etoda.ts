export type UserRole = 'STUDENT' | 'DRIVER' | 'DISPATCHER';

export type DriverAvailability = 'AVAILABLE' | 'UNAVAILABLE';

export type BookingStatus =
  | 'PENDING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REJECTED';

export type TripStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type PaymentMethod = 'CASH';

export type PaymentStatus = 'UNPAID' | 'PAID';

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

export interface EnrichedBooking {
  id: number;
  referenceCode: string;
  studentProfileId: number;
  assignedDriverId: number | null;
  pickupPoint: string;
  destination: string;
  scheduledAt: string;
  contactNumber: string;
  status: BookingStatus;
  notes?: string;
  createdAt: string;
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

export interface InAppNotification {
  id: number;
  userId: number;
  bookingId: number;
  message: string;
  createdAt: string;
  isRead: boolean;
}

export interface AuthSession {
  token?: string;
  user: PublicUser;
  studentProfile: StudentProfile | null;
  driver: Driver | null;
  dispatcherProfile?: DispatcherProfile | null;
  loginAllowed?: boolean;
  message?: string;
  otpChallengeId?: string | null;
  otpDeliveryAvailable?: boolean;
}

export type SosEmergencyType =
  | 'ROADSIDE_BREAKDOWN'
  | 'ACCIDENT_OR_INJURY'
  | 'SAFETY_THREAT'
  | 'MEDICAL_URGENT'
  | 'OTHER';

export type SosAlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';

export interface SosAlertView {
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
  senderName: string;
  senderEmail: string;
  senderContactNumber: string | null;
  senderIdentifier: string | null;
  bookingReferenceCode: string | null;
  bookingRouteLabel: string | null;
  acknowledgedByName: string | null;
}
