"use client";

import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Camera, ChevronDown, Plus, Search, Trash2, X } from "lucide-react";
import type {
  CustomFoodCreatePayload,
  FoodCategoryItem,
  FoodSummary,
  MealResponse,
} from "@/lib/types";

interface DraftMealItem {
  localId: string;
  food: FoodSummary;
  serving_unit_id: string | null;
  unitLabel: string;
  quantity: number;
  portion_grams: number;
  estKcal: number;
  estProtein: number;
  estCarbs: number;
  estFat: number;
}

interface CatatMakananManualProps {
  initialMealType: MealResponse["meal_type"];
  initialDate: string;
  foods: FoodSummary[];
  categories: FoodCategoryItem[];
  onSearchFoods: (query: string, categoryCode: string) => Promise<void>;
  onCreateCustomFood?: (payload: CustomFoodCreatePayload) => Promise<FoodSummary>;
  onSaveMeal: (payload: {
    meal_type: MealResponse["meal_type"];
    consumed_date: string;
    consumed_at: string;
    title: string;
    items: Array<{
      food_id: string;
      serving_unit_id?: string | null;
      quantity?: number;
      portion_grams: number;
    }>;
  }) => Promise<void>;
  onCancel: () => void;
  onOpenAiScan: () => void;
}

const MEAL_TYPE_OPTIONS: Array<{ value: MealResponse["meal_type"]; label: string }> = [
  { value: "breakfast", label: "Sarapan" },
  { value: "lunch", label: "Makan Siang" },
  { value: "dinner", label: "Makan Malam" },
  { value: "snack", label: "Camilan" },
];

const SERVING_UNIT_OPTIONS = [
  { code: "porsi", label: "Porsi", defaultGrams: "150" },
  { code: "piring", label: "Piring", defaultGrams: "200" },
  { code: "mangkok", label: "Mangkok", defaultGrams: "250" },
  { code: "potong", label: "Potong", defaultGrams: "50" },
  { code: "butir", label: "Butir", defaultGrams: "55" },
  { code: "buah", label: "Buah", defaultGrams: "100" },
  { code: "gelas", label: "Gelas", defaultGrams: "220" },
  { code: "sendok_makan", label: "Sendok Makan", defaultGrams: "15" },
  { code: "gram", label: "Gram", defaultGrams: "100" },
];

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

const DEFAULT_TIME_BY_SLOT: Record<MealResponse["meal_type"], string> = {
  breakfast: "07:30",
  lunch: "12:30",
  dinner: "19:00",
  snack: "16:00",
};

