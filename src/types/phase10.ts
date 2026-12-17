export type PoolStatus = 'proposed' | 'approval_pending' | 'open' | 'locked' | 'finalized' | 'cancelled' | 'expired';

export interface CampusPoolProposal {
  id: string;
  initiating_circle_id: string;
  initiating_circle_name: string;
  invited_circle_ids: string[];
  participating_circle_ids: string[];
  restaurant_id: string;
  restaurant_name: string;
  meal_window_title: string;
  pickup_location: string;
  status: PoolStatus;
  combined_subtotal_paise: number;
  individual_subtotals: Record<string, number>;
  estimated_savings_paise: number;
  cutoff_time: string;
  created_at: string;
  created_by: string;
}

export interface FoodExpense {
  id: string;
  user_id: string;
  title: string;
  category: 'Mess' | 'Swiggy Order' | 'Campus Canteen' | 'Late Night Snack' | 'External' | 'Other';
  amount_paise: number;
  date: string;
  is_verified_order: boolean;
  is_refunded?: boolean;
  idempotency_key?: string;
  notes?: string;
  created_at: string;
}

export interface FoodBudgetConfig {
  user_id: string;
  weekly_budget_paise: number;
  monthly_budget_paise: number;
  category_limits_paise?: Record<string, number>;
  warning_threshold_pct: number; // e.g., 80
  updated_at: string;
}

export interface WeeklyMealPlanItem {
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  meal_type: 'Breakfast' | 'Lunch' | 'Snacks' | 'Dinner';
  is_locked: boolean;
  restaurant_id?: string;
  restaurant_name?: string;
  dish_name?: string;
  estimated_price_paise: number;
  is_veg: boolean;
  price_source?: 'verified_catalog' | 'demo_catalog' | 'estimated';
  notes?: string;
}

export interface WeeklyMealPlan {
  id: string;
  user_id: string;
  week_start_date: string;
  items: WeeklyMealPlanItem[];
  total_estimated_paise: number;
  created_at: string;
  updated_at: string;
}

export interface RewardAchievement {
  id: string;
  user_id: string;
  badge_id: string;
  title: string;
  description: string;
  icon: string;
  category: 'participation' | 'coordination' | 'budget' | 'milestone';
  earned_at: string;
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  language: 'en' | 'hi' | 'hinglish';
  suggested_actions?: {
    label: string;
    action_type: string;
    payload: Record<string, unknown>;
  }[];
  timestamp: string;
}

export interface TimetableAvailability {
  id: string;
  user_id: string;
  day_of_week: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  free_start_time: string; // e.g. "12:30"
  free_end_time: string; // e.g. "14:00"
  is_common_window?: boolean;
}

export interface NutritionPreferences {
  user_id: string;
  prefer_high_protein: boolean;
  prefer_low_calorie: boolean;
  avoid_ingredients: string[];
  max_sodium_mg?: number;
  updated_at: string;
}

export interface CampusMapLocation {
  id: string;
  name: string;
  category: 'academic' | 'hostel' | 'gate' | 'food_pickup' | 'event_zone';
  coordinates: { x: number; y: number; z: number };
  active_orders_count: number;
  pickup_point_description: string;
  building_code: string;
}

export interface BestBasketOption {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_image: string;
  recommendation_type: 'lowest_cost' | 'best_satisfaction' | 'balanced_equity';
  member_breakdowns: {
    user_id: string;
    user_name: string;
    dish_name: string;
    price_paise: number;
    satisfaction_pct: number;
  }[];
  total_subtotal_paise: number;
  delivery_fee_paise: number;
  total_paise: number;
  group_satisfaction_pct: number;
  fairness_score_pct: number;
  ai_explanation: string;
}

export interface CampusEventCatering {
  id: string;
  organizer_id: string;
  organizer_name: string;
  event_name: string;
  event_type: 'Hackathon' | 'Festival' | 'Workshop' | 'Club Meeting' | 'Sports' | 'Party';
  event_date: string;
  expected_attendance: number;
  confirmed_attendance: number;
  per_person_budget_paise: number;
  total_budget_paise: number;
  dietary_distribution: { veg: number; non_veg: number; jain: number; vegan: number };
  status: 'planning' | 'menu_proposed' | 'approved' | 'completed' | 'cancelled';
  restaurant_id?: string;
  restaurant_name?: string;
  pickup_checklist: string[];
  created_at: string;
}
