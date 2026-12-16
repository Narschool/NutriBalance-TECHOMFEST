"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Info,
  Pencil,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  AKGTargetResponse,
  FoodScanResponse,
  FoodSummary,
  MealResponse,
} from "@/lib/types";

export type ScanAnalysisPhase = "results" | "analysis" | "confirm";

interface ScanAnalysisStepProps {
  phase: ScanAnalysisPhase;
  onPhaseChange: (phase: ScanAnalysisPhase) => void;
  scan: FoodScanResponse;
  previewUrl: string | null;
  foods: FoodSummary[];
  akg: AKGTargetResponse;
  loading: boolean;
  confirmedMeal: MealResponse | null;
  onPatchItem: (
    scanId: string,
    itemId: string,
    payload: { matched_food_id?: string; corrected_grams?: number; is_selected?: boolean }
  ) => Promise<void>;
  onAddItem: (scanId: string, foodId: string, portionGrams: number) => Promise<void>;
  onConfirm: (payload: {
    meal_type: "breakfast" | "lunch" | "dinner" | "snack";
    consumed_date: string;
    consumed_at: string;
    title: string;
    notes?: string;
  }) => Promise<void>;
  onBackToUpload: () => void;
  onGoToProfilGizi: () => void;
  onOpenRecommendations?: () => void;
}

const MEAL_OPTIONS: Array<{ value: "breakfast" | "lunch" | "dinner" | "snack"; label: string }> = [
  { value: "breakfast", label: "Sarapan" },
  { value: "lunch", label: "Makan Siang" },
  { value: "dinner", label: "Makan Malam" },
  { value: "snack", label: "Camilan" },
];

function pctOfTarget(val: number | null | undefined, target: number | null | undefined): number {
  if (!val || !target || target <= 0) return 0;
  return Math.min(200, Math.round((val / target) * 100));
}

