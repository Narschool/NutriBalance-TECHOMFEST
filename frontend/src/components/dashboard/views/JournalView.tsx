"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Camera,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  AKGTargetResponse,
  CustomFoodCreatePayload,
  DailyNutritionDetail,
  FoodCategoryItem,
  FoodSummary,
  MealResponse,
} from "@/lib/types";

interface JournalViewProps {
  selectedDate: string;
  onDateChange: (nextDate: string) => void;
  foods: FoodSummary[];
  categories: FoodCategoryItem[];
  meals: MealResponse[];
  daily: DailyNutritionDetail;
  akg: AKGTargetResponse;
  onSearchFoods: (q: string, categoryCode?: string) => Promise<void>;
  onCreateCustomFood: (payload: CustomFoodCreatePayload) => Promise<FoodSummary>;
  onCreateMeal: (payload: {
    meal_type: "breakfast" | "lunch" | "dinner" | "snack";
    consumed_date?: string;
    title: string;
    items: Array<{ food_id: string; portion_grams: number }>;
  }) => Promise<void>;
  onUpdateMealItem: (
    mealId: string,
    itemId: string,
    portionGrams: number,
  ) => Promise<void>;
  onDeleteMealItem: (
    mealId: string,
    itemId: string,
    mealItemCount: number,
  ) => Promise<void>;
  onOpenAiScan: () => void;
}

type MealSlotType = "breakfast" | "lunch" | "dinner" | "snack";
type SimPreset =
  | "normal"
  | "empty"
  | "full"
  | "breakfast_only"
  | "many_snacks"
  | "incomplete";

const MEAL_SLOTS: Array<{ type: MealSlotType; label: string }> = [
  { type: "breakfast", label: "Sarapan" },
  { type: "lunch", label: "Makan Siang" },
  { type: "dinner", label: "Makan Malam" },
  { type: "snack", label: "Camilan" },
];

const SIM_PRESETS: Array<{ id: SimPreset; label: string }> = [
  { id: "normal", label: "Normal" },
  { id: "empty", label: "Kosong" },
  { id: "full", label: "Semua Terisi" },
  { id: "breakfast_only", label: "Hanya Sarapan" },
  { id: "many_snacks", label: "Banyak Camilan" },
  { id: "incomplete", label: "Nutrisi Belum Lengkap" },
];

const QUICK_CHIPS: Array<{
  label: string;
  searchTerm: string;
  grams: number;
  fallbackTitle: string;
}> = [
  {
    label: "+ Nasi (150g)",
    searchTerm: "nasi putih",
    grams: 150,
    fallbackTitle: "Nasi Putih",
  },
  {
    label: "+ Tempe (60g)",
    searchTerm: "tempe",
    grams: 60,
    fallbackTitle: "Tempe",
  },
  {
    label: "+ Telur (1 btr)",
    searchTerm: "telur",
    grams: 55,
    fallbackTitle: "Telur Ayam",
  },
];

function getDefaultGrams(food: FoodSummary): number {
  const defUnit = food.serving_units?.find((u) => u.is_default) || food.serving_units?.[0];
  if (defUnit && defUnit.grams_per_unit > 0) {
    return Math.round(defUnit.grams_per_unit);
  }
  const lower = food.name_id.toLowerCase();
  if (lower.includes("nasi")) return 150;
  if (lower.includes("tempe")) return 60;
  if (lower.includes("tahu")) return 80;
  if (lower.includes("telur")) return 55;
  return 100;
}

function formatMealTime(isoString: string): string {
  try {
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return "12:00";
    return dt.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return "12:00";
  }
}

