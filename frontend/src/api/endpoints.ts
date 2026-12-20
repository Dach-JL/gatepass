import type { BookingStatus, PaginatedResponse, Role, UserStatus } from '@gatepass/shared';
import { apiRequest } from './client';

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  phone: string | null;
  emailVerifiedAt: string | null;
  status: UserStatus;
  roles: Role[];
  createdAt?: string;
}

export interface AuthSessionResponse {
  accessToken: string;
  refreshToken: string;
  user: UserProfile;
}

export interface PublicEventSummary {
  id: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  venueName: string;
  address: string;
  city: string;
  country: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: string;
  capacity: number;
  posterUrl: string | null;
  cancellationPolicy: string | null;
  organizer: { id: string; displayName: string };
}

export interface PublicTicketType {
  id: string;
  name: string;
  description: string | null;
  priceMinor: number;
  currency: string;
  salesStartAt: string | null;
  salesEndAt: string | null;
  status: string;
  availableQuantity: number;
}

export interface PublicEventDetail extends PublicEventSummary {
  ticketTypes: PublicTicketType[];
}

export interface CreateBookingResponse {
  bookingId: string;
  bookingReference: string;
  status: BookingStatus;
  currency: string;
  subtotalMinor: number;
  feesMinor: number;
  totalMinor: number;
  expiresAt: string | null;
  confirmedAt: string | null;
}

export interface ManualProofMetadata {
  submittedBy: string;
  submittedAt: string;
  transactionReference: string | null;
  note: string | null;
  proofImageUrl: string;
}

export interface PaymentMetadata {
  instructions?: string;
  checkoutUrl?: string;
  paymentAccount?: {
    channel: string;
    accountName: string;
    accountNumber: string;
  };
  manualProof?: ManualProofMetadata;
  manualReconciliation?: {
    confirmedBy: string;
    evidenceReference: string;
    reason: string;
    verifiedAt: string;
  };
  manualRejection?: {
    rejectedBy: string;
    reason: string;
    rejectedAt: string;
  };
}

export interface PaymentIntentResponse {
  id: string;
  bookingId: string;
  provider: string;
  providerReference: string | null;
  amountMinor: number;
  currency: string;
  status: string;
  verifiedAt?: string | null;
  createdAt?: string;
  metadataJson?: PaymentMetadata | null;
}

export interface BookingDetail {
  id: string;
  bookingReference: string;
  status: BookingStatus;
  currency: string;
  subtotalMinor: number;
  feesMinor: number;
  totalMinor: number;
  expiresAt: string | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancelReason?: string | null;
  createdAt: string;
  event: {
    id: string;
    title: string;
    startsAt: string;
    venueName: string;
    city: string;
    status: string;
    paymentChannel?: string | null;
    paymentAccountName?: string | null;
    paymentAccountNumber?: string | null;
  };
  items: Array<{
    id: string;
    ticketTypeId: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
    ticketType?: { id: string; name: string; currency: string };
  }>;
  payments?: PaymentIntentResponse[];
}

export interface AttendeeTicketSummary {
  id: string;
  publicReference: string;
  status: string;
  issuedAt: string;
  checkedInAt: string | null;
  cancelledAt: string | null;
  event: {
    id: string;
    title: string;
    venueName: string;
    address?: string;
    city: string;
    startsAt: string;
    endsAt: string;
    timezone: string;
    status: string;
  };
  ticketType: {
    id: string;
    name: string;
    priceMinor: number;
    currency: string;
  };
}

export interface AttendeeTicketDetail extends AttendeeTicketSummary {
  qrCredential: string | null;
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export const authApi = {
  register: (payload: {
    email: string;
    password: string;
    displayName: string;
    phone?: string;
    registerAsOrganizer?: boolean;
  }) =>
    apiRequest<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    apiRequest<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  refresh: (refreshToken: string) =>
    apiRequest<AuthSessionResponse>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),

  logout: (refreshToken: string) =>
    apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }),

  forgotPassword: (email: string) =>
    apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
};

export const usersApi = {
  getMe: (token: string) => apiRequest<UserProfile>('/users/me', {}, token),
  updateMe: (token: string, payload: { displayName?: string; phone?: string }) =>
    apiRequest<UserProfile>(
      '/users/me',
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    ),
};

