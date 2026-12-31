import { View, SafeAreaView, ScrollView, TouchableOpacity, Platform } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import {
  GoogleSignin,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { useAuthStore } from '../../stores/auth';
import {
  GOOGLE_CLIENT_IDS,
  getGoogleWebClientId,
  isConfiguredGoogleClientId,
} from '../../services/config';
import {
  consumePendingGoogleRole,
  extractGoogleAuthParamsFromUrl,
  savePendingGoogleRole,
  type StorageLike,
} from '../../services/auth/webOAuthState';
import { authApi } from '../../services/api/endpoints';
import { getErrorMessage } from '../../services/api/client';
import type { ApiUserRole } from '../../services/api/types';
import { resolveAuthenticatedRoute } from '../index';

WebBrowser.maybeCompleteAuthSession();

function getWebSessionStorage(): StorageLike | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return null;
  }
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

export default function LoginScreen() {
  const router = useRouter();
  const { signInWithSession } = useAuthStore();
  const [selectedRole, setSelectedRole] = useState<ApiUserRole>('resident');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const exchangeGoogleIdToken = useCallback(async (idToken: string, role: ApiUserRole) => {
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const session = await authApi.googleLogin(idToken, role);
      await signInWithSession(session);
      const nextUser = useAuthStore.getState().user;
      router.replace(resolveAuthenticatedRoute(nextUser));
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Google authentication failed.'));
    } finally {
      setIsSubmitting(false);
    }
  }, [router, signInWithSession]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const { idToken, state } = extractGoogleAuthParamsFromUrl(window.location.href);
    if (!idToken) {
      return;
    }
    const { role: restoredRole, stateValid } = consumePendingGoogleRole(
      getWebSessionStorage(),
      state,
      'resident'
    );
    window.history.replaceState({}, document.title, window.location.pathname);
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (cancelled) {
        return;
      }
      if (!stateValid) {
        setErrorMessage('Google sign-in state mismatch. Please try again.');
        return;
      }
      setSelectedRole(restoredRole);
      await exchangeGoogleIdToken(idToken, restoredRole);
    })();
    return () => {
      cancelled = true;
    };
  }, [exchangeGoogleIdToken]);

  const handleNativeGoogleLogin = async () => {
    const webClientId = getGoogleWebClientId();
    if (!isConfiguredGoogleClientId(webClientId)) {
      setErrorMessage(
        'Google Web OAuth Client ID is not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in mobile/.env.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      GoogleSignin.configure({
        webClientId,
        ...(isConfiguredGoogleClientId(GOOGLE_CLIENT_IDS.ios)
          ? { iosClientId: GOOGLE_CLIENT_IDS.ios }
          : {}),
      });
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();
      if (!isSuccessResponse(response)) {
        setIsSubmitting(false);
        return;
      }

      const idToken = response.data.idToken;
      if (!idToken) {
        setErrorMessage(
          'Google did not return an ID token. Check EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID, your Android package name, and SHA-1 in Google Cloud Console.'
        );
        setIsSubmitting(false);
        return;
      }

      await exchangeGoogleIdToken(idToken, selectedRole);
    } catch (err) {
      if (isErrorWithCode(err)) {
        if (err.code === statusCodes.SIGN_IN_CANCELLED) {
          setIsSubmitting(false);
          return;
        }
        if (err.code === statusCodes.IN_PROGRESS) {
          setErrorMessage('Google sign-in is already in progress.');
          setIsSubmitting(false);
          return;
        }
        if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          setErrorMessage('Google Play Services is not available or needs updating on this device.');
          setIsSubmitting(false);
          return;
        }
      }
      setErrorMessage(getErrorMessage(err, 'Unable to complete native Google sign-in.'));
      setIsSubmitting(false);
    }
  };

  const handleWebGoogleLogin = async () => {
    const webClientId = getGoogleWebClientId();
    if (!isConfiguredGoogleClientId(webClientId)) {
      setErrorMessage(
        'Google OAuth Client ID is not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in mobile/.env.'
      );
      return;
    }

    setIsSubmitting(true);
    const storage = getWebSessionStorage();
    try {
      const redirectUri = Linking.createURL('/login');
      const nonce = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const oauthState = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      savePendingGoogleRole(storage, oauthState, selectedRole);

      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth?` +
        new URLSearchParams({
          client_id: webClientId,
          redirect_uri: redirectUri,
          response_type: 'id_token',
          scope: 'openid profile email',
          nonce,
          state: oauthState,
          prompt: 'select_account',
        }).toString();

      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
      if (result.type !== 'success' || !result.url) {
        consumePendingGoogleRole(storage, oauthState, selectedRole);
        if (result.type !== 'cancel' && result.type !== 'dismiss') {
          setErrorMessage('Google sign-in did not complete.');
        }
        setIsSubmitting(false);
        return;
      }

      const { idToken, state } = extractGoogleAuthParamsFromUrl(result.url);
      const { role: resolvedRole, stateValid } = consumePendingGoogleRole(
        storage,
        state,
        selectedRole
      );
      if (!stateValid) {
        setErrorMessage('Google sign-in state mismatch. Please try again.');
        setIsSubmitting(false);
        return;
      }
      if (!idToken) {
        setErrorMessage('Google did not return an ID token. Check your OAuth redirect URI configuration.');
        setIsSubmitting(false);
        return;
      }

      await exchangeGoogleIdToken(idToken, resolvedRole);
    } catch (err) {
      consumePendingGoogleRole(storage, null, selectedRole);
      setErrorMessage(getErrorMessage(err, 'Unable to start Google sign-in.'));
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setErrorMessage(null);
    if (Platform.OS === 'web') {
      await handleWebGoogleLogin();
      return;
    }
    await handleNativeGoogleLogin();
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingVertical: 32,
          width: '100%',
          maxWidth: 560,
          alignSelf: 'center',
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View className="items-center mb-12">
          <View className="w-16 h-16 bg-brand rounded-2xl mb-6 items-center justify-center">
            <Text variant="h2" className="text-white font-bold">C</Text>
          </View>

          <Text variant="h1" weight="bold" className="text-center mb-4 leading-tight">
            Save more when your{'\n'}community books together.
          </Text>

          <Text variant="body" className="text-center text-secondaryText">
            Join your society and access bulk service deals negotiated for your community.
          </Text>
        </View>

        <View className="w-full">
          <View className="flex-row bg-[#E9E9E6] rounded-xl p-1 mb-4">
            {(['resident', 'vendor'] as const).map((role) => (
              <TouchableOpacity
                key={role}
                activeOpacity={0.8}
                disabled={isSubmitting}
                onPress={() => setSelectedRole(role)}
                className={`flex-1 py-2.5 items-center rounded-lg ${
                  selectedRole === role ? 'bg-surface shadow-sm' : ''
                }`}
              >
                <Text
                  variant="subtext"
                  className={
                    selectedRole === role
                      ? 'font-semibold text-primaryText'
                      : 'font-medium text-secondaryText'
                  }
                >
                  {role === 'resident' ? 'Resident' : 'Service Provider'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {errorMessage && (
            <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
              <Text variant="subtext" className="text-error text-center">
                {errorMessage}
              </Text>
            </View>
          )}

          <Button
            title="Continue with Google"
            onPress={handleGoogleLogin}
            isLoading={isSubmitting}
            className="mb-6"
          />

          <Text variant="caption" className="text-center text-secondaryText">
            By continuing, you agree to the Terms and Privacy Policy.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
