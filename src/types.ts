export type UserRole = 'Admin' | 'Member';

export interface AuthUser {
  id: number;
  email: string;
  role: UserRole;
  fullName: string;
  memberId: number | null;
  memberCode: string | null;
}

export interface MembershipPlan {
  id: number;
  name: string;
  tagline: string;
  duration_days: number;
  price: number;
  features: string[];
  is_public: number;
  is_active: number;
  active_subscribers?: number;
}

export interface TrainerProfile {
  id: number;
  full_name: string;
  specialization: string;
  qualifications: string;
  experience_years: number;
  bio: string;
  photo_url: string;
  availability_schedule: string;
  is_available: number;
  is_featured: number;
  assigned_members_count?: number;
}

export interface GalleryImage {
  id: number;
  title: string;
  category: string;
  image_url: string;
  caption: string;
}

export interface Testimonial {
  id: number;
  author_name: string;
  author_role: string;
  quote: string;
  metric_highlight: string;
  before_image_url?: string;
  after_image_url?: string;
  is_published?: number;
}

export interface CommunityVideo {
  id: number;
  title: string;
  subtitle: string;
  video_url: string;
  poster_url: string;
  is_published?: number;
}

export interface FacilityItem {
  title: string;
  detail: string;
}

export interface PublicHomeData {
  settings: Record<string, string>;
  plans: MembershipPlan[];
  trainers: TrainerProfile[];
  gallery: GalleryImage[];
  testimonials: Testimonial[];
  videos?: CommunityVideo[];
  stats: {
    activeMembers: number;
    trainersCount: number;
    plansCount: number;
  };
}

export interface MemberRow {
  id: number;
  user_id: number;
  member_code: string;
  full_name: string;
  email: string;
  phone: string;
  date_of_birth: string;
  gender: string;
  address: string;
  photo_url: string;
  emergency_contact?: string;
  account_type?: 'online' | 'offline';
  status: 'Active' | 'Pending Activation' | 'Offline' | 'Suspended' | 'Inactive';
  created_at: string;
  subscription_status: string | null;
  expiry_date: string | null;
  plan_name: string | null;
  trainer_id?: number | null;
  trainer_name: string | null;
  email_verified?: number;
  invite_code?: string | null;
  invite_status?: 'Unused' | 'Used' | 'Revoked' | null;
  invite_expires_at?: string | null;
}

export interface PaymentRecord {
  id: number;
  member_id: number;
  subscription_id: number | null;
  plan_id: number | null;
  amount: number;
  method: 'Cash' | 'UPI' | 'Online';
  status: 'Completed' | 'Pending' | 'Failed';
  transaction_ref: string;
  receipt_number: string;
  notes: string;
  paid_at: string;
  verified_by_server: number;
  member_name?: string;
  member_code?: string;
  member_photo_url?: string;
  plan_name?: string;
}

export interface AttendanceRecord {
  id: number;
  member_id: number;
  attendance_date: string;
  check_in_at: string;
  check_out_at: string | null;
  notes: string;
  member_name?: string;
  member_code?: string;
  member_photo_url?: string;
}

export interface ExerciseItem {
  id: number;
  name: string;
  muscle_group: string;
  equipment: string;
  instructions: string;
}

export interface WorkoutExerciseRow {
  id?: number;
  exercise_id: number;
  exercise_name?: string;
  muscle_group?: string;
  equipment?: string;
  instructions?: string;
  day_of_week: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  notes: string;
}

export interface WorkoutPlan {
  id: number;
  title: string;
  goal: string;
  difficulty: string;
  duration_weeks: number;
  description: string;
  assigned_count?: number;
  assigned_at?: string;
  assignment_notes?: string;
  exercises: WorkoutExerciseRow[];
}

export interface ContactEnquiry {
  id: number;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'New' | 'Reviewed' | 'Resolved';
  created_at: string;
}
