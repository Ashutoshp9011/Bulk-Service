import { apiRequest } from './client';
import type {
  ApiUserRole,
  BatchCreatePayload,
  BatchDTO,
  BatchJoinPayload,
  BatchParticipantDTO,
  BatchUpdatePayload,
  BookingCompletePayload,
  BookingConfirmPayload,
  BookingDTO,
  BookingOtpGenerateResponseDTO,
  BookingSavingsDTO,
  BookingSchedulePayload,
  QuoteCreatePayload,
  QuoteDTO,
  QuoteStatus,
  QuoteUpdatePayload,
  ReviewCreatePayload,
  ReviewDTO,
  SavingsSummaryDTO,
  ServiceSlotCreatePayload,
  ServiceSlotDTO,
  ServiceTemplateDTO,
  SocietyDTO,
  SocietyJoinPayload,
  SocietyMemberDTO,
  TokenResponseDTO,
  UserDTO,
  UserUpdatePayload,
  VendorQuotePageDTO,
  VendorReviewListDTO,
} from './types';

export const authApi = {
  googleLogin(idToken: string, role?: ApiUserRole) {
    return apiRequest<TokenResponseDTO>('/api/v1/auth/google', {
      method: 'POST',
      body: role ? { id_token: idToken, role } : { id_token: idToken },
      skipAuth: true,
    });
  },

  refresh(refreshToken: string) {
    return apiRequest<TokenResponseDTO>('/api/v1/auth/refresh', {
      method: 'POST',
      body: { refresh_token: refreshToken },
      skipAuth: true,
    });
  },

  logout(refreshToken: string) {
    return apiRequest<void>('/api/v1/auth/logout', {
      method: 'POST',
      body: { refresh_token: refreshToken },
      skipAuth: true,
    });
  },

  logoutAll() {
    return apiRequest<void>('/api/v1/auth/logout-all', {
      method: 'POST',
    });
  },

  getMe() {
    return apiRequest<UserDTO>('/api/v1/auth/me');
  },
};

export const usersApi = {
  getMe() {
    return apiRequest<UserDTO>('/api/v1/users/me');
  },

  updateMe(payload: UserUpdatePayload) {
    return apiRequest<UserDTO>('/api/v1/users/me', {
      method: 'PATCH',
      body: payload,
    });
  },

  selectRole(role: ApiUserRole) {
    return apiRequest<UserDTO>('/api/v1/users/me/role', {
      method: 'POST',
      body: { role },
    });
  },
};

