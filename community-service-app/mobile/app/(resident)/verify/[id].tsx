import { View, SafeAreaView, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';
import {
  useBookingDetailQuery,
  useGenerateCompletionOtpMutation,
} from '../../../services/api/hooks';
import { getErrorMessage } from '../../../services/api/client';
import type { BookingOtpGenerateResponseDTO } from '../../../services/api/types';
import { formatDateTimeLabel } from '../../../utils/format';

export default function ResidentVerifyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const bookingId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const [otpState, setOtpState] = useState<BookingOtpGenerateResponseDTO | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const {
    data: booking,
    isLoading,
    isError,
    error,
    refetch,
  } = useBookingDetailQuery(bookingId);
  const generateOtpMutation = useGenerateCompletionOtpMutation();

  const handleGenerateOtp = async () => {
    setErrorMessage(null);
    if (IS_MOCK_MODE) {
      setOtpState({
        booking_id: bookingId,
        otp: '428190',
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        attempts_remaining: 5,
        regenerated: Boolean(otpState),
      });
      return;
    }

    try {
      const res = await generateOtpMutation.mutateAsync(bookingId);
      setOtpState(res);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to generate completion OTP.'));
    }
  };

  if (!IS_MOCK_MODE && isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center">
        <ActivityIndicator size="large" color="#182B3A" />
      </SafeAreaView>
    );
  }

  if (!IS_MOCK_MODE && isError) {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Card className="w-full max-w-md items-center py-6">
          <Text variant="body" className="text-error text-center mb-4">
            {getErrorMessage(error, 'Unable to load booking verification status.')}
          </Text>
          <Button title="Retry" variant="secondary" onPress={() => void refetch()} className="w-full mb-3" />
          <Button title="Back" variant="outline" onPress={() => router.back()} className="w-full" />
        </Card>
      </SafeAreaView>
    );
  }

  if (!IS_MOCK_MODE && booking?.status === 'COMPLETED') {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Card className="w-full max-w-md items-center py-6">
          <CheckCircle2 size={44} color="#35765A" className="mb-4" />
          <Text variant="h3" weight="bold" className="mb-2 text-center">
            Service Completed
          </Text>
          <Text variant="body" className="text-secondaryText text-center mb-6">
            The vendor verified your completion OTP. You can now rate the service.
          </Text>
          <Button
            title={booking.has_rating ? 'View Rating' : 'Rate Service'}
            onPress={() => router.replace(`/(resident)/rate/${bookingId}`)}
            className="w-full mb-3"
          />
          <Button
            title="View Booking"
            variant="secondary"
            onPress={() => router.replace(`/(resident)/booking/${bookingId}`)}
            className="w-full"
          />
        </Card>
      </SafeAreaView>
    );
  }

  if (!IS_MOCK_MODE && booking && booking.status !== 'SCHEDULED' && booking.status !== 'IN_PROGRESS') {
    return (
      <SafeAreaView className="flex-1 bg-background items-center justify-center px-6">
        <Card className="w-full max-w-md items-center py-6">
          <Text variant="h3" weight="bold" className="mb-2 text-center">
            Schedule Slot First
          </Text>
          <Text variant="body" className="text-secondaryText text-center mb-6">
            Completion OTPs are available once your booking is scheduled or in progress.
          </Text>
          <Button
            title="Choose Time Slot"
            onPress={() => router.replace(`/(resident)/slot/${booking.batch_id}?bookingId=${booking._id}`)}
            className="w-full mb-3"
          />
          <Button title="Back" variant="outline" onPress={() => router.back()} className="w-full" />
        </Card>
      </SafeAreaView>
    );
  }

  const displayedOtp = IS_MOCK_MODE ? otpState?.otp || '428190' : otpState?.otp;

  return (
    <SafeAreaView className="flex-1 bg-brand">
      <View className="flex-row items-center px-4 py-4">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text variant="h3" className="text-white font-semibold">
          {booking?.service_name || 'Service Verification'}
        </Text>
      </View>

      <ScrollView
        className="flex-1"
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 24,
          paddingVertical: 24,
        }}
      >
        <View className="items-center mb-8 w-full max-w-md">
          <ShieldAlert size={48} color="#FFFFFF" className="mb-6 opacity-80" />

          <Text variant="h2" className="text-white text-center font-bold mb-4">
            Completion OTP
          </Text>

          <Text variant="body" className="text-white/80 text-center mb-8">
            Share this 6-digit single-use code with the vendor technician on-site only when the service is completed.
          </Text>

          <View className="bg-surface px-8 py-6 rounded-2xl w-full items-center shadow-lg mb-4">
            {displayedOtp ? (
              <>
                <Text className="text-4xl font-black text-brand tracking-[8px] mb-3">
                  {displayedOtp}
                </Text>
                <Text variant="subtext" className="text-secondaryText text-center">
                  Expires {formatDateTimeLabel(otpState?.expires_at)} · {otpState?.attempts_remaining ?? 5} attempts left
                </Text>
              </>
            ) : booking?.has_active_otp ? (
              <Text variant="body" className="text-secondaryText text-center">
                An active completion OTP was already generated (hashed in backend storage). Tap Regenerate Code to view a new 6-digit code.
              </Text>
            ) : (
              <Text variant="body" className="text-secondaryText text-center">
                Tap Generate Code below to create a 6-digit OTP valid for 10 minutes.
              </Text>
            )}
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
        <View className="w-full max-w-md self-center space-y-3">
          <Button
            title={displayedOtp || booking?.has_active_otp ? 'Regenerate 6-Digit Code' : 'Generate 6-Digit Code'}
            variant="secondary"
            isLoading={generateOtpMutation.isPending}
            onPress={handleGenerateOtp}
          />
          {!IS_MOCK_MODE && (
            <TouchableOpacity
              onPress={() => void refetch()}
              className="flex-row items-center justify-center py-3"
            >
              <RefreshCw size={16} color="#FFFFFF" className="mr-2" />
              <Text variant="subtext" className="text-white font-semibold">
                Refresh Booking Status
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}
