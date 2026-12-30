import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft, Minus, Plus } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';
import { useBatchDetailQuery, useJoinBatchMutation } from '../../../services/api/hooks';
import { getErrorMessage } from '../../../services/api/client';

interface UnitCounterProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
}

function UnitCounter({ label, value, onChange }: UnitCounterProps) {
  return (
    <View className="flex-row items-center justify-between bg-surface border border-border p-4 rounded-xl mb-3">
      <Text variant="body" weight="medium">{label}</Text>
      <View className="flex-row items-center">
        <TouchableOpacity
          onPress={() => onChange(Math.max(0, value - 1))}
          className="w-10 h-10 bg-gray-100 rounded-full items-center justify-center"
        >
          <Minus size={20} color="#121212" />
        </TouchableOpacity>
        <Text variant="h3" weight="semibold" className="w-10 text-center">{value}</Text>
        <TouchableOpacity
          onPress={() => onChange(value + 1)}
          className="w-10 h-10 bg-gray-100 rounded-full items-center justify-center"
        >
          <Plus size={20} color="#121212" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function JoinBatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const router = useRouter();

  const [splitAc, setSplitAc] = useState(0);
  const [windowAc, setWindowAc] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: batch } = useBatchDetailQuery(batchId);
  const joinMutation = useJoinBatchMutation();

  const totalUnits = splitAc + windowAc;

  const handleJoin = async () => {
    if (totalUnits === 0) return;
    setErrorMessage(null);

    if (IS_MOCK_MODE) {
      router.replace({ pathname: '/(resident)/join/success', params: { batchId } });
      return;
    }

    const detailParts = [
      splitAc > 0 ? `${splitAc} Split AC` : null,
      windowAc > 0 ? `${windowAc} Window AC` : null,
    ].filter(Boolean);

    try {
      await joinMutation.mutateAsync({
        batchId,
        payload: {
          unit_count: totalUnits,
          details: detailParts.join(', ') || `${totalUnits} units`,
        },
      });
      router.replace({ pathname: '/(resident)/join/success', params: { batchId } });
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to join batch.'));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <Text variant="h3" weight="semibold">
          {batch ? `Join ${batch.service_name}` : 'Your requirement'}
        </Text>
      </View>

      <ScrollView
        className="flex-1 px-4 py-6"
        contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 760, alignSelf: 'center' }}
      >
        <Text variant="subtext" className="mb-6">
          Specify the number of units you need serviced.
        </Text>

        <UnitCounter label="Split AC / Primary Unit" value={splitAc} onChange={setSplitAc} />
        <UnitCounter label="Window AC / Additional Unit" value={windowAc} onChange={setWindowAc} />

        <View className="flex-row justify-between items-center mt-6 p-4 bg-brand/5 rounded-xl">
          <Text variant="body" weight="semibold">Total units:</Text>
          <Text variant="h3" weight="bold" className="text-brand">{totalUnits}</Text>
        </View>

        {errorMessage && (
          <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mt-4">
            <Text variant="subtext" className="text-error text-center">
              {errorMessage}
            </Text>
          </View>
        )}
      </ScrollView>

      <View className="p-4 pb-8 bg-surface border-t border-border">
        <Button
          title="Join Batch"
          onPress={handleJoin}
          isLoading={joinMutation.isPending}
          disabled={totalUnits === 0}
        />
      </View>
    </SafeAreaView>
  );
}
