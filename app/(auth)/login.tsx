import { View, SafeAreaView, ScrollView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../stores/auth';
import { MOCK_USERS } from '../../services/mock/data';

export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuthStore();
  const isMockMode = process.env.EXPO_PUBLIC_USE_MOCK_DATA === 'true';

  const handleGoogleLogin = async () => {
    if (isMockMode) {
      // In mock mode, we use the role-selection screen to decide which mock user to become.
      // So we just log in with an empty role to hit the role selection.
      await signIn('mock_token', {
        id: 'mock-initial',
        email: 'test@example.com',
        name: 'Test User',
        role: null
      });
      router.replace('/(auth)/role-selection');
      return;
    }

    // Real Google Login logic would go here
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
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32, width: '100%', maxWidth: 560, alignSelf: 'center' }}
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
          <Button 
            title="Continue with Google" 
            onPress={handleGoogleLogin} 
            className="mb-6"
          />
          
          {isMockMode && (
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

          {!isMockMode && (
            <Text variant="caption" className="text-center text-secondaryText">
              By continuing, you agree to the Terms and Privacy Policy.
            </Text>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
