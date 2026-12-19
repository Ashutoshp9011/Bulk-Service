import { View, SafeAreaView, ScrollView } from 'react-native';
import { Text } from '../../../../../../components/ui/Text';
import { Button } from '../../../../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ShieldAlert } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../../../../services/config';
import { useAcceptQuoteMutation, useBatchDetailQuery, useBatchQuotesQuery } from '../../../../../../services/api/hooks';
import { getErrorMessage } from '../../../../../../services/api/client';

export default function VendorSelectionConfirmScreen() {
  const { id, vendorId } = useLocalSearchParams<{ id: string; vendorId: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const quoteOrVendorId = typeof vendorId === 'string' ? vendorId : '';
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: batch } = useBatchDetailQuery(batchId);
  const { data: quotes } = useBatchQuotesQuery(batchId);
  const acceptMutation = useAcceptQuoteMutation();

  const targetQuote = quotes?.find(
    (q) => q._id === quoteOrVendorId || q.vendor_id === quoteOrVendorId
  );

  const handleConfirm = async () => {
    setErrorMessage(null);
    if (IS_MOCK_MODE) {
      router.replace('/(tabs)/batches');
      return;
    }

    const quoteIdToAccept = targetQuote?._id || quoteOrVendorId;
    if (!quoteIdToAccept) {
      setErrorMessage('Quote identifier is missing.');
      return;
    }

    try {
      await acceptMutation.mutateAsync(quoteIdToAccept);
      router.replace(`/(resident)/batch/${batchId}`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to award batch to this quote.'));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-brand">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          paddingHorizontal: 24,
          paddingVertical: 24,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View className="w-full max-w-xl items-center">
          <View className="w-20 h-20 bg-white/10 rounded-full items-center justify-center mb-8">
            <ShieldAlert size={40} color="#FFFFFF" />
          </View>

          <Text variant="h2" className="text-white text-center font-bold mb-4">
            Award Batch
          </Text>

          <Text variant="body" className="text-white/80 text-center mb-8 text-lg">
            You are about to select{' '}
            <Text className="font-bold text-white">
              {IS_MOCK_MODE ? 'CoolCare Services' : `₹${targetQuote?.price_per_unit ?? ''} / unit quote`}
            </Text>{' '}
            as the official vendor for the {batch?.service_name || 'community service'} batch.
          </Text>

          <View className="bg-white/10 p-6 rounded-2xl w-full border border-white/20 mb-4">
            <Text variant="body" className="text-white font-medium text-center leading-relaxed">
              This action locks vendor selection for {batch?.joined_count ?? 0} participating residents. This cannot be undone.
            </Text>
          </View>

          {errorMessage && (
            <View className="bg-red-500/20 border border-red-200/40 rounded-xl px-4 py-3 w-full">
              <Text variant="subtext" className="text-white text-center">
                {errorMessage}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      <View className="p-4 bg-brand pb-8">
        <View className="w-full max-w-4xl self-center">
          <Button
            title="Confirm & Award"
            variant="secondary"
            isLoading={acceptMutation.isPending}
            onPress={handleConfirm}
            className="mb-3"
          />
          <Button
            title="Cancel"
            onPress={() => router.back()}
            className="bg-transparent border-white/30"
            textStyle={{ color: '#FFFFFF' }}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}
