import { View, SafeAreaView, Share, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';
import { useBatchDetailQuery } from '../../../services/api/hooks';

export default function JoinSuccessScreen() {
  const { batchId } = useLocalSearchParams<{ batchId?: string }>();
  const router = useRouter();
  const { data: batch } = useBatchDetailQuery(typeof batchId === 'string' ? batchId : null);

  const joinedCount = IS_MOCK_MODE ? 18 : batch?.joined_count ?? 1;
  const targetCount = IS_MOCK_MODE ? 20 : batch?.target_count ?? 20;
  const serviceName = IS_MOCK_MODE ? 'AC Service' : batch?.service_name ?? 'community service';
  const remaining = Math.max(0, targetCount - joinedCount);

  const handleShare = async () => {
    try {
      await Share.share({
        message: `I just joined the ${serviceName} batch! ${remaining > 0 ? `We only need ${remaining} more homes to get the bulk discount.` : 'Target reached!'} Join now!`,
      });
    } catch {
      // Ignore cancel
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingVertical: 32,
          width: '100%',
          maxWidth: 560,
          alignSelf: 'center',
        }}
      >
        <CircleCheck size={64} color="#35765A" className="mb-6" />

        <Text variant="h2" weight="bold" className="text-center mb-4">
          You&apos;re in
        </Text>

        <Text variant="body" className="text-center text-secondaryText mb-8">
          {joinedCount} homes have joined the {serviceName} batch.
        </Text>

        <View className="w-full bg-surface p-4 rounded-xl border border-border mb-12">
          <Text variant="body" weight="semibold" className="text-center mb-2">
            {joinedCount} / {targetCount}
          </Text>
          <Text variant="subtext" className="text-center">
            {remaining > 0
              ? `${remaining} more homes are needed to reach the target.`
              : 'Minimum target reached!'}
          </Text>
        </View>

        <View className="w-full space-y-4">
          <Button
            title="Invite Neighbour"
            onPress={handleShare}
            className="mb-4"
          />
          <Button
            title="Done"
            variant="secondary"
            onPress={() => router.replace('/(tabs)/home')}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
