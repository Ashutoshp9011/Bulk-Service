import { create } from 'zustand';
import { IS_MOCK_MODE } from '../services/config';
import { configureApiAuth } from '../services/api/client';
import { authApi, usersApi } from '../services/api/endpoints';
import { queryClient } from '../services/api/queryClient';
import type { TokenResponseDTO, UserDTO } from '../services/api/types';
import { tokenStorage } from '../services/storage/tokens';

export type UserRole = 'resident' | 'vendor' | null;

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  roleSelected?: boolean;
  picture?: string | null;
  societyId?: string | null;
  unitNumber?: string | null;
  residenceDetails?: { block: string; flat: string };
  phone?: string | null;
  businessName?: string | null;
  city?: string | null;
  teamSize?: number | null;
  serviceCategories?: string[];
  servicePincodes?: string[];
  isVerified?: boolean;
  isCoordinator?: boolean;
  rating?: number;
  jobsCompleted?: number;
}

export function parseUnitNumber(unitNumber?: string | null): { block: string; flat: string } | undefined {
  if (!unitNumber) return undefined;
  const trimmed = unitNumber.trim();
  if (!trimmed) return undefined;
  const parts = trimmed.split(/[-·,]/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { block: parts[0], flat: parts.slice(1).join('-') };
  }
  return { block: '', flat: trimmed };
}

export function mapUserDtoToUser(dto: UserDTO): User {
  return {
    id: dto._id,
    email: dto.email,
    name: dto.name,
    role: dto.role,
    roleSelected: dto.role_selected,
    picture: dto.picture ?? null,
    societyId: dto.society_id ?? null,
    unitNumber: dto.unit_number ?? null,
    residenceDetails: parseUnitNumber(dto.unit_number),
    phone: dto.phone ?? null,
    businessName: dto.business_name ?? null,
    city: dto.city ?? null,
    teamSize: dto.team_size ?? null,
    serviceCategories: dto.service_categories ?? [],
    servicePincodes: dto.service_pincodes ?? [],
    isVerified: dto.is_verified,
    isCoordinator: dto.is_coordinator,
    rating: dto.rating ?? 0,
    jobsCompleted: dto.jobs_completed ?? 0,
  };
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  hydrateSession: () => Promise<void>;
  signInWithSession: (session: TokenResponseDTO) => Promise<void>;
  signIn: (token: string, user: User, refreshToken?: string | null) => Promise<void>;
  selectRole: (role: 'resident' | 'vendor') => Promise<User>;
  refreshUser: () => Promise<User | null>;
  signOut: () => Promise<void>;
  setLoading: (status: boolean) => void;
  updateUser: (data: Partial<User>) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  refreshToken: null,
  isLoading: true,
  isAuthenticated: false,

  hydrateSession: async () => {
    set({ isLoading: true });
    try {
      const { accessToken, refreshToken } = await tokenStorage.getTokens();

      if (!accessToken && !refreshToken) {
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
          isLoading: false,
        });
        return;
      }

      if (IS_MOCK_MODE && accessToken === 'mock_token') {
        set({ isLoading: false });
        return;
      }

      set({ accessToken, refreshToken });
      const meDto = await authApi.getMe();
      const latestTokens = await tokenStorage.getTokens();
      set({
        user: mapUserDtoToUser(meDto),
        accessToken: latestTokens.accessToken ?? accessToken,
        refreshToken: latestTokens.refreshToken ?? refreshToken,
        isAuthenticated: true,
        isLoading: false,
      });
    } catch {
      await tokenStorage.clearTokens();
      queryClient.clear();
      set({
        user: null,
        accessToken: null,
        refreshToken: null,
        isAuthenticated: false,
        isLoading: false,
      });
    }
  },

  signInWithSession: async (session: TokenResponseDTO) => {
    await tokenStorage.setTokens(session.access_token, session.refresh_token);
    queryClient.clear();
    set({
      user: mapUserDtoToUser(session.user),
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      isAuthenticated: true,
      isLoading: false,
    });
  },

  signIn: async (token: string, user: User, refreshToken: string | null = null) => {
    if (!IS_MOCK_MODE || token !== 'mock_token') {
      await tokenStorage.setTokens(token, refreshToken);
    }
    queryClient.clear();
    set({
      user,
      accessToken: token,
      refreshToken,
      isAuthenticated: true,
      isLoading: false,
    });
  },

  selectRole: async (role: 'resident' | 'vendor') => {
    const dto = await usersApi.selectRole(role);
    const mapped = mapUserDtoToUser(dto);
    set({ user: mapped, isAuthenticated: true });
    return mapped;
  },

  refreshUser: async () => {
    const { accessToken } = get();
    if (IS_MOCK_MODE && accessToken === 'mock_token') {
      return get().user;
    }
    const dto = await usersApi.getMe();
    const mapped = mapUserDtoToUser(dto);
    set({ user: mapped, isAuthenticated: true });
    return mapped;
  },

  signOut: async () => {
    const currentRefresh =
      get().refreshToken || (await tokenStorage.getTokens()).refreshToken;
    if (currentRefresh && !IS_MOCK_MODE) {
      try {
        await authApi.logout(currentRefresh);
      } catch {
        // Best-effort revocation; local session still clears
      }
    }
    await tokenStorage.clearTokens();
    queryClient.clear();
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      isLoading: false,
    });
  },

  setLoading: (status: boolean) => {
    set({ isLoading: status });
  },

  updateUser: (data: Partial<User>) => {
    const currentUser = get().user;
    if (currentUser) {
      set({ user: { ...currentUser, ...data } });
    }
  },
}));

configureApiAuth({
  getAccessToken: () => useAuthStore.getState().accessToken,
  getRefreshToken: () => useAuthStore.getState().refreshToken,
  onTokensRefreshed: (session) => {
    useAuthStore.setState({
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      user: mapUserDtoToUser(session.user),
      isAuthenticated: true,
    });
  },
  onSessionExpired: async () => {
    queryClient.clear();
    useAuthStore.setState({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      isLoading: false,
    });
  },
});
