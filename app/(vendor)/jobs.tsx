import { View, SafeAreaView, FlatList, TouchableOpacity } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { useRouter } from 'expo-router';
import { MapPin, CalendarDays } from 'lucide-react-native';

export default function VendorJobsScreen() {
  const router = useRouter();

  const jobs = [
    { 
      id: 'job-1', 
      service: 'AC Service', 
      society: 'Green Valley Residency', 
      units: '27 Units', 
      status: 'Started', 
      date: 'Today, 22 Sep' 
    },
    { 
      id: 'job-2', 
      service: 'Pest Control', 
      society: 'Purva Riviera', 
      units: '14 Units', 
      status: 'Scheduled', 
      date: 'Thu, 26 Sep'
    }
  ];

  return (
    <SafeAreaView className="flex-1 bg-background relative">
      <View className="px-4 sm:px-6 pt-6 pb-4 mt-2 border-b border-border bg-surface">
        <View className="w-full max-w-[960px] self-center">
          <Text variant="h2" className="font-bold">Active Jobs</Text>
        </View>
      </View>

      <FlatList
        data={jobs}
        keyExtractor={item => item.id}
        contentContainerStyle={{ padding: 16, paddingBottom: 24, width: '100%', maxWidth: 960, alignSelf: 'center' }}
        renderItem={({ item }) => (
          <TouchableOpacity activeOpacity={0.8} onPress={() => router.push(`/(vendor)/job/${item.id}`)}>
            <Card className="mb-4">
              <View className="flex-row justify-between items-start mb-2">
                <Text variant="h3" className="font-semibold flex-1 mr-2">{item.service}</Text>
                <StatusPill 
                  status={item.status} 
                  variant={item.status === 'Started' ? 'brand' : 'default'} 
                />
              </View>
              
              <View className="flex-row items-center mb-1 mt-1">
                <MapPin size={14} color="#727272" className="mr-2" />
                <Text variant="body" className="text-secondaryText font-medium">{item.society}</Text>
              </View>
              
              <View className="flex-row justify-between items-end mt-4 pt-3 border-t border-border">
                <View className="flex-row items-center">
                  <CalendarDays size={14} color="#182B3A" className="mr-2" />
                  <Text variant="subtext" className="font-semibold">{item.date}</Text>
                </View>
                <Text variant="body" className="font-bold">{item.units}</Text>
              </View>
            </Card>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View className="items-center mt-12">
            <Text variant="subtext" className="text-secondaryText">No active jobs right now.</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}
