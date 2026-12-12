import { View, SafeAreaView, FlatList, TouchableOpacity } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { StatusPill } from '../../components/ui/StatusPill';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../stores/auth';
import { Plus } from 'lucide-react-native';
import { MOCK_BATCHES } from '../../services/mock/data';

export default function BatchesScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [activeTab, setActiveTab] = useState('Active');
  const tabs = ['Active', 'Upcoming', 'Completed'];
  
  const isMockMode = process.env.EXPO_PUBLIC_USE_MOCK_DATA === 'true';

  const batches = isMockMode ? MOCK_BATCHES.map(b => ({
    id: b.id,
    service: b.serviceName,
    status: b.status === 'COLLECTING' ? 'Collecting demand' : 'Vendor selected',
    count: `${b.joinedCount} / ${b.targetCount} homes`,
    date: b.status === 'COLLECTING' ? `Closes ${b.joinDeadline}` : `Service on ${b.serviceWindow}`,
    tab: b.status === 'COLLECTING' ? 'Active' : 'Upcoming'
  })) : [
    { id: '1', service: 'AC Service', status: 'Collecting demand', count: '17 / 20 homes', date: 'Closes 20 Sep', tab: 'Active' },
    { id: '2', service: 'Pest Control', status: 'Vendor selected', count: '24 homes', date: 'Service on 25 Sep', tab: 'Upcoming' }
  ];

  return (
    <SafeAreaView className="flex-1 bg-background relative">
      <View className="px-4 sm:px-6 pt-6 pb-2 mt-2 w-full max-w-[960px] self-center">
        <Text variant="h2" className="mb-4 font-bold">Community Batches</Text>
        
        {/* Segmented Control */}
        <View className="flex-row bg-[#E9E9E6] rounded-lg p-1 mb-6">
          {tabs.map(tab => (
            <TouchableOpacity
              key={tab}
              activeOpacity={0.8}
              onPress={() => setActiveTab(tab)}
              className={`flex-1 py-2 items-center rounded-md ${activeTab === tab ? 'bg-surface shadow-sm' : ''}`}
            >
              <Text variant="subtext" className={activeTab === tab ? 'font-semibold text-primaryText' : 'font-medium'}>
                {tab}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <FlatList
        data={batches.filter(b => b.tab === activeTab)}
        keyExtractor={item => item.id}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 100, width: '100%', maxWidth: 960, alignSelf: 'center' }}
        renderItem={({ item }) => (
          <TouchableOpacity activeOpacity={0.8} onPress={() => router.push(`/(resident)/batch/${item.id}`)}>
            <Card className="mb-4">
              <View className="flex-row justify-between items-start mb-2">
                <Text variant="h3" className="font-semibold flex-1 mr-2">{item.service}</Text>
                <StatusPill status={item.status} variant={item.status === 'Vendor selected' ? 'success' : 'default'} />
              </View>
              <Text variant="body" className="mb-1 text-secondaryText">{item.count}</Text>
              <Text variant="subtext" className="text-secondaryText font-medium">{item.date}</Text>
            </Card>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View className="items-center mt-12">
            <Text variant="subtext" className="text-secondaryText">No {activeTab.toLowerCase()} community services right now.</Text>
          </View>
        }
      />

      {user?.isCoordinator && (
        <TouchableOpacity 
          className="absolute bottom-6 right-6 bg-brand h-14 rounded-full flex-row items-center justify-center px-6 shadow-lg"
          activeOpacity={0.8}
          onPress={() => router.push('/(resident)/create-batch/1')}
        >
          <Plus size={24} color="#FFFFFF" className="mr-2" />
          <Text variant="body" className="text-white font-bold">Create</Text>
        </TouchableOpacity>
      )}
    </SafeAreaView>
  );
}
