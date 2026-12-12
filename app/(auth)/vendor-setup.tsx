import { View, SafeAreaView, TextInput, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../stores/auth';

export default function VendorSetupScreen() {
  const router = useRouter();
  const { updateUser } = useAuthStore();
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [teamSize, setTeamSize] = useState('');

  const handleSubmit = () => {
    // Basic validation
    if (!businessName || !phone || !city) return;
    
    // In a real app, call API to save vendor profile and wait for verification
    
    router.replace('/(auth)/verification-pending');
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-6 pt-12"
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 40, width: '100%', maxWidth: 640, alignSelf: 'center' }}
          keyboardShouldPersistTaps="handled"
        >
        <Text variant="h2" weight="bold" className="mb-2">
          Vendor Profile
        </Text>
        
        <Text variant="subtext" className="mb-8">
          Tell us about your service business.
        </Text>

        <View className="space-y-4 mb-8">
          <View>
            <Text variant="body" weight="medium" className="mb-2">Business Name</Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
              placeholder="e.g. CoolCare Services"
              placeholderTextColor="#727272"
              value={businessName}
              onChangeText={setBusinessName}
            />
          </View>

          <View>
            <Text variant="body" weight="medium" className="mb-2">Contact Phone</Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
              placeholder="e.g. +91 9876543210"
              placeholderTextColor="#727272"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
          </View>

          <View>
            <Text variant="body" weight="medium" className="mb-2">City</Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
              placeholder="e.g. Pune"
              placeholderTextColor="#727272"
              value={city}
              onChangeText={setCity}
            />
          </View>

          <View>
            <Text variant="body" weight="medium" className="mb-2">Team Size</Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
              placeholder="e.g. 5"
              placeholderTextColor="#727272"
              keyboardType="number-pad"
              value={teamSize}
              onChangeText={setTeamSize}
            />
          </View>
        </View>

        <Button 
          title="Submit Details" 
          onPress={handleSubmit} 
          disabled={!businessName || !phone || !city}
        />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
