import { View, SafeAreaView, ScrollView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { TrendingDown } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../stores/auth';
import { MOCK_BATCHES, MOCK_COMMUNITY_SAVINGS, MOCK_SOCIETIES } from '../../services/mock/data';

export default function ResidentHomeScreen() {
  const router = useRouter();
  const { user } = useAuthStore();
  const isMockMode = process.env.EXPO_PUBLIC_USE_MOCK_DATA === 'true';

  const societyName =
    MOCK_SOCIETIES.find(s => s.id === user?.societyId)?.name || 'Green Valley Residency';

  // Fallback to static mock if not explicitly using mock mode (for pure UI testing)
  const activeBatch = isMockMode ? MOCK_BATCHES[0] : {
    id: 'batch-123',
    serviceName: 'AC SERVICE',
    joinedCount: 17,
    targetCount: 20,
    expectedRateRange: '₹450–₹520',
    typicalIndividualPrice: '₹650–₹750'
  };

  const communitySavings = isMockMode ? {
    amount: `₹${MOCK_COMMUNITY_SAVINGS.savings.toLocaleString()}`,
    description: 'Across completed community services.'
  } : {
    amount: '₹8,320',
    description: 'Across completed community services.'
  };

  const progressPercentage = (activeBatch.joinedCount / activeBatch.targetCount) * 100;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView className="flex-1 px-4 sm:px-6 pt-6" contentContainerStyle={{ paddingBottom: 40, width: '100%', maxWidth: 960, alignSelf: 'center' }}>
        <Text variant="subtext" className="mb-1">{societyName}</Text>
        <Text variant="h2" weight="bold" className="mb-6">Hello, {user?.name || 'Resident'}</Text>

        <Card className="mb-4">
          <Text variant="caption" weight="bold" className="text-secondaryText tracking-widest mb-4">
            {activeBatch.serviceName}
          </Text>

          <View className="mb-4">
            <Text variant="h3" weight="bold" className="mb-2">
              {activeBatch.joinedCount} of {activeBatch.targetCount} homes joined
            </Text>
            
            {/* Progress Bar */}
            <View className="h-2 bg-gray-100 rounded-full w-full mb-2 overflow-hidden">
              <View 
                className="h-full bg-positive rounded-full" 
                style={{ width: `${progressPercentage}%` }} 
              />
            </View>
            <Text variant="caption" className="text-secondaryText">
              {activeBatch.targetCount - activeBatch.joinedCount} more homes needed to reach the target
            </Text>
          </View>

          <View className="flex-row flex-wrap justify-between gap-2 mb-2">
            <Text variant="subtext">Expected community rate:</Text>
            <Text variant="body" weight="semibold" className="text-positive">{activeBatch.expectedRateRange}</Text>
          </View>
          <View className="flex-row flex-wrap justify-between gap-2 mb-6">
            <Text variant="subtext">Typical individual price:</Text>
            <Text variant="body" className="text-secondaryText line-through">{activeBatch.typicalIndividualPrice}</Text>
          </View>

          <Button 
            title="View Batch" 
            onPress={() => router.push(`/(resident)/batch/${activeBatch.id}`)}
          />
        </Card>

        <Button 
          title="Browse Batches" 
          variant="secondary"
          onPress={() => router.push('/(tabs)/batches')}
          className="mb-8"
        />

        {/* Community Savings Module */}
        <Card elevated={false} className="bg-brand border-0 rounded-3xl p-6">
          <View className="w-12 h-12 bg-white/10 rounded-full items-center justify-center mb-4">
            <TrendingDown size={24} color="#FFFFFF" />
          </View>
          <Text variant="h2" weight="bold" className="text-white mb-2 leading-tight">
            Green Valley saved {communitySavings.amount} together
          </Text>
          <Text variant="subtext" className="text-gray-300">
            {communitySavings.description}
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}
