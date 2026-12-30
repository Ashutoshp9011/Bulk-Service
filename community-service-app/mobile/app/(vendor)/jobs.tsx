import { View, SafeAreaView, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusPill } from '../../components/ui/StatusPill';
import { useRouter } from 'expo-router';
import { MapPin, CalendarDays } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../services/config';
import { useAuthStore } from '../../stores/auth';
import { useBatchesQuery, useSocietiesQuery } from '../../services/api/hooks';
import { getErrorMessage } from '../../services/api/client';

export default function VendorJobsScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const { data: remoteBatches, isLoading, isError, error, refetch } = useBatchesQuery();
  const { data: societies } = useSocietiesQuery();
  const societyMap = new Map((societies ?? []).map((s) => [s._id, s.name]));

  const jobs = IS_MOCK_MODE
    ? [
        {
          id: 'job-1',
          service: 'AC Service',
          society: 'Green Valley Residency',
          units: '27 Units',
          status: 'Started',
          date: 'Today, 22 Sep',
        },
        {
          id: 'job-2',
          service: 'Pest Control',
          society: 'Purva Riviera',
          units: '14 Units',
          status: 'Scheduled',
          date: 'Thu, 26 Sep',
        },
      ]
    : (remoteBatches ?? [])
        .filter((b) => b.selected_vendor_id && b.selected_vendor_id === user?.id)
        .map((b) => ({
          id: b._id,
          service: b.service_name,
          society: societyMap.get(b.society_id) || 'Community Society',
          units: `${b.total_units} Units`,
          status:
            b.status === 'COMPLETED'
              ? 'Completed'
              : b.status === 'IN_PROGRESS'
              ? 'In Progress'
              : b.status === 'SCHEDULING'
              ? 'Scheduling'
              : 'Awarded',
          date: b.service_window,
        }));

  return (
    <SafeAreaView className="flex-1 bg-background relative">
      <View className="px-4 sm:px-6 pt-6 pb-4 mt-2 border-b border-border bg-surface">
        <View className="w-full max-w-[960px] self-center">
          <Text variant="h2" className="font-bold">Active Jobs</Text>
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
              {getErrorMessage(error, 'Unable to load assigned jobs.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </Card>
        </View>
      ) : (
        <FlatList
          data={jobs}
          keyExtractor={(item) => item.id}
          refreshing={!IS_MOCK_MODE && isLoading}
          onRefresh={() => {
            if (!IS_MOCK_MODE) void refetch();
          }}
          contentContainerStyle={{ padding: 16, paddingBottom: 24, width: '100%', maxWidth: 960, alignSelf: 'center' }}
          renderItem={({ item }) => (
            <TouchableOpacity activeOpacity={0.8} onPress={() => router.push(`/(vendor)/job/${item.id}`)}>
              <Card className="mb-4">
                <View className="flex-row justify-between items-start mb-2">
                  <Text variant="h3" className="font-semibold flex-1 mr-2">{item.service}</Text>
                  <StatusPill
                    status={item.status}
                    variant={
                      item.status === 'Completed'
                        ? 'success'
                        : item.status === 'Started' ||
                          item.status === 'Awarded' ||
                          item.status === 'In Progress' ||
                          item.status === 'Scheduling'
                        ? 'brand'
                        : 'default'
                    }
                  />
                </View>

                <View className="flex-row items-center mb-1 mt-1">
                  <MapPin size={14} color="#727272" className="mr-2" />
                  <Text variant="body" className="text-secondaryText font-medium">{item.society}</Text>
                </View>

                <View className="flex-row justify-between items-end mt-4 pt-3 border-t border-border">
                  <View className="flex-row items-center">
                    <CalendarDays size={14} color="#182B3A" className="mr-2" />
                    <Text variant="subtext" className="font-semibold">{item.date}</Text>
                  </View>
                  <Text variant="body" className="font-bold">{item.units}</Text>
                </View>
              </Card>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View className="items-center mt-12">
              <Text variant="subtext" className="text-secondaryText">No active jobs right now.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
