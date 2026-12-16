import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export type UserRole = 'resident' | 'vendor' | null;

interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  societyId?: string; // Set when resident joins a society
  residenceDetails?: { block: string; flat: string };
  isVerified?: boolean; // Vendor verified status
  isCoordinator?: boolean;
}

interface AuthState {
  user: User | null;
  accessToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signIn: (token: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
  setLoading: (status: boolean) => void;
  updateUser: (data: Partial<User>) => void;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  isLoading: true,
  isAuthenticated: false,

  signIn: async (token: string, user: User) => {
    // Note: refresh token should be stored in SecureStore securely. 
    // Handled in the api layer usually, but we can set simple state here
    set({ user, accessToken: token, isAuthenticated: true });
  },

  signOut: async () => {
    if (Platform.OS !== 'web') {
      try {
        await SecureStore.deleteItemAsync('refreshToken');
      } catch (e) {
        // ignore errors
      }
    }
    set({ user: null, accessToken: null, isAuthenticated: false });
  },

  setLoading: (status: boolean) => {
    set({ isLoading: status });
  },

  updateUser: (data: Partial<User>) => {
    const currentUser = get().user;
    if (currentUser) {
      set({ user: { ...currentUser, ...data } });
    }
  }
}));
