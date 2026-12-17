"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, Heart, Sparkles } from "lucide-react";
import type { DashboardTab } from "@/components/dashboard/DashboardShell";
import { getComboPhoto, getFoodPhoto } from "@/lib/food-images";
import type {
  FoodSummary,
  MealPlanResponse,
  MoodCheckinResponse,
  PlannerMealType,
  PlannerSlotSyncPayload,
  ProfileResponse,
} from "@/lib/types";

interface DishIngredient {
  food_id: string;
  name: string;
  grams: number;
}

interface DisplayDish {
  key: string;
  title: string;
  matchTag: string;
  prepMinutes: number;
  estPriceIdr: number | null;
  estKcal: number | null;
  rationale: string;
  image: string;
  mealType?: PlannerMealType;
  generatedByLlm: boolean;
  ingredients: DishIngredient[];
}

interface FallbackComfortDish {
  key: string;
  title: string;
  matchTag: string;
  prepMinutes: number;
  estPriceIdr: number;
  estKcal: number;
  rationale: string;
  image: string;
  ingredientsKeywords: Array<{ kw: string; grams: number }>;
}

const SLOT_OPTIONS: Array<{ value: PlannerMealType; label: string }> = [
  { value: "breakfast", label: "Pagi" },
  { value: "lunch", label: "Siang" },
  { value: "dinner", label: "Malam" },
  { value: "snack", label: "Camilan" },
];

function isPlannerMealType(value: unknown): value is PlannerMealType {
  return value === "breakfast" || value === "lunch" || value === "dinner" || value === "snack";
}

interface DukunganHariIniViewProps {
  profile: ProfileResponse;
  foods: FoodSummary[];
  checkin: MoodCheckinResponse;
  hideFoodRecommendations?: boolean;
  onEditCheckin: () => void;
  onOpenHistory: () => void;
  onBackToHub: () => void;
  onNavigate: (tab: DashboardTab) => void;
  onLogBreathing: (payload: {
    technique: "box_4_4_4_4" | "physiological_sigh" | "calm_4_7_8";
    planned_seconds: number;
    completed_seconds: number;
    completed: boolean;
  }) => Promise<void>;
  onSaveComfortMealPlan: (payload: {
    title: string;
    meal_type: "breakfast" | "lunch" | "dinner" | "snack";
    daily_budget: number;
    items: Array<{ food_id: string; portion_grams: number }>;
  }) => Promise<MealPlanResponse>;
  onSyncPlannerSlot?: (payload: PlannerSlotSyncPayload) => Promise<MealPlanResponse>;
}

const MOOD_LABELS: Record<string, string> = {
  happy: "Senang",
  calm: "Tenang",
  anxious: "Cemas",
  tired: "Lelah",
  overwhelmed: "Kewalahan",
  stressed: "Tertekan",
  low: "Rendah",
};

const WORKLOAD_LABELS: Record<number, string> = {
  1: "Ringan",
  2: "Ringan",
  3: "Sedang",
  4: "Berat",
  5: "Sangat Padat",
};

function getEnergyLabel(level: number | null): string {
  if (level === null || level === undefined) return "Tidak diisi";
  if (level >= 5) return "Sangat Berenergi";
  if (level === 4) return "Cukup Berenergi";
  if (level === 3) return "Biasa Saja";
  if (level === 2) return "Lelah";
  return "Sangat Lelah";
}

const FALLBACK_COMFORT_DISHES: FallbackComfortDish[] = [
  {
    key: "oat-pisang",
    title: "Oat Pisang Hangat",
    matchTag: "Hangat & Lembut",
    prepMinutes: 5,
    estPriceIdr: 9000,
    estKcal: 340,
    rationale:
      "Lembut di lambung dan mudah disiapkan saat tubuh butuh asupan hangat yang menenangkan.",
    image: "/images/menu-stres.jpg",
    ingredientsKeywords: [
      { kw: "oatmeal", grams: 200 },
      { kw: "pisang", grams: 100 },
    ],
  },
  {
    key: "nasi-tempe-bayam",
    title: "Nasi Tempe Bayam",
    matchTag: "Energi Stabil",
    prepMinutes: 10,
    estPriceIdr: 12000,
    estKcal: 490,
    rationale:
      "Kombinasi karbohidrat, protein nabati, dan sayur yang menjaga energi kuliah tanpa terasa berat.",
    image: "/images/hero-bowl.jpg",
    ingredientsKeywords: [
      { kw: "nasi putih", grams: 150 },
      { kw: "tempe", grams: 100 },
      { kw: "bayam", grams: 100 },
    ],
  },
  {
    key: "telur-roti",
    title: "Telur dan Roti Gandum",
    matchTag: "Cepat & Praktis",
    prepMinutes: 7,
    estPriceIdr: 11500,
    estKcal: 410,
    rationale:
      "Praktis saat jadwal padat; protein telur dan serat membantu menjaga kenyang lebih lama.",
    image: "/images/energi-stabil.jpg",
    ingredientsKeywords: [
      { kw: "telur", grams: 110 },
      { kw: "roti", grams: 80 },
    ],
  },
];

