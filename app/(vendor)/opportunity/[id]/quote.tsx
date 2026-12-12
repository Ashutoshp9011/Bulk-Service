import { View, SafeAreaView, ScrollView, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { Text } from '../../../../components/ui/Text';
import { Button } from '../../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useState } from 'react';

export default function SubmitQuoteScreen() {
  const router = useRouter();
  const [price, setPrice] = useState('');
  const [teamSize, setTeamSize] = useState('');
  const [completionDays, setCompletionDays] = useState('');
  const [warrantyDays, setWarrantyDays] = useState('');

  const isValid = price && teamSize && completionDays && warrantyDays;

  const handleSubmit = () => {
    // Submit quote logic, return to opportunities list
    router.replace('/(vendor)/opportunities');
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">Submit Quote</Text>
          <Text variant="caption">AC Service (27 Units)</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
      <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 100, width: '100%', maxWidth: 800, alignSelf: 'center' }} keyboardShouldPersistTaps="handled">
        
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
            onChangeText={setPrice}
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
            onChangeText={setTeamSize}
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
            onChangeText={setCompletionDays}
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
            onChangeText={setWarrantyDays}
          />
        </View>

      </ScrollView>
      </KeyboardAvoidingView>

      {/* Fixed Bottom Action */}
      <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 pb-8 shadow-sm">
        <Button 
          title="Submit Quote" 
          onPress={handleSubmit}
          disabled={!isValid}
        />
      </View>
    </SafeAreaView>
  );
}
