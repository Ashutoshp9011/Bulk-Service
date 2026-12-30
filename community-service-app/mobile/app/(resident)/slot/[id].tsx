import { View, SafeAreaView, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft, Calendar, Clock } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';
import {
  useBatchDetailQuery,
  useBatchSlotsQuery,
  useBookingsQuery,
  useScheduleBookingMutation,
} from '../../../services/api/hooks';
import { getErrorMessage } from '../../../services/api/client';
import { formatShortDate, formatTimeWindow } from '../../../utils/format';

export default function ResidentSlotScreen() {
  const { id, bookingId: paramBookingId } = useLocalSearchParams<{ id: string; bookingId?: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const explicitBookingId = typeof paramBookingId === 'string' ? paramBookingId : '';
  const router = useRouter();
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: batch } = useBatchDetailQuery(batchId);
  const {
    data: remoteSlots,
    isLoading: slotsLoading,
    isError: slotsError,
    error: slotsErrorObj,
    refetch: refetchSlots,
  } = useBatchSlotsQuery(batchId);
  const { data: bookings, isLoading: bookingsLoading } = useBookingsQuery();
  const scheduleMutation = useScheduleBookingMutation();

  const targetBooking = bookings?.find(
    (b) => (explicitBookingId && b._id === explicitBookingId) || b.batch_id === batchId
  );

  const slots = IS_MOCK_MODE
    ? [
        { id: 's1', dateLabel: '22 September', time: '09:00 – 12:00', available: 2 },
        { id: 's2', dateLabel: '22 September', time: '12:00 – 15:00', available: 0 },
        { id: 's3', dateLabel: '22 September', time: '15:00 – 18:00', available: 4 },
      ]
    : (remoteSlots ?? []).map((slot) => ({
        id: slot._id,
        dateLabel: formatShortDate(slot.starts_at),
        time: formatTimeWindow(slot.starts_at, slot.ends_at),
        available: slot.available_capacity,
      }));

  const handleConfirm = async () => {
    if (!selectedSlot) return;
    setErrorMessage(null);

    if (IS_MOCK_MODE) {
      router.push(`/(resident)/booking/${batchId}`);
      return;
    }

    if (!targetBooking) {
      setErrorMessage('Confirm your booking deal first before selecting a slot.');
      return;
    }

    try {
      const updated = await scheduleMutation.mutateAsync({
        bookingId: targetBooking._id,
        payload: { slot_id: selectedSlot },
      });
      router.replace(`/(resident)/booking/${updated._id}`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to reserve the selected service slot.'));
    }
  };

  const isLoading = !IS_MOCK_MODE && (slotsLoading || bookingsLoading);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <Text variant="h3" weight="semibold">Choose a Service Slot</Text>
      </View>

      {isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      ) : !IS_MOCK_MODE && slotsError ? (
        <View className="flex-1 items-center justify-center px-6">
          <Card className="w-full max-w-md items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(slotsErrorObj, 'Unable to load available service slots.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetchSlots()} className="mb-3 w-full" />
            <Button title="Back to Batches" variant="outline" onPress={() => router.replace('/(tabs)/batches')} className="w-full" />
          </Card>
        </View>
      ) : slots.length === 0 ? (
        <View className="flex-1 items-center justify-center px-6">
          <Card className="w-full max-w-md items-center py-6">
            <Calendar size={32} color="#182B3A" className="mb-3" />
            <Text variant="h3" weight="bold" className="mb-2 text-center">
              No Slots Published Yet
            </Text>
            <Text variant="body" className="text-secondaryText text-center mb-6">
              The selected vendor has not added service time slots for {batch?.service_name || 'this batch'} yet.
            </Text>
            {targetBooking ? (
              <Button
                title="View Booking"
                onPress={() => router.replace(`/(resident)/booking/${targetBooking._id}`)}
                className="w-full mb-3"
              />
            ) : null}
            <Button title="Retry" variant="secondary" onPress={() => void refetchSlots()} className="w-full" />
          </Card>
        </View>
      ) : (
        <>
          <ScrollView
            className="flex-1 px-4 py-6"
            contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 880, alignSelf: 'center' }}
          >
            <View className="mb-6 mt-2">
              <Text variant="h2" className="font-bold mb-2">
                Choose a time
              </Text>
              <Text variant="body" className="text-secondaryText">
                Select an available service window for {batch?.service_name || 'your service'}.
              </Text>
            </View>

            <View className="space-y-3">
              {slots.map((slot) => {
                const isFull = slot.available <= 0;
                const isSelected = selectedSlot === slot.id;

                return (
                  <TouchableOpacity
                    key={slot.id}
                    disabled={isFull}
                    onPress={() => setSelectedSlot(slot.id)}
                    activeOpacity={0.7}
                  >
                    <Card
                      className={`flex-row justify-between items-center py-5 ${
                        isFull ? 'opacity-50' : ''
                      } ${isSelected ? 'border-brand bg-brand/5 border-2' : ''}`}
                    >
                      <View className="flex-row items-center">
                        <Clock size={20} color={isFull ? '#727272' : '#182B3A'} className="mr-3" />
                        <View>
                          <Text variant="caption" className="text-secondaryText font-semibold">
                            {slot.dateLabel}
                          </Text>
                          <Text variant="body" className={`font-semibold ${isFull ? 'text-secondaryText' : 'text-primaryText'}`}>
                            {slot.time}
                          </Text>
                        </View>
                      </View>

                      {isFull ? (
                        <Text variant="subtext" className="text-error font-semibold">Full</Text>
                      ) : (
                        <Text variant="subtext" className="text-positive font-semibold">
                          {slot.available} available
                        </Text>
                      )}
                    </Card>
                  </TouchableOpacity>
                );
              })}
            </View>

            {errorMessage && (
              <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mt-4">
                <Text variant="subtext" className="text-error text-center">
                  {errorMessage}
                </Text>
              </View>
            )}
          </ScrollView>

          <View className="p-4 bg-surface border-t border-border">
            <View className="w-full max-w-[880px] self-center">
              <Button
                title="Confirm Slot"
                isLoading={scheduleMutation.isPending}
                onPress={handleConfirm}
                disabled={!selectedSlot}
              />
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
