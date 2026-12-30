import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  batchesApi,
  bookingsApi,
  quotesApi,
  reviewsApi,
  savingsApi,
  servicesApi,
  slotsApi,
  societiesApi,
  usersApi,
} from './endpoints';
import { queryKeys } from './queryClient';
import type {
  BatchCreatePayload,
  BatchJoinPayload,
  BatchUpdatePayload,
  BookingCompletePayload,
  BookingConfirmPayload,
  BookingSchedulePayload,
  QuoteCreatePayload,
  QuoteStatus,
  QuoteUpdatePayload,
  ReviewCreatePayload,
  ServiceSlotCreatePayload,
  SocietyJoinPayload,
  UserUpdatePayload,
  VendorQuotePageDTO,
  VendorQuoteWithBatchDTO,
} from './types';
import { mapUserDtoToUser, useAuthStore } from '../../stores/auth';
import { IS_MOCK_MODE } from '../config';

export function useSocietiesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.societies,
    queryFn: () => societiesApi.list(),
    enabled: enabled && !IS_MOCK_MODE,
  });
}

export function useSocietySearchQuery(queryText: string, enabled = true) {
  const trimmed = queryText.trim();
  return useQuery({
    queryKey: queryKeys.societySearch(trimmed),
    queryFn: () =>
      trimmed.length >= 2 ? societiesApi.search(trimmed) : societiesApi.list(),
    enabled: enabled && !IS_MOCK_MODE,
  });
}

export function useSocietyDetailQuery(societyId?: string | null) {
  return useQuery({
    queryKey: queryKeys.societyDetail(societyId ?? ''),
    queryFn: () => societiesApi.getById(societyId!),
    enabled: Boolean(societyId) && !IS_MOCK_MODE,
  });
}

export function useMySocietyMembershipsQuery(enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.mySocieties,
    queryFn: () => societiesApi.getMyMemberships(),
    enabled: enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useServicesQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.services,
    queryFn: () => servicesApi.list(),
    enabled: enabled && !IS_MOCK_MODE,
  });
}

export function useBatchesQuery(societyId?: string | null, enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.batches(societyId),
    queryFn: () => batchesApi.list(societyId),
    enabled: enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useBatchDetailQuery(batchId?: string | null) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.batchDetail(batchId ?? ''),
    queryFn: () => batchesApi.getById(batchId!),
    enabled: Boolean(batchId) && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useBatchParticipantsQuery(batchId?: string | null, enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.batchParticipants(batchId ?? ''),
    queryFn: () => batchesApi.getParticipants(batchId!),
    enabled: Boolean(batchId) && enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useBatchQuotesQuery(batchId?: string | null, enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.batchQuotes(batchId ?? ''),
    queryFn: () => quotesApi.getByBatch(batchId!),
    enabled: Boolean(batchId) && enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export type VendorQuoteWithBatch = VendorQuoteWithBatchDTO;

export function useVendorQuotesPageQuery(
  params: { skip?: number; limit?: number; status?: QuoteStatus } = { skip: 0, limit: 50 },
  enabled = true
) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const skip = params.skip ?? 0;
  const limit = params.limit ?? 50;
  const status = params.status;
  return useQuery<VendorQuotePageDTO>({
    queryKey: [...queryKeys.vendorQuotes, skip, limit, status ?? 'all'],
    enabled: enabled && isAuthenticated && !IS_MOCK_MODE,
    queryFn: () => quotesApi.getMine({ skip, limit, status }),
  });
}

export function useVendorQuotesQuery(enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.vendorQuotes,
    enabled: enabled && isAuthenticated && !IS_MOCK_MODE,
    queryFn: async (): Promise<VendorQuoteWithBatch[]> => {
      const page = await quotesApi.getMine({ skip: 0, limit: 50 });
      return page.items;
    },
  });
}

export function useUpdateProfileMutation() {
  const updateUser = useAuthStore((s) => s.updateUser);
  return useMutation({
    mutationFn: (payload: UserUpdatePayload) => usersApi.updateMe(payload),
    onSuccess: (updatedDto) => {
      updateUser(mapUserDtoToUser(updatedDto));
    },
  });
}

export function useJoinSocietyMutation() {
  const qc = useQueryClient();
  const refreshUser = useAuthStore((s) => s.refreshUser);
  return useMutation({
    mutationFn: ({ societyId, payload }: { societyId: string; payload: SocietyJoinPayload }) =>
      societiesApi.join(societyId, payload),
    onSuccess: async () => {
      await refreshUser();
      await qc.invalidateQueries({ queryKey: queryKeys.mySocieties });
    },
  });
}

