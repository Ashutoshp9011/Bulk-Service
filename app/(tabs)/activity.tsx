import { View, SafeAreaView, ScrollView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { Bell, CheckCircle2, Clock, MapPin } from 'lucide-react-native';

export default function ActivityScreen() {
  const notifications = [
    {
      id: '1',
      title: 'Vendor selected',
      message: 'CoolCare will service the AC batch.',
      time: '10 min ago',
      icon: <CheckCircle2 size={24} color="#35765A" />
    },
    {
      id: '2',
      title: 'Select your slot',
      message: 'Service scheduling is available for AC Service.',
      time: '1 hour ago',
      icon: <Clock size={24} color="#182B3A" />
    },
    {
      id: '3',
      title: 'Target reached',
      message: '20 homes have joined the AC Service batch!',
      time: 'Yesterday',
      icon: <MapPin size={24} color="#182B3A" />
    }
  ];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-4 sm:px-6 py-4 bg-surface border-b border-border mb-2 mt-4">
        <View className="w-full max-w-[960px] self-center">
          <Text variant="h2" className="font-bold">Activity</Text>
        </View>
      </View>
      
      <ScrollView className="flex-1 px-4 sm:px-6 pt-2" contentContainerStyle={{ paddingBottom: 32, width: '100%', maxWidth: 960, alignSelf: 'center' }}>
        {notifications.map((notif) => (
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
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
