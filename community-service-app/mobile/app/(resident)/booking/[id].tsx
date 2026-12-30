import { View, SafeAreaView, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Card } from '../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, CheckCircle2, Circle, TrendingDown } from 'lucide-react-native';
import { Button } from '../../../components/ui/Button';
import { IS_MOCK_MODE } from '../../../services/config';
import {
  useBatchSlotsQuery,
  useBookingDetailQuery,
  useBookingSavingsQuery,
} from '../../../services/api/hooks';
import { getErrorMessage } from '../../../services/api/client';
import { formatInrFromPaise, formatShortDate, formatTimeWindow } from '../../../utils/format';

export default function ResidentBookingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = typeof id === 'string' ? id : '';
  const router = useRouter();

  const {
    data: remoteBooking,
    isLoading,
    isError,
    error,
    refetch,
  } = useBookingDetailQuery(bookingId);
  const { data: slots } = useBatchSlotsQuery(remoteBooking?.batch_id);
  const { data: bookingSavings } = useBookingSavingsQuery(
    bookingId,
    remoteBooking?.status === 'COMPLETED'
  );

  const matchedSlot = slots?.find((s) => s._id === remoteBooking?.slot_id);

  const booking = IS_MOCK_MODE
    ? {
        serviceName: 'AC Service',
        date: '23 Sep',
        time: '09:00 – 12:00',
        vendorName: 'CoolCare Services',
        details: '2 units',
        priceInr: 900,
        status: 'SCHEDULED' as const,
        hasRating: false,
      }
    : remoteBooking
    ? {
        serviceName: remoteBooking.service_name,
        date: matchedSlot
          ? formatShortDate(matchedSlot.starts_at)
          : remoteBooking.scheduled_at
          ? formatShortDate(remoteBooking.scheduled_at)
          : 'Not scheduled yet',
        time: matchedSlot
          ? formatTimeWindow(matchedSlot.starts_at, matchedSlot.ends_at)
          : remoteBooking.status === 'CONFIRMED'
          ? 'Pick a time slot'
          : 'Time confirmed',
        vendorName:
          remoteBooking.vendor_business_name || `Vendor ${remoteBooking.vendor_id.slice(-6)}`,
        details: `${remoteBooking.unit_count} unit${remoteBooking.unit_count === 1 ? '' : 's'}${
          remoteBooking.unit_label ? ` • ${remoteBooking.unit_label}` : ''
        }`,
        priceInr: Math.round((remoteBooking.unit_price_paise * remoteBooking.unit_count) / 100),
        status: remoteBooking.status,
        hasRating: remoteBooking.has_rating,
      }
    : null;

  const isConfirmedDone = Boolean(booking);
  const isScheduledDone =
    booking?.status === 'SCHEDULED' ||
    booking?.status === 'IN_PROGRESS' ||
    booking?.status === 'COMPLETED';
  const isStartedDone = booking?.status === 'IN_PROGRESS' || booking?.status === 'COMPLETED';
  const isCompletedDone = booking?.status === 'COMPLETED';

  const steps = [
    {
      key: 'CONFIRMED',
      label: 'Confirmed',
      isCompleted: isConfirmedDone,
      isCurrent: booking?.status === 'CONFIRMED',
      hint: 'Select an available service time slot.',
    },
    {
      key: 'SCHEDULED',
      label: 'Scheduled',
      isCompleted: isScheduledDone,
      isCurrent: booking?.status === 'SCHEDULED',
      hint: 'Generate your 6-digit completion OTP when the vendor completes the job.',
    },
    {
      key: 'IN_PROGRESS',
      label: 'Service started',
      isCompleted: isStartedDone,
      isCurrent: booking?.status === 'IN_PROGRESS',
      hint: 'Share your 6-digit completion OTP on-site once the work is done.',
    },
    {
      key: 'COMPLETED',
      label: 'Completed',
      isCompleted: isCompletedDone,
      isCurrent: booking?.status === 'COMPLETED',
      hint: 'Service completed and verified via OTP.',
    },
  ];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <Text variant="h3" weight="semibold">Booking Details</Text>
      </View>

      {!IS_MOCK_MODE && isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      ) : !IS_MOCK_MODE && isError ? (
        <View className="flex-1 items-center justify-center px-6">
          <Card className="w-full max-w-md items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Unable to load booking details.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} className="mb-3 w-full" />
            <Button title="Return to Home" variant="outline" onPress={() => router.replace('/(tabs)/home')} className="w-full" />
          </Card>
        </View>
      ) : !booking ? (
        <View className="flex-1 items-center justify-center px-6">
          <Card className="w-full max-w-md items-center py-6">
            <Text variant="body" className="text-secondaryText text-center mb-4">
              Booking not found.
            </Text>
            <Button title="Return to Home" onPress={() => router.replace('/(tabs)/home')} />
          </Card>
        </View>
      ) : (
        <>
          <ScrollView
            className="flex-1 px-4 py-6"
            contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 880, alignSelf: 'center' }}
          >
            <View className="mb-6">
              <Text variant="h2" className="font-bold mb-1">{booking.serviceName}</Text>
              <Text variant="body" className="text-secondaryText">{booking.vendorName}</Text>
            </View>

            <Card className="mb-6">
              <View className="flex-row justify-between mb-4">
                <View>
                  <Text variant="subtext" className="text-secondaryText mb-1">Date & Time</Text>
                  <Text variant="body" className="font-semibold">{booking.date}</Text>
                  <Text variant="body">{booking.time}</Text>
                </View>
                <View className="items-end">
                  <Text variant="subtext" className="text-secondaryText mb-1">Total</Text>
                  <Text variant="h3" className="font-bold text-brand">₹{booking.priceInr}</Text>
                </View>
              </View>

              <View className="h-px bg-border w-full mb-4" />

              <View>
                <Text variant="subtext" className="text-secondaryText mb-1">Service Details</Text>
                <Text variant="body">{booking.details}</Text>
              </View>
            </Card>

            {isCompletedDone && !IS_MOCK_MODE && bookingSavings && (
              <Card className="mb-6 bg-positive/5 border-positive/30">
                <View className="flex-row items-center mb-1">
                  <TrendingDown size={18} color="#35765A" className="mr-2" />
                  <Text variant="body" weight="bold" className="text-positive">
                    {bookingSavings.savings_available
                      ? `Realized Savings: ${formatInrFromPaise(bookingSavings.savings_paise)}`
                      : 'Savings Unavailable'}
                  </Text>
                </View>
                <Text variant="subtext" className="text-secondaryText">
                  {bookingSavings.savings_available
                    ? `Compared against reference individual price of ${formatInrFromPaise(
                        bookingSavings.reference_unit_price_paise
                      )} / unit.`
                    : bookingSavings.reason || 'No verified individual reference price was available.'}
                </Text>
              </Card>
            )}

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
                    <View className="flex-1">
                      <Text variant="body" className={`font-semibold ${step.isCompleted ? 'text-primaryText' : 'text-secondaryText'}`}>
                        {step.label}
                      </Text>
                      {step.isCurrent && (
                        <Text variant="subtext" className="text-secondaryText mt-1">
                          {step.hint}
                        </Text>
                      )}
                    </View>
                  </View>
                ))}
              </View>
            </Card>
          </ScrollView>

          <View className="p-4 bg-surface border-t border-border">
            <View className="w-full max-w-[880px] self-center">
              {booking.status === 'CONFIRMED' && remoteBooking && (
                <Button
                  title="Choose Time Slot"
                  onPress={() =>
                    router.push(`/(resident)/slot/${remoteBooking.batch_id}?bookingId=${remoteBooking._id}`)
                  }
                  className="mb-2"
                />
              )}
              {(booking.status === 'SCHEDULED' || booking.status === 'IN_PROGRESS') && (
                <Button
                  title="Generate / View Completion OTP"
                  onPress={() => router.push(`/(resident)/verify/${bookingId}`)}
                  className="mb-2"
                />
              )}
              {booking.status === 'COMPLETED' && (
                <Button
                  title={booking.hasRating ? 'View Submitted Rating' : 'Rate Service'}
                  onPress={() => router.push(`/(resident)/rate/${bookingId}`)}
                  className="mb-2"
                />
              )}
              <Button
                title="Return to Home"
                variant="secondary"
                onPress={() => router.replace('/(tabs)/home')}
              />
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
