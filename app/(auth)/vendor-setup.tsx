import { View, SafeAreaView, TextInput, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuthStore } from '../../stores/auth';
import { IS_MOCK_MODE } from '../../services/config';
import { useUpdateProfileMutation } from '../../services/api/hooks';
import { getErrorMessage } from '../../services/api/client';

export default function VendorSetupScreen() {
  const router = useRouter();
  const { user, updateUser } = useAuthStore();
  const [businessName, setBusinessName] = useState(user?.businessName || user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [city, setCity] = useState(user?.city || '');
  const [teamSize, setTeamSize] = useState(user?.teamSize ? String(user.teamSize) : '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const updateProfileMutation = useUpdateProfileMutation();

  const handleSubmit = async () => {
    const trimmedName = businessName.trim();
    const trimmedPhone = phone.trim();
    const trimmedCity = city.trim();
    if (!trimmedName || !trimmedPhone || !trimmedCity) return;

    let parsedTeamSize: number | undefined;
    if (teamSize.trim()) {
      const n = Number.parseInt(teamSize.trim(), 10);
      if (!Number.isFinite(n) || n < 1) {
        setErrorMessage('Team size must be a positive whole number.');
        return;
      }
      parsedTeamSize = n;
    }

    setErrorMessage(null);
    if (IS_MOCK_MODE) {
      updateUser({
        name: trimmedName,
        businessName: trimmedName,
        phone: trimmedPhone,
        city: trimmedCity,
        teamSize: parsedTeamSize ?? null,
      });
      router.replace('/(auth)/verification-pending');
      return;
    }

    try {
      const updated = await updateProfileMutation.mutateAsync({
        name: trimmedName,
        business_name: trimmedName,
        phone: trimmedPhone,
        city: trimmedCity,
        ...(parsedTeamSize !== undefined ? { team_size: parsedTeamSize } : {}),
      });
      if (updated.is_verified) {
        router.replace('/(vendor)/opportunities');
      } else {
        router.replace('/(auth)/verification-pending');
      }
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to save vendor profile.'));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-6 pt-12"
          contentContainerStyle={{
            flexGrow: 1,
            paddingBottom: 40,
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
          }}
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

          {errorMessage && (
            <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
              <Text variant="subtext" className="text-error text-center">
                {errorMessage}
              </Text>
            </View>
          )}

          <Button
            title="Submit Details"
            onPress={handleSubmit}
            isLoading={updateProfileMutation.isPending}
            disabled={!businessName.trim() || !phone.trim() || !city.trim()}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
