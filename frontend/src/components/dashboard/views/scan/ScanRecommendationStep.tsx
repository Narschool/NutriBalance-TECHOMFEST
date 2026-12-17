"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  X,
} from "lucide-react";
import type { DashboardTab } from "@/components/dashboard/DashboardShell";
import { getComboPhoto, getFoodPhoto } from "@/lib/food-images";
import type {
  AKGTargetResponse,
  DailyNutritionDetail,
  DislikeAlternativeResponse,
  FoodRecommendationsResponse,
  FoodScanResponse,
  FoodSummary,
  MealPlanResponse,
  MealRecommendationsResponse,
  NutrientGapsResponse,
  NutritionAiInsightResponse,
  PlannerMealType,
  PlannerSlotSyncPayload,
  ProfileResponse,
  RecommendedFoodOut,
  SimulationResponse,
} from "@/lib/types";

interface ScanRecommendationStepProps {
  profile: ProfileResponse;
  scan: FoodScanResponse | null;
  foods: FoodSummary[];
  akg: AKGTargetResponse;
  daily: DailyNutritionDetail;
  gaps: NutrientGapsResponse;
  recommendations: FoodRecommendationsResponse;
  mealCombos: MealRecommendationsResponse;
  aiInsight: NutritionAiInsightResponse;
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
  onBackToAnalysis: () => void;
  onGoToConfirm?: () => void;
  onNavigate: (tab: DashboardTab) => void;
  breadcrumbParents?: Array<{ label: string; onClick?: () => void }>;
  backLabel?: string;
  onAddFood?: () => void;
  latestMealEnergy?: number | null;
  latestMealFoodNames?: string[];
  mealPlans?: MealPlanResponse[];
  activePlannerSlot?: PlannerMealType;
  onSyncPlannerSlot?: (payload: PlannerSlotSyncPayload) => Promise<MealPlanResponse>;
}

const PLANNER_SLOT_OPTIONS: Array<{ value: PlannerMealType; label: string }> = [
  { value: "breakfast", label: "Pagi" },
  { value: "lunch", label: "Siang" },
  { value: "dinner", label: "Malam" },
  { value: "snack", label: "Camilan" },
];

function getSlotLabel(slot: PlannerMealType): string {
  return PLANNER_SLOT_OPTIONS.find((s) => s.value === slot)?.label || "Siang";
}

const NUTRIENT_META: Record<
  string,
  {
    label: string;
    unit: string;
    digits: number;
  }
> = {
  protein_g: { label: "Protein", unit: "g", digits: 0 },
  carbs_g: { label: "Karbohidrat", unit: "g", digits: 0 },
  fat_g: { label: "Lemak", unit: "g", digits: 0 },
  fiber_g: { label: "Serat", unit: "g", digits: 0 },
  iron_mg: { label: "Zat Besi", unit: "mg", digits: 1 },
  vitamin_c_mg: { label: "Vitamin C", unit: "mg", digits: 0 },
  calcium_mg: { label: "Kalsium", unit: "mg", digits: 0 },
  zinc_mg: { label: "Zinc", unit: "mg", digits: 1 },
  vitamin_a_mcg: { label: "Vitamin A", unit: "mcg", digits: 0 },
  energy_kcal: { label: "Energi", unit: "kkal", digits: 0 },
  sodium_mg: { label: "Natrium", unit: "mg", digits: 0 },
  potassium_mg: { label: "Kalium", unit: "mg", digits: 0 },
};

const MACRO_CODES = ["protein_g", "carbs_g", "fat_g", "fiber_g"];
const MICRO_CODES = [
  "iron_mg",
  "vitamin_c_mg",
  "calcium_mg",
  "zinc_mg",
  "vitamin_a_mcg",
];

function formatNum(val: number | null | undefined, digits = 0): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return val.toLocaleString("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function formatIdr(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "Hemat";
  return `Rp${Math.round(val).toLocaleString("id-ID")}`;
}

function getSourceLabel(prepMinutes: number | null | undefined): string {
  if (!prepMinutes || prepMinutes <= 5) return "Praktis / Kantin";
  if (prepMinutes <= 15) return "Masak cepat";
  return "Warung / Masak";
}

function cleanNutrientText(raw: string): string {
  return raw
    .replaceAll("sodium_mg", "Natrium")
    .replaceAll("potassium_mg", "Kalium")
    .replaceAll("energy_kcal", "Energi")
    .replaceAll("protein_g", "Protein")
    .replaceAll("carbs_g", "Karbohidrat")
    .replaceAll("fat_g", "Lemak")
    .replaceAll("fiber_g", "Serat")
    .replaceAll("iron_mg", "Zat Besi")
    .replaceAll("vitamin_c_mg", "Vitamin C")
    .replaceAll("calcium_mg", "Kalsium")
    .replaceAll("zinc_mg", "Zinc")
    .replaceAll("vitamin_a_mcg", "Vitamin A");
}

function getStatusPill(pct: number | null): { label: string; cls: string; bar: string } {
  if (pct === null) {
    return {
      label: "Data Terbatas",
      cls: "bg-[#F8FAF7] text-[#53625A] border border-[#D7E6DC]",
      bar: "#9CB4A7",
    };
  }
  if (pct >= 90) {
    return {
      label: "Tercapai",
      cls: "bg-[#E5F0E6] text-[#365B48]",
      bar: "#365B48",
    };
  }
  if (pct >= 55) {
    return {
      label: "Mendekati",
      cls: "bg-[#DCEAF4] text-[#101D24]",
      bar: "#789B82",
    };
  }
  return {
    label: "Perlu Dilengkapi",
    cls: "bg-[#F1C98B]/80 text-[#281900]",
    bar: "#7E5700",
  };
}

