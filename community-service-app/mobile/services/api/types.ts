export type ApiUserRole = 'resident' | 'vendor';

export interface UserDTO {
  _id: string;
  email: string;
  name: string;
  role: ApiUserRole;
  role_selected?: boolean;
  picture?: string | null;
  society_id?: string | null;
  unit_number?: string | null;
  is_coordinator: boolean;
  phone?: string | null;
  business_name?: string | null;
  city?: string | null;
  team_size?: number | null;
  service_categories: string[];
  service_pincodes: string[];
  is_verified: boolean;
  rating: number;
  jobs_completed: number;
  status: string;
  created_at?: string;
  updated_at?: string;
}

export interface UserUpdatePayload {
  name?: string;
  picture?: string | null;
  unit_number?: string | null;
  phone?: string | null;
  business_name?: string | null;
  city?: string | null;
  team_size?: number | null;
  service_categories?: string[];
  service_pincodes?: string[];
}

export interface TokenResponseDTO {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: UserDTO;
}

export interface SocietyDTO {
  _id: string;
  name: string;
  short_name?: string | null;
  address?: string | null;
  area?: string | null;
  city: string;
  state?: string | null;
  pincode?: string | null;
  pin_code?: string | null;
  active: boolean;
}

export interface SocietyJoinPayload {
  block: string;
  flat_number: string;
}

export interface SocietyMemberDTO {
  _id: string;
  society_id: string;
  user_id: string;
  block: string;
  flat_number: string;
  is_coordinator: boolean;
  joined_at: string;
}

export interface ServiceTemplateDTO {
  _id: string;
  name: string;
  icon: string;
  unit_label: string;
  variants: Array<{ name: string }>;
  resident_fields: Array<{ name: string; type: string; label: string }>;
  reference_market_price_paise: number;
  active: boolean;
}

export type BatchStatus =
  | 'COLLECTING'
  | 'BIDDING'
  | 'VENDOR_SELECTED'
  | 'SCHEDULING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export interface BatchDTO {
  _id: string;
  service_name: string;
  service_template_id?: string | null;
  variant_name?: string | null;
  society_id: string;
  target_count: number;
  expected_rate_range: string;
  typical_individual_price: string;
  join_deadline: string;
  service_window: string;
  coordinator_id: string;
  status: BatchStatus;
  joined_count: number;
  total_units: number;
  vendors_interested: number;
  selected_vendor_id?: string | null;
  selected_quote_id?: string | null;
  is_joined?: boolean;
  cancelled_reason?: string | null;
  created_at: string;
}

export interface BatchCreatePayload {
  service_name: string;
  service_template_id?: string | null;
  variant_name?: string | null;
  society_id: string;
  target_count: number;
  expected_rate_range: string;
  typical_individual_price: string;
  join_deadline: string;
  service_window: string;
}

export interface BatchUpdatePayload {
  join_deadline?: string;
  service_window?: string;
}

export interface BatchJoinPayload {
  unit_count: number;
  details: string;
}

export interface BatchParticipantDTO {
  _id: string;
  batch_id: string;
  user_id: string;
  unit_label?: string | null;
  unit_count: number;
  details: string;
  joined_at: string;
}

export type QuoteStatus =
  | 'PENDING'
  | 'REVISION_REQUESTED'
  | 'ACCEPTED'
  | 'REJECTED';

export interface QuoteDTO {
  _id: string;
  batch_id: string;
  vendor_id: string;
  price_per_unit: number;
  team_size: number;
  completion_days: number;
  warranty_days: number;
  status: QuoteStatus;
  revision_message?: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuoteCreatePayload {
  batch_id: string;
  price_per_unit: number;
  team_size: number;
  completion_days: number;
  warranty_days: number;
}

export interface QuoteUpdatePayload {
  price_per_unit?: number;
  team_size?: number;
  completion_days?: number;
  warranty_days?: number;
}

export interface VendorQuoteWithBatchDTO {
  quote: QuoteDTO;
  batch: BatchDTO | null;
}

export interface VendorQuotePageDTO {
  items: VendorQuoteWithBatchDTO[];
  total: number;
  skip: number;
  limit: number;
  has_more: boolean;
}

export interface ServiceSlotCreatePayload {
  batch_id: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
}

export interface ServiceSlotDTO {
  _id: string;
  batch_id: string;
  vendor_id: string;
  starts_at: string;
  ends_at: string;
  capacity: number;
  reserved_count: number;
  available_capacity: number;
  is_active: boolean;
  created_at: string;
}

export type BookingStatus =
  | 'CONFIRMED'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED';

export interface BookingConfirmPayload {
  batch_id: string;
}

export interface BookingSchedulePayload {
  slot_id: string;
}

export interface BookingCompletePayload {
  otp: string;
}

export interface BookingOtpGenerateResponseDTO {
  booking_id: string;
  otp: string;
  expires_at: string;
  attempts_remaining: number;
  regenerated: boolean;
}

export interface BookingDTO {
  _id: string;
  batch_id: string;
  society_id: string;
  service_name: string;
  vendor_id: string;
  vendor_business_name?: string | null;
  quote_id: string;
  unit_count: number;
  unit_label?: string | null;
  unit_price_paise: number;
  reference_unit_price_paise?: number | null;
  team_size: number;
  completion_days: number;
  warranty_days: number;
  status: BookingStatus;
  slot_id?: string | null;
  has_active_otp: boolean;
  otp_expires_at?: string | null;
  otp_attempts_remaining: number;
  has_rating: boolean;
  savings_available?: boolean | null;
  savings_paise?: number | null;
  created_at: string;
  updated_at: string;
  scheduled_at?: string | null;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface ReviewCreatePayload {
  rating: number;
  tags?: string[];
  comment?: string | null;
}

export interface ReviewDTO {
  _id: string;
  booking_id: string;
  batch_id: string;
  society_id: string;
  vendor_id: string;
  resident_user_id: string;
  rating: number;
  tags: string[];
  comment?: string | null;
  created_at: string;
}

export interface VendorReviewListDTO {
  vendor_id: string;
  average_rating: number;
  review_count: number;
  reviews: ReviewDTO[];
}

export interface BookingSavingsDTO {
  booking_id: string;
  status: string;
  unit_count: number;
  unit_price_paise: number;
  reference_unit_price_paise?: number | null;
  savings_available: boolean;
  savings_paise?: number | null;
  reason?: string | null;
}

export interface SavingsSummaryDTO {
  scope: string;
  society_id?: string | null;
  completed_bookings_count: number;
  counted_bookings_count: number;
  unavailable_bookings_count: number;
  savings_available: boolean;
  total_savings_paise?: number | null;
  bookings: BookingSavingsDTO[];
}
