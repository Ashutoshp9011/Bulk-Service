import { View, SafeAreaView, TextInput, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { Text } from '../../components/ui/Text';
import { Button } from '../../components/ui/Button';
import { useState } from 'react';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuthStore } from '../../stores/auth';
import { IS_MOCK_MODE } from '../../services/config';
import { useJoinSocietyMutation, useSocietyDetailQuery } from '../../services/api/hooks';
import { ApiError, getErrorMessage } from '../../services/api/client';

export default function ResidenceDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ societyId?: string; societyName?: string }>();
  const societyId = typeof params.societyId === 'string' ? params.societyId : '';
  const { updateUser, refreshUser } = useAuthStore();
  const [block, setBlock] = useState('');
  const [flat, setFlat] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: society } = useSocietyDetailQuery(params.societyName ? null : societyId);
  const joinMutation = useJoinSocietyMutation();

  const societyTitle =
    params.societyName || society?.name || 'Selected Society';

  const handleJoin = async () => {
    const trimmedBlock = block.trim();
    const trimmedFlat = flat.trim();
    if (!trimmedBlock || !trimmedFlat) return;

    setErrorMessage(null);
    if (IS_MOCK_MODE) {
      updateUser({
        societyId,
        residenceDetails: { block: trimmedBlock, flat: trimmedFlat },
      });
      router.replace('/(tabs)/home');
      return;
    }

    if (!societyId) {
      setErrorMessage('Please go back and select a society first.');
      return;
    }

    try {
      await joinMutation.mutateAsync({
        societyId,
        payload: { block: trimmedBlock, flat_number: trimmedFlat },
      });
      router.replace('/(tabs)/home');
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        await refreshUser();
        router.replace('/(tabs)/home');
        return;
      }
      setErrorMessage(getErrorMessage(err, 'Unable to join this society.'));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-6 pt-12"
          contentContainerStyle={{
            flexGrow: 1,
            paddingBottom: 24,
            width: '100%',
            maxWidth: 640,
            alignSelf: 'center',
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Text variant="h2" weight="bold" className="mb-2">
            Residence Details
          </Text>

          <Text variant="subtext" className="mb-8">
            {societyTitle}
          </Text>

          <View className="space-y-4 mb-8">
            <View>
              <Text variant="body" weight="medium" className="mb-2">Tower / Block</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                placeholder="e.g. A, B, or Tower 1"
                placeholderTextColor="#121212"
                value={block}
                onChangeText={setBlock}
              />
            </View>

            <View>
              <Text variant="body" weight="medium" className="mb-2">Flat Number</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                placeholder="e.g. 402"
                placeholderTextColor="#121212"
                value={flat}
                onChangeText={setFlat}
              />
            </View>
          </View>

          {errorMessage && (
            <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
              <Text variant="subtext" className="text-error text-center">
                {errorMessage}
              </Text>
            </View>
          )}

          <View className="flex-1 justify-end pb-4">
            <Button
              title="Join Community"
              onPress={handleJoin}
              isLoading={joinMutation.isPending}
              disabled={!block.trim() || !flat.trim()}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
