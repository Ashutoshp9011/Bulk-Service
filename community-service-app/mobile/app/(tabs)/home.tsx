import { View, SafeAreaView, ScrollView, ActivityIndicator } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { TrendingDown } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../stores/auth';
import { IS_MOCK_MODE } from '../../services/config';
import { MOCK_BATCHES, MOCK_COMMUNITY_SAVINGS, MOCK_SOCIETIES } from '../../services/mock/data';
import { useBatchesQuery, useSocietyDetailQuery, useSocietySavingsQuery } from '../../services/api/hooks';
import { getErrorMessage } from '../../services/api/client';
import { formatInrFromPaise } from '../../utils/format';

export default function ResidentHomeScreen() {
  const router = useRouter();
  const { user } = useAuthStore();

  const { data: society } = useSocietyDetailQuery(user?.societyId);
  const { data: societySavings } = useSocietySavingsQuery();
  const {
    data: remoteBatches,
    isLoading,
    isError,
    error,
    refetch,
  } = useBatchesQuery(user?.societyId);

  const societyName = IS_MOCK_MODE
    ? MOCK_SOCIETIES.find((s) => s.id === user?.societyId)?.name || 'Green Valley Residency'
    : society?.name || 'Your Society';

  const activeBatch = IS_MOCK_MODE
    ? {
        id: MOCK_BATCHES[0].id,
        serviceName: MOCK_BATCHES[0].serviceName,
        joinedCount: MOCK_BATCHES[0].joinedCount,
        targetCount: MOCK_BATCHES[0].targetCount,
        expectedRateRange: MOCK_BATCHES[0].expectedRateRange,
        typicalIndividualPrice: MOCK_BATCHES[0].typicalIndividualPrice,
      }
    : remoteBatches && remoteBatches.length > 0
    ? {
        id: remoteBatches[0]._id,
        serviceName: remoteBatches[0].service_name.toUpperCase(),
        joinedCount: remoteBatches[0].joined_count,
        targetCount: remoteBatches[0].target_count,
        expectedRateRange: remoteBatches[0].expected_rate_range,
        typicalIndividualPrice: remoteBatches[0].typical_individual_price,
      }
    : null;

  const progressPercentage = activeBatch
    ? Math.min(100, Math.round((activeBatch.joinedCount / Math.max(1, activeBatch.targetCount)) * 100))
    : 0;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-4 sm:px-6 pt-6"
        contentContainerStyle={{ paddingBottom: 40, width: '100%', maxWidth: 960, alignSelf: 'center' }}
      >
        <Text variant="subtext" className="mb-1">{societyName}</Text>
        <Text variant="h2" weight="bold" className="mb-6">Hello, {user?.name || 'Resident'}</Text>

        {!IS_MOCK_MODE && isLoading ? (
          <Card className="mb-4 items-center py-10">
            <ActivityIndicator size="large" color="#182B3A" />
            <Text variant="subtext" className="mt-3 text-secondaryText">
              Loading community batches...
            </Text>
          </Card>
        ) : !IS_MOCK_MODE && isError ? (
          <Card className="mb-4 items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Failed to load community batches.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </Card>
        ) : activeBatch ? (
          <Card className="mb-4">
            <Text variant="caption" weight="bold" className="text-secondaryText tracking-widest mb-4">
              {activeBatch.serviceName}
            </Text>

            <View className="mb-4">
              <Text variant="h3" weight="bold" className="mb-2">
                {activeBatch.joinedCount} of {activeBatch.targetCount} homes joined
              </Text>

              <View className="h-2 bg-gray-100 rounded-full w-full mb-2 overflow-hidden">
                <View
                  className="h-full bg-positive rounded-full"
                  style={{ width: `${progressPercentage}%` }}
                />
              </View>
              <Text variant="caption" className="text-secondaryText">
                {Math.max(0, activeBatch.targetCount - activeBatch.joinedCount)} more homes needed to reach the target
              </Text>
            </View>

            <View className="flex-row flex-wrap justify-between gap-2 mb-2">
              <Text variant="subtext">Expected community rate:</Text>
              <Text variant="body" weight="semibold" className="text-positive">{activeBatch.expectedRateRange}</Text>
            </View>
            <View className="flex-row flex-wrap justify-between gap-2 mb-6">
              <Text variant="subtext">Typical individual price:</Text>
              <Text variant="body" className="text-secondaryText line-through">{activeBatch.typicalIndividualPrice}</Text>
            </View>

            <Button
              title="View Batch"
              onPress={() => router.push(`/(resident)/batch/${activeBatch.id}`)}
            />
          </Card>
        ) : (
          <Card className="mb-4 items-center py-8">
            <Text variant="h3" weight="semibold" className="mb-2">No active batches yet</Text>
            <Text variant="subtext" className="text-center text-secondaryText mb-4">
              {user?.isCoordinator
                ? 'Create the first bulk service batch for your society.'
                : 'Check back soon or ask your society coordinator to start a batch.'}
            </Text>
            {user?.isCoordinator && (
              <Button
                title="Create Batch"
                onPress={() => router.push('/(resident)/create-batch/1')}
              />
            )}
          </Card>
        )}

        <Button
          title="Browse Batches"
          variant="secondary"
          onPress={() => router.push('/(tabs)/batches')}
          className="mb-8"
        />

        <Card elevated={false} className="bg-brand border-0 rounded-3xl p-6">
          <View className="w-12 h-12 bg-white/10 rounded-full items-center justify-center mb-4">
            <TrendingDown size={24} color="#FFFFFF" />
          </View>
          <Text variant="h2" weight="bold" className="text-white mb-2 leading-tight">
            {IS_MOCK_MODE
              ? `${societyName} saved ₹${MOCK_COMMUNITY_SAVINGS.savings.toLocaleString()} together`
              : societySavings && societySavings.completed_bookings_count > 0
              ? societySavings.savings_available && societySavings.total_savings_paise !== null
                ? `${societyName} saved ${formatInrFromPaise(societySavings.total_savings_paise)} together`
                : `${societyName} · ${societySavings.completed_bookings_count} completed bookings`
              : `${societyName} · ${remoteBatches?.length ?? 0} active batches`}
          </Text>
          <Text variant="subtext" className="text-gray-300">
            {IS_MOCK_MODE
              ? 'Across completed community services.'
              : societySavings && societySavings.completed_bookings_count > 0
              ? societySavings.savings_available
                ? `Across ${societySavings.counted_bookings_count} verified completed booking${
                    societySavings.counted_bookings_count === 1 ? '' : 's'
                  }.`
                : 'Savings unavailable because completed bookings lacked a reliable individual reference price.'
              : 'Book services together to unlock group vendor pricing.'}
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
