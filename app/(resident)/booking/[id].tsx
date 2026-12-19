import { View, SafeAreaView, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Card } from '../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCircle2, Circle } from 'lucide-react-native';
import { Button } from '../../../components/ui/Button';
import { IS_MOCK_MODE } from '../../../services/config';

export default function ResidentBookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  if (!IS_MOCK_MODE) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Card className="w-full max-w-md items-center py-6">
          <Text variant="h3" weight="bold" className="mb-2 text-center">
            Booking Tracking Unavailable
          </Text>
          <Text variant="body" className="text-secondaryText text-center mb-6">
            Individual booking tracking endpoints are not yet enabled on the backend API.
          </Text>
          <Button title="Return to Home" onPress={() => router.replace('/(tabs)/home')} />
        </Card>
      </SafeAreaView>
    );
  }

  const booking = {
    serviceName: 'AC Service',
    date: '23 Sep',
    time: '09:00 – 12:00',
    vendorName: 'CoolCare Services',
    details: '2 Split ACs',
    price: 900,
    status: 'scheduled',
  };

  const steps = [
    { key: 'confirmed', label: 'Confirmed', isCompleted: true },
    { key: 'scheduled', label: 'Scheduled', isCompleted: true, isCurrent: true },
    { key: 'started', label: 'Service started', isCompleted: false },
    { key: 'completed', label: 'Completed', isCompleted: false },
  ];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-4 py-6"
        contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 880, alignSelf: 'center' }}
      >
        <View className="mb-6">
          <Text variant="h2" className="font-bold mb-1">{booking.serviceName}</Text>
          <Text variant="body" className="text-secondaryText">{booking.vendorName}</Text>
        </View>

        <Card className="mb-8">
          <View className="flex-row justify-between mb-4">
            <View>
              <Text variant="subtext" className="text-secondaryText mb-1">Date & Time</Text>
              <Text variant="body" className="font-semibold">{booking.date}</Text>
              <Text variant="body">{booking.time}</Text>
            </View>
            <View className="items-end">
              <Text variant="subtext" className="text-secondaryText mb-1">Total</Text>
              <Text variant="h3" className="font-bold text-brand">₹{booking.price}</Text>
            </View>
          </View>

          <View className="h-px bg-border w-full mb-4" />

          <View>
            <Text variant="subtext" className="text-secondaryText mb-1">Service Details</Text>
            <Text variant="body">{booking.details}</Text>
          </View>
        </Card>

        <Text variant="h3" className="font-bold mb-4 ml-1">Status</Text>

        <Card className="mb-6">
          <View className="py-2">
            {steps.map((step, index) => (
              <View key={step.key} className="flex-row mb-6 last:mb-0 relative">
                {index < steps.length - 1 && (
                  <View className={`absolute left-3 top-8 bottom-[-24px] w-0.5 ${step.isCompleted ? 'bg-brand' : 'bg-border'}`} />
                )}

                <View className="mr-4 mt-0.5 z-10 bg-surface">
                  {step.isCompleted ? (
                    <CheckCircle2 size={24} color="#182B3A" />
                  ) : (
                    <Circle size={24} color="#E9E9E6" />
                  )}
                </View>
                <View>
                  <Text variant="body" className={`font-semibold ${step.isCompleted ? 'text-primaryText' : 'text-secondaryText'}`}>
                    {step.label}
                  </Text>
                  {step.isCurrent && (
                    <Text variant="subtext" className="text-secondaryText mt-1">
                      Waiting for vendor to arrive.
                    </Text>
                  )}
                </View>
              </View>
            ))}
          </View>
        </Card>
      </ScrollView>

      <View className="p-4 bg-surface border-t border-border">
        <Button
          title="Simulate: Service Starts (OTP)"
          variant="outline"
          onPress={() => router.push(`/(resident)/verify/${id}`)}
          className="mb-2"
        />
        <Button
          title="Return to Home"
          variant="secondary"
          onPress={() => router.replace('/(tabs)/home')}
        />
      </View>
    </SafeAreaView>
  );
}
