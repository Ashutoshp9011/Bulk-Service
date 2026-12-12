import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useRouter } from 'expo-router';
import { useAuthStore, UserRole } from '../../stores/auth';
import { useState } from 'react';
import { cn } from '../../utils/cn';
import { Users, BriefcaseBusiness } from 'lucide-react-native';

export default function RoleSelectionScreen() {
  const router = useRouter();
  const { updateUser } = useAuthStore();
  const [selectedRole, setSelectedRole] = useState<UserRole>(null);

  const handleContinue = () => {
    if (!selectedRole) return;
    
    updateUser({ role: selectedRole });
    
    if (selectedRole === 'resident') {
      router.replace('/(auth)/find-society');
    } else {
      router.replace('/(auth)/vendor-setup');
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-6 pt-12"
        contentContainerStyle={{ flexGrow: 1, paddingBottom: 24, width: '100%', maxWidth: 720, alignSelf: 'center' }}
      >
        <Text variant="h2" weight="bold" className="mb-8">
          How will you use the app?
        </Text>

        <View className="flex-1 space-y-4 mb-6">
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setSelectedRole('resident')}
            className={cn(
              "p-6 rounded-2xl border-2 mb-4",
              selectedRole === 'resident' ? "border-brand bg-white" : "border-border bg-surface"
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
            onPress={() => setSelectedRole('vendor')}
            className={cn(
              "p-6 rounded-2xl border-2",
              selectedRole === 'vendor' ? "border-brand bg-white" : "border-border bg-surface"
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

        <Button 
          title="Continue" 
          onPress={handleContinue} 
          disabled={!selectedRole}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
