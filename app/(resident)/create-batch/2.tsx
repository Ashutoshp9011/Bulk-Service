import { View, SafeAreaView, TextInput, ScrollView, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react-native';
import { useBatchDraftStore } from '../../../stores/batchDraft';

function defaultDeadlineDateString(): string {
  const d = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

export default function CreateBatchStep2() {
  const router = useRouter();
  const setConditions = useBatchDraftStore((s) => s.setConditions);
  const [minHomes, setMinHomes] = useState('20');
  const [deadline, setDeadline] = useState(defaultDeadlineDateString);
  const [start, setStart] = useState('22 Sep');
  const [end, setEnd] = useState('24 Sep');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleContinue = () => {
    setValidationError(null);
    const parsedTarget = Number.parseInt(minHomes, 10);
    if (!Number.isFinite(parsedTarget) || parsedTarget < 1) {
      setValidationError('Minimum homes must be at least 1.');
      return;
    }

    const parsedDeadline = new Date(deadline.trim());
    if (Number.isNaN(parsedDeadline.getTime())) {
      setValidationError('Please enter a valid joining deadline date (YYYY-MM-DD).');
      return;
    }

    setConditions({
      targetCount: parsedTarget,
      joinDeadline: parsedDeadline.toISOString(),
      serviceWindow: `${start.trim()} – ${end.trim()}`,
    });
    router.push('/(resident)/create-batch/3');
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <Text variant="h3" weight="semibold">Create community batch</Text>
      </View>
      <View className="px-4 py-2 bg-gray-100">
        <Text variant="caption" weight="medium" className="text-secondaryText">Progress: 2 of 3</Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-4 py-6"
          contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 800, alignSelf: 'center' }}
          keyboardShouldPersistTaps="handled"
        >
          <Text variant="h2" weight="bold" className="mb-6">Set Conditions</Text>

          <View className="space-y-4">
            <View>
              <Text variant="body" weight="medium" className="mb-2">Minimum Homes</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                value={minHomes}
                onChangeText={setMinHomes}
                keyboardType="number-pad"
              />
            </View>

            <View>
              <Text variant="body" weight="medium" className="mb-2">Joining Deadline (YYYY-MM-DD)</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                placeholder="YYYY-MM-DD"
                value={deadline}
                onChangeText={setDeadline}
              />
            </View>

            <View className="flex-row justify-between">
              <View className="w-[48%]">
                <Text variant="body" weight="medium" className="mb-2">Service Start</Text>
                <TextInput
                  className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                  value={start}
                  onChangeText={setStart}
                />
              </View>
              <View className="w-[48%]">
                <Text variant="body" weight="medium" className="mb-2">Service End</Text>
                <TextInput
                  className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                  value={end}
                  onChangeText={setEnd}
                />
              </View>
            </View>
          </View>

          {validationError && (
            <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mt-4">
              <Text variant="subtext" className="text-error text-center">
                {validationError}
              </Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <View className="p-4 pb-8 bg-surface border-t border-border">
        <Button
          title="Continue"
          onPress={handleContinue}
          disabled={!minHomes || !deadline || !start || !end}
        />
      </View>
    </SafeAreaView>
  );
}