export const societiesApi = {
  list(limit = 50) {
    return apiRequest<SocietyDTO[]>(`/api/v1/societies?limit=${limit}`, {
      skipAuth: true,
    });
  },

  search(query: string) {
    const encoded = encodeURIComponent(query.trim());
    return apiRequest<SocietyDTO[]>(`/api/v1/societies/search?q=${encoded}`, {
      skipAuth: true,
    });
  },

  getMyMemberships() {
    return apiRequest<SocietyMemberDTO[]>('/api/v1/societies/me');
  },

  getById(societyId: string) {
    return apiRequest<SocietyDTO>(`/api/v1/societies/${encodeURIComponent(societyId)}`, {
      skipAuth: true,
    });
  },

  join(societyId: string, payload: SocietyJoinPayload) {
    return apiRequest<SocietyMemberDTO>(
      `/api/v1/societies/${encodeURIComponent(societyId)}/join`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },
};

export const servicesApi = {
  list() {
    return apiRequest<ServiceTemplateDTO[]>('/api/v1/services', {
      skipAuth: true,
    });
  },

  getById(templateId: string) {
    return apiRequest<ServiceTemplateDTO>(
      `/api/v1/services/${encodeURIComponent(templateId)}`,
      { skipAuth: true }
    );
  },
};

export const batchesApi = {
  list(societyId?: string | null) {
    const query = societyId ? `?society_id=${encodeURIComponent(societyId)}` : '';
    return apiRequest<BatchDTO[]>(`/api/v1/batches${query}`);
  },

  create(payload: BatchCreatePayload) {
    return apiRequest<BatchDTO>('/api/v1/batches', {
      method: 'POST',
      body: payload,
    });
  },

  getById(batchId: string) {
    return apiRequest<BatchDTO>(`/api/v1/batches/${encodeURIComponent(batchId)}`);
  },

  join(batchId: string, payload: BatchJoinPayload) {
    return apiRequest<BatchParticipantDTO>(
      `/api/v1/batches/${encodeURIComponent(batchId)}/join`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  leave(batchId: string) {
    return apiRequest<BatchDTO>(
      `/api/v1/batches/${encodeURIComponent(batchId)}/join`,
      {
        method: 'DELETE',
      }
    );
  },

  openBidding(batchId: string) {
    return apiRequest<BatchDTO>(
      `/api/v1/batches/${encodeURIComponent(batchId)}/open-bidding`,
      {
        method: 'POST',
      }
    );
  },

  update(batchId: string, payload: BatchUpdatePayload) {
    return apiRequest<BatchDTO>(
      `/api/v1/batches/${encodeURIComponent(batchId)}`,
      {
        method: 'PATCH',
        body: payload,
      }
    );
  },

  cancel(batchId: string, reason?: string) {
    return apiRequest<BatchDTO>(
      `/api/v1/batches/${encodeURIComponent(batchId)}/cancel`,
      {
        method: 'POST',
        body: reason ? { reason } : undefined,
      }
    );
  },

  getParticipants(batchId: string) {
    return apiRequest<BatchParticipantDTO[]>(
      `/api/v1/batches/${encodeURIComponent(batchId)}/participants`
    );
  },
};

export const quotesApi = {
  submit(payload: QuoteCreatePayload) {
    return apiRequest<QuoteDTO>('/api/v1/quotes', {
      method: 'POST',
      body: payload,
    });
  },

  getMine(params?: { skip?: number; limit?: number; status?: QuoteStatus }) {
    const search = new URLSearchParams();
    if (params?.skip !== undefined) search.set('skip', String(params.skip));
    if (params?.limit !== undefined) search.set('limit', String(params.limit));
    if (params?.status) search.set('status', params.status);
    const qs = search.toString();
    return apiRequest<VendorQuotePageDTO>(`/api/v1/quotes/me${qs ? `?${qs}` : ''}`);
  },

  getByBatch(batchId: string) {
    return apiRequest<QuoteDTO[]>(
      `/api/v1/quotes/batch/${encodeURIComponent(batchId)}`
    );
  },

  update(quoteId: string, payload: QuoteUpdatePayload) {
    return apiRequest<QuoteDTO>(`/api/v1/quotes/${encodeURIComponent(quoteId)}`, {
      method: 'PATCH',
      body: payload,
    });
  },

  revise(quoteId: string, message: string) {
    return apiRequest<QuoteDTO>(
      `/api/v1/quotes/${encodeURIComponent(quoteId)}/revise`,
      {
        method: 'POST',
        body: { message },
      }
    );
  },

  accept(quoteId: string) {
    return apiRequest<QuoteDTO>(
      `/api/v1/quotes/${encodeURIComponent(quoteId)}/accept`,
      {
        method: 'POST',
      }
    );
  },
};

export const slotsApi = {
  create(payload: ServiceSlotCreatePayload) {
    return apiRequest<ServiceSlotDTO>('/api/v1/slots', {
      method: 'POST',
      body: payload,
    });
  },

  listByBatch(batchId: string) {
    return apiRequest<ServiceSlotDTO[]>(
      `/api/v1/slots?batch_id=${encodeURIComponent(batchId)}`
    );
  },
};

export const bookingsApi = {
  list() {
    return apiRequest<BookingDTO[]>('/api/v1/bookings');
  },

  getById(bookingId: string) {
    return apiRequest<BookingDTO>(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}`
    );
  },

  confirm(payload: BookingConfirmPayload) {
    return apiRequest<BookingDTO>('/api/v1/bookings', {
      method: 'POST',
      body: payload,
    });
  },

  schedule(bookingId: string, payload: BookingSchedulePayload) {
    return apiRequest<BookingDTO>(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}/schedule`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  start(bookingId: string) {
    return apiRequest<BookingDTO>(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}/start`,
      {
        method: 'POST',
      }
    );
  },

  generateCompletionOtp(bookingId: string) {
    return apiRequest<BookingOtpGenerateResponseDTO>(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}/completion-otp`,
      {
        method: 'POST',
      }
    );
  },

  completeWithOtp(bookingId: string, payload: BookingCompletePayload) {
    return apiRequest<BookingDTO>(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}/complete`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  getSavings(bookingId: string) {
    return apiRequest<BookingSavingsDTO>(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}/savings`
    );
  },

  submitRating(bookingId: string, payload: ReviewCreatePayload) {
    return apiRequest<ReviewDTO>(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}/rating`,
      {
        method: 'POST',
        body: payload,
      }
    );
  },

  getRating(bookingId: string) {
    return apiRequest<ReviewDTO>(
      `/api/v1/bookings/${encodeURIComponent(bookingId)}/rating`
    );
  },
};

export const reviewsApi = {
  listByVendor(vendorId: string, params?: { skip?: number; limit?: number }) {
    const search = new URLSearchParams();
    if (params?.skip !== undefined) search.set('skip', String(params.skip));
    if (params?.limit !== undefined) search.set('limit', String(params.limit));
    const qs = search.toString();
    return apiRequest<VendorReviewListDTO>(
      `/api/v1/reviews/vendor/${encodeURIComponent(vendorId)}${qs ? `?${qs}` : ''}`
    );
  },
};

export const savingsApi = {
  getMine() {
    return apiRequest<SavingsSummaryDTO>('/api/v1/savings/me');
  },

  getSociety() {
    return apiRequest<SavingsSummaryDTO>('/api/v1/savings/society');
  },
};
