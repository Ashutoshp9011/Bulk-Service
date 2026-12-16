import { View, SafeAreaView, ScrollView, TouchableOpacity, Share } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusPill } from '../../../components/ui/StatusPill';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Users, Receipt, CalendarClock } from 'lucide-react-native';
import { useAuthStore } from '../../../stores/auth';
import { MOCK_BATCHES } from '../../../services/mock/data';
import { showNotice } from '../../../utils/alert';

export default function BatchDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { user } = useAuthStore();

  const isCoordinator = user?.isCoordinator;
  const isMockMode = process.env.EXPO_PUBLIC_USE_MOCK_DATA === 'true';
  const mockBatch = isMockMode ? MOCK_BATCHES.find(b => b.id === id) || MOCK_BATCHES[0] : null;

  const batch = mockBatch ? {
    serviceName: mockBatch.serviceName,
    societyName: mockBatch.societyName,
    status: mockBatch.status === 'COLLECTING' ? 'Collecting Demand' : 'Vendor Selected',
    joinedCount: mockBatch.joinedCount,
    targetCount: mockBatch.targetCount,
    expectedRateRange: `${mockBatch.expectedRateRange} / unit`,
    typicalIndividualPrice: mockBatch.typicalIndividualPrice,
    joinDeadline: mockBatch.joinDeadline,
    serviceWindow: mockBatch.serviceWindow,
    totalUnits: mockBatch.totalUnits,
    vendorsInterested: 4
  } : {
    serviceName: 'AC Service',
    societyName: 'Green Valley Residency',
    status: 'Collecting Demand',
    joinedCount: 17,
    targetCount: 20,
    expectedRateRange: '₹450–₹520 / AC',
    typicalIndividualPrice: '₹650–₹750',
    joinDeadline: '20 Sep · 8:00 PM',
    serviceWindow: '22–24 Sep',
    totalUnits: 27,
    vendorsInterested: 4
  };

  const progressPercentage = (batch.joinedCount / batch.targetCount) * 100;

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Join our community AC Service batch at ${batch.societyName} to get a bulk discount! ${batch.joinedCount}/${batch.targetCount} homes joined.`,
      });
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background relative">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">{batch.serviceName}</Text>
          <Text variant="caption">{batch.societyName}</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 100, width: '100%', maxWidth: 960, alignSelf: 'center' }}>
        <StatusPill status={batch.status} className="mb-6" />

        {isCoordinator && (
          <View className="mb-8">
            <Text variant="h3" className="font-bold mb-4">Coordinator Overview</Text>
            <View className="flex-row justify-between mb-4">
              <View className="bg-surface p-4 rounded-xl border border-border flex-1 mr-2 items-center">
                <Text variant="h2" className="font-bold text-brand">{batch.joinedCount}</Text>
                <Text variant="subtext" className="text-secondaryText mt-1">Homes</Text>
              </View>
              <View className="bg-surface p-4 rounded-xl border border-border flex-1 mx-1 items-center">
                <Text variant="h2" className="font-bold text-brand">{batch.totalUnits}</Text>
                <Text variant="subtext" className="text-secondaryText mt-1">Units</Text>
              </View>
              <View className="bg-surface p-4 rounded-xl border border-border flex-1 ml-2 items-center">
                <Text variant="h2" className="font-bold text-brand">{batch.vendorsInterested}</Text>
                <Text variant="subtext" className="text-secondaryText mt-1">Quotes</Text>
              </View>
            </View>

            <View className="space-y-3">
              <TouchableOpacity 
                activeOpacity={0.7}
                onPress={() => router.push(`/(resident)/batch/${id}/participants`)}
                className="flex-row items-center bg-surface p-4 rounded-xl border border-border"
              >
                <Users size={20} color="#182B3A" className="mr-3" />
                <Text variant="body" className="font-medium flex-1">Participants</Text>
              </TouchableOpacity>
              
              <TouchableOpacity 
                activeOpacity={0.7}
                onPress={() => router.push(`/(resident)/batch/${id}/quotes`)}
                className="flex-row items-center bg-brand/5 p-4 rounded-xl border border-brand/20"
              >
                <Receipt size={20} color="#182B3A" className="mr-3" />
                <Text variant="body" className="font-medium flex-1 text-brand">Vendor Quotes</Text>
                <View className="bg-brand px-2 py-0.5 rounded-full">
                  <Text variant="caption" className="text-white font-bold">{batch.vendorsInterested} New</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity 
                activeOpacity={0.7}
                onPress={() => showNotice('Edit Deadline', `Current deadline: ${batch.joinDeadline}`)}
                className="flex-row items-center bg-surface p-4 rounded-xl border border-border"
              >
                <CalendarClock size={20} color="#182B3A" className="mr-3" />
                <Text variant="body" className="font-medium flex-1">Edit Deadline</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        <Text variant="h3" className="font-bold mb-4">Demand progress</Text>
        <Card className="mb-6">
          <Text variant="body" className="font-semibold mb-2">
            {batch.joinedCount} / {batch.targetCount} homes
          </Text>
          <View className="h-2 bg-[#E9E9E6] rounded-full w-full mb-2 overflow-hidden">
            <View 
              className="h-full bg-positive rounded-full" 
              style={{ width: `${progressPercentage}%` }} 
            />
          </View>
          <Text variant="subtext" className="text-secondaryText">
            {batch.targetCount - batch.joinedCount} more homes needed
          </Text>
        </Card>

        <Text variant="h3" className="font-bold mb-4">Pricing</Text>
        <Card className="mb-6">
          <View className="flex-row justify-between mb-3 pb-3 border-b border-border">
            <Text variant="body">Expected</Text>
            <Text variant="body" className="font-bold text-positive">{batch.expectedRateRange}</Text>
          </View>
          <View className="flex-row justify-between">
            <Text variant="subtext" className="text-secondaryText">Typical individual price</Text>
            <Text variant="subtext" className="text-secondaryText line-through">{batch.typicalIndividualPrice}</Text>
          </View>
        </Card>

        <Text variant="h3" className="font-bold mb-4">Timeline</Text>
        <Card className="mb-6">
          <View className="flex-row justify-between mb-3">
            <Text variant="body" className="text-secondaryText">Join before</Text>
            <Text variant="body" className="font-medium">{batch.joinDeadline}</Text>
          </View>
          <View className="flex-row justify-between">
            <Text variant="body" className="text-secondaryText">Service window</Text>
            <Text variant="body" className="font-medium">{batch.serviceWindow}</Text>
          </View>
        </Card>
      </ScrollView>

      {/* Fixed Bottom Action */}
      {!isCoordinator && (
        <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 flex-row items-center justify-between shadow-sm">
          <TouchableOpacity onPress={handleShare} className="py-3.5 px-6 rounded-xl border border-border mr-3 bg-background">
            <Text variant="body" className="font-medium">Share</Text>
          </TouchableOpacity>
          <Button 
            title="Join Batch" 
            onPress={() => router.push(`/(resident)/join/${id}`)}
            className="flex-1"
          />
        </View>
      )}
    </SafeAreaView>
  );
}
