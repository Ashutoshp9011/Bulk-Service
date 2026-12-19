import { View, SafeAreaView, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Text } from '../../../../components/ui/Text';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../../services/config';
import { useBatchDetailQuery, useBatchParticipantsQuery } from '../../../../services/api/hooks';
import { getErrorMessage } from '../../../../services/api/client';

export default function ParticipantsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const router = useRouter();

  const { data: batch } = useBatchDetailQuery(batchId);
  const {
    data: remoteParticipants,
    isLoading,
    isError,
    error,
    refetch,
  } = useBatchParticipantsQuery(batchId);

  const participants = IS_MOCK_MODE
    ? [
        { id: '1', home: 'B-402', units: '2 Split AC' },
        { id: '2', home: 'A-203', units: '1 Split AC' },
        { id: '3', home: 'C-110', units: '1 Window AC' },
        { id: '4', home: 'B-105', units: '1 Split AC, 1 Window AC' },
        { id: '5', home: 'D-304', units: '2 Window AC' },
      ]
    : (remoteParticipants ?? []).map((p, index) => ({
        id: p._id,
        home: p.unit_label || `Resident #${index + 1}`,
        units: p.details ? `${p.unit_count} units (${p.details})` : `${p.unit_count} units`,
      }));

  const subtitle = IS_MOCK_MODE
    ? '18 homes · 27 units'
    : `${batch?.joined_count ?? participants.length} homes · ${batch?.total_units ?? 0} units`;

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">Participants</Text>
          <Text variant="caption">{subtitle}</Text>
        </View>
      </View>

      {!IS_MOCK_MODE && isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      ) : !IS_MOCK_MODE && isError ? (
        <View className="p-4">
          <Card className="items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Unable to load batch participants.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </Card>
        </View>
      ) : (
        <FlatList
          data={participants}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 16 }}
          renderItem={({ item }) => (
            <Card className="mb-3 flex-row justify-between items-center py-4">
              <Text variant="body" className="font-bold">{item.home}</Text>
              <Text variant="body" className="text-secondaryText">{item.units}</Text>
            </Card>
          )}
          ListEmptyComponent={
            <View className="items-center mt-12">
              <Text variant="subtext" className="text-secondaryText">
                No participants have joined this batch yet.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
