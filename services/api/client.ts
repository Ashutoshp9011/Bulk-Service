import { API_BASE_URL } from '../config';
import { tokenStorage } from '../storage/tokens';
import type { TokenResponseDTO } from './types';

export class ApiError extends Error {
  status: number;
  detail: string;
  isNetworkError: boolean;
  isTimeout: boolean;

  constructor(
    message: string,
    options?: {
      status?: number;
      detail?: string;
      isNetworkError?: boolean;
      isTimeout?: boolean;
    }
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = options?.status ?? 0;
    this.detail = options?.detail ?? message;
    this.isNetworkError = options?.isNetworkError ?? false;
    this.isTimeout = options?.isTimeout ?? false;
  }
}

export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) {
    return error.detail || error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

interface AuthSessionCallbacks {
  getAccessToken: () => string | null;
  getRefreshToken: () => string | null;
  onTokensRefreshed: (session: TokenResponseDTO) => Promise<void> | void;
  onSessionExpired: () => Promise<void> | void;
}

let authCallbacks: AuthSessionCallbacks = {
  getAccessToken: () => null,
  getRefreshToken: () => null,
  onTokensRefreshed: async () => {},
  onSessionExpired: async () => {},
};

export function configureApiAuth(callbacks: AuthSessionCallbacks): void {
  authCallbacks = callbacks;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  skipAuth?: boolean;
  _retried?: boolean;
}

const DEFAULT_TIMEOUT_MS = 15000;
let activeRefreshPromise: Promise<string | null> | null = null;

async function parseErrorDetail(response: Response): Promise<string> {
  try {
    const text = await response.text();
    if (!text) return `Request failed (${response.status})`;
    const parsed = JSON.parse(text);
    if (typeof parsed?.detail === 'string') return parsed.detail;
    if (Array.isArray(parsed?.detail) && parsed.detail[0]?.msg) {
      return parsed.detail[0].msg;
    }
    return text;
  } catch {
    return `Request failed (${response.status})`;
  }
}

async function performRefresh(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    try {
      const stored = await tokenStorage.getTokens();
      const refreshToken = authCallbacks.getRefreshToken() || stored.refreshToken;
      if (!refreshToken) {
        return null;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
      let response: Response;
      try {
        response = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }

      if (!response.ok) {
        return null;
      }

      const session = (await response.json()) as TokenResponseDTO;
      await tokenStorage.setTokens(session.access_token, session.refresh_token);
      await authCallbacks.onTokensRefreshed(session);
      return session.access_token;
    } catch {
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    headers = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
    skipAuth = false,
    _retried = false,
  } = options;

  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };

  if (body !== undefined && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const accessToken =
      authCallbacks.getAccessToken() || (await tokenStorage.getTokens()).accessToken;
    if (accessToken) {
      requestHeaders.Authorization = `Bearer ${accessToken}`;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError('Request timed out. Please check your connection and try again.', {
        isTimeout: true,
        isNetworkError: true,
      });
    }
    throw new ApiError('Network error. Unable to reach the server.', {
      isNetworkError: true,
    });
  } finally {
    clearTimeout(timer);
  }

  if (
    response.status === 401 &&
    !skipAuth &&
    !_retried &&
    !path.includes('/auth/refresh') &&
    !path.includes('/auth/google')
  ) {
    const nextAccessToken = await performRefresh();
    if (nextAccessToken) {
      return apiRequest<T>(path, {
        ...options,
        _retried: true,
        headers: {
          ...headers,
          Authorization: `Bearer ${nextAccessToken}`,
        },
      });
    }

    await tokenStorage.clearTokens();
    await authCallbacks.onSessionExpired();
    throw new ApiError('Your session has expired. Please sign in again.', {
      status: 401,
      detail: 'Your session has expired. Please sign in again.',
    });
  }

  if (!response.ok) {
    const detail = await parseErrorDetail(response);
    throw new ApiError(detail, { status: response.status, detail });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  if (!text) {
    return undefined as T;
  }
  return JSON.parse(text) as T;
}
