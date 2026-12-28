import { View, SafeAreaView, ScrollView, ActivityIndicator } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { CheckCircle2, Clock, MapPin } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../services/config';
import { useAuthStore } from '../../stores/auth';
import { useBatchesQuery } from '../../services/api/hooks';
import { formatDateTimeLabel } from '../../utils/format';

export default function ActivityScreen() {
  const { user } = useAuthStore();
  const { data: remoteBatches, isLoading } = useBatchesQuery(user?.societyId);

  const notifications = IS_MOCK_MODE
    ? [
        {
          id: '1',
          title: 'Vendor selected',
          message: 'CoolCare will service the AC batch.',
          time: '10 min ago',
          icon: <CheckCircle2 size={24} color="#35765A" />,
        },
        {
          id: '2',
          title: 'Select your slot',
          message: 'Service scheduling is available for AC Service.',
          time: '1 hour ago',
          icon: <Clock size={24} color="#182B3A" />,
        },
        {
          id: '3',
          title: 'Target reached',
          message: '20 homes have joined the AC Service batch!',
          time: 'Yesterday',
          icon: <MapPin size={24} color="#182B3A" />,
        },
      ]
    : (remoteBatches ?? []).map((b) => ({
        id: b._id,
        title:
          b.status === 'VENDOR_SELECTED'
            ? 'Vendor selected'
            : b.joined_count >= b.target_count
            ? 'Target reached'
            : `${b.service_name} batch active`,
        message: `${b.joined_count} of ${b.target_count} homes joined (${b.total_units} units).`,
        time: formatDateTimeLabel(b.created_at),
        icon:
          b.status === 'VENDOR_SELECTED' ? (
            <CheckCircle2 size={24} color="#35765A" />
          ) : (
            <Clock size={24} color="#182B3A" />
          ),
      }));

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
        {!IS_MOCK_MODE && isLoading ? (
          <View className="items-center mt-12">
            <ActivityIndicator size="large" color="#182B3A" />
          </View>
        ) : notifications.length === 0 ? (
          <Card className="mt-4 items-center py-8">
            <Text variant="body" className="text-secondaryText text-center">
              No batch activity in your society yet.
            </Text>
          </Card>
        ) : (
          notifications.map((notif) => (
            <Card key={notif.id} className="mb-3 flex-row items-center py-4">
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
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
