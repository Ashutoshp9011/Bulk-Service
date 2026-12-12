import { View, SafeAreaView, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCircle2, Star, ShieldCheck } from 'lucide-react-native';

export default function ResidentFinalDealScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();

  // Mock data for this screen
  const deal = {
    serviceName: 'AC Service',
    vendorName: 'CoolCare Services',
    pricePerUnit: 450,
    rating: 4.8,
    warranty: '30-day warranty',
    userUnits: 2,
  };

  const total = deal.pricePerUnit * deal.userUnits;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 880, alignSelf: 'center' }}>
        
        <View className="items-center mb-8 mt-4">
          <View className="w-16 h-16 bg-positive/10 rounded-full items-center justify-center mb-4">
            <CheckCircle2 size={32} color="#35765A" />
          </View>
          <Text variant="h2" className="text-center font-bold mb-2">
            Community deal confirmed
          </Text>
          <Text variant="body" className="text-secondaryText text-center">
            Your coordinator has secured a vendor for the {deal.serviceName} batch.
          </Text>
        </View>

        <Card className="mb-6 border-positive/30 bg-positive/5">
          <Text variant="h3" className="font-bold mb-4">{deal.vendorName}</Text>
          
          <View className="flex-row items-center mb-3">
            <Text variant="h2" className="text-positive font-bold mr-2">
              ₹{deal.pricePerUnit}
            </Text>
            <Text variant="subtext" className="text-secondaryText">per AC</Text>
          </View>
          
          <View className="flex-row items-center mb-2">
            <Star size={16} color="#F59E0B" className="mr-2" />
            <Text variant="body">{deal.rating} rating</Text>
          </View>
          
          <View className="flex-row items-center">
            <ShieldCheck size={16} color="#35765A" className="mr-2" />
            <Text variant="body">{deal.warranty}</Text>
          </View>
        </Card>

        <Text variant="subtext" className="text-secondaryText mb-3 uppercase tracking-wider font-semibold ml-1">
          Your Requirement
        </Text>
        
        <Card className="mb-8">
          <View className="flex-row justify-between items-center mb-4">
            <Text variant="body">{deal.serviceName}</Text>
            <Text variant="body" className="font-semibold">{deal.userUnits} units</Text>
          </View>
          
          <View className="h-px bg-border w-full mb-4" />
          
          <View className="flex-row justify-between items-center">
            <Text variant="body" className="font-semibold">Estimated Total</Text>
            <Text variant="h3" className="font-bold">₹{total}</Text>
          </View>
        </Card>

      </ScrollView>

      <View className="p-4 bg-surface border-t border-border">
        <Button 
          title="Confirm Service" 
          onPress={() => router.push(`/(resident)/slot/${id}`)} 
          className="mb-3"
        />
        <Button 
          title="Leave Batch" 
          variant="outline"
          onPress={() => router.replace('/(tabs)/batches')} 
        />
      </View>
    </SafeAreaView>
  );
}
