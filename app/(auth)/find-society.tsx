import { View, SafeAreaView, TextInput, FlatList, TouchableOpacity } from 'react-native';
import { Text } from '../../components/ui/Text';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Search, Building2, ChevronRight } from 'lucide-react-native';

const MOCK_SOCIETIES = [
  { id: '1', name: 'Green Valley Residency', area: 'Baner, Pune', pincode: '411045' },
  { id: '2', name: 'Blue Ridge', area: 'Hinjewadi, Pune', pincode: '411057' },
];

export default function FindSocietyScreen() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  
  const filteredSocieties = MOCK_SOCIETIES.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    s.area.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleSelectSociety = (id: string) => {
    router.push({
      pathname: '/(auth)/residence-details',
      params: { societyId: id }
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

        {searchQuery.length > 0 && filteredSocieties.length === 0 ? (
          <View className="items-center mt-12">
            <Building2 size={48} color="#E9E9E6" className="mb-4" />
            <Text variant="body" className="text-center text-secondaryText">
              Your society is not available yet.{'\n'}
              Contact your society coordinator or support.
            </Text>
          </View>
        ) : (
          <FlatList
            data={searchQuery.length > 0 ? filteredSocieties : MOCK_SOCIETIES}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => handleSelectSociety(item.id)}
                className="flex-row items-center bg-surface p-4 rounded-xl border border-border mb-3"
              >
                <View className="w-12 h-12 bg-gray-100 rounded-full items-center justify-center mr-4">
                  <Building2 size={24} color="#182B3A" />
                </View>
                <View className="flex-1">
                  <Text variant="h3" weight="semibold">{item.name}</Text>
                  <Text variant="subtext">{item.area} • {item.pincode}</Text>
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