export function useCreateBatchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: BatchCreatePayload) => batchesApi.create(payload),
    onSuccess: async (created) => {
      await qc.invalidateQueries({ queryKey: ['batches'] });
      qc.setQueryData(queryKeys.batchDetail(created._id), created);
    },
  });
}

export function useJoinBatchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ batchId, payload }: { batchId: string; payload: BatchJoinPayload }) =>
      batchesApi.join(batchId, payload),
    onSuccess: async (_res, vars) => {
      await qc.invalidateQueries({ queryKey: ['batches'] });
      await qc.invalidateQueries({ queryKey: queryKeys.batchDetail(vars.batchId) });
      await qc.invalidateQueries({ queryKey: queryKeys.batchParticipants(vars.batchId) });
    },
  });
}

export function useLeaveBatchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (batchId: string) => batchesApi.leave(batchId),
    onSuccess: async (_res, batchId) => {
      await qc.invalidateQueries({ queryKey: ['batches'] });
      await qc.invalidateQueries({ queryKey: queryKeys.batchDetail(batchId) });
      await qc.invalidateQueries({ queryKey: queryKeys.batchParticipants(batchId) });
    },
  });
}

export function useOpenBiddingMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (batchId: string) => batchesApi.openBidding(batchId),
    onSuccess: async (updated) => {
      await qc.invalidateQueries({ queryKey: ['batches'] });
      qc.setQueryData(queryKeys.batchDetail(updated._id), updated);
    },
  });
}

export function useUpdateBatchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ batchId, payload }: { batchId: string; payload: BatchUpdatePayload }) =>
      batchesApi.update(batchId, payload),
    onSuccess: async (updated) => {
      await qc.invalidateQueries({ queryKey: ['batches'] });
      qc.setQueryData(queryKeys.batchDetail(updated._id), updated);
    },
  });
}

export function useCancelBatchMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ batchId, reason }: { batchId: string; reason?: string }) =>
      batchesApi.cancel(batchId, reason),
    onSuccess: async (updated) => {
      await qc.invalidateQueries({ queryKey: ['batches'] });
      qc.setQueryData(queryKeys.batchDetail(updated._id), updated);
    },
  });
}

export function useSubmitQuoteMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: QuoteCreatePayload) => quotesApi.submit(payload),
    onSuccess: async (created) => {
      await qc.invalidateQueries({ queryKey: queryKeys.batchQuotes(created.batch_id) });
      await qc.invalidateQueries({ queryKey: queryKeys.batchDetail(created.batch_id) });
      await qc.invalidateQueries({ queryKey: ['batches'] });
      await qc.invalidateQueries({ queryKey: queryKeys.vendorQuotes });
    },
  });
}

export function useUpdateQuoteMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ quoteId, payload }: { quoteId: string; payload: QuoteUpdatePayload }) =>
      quotesApi.update(quoteId, payload),
    onSuccess: async (updated) => {
      await qc.invalidateQueries({ queryKey: queryKeys.batchQuotes(updated.batch_id) });
      await qc.invalidateQueries({ queryKey: queryKeys.vendorQuotes });
    },
  });
}

export function useReviseQuoteMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ quoteId, message }: { quoteId: string; message: string }) =>
      quotesApi.revise(quoteId, message),
    onSuccess: async (updated) => {
      await qc.invalidateQueries({ queryKey: queryKeys.batchQuotes(updated.batch_id) });
      await qc.invalidateQueries({ queryKey: queryKeys.vendorQuotes });
    },
  });
}

export function useAcceptQuoteMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (quoteId: string) => quotesApi.accept(quoteId),
    onSuccess: async (accepted) => {
      await qc.invalidateQueries({ queryKey: queryKeys.batchQuotes(accepted.batch_id) });
      await qc.invalidateQueries({ queryKey: queryKeys.batchDetail(accepted.batch_id) });
      await qc.invalidateQueries({ queryKey: ['batches'] });
      await qc.invalidateQueries({ queryKey: queryKeys.vendorQuotes });
    },
  });
}

export function useBatchSlotsQuery(batchId?: string | null, enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.slots(batchId ?? ''),
    queryFn: () => slotsApi.listByBatch(batchId!),
    enabled: Boolean(batchId) && enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useCreateServiceSlotMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ServiceSlotCreatePayload) => slotsApi.create(payload),
    onSuccess: async (_created, vars) => {
      await qc.invalidateQueries({ queryKey: queryKeys.slots(vars.batch_id) });
      await qc.invalidateQueries({ queryKey: queryKeys.batchDetail(vars.batch_id) });
    },
  });
}

