import { View, SafeAreaView, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusPill } from '../../../components/ui/StatusPill';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, MessageSquare, AlertCircle } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';
import { useSocietiesQuery, useVendorQuotesQuery } from '../../../services/api/hooks';

export default function QuoteStatusScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const quoteId = typeof id === 'string' ? id : '';
  const router = useRouter();

  const { data: items, isLoading } = useVendorQuotesQuery();
  const { data: societies } = useSocietiesQuery();
  const societyMap = new Map((societies ?? []).map((s) => [s._id, s.name]));

  const matched = items?.find((x) => x.quote._id === quoteId);

  const quote = IS_MOCK_MODE
    ? {
        batchId: 'batch-ac-1',
        service: 'AC Service',
        society: 'Green Valley Residency',
        status: 'Revision Requested',
        price: 450,
        teamSize: 4,
        completion: '2 days',
        warranty: '15 days',
        revisionMessage:
          'Could you lower the price slightly since we reached 27 units? Also looking for 30-day warranty.',
      }
    : matched
    ? {
        batchId: matched.batch?._id || matched.quote.batch_id,
        service: matched.batch?.service_name || 'Service Batch',
        society:
          (matched.batch?.society_id && societyMap.get(matched.batch.society_id)) ||
          'Community Society',
        status:
          matched.quote.status === 'REVISION_REQUESTED'
            ? 'Revision Requested'
            : matched.quote.status === 'ACCEPTED'
            ? 'Accepted'
            : matched.quote.status === 'REJECTED'
            ? 'Rejected'
            : 'Under Review',
        price: matched.quote.price_per_unit,
        teamSize: matched.quote.team_size,
        completion: `${matched.quote.completion_days} days`,
        warranty: `${matched.quote.warranty_days} days`,
        revisionMessage: matched.quote.revision_message || '',
      }
    : null;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">Quote Status</Text>
          <Text variant="caption">{quote?.society || ''}</Text>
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
          <ScrollView
            className="flex-1 px-4 py-6"
            contentContainerStyle={{ paddingBottom: 100, width: '100%', maxWidth: 880, alignSelf: 'center' }}
          >
            <View className="flex-row justify-between items-center mb-6">
              <Text variant="h2" className="font-bold">{quote.service}</Text>
              <StatusPill
                status={quote.status}
                variant={
                  quote.status === 'Accepted'
                    ? 'success'
                    : quote.status === 'Revision Requested'
                    ? 'warning'
                    : 'default'
                }
              />
            </View>

            {quote.status === 'Revision Requested' && Boolean(quote.revisionMessage) && (
              <Card className="mb-8 bg-[#FFF9C4]/30 border-[#FBC02D]/40 p-4">
                <View className="flex-row items-center mb-3">
                  <AlertCircle size={18} color="#F57F17" className="mr-2" />
                  <Text variant="body" className="font-bold text-[#F57F17]">Coordinator requested changes</Text>
                </View>
                <View className="bg-surface/60 p-3 rounded-lg border border-[#FBC02D]/20">
                  <View className="flex-row items-start">
                    <MessageSquare size={16} color="#727272" className="mr-2 mt-0.5" />
                    <Text variant="body" className="flex-1 text-primaryText italic">
                      &ldquo;{quote.revisionMessage}&rdquo;
                    </Text>
                  </View>
                </View>
              </Card>
            )}

            <Text variant="h3" className="font-bold mb-4">Your Submitted Quote</Text>

            <Card className="mb-6 p-0 overflow-hidden">
              <View className="p-5 border-b border-border bg-surface">
                <Text variant="subtext" className="text-secondaryText mb-1 uppercase tracking-wider font-semibold">
                  Price per unit
                </Text>
                <View className="flex-row items-baseline">
                  <Text className="text-4xl font-black text-brand tracking-tight">₹{quote.price}</Text>
                </View>
              </View>

              <View className="p-5 bg-background">
                <View className="flex-row justify-between mb-4">
                  <Text variant="body" className="text-secondaryText">Team Size</Text>
                  <Text variant="body" className="font-semibold">{quote.teamSize} technicians</Text>
                </View>
                <View className="flex-row justify-between mb-4">
                  <Text variant="body" className="text-secondaryText">Completion</Text>
                  <Text variant="body" className="font-semibold">{quote.completion}</Text>
                </View>
                <View className="flex-row justify-between">
                  <Text variant="body" className="text-secondaryText">Warranty</Text>
                  <Text variant="body" className="font-semibold">{quote.warranty}</Text>
                </View>
              </View>
            </Card>
          </ScrollView>

          {quote.status === 'Revision Requested' && (
            <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 pb-8 shadow-sm">
              <Button
                title="Revise Quote"
                onPress={() => router.push(`/(vendor)/opportunity/${quote.batchId}/quote`)}
              />
            </View>
          )}
        </>
      )}
    </SafeAreaView>
  );
}