export function ScanAnalysisStep({
  phase,
  onPhaseChange,
  scan,
  previewUrl,
  foods,
  akg,
  loading,
  confirmedMeal,
  onPatchItem,
  onAddItem,
  onConfirm,
  onBackToUpload,
  onGoToProfilGizi,
  onOpenRecommendations,
}: ScanAnalysisStepProps) {
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editFoodId, setEditFoodId] = useState("");
  const [editGrams, setEditGrams] = useState(100);

  const [showAddModal, setShowAddModal] = useState(false);
  const [addFoodId, setAddFoodId] = useState(foods[0]?.id || "");
  const [addGrams, setAddGrams] = useState(100);

  const [simTeaInhibitor, setSimTeaInhibitor] = useState(false);
  const [simLimitedData, setSimLimitedData] = useState(false);

  const [mealType, setMealType] = useState<"breakfast" | "lunch" | "dinner" | "snack">(
    (scan.meal_type as "breakfast" | "lunch" | "dinner" | "snack") || "lunch"
  );
  const [consumedDate, setConsumedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [consumedTime, setConsumedTime] = useState("12:30");
  const [notes, setNotes] = useState("");

  const activeItems = useMemo(
    () => scan.detected_items.filter((it) => it.is_selected),
    [scan.detected_items]
  );

  const dishTitle = useMemo(() => {
    const names = activeItems.map((it) => {
      const fid = it.effective_food_id || it.matched_food_id;
      return foods.find((f) => f.id === fid)?.name_id || it.detected_name;
    });
    if (names.length === 0) return "Makanan Terdeteksi";
    if (names.length === 1) return names[0];
    return `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
  }, [activeItems, foods]);

  const totalGrams = useMemo(
    () => Math.round(activeItems.reduce((acc, it) => acc + it.effective_portion_grams, 0)),
    [activeItems]
  );

  const totals = scan.preliminary_nutrition?.totals || {};
  const sources = scan.preliminary_nutrition?.sources || {};
  const estEnergy = Math.round(Number(totals.energy_kcal ?? 0));

  const ironVal = Number(totals.iron_mg ?? 0);
  const vitCVal = Number(totals.vitamin_c_mg ?? 0);
  const hasIronVitCSynergy = ironVal > 0 && vitCVal > 0;

  function openEditItem(item: FoodScanResponse["detected_items"][number]) {
    setEditingItemId(item.id);
    setEditFoodId(item.effective_food_id || item.matched_food_id || foods[0]?.id || "");
    setEditGrams(Math.round(item.effective_portion_grams));
  }

  async function saveEditItem(itemId: string) {
    if (editGrams <= 0) return;
    await onPatchItem(scan.scan_id, itemId, {
      matched_food_id: editFoodId || undefined,
      corrected_grams: editGrams,
    });
    setEditingItemId(null);
  }

  async function handleAddNewIngredient() {
    if (!addFoodId || addGrams <= 0) return;
    await onAddItem(scan.scan_id, addFoodId, addGrams);
    setShowAddModal(false);
  }

  async function handleSaveToJournal() {
    const isoAt = new Date(`${consumedDate}T${consumedTime}:00`).toISOString();
    await onConfirm({
      meal_type: mealType,
      consumed_date: consumedDate,
      consumed_at: isoAt,
      title: dishTitle.slice(0, 140),
      notes: notes.trim() || undefined,
    });
  }

  // Confirmed Success Banner (after saving Step 6)
  if (confirmedMeal) {
    return (
      <div className="rounded-3xl bg-white border border-[#D7E6DC] p-6 sm:p-8 shadow-xs flex flex-col items-center text-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#E5F0E6] text-[#365B48]">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <div className="flex flex-col gap-1 max-w-md">
          <h2 className="font-display text-xl font-bold text-[#26372F]">
            Catatan Makanan Tersimpan ke Profil Gizi!
          </h2>
          <p className="text-xs sm:text-sm text-[#53625A]">
            {confirmedMeal.title || dishTitle} ({Math.round(Number(confirmedMeal.nutrition.nutrients.energy_kcal ?? estEnergy))} kkal) telah ditambahkan ke jurnal harianmu dan target AKG diperbarui.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onOpenRecommendations && (
            <button
              type="button"
              onClick={onOpenRecommendations}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>Rekomendasi Pemenuhan Nutrisi</span>
            </button>
          )}
          <button
            type="button"
            onClick={onGoToProfilGizi}
            className="rounded-full border border-[#365B48] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#365B48] hover:bg-[#E5F0E6]/50 cursor-pointer"
          >
            Lihat di Profil Gizi
          </button>
          <button
            type="button"
            onClick={onBackToUpload}
            className="rounded-full border border-[#D7E6DC] px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            Scan Foto Lain
          </button>
        </div>
      </div>
    );
  }

  // Step 4: Ini yang Kami Temukan!
  if (phase === "results") {
    return (
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToUpload}
              aria-label="Kembali"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
                <button type="button" onClick={onBackToUpload} className="hover:underline cursor-pointer">
                  Cek Nutrisi Foto
                </button>
                <span>/</span>
                <span className="text-[#26372F]">Hasil Pengenalan</span>
              </div>
              <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
                Ini yang Kami Temukan!
              </h2>
              <p className="hidden sm:block text-xs text-[#53625A]">
                Berikut estimasi makanan yang teridentifikasi dari fotomu.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1 rounded-full bg-[#E5F0E6] px-3.5 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#D7E6DC] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="sm:hidden">Bahan</span>
            <span className="hidden sm:inline">Tambahkan Bahan</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Photo + AI Transparency */}
          <div className="lg:col-span-5 rounded-3xl bg-white border border-[#D7E6DC] p-5 shadow-xs flex flex-col gap-4">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="Foto makanan yang dianalisis"
                className="h-52 sm:h-72 w-full rounded-[20px] object-cover border border-[#D7E6DC]"
              />
            ) : (
              <div className="h-52 sm:h-72 w-full rounded-[20px] bg-[#F8FAF7] border border-[#D7E6DC]" />
            )}

            <div className="rounded-[20px] bg-[#DCEAF4]/60 border border-[#D7E6DC] p-4 flex items-start gap-2.5">
              <Info className="h-4 w-4 text-[#365B48] mt-0.5 shrink-0" />
              <div className="flex flex-col gap-0.5">
                <span className="hidden sm:block text-xs font-semibold text-[#26372F]">
                  Transparansi Estimasi AI
                </span>
                <p className="text-xs leading-[18px] text-[#53625A]">
                  Tingkat keyakinan pengenalan hanya menunjukkan seberapa yakin sistem mengenali jenis bahan, bukan kepastian berat gramasi di piringmu.
                </p>
              </div>
            </div>
          </div>

          {/* Right Detected Items List */}
          <div className="lg:col-span-7 rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2 flex-wrap">
              <div>
                <h3 className="font-display text-lg font-semibold text-[#26372F]">
                  Makanan yang Terdeteksi
                </h3>
                <p className="hidden sm:block text-xs text-[#53625A]">
                  Periksa dan koreksi nama bahan atau estimasi porsinya sebelum melihat analisis gizi.
                </p>
                <span className="mt-2 inline-block rounded-full bg-[#E5F0E6] px-3 py-1 text-[11px] font-medium text-[#26372F]">
                  {activeItems.length} bahan
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="sm:hidden rounded-full bg-[#E5F0E6] px-3 py-1.5 text-[11px] font-semibold text-[#26372F] cursor-pointer"
              >
                + Tambahkan Bahan
              </button>
            </div>

            {scan.provider_name === "mock_vision" && (
              <div className="rounded-2xl bg-[#FFF6DF] border border-[#E9D19B] px-4 py-3 text-xs leading-[18px] text-[#5C4100]">
                <p className="font-semibold">
                  Mode Simulasi AI (Mock Vision) sedang aktif
                </p>
                <p className="mt-0.5">
                  Server backend belum dikonfigurasi dengan{" "}
                  <code className="rounded bg-white/70 px-1 font-mono">AI_VISION_PROVIDER</code>{" "}
                  dan{" "}
                  <code className="rounded bg-white/70 px-1 font-mono">VISION_API_KEY</code>{" "}
                  (Gemini / OpenAI / Anthropic / Ollama lokal), sehingga daftar makanan masih menggunakan
                  contoh standar. Kamu tetap dapat klik <strong>Edit</strong> atau{" "}
                  <strong>+ Tambahkan Bahan</strong> untuk menyesuaikan porsi &amp; bahan TKPI.
                </p>
              </div>
            )}

            {scan.warnings.length > 0 && (
              <div className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] px-3.5 py-2.5 text-xs text-[#53625A]">
                {scan.warnings[0]}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {activeItems.map((item) => {
                const effectiveFoodId = item.effective_food_id || item.matched_food_id;
                const matchedFood = foods.find((f) => f.id === effectiveFoodId);
                const displayName = matchedFood?.name_id || item.detected_name;
                const showAiRawLabel =
                  Boolean(matchedFood) &&
                  item.detected_name.trim().toLowerCase() !==
                    matchedFood!.name_id.trim().toLowerCase();
                const estItemKcal = matchedFood?.energy_kcal_per_100g
                  ? Math.round((matchedFood.energy_kcal_per_100g * item.effective_portion_grams) / 100)
                  : null;
                const isEditing = editingItemId === item.id;

                return (
                  <div
                    key={item.id}
                    className="rounded-[20px] bg-[#F8FAF7] border border-[#D7E6DC] p-3.5 sm:p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white border border-[#D7E6DC] text-xs font-bold text-[#365B48]">
                          {displayName.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-display text-sm sm:text-base font-semibold text-[#26372F]">
                              {displayName}
                            </span>
                            <span className="text-[11px] font-medium text-[#365B48]">
                              ({Math.round(item.identification_confidence * 100)}%)
                            </span>
                            {!matchedFood && (
                              <span className="rounded-full bg-[#FFF6DF] border border-[#E9D19B] px-2 py-0.5 text-[10px] font-semibold text-[#5C4100]">
                                Pilih padanan TKPI via Edit
                              </span>
                            )}
                          </div>
                          {showAiRawLabel && (
                            <p className="text-[11px] text-[#365B48]">
                              Terdeteksi AI: {item.detected_name}
                            </p>
                          )}
                          <p className="text-xs text-[#53625A]">
                            Estimasi porsi:{" "}
                            <strong className="text-[#26372F]">
                              {Math.round(item.effective_portion_grams)} g
                            </strong>
                            {estItemKcal !== null ? ` • ~${estItemKcal} kkal` : " • Pilih padanan TKPI untuk estimasi kkal"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditItem(item)}
                          className="inline-flex items-center gap-1 rounded-full bg-white border border-[#D7E6DC] px-3 py-1.5 text-[11px] font-medium text-[#365B48] hover:bg-[#E5F0E6] cursor-pointer"
                        >
                          <Pencil className="hidden sm:block h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() =>
                            void onPatchItem(scan.scan_id, item.id, { is_selected: false })
                          }
                          aria-label={`Hapus ${displayName}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-[#D7E6DC] text-[#53625A] hover:text-[#BA1A1A] hover:bg-[#FFEDEA] cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="pt-2 border-t border-[#D7E6DC] grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                        <div className="sm:col-span-7 flex flex-col gap-1">
                          <label className="text-[11px] font-medium text-[#53625A]">
                            Padanan TKPI 2020
                          </label>
                          <select
                            value={editFoodId}
                            onChange={(e) => setEditFoodId(e.target.value)}
                            className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs text-[#26372F]"
                          >
                            {foods.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name_id}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-3 flex flex-col gap-1">
                          <label className="text-[11px] font-medium text-[#53625A]">
                            Gramasi (g)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={3000}
                            value={editGrams}
                            onChange={(e) => setEditGrams(Number(e.target.value))}
                            className="rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#26372F]"
                          />
                        </div>
                        <div className="sm:col-span-2 flex gap-1.5">
                          <button
                            type="button"
                            disabled={loading}
                            onClick={() => void saveEditItem(item.id)}
                            className="flex-1 rounded-full bg-[#365B48] py-1.5 px-3 text-xs font-semibold text-white cursor-pointer"
                          >
                            Simpan
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 pt-2">
              <button
                type="button"
                onClick={onBackToUpload}
                className="w-full sm:w-auto rounded-full border border-[#D7E6DC] px-6 py-2.5 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
              >
                Kembali
              </button>
              <button
                type="button"
                disabled={activeItems.length === 0 || loading}
                onClick={() => onPhaseChange("analysis")}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-full bg-[#365B48] px-7 py-3 text-xs sm:text-sm font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-50 cursor-pointer"
              >
                <span>Lihat Analisis Nutrisi</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Add Ingredient Modal */}
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
            <div className="w-full max-w-md rounded-3xl bg-white border border-[#D7E6DC] p-6 shadow-xl flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h4 className="font-display text-base font-bold text-[#26372F]">
                  Tambahkan Bahan Makanan (TKPI 2020)
                </h4>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D7E6DC] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-col gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                    Pilih Bahan TKPI
                  </label>
                  <select
                    value={addFoodId}
                    onChange={(e) => setAddFoodId(e.target.value)}
                    className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2.5 text-xs text-[#26372F]"
                  >
                    {foods.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name_id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                    Estimasi Berat (gram)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={2000}
                    value={addGrams}
                    onChange={(e) => setAddGrams(Number(e.target.value))}
                    className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-2.5 text-xs text-[#26372F]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="rounded-full border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#26372F] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleAddNewIngredient()}
                  className="rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
                >
                  Tambahkan ke Hasil Scan
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Step 5: Analisis Kandungan Nutrisi
  if (phase === "analysis") {
    const energyTarget = akg.targets_json.energy_kcal || 2350;
    const energyPct = pctOfTarget(estEnergy, energyTarget);
    const macros = [
      { code: "protein_g", label: "Protein", target: akg.targets_json.protein_g || 65, bar: "#365B48" },
      { code: "carbs_g", label: "Karbohidrat", target: akg.targets_json.carbs_g || 340, bar: "#789B82" },
      { code: "fat_g", label: "Lemak", target: akg.targets_json.fat_g || 65, bar: "#7E5700" },
      { code: "fiber_g", label: "Serat", target: akg.targets_json.fiber_g || 32, bar: "#365B48" },
    ];
    const micros = [
      { code: "iron_mg", label: "Zat Besi (Fe)", unit: "mg", target: akg.targets_json.iron_mg || 9, digits: 1 },
      { code: "vitamin_c_mg", label: "Vitamin C", unit: "mg", target: akg.targets_json.vitamin_c_mg || 90, digits: 0 },
      { code: "calcium_mg", label: "Kalsium", unit: "mg", target: akg.targets_json.calcium_mg || 1000, digits: 0 },
      { code: "zinc_mg", label: "Zinc", unit: "mg", target: akg.targets_json.zinc_mg || 11, digits: 1 },
      { code: "vitamin_a_mcg", label: "Vitamin A", unit: "mcg", target: akg.targets_json.vitamin_a_mcg || 650, digits: 0 },
    ];

    return (
      <div className="flex flex-col gap-6">
        {/* Header */}
        <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onPhaseChange("results")}
              aria-label="Kembali ke hasil"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
                <span>Cek Nutrisi Foto</span>
                <span>/</span>
                <button
                  type="button"
                  onClick={() => onPhaseChange("results")}
                  className="hover:underline cursor-pointer"
                >
                  Hasil Pengenalan
                </button>
                <span>/</span>
                <span className="text-[#26372F]">Analisis Nutrisi</span>
              </div>
              <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
                <span className="sm:hidden">Analisis Nutrisi</span>
                <span className="hidden sm:inline">Analisis Kandungan Nutrisi</span>
              </h2>
              <p className="hidden sm:block text-xs text-[#53625A]">
                Kenali potensi kandungan gizi dari makanan yang kamu konsumsi.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setSimTeaInhibitor((v) => !v)}
              className={`hidden sm:inline-flex rounded-full px-3 py-1.5 text-[11px] font-semibold cursor-pointer border ${
                simTeaInhibitor
                  ? "bg-[#F1C98B] border-[#7E5700]/40 text-[#281900]"
                  : "bg-[#F8FAF7] border-[#D7E6DC] text-[#26372F]"
              }`}
            >
              Simulasi Teh (Inhibitor)
            </button>
            <button
              type="button"
              onClick={() => setSimLimitedData((v) => !v)}
              className={`hidden sm:inline-flex rounded-full px-3 py-1.5 text-[11px] font-semibold cursor-pointer border ${
                simLimitedData
                  ? "bg-[#DCEAF4] border-[#365B48]/40 text-[#101D24]"
                  : "bg-[#F8FAF7] border-[#D7E6DC] text-[#26372F]"
              }`}
            >
              Simulasi Data Terbatas
            </button>
            <button
              type="button"
              onClick={() => onPhaseChange("confirm")}
              className="sm:hidden rounded-full bg-[#365B48] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs active:scale-[0.98] cursor-pointer"
            >
              Simpan
            </button>
          </div>
        </div>

        {/* Summary Card */}
        <section className="rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={dishTitle}
                className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl object-cover border border-[#D7E6DC] shrink-0"
              />
            ) : (
              <div className="h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-[#E5F0E6] shrink-0" />
            )}
            <div className="flex flex-col gap-1">
              <span className="self-start rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#365B48]">
                Estimasi Deterministik • TKPI 2020 ({estEnergy} kkal)
              </span>
              <h3 className="font-display text-base sm:text-lg font-bold text-[#26372F]">
                {dishTitle}
              </h3>
              <p className="text-xs text-[#53625A]">
                Total estimasi sajian: ~{totalGrams} g • Kontribusi ~{energyPct}% target harian
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 shrink-0 flex-wrap justify-end">
            <button
              type="button"
              onClick={() => onPhaseChange("results")}
              className="rounded-full bg-white border border-[#B8D4C2] px-4 py-2 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#F1F7F3] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
            >
              Koreksi Bahan
            </button>
            {onOpenRecommendations && (
              <button
                type="button"
                onClick={onOpenRecommendations}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-4 py-2 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer group"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#365B48] group-hover:text-white transition-colors" />
                <span>Rekomendasi Makanan</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onPhaseChange("confirm")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] transition-all cursor-pointer"
            >
              <span>Lanjut Simpan Catatan</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>

        {/* A. Energi & Makronutrien */}
        <section className="rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-base sm:text-lg font-bold text-[#26372F]">
                <span className="sm:hidden">Energi &amp; Makronutrien</span>
                <span className="hidden sm:inline">A. Energi &amp; Makronutrien</span>
              </h3>
              <p className="hidden sm:block text-xs text-[#53625A]">
                Perbandingan estimasi asupan dari makanan ini terhadap target harian AKG 2019-mu.
              </p>
            </div>
            <div className="text-right">
              <p className="hidden sm:block text-[11px] text-[#53625A]">Total Estimasi Energi</p>
              <p className="font-display text-lg sm:text-2xl font-bold text-[#365B48]">
                {estEnergy} kkal
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {macros.map((m) => {
              const val = Math.round(Number(totals[m.code] ?? 0));
              const pct = pctOfTarget(val, m.target);
              return (
                <div
                  key={m.code}
                  className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-3.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#26372F]">{m.label}</span>
                    <span className="font-semibold text-[#365B48]">
                      {val} g / {Math.round(m.target)} g
                    </span>
                  </div>
                  <div className="hidden sm:block h-1.5 w-full rounded-full bg-[#E5F0E6] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, pct)}%`, backgroundColor: m.bar }}
                    />
                  </div>
                  <span className="text-[11px] text-[#53625A]">
                    Kontribusi: {pct}% target harian
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* B. Potensi Kandungan Mikronutrien */}
        <section className="rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-3">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#26372F]">
              <span className="sm:hidden">Potensi Kandungan Mikronutrien</span>
              <span className="hidden sm:inline">B. Potensi Kandungan Mikronutrien</span>
            </h3>
            <p className="hidden sm:block text-xs text-[#53625A]">
              Ditampilkan berdasarkan data komposisi pangan yang tersedia pada bahan terdeteksi.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {micros.map((m, idx) => {
              const rawVal = totals[m.code];
              const isUnavailable = simLimitedData && idx >= 3;
              const numVal =
                isUnavailable || rawVal === null || rawVal === undefined ? null : Number(rawVal);
              const pct = pctOfTarget(numVal, m.target);
              const itemSources = sources[m.code] || [];
              const sourceLabel = itemSources.length > 0 ? itemSources.slice(0, 2).join(" + ") : "TKPI";

              return (
                <div
                  key={m.code}
                  className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-3.5 flex sm:flex-col items-center sm:items-start justify-between gap-1"
                >
                  <span className="text-xs font-semibold text-[#26372F]">{m.label}</span>
                  <div className="text-right sm:text-left">
                    <p className="font-display text-sm sm:text-lg font-bold text-[#365B48]">
                      {numVal !== null
                        ? `${numVal.toFixed(m.digits)} ${m.unit}`
                        : "Tidak tersedia"}
                    </p>
                    <p className="text-[11px] text-[#53625A]">
                      {numVal !== null ? `${pct}% target • Sumber: ${sourceLabel}` : "Data TKPI tidak tersedia"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Synergy + Inhibitor + Personal Insight */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-3xl bg-[#E5F0E6]/60 border border-[#D7E6DC] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-3 py-1 text-xs font-semibold text-white">
                <Sparkles className="h-3.5 w-3.5" />
                <span>
                  {hasIronVitCSynergy ? "Nutrient Synergy Detected!" : "Sinergi Gizi Edukatif"}
                </span>
              </span>
              <span className="hidden sm:inline text-xs font-medium text-[#53625A]">
                Smart Nutrient Insights
              </span>
            </div>

            {hasIronVitCSynergy ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white border border-[#D7E6DC] px-3 py-1 text-xs font-semibold text-[#26372F]">
                    {(sources.iron_mg || ["Bayam & Tempe"]).slice(0, 2).join(" & ")} (Zat Besi Non-Heme)
                  </span>
                  <span className="text-xs font-bold text-[#365B48]">+</span>
                  <span className="rounded-full bg-[#F1C98B] px-3 py-1 text-xs font-semibold text-[#281900]">
                    {(sources.vitamin_c_mg || ["Jeruk"]).slice(0, 1).join("")} (Vitamin C)
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-[#26372F]">
                  Vitamin C dapat membantu meningkatkan penyerapan zat besi non-heme dari sumber pangan nabati yang ada di makanan ini.
                </p>
              </>
            ) : (
              <p className="text-xs leading-relaxed text-[#26372F]">
                Memadukan sumber zat besi nabati (seperti tempe dan bayam) dengan buah kaya Vitamin C (seperti jeruk manis) membantu penyerapan zat besi lebih optimal.
              </p>
            )}
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4">
            <div
              className={`rounded-3xl border p-5 flex flex-col gap-1.5 ${
                simTeaInhibitor
                  ? "bg-[#F1C98B]/40 border-[#7E5700]/40"
                  : "bg-white border-[#D7E6DC]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#26372F]">
                <ShieldAlert className="h-4 w-4 text-[#365B48]" />
                <span>Pemeriksaan Potensi Inhibitor</span>
              </div>
              <p className="text-xs text-[#53625A]">
                {simTeaInhibitor
                  ? "Simulasi Aktif: Teh/kopi mengandung polifenol & tanin yang dapat menghambat penyerapan zat besi non-heme. Beri jeda ~1 jam dari makan utama."
                  : "Tidak ada potensi inhibitor yang teridentifikasi dari data makanan ini."}
              </p>
            </div>

            <div className="hidden sm:flex rounded-3xl bg-[#DCEAF4]/70 border border-[#D7E6DC] p-5 flex-col gap-1.5">
              <p className="text-xs font-bold text-[#26372F]">Insight Personal (Profil AKG-mu)</p>
              <p className="text-xs text-[#53625A]">
                Menu ini berkontribusi sekitar <strong>{energyPct}%</strong> terhadap estimasi kebutuhan energi harianmu dan{" "}
                <strong>{pctOfTarget(Number(totals.protein_g ?? 0), akg.targets_json.protein_g || 65)}%</strong> kebutuhan protein harian.
              </p>
            </div>
          </div>
        </div>

        <div className="sm:hidden flex flex-col gap-2">
          {onOpenRecommendations && (
            <button
              type="button"
              onClick={onOpenRecommendations}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#E5F0E6] border border-[#8BB59A] py-3 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white active:scale-[0.98] transition-all cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-[#365B48]" />
              <span>Lihat Rekomendasi Makanan &amp; Nutrisi</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onPhaseChange("confirm")}
            className="w-full rounded-full bg-[#365B48] py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] transition-all cursor-pointer"
          >
            Lanjut Simpan Makanan
          </button>
        </div>
      </div>
    );
  }

  // Step 6: Simpan Catatan Makanan
  return (
    <div className="flex flex-col gap-6">
      <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 shadow-xs flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onPhaseChange("analysis")}
            aria-label="Kembali ke analisis"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
              <button
                type="button"
                onClick={() => onPhaseChange("analysis")}
                className="hover:underline cursor-pointer"
              >
                Analisis Nutrisi
              </button>
              <span>/</span>
              <span className="text-[#26372F]">Simpan Catatan</span>
            </div>
            <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
              Simpan Catatan Makanan
            </h2>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Ringkasan Makanan */}
        <section className="lg:col-span-6 rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#26372F]">
              Ringkasan Makanan
            </h3>
            <button
              type="button"
              onClick={() => onPhaseChange("results")}
              className="rounded-full bg-white border border-[#B8D4C2] px-3.5 py-1.5 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#E5F0E6] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
            >
              Edit Bahan
            </button>
          </div>

          {previewUrl && (
            <img
              src={previewUrl}
              alt={dishTitle}
              className="h-44 w-full rounded-[20px] object-cover border border-[#D7E6DC]"
            />
          )}

          <div className="flex items-baseline justify-between gap-2">
            <p className="font-display text-base sm:text-lg font-bold text-[#26372F]">{dishTitle}</p>
            <span className="font-display text-lg font-bold text-[#365B48] shrink-0">
              {estEnergy} kkal
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-2.5 text-center">
              <p className="text-[11px] text-[#53625A]">Protein</p>
              <p className="text-xs font-bold text-[#26372F]">
                {Math.round(Number(totals.protein_g ?? 0))} g
              </p>
            </div>
            <div className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-2.5 text-center">
              <p className="text-[11px] text-[#53625A]">Karbohidrat</p>
              <p className="text-xs font-bold text-[#26372F]">
                {Math.round(Number(totals.carbs_g ?? 0))} g
              </p>
            </div>
            <div className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-2.5 text-center">
              <p className="text-[11px] text-[#53625A]">Lemak</p>
              <p className="text-xs font-bold text-[#26372F]">
                {Math.round(Number(totals.fat_g ?? 0))} g
              </p>
            </div>
          </div>

          {hasIronVitCSynergy && (
            <div className="rounded-2xl bg-[#E5F0E6]/60 border border-[#D7E6DC] p-3 text-xs text-[#26372F]">
              <strong>Sinergi Nutrisi:</strong> Zat besi non-heme ({ironVal.toFixed(1)} mg) + Vitamin C ({Math.round(vitCVal)} mg) mendukung penyerapan zat besi.
            </div>
          )}
        </section>

        {/* Confirm Date/Time/Notes Form */}
        <section className="lg:col-span-6 rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-4">
          <div>
            <h3 className="font-display text-base sm:text-lg font-bold text-[#26372F]">
              Kapan kamu mengonsumsi makanan ini?
            </h3>
            <p className="hidden sm:block text-xs text-[#53625A]">
              Pilih waktu makan dan sesuaikan tanggal atau jamnya.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {MEAL_OPTIONS.map((opt) => {
              const active = mealType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setMealType(opt.value)}
                  className={`rounded-2xl px-4 py-2.5 text-xs font-semibold cursor-pointer ${
                    active
                      ? "bg-[#E5F0E6] border-2 border-[#365B48] text-[#26372F]"
                      : "bg-white border border-[#D7E6DC] text-[#26372F] hover:bg-[#F8FAF7]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[#26372F]">Tanggal</label>
              <input
                type="date"
                value={consumedDate}
                onChange={(e) => setConsumedDate(e.target.value)}
                className="rounded-2xl border border-[#D7E6DC] bg-white px-3 py-2 text-xs sm:text-sm text-[#26372F]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-[#26372F]">Waktu</label>
              <input
                type="time"
                value={consumedTime}
                onChange={(e) => setConsumedTime(e.target.value)}
                className="rounded-2xl border border-[#D7E6DC] bg-white px-3 py-2 text-xs sm:text-sm text-[#26372F]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-[#26372F]">
              Tambahkan catatan (opsional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Makan siang setelah kelas."
              className="rounded-2xl border border-[#D7E6DC] bg-white px-3.5 py-2.5 text-xs sm:text-sm text-[#26372F]"
            />
          </div>

          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleSaveToJournal()}
              className="w-full rounded-full bg-[#365B48] py-3.5 text-sm font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-60 cursor-pointer"
            >
              {loading ? "Menyimpan..." : "Simpan ke Jurnal Makanan"}
            </button>
            <button
              type="button"
              onClick={() => onPhaseChange("analysis")}
              className="w-full rounded-full border border-[#D7E6DC] py-2.5 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
            >
              Kembali ke Analisis
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
