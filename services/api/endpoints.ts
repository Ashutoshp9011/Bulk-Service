import { apiRequest } from './client';
import type {
  ApiUserRole,
  BatchCreatePayload,
  BatchDTO,
  BatchJoinPayload,
  BatchParticipantDTO,
  BatchUpdatePayload,
  QuoteCreatePayload,
  QuoteDTO,
  QuoteStatus,
  QuoteUpdatePayload,
  ServiceTemplateDTO,
  SocietyDTO,
  SocietyJoinPayload,
  SocietyMemberDTO,
  TokenResponseDTO,
  UserDTO,
  UserUpdatePayload,
  VendorQuotePageDTO,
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
