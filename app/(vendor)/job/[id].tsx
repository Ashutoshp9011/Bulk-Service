import { View, SafeAreaView, ScrollView, TouchableOpacity, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, MapPin, Phone, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { IS_MOCK_MODE } from '../../../services/config';
import { useBatchDetailQuery, useSocietyDetailQuery } from '../../../services/api/hooks';
import { showNotice } from '../../../utils/alert';

export default function JobExecutionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const router = useRouter();

  const [activeUnit, setActiveUnit] = useState<string | null>(null);
  const [otp, setOtp] = useState('');
  const [status, setStatus] = useState('pending');

  const { data: batch, isLoading } = useBatchDetailQuery(batchId);
  const { data: society } = useSocietyDetailQuery(batch?.society_id);

  if (!IS_MOCK_MODE) {
    return (
      <SafeAreaView className="flex-1 bg-background">
        <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
          <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
            <ArrowLeft size={24} color="#121212" />
          </TouchableOpacity>
          <View>
            <Text variant="h3" className="font-semibold">{batch?.service_name || 'Assigned Batch'}</Text>
            <Text variant="caption">{society?.name || ''}</Text>
          </View>
        </View>

        {isLoading ? (
          <View className="flex-1 items-center justify-center">
            <ActivityIndicator size="large" color="#182B3A" />
          </View>
        ) : (
          <ScrollView className="flex-1 px-4 py-6" contentContainerStyle={{ width: '100%', maxWidth: 880, alignSelf: 'center' }}>
            <Card className="mb-6">
              <Text variant="h3" weight="bold" className="mb-2">
                {batch?.service_name || 'Batch Summary'}
              </Text>
              <Text variant="body" className="text-secondaryText mb-4">
                {society?.name || 'Community Society'} · {batch?.service_window || ''}
              </Text>
              <View className="flex-row justify-between pt-3 border-t border-border">
                <Text variant="body" className="text-secondaryText">Participating Homes</Text>
                <Text variant="body" weight="bold">{batch?.joined_count ?? 0}</Text>
              </View>
              <View className="flex-row justify-between mt-2">
                <Text variant="body" className="text-secondaryText">Total Units</Text>
                <Text variant="body" weight="bold">{batch?.total_units ?? 0}</Text>
              </View>
            </Card>

            <Card>
              <Text variant="body" className="text-secondaryText">
                Per-household slot scheduling and OTP start/completion endpoints are not yet enabled on the backend API.
              </Text>
            </Card>
          </ScrollView>
        )}
      </SafeAreaView>
    );
  }

  const job = {
    service: 'AC Service',
    society: 'Green Valley Residency',
    completedUnits: 2,
    totalUnits: 27,
    currentUnit: {
      id: 'unit-1',
      home: 'B-402',
      details: '2 Split ACs',
      resident: 'Soumya',
    },
  };

  const progressPercentage = (job.completedUnits / job.totalUnits) * 100;

  const handleAction = () => {
    if (status === 'pending') {
      setActiveUnit(job.currentUnit.id);
    } else if (status === 'started') {
      setStatus('completed');
      setActiveUnit(null);
    }
  };

  const verifyOtp = () => {
    if (otp.length === 4) {
      setStatus('started');
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">{job.service}</Text>
          <Text variant="caption">{job.society}</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1"
      >
        <ScrollView
          className="flex-1 px-4 py-6"
          contentContainerStyle={{ paddingBottom: 100, width: '100%', maxWidth: 880, alignSelf: 'center' }}
          keyboardShouldPersistTaps="handled"
        >
          <View className="mb-8 mt-2">
            <Text variant="h3" className="font-bold mb-2">Overall Progress</Text>
            <Card>
              <Text variant="body" className="font-semibold mb-2">
                {job.completedUnits} / {job.totalUnits} Units Completed
              </Text>
              <View className="h-2 bg-[#E9E9E6] rounded-full w-full overflow-hidden">
                <View
                  className="h-full bg-positive rounded-full"
                  style={{ width: `${progressPercentage}%` }}
                />
              </View>
            </Card>
          </View>

          <Text variant="h3" className="font-bold mb-4">Current Target</Text>

          <Card className={`mb-6 border-2 ${status === 'started' ? 'border-brand bg-brand/5' : 'border-border'}`}>
            <View className="flex-row justify-between items-start mb-4">
              <View>
                <Text variant="h2" className="font-bold text-brand mb-1">{job.currentUnit.home}</Text>
                <Text variant="body" className="font-semibold">{job.currentUnit.details}</Text>
              </View>
              <View className="bg-surface p-2 rounded-full border border-border">
                <MapPin size={20} color="#182B3A" />
              </View>
            </View>

            <View className="flex-row items-center justify-between border-t border-border pt-4 mt-2">
              <View>
                <Text variant="subtext" className="text-secondaryText mb-0.5">Resident</Text>
                <Text variant="body" className="font-medium">{job.currentUnit.resident}</Text>
              </View>
              <TouchableOpacity
                onPress={() => showNotice('Call Resident', `Contact ${job.currentUnit.resident} (${job.currentUnit.home})`)}
                className="flex-row items-center bg-surface px-4 py-2 rounded-full border border-border"
              >
                <Phone size={14} color="#182B3A" className="mr-2" />
                <Text variant="body" className="font-semibold">Call</Text>
              </TouchableOpacity>
            </View>
          </Card>

          {activeUnit && status === 'pending' && (
            <Card className="mb-6 items-center bg-[#F7F7F5] border-border">
              <ShieldCheck size={32} color="#182B3A" className="mb-3" />
              <Text variant="body" className="font-bold text-center mb-1">Verify Service Start</Text>
              <Text variant="subtext" className="text-secondaryText text-center mb-4">
                Ask the resident for their 4-digit PIN to begin work.
              </Text>

              <TextInput
                className="bg-white border-2 border-brand rounded-xl px-6 py-4 text-3xl font-black text-center tracking-[12px] mb-4 w-full"
                placeholder="----"
                keyboardType="number-pad"
                maxLength={4}
                value={otp}
                onChangeText={setOtp}
              />
              <Button
                title="Verify PIN"
                onPress={verifyOtp}
                disabled={otp.length !== 4}
                className="w-full"
              />
            </Card>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {(!activeUnit || status === 'started') && (
        <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 pb-8 shadow-sm">
          <Button
            title={status === 'started' ? 'Mark Completed' : 'Arrived at Location'}
            onPress={handleAction}
            variant={status === 'started' ? 'primary' : 'secondary'}
          />
        </View>
      )}
    </SafeAreaView>
  );
}
