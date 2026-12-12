import { View, SafeAreaView, ScrollView, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { Text } from '../../../../../../components/ui/Text';
import { Button } from '../../../../../../components/ui/Button';
import { Card } from '../../../../../../components/ui/Card';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Check } from 'lucide-react-native';
import { useState } from 'react';

export default function RequestRevisionScreen() {
  const router = useRouter();
  const [selectedReasons, setSelectedReasons] = useState<string[]>([]);
  const [message, setMessage] = useState('');

  const reasons = [
    'Request better price',
    'Longer warranty',
    'Earlier completion',
    'Larger team'
  ];

  const toggleReason = (reason: string) => {
    if (selectedReasons.includes(reason)) {
      setSelectedReasons(selectedReasons.filter(r => r !== reason));
    } else {
      setSelectedReasons([...selectedReasons, reason]);
    }
  };

  const handleSendRequest = () => {
    // Send request logic
    router.back();
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">Request Revision</Text>
          <Text variant="caption">CoolCare Services</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
      <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ paddingBottom: 100 }} keyboardShouldPersistTaps="handled">
        
        <Text variant="body" className="text-secondaryText mb-6">
          Ask the vendor to revise their quotation based on the community's needs.
        </Text>

        <Text variant="h3" className="font-bold mb-4">What needs revision?</Text>
        
        <Card className="mb-8 p-2">
          {reasons.map((reason, index) => {
            const isSelected = selectedReasons.includes(reason);
            return (
              <TouchableOpacity
                key={reason}
                onPress={() => toggleReason(reason)}
                activeOpacity={0.7}
                className={`flex-row items-center justify-between p-4 ${
                  index < reasons.length - 1 ? 'border-b border-border' : ''
                }`}
              >
                <Text variant="body" className={`font-medium ${isSelected ? 'text-brand' : 'text-primaryText'}`}>
                  {reason}
                </Text>
                <View className={`w-6 h-6 rounded-md items-center justify-center border ${
                  isSelected ? 'bg-brand border-brand' : 'bg-surface border-border'
                }`}>
                  {isSelected && <Check size={16} color="#FFFFFF" />}
                </View>
              </TouchableOpacity>
            )
          })}
        </Card>

        <Text variant="h3" className="font-bold mb-4">Message (Optional)</Text>
        <TextInput
          className="bg-surface border border-border rounded-xl p-4 text-base text-primaryText mb-2"
          placeholder="Add any specific details here..."
          placeholderTextColor="#727272"
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          maxLength={200}
          value={message}
          onChangeText={setMessage}
          style={{ minHeight: 120 }}
        />
        <Text variant="caption" className="text-secondaryText text-right">
          {message.length} / 200
        </Text>

      </ScrollView>
      </KeyboardAvoidingView>

      {/* Fixed Bottom Action */}
      <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 pb-8 shadow-sm">
        <Button 
          title="Send Request" 
          onPress={handleSendRequest}
          disabled={selectedReasons.length === 0}
        />
      </View>
    </SafeAreaView>
  );
}
