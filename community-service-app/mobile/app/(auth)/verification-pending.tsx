import { View, SafeAreaView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ShieldCheck } from 'lucide-react-native';
import { useAuthStore } from '../../stores/auth';
import { IS_MOCK_MODE } from '../../services/config';
import { getErrorMessage } from '../../services/api/client';

export default function VerificationPendingScreen() {
  const router = useRouter();
  const { refreshUser, signOut } = useAuthStore();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleRefresh = async () => {
    setStatusMessage(null);
    if (IS_MOCK_MODE) {
      router.replace('/(vendor)/opportunities');
      return;
    }

    setIsRefreshing(true);
    try {
      const updated = await refreshUser();
      if (updated?.isVerified) {
        router.replace('/(vendor)/opportunities');
      } else {
        setStatusMessage('Your account is still awaiting verification by an administrator.');
      }
    } catch (err) {
      setStatusMessage(getErrorMessage(err, 'Unable to check verification status.'));
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace('/(auth)/login');
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center px-6 w-full max-w-[560px] self-center">
        <View className="w-16 h-16 bg-blue-50 rounded-full items-center justify-center mb-6">
          <ShieldCheck size={32} color="#182B3A" />
        </View>

        <Text variant="h2" weight="bold" className="text-center mb-4">
          Verification Pending
        </Text>

        <Text variant="body" className="text-center text-secondaryText mb-8">
          Your vendor profile needs verification before you can quote for community opportunities.
        </Text>

        {statusMessage && (
          <View className="bg-surface border border-border rounded-xl px-4 py-3 mb-6 w-full">
            <Text variant="subtext" className="text-secondaryText text-center">
              {statusMessage}
            </Text>
          </View>
        )}

        <Button
          title="Refresh Status"
          variant="secondary"
          isLoading={isRefreshing}
          onPress={handleRefresh}
          className="w-full mb-3"
        />

        <Button
          title="Sign Out"
          variant="outline"
          onPress={handleSignOut}
          className="w-full"
        />
      </View>
    </SafeAreaView>
  );
}
