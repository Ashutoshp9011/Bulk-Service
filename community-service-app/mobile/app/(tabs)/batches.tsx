import { View, SafeAreaView, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusPill } from '../../components/ui/StatusPill';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../stores/auth';
import { Plus } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../services/config';
import { MOCK_BATCHES } from '../../services/mock/data';
import { useBatchesQuery } from '../../services/api/hooks';
import { getErrorMessage } from '../../services/api/client';
import { formatDateTimeLabel } from '../../utils/format';

export default function BatchesScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState('Active');
  const tabs = ['Active', 'Upcoming', 'Completed'];

  const {
    data: remoteBatches,
    isLoading,
    isError,
    error,
    refetch,
  } = useBatchesQuery(user?.societyId);

  const batches = IS_MOCK_MODE
    ? MOCK_BATCHES.map((b) => ({
        id: b.id,
        service: b.serviceName,
        status: b.status === 'COLLECTING' ? 'Collecting demand' : 'Vendor selected',
        count: `${b.joinedCount} / ${b.targetCount} homes`,
        date: b.status === 'COLLECTING' ? `Closes ${b.joinDeadline}` : `Service on ${b.serviceWindow}`,
        tab: b.status === 'COLLECTING' ? 'Active' : 'Upcoming',
      }))
    : (remoteBatches ?? []).map((b) => {
        const isCollecting = b.status === 'COLLECTING' || b.status === 'BIDDING';
        const isCompleted = b.status === 'COMPLETED';
        const statusLabel =
          b.status === 'COLLECTING'
            ? 'Collecting demand'
            : b.status === 'BIDDING'
            ? 'Bidding open'
            : b.status === 'VENDOR_SELECTED'
            ? 'Vendor selected'
            : b.status === 'SCHEDULING'
            ? 'Scheduling'
            : b.status === 'IN_PROGRESS'
            ? 'In progress'
            : b.status === 'COMPLETED'
            ? 'Completed'
            : 'Cancelled';

        return {
          id: b._id,
          service: b.service_name,
          status: statusLabel,
          count: `${b.joined_count} / ${b.target_count} homes`,
          date: isCollecting
            ? `Closes ${formatDateTimeLabel(b.join_deadline)}`
            : `Service window ${b.service_window}`,
          tab: isCompleted ? 'Completed' : isCollecting ? 'Active' : 'Upcoming',
        };
      });

  const filteredBatches = batches.filter((b) => b.tab === activeTab);

  return (
    <SafeAreaView className="flex-1 bg-background relative">
      <View className="px-4 sm:px-6 pt-6 pb-2 mt-2 w-full max-w-[960px] self-center">
        <Text variant="h2" className="mb-4 font-bold">Community Batches</Text>

        <View className="flex-row bg-[#E9E9E6] rounded-lg p-1 mb-6">
          {tabs.map((tab) => (
            <TouchableOpacity
              key={tab}
              activeOpacity={0.8}
              onPress={() => setActiveTab(tab)}
              className={`flex-1 py-2 items-center rounded-md ${activeTab === tab ? 'bg-surface shadow-sm' : ''}`}
            >
              <Text variant="subtext" className={activeTab === tab ? 'font-semibold text-primaryText' : 'font-medium'}>
                {tab}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {!IS_MOCK_MODE && isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      ) : !IS_MOCK_MODE && isError ? (
        <View className="px-4 w-full max-w-[960px] self-center">
          <Card className="items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Unable to load batches.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </Card>
        </View>
      ) : (
        <FlatList
          data={filteredBatches}
          keyExtractor={(item) => item.id}
          refreshing={!IS_MOCK_MODE && isLoading}
          onRefresh={() => {
            if (!IS_MOCK_MODE) void refetch();
          }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingBottom: 100,
            width: '100%',
            maxWidth: 960,
            alignSelf: 'center',
          }}
          renderItem={({ item }) => (
            <TouchableOpacity activeOpacity={0.8} onPress={() => router.push(`/(resident)/batch/${item.id}`)}>
              <Card className="mb-4">
                <View className="flex-row justify-between items-start mb-2">
                  <Text variant="h3" className="font-semibold flex-1 mr-2">{item.service}</Text>
                  <StatusPill
                    status={item.status}
                    variant={item.status === 'Vendor selected' ? 'success' : 'default'}
                  />
                </View>
                <Text variant="body" className="mb-1 text-secondaryText">{item.count}</Text>
                <Text variant="subtext" className="text-secondaryText font-medium">{item.date}</Text>
              </Card>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View className="items-center mt-12">
              <Text variant="subtext" className="text-secondaryText">
                No {activeTab.toLowerCase()} community services right now.
              </Text>
            </View>
          }
        />
      )}

      {user?.isCoordinator && (
        <TouchableOpacity
          className="absolute bottom-6 right-6 bg-brand h-14 rounded-full flex-row items-center justify-center px-6 shadow-lg"
          activeOpacity={0.8}
          onPress={() => router.push('/(resident)/create-batch/1')}
        >
          <Plus size={24} color="#FFFFFF" className="mr-2" />
          <Text variant="body" className="text-white font-bold">Create</Text>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}
