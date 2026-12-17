import type {
  AKGTargetResponse,
  AuthSessionResponse,
  CustomFoodCreatePayload,
  DailyNutritionDetail,
  DislikeAlternativeResponse,
  ExpenseRecordOut,
  ExpenseSummaryResponse,
  FoodCategoryItem,
  FoodRecommendationsResponse,
  FoodScanResponse,
  FoodSearchResponse,
  FoodSummary,
  MealPlanResponse,
  MealRecommendationsResponse,
  MealResponse,
  MoodCheckinResponse,
  NourishQuestSummaryResponse,
  NotificationItem,
  NotificationListResponse,
  NotificationPreferences,
  NotificationReadAllResponse,
  NutrientGapsResponse,
  NutritionAiInsightResponse,
  ProfileResponse,
  ShoppingListResponse,
  WeeklyProgressResponse,
} from "./types";

export class ApiClientError extends Error {
  code: string;
  status: number;
  constructor(message: string, code = "API_ERROR", status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

type SessionExpiredListener = () => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();
let inFlightSessionRecovery: Promise<boolean> | null = null;

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => {
    sessionExpiredListeners.delete(listener);
  };
}

function notifySessionExpired(): void {
  for (const listener of sessionExpiredListeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

async function tryRecoverBackendSession(): Promise<boolean> {
  if (inFlightSessionRecovery) return inFlightSessionRecovery;
  inFlightSessionRecovery = (async () => {
    try {
      const check = await fetch("/api/auth/me", {
        credentials: "include",
        cache: "no-store",
      });
      if (!check.ok) return false;
      const body = (await check.json()) as {
        authenticated?: boolean;
        mode?: string;
      };
      return Boolean(body.authenticated && body.mode === "backend");
    } catch {
      return false;
    } finally {
      inFlightSessionRecovery = null;
    }
  })();
  return inFlightSessionRecovery;
}

async function requestJson<T>(url: string, init?: RequestInit, _retried = false): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401 && url.startsWith("/api/backend/")) {
    if (!_retried) {
      const recovered = await tryRecoverBackendSession();
      if (recovered) {
        return requestJson<T>(url, init, true);
      }
    }
    notifySessionExpired();
  }

  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errObj =
      (
        data as {
          error?: {
            code?: string;
            message?: string;
            details?: Array<{ msg?: string }> | null;
          };
        } | null
      )?.error || null;
    const detailMsg = Array.isArray(errObj?.details) ? errObj.details[0]?.msg : undefined;
    const finalMsg =
      res.status === 401
        ? "Sesi login kamu sudah berakhir atau perlu diperbarui. Silakan masuk kembali."
        : errObj?.code === "VALIDATION_ERROR" && detailMsg
          ? detailMsg
          : errObj?.message || `Permintaan gagal (${res.status})`;
    throw new ApiClientError(finalMsg, errObj?.code || "HTTP_ERROR", res.status);
  }

  return data as T;
}

export const authApi = {
  me: () => requestJson<AuthSessionResponse>("/api/auth/me"),
  login: (email: string, password: string) =>
    requestJson<AuthSessionResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (payload: {
    email: string;
    password: string;
    full_name?: string;
    privacy_consent_accepted: boolean;
  }) =>
    requestJson<AuthSessionResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  demoLogin: () =>
    requestJson<AuthSessionResponse>("/api/auth/demo", {
      method: "POST",
    }),
  logout: () =>
    requestJson<{ message: string }>("/api/auth/logout", {
      method: "POST",
    }),
};

