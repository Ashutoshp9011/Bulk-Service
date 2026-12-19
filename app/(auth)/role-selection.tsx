import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useRouter } from 'expo-router';
import { useAuthStore, UserRole } from '../../stores/auth';
import { useState } from 'react';
import { cn } from '../../utils/cn';
import { Users, BriefcaseBusiness } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../services/config';
import { getErrorMessage } from '../../services/api/client';

export default function RoleSelectionScreen() {
  const router = useRouter();
  const { updateUser, selectRole } = useAuthStore();
  const [selectedRole, setSelectedRole] = useState<UserRole>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleContinue = async () => {
    if (!selectedRole) return;
    setErrorMessage(null);

    if (IS_MOCK_MODE) {
      updateUser({ role: selectedRole, roleSelected: true });
      router.replace(
        selectedRole === 'resident' ? '/(auth)/find-society' : '/(auth)/vendor-setup'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      await selectRole(selectedRole);
      router.replace(
        selectedRole === 'resident' ? '/(auth)/find-society' : '/(auth)/vendor-setup'
      );
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to save role selection.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-6 pt-12"
        contentContainerStyle={{
          flexGrow: 1,
          paddingBottom: 24,
          width: '100%',
          maxWidth: 720,
          alignSelf: 'center',
        }}
      >
        <Text variant="h2" weight="bold" className="mb-8">
          How will you use the app?
        </Text>

        <View className="flex-1 space-y-4 mb-6">
          <TouchableOpacity
            activeOpacity={0.8}
            disabled={isSubmitting}
            onPress={() => setSelectedRole('resident')}
            className={cn(
              'p-6 rounded-2xl border-2 mb-4',
              selectedRole === 'resident' ? 'border-brand bg-white' : 'border-border bg-surface'
            )}
          >
            <View className="flex-row items-center mb-2">
              <Users size={24} color={selectedRole === 'resident' ? '#182B3A' : '#727272'} />
              <Text variant="h3" weight="semibold" className="ml-3">Resident</Text>
            </View>
            <Text variant="subtext">
              Find and join bulk service deals in your community.
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            disabled={isSubmitting}
            onPress={() => setSelectedRole('vendor')}
            className={cn(
              'p-6 rounded-2xl border-2',
              selectedRole === 'vendor' ? 'border-brand bg-white' : 'border-border bg-surface'
            )}
          >
            <View className="flex-row items-center mb-2">
              <BriefcaseBusiness size={24} color={selectedRole === 'vendor' ? '#182B3A' : '#727272'} />
              <Text variant="h3" weight="semibold" className="ml-3">Service Provider</Text>
            </View>
            <Text variant="subtext">
              Quote for community service opportunities.
            </Text>
          </TouchableOpacity>
        </View>

        {errorMessage && (
          <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
            <Text variant="subtext" className="text-error text-center">
              {errorMessage}
            </Text>
          </View>
        )}

        <Button
          title="Continue"
          onPress={handleContinue}
          isLoading={isSubmitting}
          disabled={!selectedRole}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
