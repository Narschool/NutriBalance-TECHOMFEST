"use client";

import { useMemo } from "react";
import type { DashboardTab } from "@/components/dashboard/DashboardShell";
import { ScanRecommendationStep } from "@/components/dashboard/views/scan/ScanRecommendationStep";
import type {
  AKGTargetResponse,
  DailyNutritionDetail,
  DislikeAlternativeResponse,
  FoodRecommendationsResponse,
  FoodSummary,
  MealPlanResponse,
  MealRecommendationsResponse,
  MealResponse,
  NutrientGapsResponse,
  NutritionAiInsightResponse,
  PlannerMealType,
  PlannerSlotSyncPayload,
  ProfileResponse,
  SimulationResponse,
} from "@/lib/types";

interface RekomendasiNutrisiViewProps {
  profile: ProfileResponse;
  akg: AKGTargetResponse;
  daily: DailyNutritionDetail;
  meals: MealResponse[];
  gaps: NutrientGapsResponse;
  recommendations: FoodRecommendationsResponse;
  mealCombos: MealRecommendationsResponse;
  aiInsight: NutritionAiInsightResponse;
  foods: FoodSummary[];
  mealPlans?: MealPlanResponse[];
  activePlannerSlot?: PlannerMealType;
  onSyncPlannerSlot?: (payload: PlannerSlotSyncPayload) => Promise<MealPlanResponse>;
  onFilterRecommendations: (opts?: {
    focusNutrient?: string;
    maxCostIdr?: number;
    maxPrepMinutes?: number;
  }) => Promise<FoodRecommendationsResponse>;
  onRefreshAiInsight: () => Promise<void>;
  onSimulateItems: (
    items: Array<{ food_id: string; portion_grams: number }>
  ) => Promise<SimulationResponse>;
  onDislikeAlternative: (payload: {
    food_id: string;
    recommendation_id?: string | null;
    focus_nutrient?: string | null;
    exclude_food_ids?: string[];
    persist_dislike?: boolean;
  }) => Promise<DislikeAlternativeResponse>;
  onSaveComposedPlan: (payload: {
    title: string;
    meal_type: "breakfast" | "lunch" | "dinner" | "snack";
    daily_budget: number;
    items: Array<{ food_id: string; portion_grams: number }>;
  }) => Promise<MealPlanResponse>;
  onAddShoppingItem: (payload: {
    item_name: string;
    quantity_grams?: number;
    estimated_cost_idr?: number | null;
  }) => Promise<void>;
  onAddFood: () => void;
  onBack: () => void;
  onNavigate: (tab: DashboardTab) => void;
}

export function RekomendasiNutrisiView({
  profile,
  akg,
  daily,
  meals,
  gaps,
  recommendations,
  mealCombos,
  aiInsight,
  foods,
  mealPlans,
  activePlannerSlot,
  onSyncPlannerSlot,
  onFilterRecommendations,
  onRefreshAiInsight,
  onSimulateItems,
  onDislikeAlternative,
  onSaveComposedPlan,
  onAddShoppingItem,
  onAddFood,
  onBack,
  onNavigate,
}: RekomendasiNutrisiViewProps) {
  const { latestMealEnergy, latestMealFoodNames } = useMemo(() => {
    if (!meals.length) {
      return { latestMealEnergy: null, latestMealFoodNames: [] as string[] };
    }
    const sorted = [...meals].sort((a, b) =>
      (b.consumed_at || b.created_at).localeCompare(a.consumed_at || a.created_at)
    );
    const latest = sorted[0];
    const kcal = latest.nutrition?.nutrients?.energy_kcal ?? null;
    const names = Array.from(
      new Set(
        sorted.flatMap((m) => m.items.map((it) => it.food_name_id)).filter(Boolean)
      )
    );
    return {
      latestMealEnergy: kcal,
      latestMealFoodNames: names,
    };
  }, [meals]);

  return (
    <ScanRecommendationStep
      profile={profile}
      scan={null}
      foods={foods}
      akg={akg}
      daily={daily}
      gaps={gaps}
      recommendations={recommendations}
      mealCombos={mealCombos}
      aiInsight={aiInsight}
      onFilterRecommendations={onFilterRecommendations}
      onRefreshAiInsight={onRefreshAiInsight}
      onSimulateItems={onSimulateItems}
      onDislikeAlternative={onDislikeAlternative}
      onSaveComposedPlan={onSaveComposedPlan}
      onAddShoppingItem={onAddShoppingItem}
      mealPlans={mealPlans}
      activePlannerSlot={activePlannerSlot}
      onSyncPlannerSlot={onSyncPlannerSlot}
      onBackToAnalysis={onBack}
      onNavigate={onNavigate}
      breadcrumbParents={[{ label: "Profil Gizi", onClick: onBack }]}
      backLabel="Kembali ke Profil Gizi"
      onAddFood={onAddFood}
      latestMealEnergy={latestMealEnergy}
      latestMealFoodNames={latestMealFoodNames}
    />
  );
}
