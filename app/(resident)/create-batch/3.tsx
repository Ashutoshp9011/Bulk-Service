import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react-native';
import { IS_MOCK_MODE } from '../../../services/config';
import { useAuthStore } from '../../../stores/auth';
import { useBatchDraftStore } from '../../../stores/batchDraft';
import { useCreateBatchMutation } from '../../../services/api/hooks';
import { getErrorMessage } from '../../../services/api/client';
import { formatDateTimeLabel } from '../../../utils/format';

export default function CreateBatchStep3() {
  const router = useRouter();
  const { user } = useAuthStore();
  const draft = useBatchDraftStore();
  const createBatchMutation = useCreateBatchMutation();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handlePublish = async () => {
    setErrorMessage(null);

    if (IS_MOCK_MODE) {
      draft.reset();
      router.replace('/(tabs)/batches');
      return;
    }

    if (!user?.societyId) {
      setErrorMessage('You must belong to a society before creating a batch.');
      return;
    }

    try {
      const created = await createBatchMutation.mutateAsync({
        service_name: draft.serviceName || 'AC Service',
        service_template_id: draft.serviceTemplateId,
        variant_name: draft.variantName,
        society_id: user.societyId,
        target_count: draft.targetCount || 20,
        expected_rate_range: draft.expectedRateRange,
        typical_individual_price: draft.typicalIndividualPrice,
        join_deadline: draft.joinDeadline || new Date(Date.now() + 5 * 86400 * 1000).toISOString(),
        service_window: draft.serviceWindow || 'Upcoming Weekend',
      });
      draft.reset();
      router.replace(`/(resident)/batch/${created._id}`);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to publish batch.'));
    }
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
        <Text variant="caption" weight="medium" className="text-secondaryText">Progress: 3 of 3</Text>
      </View>

      <ScrollView
        className="flex-1 px-4 py-6"
        contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 800, alignSelf: 'center' }}
      >
        <Text variant="h2" weight="bold" className="mb-6">Review & Publish</Text>

        <Card className="mb-6">
          <Text variant="h3" weight="bold" className="mb-1">{draft.serviceName || 'AC Service'}</Text>
          <Text variant="subtext" className="mb-4 pb-4 border-b border-border">{draft.variantName}</Text>

          <View className="flex-row justify-between mb-3">
            <Text variant="body" className="text-secondaryText">Minimum</Text>
            <Text variant="body" weight="medium">{draft.targetCount} homes</Text>
          </View>

          <View className="flex-row justify-between mb-3">
            <Text variant="body" className="text-secondaryText">Join before</Text>
            <Text variant="body" weight="medium">{formatDateTimeLabel(draft.joinDeadline)}</Text>
          </View>

          <View className="flex-row justify-between">
            <Text variant="body" className="text-secondaryText">Service window</Text>
            <Text variant="body" weight="medium">{draft.serviceWindow || 'TBD'}</Text>
          </View>
        </Card>

        {errorMessage && (
          <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
            <Text variant="subtext" className="text-error text-center">
              {errorMessage}
            </Text>
          </View>
        )}
      </ScrollView>

      <View className="p-4 pb-8 bg-surface border-t border-border">
        <Button
          title="Publish Batch"
          onPress={handlePublish}
          isLoading={createBatchMutation.isPending}
        />
      </View>
    </SafeAreaView>
  );
}
