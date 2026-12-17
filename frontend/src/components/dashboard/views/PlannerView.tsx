"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  ShoppingBag,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  AKGTargetResponse,
  FoodCategoryItem,
  FoodRecommendationsResponse,
  FoodSummary,
  MealPlanResponse,
  MealRecommendationsResponse,
  NutrientGapsResponse,
  NutritionAiInsightResponse,
  PlannerMealType,
  PlannerSlotSyncPayload,
  ProfileResponse,
  ShoppingListResponse,
  SimulationResponse,
} from "@/lib/types";

interface ComposedMenuItem {
  food: FoodSummary;
  portionGrams: number;
}

type LibraryFilterKey = "all" | "vegetables" | "protein" | "fruits" | "carbs";

interface PlannerViewProps {
  profile: ProfileResponse;
  akg: AKGTargetResponse;
  gaps: NutrientGapsResponse;
  recommendations: FoodRecommendationsResponse;
  mealCombos: MealRecommendationsResponse;
  aiInsight: NutritionAiInsightResponse;
  foods: FoodSummary[];
  categories: FoodCategoryItem[];
  mealPlans: MealPlanResponse[];
  selectedDate?: string;
  onDateChange?: (newDate: string) => void;
  activeSlot?: PlannerMealType;
  onSlotChange?: (slot: PlannerMealType) => void;
  initialBanner?: string | null;
  onClearInitialBanner?: () => void;
  onSyncPlannerSlot?: (payload: PlannerSlotSyncPayload) => Promise<MealPlanResponse>;
  onSearchFoods: (query: string, categoryCode?: string) => Promise<void>;
  onSimulateMenu: (
    items: Array<{ food_id: string; portion_grams: number }>
  ) => Promise<SimulationResponse>;
  onSaveComposedPlan: (payload: {
    title: string;
    meal_type: PlannerMealType;
    daily_budget: number;
    items: Array<{ food_id: string; portion_grams: number }>;
  }) => Promise<MealPlanResponse>;
  onCreateShoppingList: (planId: string) => Promise<ShoppingListResponse>;
  onSurpriseMenu: () => Promise<{
    mealCombos: MealRecommendationsResponse;
    aiInsight: NutritionAiInsightResponse;
  }>;
  onBackHome?: () => void;
}

const MEAL_SLOTS: Array<{ value: PlannerMealType; label: string; titleLabel: string; akgShare: number }> = [
  { value: "breakfast", label: "Pagi", titleLabel: "Pagi", akgShare: 0.25 },
  { value: "lunch", label: "Siang", titleLabel: "Siang", akgShare: 0.35 },
  { value: "dinner", label: "Malam", titleLabel: "Malam", akgShare: 0.3 },
  { value: "snack", label: "Camilan", titleLabel: "Camilan", akgShare: 0.15 },
];

const LIBRARY_PILLS: Array<{ key: LibraryFilterKey; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "vegetables", label: "Sayuran" },
  { key: "protein", label: "Protein" },
  { key: "fruits", label: "Buah" },
  { key: "carbs", label: "Karbohidrat" },
];

function matchesLibraryFilter(food: FoodSummary, filterKey: LibraryFilterKey): boolean {
  if (filterKey === "all") return true;
  if (filterKey === "vegetables") return food.category_code === "vegetables";
  if (filterKey === "fruits") return food.category_code === "fruits";
  if (filterKey === "carbs") return food.category_code === "cereals";
  return ["legumes", "meats_poultry", "fish_seafood", "eggs_dairy"].includes(food.category_code);
}

function formatRupiah(amount: number): string {
  return `Rp${Math.round(amount).toLocaleString("id-ID")}`;
}

function getLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function formatShortIndonesianDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function findPlanForDate(
  mealPlans: MealPlanResponse[],
  targetDate?: string
): MealPlanResponse | null {
  if (!targetDate) return mealPlans[0] || null;
  const exact = mealPlans.find(
    (p) => p.start_date === targetDate && p.end_date === targetDate
  );
  if (exact) return exact;
  return (
    mealPlans.find((p) => p.start_date <= targetDate && p.end_date >= targetDate) || null
  );
}

function buildFallbackFood(it: {
  food_id: string;
  food_name_id: string;
  portion_grams: number;
  estimated_cost_idr: number | null;
}): FoodSummary {
  const per100 =
    it.estimated_cost_idr != null && it.portion_grams > 0
      ? Math.round((it.estimated_cost_idr / it.portion_grams) * 100)
      : 3000;
  return {
    id: it.food_id,
    tkpi_code: "TKPI",
    name_id: it.food_name_id || "Bahan Menu",
    name_en: null,
    category_code: "mixed_dishes",
    category_name_id: "Menu",
    dataset_version_code: "TKPI-2020",
    allergen_tags: [],
    dietary_tags: [],
    ingredient_data_complete: true,
    estimated_price_idr_per_100g: per100,
    typical_prep_minutes: 10,
  };
}

function buildInitialSlotMap(
  mealPlans: MealPlanResponse[],
  foods: FoodSummary[],
  selectedDate?: string
): Record<PlannerMealType, ComposedMenuItem[]> {
  const map: Record<PlannerMealType, ComposedMenuItem[]> = {
    breakfast: [],
    lunch: [],
    dinner: [],
    snack: [],
  };
  const validSlots: PlannerMealType[] = ["breakfast", "lunch", "dinner", "snack"];
  const foodById = new Map(foods.map((f) => [f.id, f]));

  let sourcePlans: MealPlanResponse[];
  if (selectedDate) {
    const exact = mealPlans.filter(
      (p) => p.start_date === selectedDate && p.end_date === selectedDate
    );
    const covering = mealPlans.filter(
      (p) =>
        !(p.start_date === selectedDate && p.end_date === selectedDate) &&
        p.start_date <= selectedDate &&
        p.end_date >= selectedDate
    );
    sourcePlans = [...exact, ...covering];
  } else {
    sourcePlans = mealPlans;
  }

  // Hydrate each slot independently from the newest saved plan covering selectedDate
  for (const plan of sourcePlans) {
    for (const pm of plan.planned_meals || []) {
      if (selectedDate && pm.plan_date && pm.plan_date !== selectedDate) continue;
      const slot = pm.meal_type as PlannerMealType;
      if (!validSlots.includes(slot) || map[slot].length > 0) continue;
      const seen = new Map<string, ComposedMenuItem>();
      for (const it of pm.items || []) {
        const matched = foodById.get(it.food_id) || buildFallbackFood(it);
        seen.set(it.food_id, {
          food: matched,
          portionGrams: Math.max(10, Math.round(it.portion_grams || 100)),
        });
      }
      if (seen.size > 0) {
        map[slot] = Array.from(seen.values());
      }
    }
  }
  return map;
}

function slotSignature(items: ComposedMenuItem[]): string {
  return items.map((it) => `${it.food.id}:${Math.round(it.portionGrams)}`).join("|");
}

