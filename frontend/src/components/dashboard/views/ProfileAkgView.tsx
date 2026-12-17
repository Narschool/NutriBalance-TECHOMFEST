"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, RefreshCw, Save, ShieldAlert, SlidersHorizontal } from "lucide-react";
import type { DashboardTab } from "@/components/dashboard/DashboardShell";
import type {
  AKGTargetResponse,
  CustomFoodCreatePayload,
  DailyNutritionDetail,
  DislikeAlternativeResponse,
  FoodCategoryItem,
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
  WeeklyProgressResponse,
} from "@/lib/types";
import { AnalisisGiziHarian } from "./profil/AnalisisGiziHarian";
import { CatatMakananManual } from "./profil/CatatMakananManual";
import { ProfilGiziHub, type ProfilSubView } from "./profil/ProfilGiziHub";
import { RekomendasiNutrisiView } from "./profil/RekomendasiNutrisiView";
import { RiwayatAsupanView } from "./profil/RiwayatAsupanView";

interface ProfileAkgViewProps {
  selectedDate: string;
  onDateChange: (newDate: string) => void;
  profile: ProfileResponse;
  akg: AKGTargetResponse;
  daily: DailyNutritionDetail;
  meals: MealResponse[];
  foods: FoodSummary[];
  categories: FoodCategoryItem[];
  gaps: NutrientGapsResponse;
  recommendations: FoodRecommendationsResponse;
  mealCombos: MealRecommendationsResponse;
  aiInsight: NutritionAiInsightResponse;
  weekly: WeeklyProgressResponse;
  mealPlans?: MealPlanResponse[];
  activePlannerSlot?: PlannerMealType;
  onSyncPlannerSlot?: (payload: PlannerSlotSyncPayload) => Promise<MealPlanResponse>;
  onRefreshData?: () => Promise<void>;
  onSearchFoods: (query: string, categoryCode?: string) => Promise<void>;
  onCreateCustomFood: (payload: CustomFoodCreatePayload) => Promise<FoodSummary>;
  onCreateMeal: (payload: {
    meal_type: MealResponse["meal_type"];
    consumed_date?: string;
    consumed_at?: string;
    title: string;
    items: Array<{
      food_id: string;
      serving_unit_id?: string | null;
      quantity?: number;
      portion_grams: number;
    }>;
  }) => Promise<void>;
  onDeleteMeal: (mealId: string) => Promise<void>;
  onDeleteMealItem: (mealId: string, itemId: string, mealItemCount: number) => Promise<void>;
  onUpdateMealItem: (mealId: string, itemId: string, portionGrams: number) => Promise<void>;
  onUpdateProfile: (payload: Record<string, unknown>) => Promise<void>;
  onRecalculateAkg: () => Promise<void>;
  onRefreshAiInsight: () => Promise<void>;
  onFilterRecommendations: (opts?: {
    focusNutrient?: string;
    maxCostIdr?: number;
    maxPrepMinutes?: number;
  }) => Promise<FoodRecommendationsResponse>;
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
  onOpenAiScan: () => void;
  onNavigate: (tab: DashboardTab) => void;
  initialSubView?: ProfilSubView;
}

const ALLERGEN_CHOICES = [
  { code: "peanut", name: "Kacang Tanah" },
  { code: "soy", name: "Kedelai / Tempe / Tahu" },
  { code: "egg", name: "Telur" },
  { code: "dairy", name: "Susu Sapi / Laktosa" },
  { code: "fish", name: "Ikan / Seafood" },
];

const NUTRIENT_LABELS: Record<string, { label: string; unit: string }> = {
  energy_kcal: { label: "Energi", unit: "kkal" },
  protein_g: { label: "Protein", unit: "g" },
  carbs_g: { label: "Karbohidrat", unit: "g" },
  fat_g: { label: "Lemak", unit: "g" },
  fiber_g: { label: "Serat", unit: "g" },
  iron_mg: { label: "Zat Besi (Fe)", unit: "mg" },
  vitamin_c_mg: { label: "Vitamin C", unit: "mg" },
  calcium_mg: { label: "Kalsium", unit: "mg" },
  zinc_mg: { label: "Seng (Zn)", unit: "mg" },
  vitamin_a_mcg: { label: "Vitamin A", unit: "mcg" },
};

