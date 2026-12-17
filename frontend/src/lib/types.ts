export interface UserPublic {
  id: string;
  email: string;
  full_name: string | null;
  status: string;
  email_verified_at: string | null;
  created_at: string;
}

export interface AuthSessionResponse {
  authenticated: boolean;
  mode: "backend" | "offline_demo" | "guest";
  user: UserPublic | null;
  session_id?: string | null;
  onboarding_completed?: boolean;
}

export interface ProfileResponse {
  user_id: string;
  full_name: string | null;
  onboarding_completed: boolean;
  age_years: number | null;
  birth_year: number | null;
  biological_sex: "male" | "female" | null;
  activity_level: "sedentary" | "light" | "moderate" | "active" | "very_active";
  is_pregnant: boolean;
  is_lactating: boolean;
  cooking_availability: "none" | "minimal" | "moderate" | "full";
  max_cooking_minutes: number | null;
  timezone: string;
  latest_anthropometric: {
    id: string;
    weight_kg: number;
    height_cm: number;
    recorded_at: string;
  } | null;
  anthropometric_history_count: number;
  dietary_preferences: string[];
  allergies: Array<{
    id: string;
    allergen_code: string;
    allergen_name: string;
    severity: string;
  }>;
  intolerances: Array<{
    id: string;
    intolerance_code: string;
    intolerance_name: string;
  }>;
  disliked_foods: Array<{
    id: string;
    food_id: string | null;
    keyword: string;
  }>;
  restrictions: Array<{
    id: string;
    restriction_code: string;
    description: string | null;
  }>;
  active_budget: {
    id: string;
    currency: string;
    daily_budget: number | null;
    weekly_budget: number | null;
  } | null;
  lifestyle: {
    sleep_hours_avg: number | null;
    study_workload_level: number | null;
    meals_per_day_target: number;
    exercise_frequency?: string | null;
    breakfast_habit?: string | null;
    daily_routines_json?: string[];
    preferred_meal_times_json?: string[];
    food_sources_json?: string[];
  } | null;
}

export interface AKGTargetResponse {
  id: string;
  akg_version: string;
  demographic_snapshot_json: Record<string, unknown>;
  targets_json: Record<string, number>;
  is_current: boolean;
  calculated_at: string;
}

export interface FoodCategoryItem {
  code: string;
  name_id: string;
  name_en: string;
}

export interface ServingUnitConversion {
  serving_unit_id: string;
  unit_code: string;
  unit_name_id: string;
  unit_name_en: string;
  grams_per_unit: number;
  is_default: boolean;
}

export interface FoodSummary {
  id: string;
  tkpi_code: string;
  name_id: string;
  name_en: string | null;
  category_code: string;
  category_name_id: string;
  dataset_version_code: string;
  allergen_tags: string[];
  dietary_tags: string[];
  ingredient_data_complete: boolean;
  estimated_price_idr_per_100g: number | null;
  typical_prep_minutes: number | null;
  energy_kcal_per_100g?: number | null;
  protein_g_per_100g?: number | null;
  carbs_g_per_100g?: number | null;
  fat_g_per_100g?: number | null;
  fiber_g_per_100g?: number | null;
  serving_units?: ServingUnitConversion[];
}

export interface FoodSearchResponse {
  items: FoodSummary[];
  total: number;
  limit: number;
  offset: number;
}

export interface CustomFoodCreatePayload {
  name_id: string;
  category_code: string;
  serving_unit_code: string;
  serving_grams: number;
  energy_kcal_per_100g: number | null;
  protein_g_per_100g: number | null;
  carbs_g_per_100g: number | null;
  fat_g_per_100g: number | null;
  fiber_g_per_100g: number | null;
  iron_mg_per_100g: number | null;
  vitamin_c_mg_per_100g: number | null;
  estimated_price_idr_per_serving: number | null;
  allergen_tags?: string[];
}

export interface NutrientIntakeOut {
  nutrient_code: string;
  intake_amount: number | null;
  unit: string;
  target_amount: number | null;
  remaining_amount: number | null;
  percent_of_target: number | null;
  has_missing_data: boolean;
}

export interface DailyNutritionDetail {
  summary: {
    summary_date: string;
    timezone: string;
    meal_count: number;
    calculation_version: string;
    totals: Record<string, number | null>;
    missing_nutrients: string[];
    completeness_ratio: number;
    recalculated_at: string;
    disclaimer: string;
  };
  nutrients: NutrientIntakeOut[];
  meal_ids: string[];
}

