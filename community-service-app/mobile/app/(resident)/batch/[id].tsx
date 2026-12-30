import { View, SafeAreaView, ScrollView, TouchableOpacity, Share, ActivityIndicator, TextInput } from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusPill } from '../../../components/ui/StatusPill';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ArrowLeft, Users, Receipt, CalendarClock } from 'lucide-react-native';
import { useAuthStore } from '../../../stores/auth';
import { IS_MOCK_MODE } from '../../../services/config';
import { MOCK_BATCHES } from '../../../services/mock/data';
import {
  useBatchDetailQuery,
  useBookingsQuery,
  useCancelBatchMutation,
  useLeaveBatchMutation,
  useOpenBiddingMutation,
  useSocietyDetailQuery,
  useUpdateBatchMutation,
} from '../../../services/api/hooks';
import { getErrorMessage } from '../../../services/api/client';
import { formatDateTimeLabel } from '../../../utils/format';
import { showNotice } from '../../../utils/alert';

export default function BatchDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const router = useRouter();
  const { user } = useAuthStore();
  const [actionError, setActionError] = useState<string | null>(null);
  const [isEditingSchedule, setIsEditingSchedule] = useState(false);
  const [editDeadline, setEditDeadline] = useState('');
  const [editWindow, setEditWindow] = useState('');

  const isCoordinator = Boolean(user?.isCoordinator);
  const {
    data: remoteBatch,
    isLoading,
    isError,
    error,
    refetch,
  } = useBatchDetailQuery(batchId);
  const { data: society } = useSocietyDetailQuery(remoteBatch?.society_id);
  const { data: bookings } = useBookingsQuery();
  const existingBooking = bookings?.find((b) => b.batch_id === batchId);

  const leaveMutation = useLeaveBatchMutation();
  const openBiddingMutation = useOpenBiddingMutation();
  const updateBatchMutation = useUpdateBatchMutation();
  const cancelMutation = useCancelBatchMutation();

  const mockBatch = IS_MOCK_MODE
    ? MOCK_BATCHES.find((b) => b.id === batchId) || MOCK_BATCHES[0]
    : null;

  const batch = mockBatch
    ? {
        serviceName: mockBatch.serviceName,
        societyName: mockBatch.societyName,
        statusLabel: mockBatch.status === 'COLLECTING' ? 'Collecting Demand' : 'Vendor Selected',
        rawStatus: mockBatch.status,
        joinedCount: mockBatch.joinedCount,
        targetCount: mockBatch.targetCount,
        expectedRateRange: `${mockBatch.expectedRateRange} / unit`,
        typicalIndividualPrice: mockBatch.typicalIndividualPrice,
        joinDeadline: mockBatch.joinDeadline,
        serviceWindow: mockBatch.serviceWindow,
        totalUnits: mockBatch.totalUnits,
        vendorsInterested: 4,
        isJoined: false,
      }
    : remoteBatch
    ? {
        serviceName: remoteBatch.service_name,
        societyName: society?.name || 'Community Society',
        statusLabel:
          remoteBatch.status === 'COLLECTING'
            ? 'Collecting Demand'
            : remoteBatch.status === 'BIDDING'
            ? 'Bidding Open'
            : remoteBatch.status === 'VENDOR_SELECTED'
            ? 'Vendor Selected'
            : remoteBatch.status === 'SCHEDULING'
            ? 'Scheduling Open'
            : remoteBatch.status === 'IN_PROGRESS'
            ? 'In Progress'
            : remoteBatch.status === 'COMPLETED'
            ? 'Completed'
            : remoteBatch.status === 'CANCELLED'
            ? 'Cancelled'
            : remoteBatch.status,
        rawStatus: remoteBatch.status,
        joinedCount: remoteBatch.joined_count,
        targetCount: remoteBatch.target_count,
        expectedRateRange: remoteBatch.expected_rate_range,
        typicalIndividualPrice: remoteBatch.typical_individual_price,
        joinDeadline: formatDateTimeLabel(remoteBatch.join_deadline),
        serviceWindow: remoteBatch.service_window,
        totalUnits: remoteBatch.total_units,
        vendorsInterested: remoteBatch.vendors_interested,
        isJoined: Boolean(remoteBatch.is_joined),
      }
    : null;

  const progressPercentage = batch
    ? Math.min(100, Math.round((batch.joinedCount / Math.max(1, batch.targetCount)) * 100))
    : 0;

  const handleShare = async () => {
    if (!batch) return;
    try {
      await Share.share({
        message: `Join our community ${batch.serviceName} batch at ${batch.societyName} to get a bulk discount! ${batch.joinedCount}/${batch.targetCount} homes joined.`,
      });
    } catch {
      // Ignore user share cancellation
    }
  };

  const handleLeaveBatch = async () => {
    setActionError(null);
    if (IS_MOCK_MODE) {
      router.replace('/(tabs)/batches');
      return;
    }
    try {
      await leaveMutation.mutateAsync(batchId);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to leave batch.'));
    }
  };

  const handleOpenBidding = async () => {
    setActionError(null);
    if (IS_MOCK_MODE) return;
    try {
      await openBiddingMutation.mutateAsync(batchId);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to open bidding for this batch.'));
    }
  };

  const handleCancelBatch = async () => {
    setActionError(null);
    if (IS_MOCK_MODE) {
      router.replace('/(tabs)/batches');
      return;
    }
    try {
      await cancelMutation.mutateAsync({ batchId });
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to cancel batch.'));
    }
  };

  const handleToggleEditSchedule = () => {
    if (!batch) return;
    if (IS_MOCK_MODE) {
      showNotice('Join Deadline', `Current deadline: ${batch.joinDeadline}`);
      return;
    }
    setEditDeadline(remoteBatch?.join_deadline?.slice(0, 10) || '');
    setEditWindow(batch.serviceWindow);
    setIsEditingSchedule((prev) => !prev);
  };

  const handleSaveSchedule = async () => {
    setActionError(null);
    const payload: { join_deadline?: string; service_window?: string } = {};
    if (editDeadline.trim()) {
      const parsed = new Date(editDeadline.trim());
      if (Number.isNaN(parsed.getTime())) {
        setActionError('Enter a valid deadline date (YYYY-MM-DD).');
        return;
      }
      payload.join_deadline = parsed.toISOString();
    }
    if (editWindow.trim()) {
      payload.service_window = editWindow.trim();
    }
    try {
      await updateBatchMutation.mutateAsync({ batchId, payload });
      setIsEditingSchedule(false);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Unable to update batch schedule.'));
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background relative">
      <View className="flex-row items-center px-4 py-4 border-b border-border bg-surface mt-2">
        <TouchableOpacity onPress={() => router.back()} className="p-2 -ml-2 mr-2">
          <ArrowLeft size={24} color="#121212" />
        </TouchableOpacity>
        <View>
          <Text variant="h3" className="font-semibold">{batch?.serviceName || 'Batch Detail'}</Text>
          <Text variant="caption">{batch?.societyName || ''}</Text>
        </View>
      </View>

      {!IS_MOCK_MODE && isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#182B3A" />
        </View>
      ) : !IS_MOCK_MODE && isError ? (
        <View className="flex-1 px-4 justify-center items-center">
          <Card className="w-full max-w-md items-center py-6">
            <Text variant="body" className="text-error text-center mb-4">
              {getErrorMessage(error, 'Unable to load batch details.')}
            </Text>
            <Button title="Retry" variant="secondary" onPress={() => void refetch()} />
          </Card>
        </View>
      ) : batch ? (
        <>
          <ScrollView
            className="flex-1 px-4 py-6"
            contentContainerStyle={{ paddingBottom: 120, width: '100%', maxWidth: 960, alignSelf: 'center' }}
          >
            <StatusPill
              status={batch.statusLabel}
              variant={
                batch.rawStatus === 'VENDOR_SELECTED'
                  ? 'success'
                  : batch.rawStatus === 'CANCELLED'
                  ? 'error'
                  : 'default'
              }
              className="mb-6"
            />

            {actionError && (
              <View className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 mb-6">
                <Text variant="subtext" className="text-error text-center">
                  {actionError}
                </Text>
              </View>
            )}

            {isCoordinator && (
              <View className="mb-8">
                <Text variant="h3" className="font-bold mb-4">Coordinator Overview</Text>
                <View className="flex-row justify-between mb-4">
                  <View className="bg-surface p-4 rounded-xl border border-border flex-1 mr-2 items-center">
                    <Text variant="h2" className="font-bold text-brand">{batch.joinedCount}</Text>
                    <Text variant="subtext" className="text-secondaryText mt-1">Homes</Text>
                  </View>
                  <View className="bg-surface p-4 rounded-xl border border-border flex-1 mx-1 items-center">
                    <Text variant="h2" className="font-bold text-brand">{batch.totalUnits}</Text>
                    <Text variant="subtext" className="text-secondaryText mt-1">Units</Text>
                  </View>
                  <View className="bg-surface p-4 rounded-xl border border-border flex-1 ml-2 items-center">
                    <Text variant="h2" className="font-bold text-brand">{batch.vendorsInterested}</Text>
                    <Text variant="subtext" className="text-secondaryText mt-1">Quotes</Text>
                  </View>
                </View>

                <View className="space-y-3">
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => router.push(`/(resident)/batch/${batchId}/participants`)}
                    className="flex-row items-center bg-surface p-4 rounded-xl border border-border"
                  >
                    <Users size={20} color="#182B3A" className="mr-3" />
                    <Text variant="body" className="font-medium flex-1">Participants</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => router.push(`/(resident)/batch/${batchId}/quotes`)}
                    className="flex-row items-center bg-brand/5 p-4 rounded-xl border border-brand/20"
                  >
                    <Receipt size={20} color="#182B3A" className="mr-3" />
                    <Text variant="body" className="font-medium flex-1 text-brand">Vendor Quotes</Text>
                    <View className="bg-brand px-2 py-0.5 rounded-full">
                      <Text variant="caption" className="text-white font-bold">{batch.vendorsInterested} Quotes</Text>
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={handleToggleEditSchedule}
                    className="flex-row items-center bg-surface p-4 rounded-xl border border-border"
                  >
                    <CalendarClock size={20} color="#182B3A" className="mr-3" />
                    <Text variant="body" className="font-medium flex-1">
                      Edit Deadline / Window ({batch.joinDeadline})
                    </Text>
                  </TouchableOpacity>
                </View>

                {isEditingSchedule && !IS_MOCK_MODE && (
                  <Card className="mt-3">
                    <Text variant="subtext" className="font-semibold mb-2">New Join Deadline (YYYY-MM-DD)</Text>
                    <TextInput
                      className="bg-background border border-border rounded-xl px-4 py-3 text-base text-primaryText mb-3"
                      placeholder="YYYY-MM-DD"
                      value={editDeadline}
                      onChangeText={setEditDeadline}
                    />
                    <Text variant="subtext" className="font-semibold mb-2">Service Window</Text>
                    <TextInput
                      className="bg-background border border-border rounded-xl px-4 py-3 text-base text-primaryText mb-4"
                      placeholder="e.g. 25–27 Sep"
                      value={editWindow}
                      onChangeText={setEditWindow}
                    />
                    <Button
                      title="Save Schedule"
                      isLoading={updateBatchMutation.isPending}
                      onPress={handleSaveSchedule}
                    />
                  </Card>
                )}

                {!IS_MOCK_MODE && (
                  <View className="mt-4 space-y-2">
                    {batch.rawStatus === 'COLLECTING' && (
                      <Button
                        title="Open Vendor Bidding"
                        isLoading={openBiddingMutation.isPending}
                        onPress={handleOpenBidding}
                      />
                    )}
                    {batch.rawStatus !== 'COMPLETED' && batch.rawStatus !== 'CANCELLED' && (
                      <Button
                        title="Cancel Batch"
                        variant="outline"
                        isLoading={cancelMutation.isPending}
                        onPress={handleCancelBatch}
                      />
                    )}
                  </View>
                )}
              </View>
            )}

            <Text variant="h3" className="font-bold mb-4">Demand progress</Text>
            <Card className="mb-6">
              <Text variant="body" className="font-semibold mb-2">
                {batch.joinedCount} / {batch.targetCount} homes
              </Text>
              <View className="h-2 bg-[#E9E9E6] rounded-full w-full mb-2 overflow-hidden">
                <View
                  className="h-full bg-positive rounded-full"
                  style={{ width: `${progressPercentage}%` }}
                />
              </View>
              <Text variant="subtext" className="text-secondaryText">
                {Math.max(0, batch.targetCount - batch.joinedCount)} more homes needed
              </Text>
            </Card>

            <Text variant="h3" className="font-bold mb-4">Pricing</Text>
            <Card className="mb-6">
              <View className="flex-row justify-between mb-3 pb-3 border-b border-border">
                <Text variant="body">Expected</Text>
                <Text variant="body" className="font-bold text-positive">{batch.expectedRateRange}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text variant="subtext" className="text-secondaryText">Typical individual price</Text>
                <Text variant="subtext" className="text-secondaryText line-through">{batch.typicalIndividualPrice}</Text>
              </View>
            </Card>

            <Text variant="h3" className="font-bold mb-4">Timeline</Text>
            <Card className="mb-6">
              <View className="flex-row justify-between mb-3">
                <Text variant="body" className="text-secondaryText">Join before</Text>
                <Text variant="body" className="font-medium">{batch.joinDeadline}</Text>
              </View>
              <View className="flex-row justify-between">
                <Text variant="body" className="text-secondaryText">Service window</Text>
                <Text variant="body" className="font-medium">{batch.serviceWindow}</Text>
              </View>
            </Card>
          </ScrollView>

          {!isCoordinator && batch.rawStatus === 'COLLECTING' && (
            <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 flex-row items-center justify-between shadow-sm">
              <TouchableOpacity onPress={handleShare} className="py-3.5 px-6 rounded-xl border border-border mr-3 bg-background">
                <Text variant="body" className="font-medium">Share</Text>
              </TouchableOpacity>
              {batch.isJoined ? (
                <Button
                  title="Leave Batch"
                  variant="outline"
                  isLoading={leaveMutation.isPending}
                  onPress={handleLeaveBatch}
                  className="flex-1"
                />
              ) : (
                <Button
                  title="Join Batch"
                  onPress={() => router.push(`/(resident)/join/${batchId}`)}
                  className="flex-1"
                />
              )}
            </View>
          )}

          {(batch.rawStatus === 'VENDOR_SELECTED' ||
            batch.rawStatus === 'SCHEDULING' ||
            batch.rawStatus === 'IN_PROGRESS' ||
            existingBooking) && (
            <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 shadow-sm">
              {existingBooking ? (
                <Button
                  title={
                    existingBooking.status === 'CONFIRMED'
                      ? 'Choose Time Slot'
                      : 'Track My Booking'
                  }
                  onPress={() =>
                    router.push(
                      existingBooking.status === 'CONFIRMED'
                        ? `/(resident)/slot/${batchId}?bookingId=${existingBooking._id}`
                        : `/(resident)/booking/${existingBooking._id}`
                    )
                  }
                />
              ) : (
                <Button
                  title="View Selected Deal"
                  onPress={() => router.push(`/(resident)/deal/${batchId}`)}
                />
              )}
            </View>
          )}
        </>
      ) : null}
    </SafeAreaView>
  );
}