export const backendApi = {
  getProfile: () => requestJson<ProfileResponse>("/api/backend/profile"),
  updateProfile: (payload: Record<string, unknown>) =>
    requestJson<ProfileResponse>("/api/backend/profile", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  getAkg: () => requestJson<AKGTargetResponse>("/api/backend/profile/akg"),
  recalculateAkg: () =>
    requestJson<AKGTargetResponse>("/api/backend/profile/akg/recalculate", {
      method: "POST",
    }),

  getFoodCategories: () => requestJson<FoodCategoryItem[]>("/api/backend/foods/categories"),
  getFoodDetail: (foodId: string) =>
    requestJson<FoodSummary>(`/api/backend/foods/${foodId}`),
  searchFoods: (q = "", category = "", limit = 150) => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (category) params.set("category", category);
    params.set("limit", String(limit));
    return requestJson<FoodSearchResponse>(`/api/backend/foods/search?${params.toString()}`);
  },
  createCustomFood: (payload: CustomFoodCreatePayload) =>
    requestJson<FoodSummary>("/api/backend/foods", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getDailyNutrition: (targetDate?: string) =>
    requestJson<DailyNutritionDetail>(
      targetDate
        ? `/api/backend/nutrition/daily/${targetDate}`
        : "/api/backend/nutrition/daily"
    ),

  listMeals: (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.set("start_date", startDate);
    if (endDate) params.set("end_date", endDate);
    params.set("limit", "50");
    return requestJson<{ items: MealResponse[]; total: number }>(
      `/api/backend/meals?${params.toString()}`
    );
  },
  createMeal: (payload: {
    meal_type: "breakfast" | "lunch" | "dinner" | "snack";
    consumed_date?: string;
    consumed_at?: string;
    title?: string;
    notes?: string;
    items: Array<{
      food_id: string;
      serving_unit_id?: string | null;
      quantity?: number;
      portion_grams?: number;
    }>;
  }) =>
    requestJson<MealResponse>("/api/backend/meals", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  addMealItem: (
    mealId: string,
    payload: {
      food_id: string;
      serving_unit_id?: string | null;
      quantity?: number;
      portion_grams?: number;
    }
  ) =>
    requestJson<MealResponse>(`/api/backend/meals/${mealId}/items`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateMealItem: (
    mealId: string,
    itemId: string,
    payload: {
      serving_unit_id?: string | null;
      quantity?: number;
      portion_grams?: number;
    }
  ) =>
    requestJson<MealResponse>(`/api/backend/meals/${mealId}/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteMealItem: (mealId: string, itemId: string) =>
    requestJson<MealResponse>(`/api/backend/meals/${mealId}/items/${itemId}`, {
      method: "DELETE",
    }),
  deleteMeal: (mealId: string) =>
    requestJson<{ message: string }>(`/api/backend/meals/${mealId}`, {
      method: "DELETE",
    }),

  uploadFoodScan: (file: File, mealType: string, autoAnalyze = true) => {
    const form = new FormData();
    form.append("file", file);
    form.append("meal_type", mealType);
    form.append("auto_analyze", autoAnalyze ? "true" : "false");
    return requestJson<FoodScanResponse>("/api/backend/food-scans", {
      method: "POST",
      body: form,
    });
  },
  getFoodScan: (scanId: string) =>
    requestJson<FoodScanResponse>(`/api/backend/food-scans/${scanId}`),
  analyzeFoodScan: (scanId: string) =>
    requestJson<FoodScanResponse>(`/api/backend/food-scans/${scanId}/analyze`, {
      method: "POST",
    }),
  addScanItem: (scanId: string, payload: { food_id: string; portion_grams: number }) =>
    requestJson<FoodScanResponse>(`/api/backend/food-scans/${scanId}/items`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  patchScanItem: (
    scanId: string,
    itemId: string,
    payload: {
      matched_food_id?: string;
      corrected_grams?: number;
      is_selected?: boolean;
    }
  ) =>
    requestJson<FoodScanResponse>(`/api/backend/food-scans/${scanId}/items/${itemId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  confirmFoodScan: (
    scanId: string,
    payload?:
      | string
      | {
          meal_type?: string;
          consumed_date?: string;
          consumed_at?: string;
          title?: string;
          notes?: string;
        }
  ) =>
    requestJson<MealResponse>(`/api/backend/food-scans/${scanId}/confirm`, {
      method: "POST",
      body: JSON.stringify(
        typeof payload === "string" ? { meal_type: payload } : payload || {}
      ),
    }),
  deleteFoodScan: (scanId: string) =>
    requestJson<{ message: string }>(`/api/backend/food-scans/${scanId}`, {
      method: "DELETE",
    }),

  getNutrientGaps: (targetDate?: string) =>
    requestJson<NutrientGapsResponse>(
      `/api/backend/recommendations/nutrient-gaps${targetDate ? `?target_date=${targetDate}` : ""}`
    ),
  getRecommendedFoods: (
    targetDate?: string,
    opts?: {
      limit?: number;
      focusNutrient?: string;
      maxCostIdr?: number;
      maxPrepMinutes?: number;
    }
  ) => {
    const params = new URLSearchParams();
    if (targetDate) params.set("target_date", targetDate);
    if (opts?.limit) params.set("limit", String(opts.limit));
    if (opts?.focusNutrient) params.set("focus_nutrient", opts.focusNutrient);
    if (opts?.maxCostIdr !== undefined) params.set("max_cost_idr", String(opts.maxCostIdr));
    if (opts?.maxPrepMinutes !== undefined)
      params.set("max_prep_minutes", String(opts.maxPrepMinutes));
    const qs = params.toString();
    return requestJson<FoodRecommendationsResponse>(
      `/api/backend/recommendations/foods${qs ? `?${qs}` : ""}`
    );
  },
  dislikeAndGetAlternatives: (payload: {
    food_id: string;
    recommendation_id?: string | null;
    focus_nutrient?: string | null;
    exclude_food_ids?: string[];
    persist_dislike?: boolean;
    target_date?: string;
    limit?: number;
  }) =>
    requestJson<DislikeAlternativeResponse>(
      "/api/backend/recommendations/dislike-alternative",
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
  getRecommendedMeals: (targetDate?: string) =>
    requestJson<MealRecommendationsResponse>(
      `/api/backend/recommendations/meals${targetDate ? `?target_date=${targetDate}` : ""}`
    ),
  getNutritionAiInsight: (targetDate?: string) =>
    requestJson<NutritionAiInsightResponse>(
      `/api/backend/recommendations/ai-insight${targetDate ? `?target_date=${targetDate}` : ""}`,
      { method: "POST" }
    ),
  simulateIntake: (items: Array<{ food_id: string; portion_grams: number }>) =>
    requestJson<{
      target_date: string;
      is_persisted: boolean;
      nutrients: Array<{
        nutrient_code: string;
        unit: string;
        previous_intake: number | null;
        added_amount: number | null;
        projected_intake: number | null;
        daily_target: number | null;
        projected_percent_of_target: number | null;
      }>;
      synergy_notes: string[];
    }>("/api/backend/recommendations/simulate", {
      method: "POST",
      body: JSON.stringify({ items }),
    }),

  listMealPlans: () => requestJson<MealPlanResponse[]>("/api/backend/meal-plans?limit=100"),
  createMealPlan: (payload: {
    title: string;
    start_date: string;
    end_date: string;
    target_daily_budget?: number;
  }) =>
    requestJson<MealPlanResponse>("/api/backend/meal-plans", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  addPlannedItem: (
    planId: string,
    payload: {
      plan_date: string;
      meal_type: "breakfast" | "lunch" | "dinner" | "snack";
      food_id: string;
      portion_grams: number;
    }
  ) =>
    requestJson<MealPlanResponse>(`/api/backend/meal-plans/${planId}/items`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  syncMealPlanSlot: (payload: {
    plan_date: string;
    meal_type: "breakfast" | "lunch" | "dinner" | "snack";
    title?: string;
    daily_budget?: number;
    items: Array<{ food_id: string; portion_grams: number }>;
    mode?: "replace" | "append" | "remove";
  }) =>
    requestJson<MealPlanResponse>("/api/backend/meal-plans/slots", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
  createShoppingList: (payload: { title: string; meal_plan_id?: string }) =>
    requestJson<ShoppingListResponse>("/api/backend/shopping-lists", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listShoppingLists: () =>
    requestJson<ShoppingListResponse[]>("/api/backend/shopping-lists"),
  addShoppingItem: (
    listId: string,
    payload: {
      item_name: string;
      quantity_grams?: number;
      estimated_cost_idr?: number | null;
      food_id?: string | null;
    }
  ) =>
    requestJson<ShoppingListResponse>(`/api/backend/shopping-lists/${listId}/items`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateShoppingItem: (
    listId: string,
    itemId: string,
    payload: { is_purchased?: boolean; quantity_grams?: number; estimated_cost_idr?: number }
  ) =>
    requestJson<ShoppingListResponse>(
      `/api/backend/shopping-lists/${listId}/items/${itemId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),
  deleteShoppingItem: (listId: string, itemId: string) =>
    requestJson<ShoppingListResponse>(
      `/api/backend/shopping-lists/${listId}/items/${itemId}`,
      { method: "DELETE" }
    ),

  listExpenses: (params?: { period?: "today" | "week" | "all"; category?: string; q?: string }) => {
    const sp = new URLSearchParams();
    if (params?.period) sp.set("period", params.period);
    if (params?.category) sp.set("category", params.category);
    if (params?.q) sp.set("q", params.q);
    const qs = sp.toString();
    return requestJson<ExpenseSummaryResponse>(
      `/api/backend/budget/expenses${qs ? `?${qs}` : ""}`
    );
  },
  createExpense: (payload: {
    title: string;
    amount_idr: number;
    category: string;
    source_place?: string;
    expense_date?: string;
  }) =>
    requestJson<ExpenseRecordOut>("/api/backend/budget/expenses", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  updateExpense: (
    expenseId: string,
    payload: {
      title?: string;
      amount_idr?: number;
      category?: string;
      source_place?: string;
      expense_date?: string;
    }
  ) =>
    requestJson<ExpenseRecordOut>(`/api/backend/budget/expenses/${expenseId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteExpense: (expenseId: string) =>
    requestJson<{ message: string }>(`/api/backend/budget/expenses/${expenseId}`, {
      method: "DELETE",
    }),

  createMoodCheckin: (payload: {
    mood_state: "calm" | "happy" | "tired" | "stressed" | "anxious" | "overwhelmed" | "low";
    stress_level: number;
    academic_workload: number;
    energy_level?: number;
    optional_note?: string;
  }) =>
    requestJson<MoodCheckinResponse>("/api/backend/stress/checkins", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listMoodCheckins: () =>
    requestJson<MoodCheckinResponse[]>("/api/backend/stress/checkins"),
  updateMoodCheckin: (
    checkinId: string,
    payload: {
      mood_state?: "calm" | "happy" | "tired" | "stressed" | "anxious" | "overwhelmed" | "low";
      stress_level?: number;
      academic_workload?: number;
      energy_level?: number | null;
      optional_note?: string | null;
    }
  ) =>
    requestJson<MoodCheckinResponse>(`/api/backend/stress/checkins/${checkinId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  deleteMoodCheckin: (checkinId: string) =>
    requestJson<{ message: string }>(`/api/backend/stress/checkins/${checkinId}`, {
      method: "DELETE",
    }),
  logBreathingSession: (payload: {
    technique: "box_4_4_4_4" | "physiological_sigh" | "calm_4_7_8";
    planned_seconds: number;
    completed_seconds: number;
    completed: boolean;
  }) =>
    requestJson<{ id: string }>("/api/backend/stress/breathing-sessions", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getQuests: () =>
    requestJson<NourishQuestSummaryResponse>("/api/backend/stress/quests"),
  completeQuest: (questCode: string) =>
    requestJson<NourishQuestSummaryResponse>(
      `/api/backend/stress/quests/${questCode}/complete`,
      { method: "POST" }
    ),

  getWeeklyProgress: (endDate?: string) =>
    requestJson<WeeklyProgressResponse>(
      `/api/backend/progress/weekly${endDate ? `?end_date=${endDate}` : ""}`
    ),

  listNotifications: (limit = 30) =>
    requestJson<NotificationListResponse>(`/api/backend/notifications?limit=${limit}`),
  markNotificationRead: (notificationId: string) =>
    requestJson<NotificationItem>(`/api/backend/notifications/${notificationId}/read`, {
      method: "PATCH",
    }),
  markAllNotificationsRead: () =>
    requestJson<NotificationReadAllResponse>("/api/backend/notifications/read-all", {
      method: "POST",
    }),
  dismissNotification: (notificationId: string) =>
    requestJson<{ message: string }>(`/api/backend/notifications/${notificationId}`, {
      method: "DELETE",
    }),
  getNotificationPreferences: () =>
    requestJson<NotificationPreferences>("/api/backend/notifications/preferences"),
  updateNotificationPreferences: (payload: Partial<NotificationPreferences>) =>
    requestJson<NotificationPreferences>("/api/backend/notifications/preferences", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),
};
