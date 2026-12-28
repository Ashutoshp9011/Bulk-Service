import { View, SafeAreaView, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../../../../components/ui/Text';
import { Card } from '../../../../../components/ui/Card';
import { Button } from '../../../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Users, Clock, ShieldCheck } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../../../services/config';
import { useBatchQuotesQuery } from '../../../../../services/api/hooks';
import { useAuthStore } from '../../../../../stores/auth';

export default function QuoteDetailScreen() {
  const { id, vendorId } = useLocalSearchParams<{ id: string; vendorId: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const quoteOrVendorId = typeof vendorId === 'string' ? vendorId : '';
  const router = useRouter();
  const { user } = useAuthStore();

  const { data: remoteQuotes, isLoading } = useBatchQuotesQuery(batchId);
  const foundQuote = remoteQuotes?.find(
    (q) => q._id === quoteOrVendorId || q.vendor_id === quoteOrVendorId
  );

  const quote = IS_MOCK_MODE
    ? {
        name: 'CoolCare Services',
        price: 450,
        teamSize: 6,
        completion: '1 day',
        warranty: '30 days',
        status: 'PENDING',
      }
    : foundQuote
    ? {
        name: `Vendor ${foundQuote.vendor_id.slice(-6)}`,
        price: foundQuote.price_per_unit,
        teamSize: foundQuote.team_size,
        completion: `${foundQuote.completion_days} days`,
        warranty: `${foundQuote.warranty_days} days`,
        status: foundQuote.status,
      }
    : null;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">Quote Detail</Text>
          <Text variant="caption">{quote?.name || ''}</Text>
        </View>
      </View>

      {!IS_MOCK_MODE && isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      ) : !quote ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text variant="body" className="text-secondaryText text-center">
            Quotation not found.
          </Text>
        </View>
      ) : (
        <>
          <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 120 }}>
            <View className="items-center mb-8 mt-2">
              <View className="w-16 h-16 bg-surface border border-border rounded-xl items-center justify-center mb-4">
                <Text variant="h2" className="text-brand font-bold">{quote.name.charAt(0)}</Text>
              </View>
              <Text variant="h2" className="font-bold text-center">{quote.name}</Text>
              <Text variant="subtext" className="text-secondaryText mt-1">Status: {quote.status}</Text>
            </View>

            <Card className="mb-6 items-center py-8 bg-brand/5 border-brand/20">
              <Text variant="subtext" className="text-secondaryText mb-1 uppercase tracking-wider font-semibold">
                Price
              </Text>
              <View className="flex-row items-baseline">
                <Text className="text-5xl font-black text-brand tracking-tight">₹{quote.price}</Text>
                <Text variant="body" className="text-secondaryText ml-1 font-semibold">/ unit</Text>
              </View>
            </Card>

            <Text variant="h3" className="font-bold mb-4 ml-1">Service Terms</Text>

            <Card className="mb-6">
              <View className="flex-row items-center mb-6">
                <View className="w-10 h-10 rounded-full bg-surface border border-border items-center justify-center mr-4">
                  <Users size={20} color="#182B3A" />
                </View>
                <View>
                  <Text variant="subtext" className="text-secondaryText mb-0.5">Team</Text>
                  <Text variant="body" className="font-semibold">{quote.teamSize} technicians</Text>
                </View>
              </View>

              <View className="flex-row items-center mb-6">
                <View className="w-10 h-10 rounded-full bg-surface border border-border items-center justify-center mr-4">
                  <Clock size={20} color="#182B3A" />
                </View>
                <View>
                  <Text variant="subtext" className="text-secondaryText mb-0.5">Completion</Text>
                  <Text variant="body" className="font-semibold">{quote.completion}</Text>
                </View>
              </View>

              <View className="flex-row items-center">
                <View className="w-10 h-10 rounded-full bg-surface border border-border items-center justify-center mr-4">
                  <ShieldCheck size={20} color="#182B3A" />
                </View>
                <View>
                  <Text variant="subtext" className="text-secondaryText mb-0.5">Warranty</Text>
                  <Text variant="body" className="font-semibold">{quote.warranty}</Text>
                </View>
              </View>
            </Card>
          </ScrollView>

          {user?.isCoordinator && quote.status !== 'ACCEPTED' && quote.status !== 'REJECTED' && (
            <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 pb-8 flex-row items-center justify-between shadow-sm">
              <TouchableOpacity
                onPress={() => router.push(`/(resident)/batch/${batchId}/quote/${quoteOrVendorId}/revise`)}
                className="py-3.5 px-4 rounded-xl border border-border mr-3 bg-background flex-1 items-center"
              >
                <Text variant="body" className="font-medium">Request Revision</Text>
              </TouchableOpacity>
              <Button
                title="Select Vendor"
                onPress={() => router.push(`/(resident)/batch/${batchId}/quote/${quoteOrVendorId}/confirm`)}
                className="flex-1"
              />
            </View>
          )}
        </>
      )}
    </SafeAreaView>
  );
}
