import { View, SafeAreaView, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useRouter } from 'expo-router';
import { MOCK_VENDOR_OPPORTUNITIES } from '../../services/mock/data';
import { IS_MOCK_MODE } from '../../services/config';
import { useBatchesQuery, useSocietiesQuery } from '../../services/api/hooks';
import { getErrorMessage } from '../../services/api/client';
import { formatRelativeTimeRemaining } from '../../utils/format';

export default function VendorOpportunitiesScreen() {
  const router = useRouter();
  const {
    data: remoteBatches,
    isLoading,
    isError,
    error,
    refetch,
  } = useBatchesQuery();
  const { data: societies } = useSocietiesQuery();

  const societyById = new Map((societies ?? []).map((s) => [s._id, s]));

  const opportunities = IS_MOCK_MODE
    ? MOCK_VENDOR_OPPORTUNITIES
    : (remoteBatches ?? [])
        .filter((b) => b.status === 'COLLECTING' || b.status === 'BIDDING')
        .map((b) => {
          const soc = societyById.get(b.society_id);
          return {
            id: b._id,
            service: b.service_name.toUpperCase(),
            society: soc?.name || 'Community Society',
            location: [soc?.area, soc?.city].filter(Boolean).join(', ') || 'Local Area',
            pincode: soc?.pincode || soc?.pin_code || '',
            homes: b.joined_count,
            units: `${b.total_units} units`,
            closingIn: formatRelativeTimeRemaining(b.join_deadline),
          };
        });

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-4 sm:px-6 pt-6 pb-4 border-b border-border bg-surface">
        <View className="w-full max-w-[960px] self-center">
          <Text variant="h2" weight="bold">Opportunities</Text>
        </View>
      </View>

      {!IS_MOCK_MODE && isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      ) : !IS_MOCK_MODE && isError ? (
        <View className="p-4 w-full max-w-[960px] self-center">
          <Card className="items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Unable to load vendor opportunities.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </Card>
        </View>
      ) : (
        <FlatList
          data={opportunities}
          keyExtractor={(item) => item.id}
          refreshing={!IS_MOCK_MODE && isLoading}
          onRefresh={() => {
            if (!IS_MOCK_MODE) void refetch();
          }}
          contentContainerStyle={{ padding: 16, width: '100%', maxWidth: 960, alignSelf: 'center' }}
          renderItem={({ item }) => (
            <TouchableOpacity activeOpacity={0.8} onPress={() => router.push(`/(vendor)/opportunity/${item.id}`)}>
              <Card className="mb-4">
                <Text variant="caption" weight="bold" className="text-secondaryText tracking-widest mb-3">
                  {item.service}
                </Text>

                <Text variant="h3" weight="bold" className="mb-1">{item.society}</Text>
                <Text variant="subtext" className="mb-4">
                  {[item.location, item.pincode].filter(Boolean).join(' • ')}
                </Text>

                <View className="flex-row flex-wrap justify-between gap-2 mb-4 pb-4 border-b border-border">
                  <View>
                    <Text variant="h3" weight="bold">{item.homes}</Text>
                    <Text variant="caption" className="text-secondaryText">homes</Text>
                  </View>
                  <View>
                    <Text variant="h3" weight="bold">{item.units}</Text>
                  </View>
                  <View>
                    <Text variant="h3" weight="bold" className="text-brand">Closes in {item.closingIn}</Text>
                  </View>
                </View>

                <Text variant="body" weight="semibold" className="text-brand text-center">View Opportunity</Text>
              </Card>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View className="items-center mt-12">
              <Text variant="subtext" className="text-secondaryText">
                No open opportunities available right now.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