export interface MealResponse {
  id: string;
  meal_type: "breakfast" | "lunch" | "dinner" | "snack";
  consumed_date: string;
  consumed_at: string;
  timezone: string;
  entry_source: string;
  source_scan_id: string | null;
  title: string | null;
  notes: string | null;
  items: Array<{
    id: string;
    food_id: string;
    food_name_id: string;
    serving_unit_id: string | null;
    quantity: number;
    portion_grams: number;
    portion_uncertainty: string;
    entry_source: string;
  }>;
  nutrition: {
    calculation_version: string;
    dataset_version_code: string;
    nutrients: Record<string, number | null>;
    missing_nutrients: string[];
    completeness_ratio: number;
  };
  created_at: string;
  updated_at: string;
}

export interface DetectedFoodItemOut {
  id: string;
  detected_name: string;
  effective_food_id: string | null;
  matched_food_id: string | null;
  user_corrected_food_id: string | null;
  candidate_matches: Array<{
    food_id: string;
    tkpi_code: string;
    name_id: string;
    match_score: number;
  }>;
  identification_confidence: number;
  estimated_portion_grams: number;
  user_corrected_grams: number | null;
  effective_portion_grams: number;
  portion_uncertainty: "low" | "medium" | "high";
  needs_user_confirmation: boolean;
  is_selected: boolean;
}

export interface FoodScanResponse {
  scan_id: string;
  status: string;
  meal_type: string;
  provider_name: string | null;
  model_version: string | null;
  failure_reason: string | null;
  requires_review: boolean;
  overall_confidence: number | null;
  warnings: string[];
  preliminary_nutrition: {
    calculation_version: string;
    totals: Record<string, number | null>;
    missing_nutrients: string[];
    completeness_ratio: number;
    sources?: Record<string, string[]>;
    is_preliminary_estimate: boolean;
  } | null;
  detected_items: DetectedFoodItemOut[];
  confirmed_meal_id: string | null;
  submitted_at: string;
  completed_at: string | null;
  confirmed_at: string | null;
}

export interface NutrientGapsResponse {
  summary_date: string;
  recorded_meal_count: number;
  akg_version: string;
  gaps: Array<{
    nutrient_code: string;
    unit: string;
    recorded_intake: number | null;
    daily_target: number;
    remaining_target: number;
    percent_achieved: number | null;
    has_missing_data: boolean;
  }>;
  synergy_opportunities: Array<{
    rule_code: string;
    primary_nutrient: string;
    enhancer_nutrient: string;
    explanation_id: string;
    explanation_en: string;
    examples: Array<{ primary: string; enhancer: string }>;
  }>;
  inhibitor_warnings: Array<{
    rule_code: string;
    target_nutrient: string;
    inhibitor_code: string;
    explanation_id: string;
    mitigation_tip: string;
  }>;
  data_disclaimer: string;
}

export interface RecommendedFoodOut {
  food_id: string;
  tkpi_code: string;
  name_id: string;
  suggested_grams: number;
  estimated_cost_idr: number | null;
  typical_prep_minutes: number | null;
  score: number;
  target_contributions: Record<string, number>;
  synergy_notes: string[];
  requires_allergy_review: boolean;
  review_reason: string | null;
}

export interface FoodRecommendationsResponse {
  recommendation_id: string;
  summary_date: string;
  focus_nutrients: string[];
  filters_applied: Record<string, unknown>;
  items: RecommendedFoodOut[];
}

export interface MealRecommendationsResponse {
  summary_date: string;
  focus_nutrients: string[];
  combinations: Array<{
    title: string;
    foods: RecommendedFoodOut[];
    total_estimated_cost_idr: number;
    synergy_explanation: string;
    combined_contributions: Record<string, number>;
  }>;
}

export interface NutritionAiInsightResponse {
  summary_date: string;
  headline: string;
  insight_text: string;
  practical_tips: string[];
  provider_name: string;
  model_version: string;
  used_llm: boolean;
  disclaimer: string;
}

export interface MealPlanResponse {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  target_daily_budget: number | null;
  currency: string;
  status: string;
  planned_meals: Array<{
    id: string;
    plan_date: string;
    meal_type: string;
    estimated_cost_idr: number | null;
    items: Array<{
      id: string;
      food_id: string;
      food_name_id: string;
      portion_grams: number;
      estimated_cost_idr: number | null;
    }>;
  }>;
  total_estimated_cost_idr: number;
  counts_toward_consumed_intake: boolean;
  created_at: string;
}

