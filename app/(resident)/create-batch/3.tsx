import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';

export default function CreateBatchStep3() {
  const router = useRouter();

  const handlePublish = () => {
    // API call to publish batch
    // Redirect to the created batch detail screen
    router.replace('/(tabs)/batches'); 
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <Text variant="h3" weight="semibold">Create community batch</Text>
      </View>
      <View className="px-4 py-2 bg-gray-100">
        <Text variant="caption" weight="medium" className="text-secondaryText">Progress: 3 of 3</Text>
      </View>

      <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 800, alignSelf: 'center' }}>
        <Text variant="h2" weight="bold" className="mb-6">Review & Publish</Text>

        <Card className="mb-6">
          <Text variant="h3" weight="bold" className="mb-1">AC Service</Text>
          <Text variant="subtext" className="mb-4 pb-4 border-b border-border">Standard Service</Text>

          <View className="flex-row justify-between mb-3">
            <Text variant="body" className="text-secondaryText">Minimum</Text>
            <Text variant="body" weight="medium">20 homes</Text>
          </View>
          
          <View className="flex-row justify-between mb-3">
            <Text variant="body" className="text-secondaryText">Join before</Text>
            <Text variant="body" weight="medium">20 Sep · 8:00 PM</Text>
          </View>

          <View className="flex-row justify-between">
            <Text variant="body" className="text-secondaryText">Service window</Text>
            <Text variant="body" weight="medium">22–24 Sep</Text>
          </View>
        </Card>
      </ScrollView>

      <View className="p-4 pb-8 bg-surface border-t border-border">
        <Button 
          title="Publish Batch" 
          onPress={handlePublish} 
        />
      </View>
    </SafeAreaView>
  );
}