const BREATH_DURATIONS = [
  { minutes: 1, seconds: 60, label: "1 Menit", technique: "box_4_4_4_4" as const },
  { minutes: 2, seconds: 120, label: "2 Menit", technique: "calm_4_7_8" as const },
  { minutes: 3, seconds: 180, label: "3 Menit", technique: "physiological_sigh" as const },
];

export function DukunganHariIniView({
  profile,
  foods,
  checkin,
  hideFoodRecommendations = false,
  onEditCheckin,
  onOpenHistory,
  onBackToHub,
  onNavigate,
  onLogBreathing,
  onSaveComfortMealPlan,
  onSyncPlannerSlot,
}: DukunganHariIniViewProps) {
  const [breathPresetIdx, setBreathPresetIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [running, setRunning] = useState(false);
  const [breathCompleted, setBreathCompleted] = useState(false);

  const defaultSlot = useMemo<PlannerMealType>(() => {
    const suggested = checkin.support?.gentle_meal_suggestions?.[0]?.meal_type;
    if (isPlannerMealType(suggested)) return suggested;
    const hour = new Date().getHours();
    if (hour < 10) return "breakfast";
    if (hour < 15) return "lunch";
    if (hour < 18) return "snack";
    return "dinner";
  }, [checkin]);

  const [targetSlot, setTargetSlot] = useState<PlannerMealType>(defaultSlot);
  const [detailKey, setDetailKey] = useState<string | null>(null);
  const [savingDishKey, setSavingDishKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    setTargetSlot(defaultSlot);
    setDetailKey(null);
    setSaveError(null);
  }, [checkin.id, defaultSlot]);

  const activePreset = BREATH_DURATIONS[breathPresetIdx];

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setBreathCompleted(true);
          void onLogBreathing({
            technique: activePreset.technique,
            planned_seconds: activePreset.seconds,
            completed_seconds: activePreset.seconds,
            completed: true,
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, activePreset, onLogBreathing]);

  function selectDuration(idx: number) {
    setRunning(false);
    setBreathCompleted(false);
    setBreathPresetIdx(idx);
    setSecondsLeft(BREATH_DURATIONS[idx].seconds);
  }

  async function handleFinishEarly() {
    const elapsed = Math.max(15, activePreset.seconds - secondsLeft);
    setRunning(false);
    setBreathCompleted(true);
    setSecondsLeft(activePreset.seconds);
    await onLogBreathing({
      technique: activePreset.technique,
      planned_seconds: activePreset.seconds,
      completed_seconds: elapsed,
      completed: true,
    });
  }

  const userAllergens = useMemo(
    () => new Set(profile.allergies.map((a) => a.allergen_code.toLowerCase())),
    [profile.allergies]
  );

  const foodsById = useMemo(() => {
    const map = new Map<string, FoodSummary>();
    for (const f of foods) map.set(f.id, f);
    return map;
  }, [foods]);

  const safeFoods = useMemo(
    () =>
      foods.filter(
        (f) => !f.allergen_tags.some((t) => userAllergens.has(t.toLowerCase()))
      ),
    [foods, userAllergens]
  );

  const dishes = useMemo<DisplayDish[]>(() => {
    const raw = checkin.support?.gentle_meal_suggestions ?? [];
    if (raw.length > 0) {
      const usedImages = new Set<string>();
      return raw
        .filter((item) => Boolean(item?.suggestion?.trim()))
        .map((item, idx) => {
          const title = item.suggestion.trim();
          const structured = (item.ingredients ?? []).filter(
            (ing) => Boolean(ing?.food_id) && Number(ing.grams) > 0
          );
          let ingredients: DishIngredient[] = structured.map((ing) => ({
            food_id: ing.food_id,
            name: ing.name || foodsById.get(ing.food_id)?.name_id || "Bahan TKPI",
            grams: Math.round(Number(ing.grams)),
          }));

          if (ingredients.length === 0) {
            const tokens = title
              .toLowerCase()
              .split(/[^a-z0-9]+/)
              .filter((t) => t.length >= 3);
            const matchedIds = new Set<string>();
            const inferred: DishIngredient[] = [];
            for (const token of tokens) {
              const found = safeFoods.find(
                (f) => !matchedIds.has(f.id) && f.name_id.toLowerCase().includes(token)
              );
              if (found) {
                matchedIds.add(found.id);
                inferred.push({ food_id: found.id, name: found.name_id, grams: 120 });
                if (inferred.length >= 3) break;
              }
            }
            ingredients = inferred;
          }

          const matchedMetas = ingredients.map((ing) => {
            const found = foodsById.get(ing.food_id);
            return { tkpi_code: found?.tkpi_code ?? null, name_id: found?.name_id ?? ing.name };
          });
          const orderedMetas = [
            ...matchedMetas.filter(
              (m) => !(m.name_id || "").toLowerCase().startsWith("nasi")
            ),
            ...matchedMetas.filter((m) =>
              (m.name_id || "").toLowerCase().startsWith("nasi")
            ),
          ];

          let image = getComboPhoto(title, orderedMetas).src;
          if (usedImages.has(image)) {
            for (const meta of orderedMetas) {
              const candidate = getFoodPhoto({
                tkpiCode: meta.tkpi_code,
                nameId: meta.name_id,
              }).src;
              if (!usedImages.has(candidate)) {
                image = candidate;
                break;
              }
            }
          }
          usedImages.add(image);

          return {
            key: `${checkin.id}-${idx}-${title.slice(0, 24)}`,
            title,
            matchTag: item.match_tag?.trim() || "Menu Nyaman",
            prepMinutes:
              typeof item.prep_minutes === "number" && item.prep_minutes > 0
                ? Math.round(item.prep_minutes)
                : 10,
            estPriceIdr:
              typeof item.estimated_cost_idr === "number"
                ? Math.round(item.estimated_cost_idr)
                : null,
            estKcal:
              typeof item.estimated_kcal === "number"
                ? Math.round(item.estimated_kcal)
                : null,
            rationale:
              item.rationale?.trim() ||
              "Dipilih untuk mendukung ritme makanmu sesuai kondisi hari ini.",
            image,
            mealType: isPlannerMealType(item.meal_type) ? item.meal_type : undefined,
            generatedByLlm: Boolean(item.generated_by_llm),
            ingredients,
          };
        });
    }

    return FALLBACK_COMFORT_DISHES.filter((dish) => {
      const hasAllergen = dish.ingredientsKeywords.some(({ kw }) => {
        const matchedFood = foods.find((f) => f.name_id.toLowerCase().includes(kw));
        return matchedFood
          ? matchedFood.allergen_tags.some((t) => userAllergens.has(t.toLowerCase()))
          : false;
      });
      return !hasAllergen;
    }).map((dish) => ({
      key: dish.key,
      title: dish.title,
      matchTag: dish.matchTag,
      prepMinutes: dish.prepMinutes,
      estPriceIdr: dish.estPriceIdr,
      estKcal: dish.estKcal,
      rationale: dish.rationale,
      image: dish.image,
      generatedByLlm: false,
      ingredients: dish.ingredientsKeywords
        .map(({ kw, grams }) => {
          const matched = safeFoods.find((f) => f.name_id.toLowerCase().includes(kw));
          return matched ? { food_id: matched.id, name: matched.name_id, grams } : null;
        })
        .filter((x): x is DishIngredient => Boolean(x)),
    }));
  }, [checkin, foods, foodsById, safeFoods, userAllergens]);

  const activeSlotLabel =
    SLOT_OPTIONS.find((s) => s.value === targetSlot)?.label ?? "Siang";

  async function handleSaveDishToPlan(dish: DisplayDish) {
    setSavingDishKey(dish.key);
    setSaveError(null);
    try {
      const items = dish.ingredients
        .filter((ing) => Boolean(ing.food_id) && ing.grams > 0)
        .map((ing) => ({ food_id: ing.food_id, portion_grams: ing.grams }));

      if (items.length === 0 && (safeFoods[0] || foods[0])) {
        const fallback = safeFoods[0] || foods[0];
        items.push({ food_id: fallback.id, portion_grams: 150 });
      }
      if (items.length === 0) return;

      const dailyBudget = profile.active_budget?.daily_budget ?? 25000;
      if (onSyncPlannerSlot) {
        await onSyncPlannerSlot({
          meal_type: targetSlot,
          items,
          mode: "append",
          daily_budget: dailyBudget,
          openPlanner: true,
          bannerMessage: `${dish.title} ditambahkan ke Menu ${activeSlotLabel}.`,
        });
      } else {
        await onSaveComfortMealPlan({
          title: `Menu Nyaman: ${dish.title}`,
          meal_type: targetSlot,
          daily_budget: dailyBudget,
          items,
        });
        onNavigate("planner");
      }
    } catch {
      setSaveError("Gagal menambahkan menu ke Perencana Menu. Coba lagi sebentar ya.");
    } finally {
      setSavingDishKey(null);
    }
  }

  const formattedTime = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(
    secondsLeft % 60
  ).padStart(2, "0")}`;
  const phaseLabel = !running
    ? breathCompleted
      ? "Selesai"
      : "Siap"
    : secondsLeft % 10 < 4
      ? "Tarik Napas"
      : secondsLeft % 10 < 7
        ? "Tahan"
        : "Hembuskan";

  const highStress =
    checkin.stress_level >= 4 ||
    ["anxious", "stressed", "overwhelmed"].includes(checkin.mood_state);
  const lowEnergy =
    checkin.mood_state === "tired" ||
    (checkin.energy_level !== null && checkin.energy_level <= 2);
  const validationHeadline = highStress
    ? "Wajar sekali merasa berat saat banyak hal menumpuk."
    : checkin.mood_state === "low"
      ? "Tidak apa-apa kalau hari ini terasa sedikit lebih pelan."
      : lowEnergy
        ? "Tubuh dan pikiranmu sedang butuh napas dan asupan ringan."
        : checkin.mood_state === "happy"
          ? "Senang melihat harimu terasa lebih cerah hari ini."
          : checkin.mood_state === "calm"
            ? "Ritme yang tenang hari ini layak kamu jaga perlahan."
            : "Perasaanmu hari ini sepenuhnya valid.";
  const sectionEyebrow = highStress
    ? "Dukungan Saat Stres Kuliah"
    : checkin.mood_state === "happy" || checkin.mood_state === "calm"
      ? "Jaga Ritme & Keseimbanganmu"
      : "Dukungan untuk Kondisimu";
  const isAiTailored =
    Boolean(checkin.support?.llm_explanation_used) ||
    dishes.some((d) => d.generatedByLlm);

  return (
    <div className="flex flex-col gap-6">
      {/* Desktop Header */}
      <div className="hidden lg:flex items-center justify-between gap-4 rounded-3xl bg-white border border-[#D7E6DC] px-6 py-4 shadow-xs">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onBackToHub}
            aria-label="Kembali ke Ruang Tenang"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-1.5 text-xs text-[#53625A]">
              <button type="button" onClick={onBackToHub} className="hover:underline cursor-pointer">
                Ruang Tenang
              </button>
              <span>/</span>
              <button type="button" onClick={onEditCheckin} className="hover:underline cursor-pointer">
                Cek Kondisi
              </button>
              <span>/</span>
              <span className="text-[#26372F]">Dukungan Hari Ini</span>
            </div>
            <h2 className="font-display text-[22px] font-bold leading-[30px] text-[#26372F]">
              Dukungan untuk Hari Ini
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenHistory}
            className="rounded-full border border-[#D7E6DC] bg-white px-4 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            Riwayat Mood
          </button>
          <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D7E6DC] bg-[#365B48] text-sm font-display font-bold text-white">
            {(profile.full_name || "A").slice(0, 1).toUpperCase()}
          </span>
        </div>
      </div>

      {/* Mobile Header */}
      <div className="flex lg:hidden items-center justify-between gap-2 rounded-2xl bg-white border border-[#D7E6DC] px-3.5 py-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToHub}
            aria-label="Kembali"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h2 className="font-display text-base font-semibold text-[#26372F]">
              Dukungan untuk Hari Ini
            </h2>
            <p className="text-xs text-[#53625A]">Hari ini • Baru saja</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenHistory}
          className="rounded-full bg-[#E5F0E6] px-3 py-1 text-[11px] font-medium text-[#26372F]"
        >
          Riwayat
        </button>
      </div>

      {/* Ringkasan Check-in */}
      <section className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-6 shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <p className="hidden sm:block text-xs font-semibold text-[#365B48]">
              Kondisimu Saat Ini
            </p>
            <h3 className="font-display text-base sm:text-lg font-semibold text-[#26372F]">
              <span className="sm:hidden">Kondisimu Saat Ini</span>
              <span className="hidden sm:inline">Ringkasan Check-in</span>
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex rounded-full bg-[#F8FAF7] border border-[#D7E6DC] px-3 py-1 text-[11px] font-medium text-[#53625A]">
              Hari ini • Baru saja
            </span>
            <button
              type="button"
              onClick={onEditCheckin}
              className="rounded-full border border-[#D7E6DC] px-3 sm:px-4 py-1 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-[#365B48] hover:bg-[#F8FAF7] cursor-pointer"
            >
              <span className="sm:hidden">Ubah</span>
              <span className="hidden sm:inline">Ubah Check-in</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 sm:gap-4">
          <div className="rounded-[20px] bg-[#E5F0E6]/60 border border-[#D7E6DC] p-3 sm:p-4">
            <p className="text-xs text-[#53625A]">Suasana Hati</p>
            <p className="font-display text-base sm:text-[22px] font-semibold sm:font-bold text-[#26372F]">
              {MOOD_LABELS[checkin.mood_state] || checkin.mood_state}
            </p>
          </div>
          <div className="rounded-[20px] bg-[#DCEAF4] border border-[#D7E6DC] p-3 sm:p-4">
            <p className="text-xs text-[#53625A]">Tingkat Stres</p>
            <p className="font-display text-base sm:text-[22px] font-semibold sm:font-bold text-[#26372F]">
              {checkin.stress_level} / 5
            </p>
          </div>
          <div className="rounded-[20px] bg-[#F8FAF7] border border-[#D7E6DC] p-3 sm:p-4">
            <p className="text-xs text-[#53625A]">Beban Kuliah</p>
            <p className="font-display text-base sm:text-[22px] font-semibold sm:font-bold text-[#26372F]">
              {WORKLOAD_LABELS[checkin.academic_workload] || "Sedang"}
            </p>
          </div>
          <div className="rounded-[20px] bg-[#F8FAF7] border border-[#D7E6DC] p-3 sm:p-4">
            <p className="text-xs text-[#53625A]">Tingkat Energi</p>
            <p className="font-display text-base sm:text-[22px] font-semibold sm:font-bold text-[#26372F]">
              {getEnergyLabel(checkin.energy_level)}
            </p>
          </div>
        </div>
      </section>

      {/* Non-Clinical Safety Escalation if Crisis Triggered */}
      {checkin.support?.safety_escalation?.urgent_support_recommended && (
        <div className="rounded-3xl bg-[#FFEDEA] border border-[#BA1A1A] p-5 text-[#690005] flex flex-col gap-2">
          <p className="font-display text-base font-bold flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>Dukungan Darurat Tersedia</span>
          </p>
          <p className="text-sm">{checkin.support.safety_escalation.message}</p>
          <ul className="list-disc pl-5 text-xs font-semibold space-y-1">
            {checkin.support.safety_escalation.resources.map((res) => (
              <li key={res.name}>
                {res.name}: {res.contact}
              </li>
            ))}
          </ul>
          <p className="text-[11px] opacity-80">
            {checkin.support.safety_escalation.non_diagnostic_notice}
          </p>
        </div>
      )}

      {/* Validasi Perasaanmu Banner */}
      <section className="rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-5 sm:p-8 flex items-center gap-5">
        <div className="hidden sm:flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white border border-[#D7E6DC] text-[#365B48]">
          <Heart className="h-7 w-7" />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className="self-start rounded-full bg-white px-3 py-0.5 text-[11px] sm:text-xs font-semibold text-[#101D24]">
            Validasi Perasaanmu
          </span>
          <h3 className="font-display text-lg sm:text-[22px] font-semibold sm:font-bold text-[#26372F] leading-snug">
            {validationHeadline}
          </h3>
          <p className="text-xs sm:text-base text-[#53625A] leading-relaxed">
            {checkin.support?.validation_message ||
              "Kamu tidak harus menyelesaikan semuanya sekaligus sekarang. Kita mulai dari satu langkah kecil yang paling nyaman—makan sederhana atau ambil napas sejenak."}
          </p>
        </div>
      </section>

      {/* Main Recommendation Grid */}
      <div className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-semibold text-[#365B48]">{sectionEyebrow}</p>
          <h3 className="font-display text-lg sm:text-[22px] font-bold text-[#26372F]">
            Rekomendasi untuk Kondisimu Hari Ini
          </h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Comfort Meals */}
          {!hideFoodRecommendations && (
            <section className="lg:col-span-7 rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-8 shadow-xs flex flex-col gap-4">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div>
                  <h4 className="font-display text-base sm:text-lg font-semibold text-[#26372F]">
                    Pilihan Makanan Sesuai Kondisimu
                  </h4>
                  <p className="text-xs text-[#53625A]">
                    Disusun dari mood, stres, energi, sisa AKG, anggaran, dan bahan TKPI bebas
                    alergen profilmu.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E5F0E6] px-3 py-1 text-xs font-semibold text-[#26372F]">
                  {isAiTailored && <Sparkles className="h-3.5 w-3.5 text-[#365B48]" />}
                  {isAiTailored ? "Disusun AI untuk Kondisimu" : "Menu Nyaman"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] px-3 py-2">
                <span className="text-[11px] font-semibold text-[#53625A] mr-1">
                  Masukkan ke Menu:
                </span>
                {SLOT_OPTIONS.map((slot) => {
                  const active = targetSlot === slot.value;
                  return (
                    <button
                      key={slot.value}
                      type="button"
                      onClick={() => setTargetSlot(slot.value)}
                      className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-[#365B48] text-white"
                          : "bg-white border border-[#D7E6DC] text-[#26372F] hover:bg-[#E5F0E6]/60"
                      }`}
                    >
                      {slot.label}
                    </button>
                  );
                })}
              </div>

              {saveError && (
                <p className="rounded-2xl bg-[#FFEDEA] px-3.5 py-2 text-xs text-[#690005]">
                  {saveError}
                </p>
              )}

              <div className="flex flex-col gap-3">
                {dishes.map((dish) => {
                  const isSaving = savingDishKey === dish.key;
                  const showDetail = detailKey === dish.key;
                  const metaParts = [`${dish.prepMinutes} menit`];
                  if (dish.estPriceIdr !== null) {
                    metaParts.push(`Rp${dish.estPriceIdr.toLocaleString("id-ID")}`);
                  }
                  if (dish.estKcal !== null) {
                    metaParts.push(`${dish.estKcal} kkal`);
                  }
                  return (
                    <div
                      key={dish.key}
                      className="rounded-3xl bg-[#F8FAF7] border border-[#D7E6DC] p-3.5 sm:p-4 flex flex-col gap-2.5"
                    >
                      <div className="flex items-start sm:items-center gap-3.5 sm:gap-4">
                        <img
                          src={dish.image}
                          alt={dish.title}
                          className="h-16 w-16 sm:h-24 sm:w-24 shrink-0 rounded-2xl object-cover border border-[#D7E6DC]"
                        />
                        <div className="flex-1 min-w-0 flex flex-col gap-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h5 className="font-display text-base font-semibold text-[#26372F]">
                              {dish.title}
                            </h5>
                            <span className="rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[10px] font-semibold text-[#26372F]">
                              {dish.matchTag}
                            </span>
                          </div>
                          <p className="text-[11px] font-medium text-[#365B48]">
                            {metaParts.join(" • ")}
                          </p>
                          <p className="text-xs text-[#53625A] leading-[18px]">
                            {dish.rationale}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              disabled={savingDishKey !== null}
                              onClick={() => void handleSaveDishToPlan(dish)}
                              className="rounded-full bg-[#365B48] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-75 cursor-pointer"
                            >
                              {isSaving
                                ? "Menambahkan..."
                                : `Masukkan ke Menu ${activeSlotLabel}`}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDetailKey(showDetail ? null : dish.key)}
                              className="inline-flex rounded-full border border-[#D7E6DC] bg-white px-3.5 py-1.5 text-[11px] font-medium text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
                            >
                              {showDetail ? "Tutup Detail" : "Lihat Detail"}
                            </button>
                          </div>
                        </div>
                      </div>

                      {showDetail && (
                        <div className="rounded-2xl bg-white border border-[#D7E6DC] p-3 text-xs text-[#53625A]">
                          <strong className="text-[#26372F]">Komposisi TKPI:</strong>{" "}
                          {dish.ingredients.length > 0
                            ? dish.ingredients
                                .map((i) => `${i.name} (~${Math.round(i.grams)}g)`)
                                .join(" + ")
                            : dish.title}{" "}
                          • Diselaraskan dengan kondisi check-in terbarumu dan terverifikasi bebas
                          alergen profilmu.
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Right: Breathing Pause Widget */}
          <section
            className={`${
              hideFoodRecommendations ? "lg:col-span-12" : "lg:col-span-5"
            } rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-5 sm:p-8 flex flex-col items-center justify-between gap-4 text-center`}
          >
            <div className="flex flex-col items-center gap-1">
              <span className="rounded-full bg-white px-3 py-0.5 text-[11px] sm:text-xs font-semibold text-[#101D24]">
                Latihan Napas
              </span>
              <h4 className="font-display text-lg sm:text-[22px] font-semibold sm:font-bold text-[#26372F]">
                Ambil Jeda Sejenak
              </h4>
              <p className="hidden sm:block text-xs text-[#53625A] max-w-xs">
                Tarik napas 4 detik, tahan 4 detik, hembuskan perlahan 6 detik.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {BREATH_DURATIONS.map((d, idx) => (
                <button
                  key={d.minutes}
                  type="button"
                  onClick={() => selectDuration(idx)}
                  className={`rounded-full px-3 py-1 text-[11px] sm:text-xs font-semibold cursor-pointer ${
                    breathPresetIdx === idx
                      ? "bg-[#365B48] text-white"
                      : "bg-white border border-[#D7E6DC] text-[#26372F]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <div
              className={`flex h-36 w-36 sm:h-44 sm:w-44 flex-col items-center justify-center rounded-full bg-white border-4 border-[#789B82] shadow-xs transition-transform duration-1000 ${
                running ? "scale-105" : "scale-100"
              }`}
            >
              <span className="font-display text-base sm:text-lg font-semibold text-[#365B48]">
                {phaseLabel}
              </span>
              <span className="font-display text-[22px] font-bold text-[#26372F]">
                {formattedTime}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setBreathCompleted(false);
                  if (secondsLeft === 0) setSecondsLeft(activePreset.seconds);
                  setRunning((r) => !r);
                }}
                className="rounded-full bg-[#365B48] px-6 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
              >
                {running ? "Jeda" : "Mulai"}
              </button>
              <button
                type="button"
                onClick={() => selectDuration(breathPresetIdx)}
                className="rounded-full bg-white border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#26372F] cursor-pointer"
              >
                Ulangi
              </button>
              <button
                type="button"
                onClick={() => void handleFinishEarly()}
                className="rounded-full bg-white border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#26372F] cursor-pointer"
              >
                Akhiri
              </button>
              <button
                type="button"
                onClick={onBackToHub}
                className="hidden sm:inline-flex rounded-full px-3 py-2 text-xs font-semibold text-[#53625A] hover:text-[#26372F] cursor-pointer"
              >
                Lewati
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Langkah Berikutnya Footer Card */}
      <section className="rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-3">
        <div className="hidden sm:block">
          <h4 className="font-display text-base font-semibold text-[#26372F]">
            Langkah Berikutnya
          </h4>
          <p className="text-xs text-[#53625A]">Check-in kamu sudah tersimpan otomatis.</p>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBreathCompleted(false);
              setRunning(true);
            }}
            className="hidden sm:inline-flex rounded-full border border-[#D7E6DC] bg-white px-4 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            Coba Latihan Napas
          </button>
          <button
            type="button"
            onClick={() => onNavigate("planner")}
            className="rounded-full bg-[#E5F0E6] px-4 py-2.5 sm:py-2 text-xs font-semibold text-[#26372F] hover:bg-[#d7e8d9] cursor-pointer text-center"
          >
            Lihat Rekomendasi Menu
          </button>
          <button
            type="button"
            onClick={onOpenHistory}
            className="hidden sm:inline-flex rounded-full border border-[#D7E6DC] bg-white px-4 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            Lihat Riwayat Mood
          </button>
          <button
            type="button"
            onClick={onBackToHub}
            className="rounded-full bg-[#365B48] px-6 py-3 sm:py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer text-center"
          >
            Kembali ke Ruang Tenang
          </button>
        </div>
      </section>
    </div>
  );
}