export function ProfileAkgView({
  selectedDate,
  onDateChange,
  profile,
  akg,
  daily,
  meals,
  foods,
  categories,
  gaps,
  recommendations,
  mealCombos,
  aiInsight,
  weekly,
  mealPlans,
  activePlannerSlot,
  onSyncPlannerSlot,
  onRefreshData,
  onSearchFoods,
  onCreateCustomFood,
  onCreateMeal,
  onDeleteMeal,
  onDeleteMealItem,
  onUpdateMealItem,
  onUpdateProfile,
  onRecalculateAkg,
  onRefreshAiInsight,
  onFilterRecommendations,
  onSimulateItems,
  onDislikeAlternative,
  onSaveComposedPlan,
  onAddShoppingItem,
  onOpenAiScan,
  onNavigate,
  initialSubView,
}: ProfileAkgViewProps) {
  const [subView, setSubView] = useState<ProfilSubView>(initialSubView || "hub");
  const [presetMealType, setPresetMealType] = useState<MealResponse["meal_type"]>("lunch");

  useEffect(() => {
    if (initialSubView) {
      setSubView(initialSubView);
    }
  }, [initialSubView]);

  const [age, setAge] = useState(profile.age_years ?? 20);
  const [sex, setSex] = useState<"male" | "female">(profile.biological_sex ?? "male");
  const [activity, setActivity] = useState(profile.activity_level ?? "moderate");
  const [weight, setWeight] = useState(profile.latest_anthropometric?.weight_kg ?? 65);
  const [height, setHeight] = useState(profile.latest_anthropometric?.height_cm ?? 172);
  const [dailyBudget, setDailyBudget] = useState(profile.active_budget?.daily_budget ?? 30000);
  const [maxCook, setMaxCook] = useState(profile.max_cooking_minutes ?? 20);
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>(
    profile.allergies.map((a) => a.allergen_code)
  );
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    setAge(profile.age_years ?? 20);
    setSex(profile.biological_sex ?? "male");
    setActivity(profile.activity_level ?? "moderate");
    setWeight(profile.latest_anthropometric?.weight_kg ?? 65);
    setHeight(profile.latest_anthropometric?.height_cm ?? 172);
    setDailyBudget(profile.active_budget?.daily_budget ?? 30000);
    setMaxCook(profile.max_cooking_minutes ?? 20);
    setSelectedAllergens(profile.allergies.map((a) => a.allergen_code));
  }, [profile]);

  function handleNavigateView(next: ProfilSubView, nextMealType?: MealResponse["meal_type"]) {
    if (nextMealType) setPresetMealType(nextMealType);
    setSubView(next);
  }

  function toggleAllergen(code: string) {
    setSelectedAllergens((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  }

  async function handleSaveTargetAkg(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    try {
      await onUpdateProfile({
        age_years: age,
        biological_sex: sex,
        activity_level: activity,
        weight_kg: weight,
        height_cm: height,
        max_cooking_minutes: maxCook,
        allergies: selectedAllergens.map((code) => ({
          allergen_code: code,
          allergen_name: ALLERGEN_CHOICES.find((a) => a.code === code)?.name || code,
          severity: "severe",
        })),
        budget: {
          currency: "IDR",
          daily_budget: dailyBudget,
          weekly_budget: dailyBudget * 7,
        },
      });
      setSavedMsg("Profil & target AKG 2019 berhasil diperbarui.");
    } finally {
      setSaving(false);
    }
  }

  if (subView === "manual") {
    return (
      <CatatMakananManual
        initialMealType={presetMealType}
        initialDate={selectedDate}
        foods={foods}
        categories={categories}
        onSearchFoods={(q, cat) => onSearchFoods(q, cat)}
        onCreateCustomFood={onCreateCustomFood}
        onSaveMeal={async (payload) => {
          await onCreateMeal(payload);
          setSubView("hub");
        }}
        onCancel={() => setSubView("hub")}
        onOpenAiScan={onOpenAiScan}
      />
    );
  }

  if (subView === "analisis") {
    return (
      <AnalisisGiziHarian
        daily={daily}
        akg={akg}
        onBack={() => setSubView("hub")}
        onAddFood={() => handleNavigateView("manual", "lunch")}
        onOpenRecommendations={() => setSubView("rekomendasi")}
      />
    );
  }

  if (subView === "rekomendasi") {
    return (
      <RekomendasiNutrisiView
        profile={profile}
        akg={akg}
        daily={daily}
        meals={meals}
        gaps={gaps}
        recommendations={recommendations}
        mealCombos={mealCombos}
        aiInsight={aiInsight}
        foods={foods}
        mealPlans={mealPlans}
        activePlannerSlot={activePlannerSlot}
        onSyncPlannerSlot={onSyncPlannerSlot}
        onFilterRecommendations={onFilterRecommendations}
        onRefreshAiInsight={onRefreshAiInsight}
        onSimulateItems={onSimulateItems}
        onDislikeAlternative={onDislikeAlternative}
        onSaveComposedPlan={onSaveComposedPlan}
        onAddShoppingItem={onAddShoppingItem}
        onAddFood={() => handleNavigateView("manual", "lunch")}
        onBack={() => setSubView("hub")}
        onNavigate={onNavigate}
      />
    );
  }

  if (subView === "riwayat") {
    return (
      <RiwayatAsupanView
        weekly={weekly}
        akg={akg}
        onOpenDate={(isoDate) => {
          onDateChange(isoDate);
          setSubView("hub");
        }}
        onAddFood={() => handleNavigateView("manual", "lunch")}
        onBack={() => setSubView("hub")}
      />
    );
  }

  if (subView === "target-akg") {
    return (
      <div className="flex flex-col gap-6">
        <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSubView("hub")}
              aria-label="Kembali ke Profil Gizi"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
                <button
                  type="button"
                  onClick={() => setSubView("hub")}
                  className="hover:underline cursor-pointer"
                >
                  Profil Gizi
                </button>
                <span>/</span>
                <span className="text-[#26372F]">Atur Target AKG</span>
              </div>
              <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
                Atur Target AKG 2019
              </h2>
            </div>
          </div>

          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D7E6DC] px-3.5 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#E5F0E6]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Wizard 4 Langkah</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSaveTargetAkg}
            className="lg:col-span-7 rounded-3xl bg-white border border-[#D7E6DC] p-6 shadow-xs flex flex-col gap-5"
          >
            <div>
              <h3 className="font-display text-lg font-bold text-[#26372F]">
                Profil Gizi &amp; Batasan Diet
              </h3>
              <p className="text-xs text-[#53625A]">
                Riwayat berat/tinggi disimpan append-only ({profile.anthropometric_history_count}{" "}
                catatan).
              </p>
            </div>

            {savedMsg && (
              <div className="rounded-2xl bg-[#E5F0E6] px-4 py-2.5 text-xs font-semibold text-[#365B48]">
                {savedMsg}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                  Usia (tahun)
                </label>
                <input
                  type="number"
                  min={13}
                  max={90}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                  Jenis Kelamin (AKG)
                </label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value as "male" | "female")}
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm"
                >
                  <option value="male">Laki-laki</option>
                  <option value="female">Perempuan</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#26372F]">Aktivitas</label>
                <select
                  value={activity}
                  onChange={(e) =>
                    setActivity(e.target.value as ProfileResponse["activity_level"])
                  }
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm"
                >
                  <option value="sedentary">Sedentari</option>
                  <option value="light">Ringan</option>
                  <option value="moderate">Sedang</option>
                  <option value="active">Aktif</option>
                  <option value="very_active">Sangat Aktif</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#26372F]">Berat (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min={25}
                  max={250}
                  value={weight}
                  onChange={(e) => setWeight(Number(e.target.value))}
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                  Tinggi (cm)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={100}
                  max={230}
                  value={height}
                  onChange={(e) => setHeight(Number(e.target.value))}
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                  Maks. Waktu Masak (mnt)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  value={maxCook}
                  onChange={(e) => setMaxCook(Number(e.target.value))}
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                Anggaran Makan Harian (Rp)
              </label>
              <input
                type="number"
                step={1}
                min={5000}
                value={dailyBudget}
                onChange={(e) => setDailyBudget(Number(e.target.value))}
                className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#26372F]">
                <ShieldAlert className="h-4 w-4 text-[#7E5700]" />
                <span>Alergi Makanan (Pengecualian Ketat)</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {ALLERGEN_CHOICES.map((al) => {
                  const active = selectedAllergens.includes(al.code);
                  return (
                    <button
                      key={al.code}
                      type="button"
                      onClick={() => toggleAllergen(al.code)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                        active
                          ? "bg-[#690005] text-white"
                          : "bg-[#F8FAF7] border border-[#D7E6DC] text-[#26372F]"
                      }`}
                    >
                      {al.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#365B48] py-3 text-sm font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{saving ? "Menyimpan..." : "Simpan & Hitung Ulang AKG"}</span>
            </button>
          </form>

          <section className="lg:col-span-5 rounded-3xl bg-white border border-[#D7E6DC] p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#26372F]">
                  Target AKG Personalmu
                </h3>
                <p className="text-xs text-[#53625A]">Versi aturan: {akg.akg_version}</p>
              </div>
              <button
                type="button"
                onClick={onRecalculateAkg}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F0E6] px-3 py-1.5 text-xs font-semibold text-[#365B48] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Hitung Ulang</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {Object.entries(NUTRIENT_LABELS).map(([code, meta]) => {
                const val = akg.targets_json[code];
                return (
                  <div
                    key={code}
                    className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-3 flex flex-col"
                  >
                    <span className="text-xs text-[#53625A]">{meta.label}</span>
                    <span className="font-display text-lg font-bold text-[#365B48]">
                      {val !== undefined ? `${Math.round(val)} ${meta.unit}` : "—"}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <ProfilGiziHub
      selectedDate={selectedDate}
      onDateChange={onDateChange}
      profile={profile}
      akg={akg}
      daily={daily}
      meals={meals}
      onNavigateView={handleNavigateView}
      onDeleteMeal={onDeleteMeal}
      onDeleteMealItem={onDeleteMealItem}
      onUpdateMealItem={onUpdateMealItem}
      onRefreshData={onRefreshData}
    />
  );
}