export function PlannerView({
  profile,
  akg,
  gaps,
  mealCombos,
  aiInsight,
  foods,
  mealPlans,
  selectedDate,
  onDateChange,
  activeSlot: controlledSlot,
  onSlotChange,
  initialBanner,
  onClearInitialBanner,
  onSyncPlannerSlot,
  onSearchFoods,
  onSimulateMenu,
  onSaveComposedPlan,
  onCreateShoppingList,
  onSurpriseMenu,
  onBackHome,
}: PlannerViewProps) {
  const [mealType, setMealTypeState] = useState<PlannerMealType>(controlledSlot || "breakfast");
  const setMealType = (next: PlannerMealType) => {
    setMealTypeState(next);
    if (onSlotChange) onSlotChange(next);
  };
  useEffect(() => {
    if (controlledSlot) setMealTypeState(controlledSlot);
  }, [controlledSlot]);

  const [internalDate, setInternalDate] = useState<string>(
    () => selectedDate || getLocalIsoDate()
  );
  const activeDate = selectedDate || internalDate;
  const activeDateRef = useRef(activeDate);
  activeDateRef.current = activeDate;
  const prevActiveDateRef = useRef(activeDate);
  const todayIso = getLocalIsoDate();
  const isToday = activeDate === todayIso;
  const activeDateLabel = useMemo(() => formatShortIndonesianDate(activeDate), [activeDate]);

  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilterKey>("all");
  const [itemsBySlot, setItemsBySlot] = useState<Record<PlannerMealType, ComposedMenuItem[]>>(() =>
    buildInitialSlotMap(mealPlans, foods, activeDate)
  );
  const itemsBySlotRef = useRef(itemsBySlot);
  itemsBySlotRef.current = itemsBySlot;
  const autoSaveTimerRef = useRef<number | null>(null);
  const lastSyncedSigRef = useRef<Record<PlannerMealType, string>>({
    breakfast: slotSignature(itemsBySlot.breakfast),
    lunch: slotSignature(itemsBySlot.lunch),
    dinner: slotSignature(itemsBySlot.dinner),
    snack: slotSignature(itemsBySlot.snack),
  });
  const dirtySlotsRef = useRef<Set<PlannerMealType>>(new Set());
  const composerRef = useRef<HTMLDivElement | null>(null);

  const composedItems = itemsBySlot[mealType];
  const setComposedItems = (
    updater: ComposedMenuItem[] | ((prev: ComposedMenuItem[]) => ComposedMenuItem[])
  ) => {
    dirtySlotsRef.current.add(mealType);
    setItemsBySlot((prevMap) => {
      const current = prevMap[mealType];
      const next = typeof updater === "function" ? updater(current) : updater;
      return { ...prevMap, [mealType]: next };
    });
  };
  const [portionBudget, setPortionBudget] = useState<number>(() => {
    const daily = profile.active_budget?.daily_budget ?? 25000;
    return Math.min(50000, Math.max(5000, Math.round(daily / 2 / 500) * 500 || 15000));
  });

  const [replacingFoodId, setReplacingFoodId] = useState<string | null>(null);
  const [simResult, setSimResult] = useState<SimulationResponse | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  const [surpriseIdx, setSurpriseIdx] = useState(0);
  const [surprising, setSurprising] = useState(false);
  const [aiBanner, setAiBanner] = useState<string | null>(null);

  const [lastSavedPlan, setLastSavedPlan] = useState<MealPlanResponse | null>(() =>
    findPlanForDate(mealPlans, activeDate)
  );
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(initialBanner || null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (initialBanner) {
      setSaveSuccessMsg(initialBanner);
      if (onClearInitialBanner) onClearInitialBanner();
    }
  }, [initialBanner, onClearInitialBanner]);

  const [shoppingLoading, setShoppingLoading] = useState(false);
  const [shoppingList, setShoppingList] = useState<ShoppingListResponse | null>(null);
  const [checkedShoppingIds, setCheckedShoppingIds] = useState<Record<string, boolean>>({});
  const [mobileLibraryOpen, setMobileLibraryOpen] = useState(false);

  const onSyncRef = useRef(onSyncPlannerSlot);
  onSyncRef.current = onSyncPlannerSlot;
  const onSaveRef = useRef(onSaveComposedPlan);
  onSaveRef.current = onSaveComposedPlan;
  const portionBudgetRef = useRef(portionBudget);
  portionBudgetRef.current = portionBudget;

  async function flushSlotsForDate(
    targetDate: string,
    snapshotBySlot: Record<PlannerMealType, ComposedMenuItem[]>,
    slotsToFlush: PlannerMealType[],
    baselineSigs: Record<PlannerMealType, string>
  ) {
    if (slotsToFlush.length === 0) return;
    if (activeDateRef.current === targetDate) {
      setAutoSaveStatus("saving");
      setErrorMsg(null);
    }
    try {
      for (const slot of slotsToFlush) {
        const slotItems = snapshotBySlot[slot];
        const sig = slotSignature(slotItems);
        if (sig === baselineSigs[slot]) {
          if (activeDateRef.current === targetDate) {
            dirtySlotsRef.current.delete(slot);
          }
          continue;
        }
        const payloadItems = slotItems.map((it) => ({
          food_id: it.food.id,
          portion_grams: it.portionGrams,
        }));
        let saved: MealPlanResponse;
        if (onSyncRef.current) {
          saved = await onSyncRef.current({
            plan_date: targetDate,
            meal_type: slot,
            daily_budget: portionBudgetRef.current * 2,
            items: payloadItems,
            mode: "replace",
          });
        } else {
          saved = await onSaveRef.current({
            title: `Rencana Menu ${targetDate}`.trim(),
            meal_type: slot,
            daily_budget: portionBudgetRef.current * 2,
            items: payloadItems,
          });
        }
        if (activeDateRef.current === targetDate) {
          setLastSavedPlan(saved);
          if (slotSignature(itemsBySlotRef.current[slot]) === sig) {
            lastSyncedSigRef.current[slot] = sig;
            dirtySlotsRef.current.delete(slot);
          }
        }
      }
      if (activeDateRef.current === targetDate) {
        setAutoSaveStatus("saved");
      }
    } catch {
      if (activeDateRef.current === targetDate) {
        setAutoSaveStatus("idle");
        setErrorMsg("Perubahan belum tersimpan. Coba lagi sebentar.");
      } else {
        setErrorMsg(
          `Perubahan pada ${formatShortIndonesianDate(targetDate)} belum tersimpan. Coba cek kembali.`
        );
      }
    }
  }

  function handleSelectDate(nextDate: string) {
    if (!nextDate || !/^\d{4}-\d{2}-\d{2}$/.test(nextDate) || nextDate === activeDate) return;
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    const prevDate = activeDate;
    const pendingDirty = Array.from(dirtySlotsRef.current);
    const snapshot = itemsBySlotRef.current;
    const prevSigs = { ...lastSyncedSigRef.current };
    dirtySlotsRef.current.clear();

    if (pendingDirty.length > 0) {
      void flushSlotsForDate(prevDate, snapshot, pendingDirty, prevSigs);
    }

    prevActiveDateRef.current = nextDate;
    activeDateRef.current = nextDate;
    setInternalDate(nextDate);
    if (onDateChange) onDateChange(nextDate);

    const fromPlans = buildInitialSlotMap(mealPlans, foods, nextDate);
    lastSyncedSigRef.current = {
      breakfast: slotSignature(fromPlans.breakfast),
      lunch: slotSignature(fromPlans.lunch),
      dinner: slotSignature(fromPlans.dinner),
      snack: slotSignature(fromPlans.snack),
    };
    setItemsBySlot(fromPlans);
    setLastSavedPlan(findPlanForDate(mealPlans, nextDate));
    setReplacingFoodId(null);
    setAutoSaveStatus("idle");
    setSaveSuccessMsg(null);
    setErrorMsg(null);
    setShoppingList(null);
  }

  // Sync non-dirty slots whenever external mealPlans update (e.g. added from Rekomendasi) or activeDate changes externally
  useEffect(() => {
    const dateChanged = prevActiveDateRef.current !== activeDate;
    const fromPlans = buildInitialSlotMap(mealPlans, foods, activeDate);
    setLastSavedPlan(findPlanForDate(mealPlans, activeDate));

    if (dateChanged) {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      prevActiveDateRef.current = activeDate;
      dirtySlotsRef.current.clear();
      lastSyncedSigRef.current = {
        breakfast: slotSignature(fromPlans.breakfast),
        lunch: slotSignature(fromPlans.lunch),
        dinner: slotSignature(fromPlans.dinner),
        snack: slotSignature(fromPlans.snack),
      };
      setItemsBySlot(fromPlans);
      setReplacingFoodId(null);
      setAutoSaveStatus("idle");
      setShoppingList(null);
      return;
    }

    setItemsBySlot((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const slot of ["breakfast", "lunch", "dinner", "snack"] as PlannerMealType[]) {
        if (dirtySlotsRef.current.has(slot)) continue;
        const incomingSig = slotSignature(fromPlans[slot]);
        const currentSig = slotSignature(prev[slot]);
        if (incomingSig !== lastSyncedSigRef.current[slot] && incomingSig !== currentSig) {
          next[slot] = fromPlans[slot];
          lastSyncedSigRef.current[slot] = incomingSig;
          changed = true;
        } else if (incomingSig === currentSig) {
          // Upgrade fallback food objects with full catalog nutrition when foods list loads
          lastSyncedSigRef.current[slot] = incomingSig;
          if (fromPlans[slot].some((it, i) => it.food !== prev[slot][i]?.food)) {
            next[slot] = fromPlans[slot];
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [foods, mealPlans, activeDate]);

  // Auto-save dirty slot changes directly to the user's daily meal plan
  const allSlotsSig = useMemo(
    () =>
      `${slotSignature(itemsBySlot.breakfast)}##${slotSignature(itemsBySlot.lunch)}##${slotSignature(itemsBySlot.dinner)}##${slotSignature(itemsBySlot.snack)}`,
    [itemsBySlot]
  );

  useEffect(() => {
    const dirty = Array.from(dirtySlotsRef.current);
    if (dirty.length === 0) return;

    const saveDate = activeDateRef.current;
    const timer = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      if (activeDateRef.current !== saveDate) return;
      void flushSlotsForDate(
        saveDate,
        itemsBySlotRef.current,
        Array.from(dirtySlotsRef.current),
        { ...lastSyncedSigRef.current }
      );
    }, 550);
    autoSaveTimerRef.current = timer;

    return () => {
      if (autoSaveTimerRef.current === timer) {
        autoSaveTimerRef.current = null;
      }
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allSlotsSig]);

  const onSimulateMenuRef = useRef(onSimulateMenu);
  onSimulateMenuRef.current = onSimulateMenu;

  const composedSignature = useMemo(
    () => `${mealType}|${composedItems.map((it) => `${it.food.id}:${it.portionGrams}`).join("|")}`,
    [mealType, composedItems]
  );

  // Run deterministic backend simulation whenever composedItems change
  useEffect(() => {
    let active = true;
    const payload = composedItems.map((it) => ({
      food_id: it.food.id,
      portion_grams: it.portionGrams,
    }));
    const timer = window.setTimeout(async () => {
      if (payload.length === 0) {
        if (active) setSimResult({ nutrients: [], synergy_notes: [] });
        return;
      }
      if (active) setSimLoading(true);
      try {
        const res = await onSimulateMenuRef.current(payload);
        if (active) setSimResult(res);
      } catch {
        // Keep local estimates if simulation request fails transiently
      } finally {
        if (active) setSimLoading(false);
      }
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [composedSignature]);

  const userAllergens = useMemo(
    () => new Set(profile.allergies.map((a) => a.allergen_code.toLowerCase())),
    [profile.allergies]
  );

  const allergySummary = useMemo(() => {
    if (profile.allergies.length === 0) return "Bebas Alergen Aman";
    return `Bebas ${profile.allergies.map((a) => a.allergen_name).join(", ")}`;
  }, [profile.allergies]);

  const filteredLibraryFoods = useMemo(() => {
    const lower = libraryQuery.trim().toLowerCase();
    return foods.filter((f) => {
      if (!matchesLibraryFilter(f, libraryFilter)) return false;
      const safeAllergy = !f.allergen_tags.some((tag) => userAllergens.has(tag.toLowerCase()));
      if (!safeAllergy) return false;
      if (!lower) return true;
      return (
        f.name_id.toLowerCase().includes(lower) ||
        f.category_name_id.toLowerCase().includes(lower)
      );
    });
  }, [foods, libraryFilter, libraryQuery, userAllergens]);

  const activeSlot = MEAL_SLOTS.find((s) => s.value === mealType) || MEAL_SLOTS[1];

  // Local fallback summary + deterministic cost calculation
  const localSummary = useMemo(() => {
    let kcal = 0;
    let protein = 0;
    let carbs = 0;
    let fat = 0;
    let fiber = 0;
    let cost = 0;
    for (const item of composedItems) {
      const ratio = item.portionGrams / 100;
      kcal += (item.food.energy_kcal_per_100g ?? 0) * ratio;
      protein += (item.food.protein_g_per_100g ?? 0) * ratio;
      carbs += (item.food.carbs_g_per_100g ?? 0) * ratio;
      fat += (item.food.fat_g_per_100g ?? 0) * ratio;
      fiber += (item.food.fiber_g_per_100g ?? 0) * ratio;
      cost += (item.food.estimated_price_idr_per_100g ?? 3000) * ratio;
    }
    return {
      kcal: Math.round(kcal),
      protein: Number(protein.toFixed(1)),
      carbs: Number(carbs.toFixed(1)),
      fat: Number(fat.toFixed(1)),
      fiber: Number(fiber.toFixed(1)),
      cost: Math.round(cost),
    };
  }, [composedItems]);

  const nutrientLookup = useMemo(() => {
    const map: Record<string, { added: number; target: number }> = {};
    for (const row of simResult?.nutrients || []) {
      const dailyTarget = row.daily_target ?? akg.targets_json[row.nutrient_code] ?? 0;
      map[row.nutrient_code] = {
        added: row.added_amount ?? 0,
        target: Math.max(1, Math.round(dailyTarget * activeSlot.akgShare * 10) / 10),
      };
    }
    return map;
  }, [simResult, akg.targets_json, activeSlot.akgShare]);

  const displayEnergy = Math.round(nutrientLookup.energy_kcal?.added ?? localSummary.kcal);
  const targetEnergy = Math.max(
    1,
    Math.round((akg.targets_json.energy_kcal ?? 2350) * activeSlot.akgShare)
  );
  const displayCarbs = Number((nutrientLookup.carbs_g?.added ?? localSummary.carbs).toFixed(1));
  const targetCarbs = Math.max(
    1,
    Math.round((akg.targets_json.carbs_g ?? 340) * activeSlot.akgShare)
  );
  const displayProtein = Number(
    (nutrientLookup.protein_g?.added ?? localSummary.protein).toFixed(1)
  );
  const targetProtein = Math.max(
    1,
    Math.round((akg.targets_json.protein_g ?? 65) * activeSlot.akgShare)
  );
  const displayFat = Number((nutrientLookup.fat_g?.added ?? localSummary.fat).toFixed(1));
  const targetFat = Math.max(
    1,
    Math.round((akg.targets_json.fat_g ?? 65) * activeSlot.akgShare)
  );
  const displayFiber = Number((nutrientLookup.fiber_g?.added ?? localSummary.fiber).toFixed(1));
  const targetFiber = Math.max(
    1,
    Number(((akg.targets_json.fiber_g ?? 32) * activeSlot.akgShare).toFixed(1))
  );
  const displayVitC = Math.round(nutrientLookup.vitamin_c_mg?.added ?? 0);

  const hasVitCSource = useMemo(
    () =>
      composedItems.some((it) => {
        const lower = it.food.name_id.toLowerCase();
        return (
          lower.includes("jeruk") ||
          lower.includes("jambu") ||
          lower.includes("pepaya") ||
          lower.includes("tomat")
        );
      }) || displayVitC >= 15,
    [composedItems, displayVitC]
  );

  const vitCFood = useMemo(
    () =>
      foods.find((f) => f.name_id.toLowerCase().includes("jeruk")) ||
      foods.find((f) => f.category_code === "fruits"),
    [foods]
  );

  const composedTitle = useMemo(() => {
    if (composedItems.length === 0) return "Belum ada bahan";
    const names = composedItems.slice(0, 3).map((it) => it.food.name_id.split(" ")[0]);
    if (names.length === 1) return composedItems[0].food.name_id;
    if (names.length === 2) return `${names[0]} & ${names[1]}`;
    return `${names[0]}, ${names[1]} & ${names[2]}`;
  }, [composedItems]);

  function handleAddIngredient(food: FoodSummary, defaultGrams = 100) {
    setSaveSuccessMsg(null);
    setComposedItems((prev) => {
      const idx = prev.findIndex((p) => p.food.id === food.id);
      if (idx >= 0) {
        return prev.map((p, i) =>
          i === idx ? { ...p, portionGrams: Math.min(1000, p.portionGrams + 50) } : p
        );
      }
      const grams =
        food.serving_units?.[0]?.grams_per_unit && food.serving_units[0].grams_per_unit >= 30
          ? Math.round(food.serving_units[0].grams_per_unit)
          : defaultGrams;
      return [...prev, { food, portionGrams: grams }];
    });
  }

  function handleAdjustGrams(foodId: string, delta: number) {
    setSaveSuccessMsg(null);
    setComposedItems((prev) =>
      prev
        .map((item) =>
          item.food.id === foodId
            ? { ...item, portionGrams: Math.min(1500, item.portionGrams + delta) }
            : item
        )
        .filter((item) => item.portionGrams > 0)
    );
  }

  function handleRemoveIngredient(foodId: string) {
    setSaveSuccessMsg(null);
    setComposedItems((prev) => prev.filter((item) => item.food.id !== foodId));
  }

  function handleReplaceIngredient(oldFoodId: string, newFood: FoodSummary) {
    setSaveSuccessMsg(null);
    setComposedItems((prev) =>
      prev.map((item) =>
        item.food.id === oldFoodId
          ? { food: newFood, portionGrams: item.portionGrams }
          : item
      )
    );
    setReplacingFoodId(null);
  }

  async function handleAddOrangeSynergy() {
    if (!vitCFood) return;
    handleAddIngredient(vitCFood, 110);
    setAiBanner(
      `${vitCFood.name_id} ditambahkan untuk mengoptimalkan penyerapan zat besi non-heme.`
    );
  }

  function handleLibrarySearchChange(nextQ: string) {
    setLibraryQuery(nextQ);
  }

  async function handleSurpriseClick() {
    setSurprising(true);
    setErrorMsg(null);
    setSaveSuccessMsg(null);
    try {
      const fresh = await onSurpriseMenu();
      const combos = fresh.mealCombos?.combinations || mealCombos.combinations;
      const nextItems: ComposedMenuItem[] = [];

      if (combos.length > 0) {
        const pickedCombo = combos[surpriseIdx % combos.length];
        for (const cf of pickedCombo.foods) {
          const catalogFood = foods.find((f) => f.id === cf.food_id);
          if (catalogFood) {
            nextItems.push({
              food: catalogFood,
              portionGrams: Math.round(cf.suggested_grams || 100),
            });
          }
        }
        // Always include a healthy staple if combo only returned side dishes
        const hasCarb = nextItems.some((i) => i.food.category_code === "cereals");
        if (!hasCarb) {
          const staple = foods.find((f) => f.category_code === "cereals");
          if (staple) nextItems.unshift({ food: staple, portionGrams: 150 });
        }
        setAiBanner(
          fresh.aiInsight?.headline ||
            pickedCombo.synergy_explanation ||
            "Kombinasi disusun AI sesuai defisit nutrisi & anggaranmu."
        );
      }

      if (nextItems.length === 0) {
        const carbs = foods.filter((f) => f.category_code === "cereals");
        const proteins = foods.filter((f) =>
          ["legumes", "meats_poultry", "fish_seafood", "eggs_dairy"].includes(f.category_code)
        );
        const veggies = foods.filter((f) => f.category_code === "vegetables");
        const c = carbs[surpriseIdx % Math.max(1, carbs.length)];
        const p = proteins[(surpriseIdx + 1) % Math.max(1, proteins.length)];
        const v = veggies[surpriseIdx % Math.max(1, veggies.length)];
        if (c) nextItems.push({ food: c, portionGrams: 150 });
        if (p) nextItems.push({ food: p, portionGrams: 100 });
        if (v) nextItems.push({ food: v, portionGrams: 120 });
        setAiBanner("Menu acak ramah anggaran sesuai preferensi TKPI 2020.");
      }

      if (nextItems.length > 0) {
        setComposedItems(nextItems);
      }
      setSurpriseIdx((idx) => idx + 1);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal meminta rekomendasi menu dari AI."
      );
    } finally {
      setSurprising(false);
    }
  }

  async function persistCurrentComposedPlan(): Promise<MealPlanResponse> {
    const saveDate = activeDate;
    const slotToSave = mealType;
    const itemsSnapshot = composedItems;
    const payloadItems = itemsSnapshot.map((it) => ({
      food_id: it.food.id,
      portion_grams: it.portionGrams,
    }));
    const saved = onSyncPlannerSlot
      ? await onSyncPlannerSlot({
          plan_date: saveDate,
          meal_type: slotToSave,
          daily_budget: portionBudget * 2,
          items: payloadItems,
          mode: "replace",
        })
      : await onSaveComposedPlan({
          title: `Rencana Menu ${saveDate}`.trim(),
          meal_type: slotToSave,
          daily_budget: portionBudget * 2,
          items: payloadItems,
        });
    if (activeDateRef.current === saveDate) {
      const sig = slotSignature(itemsSnapshot);
      lastSyncedSigRef.current[slotToSave] = sig;
      if (slotSignature(itemsBySlotRef.current[slotToSave]) === sig) {
        dirtySlotsRef.current.delete(slotToSave);
      }
      setLastSavedPlan(saved);
      setAutoSaveStatus("saved");
    }
    return saved;
  }

  async function handleOpenShoppingList() {
    if (composedItems.length === 0 && !lastSavedPlan) {
      setErrorMsg("Tambahkan bahan terlebih dahulu untuk membuat daftar belanja.");
      return;
    }
    setShoppingLoading(true);
    setErrorMsg(null);
    try {
      const planToUse =
        composedItems.length > 0
          ? await persistCurrentComposedPlan()
          : (lastSavedPlan as MealPlanResponse);
      const list = await onCreateShoppingList(planToUse.id);
      setShoppingList(list);
      setCheckedShoppingIds({});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal membuat daftar belanja.");
    } finally {
      setShoppingLoading(false);
    }
  }

  const nutrientBars = [
    {
      code: "energy_kcal",
      label: "Energi",
      value: displayEnergy,
      target: targetEnergy,
      unit: "kkal",
      barColor: "#365B48",
    },
    {
      code: "carbs_g",
      label: "Karbohidrat",
      value: displayCarbs,
      target: targetCarbs,
      unit: "g",
      barColor: "#789B82",
    },
    {
      code: "protein_g",
      label: "Protein",
      value: displayProtein,
      target: targetProtein,
      unit: "g",
      barColor: "#365B48",
    },
    {
      code: "fat_g",
      label: "Lemak",
      value: displayFat,
      target: targetFat,
      unit: "g",
      barColor: "#7E5700",
    },
    {
      code: "fiber_g",
      label: "Serat",
      value: displayFiber,
      target: targetFiber,
      unit: "g",
      barColor: "#4F7D63",
    },
  ];

  const synergyHeadline = hasVitCSource
    ? "Kombinasi hebat! Penyerapan zat besi lebih optimal."
    : "Kombinasi hebat! Mari optimalkan penyerapan zat besimu.";
  const synergyBody =
    gaps.synergy_opportunities[0]?.explanation_id ||
    "Bayam & tempe mengandung zat besi non-heme. Menambahkan sumber Vitamin C (Jeruk) membantu tubuh menyerap zat besi lebih optimal. Hindari minum teh manis tepat saat makan karena tanin dapat menghambat penyerapan.";

  const withinBudget = localSummary.cost <= portionBudget;

  return (
    <div className="flex flex-col gap-5">
      {/* Desktop Top Header Card */}
      <div className="hidden lg:flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-white border border-[#D7E6DC] px-6 py-4 shadow-xs">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-display text-[22px] font-bold leading-[30px] text-[#26372F]">
            Perencana Menu Pintar
          </h2>
          <p className="text-xs text-[#53625A]">
            Disesuaikan dengan profil AKG 2019 (
            {Math.round(akg.targets_json.energy_kcal ?? 2350).toLocaleString("id-ID")} kkal) •{" "}
            {allergySummary} • Anggaran{" "}
            {formatRupiah(profile.active_budget?.daily_budget ?? 25000)}/hari
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Date Navigator */}
          <div className="inline-flex items-center gap-1 rounded-full bg-[#F8FAF7] border border-[#D7E6DC] px-1.5 py-1">
            <button
              type="button"
              onClick={() => handleSelectDate(shiftIsoDate(activeDate, -1))}
              aria-label="Tanggal sebelumnya"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#26372F] hover:bg-white cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <label className="inline-flex items-center gap-1.5 px-2 text-xs font-semibold text-[#26372F]">
              <Calendar className="h-3.5 w-3.5 text-[#365B48]" />
              <input
                type="date"
                value={activeDate}
                onChange={(e) => {
                  if (e.target.value) handleSelectDate(e.target.value);
                }}
                aria-label="Pilih tanggal rencana menu"
                className="bg-transparent text-xs font-semibold text-[#26372F] outline-hidden cursor-pointer"
              />
            </label>
            <button
              type="button"
              onClick={() => handleSelectDate(shiftIsoDate(activeDate, 1))}
              aria-label="Tanggal berikutnya"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#26372F] hover:bg-white cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {!isToday && (
            <button
              type="button"
              onClick={() => handleSelectDate(todayIso)}
              className="rounded-full bg-white border border-[#D7E6DC] px-3 py-2 text-xs font-semibold text-[#365B48] hover:bg-[#F8FAF7] cursor-pointer transition-colors"
            >
              Hari Ini
            </button>
          )}
          <button
            type="button"
            disabled={surprising}
            onClick={() => void handleSurpriseClick()}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F0E6] px-4 py-2.5 text-xs font-semibold text-[#26372F] hover:bg-[#d7e8d9] disabled:opacity-60 cursor-pointer transition-colors"
          >
            <Shuffle className="h-4 w-4 text-[#365B48]" />
            <span>{surprising ? "Menyusun Menu AI..." : "Kejutkan Saya"}</span>
          </button>
          <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D7E6DC] bg-[#365B48] text-sm font-display font-bold text-white">
            {(profile.full_name || "A").slice(0, 1).toUpperCase()}
          </span>
        </div>
      </div>

      {/* Mobile Top Header & AKG Context Pill */}
      <div className="lg:hidden flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-white border border-[#D7E6DC] px-3.5 py-3">
          <button
            type="button"
            onClick={() => (onBackHome ? onBackHome() : setMobileLibraryOpen(true))}
            aria-label="Kembali"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D7E6DC] text-[#26372F] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h2 className="font-display text-base font-semibold text-[#26372F]">
            Perencana Menu
          </h2>
          <button
            type="button"
            onClick={() => void handleAddOrangeSynergy()}
            className="rounded-full bg-[#E5F0E6] px-3 py-1.5 text-xs font-semibold text-[#26372F] cursor-pointer"
          >
            {hasVitCSource ? "✓ Vit C" : "+ Jeruk"}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-white border border-[#D7E6DC] px-3 py-2">
          <div className="flex flex-1 items-center justify-between gap-1 rounded-full bg-[#F8FAF7] border border-[#D7E6DC] px-1.5 py-1">
            <button
              type="button"
              onClick={() => handleSelectDate(shiftIsoDate(activeDate, -1))}
              aria-label="Tanggal sebelumnya"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#26372F] hover:bg-white cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <label className="inline-flex items-center gap-1.5 px-2 text-xs font-semibold text-[#26372F]">
              <Calendar className="h-3.5 w-3.5 text-[#365B48]" />
              <input
                type="date"
                value={activeDate}
                onChange={(e) => {
                  if (e.target.value) handleSelectDate(e.target.value);
                }}
                aria-label="Pilih tanggal rencana menu"
                className="bg-transparent text-xs font-semibold text-[#26372F] outline-hidden cursor-pointer"
              />
            </label>
            <button
              type="button"
              onClick={() => handleSelectDate(shiftIsoDate(activeDate, 1))}
              aria-label="Tanggal berikutnya"
              className="flex h-7 w-7 items-center justify-center rounded-full text-[#26372F] hover:bg-white cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          {!isToday && (
            <button
              type="button"
              onClick={() => handleSelectDate(todayIso)}
              className="shrink-0 rounded-full bg-white border border-[#D7E6DC] px-3 py-1.5 text-[11px] font-semibold text-[#365B48] hover:bg-[#F8FAF7] cursor-pointer"
            >
              Hari Ini
            </button>
          )}
        </div>

        <div className="rounded-[20px] bg-[#E5F0E6]/60 border border-[#D7E6DC] px-4 py-2 text-xs leading-[18px] text-[#26372F]">
          Profil AKG: {Math.round(akg.targets_json.energy_kcal ?? 2350).toLocaleString("id-ID")}{" "}
          kkal • {allergySummary} •{" "}
          {formatRupiah(profile.active_budget?.daily_budget ?? 25000)}/hari
        </div>
      </div>

      {/* Alerts / AI Status Banners */}
      {errorMsg && (
        <div className="rounded-2xl bg-[#FFEDEA] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#690005] flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {saveSuccessMsg && (
        <div className="rounded-2xl bg-[#E5F0E6] px-4 py-3 text-xs font-semibold text-[#26372F] flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <Check className="h-4 w-4 text-[#365B48] shrink-0" />
            {saveSuccessMsg}
          </span>
          <button
            type="button"
            onClick={() => setSaveSuccessMsg(null)}
            aria-label="Tutup notifikasi"
            className="text-[#53625A] hover:text-[#26372F] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {aiBanner && (
        <div className="rounded-2xl bg-[#DCEAF4] border border-[#D7E6DC] px-4 py-3 text-xs text-[#101D24] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#365B48]" />
            <span>
              <strong>AI NutriBalance:</strong> {aiBanner}{" "}
              {aiInsight.practical_tips[0] ? `• ${aiInsight.practical_tips[0]}` : ""}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAiBanner(null)}
            aria-label="Tutup info AI"
            className="text-[#53625A] hover:text-[#26372F] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main 3-Column Desktop / Stacked Mobile Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column 1 (Desktop Left): Pustaka Bahan Pangan */}
        <section className="hidden lg:flex lg:col-span-4 rounded-3xl bg-white border border-[#D7E6DC] p-6 shadow-xs flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#26372F]">
                Pustaka Bahan Pangan
              </h3>
              <p className="text-[11px] font-medium text-[#365B48]">
                Menambahkan ke: Menu {activeSlot.titleLabel}
              </p>
            </div>
            <span className="text-[11px] font-medium text-[#53625A]">
              {filteredLibraryFoods.length} aman
            </span>
          </div>

          <div className="relative">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#53625A]" />
            <input
              type="text"
              value={libraryQuery}
              onChange={(e) => void handleLibrarySearchChange(e.target.value)}
              placeholder="Cari tempe, bayam, telur..."
              className="w-full rounded-full border border-[#D7E6DC] bg-[#F8FAF7] pl-10 pr-4 py-2.5 text-sm text-[#26372F] placeholder:text-[#6B7280] outline-hidden focus:border-[#365B48]"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {LIBRARY_PILLS.map((pill) => {
              const active = libraryFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setLibraryFilter(pill.key)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? "bg-[#365B48] text-white"
                      : "bg-[#F8FAF7] border border-[#D7E6DC] text-[#26372F] hover:bg-[#E5F0E6]/60"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 max-h-[540px] overflow-y-auto pr-0.5">
            {filteredLibraryFoods.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#53625A]">
                Tidak ada bahan yang cocok dengan pencarian atau filter alergenmu.
              </p>
            ) : (
              filteredLibraryFoods.map((food) => (
                <div
                  key={food.id}
                  className="rounded-[20px] border border-[#D7E6DC] p-3 flex items-center justify-between gap-2 bg-white hover:bg-[#F8FAF7] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#26372F] truncate">
                      {food.name_id}
                    </p>
                    <p className="text-xs text-[#53625A] mt-0.5">
                      {food.energy_kcal_per_100g != null
                        ? `${Math.round(food.energy_kcal_per_100g)} kkal`
                        : "Kalori n/a"}{" "}
                      •{" "}
                      {food.estimated_price_idr_per_100g != null
                        ? `${formatRupiah(food.estimated_price_idr_per_100g)}/100g`
                        : "Harga n/a"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddIngredient(food)}
                    className="shrink-0 rounded-full bg-[#E5F0E6] px-3.5 py-1.5 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white active:scale-[0.98] transition-all cursor-pointer"
                  >
                    + Tambah
                  </button>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Column 2 (Center): Komposisi Menu + Mobile Hero + Synergy Card */}
        <div ref={composerRef} className="lg:col-span-4 flex flex-col gap-4">
          {/* Mobile Hero Dish Summary Card */}
          <section className="lg:hidden rounded-3xl bg-white border border-[#D7E6DC] p-4 shadow-xs flex flex-col gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#26372F]">
                  {composedTitle}
                </h3>
                <p className="text-xs text-[#53625A]">
                  Menu {activeSlot.titleLabel} • {composedItems.length} bahan • TKPI 2020
                </p>
              </div>
              <span className="font-display text-[22px] font-bold text-[#365B48] shrink-0">
                {displayEnergy} kkal
              </span>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#D7E6DC]">
              <span className="text-xs font-semibold text-[#53625A]">Estimasi Biaya</span>
              <span className="font-display text-base font-semibold text-[#365B48]">
                {formatRupiah(localSummary.cost)} / porsi
              </span>
            </div>
          </section>

          {/* Main Composition & Synergy Card */}
          <section className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-6 shadow-xs flex flex-col gap-4">
            {/* Desktop Komposisi Header */}
            <div className="hidden lg:flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#26372F]">
                  Komposisi Menu {activeSlot.titleLabel}
                </h3>
                <p className="text-xs text-[#53625A]">
                  {autoSaveStatus === "saving"
                    ? "Menyimpan perubahan..."
                    : autoSaveStatus === "saved"
                      ? isToday
                        ? "Tersimpan otomatis di rencana hari ini"
                        : `Tersimpan otomatis untuk ${activeDateLabel}`
                      : isToday
                        ? "Perubahan otomatis masuk ke rencana menu"
                        : `Rencana menu untuk ${activeDateLabel}`}
                </p>
              </div>
              <span className="rounded-full bg-[#E5F0E6] px-3 py-1 text-xs font-semibold text-[#26372F] shrink-0">
                {composedItems.length} bahan
              </span>
            </div>

            {/* Mobile Komposisi Header + Add Button */}
            <div className="flex lg:hidden items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-[#26372F]">
                Komposisi Menu {activeSlot.titleLabel}
              </h3>
              <button
                type="button"
                onClick={() => setMobileLibraryOpen(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[#E5F0E6] px-3 py-1.5 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white active:scale-[0.98] transition-all cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Bahan</span>
              </button>
            </div>

            {/* Meal Slot Selector Pills (Per-Slot Independent Plans) */}
            <div className="grid grid-cols-4 gap-1.5">
              {MEAL_SLOTS.map((slot) => {
                const slotCount = itemsBySlot[slot.value].length;
                const active = mealType === slot.value;
                return (
                  <button
                    key={slot.value}
                    type="button"
                    onClick={() => {
                      setMealType(slot.value);
                      setReplacingFoodId(null);
                      setSaveSuccessMsg(null);
                      setErrorMsg(null);
                    }}
                    className={`rounded-full py-2 px-1.5 text-[11px] font-semibold cursor-pointer transition-all active:scale-[0.98] ${
                      active
                        ? "bg-[#365B48] border-[1.5px] border-transparent text-white shadow-xs"
                        : slotCount > 0
                          ? "bg-[#E5F0E6] border-[1.5px] border-transparent text-[#1D3B2C] hover:bg-[#d7e8d9]"
                          : "bg-[#F8FAF7] border-[1.5px] border-[#D7E6DC] text-[#53625A] hover:border-[#365B48]/50 hover:text-[#26372F]"
                    }`}
                  >
                    <span>{slot.label}</span>
                    {slotCount > 0 && (
                      <span
                        className={`ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                          active ? "bg-white/20 text-white" : "bg-[#365B48] text-white"
                        }`}
                      >
                        {slotCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Composed Ingredient Rows */}
            <div className="flex flex-col gap-2">
              {composedItems.length === 0 ? (
                <div className="rounded-[20px] border border-dashed border-[#B8D4C2] bg-[#F8FAF7] p-5 text-center space-y-2">
                  <p className="text-xs font-semibold text-[#26372F]">
                    Menu {activeSlot.titleLabel} masih kosong
                  </p>
                  <p className="text-xs text-[#53625A]">
                    Tambahkan bahan khusus untuk <strong>Menu {activeSlot.titleLabel}</strong> dari
                    Pustaka di samping atau klik <strong>Kejutkan Saya</strong>.
                  </p>
                </div>
              ) : (
                composedItems.map((item) => {
                  const ratio = item.portionGrams / 100;
                  const itemKcal = Math.round((item.food.energy_kcal_per_100g ?? 0) * ratio);
                  const itemCost = Math.round(
                    (item.food.estimated_price_idr_per_100g ?? 3000) * ratio
                  );
                  const isReplacing = replacingFoodId === item.food.id;
                  const alternatives = foods
                    .filter(
                      (candidate) =>
                        candidate.id !== item.food.id &&
                        !composedItems.some((c) => c.food.id === candidate.id) &&
                        !candidate.allergen_tags.some((t) =>
                          userAllergens.has(t.toLowerCase())
                        )
                    )
                    .sort((a, b) => {
                      const aSame = a.category_code === item.food.category_code ? 0 : 1;
                      const bSame = b.category_code === item.food.category_code ? 0 : 1;
                      return aSame - bSame;
                    })
                    .slice(0, 8);

                  return (
                    <div
                      key={item.food.id}
                      className="rounded-[20px] bg-[#F8FAF7] border border-[#D7E6DC] p-2.5 flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#26372F] truncate">
                            {item.food.name_id}
                          </p>
                          <p className="text-xs text-[#53625A]">
                            {item.portionGrams}g • {itemKcal} kkal • {formatRupiah(itemCost)}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setReplacingFoodId(isReplacing ? null : item.food.id)
                            }
                            className="rounded-full bg-white border border-[#D7E6DC] px-2.5 py-1 text-[11px] font-medium text-[#365B48] hover:bg-[#E5F0E6]/40 cursor-pointer"
                          >
                            {isReplacing ? "Tutup" : "Ganti"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAdjustGrams(item.food.id, -25)}
                            aria-label={`Kurangi porsi ${item.food.name_id}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-white border border-[#D7E6DC] text-sm text-[#26372F] hover:bg-[#E5F0E6]/40 cursor-pointer"
                          >
                            -
                          </button>
                          <span className="hidden sm:inline-block w-10 text-center text-xs font-semibold text-[#26372F]">
                            {item.portionGrams}g
                          </span>
                          <button
                            type="button"
                            onClick={() => handleAdjustGrams(item.food.id, 25)}
                            aria-label={`Tambah porsi ${item.food.name_id}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-white border border-[#D7E6DC] text-sm text-[#26372F] hover:bg-[#E5F0E6]/40 cursor-pointer"
                          >
                            +
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveIngredient(item.food.id)}
                            aria-label={`Hapus ${item.food.name_id}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full text-[#53625A] hover:bg-[#FFEDEA] hover:text-[#690005] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {isReplacing && (
                        <div className="pt-2 border-t border-[#D7E6DC] flex flex-wrap gap-1.5">
                          <span className="w-full text-[11px] font-medium text-[#53625A]">
                            Ganti dengan bahan aman (TKPI 2020):
                          </span>
                          {alternatives.map((alt) => (
                            <button
                              key={alt.id}
                              type="button"
                              onClick={() => handleReplaceIngredient(item.food.id, alt)}
                              className="rounded-full bg-white border border-[#D7E6DC] px-2.5 py-1 text-[11px] font-medium text-[#26372F] hover:bg-[#E5F0E6] cursor-pointer"
                            >
                              {alt.name_id}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Mobile Surprise Me Shortcut */}
            <button
              type="button"
              disabled={surprising}
              onClick={() => void handleSurpriseClick()}
              className="lg:hidden inline-flex items-center justify-center gap-1.5 rounded-full bg-[#E5F0E6] py-2 text-xs font-semibold text-[#26372F] cursor-pointer"
            >
              <Shuffle className="h-3.5 w-3.5 text-[#365B48]" />
              <span>{surprising ? "Menyusun Menu AI..." : "Kejutkan Saya (AI)"}</span>
            </button>

            {/* Nutrient Synergy Card (Matches Web Center Bottom & Mobile Highlight) */}
            <div className="rounded-[20px] bg-[#F1C98B]/40 border border-[#F1C98B] p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1C98B] px-3 py-1 text-[11px] font-semibold text-[#281900]">
                  <Sparkles className="h-3 w-3" />
                  SINERGI NUTRISI
                </span>
                <span className="text-xs font-semibold text-[#365B48]">Zat Besi + Vit C</span>
              </div>

              <h4 className="font-display text-base font-semibold text-[#26372F] leading-snug">
                {synergyHeadline}
              </h4>
              <p className="text-xs leading-[18px] text-[#53625A]">{synergyBody}</p>

              {simResult?.synergy_notes && simResult.synergy_notes.length > 0 && (
                <p className="text-[11px] font-medium text-[#365B48]">
                  ✓ {simResult.synergy_notes[0]}
                </p>
              )}

              {vitCFood && !hasVitCSource ? (
                <button
                  type="button"
                  onClick={() => void handleAddOrangeSynergy()}
                  className="mt-1 self-start rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
                >
                  + Tambahkan {vitCFood.name_id.split(" ")[0]} ke Menu
                </button>
              ) : (
                <span className="mt-1 self-start rounded-full bg-white/80 border border-[#D7E6DC] px-3 py-1 text-[11px] font-semibold text-[#2D6A4F]">
                  ✓ Sumber Vitamin C sudah ada di menu ini
                </span>
              )}
            </div>
          </section>
        </div>

        {/* Column 3 (Right): Analisis Nutrisi & Biaya */}
        <aside className="lg:col-span-4 rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-6 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-[#26372F]">
              Analisis Nutrisi &amp; Biaya
            </h3>
            {simLoading && (
              <span className="text-[11px] font-medium text-[#365B48]">Menghitung...</span>
            )}
          </div>

          {/* Interactive Portion Budget Card */}
          <div className="rounded-[20px] bg-[#E5F0E6] border border-[#D7E6DC] p-4 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#26372F]">Anggaran per Porsi</span>
              <span className="font-display text-base font-semibold text-[#365B48]">
                {formatRupiah(portionBudget)}
              </span>
            </div>

            <input
              type="range"
              min={5000}
              max={50000}
              step={500}
              value={portionBudget}
              onChange={(e) => setPortionBudget(Number(e.target.value))}
              aria-label="Anggaran per Porsi"
              className="w-full accent-[#365B48] cursor-pointer"
            />

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-[#53625A]">Estimasi Biaya Menu:</span>
              <span className="font-display text-base font-semibold text-[#26372F]">
                {formatRupiah(localSummary.cost)}
              </span>
            </div>

            <p
              className={`text-xs font-semibold ${
                withinBudget ? "text-[#2D6A4F]" : "text-[#7E5700]"
              }`}
            >
              {withinBudget
                ? "Hemat! Masuk dalam anggaranmu."
                : `Melebihi anggaran porsi sebesar ${formatRupiah(localSummary.cost - portionBudget)}.`}
            </p>
          </div>

          {/* 5 Live Nutrient Progress Bars */}
          <div className="flex flex-col gap-3">
            {nutrientBars.map((bar) => {
              const pct = Math.min(100, Math.round((bar.value / bar.target) * 100));
              return (
                <div key={bar.code} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#26372F]">
                    <span>{bar.label}</span>
                    <span>
                      {bar.value} / {bar.target} {bar.unit}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-[#E5F0E6] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: bar.barColor }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              disabled={shoppingLoading}
              onClick={() => void handleOpenShoppingList()}
              className="w-full rounded-full bg-[#365B48] py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>
                {shoppingLoading ? "Menyiapkan Daftar..." : "Lihat Daftar Belanja Otomatis"}
              </span>
            </button>
            <p className="text-center text-[11px] text-[#53625A]">
              {autoSaveStatus === "saving"
                ? "Menyimpan ke rencana menu..."
                : "Setiap bahan yang ditambah otomatis masuk ke Perencana Menu."}
            </p>
          </div>

          {/* AI Recommendation Chips */}
          {mealCombos.combinations.length > 0 && (
            <div className="pt-2 border-t border-[#D7E6DC] flex flex-col gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#53625A]">
                Rekomendasi Kombinasi AI
              </p>
              <div className="flex flex-col gap-1.5">
                {mealCombos.combinations.slice(0, 2).map((combo, idx) => (
                  <button
                    key={combo.title + idx}
                    type="button"
                    onClick={() => {
                      const matched = combo.foods
                        .map((cf) => {
                          const found = foods.find((f) => f.id === cf.food_id);
                          return found
                            ? { food: found, portionGrams: Math.round(cf.suggested_grams || 100) }
                            : null;
                        })
                        .filter((x): x is ComposedMenuItem => Boolean(x));
                      if (matched.length > 0) {
                        setComposedItems(matched);
                        setAiBanner(combo.synergy_explanation);
                      }
                    }}
                    className="rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] p-2.5 text-left hover:bg-[#E5F0E6]/40 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#26372F] truncate">
                        {combo.title}
                      </span>
                      <span className="text-[11px] font-semibold text-[#365B48] shrink-0">
                        {formatRupiah(combo.total_estimated_cost_idr)}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#53625A] mt-0.5 line-clamp-1">
                      {combo.foods.map((f) => f.name_id).join(" + ")}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Ringkasan Rencana Menu Hari Ini (All 4 Slots at a Glance) */}
      <section className="rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h3 className="font-display text-base sm:text-lg font-semibold text-[#26372F]">
              {isToday
                ? "Ringkasan Rencana Menu Hari Ini"
                : `Ringkasan Rencana Menu — ${activeDateLabel}`}
            </h3>
            <p className="text-xs text-[#53625A]">
              Semua menu yang kamu susun atau tambahkan dari Rekomendasi langsung tampil di sini.
            </p>
          </div>
          {(() => {
            const totalItems = Object.values(itemsBySlot).reduce((s, arr) => s + arr.length, 0);
            const totalCost = Object.values(itemsBySlot)
              .flat()
              .reduce(
                (s, it) =>
                  s + ((it.food.estimated_price_idr_per_100g ?? 3000) * it.portionGrams) / 100,
                0
              );
            const totalKcal = Object.values(itemsBySlot)
              .flat()
              .reduce(
                (s, it) => s + ((it.food.energy_kcal_per_100g ?? 0) * it.portionGrams) / 100,
                0
              );
            if (totalItems === 0) return null;
            return (
              <div className="flex items-center gap-2 text-xs font-semibold">
                <span className="rounded-full bg-[#E5F0E6] px-3 py-1 text-[#264636]">
                  {Math.round(totalKcal).toLocaleString("id-ID")} kkal
                </span>
                <span className="rounded-full bg-[#F8FAF7] border border-[#D7E6DC] px-3 py-1 text-[#26372F]">
                  {formatRupiah(totalCost)}
                </span>
              </div>
            );
          })()}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {MEAL_SLOTS.map((slot) => {
            const slotItems = itemsBySlot[slot.value];
            const isSelected = mealType === slot.value;
            const slotCost = slotItems.reduce(
              (s, it) =>
                s + ((it.food.estimated_price_idr_per_100g ?? 3000) * it.portionGrams) / 100,
              0
            );
            const slotKcal = slotItems.reduce(
              (s, it) => s + ((it.food.energy_kcal_per_100g ?? 0) * it.portionGrams) / 100,
              0
            );
            return (
              <div
                key={slot.value}
                className={`rounded-2xl p-4 flex flex-col justify-between gap-3 transition-colors ${
                  isSelected
                    ? "bg-[#E5F0E6]/65 border border-[#8BB59A]"
                    : "bg-[#F8FAF7] border border-[#D7E6DC]"
                }`}
              >
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[#26372F]">
                      Menu {slot.titleLabel}
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#365B48]">
                      {slotItems.length} bahan
                    </span>
                  </div>

                  {slotItems.length === 0 ? (
                    <p className="text-xs text-[#53625A]/80 py-1">Belum ada menu dipilih.</p>
                  ) : (
                    <ul className="flex flex-col gap-1">
                      {slotItems.slice(0, 4).map((it) => (
                        <li
                          key={it.food.id}
                          className="flex items-center justify-between gap-2 text-xs text-[#26372F]"
                        >
                          <span className="truncate">{it.food.name_id}</span>
                          <span className="text-[11px] text-[#53625A] shrink-0">
                            {it.portionGrams}g
                          </span>
                        </li>
                      ))}
                      {slotItems.length > 4 && (
                        <li className="text-[11px] font-medium text-[#365B48]">
                          +{slotItems.length - 4} bahan lainnya
                        </li>
                      )}
                    </ul>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#D7E6DC]/80">
                  <span className="text-[11px] font-semibold text-[#53625A]">
                    {slotItems.length > 0
                      ? `${Math.round(slotKcal)} kkal • ${formatRupiah(slotCost)}`
                      : "Siap diisi"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMealType(slot.value);
                      composerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                    }}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-all active:scale-95 cursor-pointer ${
                      isSelected
                        ? "bg-[#365B48] text-white"
                        : "bg-white border border-[#D7E6DC] text-[#26372F] hover:bg-[#E5F0E6] hover:border-transparent"
                    }`}
                  >
                    {isSelected ? "Sedang Diatur" : slotItems.length > 0 ? "Ubah" : "Isi Menu"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Mobile Drawer: Pustaka Bahan Pangan */}
      {mobileLibraryOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-black/40 flex items-end justify-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-h-[85vh] rounded-t-3xl bg-white p-5 flex flex-col gap-3 overflow-hidden">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#26372F]">
                Pustaka Bahan Pangan (TKPI 2020)
              </h3>
              <button
                type="button"
                onClick={() => setMobileLibraryOpen(false)}
                aria-label="Tutup pustaka bahan"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D7E6DC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative">
              <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-[#53625A]" />
              <input
                type="text"
                value={libraryQuery}
                onChange={(e) => void handleLibrarySearchChange(e.target.value)}
                placeholder="Cari tempe, bayam, telur..."
                className="w-full rounded-full border border-[#D7E6DC] bg-[#F8FAF7] pl-10 pr-4 py-2 text-xs text-[#26372F]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LIBRARY_PILLS.map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setLibraryFilter(pill.key)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold ${
                    libraryFilter === pill.key
                      ? "bg-[#365B48] text-white"
                      : "bg-[#F8FAF7] border border-[#D7E6DC] text-[#26372F]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-0.5">
              {filteredLibraryFoods.map((food) => (
                <div
                  key={food.id}
                  className="rounded-2xl border border-[#D7E6DC] p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#26372F] truncate">
                      {food.name_id}
                    </p>
                    <p className="text-xs text-[#53625A]">
                      {Math.round(food.energy_kcal_per_100g ?? 0)} kkal •{" "}
                      {formatRupiah(food.estimated_price_idr_per_100g ?? 0)}/100g
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleAddIngredient(food);
                      setMobileLibraryOpen(false);
                    }}
                    className="rounded-full bg-[#E5F0E6] px-3 py-1.5 text-xs font-semibold text-[#26372F]"
                  >
                    + Tambah
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Daftar Belanja Otomatis */}
      {shoppingList && (
        <div
          className="fixed inset-0 z-50 bg-black/40 p-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xl flex flex-col gap-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#D7E6DC]">
              <div>
                <h3 className="font-display text-lg font-bold text-[#26372F]">
                  {shoppingList.title}
                </h3>
                <p className="text-xs text-[#53625A] mt-0.5">
                  Dihitung otomatis dari bahan menu TKPI 2020
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShoppingList(null)}
                aria-label="Tutup daftar belanja"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D7E6DC] text-[#53625A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {shoppingList.items.map((item) => {
                const checked = Boolean(checkedShoppingIds[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() =>
                      setCheckedShoppingIds((prev) => ({
                        ...prev,
                        [item.id]: !prev[item.id],
                      }))
                    }
                    className={`rounded-2xl border p-3 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                      checked
                        ? "bg-[#E5F0E6]/40 border-[#D7E6DC] opacity-70"
                        : "bg-[#F8FAF7] border-[#D7E6DC]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-md border ${
                          checked
                            ? "bg-[#365B48] border-[#365B48] text-white"
                            : "bg-white border-[#D7E6DC]"
                        }`}
                      >
                        {checked && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <span
                        className={`text-xs font-semibold truncate ${
                          checked ? "line-through text-[#53625A]" : "text-[#26372F]"
                        }`}
                      >
                        {item.item_name} ({item.quantity_grams}g)
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[#365B48] shrink-0">
                      {formatRupiah(item.estimated_cost_idr || 0)}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-2xl bg-[#E5F0E6] p-3.5 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#26372F]">Total Estimasi Belanja</span>
              <span className="font-display text-lg font-bold text-[#365B48]">
                {formatRupiah(shoppingList.total_estimated_cost_idr)}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