export interface SimulationNutrientRow {
  nutrient_code: string;
  unit: string;
  previous_intake: number | null;
  added_amount: number | null;
  projected_intake: number | null;
  daily_target: number | null;
  projected_percent_of_target: number | null;
}

export interface SimulationResponse {
  target_date?: string;
  is_persisted?: boolean;
  nutrients: SimulationNutrientRow[];
  synergy_notes: string[];
}

export interface QuestItemOut {
  code: string;
  period: "daily" | "weekly";
  title: string;
  description: string;
  badge_title: string;
  points: number;
  completed: boolean;
  completed_at: string | null;
}

export interface BadgeItemOut {
  code: string;
  title: string;
  description: string;
  unlocked: boolean;
}

export interface NourishQuestSummaryResponse {
  sprout_points: number;
  garden_stage_title: string;
  breathing_sessions_count: number;
  daily_quests: QuestItemOut[];
  weekly_quests: QuestItemOut[];
  badges: BadgeItemOut[];
  recommended_stress_meal: {
    title: string;
    subtitle: string;
    rule_code?: string;
  };
}

export interface ShoppingListResponse {
  id: string;
  title: string;
  meal_plan_id: string | null;
  status: string;
  items: Array<{
    id: string;
    food_id: string | null;
    item_name: string;
    quantity_grams: number;
    estimated_cost_idr: number | null;
    is_purchased: boolean;
  }>;
  total_estimated_cost_idr: number;
}

export interface MoodCheckinResponse {
  id: string;
  mood_state: string;
  stress_level: number;
  academic_workload: number;
  energy_level: number | null;
  optional_note?: string | null;
  safety_flag_triggered: boolean;
  created_at: string;
  support: {
    rule_code: string;
    rule_version: string;
    validation_message: string;
    supportive_actions: string[];
    gentle_meal_suggestions: Array<{
      suggestion: string;
      rationale: string;
      match_tag?: string;
      prep_minutes?: number;
      estimated_kcal?: number | null;
      estimated_cost_idr?: number | null;
      meal_type?: PlannerMealType;
      ingredients?: Array<{ food_id: string; name: string; grams: number }>;
      generated_by_llm?: boolean;
    }>;
    safety_escalation: {
      urgent_support_recommended: boolean;
      message: string;
      resources: Array<{ name: string; contact: string; country: string }>;
      non_diagnostic_notice: string;
    } | null;
    llm_explanation_used?: boolean;
    non_clinical_disclaimer: string;
  } | null;
}

export interface WeeklyProgressResponse {
  start_date: string;
  end_date: string;
  logged_days: number;
  akg_targets: Record<string, number>;
  averages: {
    energy_kcal: number | null;
    protein_g: number | null;
  };
  days: Array<{
    date: string;
    meal_count: number;
    totals: Record<string, number | null>;
    completeness_ratio: number;
  }>;
}

export interface ExpenseRecordOut {
  id: string;
  title: string;
  amount_idr: number;
  category: string;
  source_place: string;
  expense_date: string;
  created_at: string;
}

export interface ExpenseSummaryResponse {
  items: ExpenseRecordOut[];
  spent_today_idr: number;
  spent_week_idr: number;
  daily_budget_idr: number;
  weekly_target_idr: number;
  remaining_today_idr: number;
  estimated_monthly_savings_idr: number;
}

export interface DislikeAlternativeResponse {
  disliked_food_id: string;
  disliked_food_name: string;
  persisted_to_profile: boolean;
  focus_nutrients: string[];
  alternatives: RecommendedFoodOut[];
}

export interface NotificationPreferences {
  enabled: boolean;
  meal_reminders: boolean;
  nutrition_tips: boolean;
  mood_reminders: boolean;
  quest_reminders: boolean;
  budget_reminders: boolean;
}

export interface NotificationItem {
  id: string;
  channel: string;
  category: string;
  title: string;
  body: string;
  action_tab: string;
  action_label: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  unread_count: number;
  preferences: NotificationPreferences;
}

export interface NotificationReadAllResponse {
  updated_count: number;
  unread_count: number;
}

export type PlannerMealType = "breakfast" | "lunch" | "dinner" | "snack";

export interface PlannerSlotSyncPayload {
  plan_date?: string;
  meal_type: PlannerMealType;
  items: Array<{ food_id: string; portion_grams: number }>;
  mode?: "replace" | "append" | "remove";
  title?: string;
  daily_budget?: number;
  openPlanner?: boolean;
  bannerMessage?: string | null;
}
