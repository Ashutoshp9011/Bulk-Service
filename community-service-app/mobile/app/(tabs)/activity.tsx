import { View, SafeAreaView, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { useRouter } from 'expo-router';
import { CheckCircle2, Clock, MapPin } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../services/config';
import { useAuthStore } from '../../stores/auth';
import { useBatchesQuery, useBookingsQuery } from '../../services/api/hooks';
import { getErrorMessage } from '../../services/api/client';
import { formatDateTimeLabel } from '../../utils/format';

export default function ActivityScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const {
    data: remoteBatches,
    isLoading: batchesLoading,
    isError: batchesError,
    error: batchesErrObj,
    refetch: refetchBatches,
  } = useBatchesQuery(user?.societyId);
  const {
    data: remoteBookings,
    isLoading: bookingsLoading,
    refetch: refetchBookings,
  } = useBookingsQuery();

  const bookingNotifications = (remoteBookings ?? []).map((bk) => ({
    id: `booking-${bk._id}`,
    route: `/(resident)/booking/${bk._id}` as const,
    title:
      bk.status === 'COMPLETED'
        ? `${bk.service_name} completed`
        : bk.status === 'SCHEDULED' || bk.status === 'IN_PROGRESS'
        ? `${bk.service_name} scheduled`
        : `${bk.service_name} booking confirmed`,
    message:
      bk.status === 'CONFIRMED'
        ? 'Select an available time slot to schedule your visit.'
        : bk.status === 'COMPLETED'
        ? bk.has_rating
          ? 'Visit completed and rated.'
          : 'Visit completed. Tap to view savings or rate the vendor.'
        : 'Generate your 6-digit completion OTP when the vendor finishes on-site.',
    time: formatDateTimeLabel(bk.updated_at || bk.created_at),
    icon:
      bk.status === 'COMPLETED' ? (
        <CheckCircle2 size={24} color="#35765A" />
      ) : (
        <Clock size={24} color="#182B3A" />
      ),
  }));

  const batchNotifications = (remoteBatches ?? []).map((b) => ({
    id: `batch-${b._id}`,
    route: `/(resident)/batch/${b._id}` as const,
    title:
      b.status === 'VENDOR_SELECTED' || b.status === 'SCHEDULING'
        ? 'Vendor selected'
        : b.joined_count >= b.target_count
        ? 'Target reached'
        : `${b.service_name} batch active`,
    message: `${b.joined_count} of ${b.target_count} homes joined (${b.total_units} units).`,
    time: formatDateTimeLabel(b.created_at),
    icon:
      b.status === 'VENDOR_SELECTED' || b.status === 'SCHEDULING' ? (
        <CheckCircle2 size={24} color="#35765A" />
      ) : (
        <Clock size={24} color="#182B3A" />
      ),
  }));

  const notifications = IS_MOCK_MODE
    ? [
        {
          id: '1',
          route: null,
          title: 'Vendor selected',
          message: 'CoolCare will service the AC batch.',
          time: '10 min ago',
          icon: <CheckCircle2 size={24} color="#35765A" />,
        },
        {
          id: '2',
          route: null,
          title: 'Select your slot',
          message: 'Service scheduling is available for AC Service.',
          time: '1 hour ago',
          icon: <Clock size={24} color="#182B3A" />,
        },
        {
          id: '3',
          route: null,
          title: 'Target reached',
          message: '20 homes have joined the AC Service batch!',
          time: 'Yesterday',
          icon: <MapPin size={24} color="#182B3A" />,
        },
      ]
    : [...bookingNotifications, ...batchNotifications];

  const isLoading = !IS_MOCK_MODE && (batchesLoading || bookingsLoading);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-4 sm:px-6 py-4 bg-surface border-b border-border mb-2 mt-4">
        <View className="w-full max-w-[960px] self-center">
          <Text variant="h2" className="font-bold">Activity</Text>
        </View>
      </View>

      <ScrollView
        className="flex-1 px-4 sm:px-6 pt-2"
        contentContainerStyle={{ paddingBottom: 32, width: '100%', maxWidth: 960, alignSelf: 'center' }}
      >
        {isLoading ? (
          <View className="items-center mt-12">
            <ActivityIndicator size="large" color="#182B3A" />
          </View>
        ) : !IS_MOCK_MODE && batchesError ? (
          <Card className="mt-4 items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(batchesErrObj, 'Unable to load society activity.')}
            </Text>
            <Button
              title="Retry"
              variant="secondary"
              onPress={() => {
                void refetchBatches();
                void refetchBookings();
              }}
            />
          </Card>
        ) : notifications.length === 0 ? (
          <Card className="mt-4 items-center py-8">
            <Text variant="body" className="text-secondaryText text-center">
              No batch or booking activity in your society yet.
            </Text>
          </Card>
        ) : (
          notifications.map((notif) => (
            <TouchableOpacity
              key={notif.id}
              activeOpacity={notif.route ? 0.8 : 1}
              disabled={!notif.route}
              onPress={() => {
                if (notif.route) router.push(notif.route);
              }}
            >
              <Card className="mb-3 flex-row items-center py-4">
                <View className="mr-4 w-12 h-12 bg-background rounded-full items-center justify-center">
                  {notif.icon}
                </View>
                <View className="flex-1">
                  <Text variant="body" className="font-bold mb-1">{notif.title}</Text>
                  <Text variant="body" className="text-secondaryText mb-2 leading-tight">
                    {notif.message}
                  </Text>
                  <Text variant="subtext" className="text-secondaryText font-medium">
                    {notif.time}
                  </Text>
                </View>
              </Card>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
