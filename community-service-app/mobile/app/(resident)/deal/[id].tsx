import { View, SafeAreaView, ScrollView, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';
import {
  useBatchDetailQuery,
  useBatchQuotesQuery,
  useBookingsQuery,
  useConfirmBookingMutation,
} from '../../../services/api/hooks';
import { getErrorMessage } from '../../../services/api/client';

export default function ResidentFinalDealScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    data: batch,
    isLoading: batchLoading,
    isError: batchError,
    error: batchErrObj,
    refetch: refetchBatch,
  } = useBatchDetailQuery(batchId);
  const {
    data: quotes,
    isLoading: quotesLoading,
    isError: quotesError,
    error: quotesErrObj,
    refetch: refetchQuotes,
  } = useBatchQuotesQuery(batchId);
  const { data: bookings, isLoading: bookingsLoading } = useBookingsQuery();
  const confirmBookingMutation = useConfirmBookingMutation();

  const acceptedQuote = quotes?.find(
    (q) => q._id === batch?.selected_quote_id || q.status === 'ACCEPTED'
  );
  const existingBooking = bookings?.find((b) => b.batch_id === batchId);

  const deal = IS_MOCK_MODE
    ? {
        serviceName: 'AC Service',
        vendorName: 'CoolCare Services',
        pricePerUnit: 450,
        warranty: '30-day warranty',
        userUnits: 2,
      }
    : batch && acceptedQuote
    ? {
        serviceName: batch.service_name,
        vendorName: existingBooking?.vendor_business_name || `Vendor ${acceptedQuote.vendor_id.slice(-6)}`,
        pricePerUnit: acceptedQuote.price_per_unit,
        warranty: `${acceptedQuote.warranty_days}-day warranty`,
        userUnits: existingBooking?.unit_count ?? 1,
      }
    : null;

  const isLoading = !IS_MOCK_MODE && (batchLoading || quotesLoading || bookingsLoading);
  const hasError = !IS_MOCK_MODE && (batchError || quotesError);

  const handleConfirmDeal = async () => {
    setErrorMessage(null);
    if (IS_MOCK_MODE) {
      router.push(`/(resident)/slot/${batchId}`);
      return;
    }

    if (existingBooking) {
      if (existingBooking.status === 'CONFIRMED') {
        router.push(`/(resident)/slot/${batchId}?bookingId=${existingBooking._id}`);
      } else {
        router.push(`/(resident)/booking/${existingBooking._id}`);
      }
      return;
    }

    try {
      const created = await confirmBookingMutation.mutateAsync({ batch_id: batchId });
      router.replace(`/(resident)/slot/${batchId}?bookingId=${created._id}`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to confirm booking for this deal.'));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      ) : hasError ? (
        <View className="flex-1 items-center justify-center px-6">
          <Card className="w-full max-w-md items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(batchErrObj || quotesErrObj, 'Unable to load deal details.')}
            </Text>
            <Button
              title="Retry"
              variant="secondary"
              onPress={() => {
                void refetchBatch();
                void refetchQuotes();
              }}
              className="mb-3 w-full"
            />
            <Button title="Back to Batches" variant="outline" onPress={() => router.replace('/(tabs)/batches')} className="w-full" />
          </Card>
        </View>
      ) : !deal ? (
        <View className="flex-1 items-center justify-center px-6">
          <Card className="w-full max-w-md items-center py-6">
            <Text variant="body" className="text-secondaryText text-center mb-4">
              No vendor has been selected for this batch yet.
            </Text>
            <Button title="Back to Batches" variant="secondary" onPress={() => router.replace('/(tabs)/batches')} />
          </Card>
        </View>
      ) : (
        <>
          <ScrollView
            className="flex-1 px-4 py-6"
            contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 880, alignSelf: 'center' }}
          >
            <View className="items-center mb-8 mt-4">
              <View className="w-16 h-16 bg-positive/10 rounded-full items-center justify-center mb-4">
                <CheckCircle2 size={32} color="#35765A" />
              </View>
              <Text variant="h2" className="text-center font-bold mb-2">
                Community deal confirmed
              </Text>
              <Text variant="body" className="text-secondaryText text-center">
                Your coordinator has secured a vendor for the {deal.serviceName} batch.
              </Text>
            </View>

            <Card className="mb-6 border-positive/30 bg-positive/5">
              <Text variant="h3" className="font-bold mb-4">{deal.vendorName}</Text>

              <View className="flex-row items-center mb-3">
                <Text variant="h2" className="text-positive font-bold mr-2">
                  ₹{deal.pricePerUnit}
                </Text>
                <Text variant="subtext" className="text-secondaryText">per unit</Text>
              </View>

              <View className="flex-row items-center">
                <ShieldCheck size={16} color="#35765A" className="mr-2" />
                <Text variant="body">{deal.warranty}</Text>
              </View>
            </Card>

            <Card className="mb-6">
              <View className="flex-row justify-between items-center">
                <Text variant="body" className="font-semibold">Batch Price per Unit</Text>
                <Text variant="h3" className="font-bold">₹{deal.pricePerUnit}</Text>
              </View>
            </Card>

            {errorMessage && (
              <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
                <Text variant="subtext" className="text-error text-center">
                  {errorMessage}
                </Text>
              </View>
            )}
          </ScrollView>

          <View className="p-4 bg-surface border-t border-border">
            <View className="w-full max-w-[880px] self-center">
              {!IS_MOCK_MODE && batch && !batch.is_joined && !existingBooking ? (
                <Text variant="subtext" className="text-secondaryText text-center mb-3">
                  Only batch participants can confirm a service booking for this deal.
                </Text>
              ) : (
                <Button
                  title={
                    existingBooking
                      ? existingBooking.status === 'CONFIRMED'
                        ? 'Choose Time Slot'
                        : 'View Booking Status'
                      : 'Confirm Service & Choose Slot'
                  }
                  isLoading={confirmBookingMutation.isPending}
                  onPress={handleConfirmDeal}
                  className="mb-3"
                />
              )}
              <Button
                title="Back to Batches"
                variant="outline"
                onPress={() => router.replace('/(tabs)/batches')}
              />
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
