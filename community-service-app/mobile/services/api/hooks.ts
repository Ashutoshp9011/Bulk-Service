import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  batchesApi,
  quotesApi,
  servicesApi,
  societiesApi,
  usersApi,
} from './endpoints';
import { queryKeys } from './queryClient';
import type {
  BatchCreatePayload,
  BatchDTO,
  BatchJoinPayload,
  BatchUpdatePayload,
  QuoteCreatePayload,
  QuoteDTO,
  QuoteStatus,
  QuoteUpdatePayload,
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
