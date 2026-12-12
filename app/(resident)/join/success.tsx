import { View, SafeAreaView, Share, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { useRouter } from 'expo-router';
import { CircleCheck } from 'lucide-react-native';

export default function JoinSuccessScreen() {
  const router = useRouter();

  // Mock data
  const joinedCount = 18;
  const targetCount = 20;

  const handleShare = async () => {
    try {
      await Share.share({
        message: `I just joined the AC Service batch! We only need ${targetCount - joinedCount} more homes to get the bulk discount. Join now!`,
      });
    } catch (error) {
      console.error(error);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32, width: '100%', maxWidth: 560, alignSelf: 'center' }}
      >
        <CircleCheck size={64} color="#35765A" className="mb-6" />
        
        <Text variant="h2" weight="bold" className="text-center mb-4">
          You're in
        </Text>
        
        <Text variant="body" className="text-center text-secondaryText mb-8">
          {joinedCount} homes have joined the AC service batch.
        </Text>

        <View className="w-full bg-surface p-4 rounded-xl border border-border mb-12">
          <Text variant="body" weight="semibold" className="text-center mb-2">
            {joinedCount} / {targetCount}
          </Text>
          <Text variant="subtext" className="text-center">
            {targetCount - joinedCount} more homes are needed to reach the target.
          </Text>
        </View>

        <View className="w-full space-y-4">
          <Button 
            title="Invite Neighbour" 
            onPress={handleShare}
            className="mb-4"
          />
          <Button 
            title="Done" 
            variant="secondary"
            onPress={() => router.replace('/(tabs)/home')} 
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
