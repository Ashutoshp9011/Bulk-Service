import { View, SafeAreaView, FlatList, TouchableOpacity } from 'react-native';
import { Text } from '../../../../components/ui/Text';
import { Card } from '../../../../components/ui/Card';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';

export default function ParticipantsScreen() {
  const router = useRouter();

  const participants = [
    { id: '1', home: 'B-402', units: '2 Split AC' },
    { id: '2', home: 'A-203', units: '1 Split AC' },
    { id: '3', home: 'C-110', units: '1 Window AC' },
    { id: '4', home: 'B-105', units: '1 Split AC, 1 Window AC' },
    { id: '5', home: 'D-304', units: '2 Window AC' },
  ];

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">Participants</Text>
          <Text variant="caption">18 homes · 27 units</Text>
        </View>
      </View>

      <FlatList
        data={participants}
        keyExtractor={item => item.id}
        contentContainerStyle={{ padding: 16 }}
        renderItem={({ item }) => (
          <Card className="mb-3 flex-row justify-between items-center py-4">
            <Text variant="body" className="font-bold">{item.home}</Text>
            <Text variant="body" className="text-secondaryText">{item.units}</Text>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}
