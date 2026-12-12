import { View, SafeAreaView, ScrollView, TouchableOpacity } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Users, Zap, CalendarClock } from 'lucide-react-native';

export default function OpportunityDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  // Mock data
  const opportunity = {
    serviceName: 'AC Service',
    societyName: 'Green Valley Residency',
    location: 'Sector 54, Gurgaon',
    totalUnits: 27,
    homes: 18,
    expectedRateRange: '₹450–₹520 / AC',
    serviceWindow: '22–24 Sep',
    deadline: '20 Sep · 8:00 PM',
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">{opportunity.serviceName}</Text>
          <Text variant="caption">{opportunity.societyName}</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 100, width: '100%', maxWidth: 880, alignSelf: 'center' }}>
        
        <View className="mb-6">
          <Text variant="h2" className="font-bold mb-2 text-brand">Bulk Opportunity</Text>
          <Text variant="body" className="text-secondaryText">
            Submit a competitive quote to win this community batch.
          </Text>
        </View>

        <Card className="mb-6 py-6 items-center">
          <Text variant="subtext" className="text-secondaryText mb-2 uppercase tracking-wider font-semibold">
            Total Demand
          </Text>
          <Text className="text-5xl font-black text-brand tracking-tight mb-2">
            {opportunity.totalUnits}
          </Text>
          <Text variant="body" className="font-semibold">AC Units across {opportunity.homes} homes</Text>
        </Card>

        <Text variant="h3" className="font-bold mb-4">Requirements</Text>

        <Card className="mb-6">
          <View className="flex-row items-center mb-6">
            <View className="w-10 h-10 rounded-full bg-surface border border-border items-center justify-center mr-4">
              <Zap size={20} color="#182B3A" />
            </View>
            <View>
              <Text variant="subtext" className="text-secondaryText mb-0.5">Expected Rate</Text>
              <Text variant="body" className="font-semibold">{opportunity.expectedRateRange}</Text>
            </View>
          </View>

          <View className="flex-row items-center mb-6">
            <View className="w-10 h-10 rounded-full bg-surface border border-border items-center justify-center mr-4">
              <CalendarClock size={20} color="#182B3A" />
            </View>
            <View>
              <Text variant="subtext" className="text-secondaryText mb-0.5">Service Window</Text>
              <Text variant="body" className="font-semibold">{opportunity.serviceWindow}</Text>
            </View>
          </View>

          <View className="flex-row items-center">
            <View className="w-10 h-10 rounded-full bg-surface border border-border items-center justify-center mr-4">
              <Users size={20} color="#182B3A" />
            </View>
            <View>
              <Text variant="subtext" className="text-secondaryText mb-0.5">Quote Deadline</Text>
              <Text variant="body" className="font-semibold text-error">{opportunity.deadline}</Text>
            </View>
          </View>
        </Card>

      </ScrollView>

      {/* Fixed Bottom Action */}
      <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 pb-8 shadow-sm">
        <Button 
          title="Submit Quote" 
          onPress={() => router.push(`/(vendor)/opportunity/${id}/quote`)}
        />
      </View>
    </SafeAreaView>
  );
}
