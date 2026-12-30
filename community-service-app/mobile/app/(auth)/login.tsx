import { View, SafeAreaView, ScrollView, TouchableOpacity, Platform } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { useAuthStore } from '../../stores/auth';
import { MOCK_USERS } from '../../services/mock/data';
import { getGoogleClientId, IS_MOCK_MODE } from '../../services/config';
import { authApi } from '../../services/api/endpoints';
import { getErrorMessage } from '../../services/api/client';
import type { ApiUserRole } from '../../services/api/types';
import { resolveAuthenticatedRoute } from '../index';

WebBrowser.maybeCompleteAuthSession();

function extractIdTokenFromUrl(url: string): string | null {
  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');
  const rawParams =
    hashIndex >= 0
      ? url.slice(hashIndex + 1)
      : queryIndex >= 0
      ? url.slice(queryIndex + 1)
      : '';
  if (!rawParams) return null;
  const params = new URLSearchParams(rawParams);
  return params.get('id_token');
}

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, signInWithSession } = useAuthStore();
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
    if (IS_MOCK_MODE || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const idToken = extractIdTokenFromUrl(window.location.href);
    if (!idToken) {
      return;
    }
    window.history.replaceState({}, document.title, window.location.pathname);
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (!cancelled) {
        await exchangeGoogleIdToken(idToken, 'resident');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [exchangeGoogleIdToken]);

  const handleGoogleLogin = async () => {
    setErrorMessage(null);

    if (IS_MOCK_MODE) {
      await signIn('mock_token', {
        id: 'mock-initial',
        email: 'test@example.com',
        name: 'Test User',
        role: null,
      });
      router.replace('/(auth)/role-selection');
      return;
    }

    const clientId = getGoogleClientId();
    if (!clientId || clientId.startsWith('your_google_')) {
      setErrorMessage(
        'Google OAuth Client ID is not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID in .env.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const redirectUri = Linking.createURL('/(auth)/login');
      const nonce = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth?` +
        new URLSearchParams({
          client_id: clientId,
          redirect_uri: redirectUri,
          response_type: 'id_token',
          scope: 'openid profile email',
          nonce,
          prompt: 'select_account',
        }).toString();

      const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);
      if (result.type !== 'success' || !result.url) {
        if (result.type !== 'cancel' && result.type !== 'dismiss') {
          setErrorMessage('Google sign-in did not complete.');
        }
        setIsSubmitting(false);
        return;
      }

      const idToken = extractIdTokenFromUrl(result.url);
      if (!idToken) {
        setErrorMessage('Google did not return an ID token. Check your OAuth redirect URI configuration.');
        setIsSubmitting(false);
        return;
      }

      await exchangeGoogleIdToken(idToken, selectedRole);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to start Google sign-in.'));
      setIsSubmitting(false);
    }
  };

  const handleMockLoginAs = async (type: 'resident' | 'coordinator' | 'vendor') => {
    await signIn('mock_token', MOCK_USERS[type]);
    if (type === 'vendor') {
      router.replace('/(vendor)/opportunities');
    } else {
      router.replace('/(tabs)/home');
    }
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
          {!IS_MOCK_MODE && (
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
          )}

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

          {IS_MOCK_MODE && (
            <View className="mt-8 border-t border-border pt-6">
              <Text variant="subtext" className="text-center mb-4 text-warning">
                Mock Mode Development Login
              </Text>
              <Button
                title="Login as Resident"
                variant="secondary"
                onPress={() => handleMockLoginAs('resident')}
                className="mb-3"
              />
              <Button
                title="Login as Coordinator"
                variant="secondary"
                onPress={() => handleMockLoginAs('coordinator')}
                className="mb-3"
              />
              <Button
                title="Login as Vendor"
                variant="secondary"
                onPress={() => handleMockLoginAs('vendor')}
              />
            </View>
          )}

          {!IS_MOCK_MODE && (
            <Text variant="caption" className="text-center text-secondaryText">
              By continuing, you agree to the Terms and Privacy Policy.
            </Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
