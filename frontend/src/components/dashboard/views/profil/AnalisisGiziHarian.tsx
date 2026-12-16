"use client";

import { ArrowLeft, Info } from "lucide-react";
import type { AKGTargetResponse, DailyNutritionDetail } from "@/lib/types";

interface AnalisisGiziHarianProps {
  daily: DailyNutritionDetail;
  akg: AKGTargetResponse;
  onBack: () => void;
  onAddFood: () => void;
  onOpenRecommendations: () => void;
}

const MACRO_CARDS = [
  { code: "protein_g", label: "Protein", unit: "g" },
  { code: "carbs_g", label: "Karbohidrat", unit: "g" },
  { code: "fat_g", label: "Lemak", unit: "g" },
  { code: "fiber_g", label: "Serat", unit: "g" },
];

const MICRO_CARDS = [
  { code: "iron_mg", label: "Zat Besi", unit: "mg" },
  { code: "vitamin_c_mg", label: "Vitamin C", unit: "mg" },
  { code: "calcium_mg", label: "Kalsium", unit: "mg" },
  { code: "zinc_mg", label: "Zinc", unit: "mg" },
  { code: "vitamin_a_mcg", label: "Vitamin A", unit: "mcg" },
];

function formatVal(val: number | null | undefined, digits = 0): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return val.toLocaleString("id-ID", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function statusPill(pct: number | null): { text: string; cls: string } {
  if (pct === null) {
    return { text: "Data Terbatas", cls: "bg-[#F8FAF7] text-[#53625A]" };
  }
  if (pct >= 90) {
    return { text: "Target Tercapai", cls: "bg-[#E5F0E6] text-[#365B48]" };
  }
  if (pct >= 55) {
    return { text: "Mendekati Target", cls: "bg-[#DCEAF4] text-[#101D24]" };
  }
  return { text: "Perlu Dilengkapi", cls: "bg-[#F1C98B]/70 text-[#281900]" };
}

export function AnalisisGiziHarian({
  daily,
  akg,
  onBack,
  onAddFood,
  onOpenRecommendations,
}: AnalisisGiziHarianProps) {
  const getMetric = (code: string, fallbackTarget: number) => {
    const row = daily.nutrients.find((n) => n.nutrient_code === code);
    const intake = row?.intake_amount ?? daily.summary.totals[code] ?? null;
    const target = row?.target_amount ?? akg.targets_json[code] ?? fallbackTarget;
    const pct =
      row?.percent_of_target !== null && row?.percent_of_target !== undefined
        ? Math.round(row.percent_of_target)
        : intake !== null && target > 0
          ? Math.round((intake / target) * 100)
          : null;
    const remaining =
      row?.remaining_amount !== null && row?.remaining_amount !== undefined
        ? row.remaining_amount
        : intake !== null
          ? Math.max(0, target - intake)
          : target;
    return {
      intake,
      target,
      pct,
      remaining,
      hasMissing: row?.has_missing_data ?? false,
    };
  };

  const energy = getMetric("energy_kcal", 2000);

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 sm:py-4 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
              <button type="button" onClick={onBack} className="hover:underline cursor-pointer">
                Profil Gizi
              </button>
              <span>/</span>
              <span className="text-[#26372F]">Analisis Gizi Harian</span>
            </div>
            <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
              Analisis Gizi Harian
            </h2>
            <p className="hidden sm:block text-xs text-[#53625A]">
              Agregasi seluruh makanan yang telah dikonfirmasi untuk tanggal terpilih.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenRecommendations}
          className="rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
        >
          <span className="sm:hidden">Lengkapi</span>
          <span className="hidden sm:inline">Lengkapi Kebutuhan Gizimu</span>
        </button>
      </div>

      {/* Catatan Pengukuran Harian */}
      <div className="rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-5 flex flex-col gap-3">
        <div className="flex items-start gap-2.5">
          <Info className="h-4 w-4 text-[#101D24] mt-0.5 shrink-0" />
          <div className="flex flex-col gap-1">
            <p className="hidden sm:block text-xs font-semibold text-[#101D24]">
              Catatan Pengukuran Harian
            </p>
            <p className="text-xs leading-[18px] text-[#101D24]">
              Halaman ini membedakan kontribusi dari satu kali makan, total akumulasi makanan yang sudah dicatat hari ini, dan target AKG pribadimu. Jadwal makan yang belum dicatat tidak dianggap sebagai kekurangan gizi.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onAddFood}
          className="hidden sm:inline-flex self-start rounded-full bg-white border border-[#D7E6DC] px-4 py-1.5 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
        >
          + Catat Makanan
        </button>
      </div>

      {/* A. Total Energi Harian */}
      <section className="rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-[#365B48]">
            <span className="sm:hidden">Total Energi</span>
            <span className="hidden sm:inline">A. Total Energi Harian</span>
          </span>
          <p className="font-display text-2xl font-bold text-[#26372F]">
            {formatVal(energy.intake)} / {formatVal(energy.target)} kkal{" "}
            <span className="sm:hidden text-lg">({energy.pct ?? 0}%)</span>
          </p>
          <p className="hidden sm:block text-xs text-[#53625A]">
            Akumulasi dari {daily.summary.meal_count} waktu makan terkonfirmasi hari ini
          </p>
        </div>

        <div className="w-full sm:w-64 flex flex-col gap-1.5">
          <div className="hidden sm:flex items-center justify-between text-xs font-semibold">
            <span className="text-[#53625A]">Pencapaian Energi</span>
            <span className="text-[#365B48]">{energy.pct ?? 0}%</span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#E5F0E6] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#365B48]"
              style={{ width: `${Math.min(100, energy.pct ?? 0)}%` }}
            />
          </div>
          <p className="hidden sm:block text-xs text-[#53625A]">
            Perkiraan sisa: {formatVal(energy.remaining)} kkal
          </p>
        </div>
      </section>

      {/* Mobile Combined Grid */}
      <section className="sm:hidden flex flex-col gap-2.5">
        <h3 className="font-display text-base font-semibold text-[#26372F]">
          Makronutrien &amp; Mikronutrien
        </h3>
        <div className="grid grid-cols-2 gap-2.5">
          {[...MACRO_CARDS.slice(0, 2), ...MICRO_CARDS.slice(0, 3), MACRO_CARDS[3]].map((card) => {
            const m = getMetric(card.code, 50);
            const digits = card.code === "iron_mg" ? 1 : 0;
            const low = (m.pct ?? 0) < 60;
            return (
              <div
                key={card.code}
                className="rounded-2xl bg-white border border-[#D7E6DC] p-3 flex flex-col gap-1"
              >
                <span className="text-xs text-[#53625A]">{card.label}</span>
                <span
                  className={`font-display text-sm font-bold ${
                    low ? "text-[#7E5700]" : "text-[#365B48]"
                  }`}
                >
                  {formatVal(m.intake, digits)} / {formatVal(m.target)} {card.unit}
                </span>
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={onOpenRecommendations}
          className="mt-2 w-full rounded-full bg-[#365B48] py-3 text-sm font-semibold text-white cursor-pointer"
        >
          Lengkapi Kebutuhan Gizimu
        </button>
      </section>

      {/* Desktop B. Total Makronutrien */}
      <section className="hidden sm:flex flex-col gap-3">
        <h3 className="font-display text-lg font-semibold text-[#26372F]">B. Total Makronutrien</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {MACRO_CARDS.map((card) => {
            const m = getMetric(card.code, 65);
            const pill = statusPill(m.pct);
            return (
              <div
                key={card.code}
                className="rounded-3xl bg-white border border-[#D7E6DC] p-5 shadow-xs flex flex-col gap-2.5"
              >
                <p className="text-xs font-semibold text-[#26372F]">{card.label}</p>
                <span className={`self-start rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pill.cls}`}>
                  {pill.text}
                </span>
                <p className="font-display text-lg font-bold text-[#365B48]">
                  {formatVal(m.intake)} <span className="text-xs font-normal text-[#53625A]">/ {formatVal(m.target)} {card.unit}</span>
                </p>
                <div className="h-2 w-full rounded-full bg-[#E5F0E6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#365B48]"
                    style={{ width: `${Math.min(100, m.pct ?? 0)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#53625A]">
                  <span>{m.pct ?? 0}%</span>
                  <span>Sisa: {formatVal(m.remaining)} {card.unit}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Desktop C. Total Mikronutrien */}
      <section className="hidden sm:flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-lg font-semibold text-[#26372F]">C. Total Mikronutrien</h3>
          <span className="rounded-full bg-[#E5F0E6] px-3 py-1 text-[11px] font-medium text-[#365B48]">
            Sebagian nilai TKPI bersifat estimasi
          </span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {MICRO_CARDS.map((card) => {
            const m = getMetric(card.code, 15);
            const digits = card.code === "iron_mg" || card.code === "zinc_mg" ? 1 : 0;
            const pill = statusPill(m.pct);
            return (
              <div
                key={card.code}
                className="rounded-3xl bg-white border border-[#D7E6DC] p-4 shadow-xs flex flex-col gap-2"
              >
                <p className="text-xs font-semibold text-[#26372F]">{card.label}</p>
                <span className={`self-start rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pill.cls}`}>
                  {pill.text}
                </span>
                <p className="font-display text-base font-bold text-[#365B48]">
                  {formatVal(m.intake, digits)}{" "}
                  <span className="text-xs font-normal text-[#53625A]">
                    / {formatVal(m.target)} {card.unit}
                  </span>
                </p>
                <div className="h-1.5 w-full rounded-full bg-[#E5F0E6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#365B48]"
                    style={{ width: `${Math.min(100, m.pct ?? 0)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#53625A]">
                  <span>{m.pct ?? 0}%</span>
                  <span>Sisa: {formatVal(m.remaining, digits)} {card.unit}</span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
