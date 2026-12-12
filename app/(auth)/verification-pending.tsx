import { View, SafeAreaView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useRouter } from 'expo-router';
import { ShieldCheck } from 'lucide-react-native';

export default function VerificationPendingScreen() {
  const router = useRouter();

  const handleRefresh = () => {
    // Check verification status, then route
    // For MVP, if they somehow get verified here, they go to (vendor)
    router.replace('/(vendor)/opportunities');
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 items-center justify-center px-6 w-full max-w-[560px] self-center">
        <View className="w-16 h-16 bg-blue-50 rounded-full items-center justify-center mb-6">
          <ShieldCheck size={32} color="#182B3A" />
        </View>
        
        <Text variant="h2" weight="bold" className="text-center mb-4">
          Verification Pending
        </Text>
        
        <Text variant="body" className="text-center text-secondaryText mb-12">
          Your vendor profile needs verification before you can quote for community opportunities.
        </Text>

        <Button 
          title="Refresh Status" 
          variant="secondary"
          onPress={handleRefresh} 
        />
      </View>
    </SafeAreaView>
  );
}
