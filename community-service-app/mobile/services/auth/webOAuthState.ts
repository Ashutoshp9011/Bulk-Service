import type { ApiUserRole } from '../api/types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const GOOGLE_OAUTH_PENDING_STORAGE_KEY = 'bulkservice_google_oauth_pending';

interface PendingOAuthPayload {
  state: string;
  role: ApiUserRole;
}

function isValidRole(value: unknown): value is ApiUserRole {
  return value === 'resident' || value === 'vendor';
}

export function extractGoogleAuthParamsFromUrl(url: string): {
  idToken: string | null;
  state: string | null;
} {
  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');
  const rawParams =
    hashIndex >= 0
      ? url.slice(hashIndex + 1)
      : queryIndex >= 0
      ? url.slice(queryIndex + 1)
      : '';
  if (!rawParams) {
    return { idToken: null, state: null };
  }
  const params = new URLSearchParams(rawParams);
  return {
    idToken: params.get('id_token'),
    state: params.get('state'),
  };
}

export function savePendingGoogleRole(
  storage: StorageLike | null | undefined,
  state: string,
  role: ApiUserRole
): void {
  if (!storage) return;
  try {
    const payload: PendingOAuthPayload = { state, role };
    storage.setItem(GOOGLE_OAUTH_PENDING_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage restrictions
  }
}

export function consumePendingGoogleRole(
  storage: StorageLike | null | undefined,
  returnedState: string | null,
  fallbackRole: ApiUserRole = 'resident'
): { role: ApiUserRole; stateValid: boolean } {
  if (!storage) {
    return { role: fallbackRole, stateValid: true };
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(GOOGLE_OAUTH_PENDING_STORAGE_KEY);
    storage.removeItem(GOOGLE_OAUTH_PENDING_STORAGE_KEY);
  } catch {
    return { role: fallbackRole, stateValid: true };
  }

  if (!raw) {
    return { role: fallbackRole, stateValid: true };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<PendingOAuthPayload>;
    const restoredRole = isValidRole(parsed.role) ? parsed.role : fallbackRole;
    if (parsed.state && returnedState !== parsed.state) {
      return { role: fallbackRole, stateValid: false };
    }
    return { role: restoredRole, stateValid: true };
  } catch {
    return { role: fallbackRole, stateValid: true };
  }
}
