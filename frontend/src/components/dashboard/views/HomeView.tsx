"use client";

import { useState } from "react";
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Camera,
  Droplets,
  Smile,
  Sparkles,
  UtensilsCrossed,
  Wallet,
  Wind,
} from "lucide-react";
import type { DashboardTab } from "@/components/dashboard/DashboardShell";
import type {
  DailyNutritionDetail,
  MealRecommendationsResponse,
  MoodCheckinResponse,
  NourishQuestSummaryResponse,
} from "@/lib/types";

type ViewState = "normal" | "memuat" | "kosong" | "error";

interface HomeViewProps {
  daily: DailyNutritionDetail;
  mealCombos: MealRecommendationsResponse;
  latestCheckin: MoodCheckinResponse | null;
  quests?: NourishQuestSummaryResponse;
  sproutCount: number;
  onNavigate: (tab: DashboardTab) => void;
  onOpenRecommendations?: () => void;
  onOpenCheckinPage?: (preset?: {
    mood_state: "calm" | "happy" | "tired" | "stressed" | "anxious" | "overwhelmed" | "low";
    stress_level: number;
    academic_workload: number;
  }) => void;
  onSubmitCheckin: (payload: {
    mood_state: "calm" | "happy" | "tired" | "stressed" | "anxious" | "overwhelmed" | "low";
    stress_level: number;
    academic_workload: number;
  }) => Promise<unknown>;
  onCompleteQuest: (questCode: string) => Promise<unknown> | void;
}

const MOOD_OPTIONS: Array<{
  value: "happy" | "calm" | "anxious" | "tired" | "overwhelmed";
  label: string;
}> = [
  { value: "happy", label: "Senang" },
  { value: "calm", label: "Tenang" },
  { value: "anxious", label: "Cemas" },
  { value: "tired", label: "Lelah" },
  { value: "overwhelmed", label: "Kewalahan" },
];

