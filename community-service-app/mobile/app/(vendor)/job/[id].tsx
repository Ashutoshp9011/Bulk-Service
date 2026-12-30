import {
  View,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Text } from '../../../components/ui/Text';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { StatusPill } from '../../../components/ui/StatusPill';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Calendar, Clock, MapPin, Phone, Plus, ShieldCheck } from 'lucide-react-native';
import { useState } from 'react';
import { IS_MOCK_MODE } from '../../../services/config';
import {
  useBatchDetailQuery,
  useBatchSlotsQuery,
  useBookingsQuery,
  useCompleteBookingMutation,
  useCreateServiceSlotMutation,
  useSocietyDetailQuery,
  useStartBookingMutation,
} from '../../../services/api/hooks';
import { getErrorMessage } from '../../../services/api/client';
import { formatShortDate, formatTimeWindow } from '../../../utils/format';
import { showNotice } from '../../../utils/alert';

function getTomorrowIsoDate(): string {
  const dt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function JobExecutionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const batchId = typeof id === 'string' ? id : '';
  const router = useRouter();

  // Mock-mode state
  const [activeUnit, setActiveUnit] = useState<string | null>(null);
  const [mockOtp, setMockOtp] = useState('');
  const [mockStatus, setMockStatus] = useState('pending');

  // Slot creation form state
  const [showSlotForm, setShowSlotForm] = useState(false);
  const [slotDate, setSlotDate] = useState(getTomorrowIsoDate);
  const [slotStartTime, setSlotStartTime] = useState('09:00');
  const [slotEndTime, setSlotEndTime] = useState('12:00');
  const [slotCapacity, setSlotCapacity] = useState('5');
  const [slotError, setSlotError] = useState<string | null>(null);

  // Per-booking OTP verification state
  const [otpByBooking, setOtpByBooking] = useState<Record<string, string>>({});
  const [bookingErrors, setBookingErrors] = useState<Record<string, string | null>>({});

  const {
    data: batch,
    isLoading: batchLoading,
    isError: batchError,
    error: batchErrObj,
    refetch: refetchBatch,
  } = useBatchDetailQuery(batchId);
  const { data: society } = useSocietyDetailQuery(batch?.society_id);
  const {
    data: slots,
    isLoading: slotsLoading,
    isError: slotsError,
    refetch: refetchSlots,
  } = useBatchSlotsQuery(batchId);
  const {
    data: allBookings,
    isLoading: bookingsLoading,
    isError: bookingsError,
    refetch: refetchBookings,
  } = useBookingsQuery();

  const createSlotMutation = useCreateServiceSlotMutation();
  const startBookingMutation = useStartBookingMutation();
  const completeBookingMutation = useCompleteBookingMutation();

  const batchBookings = (allBookings ?? []).filter((b) => b.batch_id === batchId);
  const completedBookingsCount = batchBookings.filter((b) => b.status === 'COMPLETED').length;

  const handleCreateSlot = async () => {
    setSlotError(null);
    const parsedCapacity = Number.parseInt(slotCapacity, 10);
    if (!Number.isFinite(parsedCapacity) || parsedCapacity < 1) {
      setSlotError('Capacity must be a positive integer.');
      return;
    }
    const startDt = new Date(`${slotDate.trim()}T${slotStartTime.trim()}:00`);
    const endDt = new Date(`${slotDate.trim()}T${slotEndTime.trim()}:00`);
    if (Number.isNaN(startDt.getTime()) || Number.isNaN(endDt.getTime())) {
      setSlotError('Enter valid date (YYYY-MM-DD) and 24h times (HH:MM).');
      return;
    }
    if (startDt.getTime() <= Date.now()) {
      setSlotError('Slot start time must be in the future.');
      return;
    }
    if (endDt.getTime() <= startDt.getTime()) {
      setSlotError('Slot end time must be after start time.');
      return;
    }

    try {
      await createSlotMutation.mutateAsync({
        batch_id: batchId,
        starts_at: startDt.toISOString(),
        ends_at: endDt.toISOString(),
        capacity: parsedCapacity,
      });
      setShowSlotForm(false);
    } catch (err) {
      setSlotError(getErrorMessage(err, 'Unable to create service slot.'));
    }
  };

  const handleStartBooking = async (bookingId: string) => {
    setBookingErrors((prev) => ({ ...prev, [bookingId]: null }));
    try {
      await startBookingMutation.mutateAsync(bookingId);
    } catch (err) {
      setBookingErrors((prev) => ({
        ...prev,
        [bookingId]: getErrorMessage(err, 'Unable to start this job.'),
      }));
    }
  };

  const handleCompleteBooking = async (bookingId: string) => {
    const code = (otpByBooking[bookingId] || '').trim();
    if (!/^\d{6}$/.test(code)) {
      setBookingErrors((prev) => ({ ...prev, [bookingId]: 'Enter the 6-digit resident OTP.' }));
      return;
    }
    setBookingErrors((prev) => ({ ...prev, [bookingId]: null }));
    try {
      await completeBookingMutation.mutateAsync({ bookingId, payload: { otp: code } });
      setOtpByBooking((prev) => ({ ...prev, [bookingId]: '' }));
    } catch (err) {
      setBookingErrors((prev) => ({
        ...prev,
        [bookingId]: getErrorMessage(err, 'Invalid or expired completion OTP.'),
      }));
    }
  };

  if (!IS_MOCK_MODE) {
    const isLoading = batchLoading || slotsLoading || bookingsLoading;
    const slotMap = new Map((slots ?? []).map((s) => [s._id, s]));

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
        ) : batchError ? (
          <View className="p-4 w-full max-w-[880px] self-center">
            <Card className="items-center py-6">
              <Text variant="body" className="text-error text-center mb-4">
                {getErrorMessage(batchErrObj, 'Unable to load job details.')}
              </Text>
              <Button title="Retry" variant="secondary" onPress={() => void refetchBatch()} />
            </Card>
          </View>
        ) : (
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            className="flex-1"
          >
            <ScrollView
              className="flex-1 px-4 py-6"
              contentContainerStyle={{ paddingBottom: 48, width: '100%', maxWidth: 880, alignSelf: 'center' }}
              keyboardShouldPersistTaps="handled"
            >
              <Card className="mb-6">
                <View className="flex-row justify-between items-start mb-2">
                  <Text variant="h3" weight="bold" className="flex-1 mr-2">
                    {batch?.service_name || 'Batch Summary'}
                  </Text>
                  <StatusPill
                    status={batch?.status || 'VENDOR_SELECTED'}
                    variant={batch?.status === 'COMPLETED' ? 'success' : 'brand'}
                  />
                </View>
                <Text variant="body" className="text-secondaryText mb-4">
                  {society?.name || 'Community Society'} · {batch?.service_window || ''}
                </Text>
                <View className="flex-row justify-between pt-3 border-t border-border">
                  <Text variant="body" className="text-secondaryText">Completed Bookings</Text>
                  <Text variant="body" weight="bold">
                    {completedBookingsCount} / {batchBookings.length}
                  </Text>
                </View>
                <View className="flex-row justify-between mt-2">
                  <Text variant="body" className="text-secondaryText">Total Batch Units</Text>
                  <Text variant="body" weight="bold">{batch?.total_units ?? 0}</Text>
                </View>
              </Card>

              <View className="flex-row justify-between items-center mb-3">
                <Text variant="h3" weight="bold">Service Slots</Text>
                {batch?.status === 'VENDOR_SELECTED' && (
                  <TouchableOpacity
                    onPress={() => setShowSlotForm((prev) => !prev)}
                    className="flex-row items-center bg-brand px-3 py-1.5 rounded-full"
                  >
                    <Plus size={14} color="#FFFFFF" className="mr-1" />
                    <Text variant="caption" className="text-white font-semibold">
                      {showSlotForm ? 'Close' : 'Add Slot'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {showSlotForm && (
                <Card className="mb-4">
                  <Text variant="body" weight="semibold" className="mb-3">
                    Create Capacity-Limited Slot
                  </Text>
                  <Text variant="caption" className="text-secondaryText mb-1">Date (YYYY-MM-DD)</Text>
                  <TextInput
                    className="bg-background border border-border rounded-xl px-4 py-3 text-base text-primaryText mb-3"
                    value={slotDate}
                    onChangeText={setSlotDate}
                    placeholder="2026-12-31"
                  />
                  <View className="flex-row gap-3 mb-3">
                    <View className="flex-1">
                      <Text variant="caption" className="text-secondaryText mb-1">Start (HH:MM)</Text>
                      <TextInput
                        className="bg-background border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                        value={slotStartTime}
                        onChangeText={setSlotStartTime}
                        placeholder="09:00"
                      />
                    </View>
                    <View className="flex-1">
                      <Text variant="caption" className="text-secondaryText mb-1">End (HH:MM)</Text>
                      <TextInput
                        className="bg-background border border-border rounded-xl px-4 py-3 text-base text-primaryText"
                        value={slotEndTime}
                        onChangeText={setSlotEndTime}
                        placeholder="12:00"
                      />
                    </View>
                  </View>
                  <Text variant="caption" className="text-secondaryText mb-1">Max Resident Capacity</Text>
                  <TextInput
                    className="bg-background border border-border rounded-xl px-4 py-3 text-base text-primaryText mb-3"
                    value={slotCapacity}
                    onChangeText={setSlotCapacity}
                    keyboardType="number-pad"
                    placeholder="5"
                  />
                  {slotError && (
                    <Text variant="subtext" className="text-error mb-3">{slotError}</Text>
                  )}
                  <Button
                    title="Publish Service Slot"
                    isLoading={createSlotMutation.isPending}
                    onPress={handleCreateSlot}
                  />
                </Card>
              )}

              {slotsError ? (
                <Card className="mb-6 items-center py-4">
                  <Text variant="subtext" className="text-error mb-3">Unable to load slots.</Text>
                  <Button title="Retry" variant="secondary" onPress={() => void refetchSlots()} />
                </Card>
              ) : (slots ?? []).length === 0 ? (
                <Card className="mb-6">
                  <Text variant="body" className="text-secondaryText text-center">
                    No service slots published yet. Add a slot so residents can schedule their visits.
                  </Text>
                </Card>
              ) : (
                <View className="space-y-3 mb-6">
                  {(slots ?? []).map((slot) => (
                    <Card key={slot._id} className="flex-row justify-between items-center">
                      <View className="flex-row items-center">
                        <Calendar size={18} color="#182B3A" className="mr-3" />
                        <View>
                          <Text variant="body" weight="semibold">{formatShortDate(slot.starts_at)}</Text>
                          <Text variant="subtext" className="text-secondaryText">
                            {formatTimeWindow(slot.starts_at, slot.ends_at)}
                          </Text>
                        </View>
                      </View>
                      <Text variant="subtext" weight="semibold" className="text-brand">
                        {slot.reserved_count} / {slot.capacity} booked
                      </Text>
                    </Card>
                  ))}
                </View>
              )}

              <Text variant="h3" weight="bold" className="mb-3">Resident Bookings & On-Site OTP</Text>

              {bookingsError ? (
                <Card className="items-center py-4">
                  <Text variant="subtext" className="text-error mb-3">Unable to load bookings.</Text>
                  <Button title="Retry" variant="secondary" onPress={() => void refetchBookings()} />
                </Card>
              ) : batchBookings.length === 0 ? (
                <Card>
                  <Text variant="body" className="text-secondaryText text-center">
                    No residents have confirmed bookings for this batch yet.
                  </Text>
                </Card>
              ) : (
                <View className="space-y-4">
                  {batchBookings.map((bk) => {
                    const matchedSlot = bk.slot_id ? slotMap.get(bk.slot_id) : undefined;
                    const otpVal = otpByBooking[bk._id] || '';
                    const bkErr = bookingErrors[bk._id];
                    const canVerify = bk.status === 'SCHEDULED' || bk.status === 'IN_PROGRESS';

                    return (
                      <Card key={bk._id}>
                        <View className="flex-row justify-between items-start mb-3">
                          <View>
                            <Text variant="h3" weight="bold" className="text-brand">
                              {bk.unit_label || `Booking ${bk._id.slice(-6)}`}
                            </Text>
                            <Text variant="subtext" className="text-secondaryText">
                              {bk.unit_count} unit{bk.unit_count === 1 ? '' : 's'} · ₹
                              {Math.round((bk.unit_price_paise * bk.unit_count) / 100)}
                            </Text>
                          </View>
                          <StatusPill
                            status={bk.status}
                            variant={bk.status === 'COMPLETED' ? 'success' : 'brand'}
                          />
                        </View>

                        {matchedSlot && (
                          <View className="flex-row items-center mb-3">
                            <Clock size={14} color="#727272" className="mr-2" />
                            <Text variant="subtext" className="text-secondaryText">
                              {formatShortDate(matchedSlot.starts_at)} ·{' '}
                              {formatTimeWindow(matchedSlot.starts_at, matchedSlot.ends_at)}
                            </Text>
                          </View>
                        )}

                        {bk.status === 'SCHEDULED' && (
                          <Button
                            title="Start Service"
                            variant="secondary"
                            isLoading={startBookingMutation.isPending}
                            onPress={() => void handleStartBooking(bk._id)}
                            className="mb-3"
                          />
                        )}

                        {canVerify && (
                          <View className="pt-3 border-t border-border">
                            <View className="flex-row items-center mb-2">
                              <ShieldCheck size={16} color="#182B3A" className="mr-2" />
                              <Text variant="subtext" weight="semibold">
                                Enter Resident 6-Digit Completion OTP
                              </Text>
                            </View>
                            <TextInput
                              className="bg-background border border-border rounded-xl px-4 py-3 text-xl font-bold text-center tracking-[8px] mb-3"
                              placeholder="000000"
                              keyboardType="number-pad"
                              maxLength={6}
                              value={otpVal}
                              onChangeText={(text) =>
                                setOtpByBooking((prev) => ({
                                  ...prev,
                                  [bk._id]: text.replace(/\D/g, ''),
                                }))
                              }
                            />
                            {bkErr && (
                              <Text variant="subtext" className="text-error mb-3 text-center">
                                {bkErr}
                              </Text>
                            )}
                            <Button
                              title="Verify OTP & Complete"
                              isLoading={completeBookingMutation.isPending}
                              disabled={otpVal.length !== 6}
                              onPress={() => void handleCompleteBooking(bk._id)}
                            />
                          </View>
                        )}
                      </Card>
                    );
                  })}
                </View>
              )}
            </ScrollView>
          </KeyboardAvoidingView>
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
    if (mockStatus === 'pending') {
      setActiveUnit(job.currentUnit.id);
    } else if (mockStatus === 'started') {
      setMockStatus('completed');
      setActiveUnit(null);
    }
  };

  const verifyOtp = () => {
    if (mockOtp.length === 6) {
      setMockStatus('started');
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

          <Card className={`mb-6 border-2 ${mockStatus === 'started' ? 'border-brand bg-brand/5' : 'border-border'}`}>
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

          {activeUnit && mockStatus === 'pending' && (
            <Card className="mb-6 items-center bg-[#F7F7F5] border-border">
              <ShieldCheck size={32} color="#182B3A" className="mb-3" />
              <Text variant="body" className="font-bold text-center mb-1">Verify Service Completion</Text>
              <Text variant="subtext" className="text-secondaryText text-center mb-4">
                Ask the resident for their 6-digit OTP to complete the visit.
              </Text>

              <TextInput
                className="bg-white border-2 border-brand rounded-xl px-6 py-4 text-3xl font-black text-center tracking-[8px] mb-4 w-full"
                placeholder="------"
                keyboardType="number-pad"
                maxLength={6}
                value={mockOtp}
                onChangeText={setMockOtp}
              />
              <Button
                title="Verify OTP"
                onPress={verifyOtp}
                disabled={mockOtp.length !== 6}
                className="w-full"
              />
            </Card>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {(!activeUnit || mockStatus === 'started') && (
        <View className="absolute bottom-0 left-0 right-0 bg-surface border-t border-border p-4 pb-8 shadow-sm">
          <Button
            title={mockStatus === 'started' ? 'Mark Completed' : 'Arrived at Location'}
            onPress={handleAction}
            variant={mockStatus === 'started' ? 'primary' : 'secondary'}
          />
        </View>
      )}
    </SafeAreaView>
  );
}
