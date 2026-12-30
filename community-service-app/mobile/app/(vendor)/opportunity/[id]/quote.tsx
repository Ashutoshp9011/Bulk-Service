import { View, SafeAreaView, ScrollView, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { Text } from '../../../../components/ui/Text';
import { Button } from '../../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useState } from 'react';
import { IS_MOCK_MODE } from '../../../../services/config';
import {
  useBatchDetailQuery,
  useBatchQuotesQuery,
  useSubmitQuoteMutation,
  useUpdateQuoteMutation,
} from '../../../../services/api/hooks';
import { getErrorMessage } from '../../../../services/api/client';

export default function SubmitQuoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const [priceInput, setPriceInput] = useState<string | null>(null);
  const [teamSizeInput, setTeamSizeInput] = useState<string | null>(null);
  const [completionDaysInput, setCompletionDaysInput] = useState<string | null>(null);
  const [warrantyDaysInput, setWarrantyDaysInput] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const { data: batch } = useBatchDetailQuery(batchId);
  const { data: existingQuotes } = useBatchQuotesQuery(batchId);
  const existingQuote = existingQuotes?.[0];

  const submitMutation = useSubmitQuoteMutation();
  const updateMutation = useUpdateQuoteMutation();

  const price = priceInput ?? (existingQuote ? String(existingQuote.price_per_unit) : '');
  const teamSize = teamSizeInput ?? (existingQuote ? String(existingQuote.team_size) : '');
  const completionDays =
    completionDaysInput ?? (existingQuote ? String(existingQuote.completion_days) : '');
  const warrantyDays =
    warrantyDaysInput ?? (existingQuote ? String(existingQuote.warranty_days) : '');

  const isValid = Boolean(price.trim() && teamSize.trim() && completionDays.trim() && warrantyDays.trim());

  const handleSubmit = async () => {
    setErrorMessage(null);

    if (IS_MOCK_MODE) {
      router.replace('/(vendor)/opportunities');
      return;
    }

    const parsedPrice = Number.parseFloat(price);
    const parsedTeam = Number.parseInt(teamSize, 10);
    const parsedDays = Number.parseInt(completionDays, 10);
    const parsedWarranty = Number.parseInt(warrantyDays, 10);

    if (
      !Number.isFinite(parsedPrice) ||
      parsedPrice <= 0 ||
      !Number.isFinite(parsedTeam) ||
      parsedTeam < 1 ||
      !Number.isFinite(parsedDays) ||
      parsedDays < 1 ||
      !Number.isFinite(parsedWarranty) ||
      parsedWarranty < 0
    ) {
      setErrorMessage('Enter positive numbers for price, team size, completion days, and non-negative warranty days.');
      return;
    }

    try {
      if (existingQuote) {
        await updateMutation.mutateAsync({
          quoteId: existingQuote._id,
          payload: {
            price_per_unit: parsedPrice,
            team_size: parsedTeam,
            completion_days: parsedDays,
            warranty_days: parsedWarranty,
          },
        });
      } else {
        await submitMutation.mutateAsync({
          batch_id: batchId,
          price_per_unit: parsedPrice,
          team_size: parsedTeam,
          completion_days: parsedDays,
          warranty_days: parsedWarranty,
        });
      }
      router.replace('/(vendor)/quotes');
    } catch (err) {
      setErrorMessage(getErrorMessage(err, 'Unable to submit quotation.'));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">
            {existingQuote ? 'Update Quote' : 'Submit Quote'}
          </Text>
          <Text variant="caption">
            {batch ? `${batch.service_name} (${batch.total_units} Units)` : 'Service Batch'}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-4 py-6"
          contentContainerStyle={{ paddingBottom: 100, width: '100%', maxWidth: 800, alignSelf: 'center' }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="mb-6">
            <Text variant="subtext" className="text-secondaryText mb-2 uppercase tracking-wider font-semibold ml-1">
              Price per unit (₹)
            </Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-4 text-xl font-bold text-brand"
              placeholder="e.g. 450"
              placeholderTextColor="#C4C4C4"
              keyboardType="numeric"
              value={price}
              onChangeText={setPriceInput}
            />
          </View>

          <View className="mb-6">
            <Text variant="subtext" className="text-secondaryText mb-2 uppercase tracking-wider font-semibold ml-1">
              Team Size
            </Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-4 text-base text-primaryText"
              placeholder="Number of technicians (e.g. 4)"
              placeholderTextColor="#C4C4C4"
              keyboardType="numeric"
              value={teamSize}
              onChangeText={setTeamSizeInput}
            />
          </View>

          <View className="mb-6">
            <Text variant="subtext" className="text-secondaryText mb-2 uppercase tracking-wider font-semibold ml-1">
              Completion Time (Days)
            </Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-4 text-base text-primaryText"
              placeholder="e.g. 2"
              placeholderTextColor="#C4C4C4"
              keyboardType="numeric"
              value={completionDays}
              onChangeText={setCompletionDaysInput}
            />
          </View>

          <View className="mb-8">
            <Text variant="subtext" className="text-secondaryText mb-2 uppercase tracking-wider font-semibold ml-1">
              Warranty (Days)
            </Text>
            <TextInput
              className="bg-surface border border-border rounded-xl px-4 py-4 text-base text-primaryText"
              placeholder="e.g. 30"
              placeholderTextColor="#C4C4C4"
              keyboardType="numeric"
              value={warrantyDays}
              onChangeText={setWarrantyDaysInput}
            />
          </View>

          {errorMessage && (
            <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-4">
              <Text variant="subtext" className="text-error text-center">
                {errorMessage}
              </Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 pb-8 shadow-sm">
        <Button
          title={existingQuote ? 'Save Revised Quote' : 'Submit Quote'}
          onPress={handleSubmit}
          isLoading={submitMutation.isPending || updateMutation.isPending}
          disabled={!isValid}
        />
      </View>
    </SafeAreaView>
  );
}