export function CatatMakananManual({
  initialMealType,
  initialDate,
  foods,
  categories,
  onSearchFoods,
  onCreateCustomFood,
  onSaveMeal,
  onCancel,
  onOpenAiScan,
}: CatatMakananManualProps) {
  const [mealType, setMealType] = useState<MealResponse["meal_type"]>(initialMealType);
  const [consumedDate, setConsumedDate] = useState(initialDate);
  const [consumedTime, setConsumedTime] = useState(
    DEFAULT_TIME_BY_SLOT[initialMealType] || "12:30"
  );

  const [query, setQuery] = useState("");
  const [categoryCode, setCategoryCode] = useState("");
  const [selectedFoodId, setSelectedFoodId] = useState(foods[0]?.id || "");
  const [quantity, setQuantity] = useState(1);
  const [selectedUnitKey, setSelectedUnitKey] = useState("default");
  const [draftsBySlot, setDraftsBySlot] = useState<
    Record<MealResponse["meal_type"], DraftMealItem[]>
  >({
    breakfast: [],
    lunch: [],
    dinner: [],
    snack: [],
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const draftItems = draftsBySlot[mealType];
  const setDraftItems = (
    updater: DraftMealItem[] | ((prev: DraftMealItem[]) => DraftMealItem[])
  ) => {
    setDraftsBySlot((prevMap) => {
      const current = prevMap[mealType];
      const next = typeof updater === "function" ? updater(current) : updater;
      return { ...prevMap, [mealType]: next };
    });
  };

  // Custom Food Modal State
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customName, setCustomName] = useState("");
  const [customCategory, setCustomCategory] = useState("mixed_dishes");
  const [customUnitCode, setCustomUnitCode] = useState("porsi");
  const [customServingGrams, setCustomServingGrams] = useState("150");
  const [customEnergy, setCustomEnergy] = useState("");
  const [customProtein, setCustomProtein] = useState("");
  const [customCarbs, setCustomCarbs] = useState("");
  const [customFat, setCustomFat] = useState("");
  const [customFiber, setCustomFiber] = useState("");
  const [customIron, setCustomIron] = useState("");
  const [customVitC, setCustomVitC] = useState("");
  const [customPriceIdr, setCustomPriceIdr] = useState("");
  const [customSaving, setCustomSaving] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

  const selectedFood = useMemo(
    () => foods.find((f) => f.id === selectedFoodId) || foods[0] || null,
    [foods, selectedFoodId]
  );

  const unitChoices = useMemo(() => {
    const list: Array<{ key: string; serving_unit_id: string | null; label: string; gramsPerUnit: number }> = [];
    if (selectedFood?.serving_units && selectedFood.serving_units.length > 0) {
      for (const su of selectedFood.serving_units) {
        list.push({
          key: su.serving_unit_id,
          serving_unit_id: su.serving_unit_id,
          label: `${su.unit_name_id} (${su.grams_per_unit}g)`,
          gramsPerUnit: su.grams_per_unit,
        });
      }
    } else {
      list.push({
        key: "porsi_100",
        serving_unit_id: null,
        label: "Porsi",
        gramsPerUnit: 100,
      });
    }
    if (!list.some((item) => item.gramsPerUnit === 1 && item.label.toLowerCase().includes("gram"))) {
      list.push({
        key: "gram_1",
        serving_unit_id: null,
        label: "Gram",
        gramsPerUnit: 1,
      });
    }
    return list;
  }, [selectedFood]);

  const activeUnit = useMemo(() => {
    if (selectedUnitKey === "default") return unitChoices[0];
    return unitChoices.find((u) => u.key === selectedUnitKey) || unitChoices[0];
  }, [unitChoices, selectedUnitKey]);

  const equivalentGrams = Math.max(1, Math.round(quantity * activeUnit.gramsPerUnit));

  async function handleFilterChange(nextQ: string, nextCat: string) {
    setQuery(nextQ);
    setCategoryCode(nextCat);
    await onSearchFoods(nextQ, nextCat);
  }

  function handleSelectFood(food: FoodSummary) {
    setSelectedFoodId(food.id);
    setSelectedUnitKey("default");
    setQuantity(1);
  }

  function openCustomModal(prefillName = "") {
    setCustomName(prefillName.trim());
    setCustomCategory(categoryCode || categories[0]?.code || "mixed_dishes");
    setCustomUnitCode("porsi");
    setCustomServingGrams("150");
    setCustomEnergy("");
    setCustomProtein("");
    setCustomCarbs("");
    setCustomFat("");
    setCustomFiber("");
    setCustomIron("");
    setCustomVitC("");
    setCustomPriceIdr("");
    setCustomError(null);
    setCustomModalOpen(true);
  }

  async function handleCreateCustomSubmit(e: FormEvent) {
    e.preventDefault();
    if (!onCreateCustomFood) return;
    const trimmedName = customName.trim();
    if (trimmedName.length < 2) {
      setCustomError("Nama makanan minimal 2 karakter.");
      return;
    }
    const grams = Number(customServingGrams);
    if (!Number.isFinite(grams) || grams <= 0 || grams > 3000) {
      setCustomError("Berat 1 porsi harus antara 1 sampai 3000 gram.");
      return;
    }

    setCustomSaving(true);
    setCustomError(null);
    try {
      const created = await onCreateCustomFood({
        name_id: trimmedName,
        category_code: customCategory,
        serving_unit_code: customUnitCode,
        serving_grams: grams,
        energy_kcal_per_100g: parseOptionalNumber(customEnergy),
        protein_g_per_100g: parseOptionalNumber(customProtein),
        carbs_g_per_100g: parseOptionalNumber(customCarbs),
        fat_g_per_100g: parseOptionalNumber(customFat),
        fiber_g_per_100g: parseOptionalNumber(customFiber),
        iron_mg_per_100g: parseOptionalNumber(customIron),
        vitamin_c_mg_per_100g: parseOptionalNumber(customVitC),
        estimated_price_idr_per_serving: parseOptionalNumber(customPriceIdr),
      });

      const primaryUnit = created.serving_units?.[0] ?? null;
      const portionGrams = Math.max(1, Math.round(primaryUnit?.grams_per_unit ?? grams));
      const ratio = portionGrams / 100;

      setDraftItems((prev) => [
        ...prev,
        {
          localId: `${created.id}-${Date.now()}-${prev.length}`,
          food: created,
          serving_unit_id: primaryUnit?.serving_unit_id ?? null,
          unitLabel: `1 ${primaryUnit?.unit_name_id || customUnitCode}`,
          quantity: 1,
          portion_grams: portionGrams,
          estKcal: Math.round((created.energy_kcal_per_100g ?? 0) * ratio),
          estProtein: Number(((created.protein_g_per_100g ?? 0) * ratio).toFixed(1)),
          estCarbs: Number(((created.carbs_g_per_100g ?? 0) * ratio).toFixed(1)),
          estFat: Number(((created.fat_g_per_100g ?? 0) * ratio).toFixed(1)),
        },
      ]);
      setSelectedFoodId(created.id);
      setSelectedUnitKey("default");
      setQuantity(1);
      setCustomModalOpen(false);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : "Gagal menyimpan makanan custom.");
    } finally {
      setCustomSaving(false);
    }
  }

  function handleAddToDraft() {
    if (!selectedFood || equivalentGrams <= 0) return;
    const ratio = equivalentGrams / 100;
    const estKcal = Math.round((selectedFood.energy_kcal_per_100g ?? 0) * ratio);
    const estProtein = Number(((selectedFood.protein_g_per_100g ?? 0) * ratio).toFixed(1));
    const estCarbs = Number(((selectedFood.carbs_g_per_100g ?? 0) * ratio).toFixed(1));
    const estFat = Number(((selectedFood.fat_g_per_100g ?? 0) * ratio).toFixed(1));

    setDraftItems((prev) => [
      ...prev,
      {
        localId: `${selectedFood.id}-${Date.now()}-${prev.length}`,
        food: selectedFood,
        serving_unit_id: activeUnit.serving_unit_id,
        unitLabel: activeUnit.key === "gram_1" ? `${equivalentGrams} Gram` : `${quantity} ${activeUnit.label.split(" ")[0]}`,
        quantity,
        portion_grams: equivalentGrams,
        estKcal,
        estProtein,
        estCarbs,
        estFat,
      },
    ]);
    setErrorMsg(null);
  }

  const totalPreview = useMemo(() => {
    return draftItems.reduce(
      (acc, it) => ({
        kcal: acc.kcal + it.estKcal,
        protein: Number((acc.protein + it.estProtein).toFixed(1)),
        carbs: Number((acc.carbs + it.estCarbs).toFixed(1)),
        fat: Number((acc.fat + it.estFat).toFixed(1)),
      }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }, [draftItems]);

  const mealLabel =
    MEAL_TYPE_OPTIONS.find((m) => m.value === mealType)?.label || "Makan Siang";

  async function handleSave() {
    const itemsToSubmit =
      draftItems.length > 0
        ? draftItems
        : selectedFood
          ? [
              {
                localId: "quick",
                food: selectedFood,
                serving_unit_id: activeUnit.serving_unit_id,
                unitLabel: activeUnit.label,
                quantity,
                portion_grams: equivalentGrams,
                estKcal: 0,
                estProtein: 0,
                estCarbs: 0,
                estFat: 0,
              },
            ]
          : [];

    if (itemsToSubmit.length === 0) {
      setErrorMsg("Pilih minimal satu makanan terlebih dahulu.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    try {
      const isoConsumedAt = new Date(`${consumedDate}T${consumedTime}:00`).toISOString();
      const autoTitle = itemsToSubmit.map((i) => i.food.name_id).join(", ").slice(0, 140);
      await onSaveMeal({
        meal_type: mealType,
        consumed_date: consumedDate,
        consumed_at: isoConsumedAt,
        title: autoTitle,
        items: itemsToSubmit.map((i) => ({
          food_id: i.food.id,
          serving_unit_id: i.serving_unit_id,
          quantity: i.quantity,
          portion_grams: i.portion_grams,
        })),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan makanan.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-3.5 sm:px-6 sm:py-4 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            aria-label="Kembali ke Profil Gizi"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
              <button type="button" onClick={onCancel} className="hover:underline cursor-pointer">
                Profil Gizi
              </button>
              <span>/</span>
              <span className="text-[#26372F]">Catat Makanan Manual</span>
            </div>
            <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
              Catat Makanan Manual
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="rounded-full border border-[#D7E6DC] px-4 py-1.5 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
        >
          <span className="sm:hidden">Batal</span>
          <span className="hidden sm:inline">Batalkan</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-2xl bg-[#FFEDEA] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#690005]">
          {errorMsg}
        </div>
      )}

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Steps 1, 2, 3 */}
        <div className="lg:col-span-7 flex flex-col gap-5">
          {/* Step 1: Waktu Makan & Tanggal */}
          <section className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-6 shadow-xs flex flex-col gap-3.5">
            <h3 className="font-display text-xs sm:text-lg font-medium sm:font-semibold text-[#365B48] sm:text-[#26372F]">
              1. Waktu Makan &amp; Tanggal
            </h3>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MEAL_TYPE_OPTIONS.map((opt) => {
                const active = mealType === opt.value;
                const slotCount = draftsBySlot[opt.value].length;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setMealType(opt.value);
                      setConsumedTime(DEFAULT_TIME_BY_SLOT[opt.value]);
                      setErrorMsg(null);
                    }}
                    className={`rounded-[20px] px-3 py-2.5 text-xs font-semibold cursor-pointer transition-all active:scale-[0.98] inline-flex items-center justify-center gap-1.5 ${
                      active
                        ? "bg-[#365B48] border border-transparent text-white shadow-xs"
                        : slotCount > 0
                          ? "bg-[#E5F0E6] border border-transparent text-[#1D3B2C] hover:bg-[#d7e8d9]"
                          : "bg-white border border-[#D7E6DC] text-[#26372F] hover:bg-[#F8FAF7]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {slotCount > 0 && (
                      <span
                        className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold ${
                          active ? "bg-white text-[#365B48]" : "bg-[#365B48] text-white"
                        }`}
                      >
                        {slotCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#26372F]">Tanggal</label>
                <input
                  type="date"
                  value={consumedDate}
                  onChange={(e) => setConsumedDate(e.target.value)}
                  className="rounded-2xl border border-[#D7E6DC] bg-white px-3 py-2 text-xs sm:text-sm text-[#26372F]"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#26372F]">Waktu</label>
                <input
                  type="time"
                  value={consumedTime}
                  onChange={(e) => setConsumedTime(e.target.value)}
                  className="rounded-2xl border border-[#D7E6DC] bg-white px-3 py-2 text-xs sm:text-sm text-[#26372F]"
                />
              </div>
            </div>
          </section>

          {/* Step 2: Cari Makanan (TKPI 2020) */}
          <section className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="font-display text-xs sm:text-lg font-medium sm:font-semibold text-[#365B48] sm:text-[#26372F]">
                2. Cari Makanan (TKPI 2020)
              </h3>
              <div className="flex items-center gap-2 flex-wrap">
                {onCreateCustomFood && (
                  <button
                    type="button"
                    onClick={() => openCustomModal(query)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#365B48] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
                  >
                    <Plus className="h-3 w-3" />
                    <span>Buat Makanan Baru</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenAiScan}
                  className="inline-flex items-center gap-1 rounded-full bg-[#DCEAF4] px-3 py-1 text-[11px] font-semibold text-[#101D24] hover:opacity-90 cursor-pointer"
                >
                  <Camera className="h-3 w-3" />
                  <span>Scan Foto AI</span>
                </button>
                <span className="rounded-full bg-[#E5F0E6] px-3 py-1 text-[11px] font-medium text-[#26372F]">
                  {foods.length} Menu
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-8 relative">
                <Search className="absolute left-3.5 top-3 h-4 w-4 text-[#53625A]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => void handleFilterChange(e.target.value, categoryCode)}
                  placeholder="Cari nama, bahan, atau kategori..."
                  className="w-full rounded-[20px] border border-[#D7E6DC] bg-white pl-10 pr-4 py-2.5 text-xs sm:text-sm text-[#26372F] outline-hidden focus:border-[#365B48]"
                />
              </div>
              <div className="sm:col-span-4 relative">
                <select
                  value={categoryCode}
                  onChange={(e) => void handleFilterChange(query, e.target.value)}
                  aria-label="Filter kategori makanan"
                  className="w-full appearance-none rounded-[20px] border border-[#D7E6DC] bg-white pl-3.5 pr-8 py-2.5 text-xs text-[#26372F] outline-hidden cursor-pointer"
                >
                  <option value="">Semua Kategori</option>
                  {categories.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name_id}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-[#6B7280]" />
              </div>
            </div>

            {/* TKPI Food Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-0.5">
              {foods.length === 0 ? (
                <div className="col-span-full py-6 text-center flex flex-col items-center gap-3">
                  <p className="text-xs text-[#53625A]">
                    Makanan tidak ditemukan di katalog TKPI. Coba kata kunci lain atau buat menu
                    sendiri.
                  </p>
                  {onCreateCustomFood && (
                    <button
                      type="button"
                      onClick={() => openCustomModal(query)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>
                        Buat Makanan {query.trim() ? `"${query.trim()}"` : "Custom"}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                foods.map((food) => {
                  const isSelected = selectedFood?.id === food.id;
                  const isCustom =
                    food.dataset_version_code === "USER-CUSTOM" ||
                    food.tkpi_code.startsWith("USR-");
                  const kcalText =
                    food.energy_kcal_per_100g !== null && food.energy_kcal_per_100g !== undefined
                      ? `${Math.round(food.energy_kcal_per_100g)} kkal / 100g`
                      : "Kalori belum diisi";
                  return (
                    <button
                      key={food.id}
                      type="button"
                      onClick={() => handleSelectFood(food)}
                      className={`rounded-[20px] p-3 text-left flex sm:flex-col items-center sm:items-start justify-between gap-1 cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-[#E5F0E6]/60 border-2 border-[#365B48]"
                          : "bg-[#F8FAF7] border border-[#D7E6DC] hover:bg-[#E5F0E6]/30"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 w-full min-w-0">
                        <span className="text-xs font-semibold text-[#26372F] truncate">
                          {food.name_id}
                        </span>
                        {isCustom && (
                          <span className="shrink-0 rounded-full bg-[#DCEAF4] px-2 py-0.5 text-[10px] font-semibold text-[#101D24]">
                            Custom
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#365B48] sm:text-[#53625A] shrink-0">
                        <span className="hidden sm:inline">{food.category_name_id} • </span>
                        {kcalText}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {onCreateCustomFood && foods.length > 0 && (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#D7E6DC]/70 text-xs text-[#53625A]">
                <span>Tidak menemukan makanan atau jajananmu?</span>
                <button
                  type="button"
                  onClick={() => openCustomModal(query)}
                  className="rounded-full bg-[#E5F0E6] px-3.5 py-1.5 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white active:scale-[0.98] transition-all cursor-pointer shrink-0"
                >
                  + Input Makanan Custom
                </button>
              </div>
            )}

            {/* Mobile Inline Portion Selector (Matches Mobile Screenshot) */}
            <div className="sm:hidden pt-3 border-t border-[#D7E6DC] flex flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0.25}
                  max={2000}
                  step={0.5}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(0.25, Number(e.target.value)))}
                  aria-label="Jumlah porsi"
                  className="rounded-[20px] border border-[#D7E6DC] bg-white px-3 py-2 text-sm text-[#26372F]"
                />
                <select
                  value={selectedUnitKey}
                  onChange={(e) => setSelectedUnitKey(e.target.value)}
                  aria-label="Satuan porsi"
                  className="rounded-[20px] border border-[#D7E6DC] bg-white px-3 py-2 text-sm text-[#26372F]"
                >
                  {unitChoices.map((u) => (
                    <option key={u.key} value={u.key}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={handleAddToDraft}
                className="w-full rounded-full bg-[#E5F0E6] py-2.5 text-xs font-semibold text-[#26372F] cursor-pointer"
              >
                + Tambah Item ({equivalentGrams} g)
              </button>
            </div>
          </section>

          {/* Desktop Step 3: Atur Porsi & Satuan */}
          <section className="hidden sm:flex rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-6 flex-col gap-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-semibold text-[#26372F]">
                3. Atur Porsi &amp; Satuan
              </h3>
              <span className="text-xs font-semibold text-[#365B48]">
                {selectedFood?.name_id || "Pilih makanan"}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-3 items-end">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#26372F]">Jumlah</label>
                <input
                  type="number"
                  min={0.25}
                  max={2000}
                  step={0.5}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(0.25, Number(e.target.value)))}
                  className="rounded-[20px] border border-[#D7E6DC] bg-white px-3 py-2 text-sm text-[#26372F]"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-medium text-[#26372F]">Satuan</label>
                <select
                  value={selectedUnitKey}
                  onChange={(e) => setSelectedUnitKey(e.target.value)}
                  className="rounded-[20px] border border-[#D7E6DC] bg-white px-3 py-2 text-sm text-[#26372F]"
                >
                  {unitChoices.map((u) => (
                    <option key={u.key} value={u.key}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-[20px] border border-[#D7E6DC] bg-white px-3 py-2">
                <p className="text-[11px] text-[#53625A]">Setara Berat</p>
                <p className="font-display text-base font-semibold text-[#365B48]">
                  {equivalentGrams} g
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAddToDraft}
              className="self-start rounded-full bg-[#365B48] px-7 py-2.5 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
            >
              + Tambah ke Daftar Makan
            </button>
          </section>
        </div>

        {/* Right Summary Card */}
        <aside className="lg:col-span-5 rounded-3xl bg-[#DCEAF4] sm:bg-white border border-[#D7E6DC] p-4 sm:p-6 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#D7E6DC]">
            <div>
              <p className="hidden sm:block text-[11px] font-medium text-[#365B48]">
                Ringkasan Makanan Ini
              </p>
              <h3 className="font-display text-base sm:text-lg font-bold sm:font-semibold text-[#26372F]">
                <span className="sm:hidden">Daftar Makanan</span>
                <span className="hidden sm:inline">
                  {mealLabel} ({draftItems.length} item)
                </span>
              </h3>
            </div>
            <div className="flex items-center gap-3">
              <span className="sm:hidden font-display text-sm font-bold text-[#365B48]">
                {totalPreview.kcal} kkal
              </span>
              {draftItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDraftItems([])}
                  className="rounded-full bg-[#FFF8F6] border border-[#E6B8AF] px-3 py-1 text-[11px] font-semibold text-[#8C2D19] shadow-xs hover:bg-[#FFEDEA] hover:border-[#BA1A1A]/60 active:scale-[0.98] transition-all cursor-pointer"
                >
                  Kosongkan
                </button>
              )}
            </div>
          </div>

          {draftItems.length === 0 ? (
            <div className="rounded-[20px] bg-white sm:bg-[#F8FAF7] border border-[#D7E6DC] p-4 text-center text-xs text-[#53625A]">
              Tambahkan satu atau beberapa bahan TKPI untuk melihat total energi, protein, karbohidrat, dan lemak sebelum menyimpan.
            </div>
          ) : (
            <div className="flex flex-col gap-2 max-h-72 overflow-y-auto">
              {draftItems.map((item) => (
                <div
                  key={item.localId}
                  className="rounded-[20px] bg-white sm:bg-[#F8FAF7] border border-[#D7E6DC] p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#26372F] truncate">
                      {item.food.name_id}
                    </p>
                    <p className="text-xs text-[#53625A]">
                      {item.unitLabel} ({item.portion_grams} g) • {item.estKcal} kkal
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftItems((prev) => prev.filter((x) => x.localId !== item.localId))
                    }
                    className="rounded-full p-1.5 text-[#BA1A1A] hover:bg-[#FFEDEA] cursor-pointer text-xs font-semibold"
                  >
                    <Trash2 className="hidden sm:block h-4 w-4" />
                    <span className="sm:hidden">Hapus</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Total Preview */}
          <div className="hidden sm:flex rounded-[20px] bg-[#E5F0E6]/50 border border-[#D7E6DC] p-4 flex-col gap-2">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-[#26372F]">Total Estimasi Energi</span>
              <span className="font-display text-[22px] font-bold text-[#365B48]">
                {totalPreview.kcal} kkal
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#D7E6DC] text-xs text-[#53625A]">
              <span>
                Prot: <strong className="text-[#26372F]">{totalPreview.protein} g</strong>
              </span>
              <span>
                Karbo: <strong className="text-[#26372F]">{totalPreview.carbs} g</strong>
              </span>
              <span>
                Lemak: <strong className="text-[#26372F]">{totalPreview.fat} g</strong>
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="w-full rounded-full bg-[#365B48] py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer"
            >
              {saving ? "Menyimpan..." : `Simpan ${mealLabel} ke Profil Gizi`}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="hidden sm:block w-full rounded-full border border-[#D7E6DC] bg-white py-2.5 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
            >
              Batalkan
            </button>
          </div>
        </aside>
      </div>

      {/* Modal: Buat Makanan Baru */}
      {customModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="custom-food-modal-title"
        >
          <div className="w-full max-w-lg rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xl my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#D7E6DC]">
              <div>
                <h3
                  id="custom-food-modal-title"
                  className="font-display text-lg font-bold text-[#26372F]"
                >
                  Buat Makanan Baru
                </h3>
                <p className="text-xs text-[#53625A] mt-0.5">
                  Tambahkan menu warteg, masakan rumah, atau produk kemasan ke katalogmu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                aria-label="Tutup modal"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D7E6DC] text-[#53625A] hover:bg-[#F8FAF7] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {customError && (
              <div className="mt-3 rounded-2xl bg-[#FFEDEA] border border-[#BA1A1A]/30 px-3.5 py-2.5 text-xs font-medium text-[#690005]">
                {customError}
              </div>
            )}

            <form onSubmit={(e) => void handleCreateCustomSubmit(e)} className="mt-4 flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#26372F]">
                  Nama Makanan <span className="text-[#BA1A1A]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Contoh: Nasi Telur Pontianak / Es Kopi Susu Gula Aren"
                  className="rounded-2xl border border-[#D7E6DC] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#26372F] outline-hidden focus:border-[#365B48]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="flex flex-col gap-1 sm:col-span-1">
                  <label className="text-xs font-semibold text-[#26372F]">Kategori</label>
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="rounded-2xl border border-[#D7E6DC] bg-white px-3 py-2 text-xs text-[#26372F]"
                  >
                    {categories.map((cat) => (
                      <option key={cat.code} value={cat.code}>
                        {cat.name_id}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-[#26372F]">Satuan Porsi</label>
                  <select
                    value={customUnitCode}
                    onChange={(e) => {
                      const code = e.target.value;
                      setCustomUnitCode(code);
                      const found = SERVING_UNIT_OPTIONS.find((opt) => opt.code === code);
                      if (found) setCustomServingGrams(found.defaultGrams);
                    }}
                    className="rounded-2xl border border-[#D7E6DC] bg-white px-3 py-2 text-xs text-[#26372F]"
                  >
                    {SERVING_UNIT_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-[#26372F]">Berat / Satuan (g)</label>
                  <input
                    type="number"
                    min={1}
                    max={3000}
                    step={1}
                    required
                    value={customServingGrams}
                    onChange={(e) => setCustomServingGrams(e.target.value)}
                    className="rounded-2xl border border-[#D7E6DC] bg-white px-3 py-2 text-xs text-[#26372F]"
                  />
                </div>
              </div>

              <div className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-3.5 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#26372F]">
                    Nilai Gizi per 100g (Opsional)
                  </span>
                  <span className="text-[11px] text-[#53625A]">
                    Kosongkan jika belum tahu
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-[#53625A]">Energi (kkal)</label>
                    <input
                      type="number"
                      min={0}
                      max={950}
                      step="0.1"
                      placeholder="mis. 165"
                      value={customEnergy}
                      onChange={(e) => setCustomEnergy(e.target.value)}
                      className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs text-[#26372F]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-[#53625A]">Protein (g)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      placeholder="mis. 8.5"
                      value={customProtein}
                      onChange={(e) => setCustomProtein(e.target.value)}
                      className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs text-[#26372F]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-[#53625A]">Karbohidrat (g)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      placeholder="mis. 22"
                      value={customCarbs}
                      onChange={(e) => setCustomCarbs(e.target.value)}
                      className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs text-[#26372F]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-[#53625A]">Lemak (g)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      placeholder="mis. 5.5"
                      value={customFat}
                      onChange={(e) => setCustomFat(e.target.value)}
                      className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs text-[#26372F]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-[#53625A]">Serat (g)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      placeholder="n/a"
                      value={customFiber}
                      onChange={(e) => setCustomFiber(e.target.value)}
                      className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs text-[#26372F]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-[#53625A]">Zat Besi (mg)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      placeholder="n/a"
                      value={customIron}
                      onChange={(e) => setCustomIron(e.target.value)}
                      className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs text-[#26372F]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-[#53625A]">Vitamin C (mg)</label>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      step="0.1"
                      placeholder="n/a"
                      value={customVitC}
                      onChange={(e) => setCustomVitC(e.target.value)}
                      className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs text-[#26372F]"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] text-[#53625A]">Harga/Porsi (Rp)</label>
                    <input
                      type="number"
                      min={0}
                      max={500000}
                      step="500"
                      placeholder="mis. 12000"
                      value={customPriceIdr}
                      onChange={(e) => setCustomPriceIdr(e.target.value)}
                      className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs text-[#26372F]"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  className="rounded-full border border-[#D7E6DC] bg-white px-4 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={customSaving}
                  className="rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-60 cursor-pointer"
                >
                  {customSaving ? "Menyimpan..." : "Simpan & Tambah ke Daftar"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
