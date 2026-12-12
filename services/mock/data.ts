export const MOCK_SOCIETIES = [
  { 
    id: 'society-1', 
    name: 'Green Valley Residency', 
    area: 'Baner, Pune', 
    pincode: '411045' 
  },
  { 
    id: 'society-2', 
    name: 'Blue Ridge', 
    area: 'Hinjewadi, Pune', 
    pincode: '411057' 
  }
];

export const MOCK_USERS = {
  resident: {
    id: 'user-res-1',
    email: 'resident@example.com',
    name: 'Demo Resident',
    role: 'resident' as const,
    societyId: 'society-1',
    residenceDetails: { block: 'B', flat: '402' }
  },
  coordinator: {
    id: 'user-coord-1',
    email: 'coordinator@example.com',
    name: 'Demo Coordinator',
    role: 'resident' as const,
    societyId: 'society-1',
    isCoordinator: true
  },
  vendor: {
    id: 'user-vendor-1',
    email: 'vendor@example.com',
    name: 'CoolCare Services',
    role: 'vendor' as const,
    isVerified: true
  }
};

export const MOCK_BATCHES = [
  {
    id: 'batch-ac-1',
    serviceId: 'srv-ac',
    serviceName: 'AC Service',
    variantName: 'Standard Service',
    societyId: 'society-1',
    societyName: 'Green Valley Residency',
    status: 'COLLECTING',
    joinedCount: 17,
    targetCount: 20,
    totalUnits: 32, // realistic value for 17 homes
    expectedRateRange: '₹450–₹520',
    typicalIndividualPrice: '₹650–₹750',
    joinDeadline: '20 Sep · 8:00 PM',
    serviceWindow: '22–24 Sep'
  },
  {
    id: 'batch-pest-1',
    serviceId: 'srv-pest',
    serviceName: 'Pest Control',
    variantName: 'General Pest Control',
    societyId: 'society-1',
    societyName: 'Green Valley Residency',
    status: 'VENDOR_SELECTED',
    joinedCount: 24,
    targetCount: 20,
    totalUnits: 24,
    expectedRateRange: '₹800–₹1000',
    typicalIndividualPrice: '₹1200–₹1500',
    joinDeadline: '15 Sep · 8:00 PM',
    serviceWindow: '25 Sep'
  }
];

export const MOCK_COMMUNITY_SAVINGS = {
  typicalCombinedCost: 22720,
  communityCost: 14400,
  savings: 8320
};

export const MOCK_VENDORS = [
  {
    id: 'vendor-1',
    name: 'CoolCare Services',
    rating: 4.8,
    completedJobs: 142,
    teamSize: 5,
    warranty: '30 Days'
  },
  {
    id: 'vendor-2',
    name: 'QuickFix Services',
    rating: 4.6,
    completedJobs: 89,
    teamSize: 3,
    warranty: '15 Days'
  },
  {
    id: 'vendor-3',
    name: 'Prime Home Care',
    rating: 4.9,
    completedJobs: 215,
    teamSize: 8,
    warranty: '45 Days'
  }
];

export const MOCK_QUOTES = [
  {
    id: 'quote-1',
    vendorId: 'vendor-1',
    batchId: 'batch-ac-1',
    amountPerUnit: 480,
    earliestDate: '22 Sep'
  },
  {
    id: 'quote-2',
    vendorId: 'vendor-2',
    batchId: 'batch-ac-1',
    amountPerUnit: 450,
    earliestDate: '23 Sep'
  },
  {
    id: 'quote-3',
    vendorId: 'vendor-3',
    batchId: 'batch-ac-1',
    amountPerUnit: 510,
    earliestDate: '22 Sep'
  }
];

export const MOCK_VENDOR_OPPORTUNITIES = [
  {
    id: 'batch-ac-1',
    service: 'AC SERVICE',
    society: 'Green Valley Residency',
    location: 'Baner',
    pincode: '411045',
    homes: 21,
    units: '32 AC units',
    closingIn: '6h'
  }
];
