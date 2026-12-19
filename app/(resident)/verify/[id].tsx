import { View, SafeAreaView, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ShieldAlert } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';

export default function ResidentVerifyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  if (!IS_MOCK_MODE) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Card className="w-full max-w-md items-center py-6">
          <Text variant="h3" weight="bold" className="mb-2 text-center">
            OTP Verification Unavailable
          </Text>
          <Text variant="body" className="text-secondaryText text-center mb-6">
            Booking OTP verification endpoints are not yet enabled on the backend API.
          </Text>
          <Button title="Back to Home" onPress={() => router.replace('/(tabs)/home')} />
        </Card>
      </SafeAreaView>
    );
  }

  const otp = '4281';

  return (
    <SafeAreaView className="flex-1 bg-brand">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingVertical: 24,
        }}
      >
        <View className="items-center mb-10 w-full max-w-md">
          <ShieldAlert size={48} color="#FFFFFF" className="mb-6 opacity-80" />

          <Text variant="h2" className="text-white text-center font-bold mb-4">
            Service Verification
          </Text>

          <Text variant="body" className="text-white/70 text-center mb-10">
            Share this secure pin with the vendor technician when they arrive to start the job.
          </Text>

          <View className="bg-surface px-10 py-6 rounded-2xl w-full items-center shadow-lg">
            <Text className="text-5xl font-black text-brand tracking-widest">
              {otp}
            </Text>
          </View>
        </View>
      </ScrollView>

      <View className="p-4 bg-brand pb-8">
        <View className="w-full max-w-4xl self-center">
          <Button
            title="Simulate: Vendor Completes Service"
            variant="secondary"
            onPress={() => router.push(`/(resident)/rate/${id}`)}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
