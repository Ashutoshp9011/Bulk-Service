import { Platform } from 'react-native';

function getDefaultBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:8000';
  }
  return 'http://localhost:8000';
}

export const API_BASE_URL = getDefaultBaseUrl();
export const IS_MOCK_MODE = process.env.EXPO_PUBLIC_USE_MOCK_DATA === 'true';

export const GOOGLE_CLIENT_IDS = {
  web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || '',
  android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?.trim() || '',
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || '',
};

const PLACEHOLDER_CLIENT_ID_PATTERN =
  /^(your_google_|mock_|placeholder|example)/i;

export function isConfiguredGoogleClientId(clientId?: string | null): boolean {
  const trimmed = (clientId ?? '').trim();
  return Boolean(trimmed) && !PLACEHOLDER_CLIENT_ID_PATTERN.test(trimmed);
}

export function getGoogleWebClientId(): string {
  return GOOGLE_CLIENT_IDS.web;
}

export function getGoogleClientId(): string {
  if (Platform.OS === 'android') {
    return GOOGLE_CLIENT_IDS.android || GOOGLE_CLIENT_IDS.web;
  }
  if (Platform.OS === 'ios') {
    return GOOGLE_CLIENT_IDS.ios || GOOGLE_CLIENT_IDS.web;
  }
  return GOOGLE_CLIENT_IDS.web;
}
