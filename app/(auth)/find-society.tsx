import {
  View,
  SafeAreaView,
  TextInput,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Search, Building2, ChevronRight } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../services/config';
import { MOCK_SOCIETIES } from '../../services/mock/data';
import { useSocietySearchQuery } from '../../services/api/hooks';
import { getErrorMessage } from '../../services/api/client';

interface SocietyListItem {
  id: string;
  name: string;
  area: string;
  pincode: string;
}

export default function FindSocietyScreen() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');

  const {
    data: remoteSocieties,
    isLoading,
    isError,
    error,
    refetch,
  } = useSocietySearchQuery(searchQuery);

  const societies: SocietyListItem[] = IS_MOCK_MODE
    ? MOCK_SOCIETIES.filter(
        (s) =>
          s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          s.area.toLowerCase().includes(searchQuery.toLowerCase())
      )
    : (remoteSocieties ?? []).map((s) => ({
        id: s._id,
        name: s.name,
        area: [s.area, s.city].filter(Boolean).join(', '),
        pincode: s.pincode || s.pin_code || '',
      }));

  const handleSelectSociety = (item: SocietyListItem) => {
    router.push({
      pathname: '/(auth)/residence-details',
      params: { societyId: item.id, societyName: item.name },
    });
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-1 px-6 pt-12 w-full max-w-[760px] self-center">
        <Text variant="h2" weight="bold" className="mb-6">
          Your community
        </Text>

        <View className="flex-row items-center bg-surface border border-border rounded-xl px-4 py-3 mb-6">
          <Search size={20} color="#727272" />
          <TextInput
            className="flex-1 ml-3 text-base text-primaryText"
            placeholder="Search society or colony"
            placeholderTextColor="#727272"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
        </View>

        {!IS_MOCK_MODE && isLoading ? (
          <View className="items-center mt-12">
            <ActivityIndicator size="large" color="#182B3A" />
          </View>
        ) : !IS_MOCK_MODE && isError ? (
          <View className="items-center mt-12 bg-surface p-6 rounded-2xl border border-border">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Unable to load societies.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </View>
        ) : societies.length === 0 ? (
          <View className="items-center mt-12">
            <Building2 size={48} color="#E9E9E6" className="mb-4" />
            <Text variant="body" className="text-center text-secondaryText">
              Your society is not available yet.{'\n'}
              Contact your society coordinator or support.
            </Text>
          </View>
        ) : (
          <FlatList
            data={societies}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => handleSelectSociety(item)}
                className="flex-row items-center bg-surface p-4 rounded-xl border border-border mb-3"
              >
                <View className="w-12 h-12 bg-gray-100 rounded-full items-center justify-center mr-4">
                  <Building2 size={24} color="#182B3A" />
                </View>
                <View className="flex-1">
                  <Text variant="h3" weight="semibold">{item.name}</Text>
                  <Text variant="subtext">
                    {[item.area, item.pincode].filter(Boolean).join(' • ')}
                  </Text>
                </View>
                <ChevronRight size={20} color="#727272" />
              </TouchableOpacity>
            )}
          />
        )}
      </View>
    </SafeAreaView>
  );
}
