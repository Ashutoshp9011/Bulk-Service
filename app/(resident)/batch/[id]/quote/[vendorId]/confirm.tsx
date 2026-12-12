import { View, SafeAreaView, ScrollView } from 'react-native';
import { Text } from '../../../../../../components/ui/Text';
import { Button } from '../../../../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCircle2, ShieldAlert } from 'lucide-react-native';

export default function VendorSelectionConfirmScreen() {
  const router = useRouter();

  const handleConfirm = () => {
    // Navigate back to the batches tab
    router.replace('/(tabs)/batches');
  };

  return (
    <SafeAreaView className="flex-1 bg-brand">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingVertical: 24, alignItems: 'center', justifyContent: 'center' }}
      >
        <View className="w-full max-w-xl items-center">
        <View className="w-20 h-20 bg-white/10 rounded-full items-center justify-center mb-8">
          <ShieldAlert size={40} color="#FFFFFF" />
        </View>

        <Text variant="h2" className="text-white text-center font-bold mb-4">
          Award Batch
        </Text>
        
        <Text variant="body" className="text-white/80 text-center mb-8 text-lg">
          You are about to select <Text className="font-bold text-white">CoolCare Services</Text> as the official vendor for the AC Service batch.
        </Text>

        <View className="bg-white/10 p-6 rounded-2xl w-full border border-white/20">
          <Text variant="body" className="text-white font-medium text-center leading-relaxed">
            This action will notify all 17 participating residents to confirm their final deals. This cannot be undone.
          </Text>
        </View>
        </View>
      </ScrollView>
      
      <View className="p-4 bg-brand pb-8">
        <View className="w-full max-w-4xl self-center">
        <Button 
          title="Confirm & Award" 
          variant="secondary"
          onPress={handleConfirm}
          className="mb-3"
        />
        <Button 
          title="Cancel" 
          onPress={() => router.back()}
          className="bg-transparent border-white/30"
          textStyle={{ color: '#FFFFFF' }}
        />
        </View>
      </View>
    </SafeAreaView>
  );
}