export const eventsApi = {
  listPublic: (params: { search?: string; category?: string; city?: string; page?: number }) => {
    const qs = new URLSearchParams();
    if (params.search?.trim()) qs.set('search', params.search.trim());
    if (params.category && params.category !== 'All') qs.set('category', params.category);
    if (params.city?.trim()) qs.set('city', params.city.trim());
    if (params.page) qs.set('page', String(params.page));
    const query = qs.toString();
    return apiRequest<PaginatedResponse<PublicEventSummary>>(`/events${query ? `?${query}` : ''}`);
  },
  getPublicDetail: (eventId: string) => apiRequest<PublicEventDetail>(`/events/${eventId}`),
};

export const bookingsApi = {
  create: (
    token: string,
    payload: { eventId: string; items: Array<{ ticketTypeId: string; quantity: number }> },
    idempotencyKey: string,
  ) =>
    apiRequest<CreateBookingResponse>(
      '/bookings',
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(payload),
      },
      token,
    ),
  getById: (token: string, bookingId: string) =>
    apiRequest<BookingDetail>(`/bookings/${bookingId}`, {}, token),
  listMine: (token: string) =>
    apiRequest<PaginatedResponse<BookingDetail>>('/users/me/bookings', {}, token),
  cancel: (token: string, bookingId: string, reason?: string) =>
    apiRequest<BookingDetail>(
      `/bookings/${bookingId}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      token,
    ),
};

export const paymentsApi = {
  initiate: (token: string, bookingId: string, idempotencyKey: string) =>
    apiRequest<PaymentIntentResponse>(
      `/bookings/${bookingId}/payment-intents`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': idempotencyKey },
      },
      token,
    ),
  submitProof: (
    token: string,
    paymentId: string,
    payload: {
      proofImageUrl: string;
      transactionReference?: string;
      note?: string;
    },
  ) =>
    apiRequest<PaymentIntentResponse>(
      `/payments/${paymentId}/proof`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),
};

export const ticketsApi = {
  listMine: (token: string) =>
    apiRequest<AttendeeTicketSummary[]>('/users/me/tickets', {}, token),
  getDetail: (token: string, ticketId: string) =>
    apiRequest<AttendeeTicketDetail>(`/tickets/${ticketId}`, {}, token),
};

export const notificationsApi = {
  listMine: (token: string) =>
    apiRequest<PaginatedResponse<NotificationItem>>('/users/me/notifications', {}, token),
  markRead: (token: string, id: string) =>
    apiRequest<NotificationItem>(`/users/me/notifications/${id}/read`, { method: 'PATCH' }, token),
};

export interface OrganizerEventItem {
  id: string;
  title: string;
  slug: string;
  category: string;
  venueName: string;
  city: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: string;
  capacity: number;
  paymentChannel?: string | null;
  paymentAccountName?: string | null;
  paymentAccountNumber?: string | null;
  _count: {
    ticketTypes: number;
    bookings: number;
    tickets: number;
    checkIns: number;
  };
}

export interface EventStaffAssignment {
  id: string;
  eventId: string;
  userId: string;
  assignedAt: string;
  user: {
    id: string;
    email: string;
    displayName: string;
    status?: string;
  };
}

export interface EventAnalyticsResponse {
  event: {
    id: string;
    title: string;
    status: string;
    capacity: number;
  };
  inventory: {
    totalAllocated: number;
    totalReserved: number;
    totalSold: number;
    totalRemaining: number;
  };
  sales: {
    confirmedRevenueMinor: number;
    bookingsByStatus: Record<string, number>;
  };
  attendance: {
    totalCheckIns: number;
    ticketsByStatus: Record<string, number>;
    attendanceRatePercent: number;
  };
  ticketTypes: Array<{
    id: string;
    name: string;
    status: string;
    currency: string;
    priceMinor: number;
    quantityTotal: number;
    quantityReserved: number;
    quantitySold: number;
    quantityRemaining: number;
    grossSoldMinor: number;
  }>;
}

export interface StaffAssignedEvent {
  id: string;
  title: string;
  venueName: string;
  city: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: string;
  capacity: number;
  assignedAt: string;
  _count: {
    tickets: number;
    checkIns: number;
  };
}

export interface CheckInValidationResponse {
  result: string;
  checkInId: string;
  checkedInAt: string;
  ticket: {
    id: string;
    publicReference: string;
    ticketTypeName: string;
  };
}

export interface CheckInHistoryItem {
  id: string;
  checkedInAt: string;
  result: string;
  deviceReference: string | null;
  ticket: {
    id: string;
    publicReference: string;
    ticketType: { name: string };
  };
  staff: {
    id: string;
    displayName: string;
  };
}

export interface OrganizerEventPayment extends PaymentIntentResponse {
  booking: {
    id: string;
    bookingReference: string;
    status: BookingStatus;
    totalMinor: number;
    currency: string;
    expiresAt: string | null;
    createdAt: string;
    attendee: {
      id: string;
      displayName: string;
      email: string;
      phone: string | null;
    };
  };
}

export const organizerApi = {
  listMyEvents: (token: string) =>
    apiRequest<PaginatedResponse<OrganizerEventItem>>('/organizer/events', {}, token),

  createDraft: (
    token: string,
    payload: {
      title: string;
      description: string;
      category: string;
      venueName: string;
      address: string;
      city: string;
      country: string;
      startsAt: string;
      endsAt: string;
      timezone: string;
      capacity: number;
      posterUrl?: string;
      cancellationPolicy?: string;
      paymentChannel?: string;
      paymentAccountName?: string;
      paymentAccountNumber?: string;
    },
  ) =>
    apiRequest<OrganizerEventItem>(
      '/organizer/events',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  updateEvent: (
    token: string,
    eventId: string,
    payload: {
      paymentChannel?: string;
      paymentAccountName?: string;
      paymentAccountNumber?: string;
      cancellationPolicy?: string;
    },
  ) =>
    apiRequest<OrganizerEventItem>(
      `/organizer/events/${eventId}`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    ),

  publishEvent: (token: string, eventId: string) =>
    apiRequest<OrganizerEventItem>(
      `/organizer/events/${eventId}/publish`,
      { method: 'POST' },
      token,
    ),

  cancelEvent: (token: string, eventId: string, reason: string) =>
    apiRequest<OrganizerEventItem>(
      `/organizer/events/${eventId}/cancel`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      token,
    ),

  createTicketType: (
    token: string,
    eventId: string,
    payload: {
      name: string;
      description?: string;
      priceMinor: number;
      currency: string;
      quantityTotal: number;
    },
  ) =>
    apiRequest<unknown>(
      `/organizer/events/${eventId}/ticket-types`,
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    ),

  listStaff: (token: string, eventId: string) =>
    apiRequest<EventStaffAssignment[]>(`/organizer/events/${eventId}/staff`, {}, token),

  assignStaff: (token: string, eventId: string, email: string) =>
    apiRequest<EventStaffAssignment>(
      `/organizer/events/${eventId}/staff`,
      { method: 'POST', body: JSON.stringify({ email }) },
      token,
    ),

  revokeStaff: (token: string, eventId: string, userId: string) =>
    apiRequest<{ revoked: boolean }>(
      `/organizer/events/${eventId}/staff/${userId}`,
      { method: 'DELETE' },
      token,
    ),

  getAnalytics: (token: string, eventId: string) =>
    apiRequest<EventAnalyticsResponse>(`/organizer/events/${eventId}/analytics`, {}, token),

  listEventPayments: (token: string, eventId: string) =>
    apiRequest<OrganizerEventPayment[]>(`/organizer/events/${eventId}/payments`, {}, token),

  manualConfirmPayment: (
    token: string,
    paymentId: string,
    evidenceReference: string,
    reason: string,
  ) =>
    apiRequest<{ bookingId: string; status: string; issuedTicketCount: number }>(
      `/organizer/payments/${paymentId}/manual-confirm`,
      { method: 'POST', body: JSON.stringify({ evidenceReference, reason }) },
      token,
    ),

  manualRejectPayment: (token: string, paymentId: string, reason: string) =>
    apiRequest<{ paymentId: string; bookingId: string; status: string; reason: string }>(
      `/organizer/payments/${paymentId}/manual-reject`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      token,
    ),
};

export const staffApi = {
  listAssignedEvents: (token: string) =>
    apiRequest<StaffAssignedEvent[]>('/staff/events', {}, token),

  validateCheckIn: (
    token: string,
    eventId: string,
    credential: string,
    deviceReference?: string,
  ) =>
    apiRequest<CheckInValidationResponse>(
      `/staff/events/${eventId}/check-ins/validate`,
      {
        method: 'POST',
        body: JSON.stringify({ credential, deviceReference }),
      },
      token,
    ),

  listCheckIns: (token: string, eventId: string) =>
    apiRequest<PaginatedResponse<CheckInHistoryItem>>(
      `/staff/events/${eventId}/check-ins`,
      {},
      token,
    ),
};
