import { View, SafeAreaView, TouchableOpacity, ScrollView } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft, Snowflake, Bug, Droplets, Wrench, Zap, CarFront } from 'lucide-react-native';
import { cn } from '../../../utils/cn';

const SERVICES = [
  { id: '1', name: 'AC Service', icon: Snowflake },
  { id: '2', name: 'Pest Control', icon: Bug },
  { id: '3', name: 'Deep Cleaning', icon: Droplets },
  { id: '4', name: 'Plumbing', icon: Wrench },
  { id: '5', name: 'Electrical', icon: Zap },
  { id: '6', name: 'Car Service', icon: CarFront },
];

export default function CreateBatchStep1() {
  const router = useRouter();
  const [selectedService, setSelectedService] = useState<string | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<'Standard Service' | 'Deep Cleaning'>('Standard Service');

  const handleContinue = () => {
    if (selectedService) {
      router.push('/(resident)/create-batch/2');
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
        <Text variant="caption" weight="medium" className="text-secondaryText">Progress: 1 of 3</Text>
      </View>

      <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 24, width: '100%', maxWidth: 800, alignSelf: 'center' }}>
        <Text variant="h2" weight="bold" className="mb-6">Select a service</Text>

        <View className="flex-row flex-wrap justify-between">
          {SERVICES.map(service => {
            const isSelected = selectedService === service.id;
            const Icon = service.icon;
            
            return (
              <TouchableOpacity
                key={service.id}
                activeOpacity={0.7}
                onPress={() => setSelectedService(service.id)}
                className={cn(
                  "w-[48%] bg-surface border rounded-xl p-4 mb-4 items-center justify-center min-h-[120px]",
                  isSelected ? "border-brand bg-brand/5" : "border-border"
                )}
              >
                <View className={cn(
                  "w-12 h-12 rounded-full items-center justify-center mb-3",
                  isSelected ? "bg-brand" : "bg-gray-100"
                )}>
                  <Icon size={24} color={isSelected ? '#FFF' : '#121212'} />
                </View>
                <Text variant="body" weight={isSelected ? "semibold" : "medium"} className="text-center">
                  {service.name}
                </Text>
              </TouchableOpacity>
            )
          })}
        </View>

        {selectedService && (
          <View className="mt-6">
            <Text variant="h3" weight="semibold" className="mb-4">Select Variant</Text>
            {(['Standard Service', 'Deep Cleaning'] as const).map((variant) => {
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
          disabled={!selectedService}
        />
      </View>
    </SafeAreaView>
  );
}
