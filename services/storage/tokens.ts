import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS_TOKEN_KEY = 'bulkservice_access_token';
const REFRESH_TOKEN_KEY = 'bulkservice_refresh_token';

const memoryStorage: Record<string, string> = {};

async function readItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Fallback to memory storage
    }
    return memoryStorage[key] ?? null;
  }

  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return memoryStorage[key] ?? null;
  }
}

async function writeItem(key: string, value: string): Promise<void> {
  memoryStorage[key] = value;
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Ignore web storage restrictions
    }
    return;
  }

  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // Ignore secure store errors and keep in memory for current session
  }
}

async function removeItem(key: string): Promise<void> {
  delete memoryStorage[key];
  if (Platform.OS === 'web') {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore web storage restrictions
    }
    return;
  }

  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore errors on delete
  }
}

export const tokenStorage = {
  async getTokens(): Promise<{ accessToken: string | null; refreshToken: string | null }> {
    const [accessToken, refreshToken] = await Promise.all([
      readItem(ACCESS_TOKEN_KEY),
      readItem(REFRESH_TOKEN_KEY),
    ]);
    return { accessToken, refreshToken };
  },

  async setTokens(accessToken: string, refreshToken?: string | null): Promise<void> {
    await writeItem(ACCESS_TOKEN_KEY, accessToken);
    if (refreshToken !== undefined) {
      if (refreshToken) {
        await writeItem(REFRESH_TOKEN_KEY, refreshToken);
      } else {
        await removeItem(REFRESH_TOKEN_KEY);
      }
    }
  },

  async clearTokens(): Promise<void> {
    await Promise.all([
      removeItem(ACCESS_TOKEN_KEY),
      removeItem(REFRESH_TOKEN_KEY),
      // Clear legacy key name if present from earlier version
      removeItem('refreshToken'),
    ]);
  },
};
