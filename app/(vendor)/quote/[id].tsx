import { View, SafeAreaView, ScrollView, TouchableOpacity } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusPill } from '../../../components/ui/StatusPill';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, MessageSquare, AlertCircle } from 'lucide-react-native';

export default function QuoteStatusScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  // Mock data
  const quote = {
    service: 'AC Service',
    society: 'Green Valley Residency',
    status: 'Revision Requested',
    price: 450,
    teamSize: 4,
    completion: '2 days',
    warranty: '15 days',
    revisionMessage: "Could you lower the price slightly since we reached 27 units? Also looking for 30-day warranty."
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">Quote Status</Text>
          <Text variant="caption">{quote.society}</Text>
        </View>
      </View>

      <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 100, width: '100%', maxWidth: 880, alignSelf: 'center' }}>
        
        <View className="flex-row justify-between items-center mb-6">
          <Text variant="h2" className="font-bold">{quote.service}</Text>
          <StatusPill status={quote.status} variant="warning" />
        </View>

        {quote.status === 'Revision Requested' && (
          <Card className="mb-8 bg-[#FFF9C4]/30 border-[#FBC02D]/40 p-4">
            <View className="flex-row items-center mb-3">
              <AlertCircle size={18} color="#F57F17" className="mr-2" />
              <Text variant="body" className="font-bold text-[#F57F17]">Coordinator requested changes</Text>
            </View>
            <View className="bg-surface/60 p-3 rounded-lg border border-[#FBC02D]/20">
              <View className="flex-row items-start">
                <MessageSquare size={16} color="#727272" className="mr-2 mt-0.5" />
                <Text variant="body" className="flex-1 text-primaryText italic">
                  "{quote.revisionMessage}"
                </Text>
              </View>
            </View>
          </Card>
        )}

        <Text variant="h3" className="font-bold mb-4">Your Submitted Quote</Text>
        
        <Card className="mb-6 p-0 overflow-hidden">
          <View className="p-5 border-b border-border bg-surface">
            <Text variant="subtext" className="text-secondaryText mb-1 uppercase tracking-wider font-semibold">
              Price per unit
            </Text>
            <View className="flex-row items-baseline">
              <Text className="text-4xl font-black text-brand tracking-tight">₹{quote.price}</Text>
            </View>
          </View>
          
          <View className="p-5 bg-background">
            <View className="flex-row justify-between mb-4">
              <Text variant="body" className="text-secondaryText">Team Size</Text>
              <Text variant="body" className="font-semibold">{quote.teamSize} technicians</Text>
            </View>
            <View className="flex-row justify-between mb-4">
              <Text variant="body" className="text-secondaryText">Completion</Text>
              <Text variant="body" className="font-semibold">{quote.completion}</Text>
            </View>
            <View className="flex-row justify-between">
              <Text variant="body" className="text-secondaryText">Warranty</Text>
              <Text variant="body" className="font-semibold">{quote.warranty}</Text>
            </View>
          </View>
        </Card>

      </ScrollView>

      {/* Fixed Bottom Action */}
      {quote.status === 'Revision Requested' && (
        <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 pb-8 shadow-sm">
          <Button 
            title="Revise Quote" 
            onPress={() => router.push(`/(vendor)/opportunity/${id}/quote`)}
          />
        </View>
      )}
    </SafeAreaView>
  );
}
