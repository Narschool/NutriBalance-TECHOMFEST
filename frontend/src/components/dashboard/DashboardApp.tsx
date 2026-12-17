"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authApi, backendApi, onSessionExpired } from "@/lib/api";
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  DEMO_AKG,
  DEMO_CATEGORIES,
  DEMO_CHECKINS,
  DEMO_DAILY_NUTRITION,
  DEMO_EXPENSE_SUMMARY,
  DEMO_FOODS,
  DEMO_GAPS,
  DEMO_MEALS,
  DEMO_MEAL_COMBOS,
  DEMO_MEAL_PLANS,
  DEMO_NOTIFICATIONS,
  DEMO_NUTRITION_INSIGHT,
  DEMO_PROFILE,
  DEMO_QUESTS,
  DEMO_RECOMMENDATIONS,
  DEMO_SHOPPING_LIST,
  DEMO_WEEKLY_PROGRESS,
} from "@/lib/demo-data";
import type {
  AKGTargetResponse,
  CustomFoodCreatePayload,
  DailyNutritionDetail,
  DislikeAlternativeResponse,
  ExpenseSummaryResponse,
  FoodCategoryItem,
  FoodRecommendationsResponse,
  FoodScanResponse,
  FoodSummary,
  MealPlanResponse,
  MealRecommendationsResponse,
  MealResponse,
  MoodCheckinResponse,
  NourishQuestSummaryResponse,
  NotificationItem,
  NotificationPreferences,
  NutrientGapsResponse,
  NutritionAiInsightResponse,
  PlannerMealType,
  PlannerSlotSyncPayload,
  ProfileResponse,
  ShoppingListResponse,
  SimulationResponse,
  WeeklyProgressResponse,
} from "@/lib/types";
import { DashboardShell, type DashboardTab } from "@/components/dashboard/DashboardShell";
import { HomeView } from "@/components/dashboard/views/HomeView";
import { ProfileAkgView } from "@/components/dashboard/views/ProfileAkgView";
import { ScanFoodView } from "@/components/dashboard/views/ScanFoodView";
import { JournalView } from "@/components/dashboard/views/JournalView";
import { PlannerView } from "@/components/dashboard/views/PlannerView";
import { QuietRoomView } from "@/components/dashboard/views/QuietRoomView";
import { BudgetProgressView } from "@/components/dashboard/views/BudgetProgressView";

function getLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function createEmptyDailyNutrition(summaryDate: string): DailyNutritionDetail {
  return {
    summary: {
      summary_date: summaryDate,
      timezone: "Asia/Jakarta",
      meal_count: 0,
      calculation_version: "det-nutri-v1.0",
      totals: {},
      missing_nutrients: [],
      completeness_ratio: 1,
      recalculated_at: new Date().toISOString(),
      disclaimer:
        "Dihitung deterministik dari makanan tercatat dan tabel TKPI 2020. Nilai kosong ditampilkan sebagai tidak tersedia, bukan nol.",
    },
    nutrients: [],
    meal_ids: [],
  };
}

