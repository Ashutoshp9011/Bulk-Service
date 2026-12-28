import { View, SafeAreaView, ScrollView, TouchableOpacity } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Calendar, Clock } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';

export default function ResidentSlotScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

  if (!IS_MOCK_MODE) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Card className="w-full max-w-md items-center py-6">
          <Text variant="h3" weight="bold" className="mb-2 text-center">
            Slot Scheduling Unavailable
          </Text>
          <Text variant="body" className="text-secondaryText text-center mb-6">
            Service slot endpoints are not yet available on the backend API.
          </Text>
          <Button title="Back to Batches" onPress={() => router.replace('/(tabs)/batches')} />
        </Card>
      </SafeAreaView>
    );
  }

  const slots = [
    { id: 's1', time: '09:00 – 12:00', available: 2 },
    { id: 's2', time: '12:00 – 15:00', available: 0 },
    { id: 's3', time: '15:00 – 18:00', available: 4 },
  ];

  const handleConfirm = () => {
    if (selectedSlot) {
      router.push(`/(resident)/booking/${id}`);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-4 py-6"
        contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 880, alignSelf: 'center' }}
      >
        <View className="mb-8 mt-2">
          <Text variant="h2" className="font-bold mb-2">
            Choose a time
          </Text>
          <Text variant="body" className="text-secondaryText">
            Select an available service window for your AC Service.
          </Text>
        </View>

        <View className="flex-row items-center mb-4 ml-1">
          <Calendar size={18} color="#182B3A" className="mr-2" />
          <Text variant="h3" className="font-semibold">22 September</Text>
        </View>

        <View className="space-y-3">
          {slots.map((slot) => {
            const isFull = slot.available === 0;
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
                    <Text variant="body" className={`font-semibold ${isFull ? 'text-secondaryText' : 'text-primaryText'}`}>
                      {slot.time}
                    </Text>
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
      </ScrollView>

      <View className="p-4 bg-surface border-t border-border">
        <Button
          title="Confirm Slot"
          onPress={handleConfirm}
          disabled={!selectedSlot}
        />
      </View>
    </SafeAreaView>
  );
}
