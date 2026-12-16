"use client";

import { useState } from "react";
import {
  ArrowRight,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  History,
  Info,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type {
  AKGTargetResponse,
  DailyNutritionDetail,
  MealResponse,
  ProfileResponse,
} from "@/lib/types";

export type ProfilSubView =
  | "hub"
  | "manual"
  | "analisis"
  | "rekomendasi"
  | "riwayat"
  | "target-akg";

type ConditionPreview = "normal" | "kosong" | "sarapan" | "akg_incomplete";

interface ProfilGiziHubProps {
  selectedDate: string;
  onDateChange: (newDate: string) => void;
  profile: ProfileResponse;
  akg: AKGTargetResponse;
  daily: DailyNutritionDetail;
  meals: MealResponse[];
  onNavigateView: (view: ProfilSubView, presetMealType?: MealResponse["meal_type"]) => void;
  onDeleteMeal: (mealId: string) => Promise<void>;
  onDeleteMealItem: (mealId: string, itemId: string, mealItemCount: number) => Promise<void>;
  onUpdateMealItem: (mealId: string, itemId: string, portionGrams: number) => Promise<void>;
  onRefreshData?: () => Promise<void>;
}

const MEAL_GROUPS: Array<{ type: MealResponse["meal_type"]; label: string }> = [
  { type: "breakfast", label: "Sarapan" },
  { type: "lunch", label: "Makan Siang" },
  { type: "dinner", label: "Makan Malam" },
  { type: "snack", label: "Camilan" },
];

const MACRO_CONFIG = [
  { code: "protein_g", label: "Protein", shortLabel: "Protein", unit: "g", barColor: "#365B48" },
  { code: "carbs_g", label: "Karbohidrat", shortLabel: "Karbo", unit: "g", barColor: "#789B82" },
  { code: "fat_g", label: "Lemak", shortLabel: "Lemak", unit: "g", barColor: "#7E5700" },
  { code: "fiber_g", label: "Serat", shortLabel: "Serat", unit: "g", barColor: "#365B48" },
];

const MICRO_CONFIG = [
  { code: "iron_mg", label: "Zat Besi", shortLabel: "Fe", unit: "mg" },
  { code: "vitamin_c_mg", label: "Vitamin C", shortLabel: "Vit C", unit: "mg" },
  { code: "calcium_mg", label: "Kalsium", shortLabel: "Ca", unit: "mg" },
  { code: "zinc_mg", label: "Zinc", shortLabel: "Zn", unit: "mg" },
  { code: "vitamin_a_mcg", label: "Vitamin A", shortLabel: "Vit A", unit: "mcg" },
];

function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

function formatTimeHHMM(isoString: string): string {
  try {
    const dt = new Date(isoString);
    return dt.toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch {
    return "12:00";
  }
}

function formatNum(val: number | null | undefined, digits = 0): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return val.toLocaleString("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function ProfilGiziHub({
  selectedDate,
  onDateChange,
  profile,
  akg,
  daily,
  meals,
  onNavigateView,
  onDeleteMeal,
  onDeleteMealItem,
  onUpdateMealItem,
  onRefreshData,
}: ProfilGiziHubProps) {
  const [condition, setCondition] = useState<ConditionPreview>("normal");
  const [editingMeal, setEditingMeal] = useState<MealResponse | null>(null);
  const [editGrams, setEditGrams] = useState<Record<string, number>>({});
  const [busyAction, setBusyAction] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  async function handleManualRefresh() {
    if (!onRefreshData) return;
    setRefreshing(true);
    try {
      await onRefreshData();
    } finally {
      setRefreshing(false);
    }
  }

  const profileIncomplete =
    condition === "akg_incomplete" ||
    profile.age_years === null ||
    profile.biological_sex === null;

  // Derived view state supporting preview toggles while preserving Normal as live backend data
  const visibleMeals =
    condition === "kosong"
      ? []
      : condition === "sarapan"
        ? meals.filter((m) => m.meal_type === "breakfast")
        : meals;

  const getIntakeAndTarget = (code: string, fallbackTarget: number) => {
    const found = daily.nutrients.find((n) => n.nutrient_code === code);
    const target = profileIncomplete
      ? null
      : (akg.targets_json[code] ?? found?.target_amount ?? fallbackTarget);

    if (condition === "kosong") {
      return { intake: 0, target, pct: 0, remaining: target ?? 0 };
    }
    if (condition === "sarapan") {
      const bfSum = visibleMeals.reduce(
        (acc, m) => acc + (Number(m.nutrition.nutrients[code] ?? 0) || 0),
        0
      );
      const pct = target && target > 0 ? Math.min(100, Math.round((bfSum / target) * 100)) : 0;
      const rem = target ? Math.max(0, target - bfSum) : 0;
      return { intake: bfSum, target, pct, remaining: rem };
    }
    const rawIntake =
      found?.intake_amount !== undefined && found?.intake_amount !== null
        ? found.intake_amount
        : daily.summary.totals[code] !== undefined && daily.summary.totals[code] !== null
          ? daily.summary.totals[code]
          : 0;
    const intake = Number(rawIntake ?? 0);
    const pct =
      target && target > 0
        ? Math.round((intake / target) * 100)
        : 0;
    const rem =
      target && target > 0
        ? Math.max(0, target - intake)
        : 0;
    return { intake, target, pct, remaining: rem };
  };

  const energy = getIntakeAndTarget("energy_kcal", 2000);

  function openEditModal(meal: MealResponse) {
    const initial: Record<string, number> = {};
    for (const item of meal.items) {
      initial[item.id] = Math.round(item.portion_grams);
    }
    setEditGrams(initial);
    setEditingMeal(meal);
  }

  async function handleSaveEditModal() {
    if (!editingMeal) return;
    setBusyAction(true);
    try {
      for (const item of editingMeal.items) {
        const nextGrams = editGrams[item.id];
        if (nextGrams && nextGrams > 0 && Math.abs(nextGrams - item.portion_grams) >= 0.5) {
          await onUpdateMealItem(editingMeal.id, item.id, nextGrams);
        }
      }
      setEditingMeal(null);
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Page Sub-Header Bar (Matches Profil Gizi Design) */}
      <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 sm:py-5 shadow-xs flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg sm:text-[22px] font-bold text-[#26372F] leading-tight">
              Profil Gizi
            </h2>
            <p className="text-xs text-[#53625A]">
              Pantau asupan nutrisi dan penuhi kebutuhan gizimu setiap hari.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Date Navigator */}
            <div className="inline-flex items-center gap-1 rounded-full bg-[#F8FAF7] border border-[#D7E6DC] px-1.5 py-1">
              <button
                type="button"
                onClick={() => onDateChange(shiftIsoDate(selectedDate, -1))}
                aria-label="Tanggal sebelumnya"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#26372F] hover:bg-white cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <label className="inline-flex items-center gap-1.5 px-2 text-xs font-semibold text-[#26372F]">
                <Calendar className="h-3.5 w-3.5 text-[#365B48] hidden sm:inline" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) onDateChange(e.target.value);
                  }}
                  aria-label="Pilih tanggal"
                  className="bg-transparent text-[11px] sm:text-xs font-semibold text-[#26372F] outline-hidden cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={() => onDateChange(shiftIsoDate(selectedDate, 1))}
                aria-label="Tanggal berikutnya"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[#26372F] hover:bg-white cursor-pointer"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigateView("manual", "lunch")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-4 py-2 sm:px-5 sm:py-2.5 text-[11px] sm:text-xs font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] cursor-pointer transition-all"
            >
              <Plus className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span className="sm:hidden">Catat</span>
              <span className="hidden sm:inline">Catat Makanan</span>
            </button>
          </div>
        </div>

        {/* Sub-view Action Buttons */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => onNavigateView("analisis")}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#E5F0E6] border border-[#9EC0AA] px-4 py-2 text-[11px] sm:text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] cursor-pointer transition-all"
            >
              <BarChart3 className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Analisis Harian</span>
              <span className="hidden sm:inline">Analisis Gizi Harian</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView("rekomendasi")}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#365B48] border border-[#365B48] px-4 py-2 text-[11px] sm:text-xs font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] cursor-pointer transition-all"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="sm:hidden">Rekomendasi</span>
              <span className="hidden sm:inline">Rekomendasi Pemenuhan Nutrisi</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView("riwayat")}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white border border-[#B8D4C2] px-4 py-2 text-[11px] sm:text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#F1F7F3] hover:border-[#365B48] active:scale-[0.98] cursor-pointer transition-all"
            >
              <History className="h-3.5 w-3.5 shrink-0 text-[#365B48]" />
              <span className="sm:hidden">Riwayat</span>
              <span className="hidden sm:inline">Riwayat Asupan Gizi</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateView("target-akg")}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white border border-[#B8D4C2] px-4 py-2 text-[11px] sm:text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#F1F7F3] hover:border-[#365B48] active:scale-[0.98] cursor-pointer transition-all"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#365B48]" />
              <span className="sm:hidden">Target AKG</span>
              <span className="hidden sm:inline">Atur Target AKG</span>
            </button>
          </div>

          {/* Condition Preview Bar */}
          <div className="hidden sm:flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-[#53625A] mr-1">Kondisi:</span>
            {(
              [
                { id: "normal", label: "Normal" },
                { id: "kosong", label: "Kosong" },
                { id: "sarapan", label: "Hanya Sarapan" },
                { id: "akg_incomplete", label: "AKG Belum Lengkap" },
              ] as const
            ).map((opt) => {
              const active = condition === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCondition(opt.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                    active
                      ? "bg-[#365B48] text-white"
                      : "bg-[#F8FAF7] border border-[#D7E6DC] text-[#26372F] hover:bg-[#E5F0E6]/60"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {profileIncomplete && (
        <div className="rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Info className="h-4 w-4 text-[#101D24] mt-0.5 shrink-0" />
            <p className="text-xs leading-[18px] text-[#101D24]">
              Profil antropometri AKG 2019 belum lengkap. Lengkapi usia, jenis kelamin biologis, berat, dan tinggi agar target harian terhitung akurat.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateView("target-akg")}
            className="shrink-0 self-start sm:self-auto rounded-full bg-[#365B48] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            Lengkapi Target AKG
          </button>
        </div>
      )}

      {/* Ringkasan Asupan Hari Ini */}
      <section className="rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-8 shadow-xs flex flex-col gap-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="text-[11px] sm:text-xs font-semibold text-[#365B48]">
                Ringkasan Asupan Hari Ini
              </span>
              {onRefreshData && (
                <button
                  type="button"
                  disabled={refreshing}
                  onClick={() => void handleManualRefresh()}
                  title="Sinkronkan ulang dari backend"
                  className="inline-flex items-center gap-1 rounded-full border border-[#D7E6DC] bg-[#F8FAF7] px-2 py-0.5 text-[10px] font-medium text-[#53625A] hover:bg-[#E5F0E6] hover:text-[#26372F] cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
                  <span>{refreshing ? "Menyinkronkan..." : "Segarkan"}</span>
                </button>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-display text-2xl sm:text-[22px] font-bold text-[#26372F]">
                {formatNum(energy.intake)} <span className="font-normal sm:font-bold text-lg sm:text-[22px]">/ {energy.target ? `${formatNum(energy.target)} kkal` : "Belum diatur"}</span>
              </p>
              <span className="sm:hidden text-xs font-semibold text-[#365B48]">
                Sisa {formatNum(energy.remaining)} kkal
              </span>
            </div>
            <p className="text-xs text-[#53625A]">
              Estimasi asupan dari {condition === "kosong" ? 0 : visibleMeals.length} catatan makan yang sudah kamu catat hari ini.
            </p>
          </div>

          {/* Desktop Sisa + Persentase cards */}
          <div className="hidden sm:flex items-center gap-3 shrink-0">
            <div className="rounded-[20px] bg-[#E5F0E6]/60 border border-[#D7E6DC] px-4 py-2 text-right">
              <p className="text-xs text-[#53625A]">Sisa Kebutuhan</p>
              <p className="font-display text-lg font-semibold text-[#365B48]">
                {energy.target ? `${formatNum(energy.remaining)} kkal` : "—"}
              </p>
            </div>
            <div className="rounded-[20px] bg-[#DCEAF4] border border-[#D7E6DC] px-4 py-2 text-right min-w-[100px]">
              <p className="text-xs text-[#53625A]">Persentase</p>
              <p className="font-display text-lg font-semibold text-[#26372F]">
                {energy.target ? `${energy.pct}%` : "—"}
              </p>
            </div>
          </div>
        </div>

        {/* Main Progress Bar */}
        <div className="h-2.5 sm:h-3 w-full rounded-full bg-[#E5F0E6] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#365B48] transition-all duration-300"
            style={{ width: `${Math.min(100, Math.max(0, energy.pct))}%` }}
          />
        </div>

        {/* Mobile Compact Macro 2x2 Grid */}
        <div className="grid grid-cols-2 gap-2 sm:hidden">
          {MACRO_CONFIG.map((m) => {
            const val = getIntakeAndTarget(m.code, 65);
            return (
              <div
                key={m.code}
                className="flex items-center justify-between rounded-[20px] bg-[#F8FAF7] border border-[#D7E6DC] px-3 py-1.5"
              >
                <span className="text-xs text-[#26372F]">{m.shortLabel}</span>
                <span className="text-xs font-bold text-[#365B48]">
                  {formatNum(val.intake)}/{val.target ? `${formatNum(val.target)}${m.unit}` : "—"}
                </span>
              </div>
            );
          })}
        </div>

        {/* Mobile Compact Micronutrient Pills */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#D7E6DC] sm:hidden">
          {MICRO_CONFIG.slice(0, 3).map((m) => {
            const val = getIntakeAndTarget(m.code, 15);
            return (
              <span
                key={m.code}
                className="rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-medium text-[#26372F]"
              >
                {m.shortLabel} {formatNum(val.intake, m.code === "iron_mg" ? 1 : 0)}/
                {val.target ? `${formatNum(val.target)}${m.unit}` : "—"}
              </span>
            );
          })}
        </div>

        {/* Desktop Makronutrien Harian */}
        <div className="hidden sm:flex flex-col gap-2">
          <h3 className="font-display text-base font-semibold text-[#26372F]">
            Makronutrien Harian
          </h3>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {MACRO_CONFIG.map((m) => {
              const val = getIntakeAndTarget(m.code, 65);
              return (
                <div
                  key={m.code}
                  className="rounded-[20px] bg-[#F8FAF7] border border-white p-4 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-[#26372F]">{m.label}</span>
                    <span className="text-[#365B48]">
                      {formatNum(val.intake)} / {val.target ? `${formatNum(val.target)} ${m.unit}` : "—"}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#E5F0E6] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, val.pct)}%`,
                        backgroundColor: m.barColor,
                      }}
                    />
                  </div>
                  <span className="text-xs text-[#53625A]">{val.pct}% terpenuhi</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Desktop Mikronutrien Utama */}
        <div className="hidden sm:flex flex-col gap-2 pt-3 border-t border-[#D7E6DC]">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold text-[#26372F]">
              Mikronutrien Utama
            </h3>
            <button
              type="button"
              onClick={() => onNavigateView("rekomendasi")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-4 py-1.5 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Lihat Rekomendasi Pemenuhan</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
            {MICRO_CONFIG.map((m) => {
              const val = getIntakeAndTarget(m.code, 15);
              const digits = m.code === "iron_mg" || m.code === "zinc_mg" ? 1 : 0;
              return (
                <div
                  key={m.code}
                  className="rounded-[20px] bg-[#F8FAF7] border border-white p-3 flex flex-col gap-1.5"
                >
                  <span className="text-xs font-semibold text-[#26372F]">{m.label}</span>
                  <div className="flex items-baseline gap-1">
                    <span className="font-display text-base font-semibold text-[#365B48]">
                      {formatNum(val.intake, digits)}
                    </span>
                    <span className="text-xs text-[#53625A]">
                      / {val.target ? `${formatNum(val.target)} ${m.unit}` : "—"}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#E5F0E6] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#365B48]"
                      style={{ width: `${Math.min(100, val.pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Asupan Makanan Hari Ini */}
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg sm:text-[22px] font-bold text-[#26372F]">
              Asupan Makanan Hari Ini
            </h3>
            <p className="hidden sm:block text-xs text-[#53625A]">
              Dikelompokkan berdasarkan waktu makan. Kamu dapat menambah, mengubah, atau menghapus tiap item secara terpisah.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateView("manual", "lunch")}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-4 py-2 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Makanan</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {MEAL_GROUPS.map((group) => {
            const groupMeals = visibleMeals.filter((m) => m.meal_type === group.type);
            const totalKcal = Math.round(
              groupMeals.reduce(
                (acc, m) => acc + Number(m.nutrition.nutrients.energy_kcal ?? 0),
                0
              )
            );

            return (
              <div
                key={group.type}
                className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-6 shadow-xs flex flex-col gap-3"
              >
                <div className="flex items-center justify-between pb-1.5 border-b border-[#D7E6DC]">
                  <h4 className="font-display text-base sm:text-lg font-semibold text-[#26372F]">
                    {group.label}
                  </h4>
                  <span className="text-[11px] sm:text-xs font-semibold text-[#365B48]">
                    {formatNum(totalKcal)} kkal
                  </span>
                </div>

                {groupMeals.length === 0 ? (
                  <div className="rounded-[20px] bg-[#F8FAF7] border border-[#D7E6DC] p-4 flex flex-col items-center justify-center gap-2 text-center">
                    <p className="text-xs text-[#53625A]">Belum ada makanan yang dicatat.</p>
                    <button
                      type="button"
                      onClick={() => onNavigateView("manual", group.type)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-4 py-2 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambahkan Makanan</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {groupMeals.map((meal) => {
                      const totalGrams = Math.round(
                        meal.items.reduce((acc, it) => acc + it.portion_grams, 0)
                      );
                      const mealKcal = Math.round(Number(meal.nutrition.nutrients.energy_kcal ?? 0));
                      const displayTitle =
                        meal.title?.trim() ||
                        meal.items.map((i) => i.food_name_id).join(", ");
                      const hhmm = formatTimeHHMM(meal.consumed_at);

                      return (
                        <div
                          key={meal.id}
                          className="rounded-[20px] bg-[#F8FAF7] border border-[#D7E6DC] p-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="hidden sm:flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E5F0E6] text-xs font-bold text-[#365B48]">
                              {group.label.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[#26372F]">
                                {displayTitle}
                              </p>
                              <p className="text-xs text-[#53625A]">
                                {totalGrams} g • {formatNum(mealKcal)} kkal • {hhmm}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditModal(meal)}
                              aria-label={`Ubah porsi ${displayTitle}`}
                              className="hidden sm:flex h-8 w-8 items-center justify-center rounded-full border border-[#D7E6DC] bg-white text-[#26372F] hover:bg-[#E5F0E6] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteMeal(meal.id)}
                              aria-label={`Hapus ${displayTitle}`}
                              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D7E6DC] bg-white text-[#BA1A1A] hover:bg-[#FFEDEA] cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => onNavigateView("manual", group.type)}
                      className="mt-1 inline-flex self-start items-center gap-1 rounded-full bg-white border border-[#B8D4C2] px-3.5 py-1.5 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#E5F0E6] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#365B48]" />
                      <span>Tambah item ke {group.label}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Edit Meal Portions Modal */}
      {editingMeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white border border-[#D7E6DC] p-6 shadow-xl flex flex-col gap-4">
            <div className="flex items-center justify-between pb-2 border-b border-[#D7E6DC]">
              <div>
                <h4 className="font-display text-base font-bold text-[#26372F]">
                  Ubah Porsi Item
                </h4>
                <p className="text-xs text-[#53625A]">
                  {editingMeal.title || editingMeal.items.map((i) => i.food_name_id).join(", ")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMeal(null)}
                aria-label="Tutup"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D7E6DC] text-[#26372F] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 max-h-72 overflow-y-auto">
              {editingMeal.items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-3 flex items-center justify-between gap-3"
                >
                  <span className="text-xs font-semibold text-[#26372F] truncate">
                    {item.food_name_id}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="number"
                      min={1}
                      max={3000}
                      value={editGrams[item.id] ?? item.portion_grams}
                      onChange={(e) =>
                        setEditGrams((prev) => ({
                          ...prev,
                          [item.id]: Number(e.target.value),
                        }))
                      }
                      className="w-20 rounded-xl border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-xs font-semibold text-right"
                    />
                    <span className="text-xs text-[#53625A]">g</span>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={async () => {
                        setBusyAction(true);
                        try {
                          await onDeleteMealItem(editingMeal.id, item.id, editingMeal.items.length);
                          setEditingMeal(null);
                        } finally {
                          setBusyAction(false);
                        }
                      }}
                      aria-label={`Hapus item ${item.food_name_id}`}
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[#D7E6DC] text-[#BA1A1A] hover:bg-[#FFEDEA] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMeal(null)}
                className="rounded-full border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#26372F] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleSaveEditModal()}
                className="rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-60 cursor-pointer"
              >
                {busyAction ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
