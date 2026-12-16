import { View, SafeAreaView, TextInput, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useState } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuthStore } from '../../stores/auth';

export default function ResidenceDetailsScreen() {
  const router = useRouter();
  const { societyId } = useLocalSearchParams();
  const { updateUser } = useAuthStore();
  const [block, setBlock] = useState('');
  const [flat, setFlat] = useState('');

  const handleJoin = () => {
    if (!block || !flat) return;
    
    // In real app, call API to join society
    updateUser({
      societyId: societyId as string,
      residenceDetails: { block: block.trim(), flat: flat.trim() }
    });
    
    // On success, redirect to home
    router.replace('/(tabs)/home');
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-6 pt-12"
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 24, width: '100%', maxWidth: 640, alignSelf: 'center' }}
          keyboardShouldPersistTaps="handled"
        >
          <Text variant="h2" weight="bold" className="mb-2">
            Residence Details
          </Text>
          
          <Text variant="subtext" className="mb-8">
            Green Valley Residency
          </Text>

          <View className="space-y-4 mb-8">
            <View>
              <Text variant="body" weight="medium" className="mb-2">Tower / Block</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                placeholder="e.g. A, B, or Tower 1"
                placeholderTextColor="#121212"
                value={block}
                onChangeText={setBlock}
              />
            </View>

            <View>
              <Text variant="body" weight="medium" className="mb-2">Flat Number</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                placeholder="e.g. 402"
                placeholderTextColor="#121212"
                value={flat}
                onChangeText={setFlat}
              />
            </View>
          </View>

          <View className="flex-1 justify-end pb-4">
            <Button 
              title="Join Community" 
              onPress={handleJoin} 
              disabled={!block || !flat}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
