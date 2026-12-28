import { View, SafeAreaView, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusPill } from '../../components/ui/StatusPill';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { IS_MOCK_MODE } from '../../services/config';
import { useSocietiesQuery, useVendorQuotesPageQuery } from '../../services/api/hooks';
import { getErrorMessage } from '../../services/api/client';
import { formatShortDate } from '../../utils/format';

export default function VendorQuotesScreen() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState('Pending');
  const [limit, setLimit] = useState(50);
  const tabs = ['Pending', 'Accepted', 'Rejected'];

  const { data: remotePage, isLoading, isError, error, refetch } = useVendorQuotesPageQuery({
    skip: 0,
    limit,
  });
  const remoteItems = remotePage?.items;
  const { data: societies } = useSocietiesQuery();
  const societyMap = new Map((societies ?? []).map((s) => [s._id, s.name]));

  const quotes = IS_MOCK_MODE
    ? [
        {
          id: '1',
          service: 'AC Service',
          society: 'Green Valley Residency',
          price: '₹450 / AC',
          status: 'Revision Requested',
          tab: 'Pending',
          date: 'Submitted 18 Sep',
        },
        {
          id: '2',
          service: 'Car Wash',
          society: 'Omaxe Heights',
          price: '₹300 / Car',
          status: 'Under Review',
          tab: 'Pending',
          date: 'Submitted 19 Sep',
        },
        {
          id: '3',
          service: 'Pest Control',
          society: 'Purva Riviera',
          price: '₹600 / Unit',
          status: 'Accepted',
          tab: 'Accepted',
          date: 'Awarded 15 Sep',
        },
      ]
    : (remoteItems ?? []).map(({ quote, batch }) => {
        const statusLabel =
          quote.status === 'REVISION_REQUESTED'
            ? 'Revision Requested'
            : quote.status === 'ACCEPTED'
            ? 'Accepted'
            : quote.status === 'REJECTED'
            ? 'Rejected'
            : 'Under Review';

        const tab =
          quote.status === 'ACCEPTED'
            ? 'Accepted'
            : quote.status === 'REJECTED'
            ? 'Rejected'
            : 'Pending';

        return {
          id: quote._id,
          service: batch?.service_name || 'Service Batch',
          society: (batch?.society_id && societyMap.get(batch.society_id)) || 'Community Society',
          price: `₹${quote.price_per_unit} / unit`,
          status: statusLabel,
          tab,
          date: `Updated ${formatShortDate(quote.updated_at)}`,
        };
      });

  return (
    <SafeAreaView className="flex-1 bg-background relative">
      <View className="px-4 sm:px-6 pt-6 pb-2 mt-2 w-full max-w-[960px] self-center">
        <Text variant="h2" className="mb-4 font-bold">My Quotes</Text>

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
        <View className="p-4 w-full max-w-[960px] self-center">
          <Card className="items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Unable to load your quotes.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </Card>
        </View>
      ) : (
        <FlatList
          data={quotes.filter((q) => q.tab === activeTab)}
          keyExtractor={(item) => item.id}
          refreshing={!IS_MOCK_MODE && isLoading}
          onRefresh={() => {
            if (!IS_MOCK_MODE) void refetch();
          }}
          contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24, width: '100%', maxWidth: 960, alignSelf: 'center' }}
          renderItem={({ item }) => (
            <TouchableOpacity activeOpacity={0.8} onPress={() => router.push(`/(vendor)/quote/${item.id}`)}>
              <Card className="mb-4">
                <View className="flex-row justify-between items-start mb-1">
                  <Text variant="h3" className="font-semibold flex-1 mr-2">{item.service}</Text>
                  <StatusPill
                    status={item.status}
                    variant={
                      item.status === 'Accepted'
                        ? 'success'
                        : item.status === 'Revision Requested'
                        ? 'warning'
                        : 'default'
                    }
                  />
                </View>
                <Text variant="caption" className="text-secondaryText mb-3">{item.society}</Text>

                <View className="flex-row justify-between items-end mt-2 pt-3 border-t border-border">
                  <Text variant="subtext" className="text-secondaryText">{item.date}</Text>
                  <Text variant="h3" className="font-bold text-brand">{item.price}</Text>
                </View>
              </Card>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <View className="items-center mt-12">
              <Text variant="subtext" className="text-secondaryText">
                No {activeTab.toLowerCase()} quotes right now.
              </Text>
            </View>
          }
          ListFooterComponent={
            !IS_MOCK_MODE && remotePage?.has_more ? (
              <View className="pt-2 pb-6">
                <Button
                  title="Load More Quotes"
                  variant="secondary"
                  onPress={() => setLimit((prev) => prev + 50)}
                />
              </View>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}
