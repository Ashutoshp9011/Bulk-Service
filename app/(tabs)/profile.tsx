import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { useAuthStore } from '../../stores/auth';
import { ChevronRight, LogOut } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { MOCK_SOCIETIES } from '../../services/mock/data';
import { showNotice } from '../../utils/alert';

export default function ProfileScreen() {
  const { user, signOut } = useAuthStore();
  const router = useRouter();

  const societyName =
    MOCK_SOCIETIES.find(s => s.id === user?.societyId)?.name || 'Green Valley Residency';
  const residenceLabel = user?.residenceDetails
    ? `Block ${user.residenceDetails.block} · Flat ${user.residenceDetails.flat}`
    : 'Block B · Flat 402';

  const handleSignOut = () => {
    signOut();
    router.replace('/(auth)/login');
  };

  const options = [
    { id: '1', title: 'Community Guidelines' },
    { id: '2', title: 'Help & Support' },
    { id: '3', title: 'Privacy Policy' },
    { id: '4', title: 'Terms of Service' },
  ];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView className="flex-1 px-4 sm:px-6 py-8" contentContainerStyle={{ paddingBottom: 32, width: '100%', maxWidth: 960, alignSelf: 'center' }}>
        
        <View className="items-center mb-8">
          <View className="w-20 h-20 bg-brand rounded-full items-center justify-center mb-4">
            <Text variant="h2" className="text-white font-bold">
              {user?.name?.charAt(0) || 'U'}
            </Text>
          </View>
          <Text variant="h2" className="font-bold mb-1">{user?.name || 'User'}</Text>
          <Text variant="body" className="text-secondaryText mb-2">Google account</Text>
          
          {user?.role === 'resident' && (
            <View className="flex-row items-center mt-2 px-3 py-1 bg-brand/10 rounded-full">
              <Text variant="subtext" className="font-semibold text-brand">
                Resident {user?.isCoordinator ? '· Coordinator' : ''}
              </Text>
            </View>
          )}
        </View>

        {user?.role === 'resident' && (
          <Card className="mb-6">
            <Text variant="subtext" className="text-secondaryText mb-1 uppercase tracking-wider font-semibold">
              Residence
            </Text>
            <Text variant="body" className="font-bold mb-1">{societyName}</Text>
            <Text variant="body" className="text-secondaryText">{residenceLabel}</Text>
          </Card>
        )}

        <View className="bg-surface rounded-2xl overflow-hidden border border-border mb-6">
          {options.map((option, index) => (
            <TouchableOpacity 
              key={option.id}
              className={`flex-row justify-between items-center p-4 ${
                index < options.length - 1 ? 'border-b border-border' : ''
              }`}
              onPress={() => showNotice(option.title, `${option.title} will be available once connected to the backend.`)}
              activeOpacity={0.7}
            >
              <Text variant="body" className="font-medium">{option.title}</Text>
              <ChevronRight size={20} color="#727272" />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity 
          className="flex-row justify-center items-center py-4 rounded-xl bg-[#162660] border border-black"
          onPress={handleSignOut}
          activeOpacity={0.7}
        >
          <LogOut size={20} color="#FFFFFF" className="mr-2" />
          <Text variant="body" className="text-white font-bold">Sign Out</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}
