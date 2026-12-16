import { View, SafeAreaView, FlatList, TouchableOpacity } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { useRouter } from 'expo-router';
import { MOCK_VENDOR_OPPORTUNITIES } from '../../services/mock/data';

export default function VendorOpportunitiesScreen() {
  const router = useRouter();
  const isMockMode = process.env.EXPO_PUBLIC_USE_MOCK_DATA === 'true';

  const mockOpportunities = isMockMode ? MOCK_VENDOR_OPPORTUNITIES : [
    {
      id: '1',
      service: 'AC SERVICE',
      society: 'Green Valley Residency',
      location: 'Baner',
      pincode: '411045',
      homes: 21,
      units: '32 AC units',
      closingIn: '6h'
    }
  ];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="px-4 sm:px-6 pt-6 pb-4 border-b border-border bg-surface">
        <View className="w-full max-w-[960px] self-center">
          <Text variant="h2" weight="bold">Opportunities</Text>
        </View>
      </View>
      
      <FlatList
        data={mockOpportunities}
        keyExtractor={item => item.id}
        contentContainerStyle={{ padding: 16, width: '100%', maxWidth: 960, alignSelf: 'center' }}
        renderItem={({ item }) => (
          <TouchableOpacity activeOpacity={0.8} onPress={() => router.push(`/(vendor)/opportunity/${item.id}`)}>
            <Card className="mb-4">
              <Text variant="caption" weight="bold" className="text-secondaryText tracking-widest mb-3">
                {item.service}
              </Text>
              
              <Text variant="h3" weight="bold" className="mb-1">{item.society}</Text>
              <Text variant="subtext" className="mb-4">{item.location} • {item.pincode}</Text>
              
              <View className="flex-row flex-wrap justify-between gap-2 mb-4 pb-4 border-b border-border">
                <View>
                  <Text variant="h3" weight="bold">{item.homes}</Text>
                  <Text variant="caption" className="text-secondaryText">homes</Text>
                </View>
                <View>
                  <Text variant="h3" weight="bold">{item.units}</Text>
                </View>
                <View>
                  <Text variant="h3" weight="bold" className="text-brand">Closes in {item.closingIn}</Text>
                </View>
              </View>

              <Text variant="body" weight="semibold" className="text-brand text-center">View Opportunity</Text>
            </Card>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}