export function ScanRecommendationStep({
  profile,
  scan,
  foods,
  akg,
  daily,
  gaps,
  recommendations,
  mealCombos,
  aiInsight,
  onFilterRecommendations,
  onRefreshAiInsight,
  onSimulateItems,
  onDislikeAlternative,
  onSaveComposedPlan,
  onAddShoppingItem,
  onBackToAnalysis,
  onGoToConfirm,
  onNavigate,
  breadcrumbParents,
  backLabel,
  onAddFood,
  latestMealEnergy,
  latestMealFoodNames,
  mealPlans = [],
  activePlannerSlot,
  onSyncPlannerSlot,
}: ScanRecommendationStepProps) {
  const [targetSlot, setTargetSlot] = useState<PlannerMealType>(activePlannerSlot || "lunch");
  const [optimisticSlotDelta, setOptimisticSlotDelta] = useState<Record<string, boolean>>({});
  const [activeSection, setActiveSection] = useState<"foods" | "combos">("foods");
  const [showAllNutrients, setShowAllNutrients] = useState(false);
  const [showMoreFilters, setShowMoreFilters] = useState(false);
  const [showAllCards, setShowAllCards] = useState(false);
  const [drinkTea, setDrinkTea] = useState(false);

  // Filters
  const [focusFilter, setFocusFilter] = useState("AUTO");
  const [budgetFilter, setBudgetFilter] = useState("ALL");
  const [prepFilter, setPrepFilter] = useState("ALL");
  const [prefFilter, setPrefFilter] = useState("ALL");
  const [sourceFilter, setSourceFilter] = useState("ALL");
  const [filtering, setFiltering] = useState(false);

  // Local recommendations + dislike/alternative swap
  const [recItems, setRecItems] = useState<RecommendedFoodOut[]>(recommendations.items);
  const [dislikedIds, setDislikedIds] = useState<string[]>([]);
  const [altFeedback, setAltFeedback] = useState<{
    dislikedName: string;
    alternatives: RecommendedFoodOut[];
    persisted: boolean;
  } | null>(null);
  const [swappingFoodId, setSwappingFoodId] = useState<string | null>(null);

  // Detail modal
  const [detailFood, setDetailFood] = useState<RecommendedFoodOut | null>(null);

  // Multi-item simulation state
  const [simulatedMap, setSimulatedMap] = useState<
    Record<string, { food_id: string; name: string; portion_grams: number; cost: number | null }>
  >({});
  const [simResult, setSimResult] = useState<SimulationResponse | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  // AI insight & action feedback
  const [refreshingAi, setRefreshingAi] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    setRecItems((prev) => {
      const merged = recommendations.items.filter(
        (it) => !dislikedIds.includes(it.food_id)
      );
      return merged.length > 0 ? merged : prev;
    });
  }, [recommendations.items, dislikedIds]);

  const scannedEnergy = Math.round(
    Number(scan?.preliminary_nutrition?.totals?.energy_kcal ?? latestMealEnergy ?? 0)
  );
  const akgEnergy = Math.round(akg.targets_json.energy_kcal || 2250);
  const dailyEnergy = Math.round(Number(daily.summary.totals.energy_kcal ?? 0));
  const remainingEnergy = Math.max(0, akgEnergy - dailyEnergy);
  const energyPct = akgEnergy > 0 ? Math.round((dailyEnergy / akgEnergy) * 100) : 0;

  const nutrientRows = useMemo(() => {
    const map: Record<
      string,
      {
        code: string;
        label: string;
        unit: string;
        intake: number | null;
        target: number;
        remaining: number;
        pct: number | null;
        digits: number;
      }
    > = {};

    for (const code of [...MACRO_CODES, ...MICRO_CODES]) {
      const meta = NUTRIENT_META[code];
      const gapRec = gaps.gaps.find((g) => g.nutrient_code === code);
      const dailyRec = daily.nutrients.find((n) => n.nutrient_code === code);
      const target =
        akg.targets_json[code] ||
        gapRec?.daily_target ||
        dailyRec?.target_amount ||
        100;
      const intake: number | null =
        dailyRec?.intake_amount ?? gapRec?.recorded_intake ?? 0;
      const remaining =
        intake !== null ? Math.max(0, Math.round((target - intake) * 10) / 10) : target;
      const pct =
        intake !== null && target > 0 ? Math.min(100, Math.round((intake / target) * 100)) : null;

      map[code] = {
        code,
        label: meta.label,
        unit: gapRec?.unit || meta.unit,
        intake,
        target,
        remaining,
        pct,
        digits: meta.digits,
      };
    }
    return map;
  }, [gaps, daily, akg]);

  const gapPriorityList = useMemo(() => {
    return Object.values(nutrientRows)
      .filter((row) => row.pct !== null && row.pct < 90 && row.remaining > 0)
      .sort((a, b) => (a.pct ?? 100) - (b.pct ?? 100));
  }, [nutrientRows]);

  const applyFilters = async (next: {
    focus?: string;
    budget?: string;
    prep?: string;
    pref?: string;
    source?: string;
  }) => {
    const f = next.focus ?? focusFilter;
    const b = next.budget ?? budgetFilter;
    const p = next.prep ?? prepFilter;
    const pf = next.pref ?? prefFilter;
    const s = next.source ?? sourceFilter;

    setFocusFilter(f);
    setBudgetFilter(b);
    setPrepFilter(p);
    setPrefFilter(pf);
    setSourceFilter(s);

    setFiltering(true);
    try {
      const maxCost = b === "ALL" ? undefined : Number(b);
      const maxPrep = p === "ALL" ? undefined : Number(p);
      const res = await onFilterRecommendations({
        focusNutrient: f === "AUTO" ? undefined : f,
        maxCostIdr: maxCost,
        maxPrepMinutes: maxPrep,
      });
      setRecItems(res.items.filter((it) => !dislikedIds.includes(it.food_id)));
    } finally {
      setFiltering(false);
    }
  };

  const hasActiveFilter =
    focusFilter !== "AUTO" ||
    budgetFilter !== "ALL" ||
    prepFilter !== "ALL" ||
    prefFilter !== "ALL" ||
    sourceFilter !== "ALL";

  const resetFilters = () => {
    void applyFilters({
      focus: "AUTO",
      budget: "ALL",
      prep: "ALL",
      pref: "ALL",
      source: "ALL",
    });
  };

  const visibleRecommendations = useMemo(() => {
    return recItems.filter((item) => {
      if (dislikedIds.includes(item.food_id)) return false;
      if (budgetFilter !== "ALL") {
        const maxC = Number(budgetFilter);
        if (item.estimated_cost_idr !== null && item.estimated_cost_idr > maxC) {
          return false;
        }
      }
      if (prepFilter !== "ALL") {
        const maxP = Number(prepFilter);
        if (item.typical_prep_minutes !== null && item.typical_prep_minutes > maxP) {
          return false;
        }
      }
      if (focusFilter !== "AUTO") {
        if ((item.target_contributions[focusFilter] ?? 0) <= 0) {
          return false;
        }
      }
      if (prefFilter === "VEG") {
        const foodMeta = foods.find((f) => f.id === item.food_id);
        if (
          foodMeta &&
          !foodMeta.dietary_tags.some((t) =>
            ["vegetarian", "vegan", "plant_based"].includes(t.toLowerCase())
          )
        ) {
          return false;
        }
      }
      if (prefFilter === "SAFE" && item.requires_allergy_review) {
        return false;
      }
      if (sourceFilter !== "ALL") {
        const src = getSourceLabel(item.typical_prep_minutes);
        if (sourceFilter === "COOK" && !src.includes("Masak")) return false;
        if (sourceFilter === "QUICK" && !src.includes("Kantin")) return false;
      }
      return true;
    });
  }, [recItems, dislikedIds, budgetFilter, prepFilter, focusFilter, prefFilter, sourceFilter, foods]);

  const displayedCards = showAllCards
    ? visibleRecommendations
    : visibleRecommendations.slice(0, 6);

  // Sync selected planner slot from parent when opened
  useEffect(() => {
    if (activePlannerSlot) setTargetSlot(activePlannerSlot);
  }, [activePlannerSlot]);

  // Clear optimistic overlay once mealPlans updates or targetSlot changes
  useEffect(() => {
    setOptimisticSlotDelta({});
  }, [mealPlans, targetSlot]);

  // Real items currently stored in Perencana Menu for the chosen slot on this date
  const plannedItemsInSlot = useMemo(() => {
    const today = daily.summary.summary_date || new Date().toISOString().slice(0, 10);
    const exact = mealPlans.filter((p) => p.start_date === today && p.end_date === today);
    const covering = mealPlans.filter(
      (p) =>
        !(p.start_date === today && p.end_date === today) &&
        p.start_date <= today &&
        p.end_date >= today
    );
    for (const plan of [...exact, ...covering]) {
      const pm = (plan.planned_meals || []).find(
        (m) => m.meal_type === targetSlot && (!m.plan_date || m.plan_date === today)
      );
      if (pm && pm.items.length > 0) {
        return pm.items;
      }
    }
    return [];
  }, [mealPlans, daily.summary.summary_date, targetSlot]);

  const plannedIdsInSlot = useMemo(() => {
    const ids = new Set(plannedItemsInSlot.map((it) => it.food_id));
    for (const [fid, included] of Object.entries(optimisticSlotDelta)) {
      if (included) ids.add(fid);
      else ids.delete(fid);
    }
    return ids;
  }, [plannedItemsInSlot, optimisticSlotDelta]);

  const slotLabel = getSlotLabel(targetSlot);

  const toggleSimulateFood = async (item: {
    food_id: string;
    name: string;
    portion_grams: number;
    cost: number | null;
  }) => {
    const currentlyPlanned = plannedIdsInSlot.has(item.food_id) || Boolean(simulatedMap[item.food_id]);
    const nextIncluded = !currentlyPlanned;

    const nextMap = { ...simulatedMap };
    if (!nextIncluded) {
      delete nextMap[item.food_id];
    } else {
      nextMap[item.food_id] = item;
    }
    setSimulatedMap(nextMap);

    if (onSyncPlannerSlot) {
      setOptimisticSlotDelta((prev) => ({ ...prev, [item.food_id]: nextIncluded }));
      try {
        await onSyncPlannerSlot({
          meal_type: targetSlot,
          daily_budget: profile.active_budget?.daily_budget || 25000,
          items: [{ food_id: item.food_id, portion_grams: item.portion_grams }],
          mode: nextIncluded ? "append" : "remove",
        });
        setToastMessage(
          nextIncluded
            ? `${item.name} ditambahkan ke Menu ${slotLabel} di Perencana Menu.`
            : `${item.name} dihapus dari Menu ${slotLabel}.`
        );
      } catch {
        setOptimisticSlotDelta((prev) => {
          const copy = { ...prev };
          delete copy[item.food_id];
          return copy;
        });
        setToastMessage("Gagal memperbarui Perencana Menu. Coba lagi.");
      }
    }

    const payload = Object.values(nextMap).map((x) => ({
      food_id: x.food_id,
      portion_grams: x.portion_grams,
    }));
    if (payload.length === 0) {
      setSimResult(null);
      return;
    }
    setSimLoading(true);
    try {
      const res = await onSimulateItems(payload);
      setSimResult(res);
    } finally {
      setSimLoading(false);
    }
  };

  const handleDislikeFood = async (item: RecommendedFoodOut) => {
    setSwappingFoodId(item.food_id);
    try {
      const existingVisibleIds = visibleRecommendations.map((r) => r.food_id);
      const excludeIds = Array.from(
        new Set([...dislikedIds, ...existingVisibleIds, item.food_id])
      );
      const res = await onDislikeAlternative({
        food_id: item.food_id,
        recommendation_id: recommendations.recommendation_id || null,
        focus_nutrient: focusFilter === "AUTO" ? null : focusFilter,
        exclude_food_ids: excludeIds,
        persist_dislike: true,
      });

      const nextDisliked = Array.from(new Set([...dislikedIds, item.food_id]));
      setDislikedIds(nextDisliked);

      if (simulatedMap[item.food_id]) {
        const updatedSim = { ...simulatedMap };
        delete updatedSim[item.food_id];
        setSimulatedMap(updatedSim);
      }

      setRecItems((prev) => {
        const withoutDisliked = prev.filter((x) => x.food_id !== item.food_id);
        const existingIds = new Set(withoutDisliked.map((x) => x.food_id));
        const freshAlts = res.alternatives.filter(
          (a) => !existingIds.has(a.food_id) && !nextDisliked.includes(a.food_id)
        );
        return [...freshAlts.slice(0, 2), ...withoutDisliked];
      });

      setAltFeedback({
        dislikedName: res.disliked_food_name,
        alternatives: res.alternatives,
        persisted: res.persisted_to_profile,
      });

      if (detailFood?.food_id === item.food_id) {
        setDetailFood(null);
      }
    } finally {
      setSwappingFoodId(null);
    }
  };

  const synergyPairCards = useMemo(() => {
    const findFood = (kw: string) =>
      foods.find((f) => f.name_id.toLowerCase().includes(kw.toLowerCase()));
    const pairs = [
      {
        key: "jeruk_tempe",
        title: "Jeruk + Tempe",
        desc: "Vitamin C membantu penyerapan zat besi nabati",
        food: findFood("jeruk") || foods[0],
        grams: 130,
      },
      {
        key: "jambu_bayam",
        title: "Jambu Biji + Sayur Bayam",
        desc: "Paduan segar kaya serat & Vitamin C",
        food: findFood("jambu") || findFood("bayam") || foods[1] || foods[0],
        grams: 150,
      },
      {
        key: "brokoli_tahu",
        title: "Brokoli + Tahu Kukus",
        desc: "Sayur hijau & protein nabati hemat",
        food: findFood("brokoli") || findFood("tahu") || foods[2] || foods[0],
        grams: 120,
      },
    ];
    return pairs.filter((p) => Boolean(p.food));
  }, [foods]);

  const handleSaveSimulatedToPlan = async (combo?: {
    title: string;
    items: Array<{ food_id: string; portion_grams: number }>;
  }) => {
    const targetItems =
      combo?.items ||
      Object.values(simulatedMap).map((x) => ({
        food_id: x.food_id,
        portion_grams: x.portion_grams,
      }));
    const finalItems =
      targetItems.length > 0
        ? targetItems
        : visibleRecommendations.slice(0, 2).map((r) => ({
            food_id: r.food_id,
            portion_grams: r.suggested_grams,
          }));
    if (finalItems.length === 0) return;

    setActionBusy("plan");
    try {
      const banner = combo
        ? `${combo.title} ditambahkan ke Menu ${slotLabel}.`
        : `${finalItems.length} bahan ditambahkan ke Menu ${slotLabel}.`;
      if (onSyncPlannerSlot) {
        await onSyncPlannerSlot({
          meal_type: targetSlot,
          title: combo?.title || `Rencana Menu ${slotLabel}`,
          daily_budget: profile.active_budget?.daily_budget || 25000,
          items: finalItems,
          mode: "append",
          openPlanner: true,
          bannerMessage: banner,
        });
      } else {
        await onSaveComposedPlan({
          title: combo?.title || `Rencana Menu ${slotLabel}`,
          meal_type: targetSlot,
          daily_budget: profile.active_budget?.daily_budget || 25000,
          items: finalItems,
        });
        onNavigate("planner");
      }
    } finally {
      setActionBusy(null);
    }
  };

  const handleAddSimulatedToShopping = async () => {
    const chosen = Object.values(simulatedMap);
    const itemsToAdd =
      chosen.length > 0
        ? chosen.map((x) => ({
            item_name: x.name,
            quantity_grams: x.portion_grams,
            estimated_cost_idr: x.cost,
          }))
        : visibleRecommendations.slice(0, 2).map((r) => ({
            item_name: r.name_id,
            quantity_grams: r.suggested_grams,
            estimated_cost_idr: r.estimated_cost_idr,
          }));
    if (itemsToAdd.length === 0) return;

    setActionBusy("shopping");
    try {
      for (const it of itemsToAdd) {
        await onAddShoppingItem(it);
      }
      setToastMessage(`${itemsToAdd.length} bahan ditambahkan ke Daftar Belanja Pintar!`);
      onNavigate("progres");
    } finally {
      setActionBusy(null);
    }
  };

  const handleRefreshAi = async () => {
    setRefreshingAi(true);
    try {
      await onRefreshAiInsight();
    } finally {
      setRefreshingAi(false);
    }
  };

  const simulatedCount = Object.keys(simulatedMap).length;
  const recordedIronSources = useMemo(() => {
    const fromScan = scan?.preliminary_nutrition?.sources?.iron_mg;
    if (fromScan && fromScan.length > 0) return fromScan.slice(0, 3).join(", ");
    if (latestMealFoodNames && latestMealFoodNames.length > 0) {
      return latestMealFoodNames.slice(0, 3).join(", ");
    }
    return "Bayam, Tempe, dan Nasi";
  }, [scan, latestMealFoodNames]);

  const resolvedBreadcrumbs = breadcrumbParents ?? [
    { label: "Cek Nutrisi Foto", onClick: onBackToAnalysis },
    { label: "Analisis Nutrisi", onClick: onBackToAnalysis },
  ];

  const cleanHeadline = cleanNutrientText(aiInsight.headline);
  const cleanInsight = cleanNutrientText(aiInsight.insight_text);

  return (
    <div className="space-y-5">
      {/* 1. Clean Single-Row Header */}
      <header className="flex items-center justify-between gap-3 rounded-[24px] border border-[#D7E6DC] bg-white px-4 py-4 sm:px-6 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToAnalysis}
            aria-label="Kembali"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
              {resolvedBreadcrumbs.map((crumb, idx) => (
                <span key={`${crumb.label}-${idx}`} className="inline-flex items-center gap-1.5">
                  {crumb.onClick ? (
                    <button
                      type="button"
                      onClick={crumb.onClick}
                      className="hover:underline cursor-pointer"
                    >
                      {crumb.label}
                    </button>
                  ) : (
                    <span>{crumb.label}</span>
                  )}
                  <span>/</span>
                </span>
              ))}
              <span className="font-medium text-[#26372F]">Rekomendasi Pemenuhan Nutrisi</span>
            </div>
            <h1 className="truncate font-display text-base sm:text-[22px] font-bold text-[#26372F]">
              Rekomendasi Pemenuhan Nutrisi
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onAddFood && (
            <button
              type="button"
              onClick={onAddFood}
              className="rounded-full bg-[#365B48] px-3.5 sm:px-4 py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
            >
              + Catat
              <span className="hidden sm:inline"> Makanan</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBackToAnalysis}
            className="hidden md:inline-flex items-center gap-1.5 rounded-full bg-white border border-[#B8D4C2] px-4 py-2 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#F1F7F3] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
          >
            {backLabel || "Kembali ke Analisis"}
          </button>
        </div>
      </header>

      {toastMessage && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#E5F0E6] px-4 py-3 text-xs font-medium text-[#26372F]">
          <span className="flex items-center gap-1.5">
            <Check className="h-4 w-4 text-[#365B48] shrink-0" />
            {toastMessage}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate("planner")}
              className="inline-flex items-center gap-1 rounded-full bg-[#365B48] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2C4B3B] active:scale-95 transition cursor-pointer"
            >
              <span>Lihat Perencana Menu</span>
              <ArrowRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => setToastMessage(null)}
              aria-label="Tutup pesan"
              className="text-[#53625A] hover:text-[#26372F] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Unified Calm Summary Card (Energy + AI Insight + Focus Chips + Optional 9-Nutrient Drawer) */}
      <section className="rounded-[24px] border border-[#D7E6DC] bg-white p-5 sm:p-6 shadow-xs space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Energy & Progress */}
          <div className="lg:col-span-6 space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="text-[11px] font-semibold text-[#365B48]">Asupan Energi Hari Ini</p>
                <p className="font-display text-xl sm:text-2xl font-bold text-[#26372F]">
                  {dailyEnergy.toLocaleString("id-ID")}{" "}
                  <span className="text-sm sm:text-base font-normal text-[#53625A]">
                    / {akgEnergy.toLocaleString("id-ID")} kkal ({energyPct}%)
                  </span>
                </p>
              </div>
              <span className="rounded-full bg-[#F8FAF7] border border-[#D7E6DC] px-3 py-1 text-[11px] font-semibold text-[#7E5700]">
                Sisa {remainingEnergy.toLocaleString("id-ID")} kkal
              </span>
            </div>

            <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#E5F0E6]">
              <div
                className="h-full rounded-full bg-[#365B48] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, energyPct))}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#53625A]">
              <span>{daily.summary.meal_count} catatan makan hari ini</span>
              {scannedEnergy > 0 && (
                <span>
                  {scan ? "Piring terakhir" : "Makan terakhir"}:{" "}
                  <strong className="text-[#26372F]">{scannedEnergy.toLocaleString("id-ID")} kkal</strong>
                </span>
              )}
            </div>
          </div>

          {/* Concise AI Insight Callout */}
          <div className="lg:col-span-6 rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] p-4 flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#365B48] text-white mt-0.5">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#365B48]">Wawasan AI Personal</span>
                <button
                  type="button"
                  disabled={refreshingAi}
                  onClick={() => void handleRefreshAi()}
                  className="inline-flex items-center gap-1 rounded-full bg-white border border-[#B8D4C2] px-3 py-1 text-[11px] font-semibold text-[#26372F] shadow-xs hover:bg-[#E5F0E6] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshingAi ? "animate-spin" : ""}`} />
                  <span>{refreshingAi ? "..." : "Perbarui"}</span>
                </button>
              </div>
              <p className="text-xs font-semibold text-[#26372F] leading-snug">{cleanHeadline}</p>
              <p className="text-[11px] leading-relaxed text-[#53625A] line-clamp-2">
                {cleanInsight}
              </p>
            </div>
          </div>
        </div>

        {/* Priority Focus Chips (Click to Filter!) + Collapsible Full 9-Nutrient Breakdown */}
        <div className="pt-3 border-t border-[#D7E6DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-[#53625A] mr-1">Fokus pelengkap:</span>
            {gapPriorityList.length === 0 ? (
              <span className="rounded-full bg-[#E5F0E6] px-3 py-1 text-xs font-semibold text-[#365B48]">
                Target nutrisi utama hari ini sudah baik ✓
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("foods");
                    void applyFilters({ focus: "AUTO" });
                  }}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-xs active:scale-[0.98] transition-all cursor-pointer ${
                    focusFilter === "AUTO"
                      ? "bg-[#365B48] border border-transparent text-white"
                      : "bg-white border border-[#B8D4C2] text-[#26372F] hover:bg-[#E5F0E6] hover:border-transparent"
                  }`}
                >
                  Semua Prioritas
                </button>
                {gapPriorityList.slice(0, 4).map((g) => {
                  const active = focusFilter === g.code;
                  return (
                    <button
                      key={g.code}
                      type="button"
                      onClick={() => {
                        setActiveSection("foods");
                        void applyFilters({ focus: g.code });
                      }}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-xs active:scale-[0.98] transition-all cursor-pointer ${
                        active
                          ? "bg-[#365B48] border border-transparent text-white"
                          : "bg-[#FFF1D6] border border-transparent text-[#281900] hover:bg-[#F1C98B]"
                      }`}
                    >
                      {g.label} • sisa {formatNum(g.remaining, g.digits)} {g.unit}
                    </button>
                  );
                })}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowAllNutrients((v) => !v)}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-full bg-white border border-[#B8D4C2] px-3.5 py-1.5 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#E5F0E6] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer shrink-0"
          >
            <span>{showAllNutrients ? "Sembunyikan rincian" : "Lihat rincian 9 nutrisi"}</span>
            {showAllNutrients ? (
              <ChevronUp className="h-3.5 w-3.5 text-[#365B48]" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-[#365B48]" />
            )}
          </button>
        </div>

        {/* Collapsible Compact 9-Nutrient Grid (Only shown when user expands!) */}
        {showAllNutrients && (
          <div className="pt-3 border-t border-[#D7E6DC] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {[...MACRO_CODES, ...MICRO_CODES].map((code) => {
              const row = nutrientRows[code];
              const pill = getStatusPill(row.pct);
              const isSelectedFocus = focusFilter === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setActiveSection("foods");
                    void applyFilters({ focus: isSelectedFocus ? "AUTO" : code });
                  }}
                  className={`text-left rounded-2xl border p-3 transition cursor-pointer ${
                    isSelectedFocus
                      ? "border-[#365B48] bg-[#E5F0E6]/45"
                      : "border-[#D7E6DC] bg-[#F8FAF7] hover:bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[#26372F]">{row.label}</span>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${pill.cls}`}>
                      {row.pct ?? 0}%
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold text-[#365B48]">
                    {formatNum(row.intake, row.digits)}{" "}
                    <span className="font-normal text-[#53625A]">
                      / {formatNum(row.target, row.digits)} {row.unit}
                    </span>
                  </p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E5F0E6]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, row.pct ?? 0)}%`,
                        backgroundColor: pill.bar,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Main Segmented Switcher + Compact Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-[#D7E6DC] bg-white p-1 self-start shadow-xs">
          <button
            type="button"
            onClick={() => setActiveSection("foods")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeSection === "foods"
                ? "bg-[#365B48] text-white"
                : "text-[#53625A] hover:text-[#26372F]"
            }`}
          >
            Pilihan Makanan ({visibleRecommendations.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("combos")}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
              activeSection === "combos"
                ? "bg-[#365B48] text-white"
                : "text-[#53625A] hover:text-[#26372F]"
            }`}
          >
            Kombinasi Menu &amp; Sinergi
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#53625A] mr-1">
            Masukkan ke Menu:
          </span>
          {PLANNER_SLOT_OPTIONS.map((opt) => {
            const active = targetSlot === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => setTargetSlot(opt.value)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all active:scale-95 cursor-pointer ${
                  active
                    ? "bg-[#365B48] text-white shadow-xs"
                    : "bg-white border border-[#D7E6DC] text-[#26372F] hover:bg-[#E5F0E6] hover:border-transparent"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeSection === "foods" && (
        <div className="flex flex-wrap items-center gap-2">
            <select
              value={focusFilter}
              onChange={(e) => void applyFilters({ focus: e.target.value })}
              aria-label="Fokus nutrisi"
              className="rounded-full border border-[#D7E6DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#26372F]"
            >
              <option value="AUTO">Semua Fokus Nutrisi</option>
              {[...MACRO_CODES, ...MICRO_CODES].map((code) => (
                <option key={code} value={code}>
                  Fokus: {NUTRIENT_META[code]?.label || code}
                </option>
              ))}
            </select>

            <select
              value={budgetFilter}
              onChange={(e) => void applyFilters({ budget: e.target.value })}
              aria-label="Anggaran"
              className="rounded-full border border-[#D7E6DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#26372F]"
            >
              <option value="ALL">Semua Harga</option>
              <option value="10000">≤ Rp10.000</option>
              <option value="15000">≤ Rp15.000</option>
              <option value="25000">≤ Rp25.000</option>
            </select>

            <button
              type="button"
              onClick={() => setShowMoreFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold shadow-xs active:scale-[0.98] cursor-pointer transition-all ${
                showMoreFilters || prepFilter !== "ALL" || prefFilter !== "ALL" || sourceFilter !== "ALL"
                  ? "border-transparent bg-[#E5F0E6] text-[#1D3B2C]"
                  : "border-[#B8D4C2] bg-white text-[#26372F] hover:bg-[#F1F7F3] hover:border-[#365B48]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filter</span>
            </button>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-full bg-white border border-[#B8D4C2] px-3.5 py-1.5 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#E5F0E6] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
              >
                Reset
              </button>
            )}
        </div>
      )}

      {/* Expandable Extra Filters (Hidden by default to reduce clutter) */}
      {activeSection === "foods" && showMoreFilters && (
        <div className="rounded-2xl border border-[#D7E6DC] bg-white p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 shadow-xs">
          <div>
            <label className="block text-[11px] font-medium text-[#53625A] mb-1">Waktu Siap</label>
            <select
              value={prepFilter}
              onChange={(e) => void applyFilters({ prep: e.target.value })}
              className="w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-xs text-[#26372F]"
            >
              <option value="ALL">Semua Durasi</option>
              <option value="5">≤ 5 menit</option>
              <option value="15">≤ 15 menit</option>
              <option value="30">≤ 30 menit</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#53625A] mb-1">
              Preferensi &amp; Alergi
            </label>
            <select
              value={prefFilter}
              onChange={(e) => void applyFilters({ pref: e.target.value })}
              className="w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-xs text-[#26372F]"
            >
              <option value="ALL">Semua yang Sesuai</option>
              <option value="SAFE">Bebas Alergen Profil</option>
              <option value="VEG">Nabati / Vegetarian</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#53625A] mb-1">
              Sumber Makanan
            </label>
            <select
              value={sourceFilter}
              onChange={(e) => void applyFilters({ source: e.target.value })}
              className="w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-xs text-[#26372F]"
            >
              <option value="ALL">Semua Sumber</option>
              <option value="COOK">Masak sendiri</option>
              <option value="QUICK">Praktis / Kantin</option>
            </select>
          </div>
        </div>
      )}

      {/* Alternative Replacement Feedback Banner */}
      {altFeedback && (
        <div className="rounded-2xl border border-[#C3DAE9] bg-[#DCEAF4] px-4 py-3 flex items-center justify-between gap-3">
          <p className="text-xs text-[#101D24]">
            <strong>&ldquo;{altFeedback.dislikedName}&rdquo;</strong> diganti otomatis
            {altFeedback.alternatives.length > 0
              ? ` dengan alternatif setara: ${altFeedback.alternatives
                  .slice(0, 2)
                  .map((a) => a.name_id)
                  .join(", ")}.`
              : " sesuai preferensimu."}
          </p>
          <button
            type="button"
            onClick={() => setAltFeedback(null)}
            className="shrink-0 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#26372F] cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* TAB 1: Pilihan Makanan (Clean AI Photo Cards!) */}
      {activeSection === "foods" && (
        <section id="pilihan-makanan-rekomendasi" className="space-y-4">
          {filtering ? (
            <div className="rounded-[24px] border border-[#D7E6DC] bg-white p-8 text-center text-xs text-[#53625A]">
              Memuat rekomendasi makanan sesuai filter...
            </div>
          ) : displayedCards.length === 0 ? (
            <div className="rounded-[24px] border border-dashed border-[#D7E6DC] bg-white p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-[#26372F]">
                Belum ada makanan yang cocok dengan filter ini.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Reset Filter
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {displayedCards.map((item) => {
                  const foodMeta = foods.find((f) => f.id === item.food_id);
                  const kcal = foodMeta?.energy_kcal_per_100g
                    ? Math.round(
                        (foodMeta.energy_kcal_per_100g * item.suggested_grams) / 100
                      )
                    : null;
                  const isSim = plannedIdsInSlot.has(item.food_id);
                  const isSwapping = swappingFoodId === item.food_id;
                  const contribKeys = Object.keys(item.target_contributions)
                    .filter((k) => k !== "sodium_mg")
                    .slice(0, 2);
                  const photo = getFoodPhoto({
                    tkpiCode: item.tkpi_code,
                    nameId: item.name_id,
                    categoryCode: foodMeta?.category_code,
                  });

                  return (
                    <article
                      key={item.food_id}
                      className="flex flex-col justify-between rounded-[24px] border border-[#D7E6DC] bg-white overflow-hidden shadow-xs transition hover:border-[#365B48]/40"
                    >
                      <div>
                        {/* Crisp AI Food Photo */}
                        <div className="relative h-40 w-full overflow-hidden bg-[#E5F0E6]">
                          <img
                            src={photo.src}
                            alt={photo.alt}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                          />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/45 to-transparent" />
                          <span className="absolute left-3 bottom-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[11px] font-bold text-[#365B48] shadow-xs">
                            {formatIdr(item.estimated_cost_idr)}
                          </span>
                          <span className="absolute right-3 top-2.5 rounded-full bg-black/50 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-xs">
                            {item.typical_prep_minutes ?? 10} mnt
                          </span>
                        </div>

                        {/* Concise Card Body */}
                        <div className="p-4 space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            {contribKeys.map((code) => (
                              <span
                                key={code}
                                className="rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-medium text-[#26372F]"
                              >
                                +{NUTRIENT_META[code]?.label || code}
                              </span>
                            ))}
                          </div>

                          <div>
                            <h3 className="font-display text-base font-bold text-[#26372F] leading-snug">
                              {item.name_id}
                            </h3>
                            <p className="text-xs text-[#53625A] mt-0.5">
                              {Math.round(item.suggested_grams)} g
                              {kcal !== null ? ` • ~${kcal} kkal` : ""} •{" "}
                              {getSourceLabel(item.typical_prep_minutes)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Clean Action Footer */}
                      <div className="px-4 pb-4 pt-2 space-y-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void toggleSimulateFood({
                                food_id: item.food_id,
                                name: item.name_id,
                                portion_grams: item.suggested_grams,
                                cost: item.estimated_cost_idr,
                              })
                            }
                            className={`flex-1 rounded-full py-2.5 px-3 text-xs font-semibold shadow-xs active:scale-[0.98] transition-all cursor-pointer ${
                              isSim
                                ? "bg-[#365B48] text-white shadow-sm hover:bg-[#2C4B3B]"
                                : "bg-[#E5F0E6] text-[#1D3B2C] hover:bg-[#365B48] hover:text-white"
                            }`}
                          >
                            {isSim ? `Di Menu ${slotLabel} ✓` : "+ Tambah ke Rencana"}
                          </button>

                          <button
                            type="button"
                            onClick={() => setDetailFood(item)}
                            className="rounded-full bg-white border border-[#B8D4C2] px-4 py-2.5 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#F1F7F3] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
                          >
                            Detail
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isSwapping}
                          onClick={() => void handleDislikeFood(item)}
                          className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#E6B8AF] bg-[#FFF8F6] py-2 text-xs font-semibold text-[#8C2D19] shadow-xs transition-all hover:bg-[#FFEDEA] hover:border-[#BA1A1A]/60 active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                          <span>
                            {isSwapping
                              ? "Mencari alternatif lain..."
                              : "Tidak Suka • Beri Alternatif Lain"}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {visibleRecommendations.length > 6 && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => setShowAllCards((v) => !v)}
                    className="rounded-full border border-[#D7E6DC] bg-white px-5 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
                  >
                    {showAllCards
                      ? "Tampilkan lebih ringkas"
                      : `Lihat semua ${visibleRecommendations.length} rekomendasi`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* TAB 2: Kombinasi Menu & Sinergi Zat Gizi */}
      {activeSection === "combos" && (
        <div className="space-y-4">
          {mealCombos.combinations.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {mealCombos.combinations.map((combo, idx) => {
                const comboPhoto = getComboPhoto(combo.title, combo.foods);
                return (
                  <div
                    key={`${combo.title}-${idx}`}
                    className="flex flex-col justify-between gap-3 rounded-[24px] border border-[#D7E6DC] bg-white p-5 shadow-xs"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 overflow-hidden rounded-[18px] border border-[#D7E6DC] bg-[#E5F0E6]">
                        <img
                          src={comboPhoto.src}
                          alt={comboPhoto.alt}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <span className="inline-block rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[10px] font-semibold text-[#365B48]">
                          Menu Hemat • {formatIdr(combo.total_estimated_cost_idr)}
                        </span>
                        <h3 className="font-display text-base font-bold text-[#26372F]">
                          {combo.title}
                        </h3>
                        <p className="text-xs text-[#53625A]">
                          {combo.foods
                            .map((f) => `${f.name_id} (${Math.round(f.suggested_grams)}g)`)
                            .join(" + ")}
                        </p>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-[#53625A]">
                      {combo.synergy_explanation}
                    </p>
                    <button
                      type="button"
                      disabled={actionBusy === "plan"}
                      onClick={() =>
                        void handleSaveSimulatedToPlan({
                          title: combo.title,
                          items: combo.foods.map((f) => ({
                            food_id: f.food_id,
                            portion_grams: f.suggested_grams,
                          })),
                        })
                      }
                      className="self-start rounded-full bg-[#365B48] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#2B4A3A] active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
                    >
                      {actionBusy === "plan"
                        ? "Menambahkan..."
                        : `Tambahkan ke Menu ${slotLabel}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Compact Synergy & Tea Inhibitor Card */}
          <section className="rounded-[24px] border border-[#D7E6DC] bg-[#E5F0E6]/65 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-block rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#365B48]">
                  Sinergi Zat Gizi
                </span>
                <h3 className="mt-1 font-display text-base font-bold text-[#26372F]">
                  Optimalkan Penyerapan Zat Besi dengan Vitamin C
                </h3>
              </div>

              <label className="inline-flex items-center gap-2 rounded-full border border-[#D7E6DC] bg-white px-3.5 py-1.5 text-xs font-medium text-[#26372F] cursor-pointer">
                <input
                  type="checkbox"
                  checked={drinkTea}
                  onChange={(e) => setDrinkTea(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#365B48]"
                />
                <span>Saya minum teh saat makan</span>
              </label>
            </div>

            <p className="text-xs text-[#26372F] leading-relaxed">
              Menu tercatatanmu mengandung <strong>{recordedIronSources}</strong>. Memadukannya
              dengan buah kaya Vitamin C membantu penyerapan zat besi nabati lebih optimal.
            </p>

            {drinkTea && (
              <div className="rounded-2xl border border-[#F1C98B] bg-[#FFF8EC] px-4 py-2.5 text-xs text-[#281900]">
                <strong>Tips Penyerapan:</strong> Tanin dalam teh/kopi dapat menghambat penyerapan
                zat besi. Beri jeda <strong>45–60 menit</strong> setelah makan sebelum minum teh.
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {synergyPairCards.map((pair) => {
                const food = pair.food!;
                const isSelected = plannedIdsInSlot.has(food.id);
                return (
                  <div
                    key={pair.key}
                    className="flex items-center justify-between gap-2 rounded-2xl border border-[#D7E6DC] bg-white px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#26372F]">{pair.title}</p>
                      <p className="truncate text-[11px] text-[#53625A]">{pair.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void toggleSimulateFood({
                          food_id: food.id,
                          name: food.name_id,
                          portion_grams: pair.grams,
                          cost: food.estimated_price_idr_per_100g
                            ? Math.round((food.estimated_price_idr_per_100g * pair.grams) / 100)
                            : 3500,
                        })
                      }
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold shadow-xs active:scale-[0.98] transition-all cursor-pointer ${
                        isSelected
                          ? "bg-[#365B48] text-white"
                          : "bg-[#E5F0E6] text-[#1D3B2C] hover:bg-[#365B48] hover:text-white"
                      }`}
                    >
                      {isSelected ? "Di Rencana ✓" : "+ Rencana"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* 4. Smart Simulation & Next-Step Dock (Quiet when empty, rich when items chosen) */}
      <section
        className={`rounded-[24px] border p-5 transition ${
          simulatedCount > 0
            ? "border-[#C3DAE9] bg-[#DCEAF4] space-y-4"
            : "border-[#D7E6DC] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        }`}
      >
        {simulatedCount === 0 ? (
          <>
            <p className="text-xs text-[#53625A]">
              Ketuk <strong className="text-[#26372F]">+ Tambah ke Rencana</strong> pada makanan di
              atas agar langsung masuk ke{" "}
              <strong className="text-[#26372F]">Perencana Menu ({slotLabel})</strong>.
            </p>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate("planner")}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#2B4A3A] active:scale-[0.98] transition-all cursor-pointer"
              >
                <span>Buka Perencana Menu</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              {onGoToConfirm && scan && (
                <button
                  type="button"
                  onClick={onGoToConfirm}
                  className="rounded-full bg-[#365B48] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#2B4A3A] active:scale-[0.98] transition-all cursor-pointer"
                >
                  Simpan Hasil Scan
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate("jurnal")}
                className="rounded-full bg-white border border-[#B8D4C2] px-4 py-2.5 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#F1F7F3] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
              >
                Lihat Jurnal Makanan
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-bold text-[#101D24] mr-1">
                  Simulasi ({simulatedCount} item):
                </span>
                {Object.values(simulatedMap).map((it) => (
                  <span
                    key={it.food_id}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#26372F]"
                  >
                    <Check className="h-3 w-3 text-[#365B48]" />
                    {it.name} ({Math.round(it.portion_grams)}g)
                  </span>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSimulatedMap({});
                  setSimResult(null);
                }}
                className="rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#26372F] border border-[#D7E6DC] cursor-pointer"
              >
                Reset
              </button>
            </div>

            {simLoading ? (
              <p className="text-xs text-[#26372F]">Menghitung dampak nutrisi...</p>
            ) : (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {(simResult?.nutrients || [])
                  .filter((n) =>
                    ["iron_mg", "vitamin_c_mg", "calcium_mg", "protein_g", "fiber_g", "energy_kcal"].includes(
                      n.nutrient_code
                    )
                  )
                  .slice(0, 4)
                  .map((n) => {
                    const meta = NUTRIENT_META[n.nutrient_code];
                    const digits = meta?.digits ?? 0;
                    return (
                      <div
                        key={n.nutrient_code}
                        className="rounded-2xl border border-[#D7E6DC] bg-white p-3"
                      >
                        <p className="text-[11px] text-[#53625A]">
                          {meta?.label || n.nutrient_code}
                        </p>
                        <p className="mt-0.5 font-display text-sm font-bold text-[#26372F]">
                          {formatNum(n.previous_intake, digits)} →{" "}
                          <span className="text-[#365B48]">
                            {formatNum(n.projected_intake, digits)} {n.unit}
                          </span>
                        </p>
                      </div>
                    );
                  })}
              </div>
            )}

            {simResult?.synergy_notes && simResult.synergy_notes.length > 0 && (
              <p className="text-xs text-[#26372F]">
                <Info className="inline h-3.5 w-3.5 mr-1 text-[#365B48]" />
                {simResult.synergy_notes[0]}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={actionBusy === "plan"}
                onClick={() => onNavigate("planner")}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#2B4A3A] active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
              >
                <span>Buka Perencana Menu ({slotLabel})</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={actionBusy === "shopping"}
                onClick={() => void handleAddSimulatedToShopping()}
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#B8D4C2] px-4 py-2.5 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#F1F7F3] hover:border-[#365B48] active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-[#365B48]" />
                Buat Daftar Belanja
              </button>
              {onGoToConfirm && scan && (
                <button
                  type="button"
                  onClick={onGoToConfirm}
                  className="rounded-full border border-[#365B48] bg-white px-4 py-2.5 text-xs font-semibold text-[#365B48] shadow-xs hover:bg-[#E5F0E6] active:scale-[0.98] transition-all cursor-pointer"
                >
                  Simpan Hasil Scan
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate("jurnal")}
                className="rounded-full border border-[#B8D4C2] bg-white px-4 py-2.5 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#F1F7F3] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
              >
                Lihat Jurnal
              </button>
            </div>
          </>
        )}
      </section>

      {/* Food Detail Modal */}
      {detailFood &&
        (() => {
          const detailMeta = foods.find((f) => f.id === detailFood.food_id);
          const detailPhoto = getFoodPhoto({
            tkpiCode: detailFood.tkpi_code,
            nameId: detailFood.name_id,
            categoryCode: detailMeta?.category_code,
          });
          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
              <div className="w-full max-w-md rounded-[24px] border border-[#D7E6DC] bg-white p-6 shadow-xl space-y-4">
                <div className="relative h-44 w-full overflow-hidden rounded-[18px] border border-[#D7E6DC] bg-[#E5F0E6]">
                  <img
                    src={detailPhoto.src}
                    alt={detailPhoto.alt}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setDetailFood(null)}
                    aria-label="Tutup detail"
                    className="absolute right-2.5 top-2.5 rounded-full bg-white/95 p-1.5 text-[#26372F] shadow-xs hover:bg-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <span className="absolute left-2.5 bottom-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-[#365B48] shadow-xs">
                    {detailFood.tkpi_code} • TKPI 2020
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-lg font-bold text-[#26372F]">
                    {detailFood.name_id}
                  </h3>
                  <p className="text-xs text-[#53625A]">
                    Saran porsi: {Math.round(detailFood.suggested_grams)} g •{" "}
                    {formatIdr(detailFood.estimated_cost_idr)} •{" "}
                    {detailFood.typical_prep_minutes ?? 10} menit
                  </p>
                </div>

                <div className="space-y-2 rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] p-4">
                  <p className="text-xs font-semibold text-[#26372F]">
                    Kontribusi Target Nutrisi Utama
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(detailFood.target_contributions)
                      .filter(([code]) => code !== "sodium_mg")
                      .map(([code, val]) => (
                        <div
                          key={code}
                          className="rounded-xl bg-white border border-[#D7E6DC] px-3 py-2"
                        >
                          <p className="text-[11px] text-[#53625A]">
                            {NUTRIENT_META[code]?.label || code}
                          </p>
                          <p className="font-display text-sm font-bold text-[#365B48]">
                            +{val} {NUTRIENT_META[code]?.unit || ""}
                          </p>
                        </div>
                      ))}
                  </div>
                </div>

                {detailFood.synergy_notes.length > 0 && (
                  <p className="text-xs leading-relaxed text-[#53625A]">
                    {detailFood.synergy_notes[0]}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    disabled={swappingFoodId === detailFood.food_id}
                    onClick={() => void handleDislikeFood(detailFood)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#D7E6DC] px-3.5 py-2 text-xs font-semibold text-[#53625A] hover:bg-[#F8FAF7] cursor-pointer"
                  >
                    <ThumbsDown className="h-3.5 w-3.5" />
                    Tidak Suka • Ganti
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void toggleSimulateFood({
                        food_id: detailFood.food_id,
                        name: detailFood.name_id,
                        portion_grams: detailFood.suggested_grams,
                        cost: detailFood.estimated_cost_idr,
                      });
                      setDetailFood(null);
                    }}
                    className="rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2B4A3A] cursor-pointer"
                  >
                    {plannedIdsInSlot.has(detailFood.food_id)
                      ? `Hapus dari Menu ${slotLabel}`
                      : `+ Tambah ke Menu ${slotLabel}`}
                  </button>
                  </div>
                </div>
              </div>
            );
          })()}

      {/* Floating Shortcut Bar to Perencana Menu when items are in the chosen slot */}
      {plannedIdsInSlot.size > 0 && !detailFood && (
        <div className="fixed bottom-[78px] lg:bottom-6 inset-x-3 lg:inset-x-auto lg:right-8 z-30 flex items-center justify-between gap-3 rounded-full bg-[#26372F] px-4 py-2.5 text-white shadow-[0_12px_32px_rgba(38,55,47,0.28)]">
          <span className="flex items-center gap-2 text-xs font-semibold pl-1">
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-[#365B48] px-1.5 text-[11px] font-bold">
              {plannedIdsInSlot.size}
            </span>
            <span>bahan di Menu {slotLabel}</span>
          </span>
          <button
            type="button"
            onClick={() => onNavigate("planner")}
            className="inline-flex items-center gap-1 rounded-full bg-[#E5F0E6] px-4 py-1.5 text-xs font-bold text-[#1D3B2C] hover:bg-white active:scale-95 transition cursor-pointer"
          >
            <span>Buka Perencana Menu</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