export function JournalView({
  selectedDate,
  onDateChange,
  foods,
  categories,
  meals,
  daily,
  akg,
  onSearchFoods,
  onCreateCustomFood,
  onCreateMeal,
  onUpdateMealItem,
  onDeleteMealItem,
  onOpenAiScan,
}: JournalViewProps) {
  const [query, setQuery] = useState("");
  const [targetMealType, setTargetMealType] = useState<MealSlotType>("lunch");
  const [simPreset, setSimPreset] = useState<SimPreset>("normal");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  // Mobile / Slot Quick Picker Modal
  const [pickerModalOpen, setPickerModalOpen] = useState(false);

  // Custom Food Modal
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customCategory, setCustomCategory] = useState(
    categories[0]?.code || "mixed_dishes",
  );
  const [customGrams, setCustomGrams] = useState("150");
  const [customKcal, setCustomKcal] = useState("");
  const [customProtein, setCustomProtein] = useState("");
  const [customCarbs, setCustomCarbs] = useState("");
  const [customFat, setCustomFat] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);
  const [savingCustom, setSavingCustom] = useState(false);

  // Portion Edit Modal
  const [editingItem, setEditingItem] = useState<{
    mealId: string;
    itemId: string;
    name: string;
    grams: number;
  } | null>(null);
  const [editGramsInput, setEditGramsInput] = useState("100");
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      void onSearchFoods(query.trim());
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const filteredFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = !q
      ? foods
      : foods.filter(
          (f) =>
            f.name_id.toLowerCase().includes(q) ||
            f.category_name_id.toLowerCase().includes(q),
        );
    return list.slice(0, 24);
  }, [foods, query]);

  const targetKcal = useMemo(() => {
    const energyTarget = daily.nutrients.find(
      (n) => n.nutrient_code === "energy_kcal",
    )?.target_amount;
    return energyTarget || akg.targets_json.energy_kcal || 2150;
  }, [daily, akg]);

  const realConsumedKcal = useMemo(() => {
    const summaryEnergy = daily.summary.totals.energy_kcal;
    if (typeof summaryEnergy === "number" && summaryEnergy >= 0) {
      return summaryEnergy;
    }
    return meals.reduce(
      (sum, m) => sum + (m.nutrition.nutrients.energy_kcal ?? 0),
      0,
    );
  }, [daily, meals]);

  // Simulated meals only shown if user picks a preview preset != "normal"
  const displayedMeals = useMemo<MealResponse[]>(() => {
    if (simPreset === "normal") return meals;
    if (simPreset === "empty") return [];

    const makeDemoItem = (
      id: string,
      name: string,
      grams: number,
      kcal: number,
      mealType: MealSlotType,
      time: string,
    ): MealResponse => ({
      id,
      meal_type: mealType,
      consumed_date: selectedDate,
      consumed_at: `${selectedDate}T${time}:00`,
      timezone: "Asia/Jakarta",
      entry_source: "manual",
      source_scan_id: null,
      title: name,
      notes: null,
      items: [
        {
          id: `${id}-item`,
          food_id: id,
          food_name_id: name,
          serving_unit_id: null,
          quantity: 1,
          portion_grams: grams,
          portion_uncertainty: "low",
          entry_source: "manual",
        },
      ],
      nutrition: {
        calculation_version: "preview",
        dataset_version_code: "TKPI-2020",
        nutrients: { energy_kcal: kcal },
        missing_nutrients: simPreset === "incomplete" ? ["iron_mg", "vitamin_c_mg"] : [],
        completeness_ratio: simPreset === "incomplete" ? 0.5 : 1,
      },
      created_at: `${selectedDate}T${time}:00`,
      updated_at: `${selectedDate}T${time}:00`,
    });

    if (simPreset === "breakfast_only") {
      return [makeDemoItem("sim-b1", "Roti Telur Rebus", 140, 290, "breakfast", "07:15")];
    }
    if (simPreset === "many_snacks") {
      return [
        makeDemoItem("sim-s1", "Pisang Raja", 100, 120, "snack", "10:15"),
        makeDemoItem("sim-s2", "Kacang Tanah Sangrai", 60, 315, "snack", "15:30"),
        makeDemoItem("sim-s3", "Jeruk Manis", 120, 54, "snack", "20:00"),
      ];
    }
    if (simPreset === "incomplete") {
      return [
        makeDemoItem("sim-inc1", "Nasi Putih Hangat", 150, 195, "lunch", "12:15"),
      ];
    }
    // "full"
    return [
      makeDemoItem("sim-f1", "Telur Rebus & Roti", 150, 310, "breakfast", "07:15"),
      makeDemoItem("sim-f2", "Nasi, Tempe & Bayam", 310, 411, "lunch", "12:30"),
      makeDemoItem("sim-f3", "Ikan Kembung & Nasi", 260, 480, "dinner", "19:00"),
      makeDemoItem("sim-f4", "Pisang Raja & Jeruk", 180, 175, "snack", "16:00"),
    ];
  }, [simPreset, meals, selectedDate]);

  const displayedKcal = useMemo(() => {
    if (simPreset === "normal") return realConsumedKcal;
    return displayedMeals.reduce(
      (sum, m) => sum + (m.nutrition.nutrients.energy_kcal ?? 0),
      0,
    );
  }, [simPreset, realConsumedKcal, displayedMeals]);

  async function handleQuickLogFood(
    food: FoodSummary,
    grams: number,
    slot: MealSlotType = targetMealType,
  ) {
    setSimPreset("normal");
    setBusyKey(food.id);
    setStatusNote(null);
    try {
      await onCreateMeal({
        meal_type: slot,
        consumed_date: selectedDate,
        title: food.name_id,
        items: [{ food_id: food.id, portion_grams: grams }],
      });
      const slotLabel =
        MEAL_SLOTS.find((s) => s.type === slot)?.label || "Jurnal";
      setStatusNote(`${food.name_id} (${grams}g) ditambahkan ke ${slotLabel}.`);
      setPickerModalOpen(false);
    } finally {
      setBusyKey(null);
    }
  }

  async function handleQuickChip(chip: (typeof QUICK_CHIPS)[number]) {
    setSimPreset("normal");
    const match =
      foods.find((f) =>
        f.name_id.toLowerCase().includes(chip.searchTerm.toLowerCase()),
      ) || foods[0];
    if (!match) return;
    await handleQuickLogFood(match, chip.grams, targetMealType);
  }

  async function handleCreateCustomSubmit(e: FormEvent) {
    e.preventDefault();
    const name = customName.trim();
    const grams = Math.max(10, Number(customGrams) || 100);
    if (name.length < 2) {
      setCustomError("Nama makanan minimal 2 karakter.");
      return;
    }

    const kcalNum = customKcal.trim() ? Number(customKcal) : null;
    const proteinNum = customProtein.trim() ? Number(customProtein) : null;
    const carbsNum = customCarbs.trim() ? Number(customCarbs) : null;
    const fatNum = customFat.trim() ? Number(customFat) : null;

    setSavingCustom(true);
    setCustomError(null);
    try {
      const factor = 100 / grams;
      const created = await onCreateCustomFood({
        name_id: name,
        category_code: customCategory || "mixed_dishes",
        serving_unit_code: "porsi",
        serving_grams: grams,
        energy_kcal_per_100g:
          kcalNum !== null ? Math.round(kcalNum * factor * 10) / 10 : null,
        protein_g_per_100g:
          proteinNum !== null ? Math.round(proteinNum * factor * 10) / 10 : null,
        carbs_g_per_100g:
          carbsNum !== null ? Math.round(carbsNum * factor * 10) / 10 : null,
        fat_g_per_100g:
          fatNum !== null ? Math.round(fatNum * factor * 10) / 10 : null,
        fiber_g_per_100g: null,
        iron_mg_per_100g: null,
        vitamin_c_mg_per_100g: null,
        estimated_price_idr_per_serving: null,
      });
      await handleQuickLogFood(created, grams, targetMealType);
      setCustomName("");
      setCustomKcal("");
      setCustomProtein("");
      setCustomCarbs("");
      setCustomFat("");
      setCustomModalOpen(false);
    } catch (err) {
      setCustomError(
        err instanceof Error
          ? err.message
          : "Gagal membuat makanan kustom.",
      );
    } finally {
      setSavingCustom(false);
    }
  }

  async function handleSavePortionEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    const nextGrams = Math.max(5, Number(editGramsInput) || editingItem.grams);
    setSavingEdit(true);
    try {
      await onUpdateMealItem(editingItem.mealId, editingItem.itemId, nextGrams);
      setEditingItem(null);
      setStatusNote(`Porsi ${editingItem.name} diperbarui menjadi ${nextGrams}g.`);
    } finally {
      setSavingEdit(false);
    }
  }

  function renderFoodPickerBody() {
    return (
      <div className="space-y-4">
        {/* Search Input */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#53625A]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nasi, tempe, tahu, pisang..."
            className="w-full rounded-full border border-[#D7E6DC] bg-[#F8FAF7] py-2.5 pl-10 pr-4 text-sm text-[#26372F] placeholder:text-[#6B7280] focus:border-[#365B48] focus:bg-white focus:outline-none"
          />
        </div>

        {/* Sering Dicatat */}
        <div>
          <p className="mb-1.5 text-[11px] font-medium text-[#53625A]">
            Sering Dicatat:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                disabled={busyKey !== null}
                onClick={() => void handleQuickChip(chip)}
                className="rounded-full bg-[#E5F0E6] px-3 py-1 text-xs font-semibold text-[#26372F] transition hover:bg-[#D7E6DC] disabled:opacity-50 cursor-pointer"
              >
                {chip.label}
              </button>
            ))}
          </div>
        </div>

        {/* TKPI Food Cards */}
        <div className="max-h-[430px] space-y-2 overflow-y-auto pr-1">
          {filteredFoods.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D7E6DC] bg-[#F8FAF7] p-5 text-center text-xs text-[#53625A]">
              Makanan tidak ditemukan. Gunakan{" "}
              <button
                type="button"
                onClick={() => {
                  setCustomName(query);
                  setCustomModalOpen(true);
                }}
                className="font-semibold text-[#365B48] underline"
              >
                + Buat Makanan Kustom
              </button>{" "}
              untuk menambahkannya.
            </div>
          ) : (
            filteredFoods.map((food) => {
              const defGrams = getDefaultGrams(food);
              const kcal =
                food.energy_kcal_per_100g != null
                  ? Math.round((food.energy_kcal_per_100g * defGrams) / 100)
                  : null;
              const isBusy = busyKey === food.id;
              return (
                <div
                  key={food.id}
                  className="flex items-center justify-between gap-2 rounded-[20px] border border-[#D7E6DC] bg-white px-3.5 py-2.5 transition hover:bg-[#F8FAF7]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#26372F]">
                      {food.name_id}
                    </p>
                    <p className="text-xs text-[#53625A]">
                      {defGrams}g •{" "}
                      {kcal !== null ? `${kcal} kkal` : "Kalori belum ada"} •{" "}
                      <span className="font-medium text-[#365B48]">
                        {food.dataset_version_code === "USER-CUSTOM"
                          ? "Kustom"
                          : "TKPI 2020"}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleQuickLogFood(food, defGrams)}
                    className="shrink-0 rounded-full bg-[#E5F0E6] px-3.5 py-1.5 text-xs font-semibold text-[#26372F] transition hover:bg-[#365B48] hover:text-white disabled:opacity-50 cursor-pointer"
                  >
                    {isBusy ? "..." : "+ Catat"}
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Desktop Top Header */}
      <div className="hidden lg:flex items-center justify-between gap-4 border-b border-[#D7E6DC] pb-4">
        <div>
          <p className="text-xs text-[#53625A]">
            Beranda / <span className="text-[#26372F]">Jurnal Makanan</span>
          </p>
          <h1 className="mt-0.5 font-display text-[22px] font-bold leading-[30px] text-[#26372F]">
            Jurnal Makanan Harian &amp; Input Manual
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => onDateChange(e.target.value)}
            aria-label="Pilih tanggal jurnal"
            className="rounded-full border border-[#D7E6DC] bg-white px-4 py-2 text-xs font-medium text-[#26372F] focus:border-[#365B48] focus:outline-none"
          />
          <button
            type="button"
            onClick={onOpenAiScan}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F0E6] px-4 py-2 text-xs font-semibold text-[#26372F] transition hover:bg-[#D7E6DC] cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" />
            Scan Foto
          </button>
        </div>
      </div>

      {/* Mobile Header */}
      <div className="flex lg:hidden items-center justify-between gap-3">
        <h1 className="font-display text-lg font-semibold text-[#26372F]">
          Jurnal Makanan
        </h1>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => onDateChange(e.target.value)}
            aria-label="Pilih tanggal jurnal"
            className="rounded-full border border-[#D7E6DC] bg-white px-2.5 py-1 text-[11px] font-medium text-[#26372F]"
          />
          <button
            type="button"
            onClick={onOpenAiScan}
            className="rounded-full bg-[#E5F0E6] px-3 py-1.5 text-xs font-semibold text-[#26372F]"
          >
            Scan Foto
          </button>
        </div>
      </div>

      {/* Mobile Green Intake Summary Card */}
      <div className="flex lg:hidden items-center justify-between gap-3 rounded-[24px] border border-[#D7E6DC] bg-[#E5F0E6] p-4">
        <div>
          <p className="text-xs text-[#53625A]">Asupan Hari Ini</p>
          <p className="font-display text-xl font-bold text-[#365B48]">
            {Math.round(displayedKcal).toLocaleString("id-ID")} /{" "}
            {Math.round(targetKcal).toLocaleString("id-ID")} kkal
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPickerModalOpen(true)}
          className="shrink-0 rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white"
        >
          + Catat
        </button>
      </div>

      {statusNote && (
        <div className="flex items-center justify-between rounded-2xl border border-[#D7E6DC] bg-[#E5F0E6]/70 px-4 py-2.5 text-xs font-medium text-[#26372F]">
          <span>{statusNote}</span>
          <button
            type="button"
            onClick={() => setStatusNote(null)}
            className="text-[#53625A] hover:text-[#26372F]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Card: Catat Makanan Manual (Desktop) */}
        <section className="hidden lg:flex lg:col-span-5 flex-col gap-4 rounded-[24px] border border-[#D7E6DC] bg-white p-6 shadow-xs">
          <div className="flex items-start justify-between gap-2">
            <h2 className="font-display text-lg font-semibold leading-6 text-[#26372F]">
              Catat Makanan
              <br />
              Manual
            </h2>
            <button
              type="button"
              onClick={() => setCustomModalOpen(true)}
              className="shrink-0 rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-3.5 py-1.5 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
            >
              + Makanan Kustom
            </button>
          </div>

          {renderFoodPickerBody()}
        </section>

        {/* Right Column: Total Summary + Simulation Bar + 4 Meal Slots */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Desktop Total Asupan Hari Ini Banner */}
          <div className="hidden lg:flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-[#D7E6DC] bg-[#E5F0E6] p-4">
            <div>
              <p className="text-xs font-semibold text-[#26372F]">
                Total Asupan Hari Ini
              </p>
              <p className="font-display text-[22px] font-bold leading-[30px] text-[#365B48]">
                {Math.round(displayedKcal).toLocaleString("id-ID")} /{" "}
                {Math.round(targetKcal).toLocaleString("id-ID")} kkal
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenAiScan}
                className="rounded-full border border-[#B8D4C2] bg-white px-4 py-2 text-xs font-semibold text-[#26372F] shadow-xs transition-all hover:bg-[#F1F7F3] hover:border-[#365B48] active:scale-[0.98] cursor-pointer"
              >
                Impor dari Scanner
              </button>

              <select
                value={targetMealType}
                onChange={(e) =>
                  setTargetMealType(e.target.value as MealSlotType)
                }
                aria-label="Pilih waktu makan tujuan"
                className="rounded-full border border-[#D7E6DC] bg-white px-4 py-2 text-xs font-semibold text-[#26372F] focus:border-[#365B48] focus:outline-none cursor-pointer"
              >
                <option value="breakfast">Masuk ke: Sarapan</option>
                <option value="lunch">Masuk ke: Makan Siang</option>
                <option value="dinner">Masuk ke: Makan Malam</option>
                <option value="snack">Masuk ke: Camilan</option>
              </select>
            </div>
          </div>

          {/* Simulasi Kondisi Filter Pills (Desktop) */}
          <div className="hidden lg:flex flex-wrap items-center gap-1.5 rounded-[20px] border border-[#D7E6DC] bg-white px-3.5 py-2.5">
            <span className="mr-1 text-[11px] font-medium text-[#53625A]">
              Simulasi Kondisi:
            </span>
            {SIM_PRESETS.map((preset) => {
              const active = simPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSimPreset(preset.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? "bg-[#E5F0E6] text-[#26372F] font-semibold"
                      : "border border-[#D7E6DC] bg-[#F8FAF7] text-[#26372F] hover:bg-[#E5F0E6]/60"
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {simPreset !== "normal" && (
            <div className="hidden lg:flex items-center justify-between rounded-2xl border border-[#C3DAE9] bg-[#DCEAF4] px-4 py-2 text-xs text-[#26372F]">
              <span>
                Mode pratinjau simulasi aktif (tidak mengubah data jurnalmu).
              </span>
              <button
                type="button"
                onClick={() => setSimPreset("normal")}
                className="font-semibold text-[#365B48] underline"
              >
                Kembali ke Normal
              </button>
            </div>
          )}

          {/* 4 Meal Slot Cards */}
          {MEAL_SLOTS.map((slot) => {
            const slotMeals = displayedMeals.filter(
              (m) => m.meal_type === slot.type,
            );
            const flatItems = slotMeals.flatMap((meal) => {
              const totalMealGrams = Math.max(
                1,
                meal.items.reduce((s, it) => s + it.portion_grams, 0),
              );
              const mealKcal = meal.nutrition.nutrients.energy_kcal;
              return meal.items.map((item) => {
                const foodMatch = foods.find((f) => f.id === item.food_id);
                const estKcal =
                  foodMatch?.energy_kcal_per_100g != null
                    ? Math.round(
                        (foodMatch.energy_kcal_per_100g * item.portion_grams) /
                          100,
                      )
                    : mealKcal != null
                      ? Math.round(
                          (mealKcal * item.portion_grams) / totalMealGrams,
                        )
                      : null;
                return {
                  mealId: meal.id,
                  mealItemCount: meal.items.length,
                  itemId: item.id,
                  name: item.food_name_id,
                  grams: Math.round(item.portion_grams),
                  kcal: estKcal,
                  time: formatMealTime(meal.consumed_at),
                };
              });
            });

            return (
              <section
                key={slot.type}
                className="rounded-[24px] border border-[#D7E6DC] bg-white p-4 sm:p-5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-[#26372F]">
                    {slot.label}
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetMealType(slot.type);
                      setPickerModalOpen(true);
                    }}
                    className="hidden sm:inline-flex items-center gap-1 rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-3.5 py-1.5 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    + Tambah Makanan
                  </button>
                </div>

                {flatItems.length === 0 ? (
                  <p className="text-xs leading-[18px] text-[#53625A]">
                    Belum ada catatan untuk {slot.label.toLowerCase()}.{" "}
                    <span className="hidden sm:inline">
                      Tidak apa-apa jika jadwal makanmu fleksibel hari ini.
                    </span>
                  </p>
                ) : (
                  <div className="divide-y divide-[#D7E6DC]">
                    {flatItems.map((row) => (
                      <div
                        key={row.itemId}
                        className="flex items-center justify-between gap-2 py-2 first:pt-1.5 last:pb-0 border-t border-[#D7E6DC] first:border-t"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[#26372F]">
                            {row.name}{" "}
                            <span className="hidden sm:inline font-normal text-[#53625A]">
                              (TKPI 2020)
                            </span>
                          </p>
                          <p className="text-xs text-[#53625A]">
                            {row.grams}g •{" "}
                            {row.kcal !== null
                              ? `${row.kcal} kkal`
                              : "Kalori N/A"}{" "}
                            •{" "}
                            <span className="sm:hidden">TKPI 2020</span>
                            <span className="hidden sm:inline">{row.time}</span>
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {simPreset === "normal" && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItem({
                                    mealId: row.mealId,
                                    itemId: row.itemId,
                                    name: row.name,
                                    grams: row.grams,
                                  });
                                  setEditGramsInput(String(row.grams));
                                }}
                                className="hidden sm:inline-flex rounded-full bg-white border border-[#B8D4C2] px-3 py-1 text-xs font-semibold text-[#26372F] shadow-xs transition-all hover:bg-[#E5F0E6] hover:border-[#365B48] active:scale-[0.98] cursor-pointer"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItem({
                                    mealId: row.mealId,
                                    itemId: row.itemId,
                                    name: row.name,
                                    grams: row.grams,
                                  });
                                  setEditGramsInput(String(row.grams));
                                }}
                                aria-label={`Edit porsi ${row.name}`}
                                className="sm:hidden p-1.5 text-[#53625A]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void onDeleteMealItem(
                                    row.mealId,
                                    row.itemId,
                                    row.mealItemCount,
                                  )
                                }
                                aria-label={`Hapus ${row.name}`}
                                className="rounded-lg p-1.5 text-[#53625A] transition hover:bg-red-50 hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {/* Add Food Modal (opened via Mobile "+ Catat" or "+ Tambah Makanan" on any slot) */}
      {pickerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4">
          <div className="w-full sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] border border-[#D7E6DC] bg-white p-5 sm:p-6 shadow-xl max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D7E6DC]">
              <div>
                <h3 className="font-display text-lg font-bold text-[#26372F]">
                  Tambah Makanan ke Jurnal
                </h3>
                <p className="text-xs text-[#53625A]">
                  Pilih waktu makan lalu ketuk + Catat
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPickerModalOpen(false)}
                className="rounded-full p-1.5 text-[#53625A] hover:bg-[#F8FAF7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {MEAL_SLOTS.map((slot) => (
                  <button
                    key={slot.type}
                    type="button"
                    onClick={() => setTargetMealType(slot.type)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                      targetMealType === slot.type
                        ? "bg-[#365B48] text-white"
                        : "border border-[#D7E6DC] bg-[#F8FAF7] text-[#53625A]"
                    }`}
                  >
                    {slot.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPickerModalOpen(false);
                  setCustomModalOpen(true);
                }}
                className="rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-3.5 py-1.5 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
              >
                + Makanan Kustom
              </button>
            </div>

            <div className="mt-4">{renderFoodPickerBody()}</div>
          </div>
        </div>
      )}

      {/* Create Custom Food Modal */}
      {customModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-[24px] border border-[#D7E6DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#26372F]">
                Buat Makanan Kustom
              </h3>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="rounded-full p-1.5 text-[#53625A] hover:bg-[#F8FAF7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomSubmit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#26372F]">
                  Nama Makanan
                </label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Mis. Nasi Telur Orak Arik"
                  className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Kategori
                  </label>
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm text-[#26372F] focus:outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat.code} value={cat.code}>
                        {cat.name_id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Berat Porsi (gram)
                  </label>
                  <input
                    type="number"
                    min={10}
                    required
                    value={customGrams}
                    onChange={(e) => setCustomGrams(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm text-[#26372F] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Energi / porsi (kkal)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={customKcal}
                    onChange={(e) => setCustomKcal(e.target.value)}
                    placeholder="Opsional"
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm text-[#26372F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Protein / porsi (g)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={customProtein}
                    onChange={(e) => setCustomProtein(e.target.value)}
                    placeholder="Opsional"
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm text-[#26372F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Karbo / porsi (g)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={customCarbs}
                    onChange={(e) => setCustomCarbs(e.target.value)}
                    placeholder="Opsional"
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm text-[#26372F] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Lemak / porsi (g)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={customFat}
                    onChange={(e) => setCustomFat(e.target.value)}
                    placeholder="Opsional"
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2 text-sm text-[#26372F] focus:outline-none"
                  />
                </div>
              </div>

              {customError && (
                <p className="text-xs font-medium text-red-600">{customError}</p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className="rounded-full border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#53625A]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingCustom}
                  className="inline-flex items-center gap-1 rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2B4A3A] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {savingCustom ? "Menyimpan..." : "Simpan & Catat"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Meal Item Portion Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-[24px] border border-[#D7E6DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#26372F]">
                Edit Porsi Makanan
              </h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-full p-1 text-[#53625A] hover:bg-[#F8FAF7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[#53625A]">{editingItem.name}</p>

            <form onSubmit={handleSavePortionEdit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#26372F]">
                  Berat Porsi (gram)
                </label>
                <input
                  type="number"
                  min={5}
                  max={2000}
                  required
                  value={editGramsInput}
                  onChange={(e) => setEditGramsInput(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm font-semibold text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-full border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#53625A]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2B4A3A] disabled:opacity-50"
                >
                  {savingEdit ? "Menyimpan..." : "Simpan Porsi"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
