import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { useAuthStore } from '../../stores/auth';
import { ChevronRight, LogOut } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { IS_MOCK_MODE } from '../../services/config';
import { MOCK_SOCIETIES } from '../../services/mock/data';
import {
  useMySavingsQuery,
  useMySocietyMembershipsQuery,
  useSocietyDetailQuery,
} from '../../services/api/hooks';
import { formatInrFromPaise } from '../../utils/format';
import { showNotice } from '../../utils/alert';

export default function ProfileScreen() {
  const { user, signOut } = useAuthStore();
  const router = useRouter();

  const { data: society } = useSocietyDetailQuery(user?.societyId);
  const { data: memberships } = useMySocietyMembershipsQuery(user?.role === 'resident');
  const { data: mySavings } = useMySavingsQuery(user?.role === 'resident');

  const activeMembership = memberships?.[0];

  const societyName = IS_MOCK_MODE
    ? MOCK_SOCIETIES.find((s) => s.id === user?.societyId)?.name || 'Green Valley Residency'
    : society?.name || (user?.societyId ? 'Joined Society' : 'No society joined');

  const residenceLabel = user?.residenceDetails
    ? [
        user.residenceDetails.block ? `Block ${user.residenceDetails.block}` : null,
        `Flat ${user.residenceDetails.flat}`,
      ]
        .filter(Boolean)
        .join(' · ')
    : activeMembership
    ? `Block ${activeMembership.block} · Flat ${activeMembership.flat_number}`
    : user?.unitNumber || 'Unit not set';

  const handleSignOut = async () => {
    await signOut();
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
      <ScrollView
        className="flex-1 px-4 sm:px-6 py-8"
        contentContainerStyle={{ paddingBottom: 32, width: '100%', maxWidth: 960, alignSelf: 'center' }}
      >
        <View className="items-center mb-8">
          <View className="w-20 h-20 bg-brand rounded-full items-center justify-center mb-4">
            <Text variant="h2" className="text-white font-bold">
              {user?.name?.charAt(0) || 'U'}
            </Text>
          </View>
          <Text variant="h2" className="font-bold mb-1">{user?.name || 'User'}</Text>
          <Text variant="body" className="text-secondaryText mb-2">
            {user?.email || 'Google account'}
          </Text>

          {user?.role === 'resident' && (
            <View className="flex-row items-center mt-2 px-3 py-1 bg-brand/10 rounded-full">
              <Text variant="subtext" className="font-semibold text-brand">
                Resident {user?.isCoordinator ? '· Coordinator' : ''}
              </Text>
            </View>
          )}
        </View>

        {user?.role === 'resident' && (
          <>
            <Card className="mb-4">
              <Text variant="subtext" className="text-secondaryText mb-1 uppercase tracking-wider font-semibold">
                Residence
              </Text>
              <Text variant="body" className="font-bold mb-1">{societyName}</Text>
              <Text variant="body" className="text-secondaryText">{residenceLabel}</Text>
            </Card>

            {!IS_MOCK_MODE && mySavings && (
              <Card className="mb-6">
                <Text variant="subtext" className="text-secondaryText mb-1 uppercase tracking-wider font-semibold">
                  My Completed Savings
                </Text>
                <Text variant="h3" className="font-bold text-positive mb-1">
                  {mySavings.savings_available
                    ? formatInrFromPaise(mySavings.total_savings_paise)
                    : 'Unavailable'}
                </Text>
                <Text variant="subtext" className="text-secondaryText">
                  {mySavings.completed_bookings_count === 0
                    ? 'Complete a scheduled booking to start tracking savings.'
                    : mySavings.savings_available
                    ? `Across ${mySavings.counted_bookings_count} completed booking${
                        mySavings.counted_bookings_count === 1 ? '' : 's'
                      }.`
                    : 'Completed bookings lacked a verified individual reference price.'}
                </Text>
              </Card>
            )}
          </>
        )}

        <View className="bg-surface rounded-2xl overflow-hidden border border-border mb-6">
          {options.map((option, index) => (
            <TouchableOpacity
              key={option.id}
              className={`flex-row justify-between items-center p-4 ${
                index < options.length - 1 ? 'border-b border-border' : ''
              }`}
              onPress={() => showNotice(option.title, `Community Bulk Service ${option.title}.`)}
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
