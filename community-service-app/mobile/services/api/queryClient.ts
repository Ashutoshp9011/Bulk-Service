import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './client';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (failureCount, error) => {
        if (error instanceof ApiError && error.status >= 400 && error.status < 500) {
          return false;
        }
        return failureCount < 1;
      },
    },
  },
});

export const queryKeys = {
  societies: ['societies'] as const,
  societySearch: (q: string) => ['societies', 'search', q] as const,
  societyDetail: (id: string) => ['societies', 'detail', id] as const,
  mySocieties: ['societies', 'me'] as const,
  services: ['services'] as const,
  batches: (societyId?: string | null) => ['batches', societyId ?? 'all'] as const,
  batchDetail: (batchId: string) => ['batches', 'detail', batchId] as const,
  batchParticipants: (batchId: string) => ['batches', 'participants', batchId] as const,
  batchQuotes: (batchId: string) => ['quotes', 'batch', batchId] as const,
  vendorQuotes: ['quotes', 'vendor'] as const,
};
