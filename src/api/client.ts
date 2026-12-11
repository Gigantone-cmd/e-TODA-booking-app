import { signOut } from 'firebase/auth';
import { auth } from '../lib/firebase';
import type {
  AuthSession,
  Driver,
  DriverAvailability,
  DriverQueueItem,
  DriverReviewView,
  EnrichedBooking,
  InAppNotification,
  PaymentMethod,
  PaymentStatus,
  SosAlertView,
  SosEmergencyType,
  UserRecordView,
  UserRole,
} from '../types/etoda';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  inMemoryToken = token;
}

export class ApiClientError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;
  verificationRequired?: boolean;
  email?: string;

  constructor(
    status: number,
    message: string,
    fieldErrors?: Record<string, string>,
    extras?: { verificationRequired?: boolean; email?: string },
  ) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.verificationRequired = extras?.verificationRequired;
    this.email = extras?.email;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (inMemoryToken && !headers.Authorization) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  const response = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiClientError(
      response.status,
      data.error || 'Request failed.',
      data.fieldErrors,
      {
        verificationRequired: Boolean(data.verificationRequired),
        email: typeof data.email === 'string' ? data.email : undefined,
      },
    );
  }
  return data as T;
}

export const api = {
  async me(): Promise<AuthSession> {
    return request<AuthSession>('/api/auth/me');
  },

  async updateProfile(payload: {
    fullName?: string;
    profilePictureUrl?: string | null;
    studentNumber?: string;
    pickupAddress?: string;
    licenseNumber?: string;
    dispatcherCode?: string;
    assignedTerminal?: string;
    contactNumber?: string;
  }): Promise<AuthSession> {
    return request<AuthSession>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteOwnAccount(confirmation: string): Promise<void> {
    await request<{ deleted: boolean }>('/api/auth/me', {
      method: 'DELETE',
      body: JSON.stringify({ confirmation }),
    });
    setAuthToken(null);
    await signOut(auth).catch(() => undefined);
  },

  async login(payload: { email: string; password: string }): Promise<AuthSession> {
    const res = await request<AuthSession>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setAuthToken(res.token);
    return res;
  },

  async validateRegistration(payload: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    studentNumber?: string;
    pickupAddress?: string;
    licenseNumber?: string;
    dispatcherCode?: string;
    assignedTerminal?: string;
    contactNumber?: string;
  }): Promise<void> {
    await request<{ valid: boolean }>('/api/auth/register/validate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async register(
    payload: {
      fullName: string;
      email: string;
      password: string;
      role: UserRole;
      studentNumber?: string;
      pickupAddress?: string;
      licenseNumber?: string;
      dispatcherCode?: string;
      assignedTerminal?: string;
      contactNumber?: string;
    },
    firebaseIdToken: string,
  ): Promise<AuthSession> {
    const res = await request<AuthSession>('/api/auth/register', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${firebaseIdToken}`,
      },
      body: JSON.stringify({ ...payload, firebaseIdToken }),
    });
    if (res.token && res.loginAllowed !== false) {
      setAuthToken(res.token);
    }
    return res;
  },

  async verifyFirebaseEmail(firebaseIdToken: string): Promise<AuthSession> {
    const res = await request<AuthSession>('/api/auth/email/verify-firebase', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${firebaseIdToken}`,
      },
      body: JSON.stringify({ firebaseIdToken }),
    });
    if (res.token) setAuthToken(res.token);
    return res;
  },

  async sendEmailOtp(
    email: string,
  ): Promise<{ challengeId: string; expiresAt: string; email: string }> {
    return request<{ challengeId: string; expiresAt: string; email: string }>(
      '/api/auth/email/send-otp',
      {
        method: 'POST',
        body: JSON.stringify({ email }),
      },
    );
  },

  async verifyEmailOtp(payload: {
    email: string;
    code: string;
    challengeId?: string;
  }): Promise<AuthSession> {
    const res = await request<AuthSession>('/api/auth/email/verify-otp', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (res.token) setAuthToken(res.token);
    return res;
  },

  async loginWithGoogle(idToken: string, role?: UserRole): Promise<AuthSession> {
    const res = await request<AuthSession>('/api/auth/google', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ role }),
    });
    if (res.token) setAuthToken(res.token);
    return res;
  },

  async loginWithFirebasePhone(
    idToken: string,
    payload?: { role?: UserRole; fullName?: string },
  ): Promise<AuthSession> {
    const res = await request<AuthSession>('/api/auth/phone-login', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        role: payload?.role,
        fullName: payload?.fullName,
      }),
    });
    if (res.token) setAuthToken(res.token);
    return res;
  },

  async verifyFirebasePhone(firebaseIdToken: string): Promise<AuthSession> {
    return request<AuthSession>('/api/auth/phone/verify-firebase', {
      method: 'POST',
      body: JSON.stringify({ firebaseIdToken }),
    });
  },

  async logout(): Promise<void> {
    try {
      await request('/api/auth/logout', { method: 'POST' });
    } finally {
      setAuthToken(null);
      await signOut(auth).catch(() => undefined);
    }
  },

  async listBookings(): Promise<EnrichedBooking[]> {
    const res = await request<{ bookings: EnrichedBooking[] }>('/api/bookings');
    return res.bookings;
  },

  async submitBooking(payload: {
    pickupPoint: string;
    destination: string;
    scheduledAt: string;
    contactNumber: string;
    notes?: string;
    fareAmount?: number;
    paymentMethod?: PaymentMethod;
    paymentReference?: string;
    markPaidNow?: boolean;
  }): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.booking;
  },

  async recordPayment(
    bookingId: number,
    payload: {
      fareAmount?: number;
      paymentMethod?: PaymentMethod;
      paymentStatus?: PaymentStatus;
      paymentReference?: string;
    },
  ): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/bookings/${bookingId}/payment`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return res.booking;
  },

  async cancelBooking(bookingId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/bookings/${bookingId}/cancel`,
      { method: 'POST' },
    );
    return res.booking;
  },

  async archiveBooking(bookingId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/bookings/${bookingId}/archive`,
      { method: 'POST' },
    );
    return res.booking;
  },

  async unarchiveBooking(bookingId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/bookings/${bookingId}/unarchive`,
      { method: 'POST' },
    );
    return res.booking;
  },

  async archiveClosedBookings(): Promise<number> {
    const res = await request<{ archivedCount: number }>(
      '/api/bookings/archive-closed',
      { method: 'POST' },
    );
    return res.archivedCount;
  },

  async deleteBooking(bookingId: number): Promise<void> {
    await request<{ deleted: boolean }>(`/api/bookings/${bookingId}`, {
      method: 'DELETE',
    });
  },

  async submitDriverReview(
    bookingId: number,
    payload: { rating: number; comment: string },
  ): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/bookings/${bookingId}/review`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
    return res.booking;
  },

  async confirmArrived(bookingId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/bookings/${bookingId}/confirm-arrived`,
      { method: 'POST' },
    );
    return res.booking;
  },

  async reportDropoffIssue(bookingId: number, note: string): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/bookings/${bookingId}/dropoff-issue`,
      {
        method: 'POST',
        body: JSON.stringify({ note }),
      },
    );
    return res.booking;
  },

  async listPublicDriverRatings(): Promise<DriverQueueItem[]> {
    const res = await request<{ drivers: DriverQueueItem[] }>(
      '/api/bookings/drivers/ratings',
    );
    return res.drivers;
  },

  async markDriverArrived(bookingId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/driver/bookings/${bookingId}/arrived`,
      { method: 'POST' },
    );
    return res.booking;
  },

  async startTrip(bookingId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/driver/bookings/${bookingId}/start`,
      { method: 'POST' },
    );
    return res.booking;
  },

  async completeTrip(bookingId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/driver/bookings/${bookingId}/complete`,
      { method: 'POST' },
    );
    return res.booking;
  },

  async markDriverTripCompleted(bookingId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/driver/bookings/${bookingId}/mark-completed`,
      { method: 'POST' },
    );
    return res.booking;
  },

  async reportTripSpeed(bookingId: number, speedKmh: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/driver/bookings/${bookingId}/speed`,
      {
        method: 'POST',
        body: JSON.stringify({ speedKmh }),
      },
    );
    return res.booking;
  },

  async setMyDriverAvailability(availability: DriverAvailability): Promise<DriverQueueItem> {
    const res = await request<{ driver: DriverQueueItem }>('/api/driver/availability', {
      method: 'PATCH',
      body: JSON.stringify({ availability }),
    });
    return res.driver;
  },

  async getMyDriverReviews(): Promise<{
    averageRating: number | null;
    reviewCount: number;
    reviews: DriverReviewView[];
  }> {
    return request<{
      averageRating: number | null;
      reviewCount: number;
      reviews: DriverReviewView[];
    }>('/api/driver/reviews');
  },

  async listDispatchDrivers(): Promise<DriverQueueItem[]> {
    const res = await request<{ drivers: DriverQueueItem[] }>('/api/dispatch/drivers');
    return res.drivers;
  },

  async setDispatchDriverAvailability(
    driverId: number,
    availability: DriverAvailability,
  ): Promise<DriverQueueItem> {
    const res = await request<{ driver: DriverQueueItem }>(
      `/api/dispatch/drivers/${driverId}/availability`,
      {
        method: 'PATCH',
        body: JSON.stringify({ availability }),
      },
    );
    return res.driver;
  },

  async assignDriver(bookingId: number, driverId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/dispatch/bookings/${bookingId}/assign`,
      {
        method: 'POST',
        body: JSON.stringify({ driverId }),
      },
    );
    return res.booking;
  },

  async rejectBooking(bookingId: number, reason?: string): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/dispatch/bookings/${bookingId}/reject`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    );
    return res.booking;
  },

  async cancelAssignment(bookingId: number, reason?: string): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/dispatch/bookings/${bookingId}/cancel-assignment`,
      {
        method: 'POST',
        body: JSON.stringify({ reason }),
      },
    );
    return res.booking;
  },

  async markDispatchBookingCompleted(bookingId: number): Promise<EnrichedBooking> {
    const res = await request<{ booking: EnrichedBooking }>(
      `/api/dispatch/bookings/${bookingId}/complete`,
      { method: 'POST' },
    );
    return res.booking;
  },

  async listUsers(): Promise<UserRecordView[]> {
    const res = await request<{ users: UserRecordView[] }>('/api/dispatch/users');
    return res.users;
  },

  async createUser(payload: {
    fullName: string;
    email: string;
    password?: string;
    role: UserRole;
    studentNumber?: string;
    pickupAddress?: string;
    licenseNumber?: string;
    availability?: DriverAvailability;
    dispatcherCode?: string;
    assignedTerminal?: string;
    contactNumber?: string;
  }): Promise<UserRecordView> {
    const res = await request<{ user: UserRecordView }>('/api/dispatch/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.user;
  },

  async updateUser(
    userId: number,
    payload: {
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
    const res = await request<{ user: UserRecordView }>(`/api/dispatch/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.user;
  },

  async deleteUser(userId: number): Promise<void> {
    await request<{ deleted: boolean }>(`/api/dispatch/users/${userId}`, {
      method: 'DELETE',
    });
  },

  async deleteDriver(driverId: number): Promise<void> {
    await request<{ deleted: boolean }>(`/api/dispatch/drivers/${driverId}`, {
      method: 'DELETE',
    });
  },

  async deleteDriverReview(reviewId: number): Promise<void> {
    await request<{ deleted: boolean }>(`/api/dispatch/reviews/${reviewId}`, {
      method: 'DELETE',
    });
  },

  async listNotifications(): Promise<InAppNotification[]> {
    const res = await request<{ notifications: InAppNotification[] }>('/api/notifications');
    return res.notifications;
  },

  async markNotificationRead(id: number): Promise<InAppNotification> {
    const res = await request<{ notification: InAppNotification }>(
      `/api/notifications/${id}/read`,
      { method: 'POST' },
    );
    return res.notification;
  },

  async markAllNotificationsRead(): Promise<number> {
    const res = await request<{ updatedCount: number }>('/api/notifications/read-all', {
      method: 'POST',
    });
    return res.updatedCount;
  },

  async listSosAlerts(): Promise<SosAlertView[]> {
    const res = await request<{ alerts: SosAlertView[] }>('/api/sos');
    return res.alerts;
  },

  async triggerSosAlert(payload: {
    emergencyType: SosEmergencyType;
    locationLabel: string;
    bookingId?: number | null;
    latitude?: string | null;
    longitude?: string | null;
    details?: string;
  }): Promise<SosAlertView> {
    const res = await request<{ alert: SosAlertView }>('/api/sos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.alert;
  },

  async acknowledgeSosAlert(alertId: number): Promise<SosAlertView> {
    const res = await request<{ alert: SosAlertView }>(
      `/api/sos/${alertId}/acknowledge`,
      { method: 'POST' },
    );
    return res.alert;
  },

  async resolveSosAlert(alertId: number, resolutionNote?: string): Promise<SosAlertView> {
    const res = await request<{ alert: SosAlertView }>(`/api/sos/${alertId}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ resolutionNote }),
    });
    return res.alert;
  },
};

export type { Driver };