export function useBookingsQuery(enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.bookings,
    queryFn: () => bookingsApi.list(),
    enabled: enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useBookingDetailQuery(bookingId?: string | null, enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.bookingDetail(bookingId ?? ''),
    queryFn: () => bookingsApi.getById(bookingId!),
    enabled: Boolean(bookingId) && enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useConfirmBookingMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: BookingConfirmPayload) => bookingsApi.confirm(payload),
    onSuccess: async (created) => {
      await qc.invalidateQueries({ queryKey: queryKeys.bookings });
      await qc.invalidateQueries({ queryKey: queryKeys.batchDetail(created.batch_id) });
      await qc.invalidateQueries({ queryKey: ['batches'] });
      qc.setQueryData(queryKeys.bookingDetail(created._id), created);
    },
  });
}

export function useScheduleBookingMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      bookingId,
      payload,
    }: {
      bookingId: string;
      payload: BookingSchedulePayload;
    }) => bookingsApi.schedule(bookingId, payload),
    onSuccess: async (updated) => {
      await qc.invalidateQueries({ queryKey: queryKeys.bookings });
      await qc.invalidateQueries({ queryKey: queryKeys.slots(updated.batch_id) });
      await qc.invalidateQueries({ queryKey: queryKeys.batchDetail(updated.batch_id) });
      await qc.invalidateQueries({ queryKey: ['batches'] });
      qc.setQueryData(queryKeys.bookingDetail(updated._id), updated);
    },
  });
}

export function useStartBookingMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bookingId: string) => bookingsApi.start(bookingId),
    onSuccess: async (updated) => {
      await qc.invalidateQueries({ queryKey: queryKeys.bookings });
      await qc.invalidateQueries({ queryKey: queryKeys.batchDetail(updated.batch_id) });
      await qc.invalidateQueries({ queryKey: ['batches'] });
      qc.setQueryData(queryKeys.bookingDetail(updated._id), updated);
    },
  });
}

export function useGenerateCompletionOtpMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (bookingId: string) => bookingsApi.generateCompletionOtp(bookingId),
    onSuccess: async (_res, bookingId) => {
      await qc.invalidateQueries({ queryKey: queryKeys.bookings });
      await qc.invalidateQueries({ queryKey: queryKeys.bookingDetail(bookingId) });
    },
  });
}

export function useCompleteBookingMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      bookingId,
      payload,
    }: {
      bookingId: string;
      payload: BookingCompletePayload;
    }) => bookingsApi.completeWithOtp(bookingId, payload),
    onSuccess: async (completed) => {
      await qc.invalidateQueries({ queryKey: queryKeys.bookings });
      await qc.invalidateQueries({ queryKey: queryKeys.bookingSavings(completed._id) });
      await qc.invalidateQueries({ queryKey: queryKeys.mySavings });
      await qc.invalidateQueries({ queryKey: queryKeys.societySavings });
      await qc.invalidateQueries({ queryKey: queryKeys.batchDetail(completed.batch_id) });
      await qc.invalidateQueries({ queryKey: ['batches'] });
      qc.setQueryData(queryKeys.bookingDetail(completed._id), completed);
    },
  });
}

export function useBookingSavingsQuery(bookingId?: string | null, enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.bookingSavings(bookingId ?? ''),
    queryFn: () => bookingsApi.getSavings(bookingId!),
    enabled: Boolean(bookingId) && enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useBookingRatingQuery(bookingId?: string | null, enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.bookingRating(bookingId ?? ''),
    queryFn: () => bookingsApi.getRating(bookingId!),
    enabled: Boolean(bookingId) && enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useSubmitBookingRatingMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      bookingId,
      payload,
    }: {
      bookingId: string;
      payload: ReviewCreatePayload;
    }) => bookingsApi.submitRating(bookingId, payload),
    onSuccess: async (review, vars) => {
      await qc.invalidateQueries({ queryKey: queryKeys.bookings });
      await qc.invalidateQueries({ queryKey: queryKeys.bookingDetail(vars.bookingId) });
      await qc.invalidateQueries({ queryKey: queryKeys.vendorReviews(review.vendor_id) });
      qc.setQueryData(queryKeys.bookingRating(vars.bookingId), review);
    },
  });
}

export function useVendorReviewsQuery(vendorId?: string | null, enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.vendorReviews(vendorId ?? ''),
    queryFn: () => reviewsApi.listByVendor(vendorId!),
    enabled: Boolean(vendorId) && enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useMySavingsQuery(enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  return useQuery({
    queryKey: queryKeys.mySavings,
    queryFn: () => savingsApi.getMine(),
    enabled: enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}

export function useSocietySavingsQuery(enabled = true) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const societyId = useAuthStore((s) => s.user?.societyId);
  return useQuery({
    queryKey: queryKeys.societySavings,
    queryFn: () => savingsApi.getSociety(),
    enabled: Boolean(societyId) && enabled && isAuthenticated && !IS_MOCK_MODE,
  });
}
