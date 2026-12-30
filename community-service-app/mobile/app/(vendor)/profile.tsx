import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Card } from '../../components/ui/Card';
import { useAuthStore } from '../../stores/auth';
import { ChevronRight, LogOut, Star, CheckCircle } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { IS_MOCK_MODE } from '../../services/config';
import { useVendorReviewsQuery } from '../../services/api/hooks';
import { showNotice } from '../../utils/alert';

export default function VendorProfileScreen() {
  const { user, signOut } = useAuthStore();
  const router = useRouter();
  const { data: vendorReviews } = useVendorReviewsQuery(user?.id);

  const handleSignOut = async () => {
    await signOut();
    router.replace('/(auth)/login');
  };

  const options = [
    { id: '1', title: 'Business Details', info: `${user?.name || 'Vendor'} · ${user?.phone || 'Phone not set'}` },
    { id: '2', title: 'Verification Status', info: user?.isVerified ? 'Verified Service Provider' : 'Pending Verification' },
    { id: '3', title: 'Help & Support', info: 'Contact support via your society coordinator.' },
    { id: '4', title: 'Terms of Service', info: 'Community Bulk Service Terms of Service.' },
  ];

  const ratingLabel = IS_MOCK_MODE
    ? '4.8'
    : (vendorReviews?.review_count ? vendorReviews.average_rating : user?.rating ?? 0).toFixed(1);
  const jobsLabel = IS_MOCK_MODE ? '642' : String(user?.jobsCompleted ?? 0);

  return (
    <SafeAreaView className="flex-1 bg-background">
      <ScrollView
        className="flex-1 px-4 sm:px-6 py-8"
        contentContainerStyle={{ paddingBottom: 32, width: '100%', maxWidth: 960, alignSelf: 'center' }}
      >
        <View className="items-center mb-8">
          <View className="w-20 h-20 bg-brand rounded-full items-center justify-center mb-4">
            <Text variant="h2" className="text-white font-bold">
              {user?.name?.charAt(0) || 'V'}
            </Text>
          </View>
          <Text variant="h2" className="font-bold mb-1">{user?.name || 'Vendor'}</Text>
          <Text variant="body" className="text-secondaryText mb-2">
            {user?.email || 'Vendor Account'}
          </Text>
        </View>

        <View className="flex-row justify-between mb-8 px-2">
          <Card className="flex-1 mr-2 items-center py-4 bg-surface border-border">
            <View className="flex-row items-center mb-1">
              <Star size={16} color="#F59E0B" className="mr-1" />
              <Text variant="h2" className="font-bold text-brand">{ratingLabel}</Text>
            </View>
            <Text variant="subtext" className="text-secondaryText">Rating</Text>
          </Card>

          <Card className="flex-1 ml-2 items-center py-4 bg-surface border-border">
            <View className="flex-row items-center mb-1">
              <CheckCircle size={16} color="#35765A" className="mr-1" />
              <Text variant="h2" className="font-bold text-brand">{jobsLabel}</Text>
            </View>
            <Text variant="subtext" className="text-secondaryText">Jobs Completed</Text>
          </Card>
        </View>

        <View className="bg-surface rounded-2xl overflow-hidden border border-border mb-6">
          {options.map((option, index) => (
            <TouchableOpacity
              key={option.id}
              className={`flex-row justify-between items-center p-4 ${
                index < options.length - 1 ? 'border-b border-border' : ''
              }`}
              onPress={() => showNotice(option.title, option.info)}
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
