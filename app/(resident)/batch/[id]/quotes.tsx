import { View, SafeAreaView, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../../../components/ui/Text';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Users, Clock, ShieldCheck, TrendingDown } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../../services/config';
import { useBatchDetailQuery, useBatchQuotesQuery } from '../../../../services/api/hooks';
import { getErrorMessage } from '../../../../services/api/client';
import { useAuthStore } from '../../../../stores/auth';

export default function QuoteComparisonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const { user } = useAuthStore();

  const { data: batch } = useBatchDetailQuery(batchId);
  const {
    data: remoteQuotes,
    isLoading,
    isError,
    error,
    refetch,
  } = useBatchQuotesQuery(batchId);

  const mockQuotes = [
    {
      id: 'vendor-1',
      name: 'COOLCARE SERVICES',
      price: 450,
      teamSize: 6,
      completion: '1-day',
      warranty: '30-day',
      badge: 'Best overall value',
      status: 'PENDING',
    },
    {
      id: 'vendor-2',
      name: 'QUICKFIX SERVICES',
      price: 425,
      teamSize: 3,
      completion: '2-day',
      warranty: '15-day',
      badge: 'Lowest price',
      status: 'PENDING',
    },
  ];

  const sortedRemote = [...(remoteQuotes ?? [])].sort((a, b) => a.price_per_unit - b.price_per_unit);
  const lowestId = sortedRemote[0]?._id;

  const quotes = IS_MOCK_MODE
    ? mockQuotes
    : sortedRemote.map((q, idx) => ({
        id: q._id,
        name: `Vendor Offer #${idx + 1}`,
        price: q.price_per_unit,
        teamSize: q.team_size,
        completion: `${q.completion_days}d`,
        warranty: `${q.warranty_days}d`,
        badge: q._id === lowestId ? 'Lowest price' : q.status,
        status: q.status,
      }));

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">Compare Quotes</Text>
          <Text variant="caption">{batch?.service_name || 'Service Batch'}</Text>
        </View>
      </View>

      {!IS_MOCK_MODE && isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      ) : !IS_MOCK_MODE && isError ? (
        <View className="p-4">
          <Card className="items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Unable to load quotations.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </Card>
        </View>
      ) : (
        <ScrollView
          className="flex-1 px-4 py-6"
          contentContainerStyle={{ paddingBottom: 40, width: '100%', maxWidth: 960, alignSelf: 'center' }}
        >
          {quotes.length === 0 ? (
            <Card className="items-center py-8">
              <Text variant="body" className="text-secondaryText text-center">
                No vendor quotations have been submitted for this batch yet.
              </Text>
            </Card>
          ) : (
            quotes.map((quote, index) => (
              <TouchableOpacity
                key={quote.id}
                activeOpacity={0.9}
                onPress={() => router.push(`/(resident)/batch/${batchId}/quote/${quote.id}`)}
              >
                <Card className={`mb-6 p-0 overflow-hidden ${index === 0 ? 'border-2 border-positive/30' : ''}`}>
                  {quote.badge && (
                    <View className="flex-row items-center justify-center py-2 border-b text-brand bg-brand/10 border-brand/20">
                      <TrendingDown size={16} color="#182B3A" className="mr-1" />
                      <Text variant="subtext" className="font-bold uppercase tracking-wider">{quote.badge}</Text>
                    </View>
                  )}

                  <View className="p-5">
                    <View className="flex-row justify-between items-start mb-4">
                      <View>
                        <Text variant="h3" className="font-bold mb-1">{quote.name}</Text>
                        <Text variant="subtext" className="text-secondaryText">Status: {quote.status}</Text>
                      </View>
                      <View className="items-end">
                        <Text variant="h2" className="font-bold text-brand">₹{quote.price}</Text>
                        <Text variant="caption" className="text-secondaryText">/ unit</Text>
                      </View>
                    </View>

                    <View className="h-px bg-border w-full mb-4" />

                    <View className="flex-row flex-wrap mb-4">
                      <View className="w-1/2 flex-row items-center mb-3">
                        <Users size={16} color="#727272" className="mr-2" />
                        <Text variant="body" className="text-secondaryText">{quote.teamSize} technicians</Text>
                      </View>
                      <View className="w-1/2 flex-row items-center mb-3">
                        <Clock size={16} color="#727272" className="mr-2" />
                        <Text variant="body" className="text-secondaryText">{quote.completion}</Text>
                      </View>
                      <View className="w-1/2 flex-row items-center">
                        <ShieldCheck size={16} color="#727272" className="mr-2" />
                        <Text variant="body" className="text-secondaryText">{quote.warranty} warranty</Text>
                      </View>
                    </View>

                    {user?.isCoordinator && quote.status !== 'ACCEPTED' && quote.status !== 'REJECTED' && (
                      <Button
                        title="Select"
                        onPress={() => router.push(`/(resident)/batch/${batchId}/quote/${quote.id}/confirm`)}
                        variant={index === 0 ? 'primary' : 'secondary'}
                      />
                    )}
                  </View>
                </Card>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