export function HomeView({
  daily,
  mealCombos,
  latestCheckin,
  quests,
  sproutCount,
  onNavigate,
  onOpenRecommendations,
  onOpenCheckinPage,
  onSubmitCheckin,
  onCompleteQuest,
}: HomeViewProps) {
  const [viewMode, setViewMode] = useState<ViewState>("normal");
  const [hydration, setHydration] = useState(5);
  const [selectedMood, setSelectedMood] = useState<
    "happy" | "calm" | "anxious" | "tired" | "overwhelmed"
  >("calm");
  const [stressLevel, setStressLevel] = useState(2);
  const [workloadLevel, setWorkloadLevel] = useState<1 | 3 | 5>(3);
  const [submittingMood, setSubmittingMood] = useState(false);
  const [questSaving, setQuestSaving] = useState(false);

  const featuredQuest =
    quests?.daily_quests.find((q) => !q.completed) || quests?.daily_quests[0] || null;
  const questDone = Boolean(featuredQuest?.completed);
  const questCode = featuredQuest?.code || "daily_vit_c_synergy";

  async function handleFinishQuest() {
    if (questDone || questSaving) return;
    setQuestSaving(true);
    try {
      await onCompleteQuest(questCode);
    } finally {
      setQuestSaving(false);
    }
  }

  const energyMetric = daily.nutrients.find((n) => n.nutrient_code === "energy_kcal");
  const proteinMetric = daily.nutrients.find((n) => n.nutrient_code === "protein_g");
  const carbsMetric = daily.nutrients.find((n) => n.nutrient_code === "carbs_g");
  const ironMetric = daily.nutrients.find((n) => n.nutrient_code === "iron_mg");

  const energyIntake = Math.round(energyMetric?.intake_amount ?? 0);
  const energyTarget = Math.round(energyMetric?.target_amount ?? 2350);
  const energyRemaining = Math.max(0, energyTarget - energyIntake);
  const energyPct = Math.round(energyMetric?.percent_of_target ?? 0);

  const topCombo = mealCombos.combinations[0];
  const moodLabelMap: Record<string, string> = {
    happy: "Senang",
    calm: "Tenang",
    anxious: "Cemas",
    tired: "Lelah",
    overwhelmed: "Kewalahan",
    stressed: "Tertekan",
    low: "Rendah",
  };

  async function handleCheckinSubmit() {
    if (onOpenCheckinPage) {
      onOpenCheckinPage({
        mood_state: selectedMood,
        stress_level: stressLevel,
        academic_workload: workloadLevel,
      });
      return;
    }
    setSubmittingMood(true);
    try {
      await onSubmitCheckin({
        mood_state: selectedMood,
        stress_level: stressLevel,
        academic_workload: workloadLevel,
      });
    } finally {
      setSubmittingMood(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      {/* Mobile Compact Macro Progress Card (matches Mobile Dashboard screenshot) */}
      <section className="md:hidden rounded-3xl bg-[#E5F0E6] border border-[#D7E6DC] p-5 flex items-center gap-4">
        <div className="rounded-[20px] bg-white border border-[#D7E6DC] px-4 py-3 text-center shrink-0">
          <p className="font-display text-2xl font-bold text-[#365B48]">{energyRemaining}</p>
          <p className="text-xs text-[#53625A]">kkal tersisa</p>
        </div>

        <div className="flex-1 flex flex-col gap-2">
          {[
            {
              label: "Protein",
              val: Math.round(proteinMetric?.intake_amount ?? 0),
              target: Math.round(proteinMetric?.target_amount ?? 65),
              unit: "g",
              barColor: "bg-[#365B48]",
            },
            {
              label: "Karbo",
              val: Math.round(carbsMetric?.intake_amount ?? 0),
              target: Math.round(carbsMetric?.target_amount ?? 340),
              unit: "g",
              barColor: "bg-[#789B82]",
            },
            {
              label: "Zat Besi",
              val: Number((ironMetric?.intake_amount ?? 0).toFixed(1)),
              target: Math.round(ironMetric?.target_amount ?? 9),
              unit: "mg",
              barColor: "bg-[#7E5700]",
            },
          ].map((row) => {
            const pct = row.target > 0 ? Math.min(100, Math.round((row.val / row.target) * 100)) : 0;
            return (
              <div key={row.label} className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#26372F]">
                  <span>{row.label}</span>
                  <span>
                    {row.val}/{row.target} {row.unit}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-white overflow-hidden">
                  <div className={`h-full rounded-full ${row.barColor}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Access Card */}
      <section className="md:rounded-3xl md:bg-white md:border md:border-[#D7E6DC] md:p-4 md:shadow-xs flex flex-col gap-3">
        <div className="hidden md:flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-[#26372F]">Akses Cepat</h2>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#53625A] mr-1">Tampilan:</span>
            {(
              [
                { id: "normal", label: "Normal", cls: "bg-[#E5F0E6] text-[#26372F]" },
                { id: "memuat", label: "Memuat", cls: "bg-[#F8FAF7] border border-[#D7E6DC] text-[#26372F]" },
                { id: "kosong", label: "Kosong", cls: "bg-[#F8FAF7] border border-[#D7E6DC] text-[#26372F]" },
                { id: "error", label: "Error", cls: "bg-[#FFEDEA] text-[#690005]" },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setViewMode(pill.id)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-opacity ${
                  pill.cls
                } ${viewMode === pill.id ? "ring-1 ring-[#365B48]" : "opacity-80 hover:opacity-100"}`}
              >
                {pill.label}
              </button>
            ))}
          </div>
        </div>

        {/* 5 Quick Actions (Responsive Grid) */}
        <div className="grid grid-cols-5 gap-1.5 md:gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("jurnal")}
            className="flex flex-col md:flex-row items-center justify-center md:justify-start gap-1 md:gap-2 rounded-2xl bg-white md:bg-[#E5F0E6]/65 border border-[#B8D4C2] p-2 md:px-3.5 md:py-2.5 text-[11px] md:text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer group"
          >
            <BookOpen className="h-5 w-5 text-[#365B48] group-hover:text-white shrink-0 transition-colors" />
            <span className="md:hidden">Catat</span>
            <span className="hidden md:inline">Catat Makanan</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("scan")}
            className="flex flex-col md:flex-row items-center justify-center md:justify-start gap-1 md:gap-2 rounded-2xl bg-white md:bg-[#E5F0E6]/65 border border-[#B8D4C2] p-2 md:px-3.5 md:py-2.5 text-[11px] md:text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer group"
          >
            <Camera className="h-5 w-5 text-[#365B48] group-hover:text-white shrink-0 transition-colors" />
            <span className="md:hidden">Scan</span>
            <span className="hidden md:inline">Scan Foto Makanan</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("biaya")}
            className="flex flex-col md:flex-row items-center justify-center md:justify-start gap-1 md:gap-2 rounded-2xl bg-white md:bg-[#E5F0E6]/65 border border-[#B8D4C2] p-2 md:px-3.5 md:py-2.5 text-[11px] md:text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer group"
          >
            <Wallet className="h-5 w-5 text-[#365B48] group-hover:text-white shrink-0 transition-colors" />
            <span className="md:hidden">Biaya</span>
            <span className="hidden md:inline">Input Pengeluaran</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate("planner")}
            className="flex flex-col md:flex-row items-center justify-center md:justify-start gap-1 md:gap-2 rounded-2xl bg-white md:bg-[#E5F0E6]/65 border border-[#B8D4C2] p-2 md:px-3.5 md:py-2.5 text-[11px] md:text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer group"
          >
            <UtensilsCrossed className="h-5 w-5 text-[#365B48] group-hover:text-white shrink-0 transition-colors" />
            <span className="md:hidden">Menu</span>
            <span className="hidden md:inline">Buat Rencana Makan</span>
          </button>

          <button
            type="button"
            onClick={() => (onOpenCheckinPage ? onOpenCheckinPage() : onNavigate("tenang"))}
            className="flex flex-col md:flex-row items-center justify-center md:justify-start gap-1 md:gap-2 rounded-2xl bg-[#DCEAF4] border border-[#96BBD6] p-2 md:px-3.5 md:py-2.5 text-[11px] md:text-xs font-semibold text-[#101D24] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer group"
          >
            <Smile className="h-5 w-5 text-[#365B48] group-hover:text-white shrink-0 transition-colors" />
            <span className="md:hidden">Mood</span>
            <span className="hidden md:inline">Check-in Mood</span>
          </button>
        </div>
      </section>

      {/* View State Previews (Memuat / Kosong / Error) */}
      {viewMode === "memuat" && (
        <div className="rounded-3xl bg-white border border-[#D7E6DC] p-6 animate-pulse flex flex-col gap-3">
          <div className="h-5 w-48 rounded bg-[#E5F0E6]" />
          <div className="grid grid-cols-4 gap-4">
            <div className="h-24 rounded-2xl bg-[#F8FAF7]" />
            <div className="h-24 rounded-2xl bg-[#F8FAF7]" />
            <div className="h-24 rounded-2xl bg-[#F8FAF7]" />
            <div className="h-24 rounded-2xl bg-[#F8FAF7]" />
          </div>
        </div>
      )}

      {viewMode === "kosong" && (
        <div className="rounded-3xl bg-white border border-[#D7E6DC] p-8 text-center flex flex-col items-center gap-3">
          <Sparkles className="h-8 w-8 text-[#365B48]" />
          <h3 className="font-display text-lg font-semibold">Belum Ada Catatan Hari Ini</h3>
          <p className="max-w-md text-sm text-[#53625A]">
            Catatan makanmu masih kosong—tidak masalah! Kamu bisa foto makanan atau catat menu
            sederhana kapan saja.
          </p>
          <button
            type="button"
            onClick={() => onNavigate("jurnal")}
            className="rounded-full bg-[#365B48] px-5 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            Catat Makanan Pertama
          </button>
        </div>
      )}

      {viewMode === "error" && (
        <div className="rounded-3xl bg-[#FFEDEA] border border-[#690005]/20 p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-[#690005]">
              Koneksi ke layanan ringkasan sempat terganggu
            </h3>
            <p className="text-xs text-[#690005]/90 mt-1">
              Data jurnal makanan manual tetap aman. Coba muat ulang atau kembali ke tampilan normal.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setViewMode("normal")}
            className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-[#690005] border border-[#690005]/20 cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {/* Normal View Content */}
      {viewMode === "normal" && (
        <>
          {/* Row 1: Today Balance Summary (Desktop) + 15-Second Mood Check-in */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6">
            {/* Ringkasan Keseimbangan Hari Ini (Desktop Card) */}
            <section className="hidden md:flex lg:col-span-7 rounded-3xl bg-white border border-[#D7E6DC] p-6 shadow-xs flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold text-[#26372F]">
                  Ringkasan Keseimbangan Hari Ini
                </h2>
                <span className="rounded-full bg-[#E5F0E6] px-3 py-1 text-xs font-semibold text-[#26372F]">
                  AKG 2019
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-[#E5F0E6] p-4 flex flex-col justify-between">
                  <span className="text-xs text-[#53625A]">Energi Terpenuhi</span>
                  <span className="font-display text-xl font-bold text-[#365B48] my-1">
                    {energyIntake.toLocaleString("id-ID")} kkal
                  </span>
                  <span className="text-xs text-[#53625A]">{energyPct}% dari target</span>
                </div>

                <div className="rounded-2xl bg-[#DCEAF4] p-4 flex flex-col justify-between">
                  <span className="text-xs text-[#53625A]">Suasana Hati</span>
                  <span className="font-display text-xl font-bold text-[#26372F] my-1">
                    {latestCheckin
                      ? moodLabelMap[latestCheckin.mood_state] || "Tenang"
                      : "Tenang"}
                  </span>
                  <span className="text-xs text-[#53625A]">
                    Stres {latestCheckin?.stress_level ?? stressLevel}/5
                  </span>
                </div>

                <div className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-4 flex flex-col justify-between">
                  <span className="text-xs text-[#53625A]">Makan Tercatat</span>
                  <span className="font-display text-xl font-bold text-[#26372F] my-1">
                    {daily.summary.meal_count} / 3
                  </span>
                  <span className="text-xs text-[#53625A]">
                    Kelengkapan {Math.round((daily.summary.completeness_ratio || 1) * 100)}%
                  </span>
                </div>

                <div className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-4 flex flex-col justify-between">
                  <span className="text-xs text-[#53625A]">Hidrasi</span>
                  <span className="font-display text-xl font-bold text-[#365B48] my-1">
                    {hydration} / 8
                  </span>
                  <button
                    type="button"
                    onClick={() => setHydration((h) => Math.min(12, h + 1))}
                    className="mt-1 inline-flex self-start items-center gap-1 rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-2.5 py-1 text-[11px] font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Droplets className="h-3 w-3" />
                    <span>+1 Gelas</span>
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[#D7E6DC] flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate("planner")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] transition-all cursor-pointer"
                >
                  <UtensilsCrossed className="h-3.5 w-3.5" />
                  <span>Rencanakan Menu</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("profil")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-4 py-2 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>Cek Nutrisiku</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("tenang")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#DCEAF4] border border-[#96BBD6] px-4 py-2 text-xs font-semibold text-[#101D24] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
                >
                  <Wind className="h-3.5 w-3.5" />
                  <span>Latihan Napas Sadar</span>
                </button>
              </div>
            </section>

            {/* Check-in 15 Detik Card */}
            <section className="lg:col-span-5 rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-5 md:p-6 flex flex-col justify-between gap-4">
              <div>
                <p className="hidden md:block text-xs font-semibold text-[#101D24]">
                  Check-in 15 Detik
                </p>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-base md:text-lg font-semibold text-[#26372F]">
                    Bagaimana perasaanmu hari ini?
                  </h2>
                  <span className="md:hidden text-xs font-semibold text-[#365B48]">
                    Stres {stressLevel}/5
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {MOOD_OPTIONS.map((opt) => {
                  const active = selectedMood === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSelectedMood(opt.value)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-[#365B48] text-white"
                          : "bg-white border border-[#D7E6DC] text-[#26372F]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="hidden md:flex items-center justify-between text-xs font-semibold text-[#26372F]">
                  <span>Tingkat Stres Kuliah</span>
                  <span>{stressLevel} / 5</span>
                </div>
                <div className="rounded-full bg-white px-3 py-1.5 border border-[#D7E6DC]">
                  <input
                    type="range"
                    min={1}
                    max={5}
                    value={stressLevel}
                    onChange={(e) => setStressLevel(Number(e.target.value))}
                    aria-label="Tingkat stres kuliah"
                    className="w-full accent-[#365B48] cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <select
                  value={workloadLevel}
                  onChange={(e) => setWorkloadLevel(Number(e.target.value) as 1 | 3 | 5)}
                  aria-label="Beban akademik"
                  className="rounded-full bg-white border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#26372F] focus:outline-none"
                >
                  <option value={1}>Beban: Ringan</option>
                  <option value={3}>Beban: Sedang</option>
                  <option value={5}>Beban: Padat</option>
                </select>

                <button
                  type="button"
                  onClick={handleCheckinSubmit}
                  disabled={submittingMood}
                  className="rounded-full bg-[#365B48] px-5 py-2.5 text-xs md:text-sm font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] disabled:opacity-60 transition-all cursor-pointer"
                >
                  {submittingMood ? "Menyimpan..." : "Cek Kondisi Sekarang"}
                </button>
              </div>
            </section>
          </div>

          {/* Row 2: Rekomendasi Makan Siang + Nourish Quest Hari Ini */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6">
            {/* Rekomendasi Makan Siang */}
            <section className="lg:col-span-7 rounded-3xl bg-white border border-[#D7E6DC] p-4 md:p-6 shadow-xs flex items-center gap-4 md:gap-6">
              <img
                src="/images/energi-stabil.jpg"
                alt="Rekomendasi makan siang seimbang"
                className="h-24 w-24 md:h-44 md:w-56 shrink-0 rounded-[20px] object-cover"
              />
              <div className="flex-1 min-w-0 flex flex-col items-start gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#F1C98B] px-3 py-1 text-[11px] md:text-xs font-semibold text-[#281900]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span className="md:hidden">Saran Makan Siang</span>
                  <span className="hidden md:inline">Rekomendasi Makan Siang</span>
                </span>
                <h3 className="font-display text-base md:text-[22px] font-semibold md:font-bold leading-6 md:leading-[30px] text-[#26372F]">
                  {topCombo?.title || "Nasi Hangat, Tempe Orek & Sayur Bayam"}
                </h3>
                <p className="hidden md:block text-sm leading-[21px] text-[#53625A]">
                  {topCombo?.synergy_explanation ||
                    "Kaya protein nabati dan zat besi non-heme. Cocok dipadukan dengan jeruk segar untuk penyerapan optimal."}
                </p>
                <p className="text-xs md:text-sm font-semibold text-[#365B48]">
                  {topCombo?.combined_contributions?.energy_kcal
                    ? `${Math.round(topCombo.combined_contributions.energy_kcal)} kkal • `
                    : ""}
                  {topCombo?.combined_contributions?.protein_g
                    ? `${Math.round(topCombo.combined_contributions.protein_g)}g Protein • `
                    : ""}
                  Rp{(topCombo?.total_estimated_cost_idr || 14500).toLocaleString("id-ID")}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onNavigate("planner")}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#2C4B3B] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <span>Lihat Menu</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => (onOpenRecommendations ? onOpenRecommendations() : onNavigate("profil"))}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F0E6] border border-[#8BB59A] px-4 py-2 text-xs font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Rekomendasi Makanan</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Nourish Quest Hari Ini */}
            <section className="lg:col-span-5 rounded-3xl bg-white border border-[#D7E6DC] p-4 md:p-6 shadow-xs flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#7E5700] md:text-[#365B48]">
                    Nourish Quest Hari Ini
                  </p>
                  <h3 className="font-display text-base md:text-lg font-semibold leading-6 md:leading-[26px] text-[#26372F] mt-0.5">
                    {featuredQuest?.title || "Tambahkan 1 sumber Vitamin C di makan siangmu"}
                  </h3>
                </div>
                <div className="hidden md:flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F1C98B] text-[#281900]">
                  <Award className="h-5 w-5" />
                </div>
                <button
                  type="button"
                  disabled={questDone || questSaving}
                  onClick={() => void handleFinishQuest()}
                  className="md:hidden shrink-0 rounded-full bg-[#F1C98B] px-4 py-2 text-xs font-semibold text-[#281900] disabled:opacity-70"
                >
                  {questDone ? "Selesai" : questSaving ? "..." : "Mulai"}
                </button>
              </div>

              <div className="hidden md:flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-[#53625A]">
                  <span>{questDone ? "Progres: Selesai hari ini!" : "Progres: Siap dijalankan"}</span>
                  <span>{quests?.garden_stage_title || "Lencana: Pengoptimal Zat Besi"}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[#E5F0E6] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#365B48] transition-all duration-500"
                    style={{ width: questDone ? "100%" : "35%" }}
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={questDone || questSaving}
                onClick={() => void handleFinishQuest()}
                className="hidden md:flex w-full items-center justify-center rounded-full bg-[#E5F0E6] border border-[#8BB59A] py-2.5 text-sm font-semibold text-[#1D3B2C] shadow-xs hover:bg-[#365B48] hover:text-white hover:border-[#365B48] active:scale-[0.98] disabled:opacity-70 cursor-pointer transition-all"
              >
                {questDone
                  ? `Tuntas! Taman Keseimbangan (${sproutCount} Tunas Segar)`
                  : questSaving
                    ? "Menyimpan progres..."
                    : "Tandai Selesai (+1 Tunas Segar)"}
              </button>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