export function DashboardApp() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<DashboardTab>("beranda");
  const [activePlannerSlot, setActivePlannerSlot] = useState<PlannerMealType>("breakfast");
  const [plannerDate, setPlannerDate] = useState<string>(getLocalIsoDate);
  const [plannerBanner, setPlannerBanner] = useState<string | null>(null);
  const [profilSubView, setProfilSubView] = useState<"hub" | "rekomendasi">("hub");
  const [tenangSubView, setTenangSubView] = useState<"hub" | "checkin" | "support" | "history">(
    "hub"
  );
  const [checkinPreset, setCheckinPreset] = useState<{
    mood_state: "calm" | "happy" | "tired" | "stressed" | "anxious" | "overwhelmed" | "low";
    stress_level: number;
    academic_workload: number;
  } | null>(null);
  const [mode, setMode] = useState<"backend" | "offline_demo" | "guest">("backend");
  const [userName, setUserName] = useState("Pengguna");
  const [sproutCount, setSproutCount] = useState(0);
  const [booting, setBooting] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);

  useEffect(() => {
    return onSessionExpired(() => {
      setSessionExpired(true);
    });
  }, []);

  const [selectedDate, setSelectedDate] = useState(getLocalIsoDate);
  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;

  const [profile, setProfile] = useState<ProfileResponse>(DEMO_PROFILE);
  const [akg, setAkg] = useState<AKGTargetResponse>(DEMO_AKG);
  const [foods, setFoods] = useState<FoodSummary[]>(DEMO_FOODS);
  const [categories, setCategories] = useState<FoodCategoryItem[]>(DEMO_CATEGORIES);
  const [daily, setDaily] = useState<DailyNutritionDetail>(() =>
    createEmptyDailyNutrition(getLocalIsoDate())
  );
  const [meals, setMeals] = useState<MealResponse[]>([]);
  const [gaps, setGaps] = useState<NutrientGapsResponse>(DEMO_GAPS);
  const [recommendations, setRecommendations] =
    useState<FoodRecommendationsResponse>(DEMO_RECOMMENDATIONS);
  const [mealCombos, setMealCombos] = useState<MealRecommendationsResponse>(DEMO_MEAL_COMBOS);
  const [aiInsight, setAiInsight] = useState<NutritionAiInsightResponse>(DEMO_NUTRITION_INSIGHT);
  const [mealPlans, setMealPlans] = useState<MealPlanResponse[]>([]);
  const [checkins, setCheckins] = useState<MoodCheckinResponse[]>([]);
  const [quests, setQuests] = useState<NourishQuestSummaryResponse>(DEMO_QUESTS);
  const [weekly, setWeekly] = useState<WeeklyProgressResponse>(DEMO_WEEKLY_PROGRESS);
  const [expenseSummary, setExpenseSummary] =
    useState<ExpenseSummaryResponse>(DEMO_EXPENSE_SUMMARY);
  const [activeShoppingList, setActiveShoppingList] =
    useState<ShoppingListResponse>(DEMO_SHOPPING_LIST);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES
  );
  const [notificationsLoading, setNotificationsLoading] = useState(false);

  const surfaceBrowserNotification = useCallback(
    (items: NotificationItem[], prefs: NotificationPreferences) => {
      if (
        !prefs.enabled ||
        typeof window === "undefined" ||
        !("Notification" in window) ||
        window.Notification.permission !== "granted"
      ) {
        return;
      }
      const unread = items.filter((item) => !item.is_read);
      if (unread.length === 0) return;
      try {
        const key = "nb_seen_browser_notifs";
        const raw = window.sessionStorage.getItem(key);
        const seen = new Set<string>(raw ? (JSON.parse(raw) as string[]) : []);
        const fresh = unread.filter((item) => !seen.has(item.id));
        if (fresh.length === 0) return;
        const newest = fresh[0];
        new window.Notification(newest.title, {
          body: newest.body,
          icon: "/favicon.ico",
          tag: newest.id,
        });
        for (const item of fresh) seen.add(item.id);
        window.sessionStorage.setItem(key, JSON.stringify(Array.from(seen).slice(-50)));
      } catch {
        // Ignore storage/notification API errors gracefully
      }
    },
    []
  );

  const refreshNotifications = useCallback(async () => {
    setNotificationsLoading(true);
    try {
      const res = await backendApi.listNotifications();
      setNotifications(res.items);
      setUnreadNotificationCount(res.unread_count);
      setNotificationPreferences(res.preferences);
      surfaceBrowserNotification(res.items, res.preferences);
    } catch {
      // Non-critical background sync; keep current list intact
    } finally {
      setNotificationsLoading(false);
    }
  }, [surfaceBrowserNotification]);

  const loadBackendDashboard = useCallback(async (targetDate?: string) => {
    const day = targetDate || selectedDateRef.current;
    const results = await Promise.allSettled([
      backendApi.getProfile(),
      backendApi.getAkg(),
      backendApi.searchFoods("", "", 150),
      backendApi.getFoodCategories(),
      backendApi.getDailyNutrition(day),
      backendApi.listMeals(day, day),
      backendApi.getNutrientGaps(day),
      backendApi.getRecommendedFoods(day),
      backendApi.getRecommendedMeals(day),
      backendApi.getNutritionAiInsight(day),
      backendApi.listMealPlans(),
      backendApi.listMoodCheckins(),
      backendApi.getQuests(),
      backendApi.getWeeklyProgress(day),
      backendApi.listExpenses(),
      backendApi.listShoppingLists(),
      backendApi.listNotifications(),
    ]);

    const [
      profRes,
      akgRes,
      foodsRes,
      catsRes,
      dailyRes,
      mealsRes,
      gapsRes,
      recFoodsRes,
      recMealsRes,
      insightRes,
      plansRes,
      checkinsRes,
      questsRes,
      weeklyRes,
      expensesRes,
      shoppingRes,
      notificationsRes,
    ] = results;

    const succeededCount = results.filter((r) => r.status === "fulfilled").length;
    if (succeededCount === 0) {
      throw new Error("Backend dashboard unavailable");
    }

    if (profRes.status === "fulfilled") setProfile(profRes.value);
    if (akgRes.status === "fulfilled") setAkg(akgRes.value);
    if (foodsRes.status === "fulfilled") setFoods(foodsRes.value.items);
    if (catsRes.status === "fulfilled") setCategories(catsRes.value);
    if (dailyRes.status === "fulfilled") setDaily(dailyRes.value);
    if (mealsRes.status === "fulfilled") setMeals(mealsRes.value.items);
    if (gapsRes.status === "fulfilled") setGaps(gapsRes.value);
    if (recFoodsRes.status === "fulfilled") setRecommendations(recFoodsRes.value);
    if (recMealsRes.status === "fulfilled") setMealCombos(recMealsRes.value);
    if (insightRes.status === "fulfilled") setAiInsight(insightRes.value);
    if (plansRes.status === "fulfilled") setMealPlans(plansRes.value);
    if (checkinsRes.status === "fulfilled") setCheckins(checkinsRes.value);
    if (questsRes.status === "fulfilled") {
      setQuests(questsRes.value);
      setSproutCount(questsRes.value.sprout_points);
    }
    if (weeklyRes.status === "fulfilled") setWeekly(weeklyRes.value);
    if (expensesRes.status === "fulfilled") setExpenseSummary(expensesRes.value);
    if (notificationsRes.status === "fulfilled") {
      setNotifications(notificationsRes.value.items);
      setUnreadNotificationCount(notificationsRes.value.unread_count);
      setNotificationPreferences(notificationsRes.value.preferences);
      surfaceBrowserNotification(
        notificationsRes.value.items,
        notificationsRes.value.preferences
      );
    }

    const shoppingList = shoppingRes.status === "fulfilled" ? shoppingRes.value : [];
    const plansList = plansRes.status === "fulfilled" ? plansRes.value : [];
    if (shoppingList.length > 0) {
      setActiveShoppingList(shoppingList[0]);
    } else if (plansList.length > 0) {
      try {
        const created = await backendApi.createShoppingList({
          title: "Daftar Belanja Otomatis",
          meal_plan_id: plansList[0].id,
        });
        setActiveShoppingList(created);
      } catch {
        setActiveShoppingList({
          id: "latest",
          title: "Daftar Belanja Otomatis",
          meal_plan_id: plansList[0].id,
          status: "open",
          items: [],
          total_estimated_cost_idr: 0,
        });
      }
    } else if (shoppingRes.status === "fulfilled") {
      setActiveShoppingList({
        id: "latest",
        title: "Daftar Belanja Otomatis",
        meal_plan_id: null,
        status: "open",
        items: [],
        total_estimated_cost_idr: 0,
      });
    }
  }, [surfaceBrowserNotification]);

  const refreshNutritionSnapshot = useCallback(async (targetDate?: string) => {
    const day = targetDate || selectedDateRef.current;
    const [dailyRes, mealsRes, gapsRes, recFoodsRes, recMealsRes, weeklyRes] =
      await Promise.allSettled([
        backendApi.getDailyNutrition(day),
        backendApi.listMeals(day, day),
        backendApi.getNutrientGaps(day),
        backendApi.getRecommendedFoods(day),
        backendApi.getRecommendedMeals(day),
        backendApi.getWeeklyProgress(day),
      ]);
    if (dailyRes.status === "fulfilled") setDaily(dailyRes.value);
    if (mealsRes.status === "fulfilled") setMeals(mealsRes.value.items);
    if (gapsRes.status === "fulfilled") setGaps(gapsRes.value);
    if (recFoodsRes.status === "fulfilled") setRecommendations(recFoodsRes.value);
    if (recMealsRes.status === "fulfilled") setMealCombos(recMealsRes.value);
    if (weeklyRes.status === "fulfilled") setWeekly(weeklyRes.value);
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        let session = await authApi.me();
        if (!session.authenticated) {
          session = await authApi.demoLogin();
        }
        if (!active) return;
        const skipOnboarding =
          typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("skip_onboarding") === "1";
        if (session.mode === "backend" && !session.onboarding_completed && !skipOnboarding) {
          router.replace("/onboarding");
          return;
        }
        setMode(session.mode);
        setUserName(session.user?.full_name || "Alex");
        if (session.mode === "backend") {
          await loadBackendDashboard(selectedDateRef.current);
        } else {
          // Only populate static preview data when explicitly in offline_demo mode
          setDaily(DEMO_DAILY_NUTRITION);
          setMeals(DEMO_MEALS);
          setMealPlans(DEMO_MEAL_PLANS);
          setCheckins(DEMO_CHECKINS);
          setSproutCount(DEMO_QUESTS.sprout_points);
          setNotifications(DEMO_NOTIFICATIONS);
          setUnreadNotificationCount(DEMO_NOTIFICATIONS.filter((n) => !n.is_read).length);
          setNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
        }
      } catch {
        if (active) {
          setMode("offline_demo");
          setDaily(DEMO_DAILY_NUTRITION);
          setMeals(DEMO_MEALS);
          setMealPlans(DEMO_MEAL_PLANS);
          setCheckins(DEMO_CHECKINS);
          setSproutCount(DEMO_QUESTS.sprout_points);
          setNotifications(DEMO_NOTIFICATIONS);
          setUnreadNotificationCount(DEMO_NOTIFICATIONS.filter((n) => !n.is_read).length);
          setNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
        }
      } finally {
        if (active) setBooting(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [loadBackendDashboard, router]);

  async function handleLogout() {
    await authApi.logout();
    router.push("/login");
  }

  async function handleUpdateProfile(payload: Record<string, unknown>) {
    if (mode === "backend") {
      const updated = await backendApi.updateProfile(payload);
      setProfile(updated);
      const newAkg = await backendApi.getAkg();
      setAkg(newAkg);
      await refreshNutritionSnapshot(selectedDateRef.current);
    } else {
      setProfile((prev) => ({ ...prev, ...payload } as ProfileResponse));
    }
  }

  async function handleRecalculateAkg() {
    if (mode === "backend") {
      const newAkg = await backendApi.recalculateAkg();
      setAkg(newAkg);
      await refreshNutritionSnapshot(selectedDateRef.current);
    }
  }

  async function handleSearchFoods(q: string, categoryCode = "") {
    if (mode === "backend") {
      const res = await backendApi.searchFoods(q, categoryCode, 150);
      setFoods(res.items);
    } else {
      const lower = q.trim().toLowerCase();
      setFoods((prev) => {
        const customOnes = prev.filter((item) => item.dataset_version_code === "USER-CUSTOM");
        const pool = [...customOnes, ...DEMO_FOODS];
        return pool.filter((f) => {
          const matchQ =
            !lower ||
            f.name_id.toLowerCase().includes(lower) ||
            f.category_name_id.toLowerCase().includes(lower);
          const matchC = !categoryCode || f.category_code === categoryCode;
          return matchQ && matchC;
        });
      });
    }
  }

  async function handleCreateCustomFood(payload: CustomFoodCreatePayload): Promise<FoodSummary> {
    if (mode === "backend") {
      const created = await backendApi.createCustomFood(payload);
      setFoods((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      return created;
    }
    const category = categories.find((c) => c.code === payload.category_code);
    const created: FoodSummary = {
      id: `custom-${Date.now()}`,
      tkpi_code: `USR-${Date.now().toString().slice(-6)}`,
      name_id: payload.name_id.trim(),
      name_en: payload.name_id.trim(),
      category_code: payload.category_code,
      category_name_id: category?.name_id || "Masakan Campuran",
      dataset_version_code: "USER-CUSTOM",
      allergen_tags: payload.allergen_tags || [],
      dietary_tags: [],
      ingredient_data_complete:
        payload.energy_kcal_per_100g != null &&
        payload.protein_g_per_100g != null &&
        payload.carbs_g_per_100g != null &&
        payload.fat_g_per_100g != null,
      estimated_price_idr_per_100g:
        payload.estimated_price_idr_per_serving != null && payload.serving_grams > 0
          ? Math.round((payload.estimated_price_idr_per_serving / payload.serving_grams) * 100)
          : null,
      typical_prep_minutes: null,
      energy_kcal_per_100g: payload.energy_kcal_per_100g,
      protein_g_per_100g: payload.protein_g_per_100g,
      carbs_g_per_100g: payload.carbs_g_per_100g,
      fat_g_per_100g: payload.fat_g_per_100g,
      serving_units: [
        {
          serving_unit_id: `u-custom-${Date.now()}`,
          unit_code: payload.serving_unit_code,
          unit_name_id: payload.serving_unit_code.replace("_", " "),
          unit_name_en: payload.serving_unit_code,
          grams_per_unit: payload.serving_grams,
          is_default: true,
        },
        {
          serving_unit_id: `u-gram-${Date.now()}`,
          unit_code: "gram",
          unit_name_id: "Gram (g)",
          unit_name_en: "Gram",
          grams_per_unit: 1,
          is_default: false,
        },
      ],
    };
    setFoods((prev) => [created, ...prev]);
    return created;
  }

  async function handleDateChange(newDate: string) {
    setSelectedDate(newDate);
    if (mode === "backend") {
      await loadBackendDashboard(newDate);
    }
  }

  async function handleCreateMeal(payload: {
    meal_type: "breakfast" | "lunch" | "dinner" | "snack";
    consumed_date?: string;
    consumed_at?: string;
    title: string;
    items: Array<{
      food_id: string;
      serving_unit_id?: string | null;
      quantity?: number;
      portion_grams: number;
    }>;
  }) {
    if (mode === "backend") {
      await backendApi.createMeal({
        ...payload,
        consumed_date: payload.consumed_date || selectedDate,
      });
      await loadBackendDashboard(payload.consumed_date || selectedDate);
    } else {
      const newMeal: MealResponse = {
        id: `demo-meal-${Date.now()}`,
        meal_type: payload.meal_type,
        consumed_date: payload.consumed_date || selectedDate,
        consumed_at: payload.consumed_at || new Date().toISOString(),
        timezone: "Asia/Jakarta",
        entry_source: "manual",
        source_scan_id: null,
        title: payload.title,
        notes: null,
        items: payload.items.map((it, idx) => ({
          id: `dmi-${idx}-${Date.now()}`,
          food_id: it.food_id,
          food_name_id: foods.find((f) => f.id === it.food_id)?.name_id || "Makanan",
          serving_unit_id: it.serving_unit_id ?? null,
          quantity: it.quantity ?? 1,
          portion_grams: it.portion_grams,
          portion_uncertainty: "low",
          entry_source: "manual",
        })),
        nutrition: {
          calculation_version: "det-nutri-v1.0",
          dataset_version_code: "TKPI-2020-DEV-SUBSET",
          nutrients: { energy_kcal: 320, protein_g: 14 },
          missing_nutrients: [],
          completeness_ratio: 0.95,
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setMeals((prev) => [newMeal, ...prev]);
    }
  }

  async function handleUpdateMealItem(mealId: string, itemId: string, portionGrams: number) {
    if (mode === "backend") {
      await backendApi.updateMealItem(mealId, itemId, { portion_grams: portionGrams });
      await loadBackendDashboard(selectedDate);
    } else {
      setMeals((prev) =>
        prev.map((m) =>
          m.id === mealId
            ? {
                ...m,
                items: m.items.map((it) =>
                  it.id === itemId ? { ...it, portion_grams: portionGrams } : it
                ),
              }
            : m
        )
      );
    }
  }

  async function handleDeleteMealItem(mealId: string, itemId: string, mealItemCount: number) {
    if (mealItemCount <= 1) {
      await handleDeleteMeal(mealId);
      return;
    }
    if (mode === "backend") {
      await backendApi.deleteMealItem(mealId, itemId);
      await loadBackendDashboard(selectedDate);
    } else {
      setMeals((prev) =>
        prev.map((m) =>
          m.id === mealId ? { ...m, items: m.items.filter((it) => it.id !== itemId) } : m
        )
      );
    }
  }

  async function handleRefreshAiInsight() {
    if (mode === "backend") {
      const next = await backendApi.getNutritionAiInsight(selectedDate);
      setAiInsight(next);
    }
  }

  async function handleDeleteMeal(mealId: string) {
    if (mode === "backend") {
      await backendApi.deleteMeal(mealId);
      await loadBackendDashboard(selectedDate);
    } else {
      setMeals((prev) => prev.filter((m) => m.id !== mealId));
    }
  }

  async function handleUploadScan(file: File, mealType: string): Promise<FoodScanResponse> {
    if (mode === "backend") {
      return backendApi.uploadFoodScan(file, mealType);
    }
    return {
      scan_id: `demo-scan-${Date.now()}`,
      status: "completed",
      meal_type: mealType,
      provider_name: "mock_vision",
      model_version: "mock-v1.0",
      failure_reason: null,
      requires_review: true,
      overall_confidence: 0.89,
      warnings: ["Mode pratinjau offline — estimasi porsi siap dikoreksi."],
      preliminary_nutrition: null,
      detected_items: [
        {
          id: "det-1",
          detected_name: "Nasi Putih",
          effective_food_id: DEMO_FOODS[0].id,
          matched_food_id: DEMO_FOODS[0].id,
          user_corrected_food_id: null,
          candidate_matches: [
            { food_id: DEMO_FOODS[0].id, tkpi_code: "DEV-TKPI-001", name_id: "Nasi Putih", match_score: 0.98 },
          ],
          identification_confidence: 0.94,
          estimated_portion_grams: 150,
          user_corrected_grams: null,
          effective_portion_grams: 150,
          portion_uncertainty: "medium",
          needs_user_confirmation: true,
          is_selected: true,
        },
      ],
      confirmed_meal_id: null,
      submitted_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      confirmed_at: null,
    };
  }

  async function handlePatchScanItem(
    scanId: string,
    itemId: string,
    payload: { matched_food_id?: string; corrected_grams?: number; is_selected?: boolean }
  ): Promise<FoodScanResponse> {
    if (mode === "backend") {
      return backendApi.patchScanItem(scanId, itemId, payload);
    }
    return {
      scan_id: scanId,
      status: "completed",
      meal_type: "lunch",
      provider_name: "mock_vision",
      model_version: "mock-v1.0",
      failure_reason: null,
      requires_review: false,
      overall_confidence: 0.89,
      warnings: [],
      preliminary_nutrition: null,
      detected_items: [
        {
          id: itemId,
          detected_name: "Nasi Putih",
          effective_food_id: DEMO_FOODS[0].id,
          matched_food_id: DEMO_FOODS[0].id,
          user_corrected_food_id: null,
          candidate_matches: [],
          identification_confidence: 0.94,
          estimated_portion_grams: 150,
          user_corrected_grams: payload.corrected_grams ?? 150,
          effective_portion_grams: payload.corrected_grams ?? 150,
          portion_uncertainty: "low",
          needs_user_confirmation: false,
          is_selected: true,
        },
      ],
      confirmed_meal_id: null,
      submitted_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      confirmed_at: null,
    };
  }

  async function handlePollScan(scanId: string): Promise<FoodScanResponse> {
    if (mode === "backend") {
      return backendApi.getFoodScan(scanId);
    }
    throw new Error("Offline demo scan polling unavailable.");
  }

  async function handleAddScanItem(
    scanId: string,
    foodId: string,
    portionGrams: number
  ): Promise<FoodScanResponse> {
    if (mode === "backend") {
      return backendApi.addScanItem(scanId, { food_id: foodId, portion_grams: portionGrams });
    }
    const food = DEMO_FOODS.find((f) => f.id === foodId) || DEMO_FOODS[0];
    return {
      scan_id: scanId,
      status: "completed",
      meal_type: "lunch",
      provider_name: "mock_vision",
      model_version: "mock-v1.0",
      failure_reason: null,
      requires_review: false,
      overall_confidence: 0.9,
      warnings: [],
      preliminary_nutrition: {
        calculation_version: "det-nutri-v1.0",
        totals: {
          energy_kcal: 448,
          protein_g: 18,
          carbs_g: 55,
          fat_g: 16,
          fiber_g: 6,
          iron_mg: 4.1,
          vitamin_c_mg: 58,
          calcium_mg: 145,
          zinc_mg: 1.8,
          vitamin_a_mcg: 410,
        },
        missing_nutrients: [],
        completeness_ratio: 0.95,
        sources: { iron_mg: ["Bayam Rebus", "Tempe Goreng"], vitamin_c_mg: ["Jeruk Manis Lokal"] },
        is_preliminary_estimate: true,
      },
      detected_items: [
        {
          id: `det-added-${Date.now()}`,
          detected_name: food.name_id,
          effective_food_id: food.id,
          matched_food_id: food.id,
          user_corrected_food_id: food.id,
          candidate_matches: [],
          identification_confidence: 1.0,
          estimated_portion_grams: portionGrams,
          user_corrected_grams: portionGrams,
          effective_portion_grams: portionGrams,
          portion_uncertainty: "low",
          needs_user_confirmation: false,
          is_selected: true,
        },
      ],
      confirmed_meal_id: null,
      submitted_at: new Date().toISOString(),
      completed_at: new Date().toISOString(),
      confirmed_at: null,
    };
  }

  async function handleConfirmScan(
    scanId: string,
    payload: {
      meal_type: "breakfast" | "lunch" | "dinner" | "snack";
      consumed_date: string;
      consumed_at: string;
      title: string;
      notes?: string;
    }
  ): Promise<MealResponse> {
    if (mode === "backend") {
      const meal = await backendApi.confirmFoodScan(scanId, payload);
      setSelectedDate(payload.consumed_date);
      await loadBackendDashboard(payload.consumed_date);
      return meal;
    }
    const created: MealResponse = {
      ...DEMO_MEALS[0],
      id: `demo-scan-meal-${Date.now()}`,
      meal_type: payload.meal_type,
      consumed_date: payload.consumed_date,
      consumed_at: payload.consumed_at,
      title: payload.title,
      notes: payload.notes || null,
      entry_source: "ai_scan",
    };
    setMeals((prev) => [created, ...prev]);
    return created;
  }

  async function handleSubmitCheckin(payload: {
    mood_state: "calm" | "happy" | "tired" | "stressed" | "anxious" | "overwhelmed" | "low";
    stress_level: number;
    academic_workload: number;
    energy_level?: number;
    optional_note?: string;
  }): Promise<MoodCheckinResponse> {
    if (mode === "backend") {
      const res = await backendApi.createMoodCheckin(payload);
      setCheckins((prev) => [res, ...prev]);
      const updatedQuests = await backendApi.getQuests();
      setQuests(updatedQuests);
      setSproutCount(updatedQuests.sprout_points);
      void refreshNotifications();
      return res;
    }
      const offlineCheckin: MoodCheckinResponse = {
      ...DEMO_CHECKINS[0],
      id: `checkin-${Date.now()}`,
      mood_state: payload.mood_state,
      stress_level: payload.stress_level,
      academic_workload: payload.academic_workload,
      energy_level: payload.energy_level ?? null,
      optional_note: payload.optional_note || null,
      created_at: new Date().toISOString(),
    };
    setCheckins((prev) => [offlineCheckin, ...prev]);
    return offlineCheckin;
  }

  async function handleUpdateCheckin(
    checkinId: string,
    payload: {
      mood_state?: "calm" | "happy" | "tired" | "stressed" | "anxious" | "overwhelmed" | "low";
      stress_level?: number;
      academic_workload?: number;
      energy_level?: number | null;
      optional_note?: string | null;
    }
  ): Promise<MoodCheckinResponse> {
    if (mode === "backend") {
      const updated = await backendApi.updateMoodCheckin(checkinId, payload);
      setCheckins((prev) => prev.map((c) => (c.id === checkinId ? updated : c)));
      const updatedQuests = await backendApi.getQuests();
      setQuests(updatedQuests);
      setSproutCount(updatedQuests.sprout_points);
      return updated;
    }
    let edited: MoodCheckinResponse = checkins[0];
    setCheckins((prev) =>
      prev.map((c) => {
        if (c.id !== checkinId) return c;
        edited = {
          ...c,
          mood_state: payload.mood_state ?? c.mood_state,
          stress_level: payload.stress_level ?? c.stress_level,
          academic_workload: payload.academic_workload ?? c.academic_workload,
          energy_level: payload.energy_level !== undefined ? payload.energy_level : c.energy_level,
          optional_note: payload.optional_note !== undefined ? payload.optional_note : c.optional_note,
        };
        return edited;
      })
    );
    return edited;
  }

  async function handleDeleteCheckin(checkinId: string): Promise<void> {
    if (mode === "backend") {
      await backendApi.deleteMoodCheckin(checkinId);
      setCheckins((prev) => prev.filter((c) => c.id !== checkinId));
      const updatedQuests = await backendApi.getQuests();
      setQuests(updatedQuests);
      setSproutCount(updatedQuests.sprout_points);
      return;
    }
    setCheckins((prev) => prev.filter((c) => c.id !== checkinId));
  }

  async function handleSimulateMenu(
    items: Array<{ food_id: string; portion_grams: number }>
  ): Promise<SimulationResponse> {
    if (items.length === 0) {
      return { nutrients: [], synergy_notes: [] };
    }
    if (mode === "backend") {
      return backendApi.simulateIntake(items);
    }
    let addedKcal = 0;
    let addedProtein = 0;
    let addedCarbs = 0;
    let addedFat = 0;
    let addedFiber = 0;
    let hasIron = false;
    let hasVitC = false;
    for (const item of items) {
      const f =
        foods.find((x) => x.id === item.food_id) ||
        DEMO_FOODS.find((x) => x.id === item.food_id);
      if (!f) continue;
      const ratio = item.portion_grams / 100;
      addedKcal += (f.energy_kcal_per_100g ?? 0) * ratio;
      addedProtein += (f.protein_g_per_100g ?? 0) * ratio;
      addedCarbs += (f.carbs_g_per_100g ?? 0) * ratio;
      addedFat += (f.fat_g_per_100g ?? 0) * ratio;
      addedFiber += (f.fiber_g_per_100g ?? (f.category_code === "vegetables" || f.category_code === "fruits" ? 2.5 : 0.8)) * ratio;
      const lower = f.name_id.toLowerCase();
      if (lower.includes("bayam") || lower.includes("tempe")) hasIron = true;
      if (lower.includes("jeruk") || lower.includes("jambu")) hasVitC = true;
    }
    const prevKcal = daily.summary.totals.energy_kcal ?? 0;
    const prevProt = daily.summary.totals.protein_g ?? 0;
    const prevCarbs = daily.summary.totals.carbs_g ?? 0;
    const prevIron = daily.summary.totals.iron_mg ?? 0;
    const prevVitC = daily.summary.totals.vitamin_c_mg ?? 0;
    const estIron = hasIron ? 5.7 : Number((addedProtein * 0.14).toFixed(1));
    const estVitC = hasVitC ? 28 : 4;
    return {
      is_persisted: false,
      nutrients: [
        {
          nutrient_code: "energy_kcal",
          unit: "kcal",
          previous_intake: prevKcal,
          added_amount: Math.round(addedKcal),
          projected_intake: Math.round(prevKcal + addedKcal),
          daily_target: akg.targets_json.energy_kcal ?? 2350,
          projected_percent_of_target: 70,
        },
        {
          nutrient_code: "protein_g",
          unit: "g",
          previous_intake: prevProt,
          added_amount: Number(addedProtein.toFixed(1)),
          projected_intake: Number((prevProt + addedProtein).toFixed(1)),
          daily_target: akg.targets_json.protein_g ?? 65,
          projected_percent_of_target: 75,
        },
        {
          nutrient_code: "carbs_g",
          unit: "g",
          previous_intake: prevCarbs,
          added_amount: Number(addedCarbs.toFixed(1)),
          projected_intake: Number((prevCarbs + addedCarbs).toFixed(1)),
          daily_target: akg.targets_json.carbs_g ?? 340,
          projected_percent_of_target: 65,
        },
        {
          nutrient_code: "fat_g",
          unit: "g",
          previous_intake: daily.summary.totals.fat_g ?? 0,
          added_amount: Number(addedFat.toFixed(1)),
          projected_intake: Number(((daily.summary.totals.fat_g ?? 0) + addedFat).toFixed(1)),
          daily_target: akg.targets_json.fat_g ?? 70,
          projected_percent_of_target: 60,
        },
        {
          nutrient_code: "fiber_g",
          unit: "g",
          previous_intake: daily.summary.totals.fiber_g ?? 0,
          added_amount: Number(addedFiber.toFixed(1)),
          projected_intake: Number(((daily.summary.totals.fiber_g ?? 0) + addedFiber).toFixed(1)),
          daily_target: akg.targets_json.fiber_g ?? 32,
          projected_percent_of_target: 55,
        },
        {
          nutrient_code: "iron_mg",
          unit: "mg",
          previous_intake: prevIron,
          added_amount: estIron,
          projected_intake: Number((prevIron + estIron).toFixed(1)),
          daily_target: akg.targets_json.iron_mg ?? 9,
          projected_percent_of_target: 82,
        },
        {
          nutrient_code: "vitamin_c_mg",
          unit: "mg",
          previous_intake: prevVitC,
          added_amount: estVitC,
          projected_intake: Number((prevVitC + estVitC).toFixed(1)),
          daily_target: akg.targets_json.vitamin_c_mg ?? 90,
          projected_percent_of_target: 64,
        },
      ],
      synergy_notes:
        hasIron && hasVitC
          ? ["Vitamin C present in this simulation supports non-heme iron absorption."]
          : [],
    };
  }

  const handleSyncPlannerSlot = useCallback(
    async (payload: PlannerSlotSyncPayload): Promise<MealPlanResponse> => {
      const planDate = payload.plan_date || selectedDateRef.current || getLocalIsoDate();
      const syncMode = payload.mode ?? "replace";

      if (payload.openPlanner || !payload.plan_date) {
        setActivePlannerSlot(payload.meal_type);
      }
      if (payload.openPlanner && payload.bannerMessage) {
        setPlannerBanner(payload.bannerMessage);
      }

      if (mode === "backend") {
        const updated = await backendApi.syncMealPlanSlot({
          plan_date: planDate,
          meal_type: payload.meal_type,
          title: payload.title,
          daily_budget: payload.daily_budget,
          items: payload.items,
          mode: syncMode,
        });
        setMealPlans((prev) => [updated, ...prev.filter((p) => p.id !== updated.id)]);
        if (payload.openPlanner) {
          setPlannerDate(planDate);
          setActiveTab("planner");
        }
        return updated;
      }

      const toMappedItem = (it: { food_id: string; portion_grams: number }, idx: number) => {
        const f =
          foods.find((x) => x.id === it.food_id) ||
          DEMO_FOODS.find((x) => x.id === it.food_id);
        const est = Math.round(((f?.estimated_price_idr_per_100g ?? 3000) * it.portion_grams) / 100);
        return {
          id: `pmi-${Date.now()}-${idx}-${it.food_id.slice(0, 6)}`,
          food_id: it.food_id,
          food_name_id: f?.name_id || "Bahan Menu",
          portion_grams: it.portion_grams,
          estimated_cost_idr: est,
        };
      };

      let resultPlan: MealPlanResponse | null = null;
      setMealPlans((prev) => {
        const existingIdx = prev.findIndex(
          (p) => p.start_date === planDate && p.end_date === planDate
        );
        const base: MealPlanResponse =
          existingIdx >= 0
            ? {
                ...prev[existingIdx],
                planned_meals: prev[existingIdx].planned_meals.map((pm) => ({
                  ...pm,
                  items: [...pm.items],
                })),
              }
            : {
                id: `plan-${planDate}`,
                title: payload.title || `Rencana Menu ${planDate}`,
                start_date: planDate,
                end_date: planDate,
                target_daily_budget:
                  payload.daily_budget ?? profile.active_budget?.daily_budget ?? 25000,
                currency: "IDR",
                status: "active",
                planned_meals: [],
                total_estimated_cost_idr: 0,
                counts_toward_consumed_intake: false,
                created_at: new Date().toISOString(),
              };

        if (payload.daily_budget !== undefined) {
          base.target_daily_budget = payload.daily_budget;
        }

        const otherSlots = base.planned_meals.filter((pm) => pm.meal_type !== payload.meal_type);
        const currentSlot = base.planned_meals.find((pm) => pm.meal_type === payload.meal_type);
        let nextItems = currentSlot ? [...currentSlot.items] : [];

        if (syncMode === "remove") {
          const removeIds = new Set(payload.items.map((i) => i.food_id));
          nextItems = nextItems.filter((i) => !removeIds.has(i.food_id));
        } else if (syncMode === "replace") {
          const dedup = new Map<string, { food_id: string; portion_grams: number }>();
          for (const it of payload.items) dedup.set(it.food_id, it);
          nextItems = Array.from(dedup.values()).map((it, idx) => toMappedItem(it, idx));
        } else {
          for (let idx = 0; idx < payload.items.length; idx++) {
            const it = payload.items[idx];
            const mapped = toMappedItem(it, idx);
            const pos = nextItems.findIndex((x) => x.food_id === it.food_id);
            if (pos >= 0) {
              nextItems[pos] = {
                ...nextItems[pos],
                portion_grams: mapped.portion_grams,
                estimated_cost_idr: mapped.estimated_cost_idr,
              };
            } else {
              nextItems.push(mapped);
            }
          }
        }

        if (nextItems.length > 0) {
          const slotCost = nextItems.reduce((s, i) => s + (i.estimated_cost_idr || 0), 0);
          base.planned_meals = [
            ...otherSlots,
            {
              id: currentSlot?.id || `pm-${planDate}-${payload.meal_type}`,
              plan_date: planDate,
              meal_type: payload.meal_type,
              estimated_cost_idr: slotCost,
              items: nextItems,
            },
          ];
        } else {
          base.planned_meals = otherSlots;
        }

        base.total_estimated_cost_idr = base.planned_meals.reduce(
          (sum, pm) => sum + (pm.estimated_cost_idr || 0),
          0
        );
        resultPlan = base;
        const rest = prev.filter((_, i) => i !== existingIdx);
        return [base, ...rest];
      });

      if (payload.openPlanner) {
        setPlannerDate(planDate);
        setActiveTab("planner");
      }
      return (
        resultPlan || {
          id: `plan-${planDate}`,
          title: payload.title || `Rencana Menu ${planDate}`,
          start_date: planDate,
          end_date: planDate,
          target_daily_budget: payload.daily_budget ?? 25000,
          currency: "IDR",
          status: "active",
          planned_meals: [],
          total_estimated_cost_idr: 0,
          counts_toward_consumed_intake: false,
          created_at: new Date().toISOString(),
        }
      );
    },
    [foods, mode, profile.active_budget?.daily_budget]
  );

  async function handleSaveComposedPlan(payload: {
    title: string;
    meal_type: "breakfast" | "lunch" | "dinner" | "snack";
    daily_budget: number;
    items: Array<{ food_id: string; portion_grams: number }>;
  }): Promise<MealPlanResponse> {
    return handleSyncPlannerSlot({
      meal_type: payload.meal_type,
      title: payload.title,
      daily_budget: payload.daily_budget,
      items: payload.items,
      mode: "append",
    });
  }

  async function handleSurpriseMenu() {
    if (mode === "backend") {
      const [combosRes, insightRes] = await Promise.all([
        backendApi.getRecommendedMeals(selectedDate),
        backendApi.getNutritionAiInsight(selectedDate),
      ]);
      setMealCombos(combosRes);
      setAiInsight(insightRes);
      return { mealCombos: combosRes, aiInsight: insightRes };
    }
    return { mealCombos, aiInsight };
  }

  async function handleSimulateItems(
    items: Array<{ food_id: string; portion_grams: number }>
  ): Promise<SimulationResponse> {
    if (items.length === 0) {
      return { nutrients: [], synergy_notes: [] };
    }
    if (mode === "backend") {
      return backendApi.simulateIntake(items);
    }
    const totalGrams = items.reduce((sum, it) => sum + it.portion_grams, 0);
    return {
      target_date: selectedDate,
      is_persisted: false,
      nutrients: [
        {
          nutrient_code: "energy_kcal",
          unit: "kcal",
          previous_intake: 1485,
          added_amount: Math.round(totalGrams * 1.6),
          projected_intake: 1485 + Math.round(totalGrams * 1.6),
          daily_target: 2350,
          projected_percent_of_target: Math.round(((1485 + totalGrams * 1.6) / 2350) * 100),
        },
        {
          nutrient_code: "protein_g",
          unit: "g",
          previous_intake: 42,
          added_amount: Math.round(totalGrams * 0.08 * 10) / 10,
          projected_intake: Math.round((42 + totalGrams * 0.08) * 10) / 10,
          daily_target: 65,
          projected_percent_of_target: Math.round(((42 + totalGrams * 0.08) / 65) * 100),
        },
        {
          nutrient_code: "iron_mg",
          unit: "mg",
          previous_intake: 4.1,
          added_amount: 3.4,
          projected_intake: 7.5,
          daily_target: 15,
          projected_percent_of_target: 50,
        },
        {
          nutrient_code: "vitamin_c_mg",
          unit: "mg",
          previous_intake: 58,
          added_amount: 18,
          projected_intake: 76,
          daily_target: 75,
          projected_percent_of_target: 101,
        },
        {
          nutrient_code: "calcium_mg",
          unit: "mg",
          previous_intake: 145,
          added_amount: 120,
          projected_intake: 265,
          daily_target: 1200,
          projected_percent_of_target: 22,
        },
        {
          nutrient_code: "fiber_g",
          unit: "g",
          previous_intake: 12,
          added_amount: 4.5,
          projected_intake: 16.5,
          daily_target: 32,
          projected_percent_of_target: 52,
        },
      ],
      synergy_notes: [
        "Simulasi tidak mengubah catatan makan harian sampai kamu menyimpannya.",
      ],
    };
  }

  async function handleFilterRecommendations(opts?: {
    focusNutrient?: string;
    maxCostIdr?: number;
    maxPrepMinutes?: number;
  }) {
    if (mode === "backend") {
      const next = await backendApi.getRecommendedFoods(selectedDate, {
        limit: 12,
        focusNutrient: opts?.focusNutrient,
        maxCostIdr: opts?.maxCostIdr,
        maxPrepMinutes: opts?.maxPrepMinutes,
      });
      setRecommendations(next);
      return next;
    }
    return recommendations;
  }

  async function handleDislikeAndGetAlternatives(payload: {
    food_id: string;
    recommendation_id?: string | null;
    focus_nutrient?: string | null;
    exclude_food_ids?: string[];
    persist_dislike?: boolean;
  }): Promise<DislikeAlternativeResponse> {
    if (mode === "backend") {
      const res = await backendApi.dislikeAndGetAlternatives({
        ...payload,
        target_date: selectedDate,
        limit: 6,
      });
      const refreshed = await backendApi.getRecommendedFoods(selectedDate, {
        limit: 12,
        focusNutrient: payload.focus_nutrient || undefined,
      });
      setRecommendations(refreshed);
      const updatedProfile = await backendApi.getProfile();
      setProfile(updatedProfile);
      return res;
    }
    const excluded = new Set([payload.food_id, ...(payload.exclude_food_ids || [])]);
    const dislikedFood =
      foods.find((f) => f.id === payload.food_id)?.name_id || "Makanan";
    const candidates = foods
      .filter((f) => !excluded.has(f.id))
      .slice(0, 4)
      .map((f) => ({
        food_id: f.id,
        tkpi_code: f.tkpi_code,
        name_id: f.name_id,
        suggested_grams: f.serving_units?.[0]?.grams_per_unit || 100,
        estimated_cost_idr: f.estimated_price_idr_per_100g || 6000,
        typical_prep_minutes: f.typical_prep_minutes || 10,
        score: 0.85,
        target_contributions: {
          protein_g: Math.round((f.protein_g_per_100g || 6) * 10) / 10,
          iron_mg: 2.1,
        },
        synergy_notes: ["Alternatif lokal ramah anggaran sesuai preferensimu."],
        requires_allergy_review: false,
        review_reason: null,
      }));
    return {
      disliked_food_id: payload.food_id,
      disliked_food_name: dislikedFood,
      persisted_to_profile: payload.persist_dislike ?? true,
      focus_nutrients: payload.focus_nutrient ? [payload.focus_nutrient] : ["iron_mg", "protein_g"],
      alternatives: candidates,
    };
  }

  async function handleCreatePlan(title: string, dailyBudget: number) {
    const today = new Date().toISOString().slice(0, 10);
    if (mode === "backend") {
      await backendApi.createMealPlan({
        title,
        start_date: today,
        end_date: today,
        target_daily_budget: dailyBudget,
      });
      setMealPlans(await backendApi.listMealPlans());
    } else {
      setMealPlans((prev) => [
        {
          ...DEMO_MEAL_PLANS[0],
          id: `plan-${Date.now()}`,
          title,
          target_daily_budget: dailyBudget,
        },
        ...prev,
      ]);
    }
  }

  async function handleAddPlanItem(planId: string, foodId: string, grams: number) {
    if (mode === "backend") {
      await backendApi.addPlannedItem(planId, {
        plan_date: new Date().toISOString().slice(0, 10),
        meal_type: "lunch",
        food_id: foodId,
        portion_grams: grams,
      });
      setMealPlans(await backendApi.listMealPlans());
    }
  }

  async function handleCreateShoppingList(planId: string): Promise<ShoppingListResponse> {
    if (mode === "backend") {
      const created = await backendApi.createShoppingList({
        title: "Daftar Belanja Otomatis",
        meal_plan_id: planId,
      });
      setActiveShoppingList(created);
      return created;
    }
    const demoCreated: ShoppingListResponse = {
      id: `sl-${Date.now()}`,
      title: "Daftar Belanja Otomatis",
      meal_plan_id: planId,
      status: "open",
      items: DEMO_SHOPPING_LIST.items,
      total_estimated_cost_idr: DEMO_SHOPPING_LIST.total_estimated_cost_idr,
    };
    setActiveShoppingList(demoCreated);
    return demoCreated;
  }

  async function handleAddShoppingItem(payload: {
    item_name: string;
    quantity_grams?: number;
    estimated_cost_idr?: number | null;
  }) {
    if (mode === "backend") {
      const updated = await backendApi.addShoppingItem(activeShoppingList.id || "latest", payload);
      setActiveShoppingList(updated);
      return;
    }
    const newItem = {
      id: `sli-${Date.now()}`,
      food_id: null,
      item_name: payload.item_name,
      quantity_grams: payload.quantity_grams ?? 100,
      estimated_cost_idr: payload.estimated_cost_idr ?? 5000,
      is_purchased: false,
    };
    setActiveShoppingList((prev) => {
      const nextItems = [...prev.items, newItem];
      return {
        ...prev,
        items: nextItems,
        total_estimated_cost_idr: nextItems.reduce((s, i) => s + (i.estimated_cost_idr || 0), 0),
      };
    });
  }

  async function handleToggleShoppingItem(itemId: string, nextPurchased: boolean) {
    if (mode === "backend") {
      const updated = await backendApi.updateShoppingItem(activeShoppingList.id, itemId, {
        is_purchased: nextPurchased,
      });
      setActiveShoppingList(updated);
      return;
    }
    setActiveShoppingList((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.id === itemId ? { ...it, is_purchased: nextPurchased } : it
      ),
    }));
  }

  async function handleDeleteShoppingItem(itemId: string) {
    if (mode === "backend") {
      const updated = await backendApi.deleteShoppingItem(activeShoppingList.id, itemId);
      setActiveShoppingList(updated);
      return;
    }
    setActiveShoppingList((prev) => {
      const nextItems = prev.items.filter((it) => it.id !== itemId);
      return {
        ...prev,
        items: nextItems,
        total_estimated_cost_idr: nextItems.reduce((s, i) => s + (i.estimated_cost_idr || 0), 0),
      };
    });
  }

  async function handleCreateExpense(payload: {
    title: string;
    amount_idr: number;
    category: string;
    source_place?: string;
    expense_date?: string;
  }) {
    if (mode === "backend") {
      await backendApi.createExpense(payload);
      setExpenseSummary(await backendApi.listExpenses());
      void refreshNotifications();
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const created = {
      id: `exp-${Date.now()}`,
      title: payload.title,
      amount_idr: payload.amount_idr,
      category: payload.category,
      source_place: payload.source_place || "Kantin",
      expense_date: payload.expense_date || today,
      created_at: new Date().toISOString(),
    };
    setExpenseSummary((prev) => {
      const items = [created, ...prev.items];
      const spentToday = items
        .filter((i) => i.expense_date === today)
        .reduce((s, i) => s + i.amount_idr, 0);
      const spentWeek = items.reduce((s, i) => s + i.amount_idr, 0);
      return {
        ...prev,
        items,
        spent_today_idr: spentToday,
        spent_week_idr: spentWeek,
        remaining_today_idr: Math.max(0, prev.daily_budget_idr - spentToday),
      };
    });
  }

  async function handleUpdateExpense(
    expenseId: string,
    payload: {
      title?: string;
      amount_idr?: number;
      category?: string;
      source_place?: string;
      expense_date?: string;
    }
  ) {
    if (mode === "backend") {
      await backendApi.updateExpense(expenseId, payload);
      setExpenseSummary(await backendApi.listExpenses());
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    setExpenseSummary((prev) => {
      const items = prev.items.map((it) => (it.id === expenseId ? { ...it, ...payload } : it));
      const spentToday = items
        .filter((i) => i.expense_date === today)
        .reduce((s, i) => s + i.amount_idr, 0);
      return {
        ...prev,
        items,
        spent_today_idr: spentToday,
        remaining_today_idr: Math.max(0, prev.daily_budget_idr - spentToday),
      };
    });
  }

  async function handleDeleteExpense(expenseId: string) {
    if (mode === "backend") {
      await backendApi.deleteExpense(expenseId);
      setExpenseSummary(await backendApi.listExpenses());
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    setExpenseSummary((prev) => {
      const items = prev.items.filter((it) => it.id !== expenseId);
      const spentToday = items
        .filter((i) => i.expense_date === today)
        .reduce((s, i) => s + i.amount_idr, 0);
      return {
        ...prev,
        items,
        spent_today_idr: spentToday,
        remaining_today_idr: Math.max(0, prev.daily_budget_idr - spentToday),
      };
    });
  }

  async function handleUpdateDailyBudget(dailyBudgetIdr: number) {
    await handleUpdateProfile({
      budget: {
        currency: "IDR",
        daily_budget: dailyBudgetIdr,
        weekly_budget: dailyBudgetIdr * 7,
      },
    });
    if (mode === "backend") {
      setExpenseSummary(await backendApi.listExpenses());
    } else {
      setExpenseSummary((prev) => ({
        ...prev,
        daily_budget_idr: dailyBudgetIdr,
        weekly_target_idr: dailyBudgetIdr * 7,
        remaining_today_idr: Math.max(0, dailyBudgetIdr - prev.spent_today_idr),
      }));
    }
  }

  async function handleLogBreathing(payload: {
    technique: "box_4_4_4_4" | "physiological_sigh" | "calm_4_7_8";
    planned_seconds: number;
    completed_seconds: number;
    completed: boolean;
  }) {
    if (mode === "backend") {
      await backendApi.logBreathingSession(payload);
      const updatedQuests = await backendApi.getQuests();
      setQuests(updatedQuests);
      setSproutCount(updatedQuests.sprout_points);
    } else {
      setSproutCount((s) => s + 1);
      setQuests((prev) => ({
        ...prev,
        sprout_points: prev.sprout_points + 1,
        breathing_sessions_count: prev.breathing_sessions_count + 1,
        daily_quests: prev.daily_quests.map((q) =>
          q.code === "daily_breath_1min" ? { ...q, completed: true } : q
        ),
      }));
    }
  }

  async function handleCompleteQuest(questCode: string): Promise<NourishQuestSummaryResponse> {
    if (mode === "backend") {
      const updated = await backendApi.completeQuest(questCode);
      setQuests(updated);
      setSproutCount(updated.sprout_points);
      void refreshNotifications();
      return updated;
    }
    let nextState = quests;
    setQuests((prev) => {
      const nextDaily = prev.daily_quests.map((q) =>
        q.code === questCode ? { ...q, completed: true, completed_at: new Date().toISOString() } : q
      );
      const nextWeekly = prev.weekly_quests.map((q) =>
        q.code === questCode ? { ...q, completed: true, completed_at: new Date().toISOString() } : q
      );
      const nextPoints = prev.sprout_points + 1;
      nextState = {
        ...prev,
        sprout_points: nextPoints,
        garden_stage_title: `Taman: Tunas Segar (${nextPoints} Daun)`,
        daily_quests: nextDaily,
        weekly_quests: nextWeekly,
      };
      return nextState;
    });
    setSproutCount(nextState.sprout_points);
    return nextState;
  }

  async function handleMarkNotificationRead(notificationId: string) {
    const target = notifications.find((item) => item.id === notificationId);
    if (!target || target.is_read) return;
    const nowIso = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === notificationId ? { ...item, is_read: true, read_at: nowIso } : item
      )
    );
    setUnreadNotificationCount((prev) => Math.max(0, prev - 1));
    if (mode === "backend") {
      try {
        await backendApi.markNotificationRead(notificationId);
      } catch {
        void refreshNotifications();
      }
    }
  }

  async function handleMarkAllNotificationsRead() {
    if (unreadNotificationCount === 0) return;
    const nowIso = new Date().toISOString();
    setNotifications((prev) =>
      prev.map((item) => (item.is_read ? item : { ...item, is_read: true, read_at: nowIso }))
    );
    setUnreadNotificationCount(0);
    if (mode === "backend") {
      try {
        await backendApi.markAllNotificationsRead();
      } catch {
        void refreshNotifications();
      }
    }
  }

  async function handleDismissNotification(notificationId: string) {
    const target = notifications.find((item) => item.id === notificationId);
    setNotifications((prev) => prev.filter((item) => item.id !== notificationId));
    if (target && !target.is_read) {
      setUnreadNotificationCount((prev) => Math.max(0, prev - 1));
    }
    if (mode === "backend") {
      try {
        await backendApi.dismissNotification(notificationId);
      } catch {
        void refreshNotifications();
      }
    }
  }

  async function handleUpdateNotificationPreferences(patch: Partial<NotificationPreferences>) {
    const prevPrefs = notificationPreferences;
    const optimistic = { ...prevPrefs, ...patch };
    setNotificationPreferences(optimistic);
    if (mode === "backend") {
      try {
        const updated = await backendApi.updateNotificationPreferences(patch);
        setNotificationPreferences(updated);
        if (!prevPrefs.enabled && updated.enabled) {
          void refreshNotifications();
        }
      } catch {
        setNotificationPreferences(prevPrefs);
      }
    }
  }

  function handleSelectNotification(item: NotificationItem) {
    if (!item.is_read) {
      void handleMarkNotificationRead(item.id);
    }
    const validTabs: DashboardTab[] = [
      "beranda",
      "profil",
      "scan",
      "planner",
      "jurnal",
      "tenang",
      "biaya",
      "progres",
    ];
    const nextTab: DashboardTab = validTabs.includes(item.action_tab as DashboardTab)
      ? (item.action_tab as DashboardTab)
      : "beranda";
    if (item.category === "mood") {
      setTenangSubView("checkin");
      setActiveTab("tenang");
      return;
    }
    if (item.category === "nutrition" && nextTab === "profil") {
      setProfilSubView("rekomendasi");
      setActiveTab("profil");
      return;
    }
    if (nextTab === "tenang") setTenangSubView("hub");
    if (nextTab === "profil") setProfilSubView("hub");
    setActiveTab(nextTab);
  }

  return (
    <DashboardShell
      activeTab={activeTab}
      onTabChange={(tab) => {
        if (tab === "tenang") setTenangSubView("hub");
        if (tab === "profil") setProfilSubView("hub");
        setActiveTab(tab);
        if (
          mode === "backend" &&
          (tab === "beranda" || tab === "profil" || tab === "jurnal" || tab === "progres" || tab === "biaya")
        ) {
          void refreshNutritionSnapshot(selectedDateRef.current);
        }
      }}
      userName={userName}
      mode={mode}
      sproutCount={sproutCount}
      onLogout={handleLogout}
      notifications={notifications}
      unreadNotificationCount={unreadNotificationCount}
      notificationPreferences={notificationPreferences}
      notificationsLoading={notificationsLoading}
      onOpenNotifications={() => {
        if (mode === "backend") void refreshNotifications();
      }}
      onSelectNotification={handleSelectNotification}
      onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
      onDismissNotification={handleDismissNotification}
      onUpdateNotificationPreferences={handleUpdateNotificationPreferences}
    >
      {sessionExpired && (
        <div className="rounded-3xl bg-[#FFEDEA] border border-[#BA1A1A]/30 px-5 py-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-sm font-bold text-[#690005]">Sesi login kamu sudah berakhir</p>
            <p className="text-xs text-[#690005]/90">
              Silakan masuk kembali untuk melanjutkan pencatatan makanan, simulasi nutrisi, dan rencana menu.
            </p>
          </div>
          <Link
            href="/login"
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#365B48] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] transition"
          >
            Masuk Kembali
          </Link>
        </div>
      )}
      {booting ? (
        <div className="rounded-3xl bg-white border border-[#D7E6DC] p-8 text-center text-sm text-[#53625A]">
          Memuat dasbor NutriBalance...
        </div>
      ) : (
        <>
          {activeTab === "beranda" && (
            <HomeView
              daily={daily}
              mealCombos={mealCombos}
              latestCheckin={checkins[0] || null}
              quests={quests}
              sproutCount={sproutCount}
              onNavigate={setActiveTab}
              onOpenRecommendations={() => {
                setProfilSubView("rekomendasi");
                setActiveTab("profil");
              }}
              onOpenCheckinPage={(preset) => {
                setCheckinPreset(preset || null);
                setTenangSubView("checkin");
                setActiveTab("tenang");
              }}
              onSubmitCheckin={handleSubmitCheckin}
              onCompleteQuest={handleCompleteQuest}
            />
          )}
          {activeTab === "profil" && (
            <ProfileAkgView
              selectedDate={selectedDate}
              onDateChange={(d) => void handleDateChange(d)}
              profile={profile}
              akg={akg}
              daily={daily}
              meals={meals}
              foods={foods}
              categories={categories}
              gaps={gaps}
              recommendations={recommendations}
              mealCombos={mealCombos}
              aiInsight={aiInsight}
              weekly={weekly}
              mealPlans={mealPlans}
              activePlannerSlot={activePlannerSlot}
              onSyncPlannerSlot={handleSyncPlannerSlot}
              onRefreshData={() => loadBackendDashboard(selectedDateRef.current)}
              onSearchFoods={(q, cat) => handleSearchFoods(q, cat)}
              onCreateCustomFood={handleCreateCustomFood}
              onCreateMeal={handleCreateMeal}
              onDeleteMeal={handleDeleteMeal}
              onDeleteMealItem={handleDeleteMealItem}
              onUpdateMealItem={handleUpdateMealItem}
              onUpdateProfile={handleUpdateProfile}
              onRecalculateAkg={handleRecalculateAkg}
              onRefreshAiInsight={handleRefreshAiInsight}
              onFilterRecommendations={handleFilterRecommendations}
              onSimulateItems={handleSimulateItems}
              onDislikeAlternative={handleDislikeAndGetAlternatives}
              onSaveComposedPlan={handleSaveComposedPlan}
              onAddShoppingItem={handleAddShoppingItem}
              onOpenAiScan={() => setActiveTab("scan")}
              onNavigate={setActiveTab}
              initialSubView={profilSubView}
            />
          )}
          {activeTab === "scan" && (
            <ScanFoodView
              profile={profile}
              foods={foods}
              akg={akg}
              daily={daily}
              gaps={gaps}
              recommendations={recommendations}
              mealCombos={mealCombos}
              aiInsight={aiInsight}
              onUploadScan={handleUploadScan}
              onPollScan={handlePollScan}
              onPatchItem={handlePatchScanItem}
              onAddItem={handleAddScanItem}
              onConfirmScan={handleConfirmScan}
              onFilterRecommendations={handleFilterRecommendations}
              onRefreshAiInsight={handleRefreshAiInsight}
              onSimulateItems={handleSimulateItems}
              onDislikeAlternative={handleDislikeAndGetAlternatives}
              onSaveComposedPlan={handleSaveComposedPlan}
              onAddShoppingItem={handleAddShoppingItem}
              mealPlans={mealPlans}
              activePlannerSlot={activePlannerSlot}
              onSyncPlannerSlot={handleSyncPlannerSlot}
              onFallbackManual={() => setActiveTab("jurnal")}
              onGoToProfilGizi={() => setActiveTab("profil")}
              onNavigate={setActiveTab}
            />
          )}
          {activeTab === "jurnal" && (
            <JournalView
              selectedDate={selectedDate}
              onDateChange={(d) => void handleDateChange(d)}
              foods={foods}
              categories={categories}
              meals={meals}
              daily={daily}
              akg={akg}
              onSearchFoods={(q, cat) => handleSearchFoods(q, cat)}
              onCreateCustomFood={handleCreateCustomFood}
              onCreateMeal={handleCreateMeal}
              onUpdateMealItem={handleUpdateMealItem}
              onDeleteMealItem={handleDeleteMealItem}
              onOpenAiScan={() => setActiveTab("scan")}
            />
          )}
          {activeTab === "planner" && (
            <PlannerView
              profile={profile}
              akg={akg}
              gaps={gaps}
              recommendations={recommendations}
              mealCombos={mealCombos}
              aiInsight={aiInsight}
              foods={foods}
              categories={categories}
              mealPlans={mealPlans}
              selectedDate={plannerDate}
              onDateChange={setPlannerDate}
              activeSlot={activePlannerSlot}
              onSlotChange={setActivePlannerSlot}
              initialBanner={plannerBanner}
              onClearInitialBanner={() => setPlannerBanner(null)}
              onSyncPlannerSlot={handleSyncPlannerSlot}
              onSearchFoods={(q, cat) => handleSearchFoods(q, cat)}
              onSimulateMenu={handleSimulateMenu}
              onSaveComposedPlan={handleSaveComposedPlan}
              onCreateShoppingList={handleCreateShoppingList}
              onSurpriseMenu={handleSurpriseMenu}
              onBackHome={() => setActiveTab("beranda")}
            />
          )}
          {activeTab === "tenang" && (
            <QuietRoomView
              profile={profile}
              foods={foods}
              checkins={checkins}
              quests={quests}
              subView={tenangSubView}
              onSubViewChange={setTenangSubView}
              initialPreset={checkinPreset}
              onSubmitCheckin={handleSubmitCheckin}
              onUpdateCheckin={handleUpdateCheckin}
              onDeleteCheckin={handleDeleteCheckin}
              onLogBreathing={handleLogBreathing}
              onCompleteQuest={handleCompleteQuest}
              onSaveComposedPlan={handleSaveComposedPlan}
              onSyncPlannerSlot={handleSyncPlannerSlot}
              onNavigate={setActiveTab}
            />
          )}
          {(activeTab === "biaya" || activeTab === "progres") && (
            <BudgetProgressView
              mode={activeTab}
              profile={profile}
              weekly={weekly}
              quests={quests}
              aiInsight={aiInsight}
              shoppingList={activeShoppingList}
              expenseSummary={expenseSummary}
              foods={foods}
              onSwitchMode={setActiveTab}
              onAddShoppingItem={handleAddShoppingItem}
              onToggleShoppingItem={handleToggleShoppingItem}
              onDeleteShoppingItem={handleDeleteShoppingItem}
              onCreateExpense={handleCreateExpense}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
              onUpdateDailyBudget={handleUpdateDailyBudget}
            />
          )}
        </>
      )}
    </DashboardShell>
  );
}
