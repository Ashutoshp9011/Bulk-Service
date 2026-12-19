import { View, SafeAreaView, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ArrowLeft, Snowflake, Bug, Droplets, Wrench, Zap, CarFront } from 'lucide-react-native';
import { cn } from '../../../utils/cn';
import { IS_MOCK_MODE } from '../../../services/config';
import { useServicesQuery } from '../../../services/api/hooks';
import { useBatchDraftStore } from '../../../stores/batchDraft';
import { getErrorMessage } from '../../../services/api/client';

const ICON_MAP: Record<string, typeof Snowflake> = {
  Snowflake,
  Bug,
  Droplets,
  Wrench,
  Zap,
  CarFront,
};

const MOCK_SERVICES = [
  { id: '1', name: 'AC Service', icon: 'Snowflake', variants: ['Standard Service', 'Deep Cleaning'], refPaise: 71000 },
  { id: '2', name: 'Pest Control', icon: 'Bug', variants: ['General Pest Control', 'Deep Treatment'], refPaise: 120000 },
  { id: '3', name: 'Deep Cleaning', icon: 'Droplets', variants: ['Full Home', 'Kitchen & Bath'], refPaise: 250000 },
  { id: '4', name: 'Plumbing', icon: 'Wrench', variants: ['Inspection & Repair', 'Fixture Replacement'], refPaise: 50000 },
  { id: '5', name: 'Electrical', icon: 'Zap', variants: ['General Checkup', 'Switchboard Service'], refPaise: 45000 },
  { id: '6', name: 'Car Service', icon: 'CarFront', variants: ['Exterior & Interior', 'Full Wash'], refPaise: 60000 },
];

export default function CreateBatchStep1() {
  const router = useRouter();
  const setServiceSelection = useBatchDraftStore((s) => s.setServiceSelection);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<string>('Standard Service');

  const { data: remoteServices, isLoading, isError, error, refetch } = useServicesQuery();

  const serviceOptions = IS_MOCK_MODE
    ? MOCK_SERVICES
    : (remoteServices ?? []).map((t) => ({
        id: t._id,
        name: t.name,
        icon: t.icon,
        variants: t.variants.length > 0 ? t.variants.map((v) => v.name) : ['Standard Service'],
        refPaise: t.reference_market_price_paise,
      }));

  const selectedOption = serviceOptions.find((s) => s.id === selectedId) ?? null;

  useEffect(() => {
    if (selectedOption && !selectedOption.variants.includes(selectedVariant)) {
      setSelectedVariant(selectedOption.variants[0] || 'Standard Service');
    }
  }, [selectedOption, selectedVariant]);

  const handleContinue = () => {
    if (!selectedOption) return;
    const typicalInr = Math.round(selectedOption.refPaise / 100);
    const lowEstimate = Math.max(100, Math.round(typicalInr * 0.65));
    const highEstimate = Math.max(lowEstimate + 50, Math.round(typicalInr * 0.8));

    setServiceSelection({
      serviceTemplateId: IS_MOCK_MODE ? null : selectedOption.id,
      serviceName: selectedOption.name,
      variantName: selectedVariant,
      expectedRateRange: `₹${lowEstimate}–₹${highEstimate}`,
      typicalIndividualPrice: `₹${typicalInr}`,
    });
    router.push('/(resident)/create-batch/2');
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
        <Text variant="caption" weight="medium" className="text-secondaryText">Progress: 1 of 3</Text>
      </View>

      <ScrollView
        className="flex-1 px-4 py-6"
        contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 800, alignSelf: 'center' }}
      >
        <Text variant="h2" weight="bold" className="mb-6">Select a service</Text>

        {!IS_MOCK_MODE && isLoading ? (
          <View className="items-center mt-10">
            <ActivityIndicator size="large" color="#182B3A" />
          </View>
        ) : !IS_MOCK_MODE && isError ? (
          <Card className="items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Unable to load service templates.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </Card>
        ) : serviceOptions.length === 0 ? (
          <Card className="items-center py-6">
            <Text variant="body" className="text-secondaryText text-center">
              No active service templates found. Seed service templates first.
            </Text>
          </Card>
        ) : (
          <View className="flex-row flex-wrap justify-between">
            {serviceOptions.map((service) => {
              const isSelected = selectedId === service.id;
              const Icon = ICON_MAP[service.icon] || Wrench;

              return (
                <TouchableOpacity
                  key={service.id}
                  activeOpacity={0.7}
                  onPress={() => setSelectedId(service.id)}
                  className={cn(
                    'w-[48%] bg-surface border rounded-xl p-4 mb-4 items-center justify-center min-h-[120px]',
                    isSelected ? 'border-brand bg-brand/5' : 'border-border'
                  )}
                >
                  <View
                    className={cn(
                      'w-12 h-12 rounded-full items-center justify-center mb-3',
                      isSelected ? 'bg-brand' : 'bg-gray-100'
                    )}
                  >
                    <Icon size={24} color={isSelected ? '#FFF' : '#121212'} />
                  </View>
                  <Text variant="body" weight={isSelected ? 'semibold' : 'medium'} className="text-center">
                    {service.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {selectedOption && (
          <View className="mt-6">
            <Text variant="h3" weight="semibold" className="mb-4">Select Variant</Text>
            {selectedOption.variants.map((variant) => {
              const isVariantSelected = selectedVariant === variant;
              return (
                <TouchableOpacity
                  key={variant}
                  activeOpacity={0.7}
                  onPress={() => setSelectedVariant(variant)}
                  className={cn(
                    'p-4 rounded-xl mb-3 border',
                    isVariantSelected ? 'bg-brand/10 border-brand' : 'bg-surface border-border'
                  )}
                >
                  <Text variant="body" weight={isVariantSelected ? 'semibold' : 'medium'}>
                    {variant}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      <View className="p-4 pb-8 bg-surface border-t border-border">
        <Button
          title="Continue"
          onPress={handleContinue}
          disabled={!selectedOption}
        />
      </View>
    </SafeAreaView>
  );
}
