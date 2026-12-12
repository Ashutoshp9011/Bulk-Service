import { View, SafeAreaView, TextInput, ScrollView, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Button } from '../../../components/ui/Button';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft } from 'lucide-react-native';

export default function CreateBatchStep2() {
  const router = useRouter();
  const [minHomes, setMinHomes] = useState('20');
  const [deadline, setDeadline] = useState('20 Sep');
  const [start, setStart] = useState('22 Sep');
  const [end, setEnd] = useState('24 Sep');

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
              <Text variant="body" weight="medium" className="mb-2">Joining Deadline</Text>
              <TextInput
                className="bg-surface border border-border rounded-xl px-4 py-3 text-base text-primaryText"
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
        </ScrollView>
      </KeyboardAvoidingView>

      <View className="p-4 pb-8 bg-surface border-t border-border">
        <Button 
          title="Continue" 
          onPress={() => router.push('/(resident)/create-batch/3')} 
          disabled={!minHomes || !deadline || !start || !end}
        />
      </View>
    </SafeAreaView>
  );
}
