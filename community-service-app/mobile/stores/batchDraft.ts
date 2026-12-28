import { create } from 'zustand';

interface BatchDraftState {
  serviceTemplateId: string | null;
  serviceName: string;
  variantName: string;
  expectedRateRange: string;
  typicalIndividualPrice: string;
  targetCount: number;
  joinDeadline: string;
  serviceWindow: string;
  setServiceSelection: (params: {
    serviceTemplateId?: string | null;
    serviceName: string;
    variantName: string;
    expectedRateRange: string;
    typicalIndividualPrice: string;
  }) => void;
  setConditions: (params: {
    targetCount: number;
    joinDeadline: string;
    serviceWindow: string;
  }) => void;
  reset: () => void;
}

const initialDraft = {
  serviceTemplateId: null as string | null,
  serviceName: '',
  variantName: 'Standard Service',
  expectedRateRange: '₹450–₹550',
  typicalIndividualPrice: '₹710',
  targetCount: 20,
  joinDeadline: '',
  serviceWindow: '',
};

export const useBatchDraftStore = create<BatchDraftState>((set) => ({
  ...initialDraft,
  setServiceSelection: (params) =>
    set({ ...params, serviceTemplateId: params.serviceTemplateId ?? null }),
  setConditions: (params) => set(params),
  reset: () => set(initialDraft),
}));
