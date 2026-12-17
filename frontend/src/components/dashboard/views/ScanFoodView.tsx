"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  Image as ImageIcon,
  Pencil,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { DashboardTab } from "@/components/dashboard/DashboardShell";
import type {
  AKGTargetResponse,
  DailyNutritionDetail,
  DislikeAlternativeResponse,
  FoodRecommendationsResponse,
  FoodScanResponse,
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
} from "@/lib/types";
import { ScanAnalysisStep, type ScanAnalysisPhase } from "./scan/ScanAnalysisStep";
import { ScanRecommendationStep } from "./scan/ScanRecommendationStep";

type ScannerStage =
  | "upload"
  | "preview"
  | "processing"
  | ScanAnalysisPhase
  | "recommendations"
  | "error";
type PhotoQualityCondition = "good" | "acceptable" | "blurry" | "corrupt";

interface ScanFoodViewProps {
  profile: ProfileResponse;
  foods: FoodSummary[];
  akg: AKGTargetResponse;
  daily: DailyNutritionDetail;
  gaps: NutrientGapsResponse;
  recommendations: FoodRecommendationsResponse;
  mealCombos: MealRecommendationsResponse;
  aiInsight: NutritionAiInsightResponse;
  mealPlans?: MealPlanResponse[];
  activePlannerSlot?: PlannerMealType;
  onSyncPlannerSlot?: (payload: PlannerSlotSyncPayload) => Promise<MealPlanResponse>;
  onUploadScan: (file: File, mealType: string) => Promise<FoodScanResponse>;
  onPollScan: (scanId: string) => Promise<FoodScanResponse>;
  onPatchItem: (
    scanId: string,
    itemId: string,
    payload: { matched_food_id?: string; corrected_grams?: number; is_selected?: boolean }
  ) => Promise<FoodScanResponse>;
  onAddItem: (scanId: string, foodId: string, portionGrams: number) => Promise<FoodScanResponse>;
  onConfirmScan: (
    scanId: string,
    payload: {
      meal_type: "breakfast" | "lunch" | "dinner" | "snack";
      consumed_date: string;
      consumed_at: string;
      title: string;
      notes?: string;
    }
  ) => Promise<MealResponse>;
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
  onFallbackManual: () => void;
  onGoToProfilGizi: () => void;
  onNavigate: (tab: DashboardTab) => void;
}

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const PIPELINE_STEPS = [
  "Memeriksa kualitas gambar",
  "Mengidentifikasi jenis makanan",
  "Mengenali bahan penyusun",
  "Mengestimasi ukuran porsi",
  "Menghubungkan bahan dengan database TKPI 2020",
  "Menganalisis potensi kandungan nutrisi",
];

function formatFileSizeMb(bytes: number): string {
  return `${Math.max(0.1, bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ScanFoodView({
  profile,
  foods,
  akg,
  daily,
  gaps,
  recommendations,
  mealCombos,
  aiInsight,
  mealPlans,
  activePlannerSlot,
  onSyncPlannerSlot,
  onUploadScan,
  onPollScan,
  onPatchItem,
  onAddItem,
  onConfirmScan,
  onFilterRecommendations,
  onRefreshAiInsight,
  onSimulateItems,
  onDislikeAlternative,
  onSaveComposedPlan,
  onAddShoppingItem,
  onFallbackManual,
  onGoToProfilGizi,
  onNavigate,
}: ScanFoodViewProps) {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [stage, setStage] = useState<ScannerStage>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [qualityCond, setQualityCond] = useState<PhotoQualityCondition>("good");
  const [dragOver, setDragOver] = useState(false);

  const [loading, setLoading] = useState(false);
  const [processStepIdx, setProcessStepIdx] = useState(0);
  const [scan, setScan] = useState<FoodScanResponse | null>(null);
  const [confirmedMeal, setConfirmedMeal] = useState<MealResponse | null>(null);
  const [errorBanner, setErrorBanner] = useState<{ title: string; detail: string } | null>(null);

  // Revoke object URL on unmount/change to avoid memory leaks
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function acceptFile(picked: File | null) {
    if (!picked) return;
    if (!ALLOWED_TYPES.has(picked.type)) {
      setErrorBanner({
        title: "Format File Tidak Didukung",
        detail: "Hanya file JPG, PNG, atau WEBP yang dapat diproses untuk keamanan.",
      });
      setStage("error");
      return;
    }
    if (picked.size > MAX_BYTES) {
      setErrorBanner({
        title: "Ukuran File Terlalu Besar (> 10 MB)",
        detail: `Ukuran file ${formatFileSizeMb(picked.size)} melebihi batas 10 MB.`,
      });
      setStage("error");
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(picked);
    setPreviewUrl(URL.createObjectURL(picked));
    setQualityCond("good");
    setScan(null);
    setConfirmedMeal(null);
    setErrorBanner(null);
    setStage("preview");
  }

  function resetToUpload() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setFile(null);
    setPreviewUrl(null);
    setScan(null);
    setConfirmedMeal(null);
    setErrorBanner(null);
    setStage("upload");
  }

  async function runVisionAnalysis() {
    if (!file) return;
    if (qualityCond === "corrupt") {
      setErrorBanner({
        title: "File Rusak atau Melebihi 10 MB",
        detail: "Silakan unggah ulang foto makanan yang valid atau catat secara manual.",
      });
      setStage("error");
      return;
    }
    if (qualityCond === "blurry") {
      setErrorBanner({
        title: "Foto Terdeteksi Terlalu Buram atau Gelap",
        detail:
          "Sistem AI tidak dapat membedakan lauk secara akurat. Ambil ulang di tempat terang atau gunakan Catat Manual.",
      });
      setStage("error");
      return;
    }

    setLoading(true);
    setErrorBanner(null);
    setStage("processing");
    setProcessStepIdx(0);

    const progressTimer = window.setInterval(() => {
      setProcessStepIdx((prev) => (prev < 4 ? prev + 1 : prev));
    }, 350);

    try {
      let result = await onUploadScan(file, "lunch");
      let attempts = 0;
      while (
        (result.status === "queued" || result.status === "processing") &&
        attempts < 10
      ) {
        await new Promise((r) => setTimeout(r, 500));
        result = await onPollScan(result.scan_id);
        attempts += 1;
      }

      window.clearInterval(progressTimer);
      setProcessStepIdx(PIPELINE_STEPS.length);

      if (result.status === "failed") {
        setScan(result);
        const failureTitles: Record<string, string> = {
          IMAGE_TOO_BLURRY: "Foto Terlalu Buram atau Gelap",
          NO_FOOD_DETECTED: "Makanan Belum Terdeteksi di Foto",
          AI_PROVIDER_UNAVAILABLE: "Layanan Vision AI Belum Aktif",
          AI_PROVIDER_TIMEOUT: "Analisis Vision AI Memakan Waktu Terlalu Lama",
          AI_PROVIDER_RESPONSE_ERROR: "Respons Vision AI Tidak Dapat Dibaca",
        };
        setErrorBanner({
          title:
            (result.failure_reason && failureTitles[result.failure_reason]) ||
            "Pengenalan AI Belum Berhasil",
          detail:
            result.warnings[0] ||
            "Pastikan seluruh porsi terlihat jelas di bawah cahaya yang cukup, atau catat manual.",
        });
        setStage("error");
        return;
      }

      setScan(result);
      setStage("results");
    } catch (err) {
      window.clearInterval(progressTimer);
      setErrorBanner({
        title: "Koneksi ke Layanan Vision AI Terganggu",
        detail:
          err instanceof Error
            ? err.message
            : "Gagal mengunggah atau memproses gambar. Coba lagi atau gunakan input manual.",
      });
      setStage("error");
    } finally {
      setLoading(false);
    }
  }

  function simulateBlurryError() {
    setErrorBanner({
      title: "Simulasi: Foto Terlalu Buram / Gelap",
      detail:
        "Objek makanan sulit dibedakan karena pencahayaan redup atau fokus buram. Silakan ambil ulang foto atau catat manual.",
    });
    setStage("error");
  }

  function simulateNetworkError() {
    setErrorBanner({
      title: "Simulasi: Gagal Jaringan / Timeout Vision AI",
      detail:
        "Permintaan pengenalan gambar terputus. Kamu dapat mencoba ulang atau melanjutkan pelacakan gizi dengan Input Manual TKPI 2020.",
    });
    setStage("error");
  }

  // Render Step 7: Rekomendasi Pemenuhan Nutrisi (AI-Connected + Alternative Swap)
  if (stage === "recommendations") {
    return (
      <ScanRecommendationStep
        profile={profile}
        scan={scan}
        foods={foods}
        akg={akg}
        daily={daily}
        gaps={gaps}
        recommendations={recommendations}
        mealCombos={mealCombos}
        aiInsight={aiInsight}
        onFilterRecommendations={onFilterRecommendations}
        onRefreshAiInsight={onRefreshAiInsight}
        onSimulateItems={onSimulateItems}
        onDislikeAlternative={onDislikeAlternative}
        onSaveComposedPlan={onSaveComposedPlan}
        onAddShoppingItem={onAddShoppingItem}
        mealPlans={mealPlans}
        activePlannerSlot={activePlannerSlot}
        onSyncPlannerSlot={onSyncPlannerSlot}
        onBackToAnalysis={() => setStage(scan ? "analysis" : "upload")}
        onGoToConfirm={scan ? () => setStage("confirm") : undefined}
        onNavigate={onNavigate}
      />
    );
  }

  // Render Steps 4-6 via ScanAnalysisStep when scan exists
  if (scan && (stage === "results" || stage === "analysis" || stage === "confirm")) {
    return (
      <ScanAnalysisStep
        phase={stage}
        onPhaseChange={setStage}
        scan={scan}
        previewUrl={previewUrl}
        foods={foods}
        akg={akg}
        loading={loading}
        confirmedMeal={confirmedMeal}
        onPatchItem={async (scanId, itemId, payload) => {
          setLoading(true);
          try {
            const updated = await onPatchItem(scanId, itemId, payload);
            setScan(updated);
          } finally {
            setLoading(false);
          }
        }}
        onAddItem={async (scanId, foodId, grams) => {
          setLoading(true);
          try {
            const updated = await onAddItem(scanId, foodId, grams);
            setScan(updated);
          } finally {
            setLoading(false);
          }
        }}
        onConfirm={async (payload) => {
          setLoading(true);
          try {
            const meal = await onConfirmScan(scan.scan_id, payload);
            setConfirmedMeal(meal);
          } finally {
            setLoading(false);
          }
        }}
        onBackToUpload={resetToUpload}
        onGoToProfilGizi={onGoToProfilGizi}
        onOpenRecommendations={() => setStage("recommendations")}
      />
    );
  }

  // Shared hidden file inputs
  const fileInputs = (
    <>
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => acceptFile(e.target.files?.[0] || null)}
        className="hidden"
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        onChange={(e) => acceptFile(e.target.files?.[0] || null)}
        className="hidden"
      />
    </>
  );

  // Error State Screen
  if (stage === "error") {
    return (
      <div className="flex flex-col gap-6">
        {fileInputs}
        <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 shadow-xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={resetToUpload}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D7E6DC] text-[#26372F] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
              Pengenalan Gambar Perlu Penyesuaian
            </h2>
          </div>
          <button
            type="button"
            onClick={resetToUpload}
            className="rounded-full border border-[#D7E6DC] px-4 py-1.5 text-xs font-semibold text-[#26372F] cursor-pointer"
          >
            Kembali ke Upload
          </button>
        </div>

        <div className="rounded-3xl bg-white border border-[#D7E6DC] p-6 sm:p-10 shadow-xs flex flex-col items-center text-center gap-4 max-w-2xl mx-auto w-full">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FFEDEA] text-[#690005]">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h3 className="font-display text-xl font-bold text-[#26372F]">
            {errorBanner?.title || "Foto Belum Dapat Dikenali"}
          </h3>
          <p className="text-xs sm:text-sm text-[#53625A] max-w-md">
            {errorBanner?.detail ||
              "Coba ambil ulang foto makanan di tempat yang terang atau catat makanan secara manual."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={resetToUpload}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Coba Foto Lain</span>
            </button>
            <button
              type="button"
              onClick={onFallbackManual}
              className="rounded-full bg-[#E5F0E6] px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#26372F] hover:bg-[#D7E6DC] cursor-pointer"
            >
              Input Makanan Manual
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Step 3: Processing AI Recognition Screen
  if (stage === "processing") {
    const pct = Math.min(96, Math.round(((processStepIdx + 1) / PIPELINE_STEPS.length) * 100));

    return (
      <div className="flex flex-col gap-6">
        {fileInputs}
        <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStage(file ? "preview" : "upload")}
              className="sm:hidden flex h-9 w-9 items-center justify-center rounded-full border border-[#D7E6DC] text-[#26372F] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <div>
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
                <span>Cek Nutrisi Foto</span>
                <span>/</span>
                <span>Pratinjau</span>
                <span>/</span>
                <span className="text-[#26372F]">Proses Pengenalan AI</span>
              </div>
              <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
                <span className="sm:hidden">Analisis Makanan</span>
                <span className="hidden sm:inline">Sedang Mengenali Makananmu...</span>
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={simulateNetworkError}
            className="rounded-full bg-[#FFEDEA] px-3.5 py-1.5 text-[11px] font-medium text-[#690005] cursor-pointer"
          >
            Simulasi Gagal Mengenali
          </button>
        </div>

        <div className="mx-auto w-full max-w-3xl rounded-3xl bg-white border border-[#D7E6DC] p-6 sm:p-8 shadow-xs flex flex-col items-center gap-6">
          <div className="h-36 sm:h-44 w-56 sm:w-64 overflow-hidden rounded-[20px] border border-[#D7E6DC] relative bg-[#F8FAF7]">
            {previewUrl && (
              <img src={previewUrl} alt="Memproses" className="h-full w-full object-cover" />
            )}
            <div className="absolute top-0 inset-x-0 h-1 bg-[#365B48] animate-pulse" />
          </div>

          <div className="text-center max-w-md flex flex-col gap-1">
            <h3 className="font-display text-xl sm:text-lg font-bold sm:font-semibold text-[#26372F]">
              Analisis Komposisi Pangan Berjalan
            </h3>
            <p className="text-xs sm:text-sm text-[#53625A]">
              Kami sedang mengidentifikasi makanan dan memperkirakan kandungan gizinya berdasarkan komposisi pangan yang tersedia.
            </p>
          </div>

          <div className="w-full flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#53625A]">Progres Analisis</span>
              <span className="font-semibold text-[#365B48]">{pct}%</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#E5F0E6] border border-[#D7E6DC] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#365B48] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PIPELINE_STEPS.map((label, idx) => {
              const done = idx < processStepIdx;
              const active = idx === processStepIdx;
              return (
                <div
                  key={label}
                  className={`rounded-[20px] px-3 py-2.5 flex items-center gap-2 text-xs border ${
                    done
                      ? "bg-[#E5F0E6]/60 border-[#365B48]/40 font-semibold text-[#26372F]"
                      : active
                        ? "bg-[#DCEAF4]/70 border-[#365B48] font-semibold text-[#365B48]"
                        : "bg-[#F8FAF7] border-[#D7E6DC] text-[#53625A]"
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="h-4 w-4 text-[#365B48] shrink-0" />
                  ) : active ? (
                    <Clock className="h-4 w-4 text-[#365B48] animate-spin shrink-0" />
                  ) : (
                    <span className="h-4 w-4 rounded-full border border-[#53625A]/50 shrink-0" />
                  )}
                  <span>{label}</span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setStage("preview")}
              className="w-full sm:w-auto rounded-full border border-[#D7E6DC] px-6 py-2.5 text-xs font-semibold text-[#26372F] cursor-pointer"
            >
              Batalkan
            </button>
            {scan && (
              <button
                type="button"
                onClick={() => setStage("results")}
                className="w-full sm:w-auto rounded-full bg-[#365B48] px-7 py-2.5 text-xs font-semibold text-white cursor-pointer"
              >
                Lanjut ke Hasil Pengenalan
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Step 2: Pratinjau & Konfirmasi
  if (stage === "preview" && file && previewUrl) {
    return (
      <div className="flex flex-col gap-6">
        {fileInputs}

        {/* Header */}
        <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={resetToUpload}
              aria-label="Kembali ke Upload"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div>
              <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
                <span>Beranda</span>
                <span>/</span>
                <button type="button" onClick={resetToUpload} className="hover:underline cursor-pointer">
                  Cek Nutrisi Foto
                </button>
                <span>/</span>
                <span className="text-[#26372F]">Pratinjau &amp; Konfirmasi</span>
              </div>
              <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
                Periksa Foto Makananmu
              </h2>
              <p className="hidden sm:block text-xs text-[#53625A]">
                Pastikan makanan terlihat jelas agar kami dapat memberikan estimasi nutrisi yang lebih sesuai.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={resetToUpload}
            className="rounded-full border border-[#D7E6DC] px-4 py-1.5 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            <span className="sm:hidden">Upload</span>
            <span className="hidden sm:inline">Kembali ke Upload</span>
          </button>
        </div>

        {/* Desktop Kondisi Foto Bar */}
        <div className="hidden sm:flex rounded-[20px] bg-white border border-[#D7E6DC] px-4 py-2.5 items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-semibold text-[#53625A]">Kondisi Foto:</span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {(
              [
                { id: "good", label: "Good (Jelas)", tone: "bg-[#365B48] text-white" },
                { id: "acceptable", label: "Acceptable", tone: "bg-[#F8FAF7] text-[#26372F] border border-[#D7E6DC]" },
                { id: "blurry", label: "Buram / Gelap", tone: "bg-[#F1C98B] text-[#281900]" },
                { id: "corrupt", label: "File Rusak / >10 MB", tone: "bg-[#FFEDEA] text-[#690005]" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setQualityCond(opt.id)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition-all ${
                  qualityCond === opt.id ? `${opt.tone} ring-2 ring-[#365B48]/40` : `${opt.tone} opacity-80`
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Preview Photo Card */}
          <section className="lg:col-span-7 rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E5F0E6] px-3 py-1 text-[11px] font-medium text-[#1E4332]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Unggahan Selesai</span>
                </span>
                <span className="hidden sm:inline text-xs text-[#53625A]">
                  {file.name} • {formatFileSizeMb(file.size)}
                </span>
              </div>
              <span className="rounded-full bg-[#E5F0E6] px-3 py-1 text-[11px] font-medium text-[#1E4332]">
                Kualitas:{" "}
                {qualityCond === "good"
                  ? "Good"
                  : qualityCond === "acceptable"
                    ? "Acceptable"
                    : qualityCond === "blurry"
                      ? "Buram"
                      : "Error"}
              </span>
            </div>

            <img
              src={previewUrl}
              alt="Pratinjau foto makanan"
              className={`h-56 sm:h-96 w-full rounded-[20px] object-cover border border-[#D7E6DC] ${
                qualityCond === "blurry" ? "blur-[3px] brightness-75" : ""
              }`}
            />

            <div className="sm:hidden flex items-center justify-between text-xs">
              <span className="text-[#53625A]">
                {file.name} • {formatFileSizeMb(file.size)}
              </span>
              <button
                type="button"
                onClick={resetToUpload}
                className="text-[11px] font-medium text-[#BA1A1A] cursor-pointer"
              >
                Hapus
              </button>
            </div>

            <div className="pt-2 border-t border-[#D7E6DC] flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="rounded-full border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
                >
                  Ganti Foto
                </button>
                <button
                  type="button"
                  onClick={resetToUpload}
                  className="hidden sm:inline-flex items-center gap-1 rounded-full border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#BA1A1A] hover:bg-[#FFEDEA] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Hapus Foto</span>
                </button>
                <button
                  type="button"
                  onClick={resetToUpload}
                  className="sm:hidden rounded-full border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#26372F] cursor-pointer"
                >
                  Kembali ke Upload
                </button>
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={() => void runVisionAnalysis()}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#365B48] px-7 py-3 text-sm font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
              >
                <span>Analisis Makanan</span>
                <Sparkles className="h-4 w-4" />
              </button>
            </div>
          </section>

          {/* Right Quality Checklist + Manual Fallback */}
          <aside className="lg:col-span-5 flex flex-col gap-4">
            <div className="rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-3">
              <h3 className="font-display text-base sm:text-lg font-semibold text-[#26372F]">
                Checklist Kualitas Foto
              </h3>
              <p className="hidden sm:block text-xs text-[#53625A]">
                AI bekerja lebih baik jika foto memenuhi keempat poin berikut:
              </p>
              <div className="flex flex-col gap-2">
                {[
                  "Makanan terlihat jelas",
                  "Pencahayaan cukup",
                  "Seluruh porsi makanan terlihat",
                  "Tidak terlalu banyak objek yang menutupi makanan",
                ].map((pt) => (
                  <div
                    key={pt}
                    className="rounded-[20px] bg-[#F8FAF7] border border-[#D7E6DC] px-3 py-2 flex items-center gap-2 text-xs sm:text-sm text-[#26372F]"
                  >
                    <CheckCircle2 className="h-4 w-4 text-[#2D6A4F] shrink-0" />
                    <span>{pt}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="hidden sm:flex rounded-3xl bg-[#DCEAF4]/60 border border-[#D7E6DC] p-6 flex-col gap-2">
              <h3 className="font-display text-base font-semibold text-[#26372F]">
                Tidak ingin pakai foto?
              </h3>
              <p className="text-xs text-[#53625A]">
                Kamu juga bisa mencatat makanan langsung dari database TKPI 2020 secara manual.
              </p>
              <button
                type="button"
                onClick={onFallbackManual}
                className="mt-1 self-start rounded-full bg-white border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#365B48] hover:bg-[#F8FAF7] cursor-pointer"
              >
                Input Makanan Manual
              </button>
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // Step 1: Unggah Foto Makananmu (Default Upload State)
  return (
    <div className="flex flex-col gap-6">
      {fileInputs}

      {/* Header */}
      <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onGoToProfilGizi}
            aria-label="Kembali"
            className="sm:hidden flex h-9 w-9 items-center justify-center rounded-full border border-[#D7E6DC] text-[#26372F] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#53625A]">
              <span>Beranda</span>
              <span>/</span>
              <span className="text-[#26372F]">Cek Nutrisi Makanan</span>
            </div>
            <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
              <span className="sm:hidden">Cek Nutrisi Foto</span>
              <span className="hidden sm:inline">Apa yang Ada di Piringmu Hari Ini?</span>
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setStage("recommendations")}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#E5F0E6] px-3.5 py-1.5 text-xs font-semibold text-[#26372F] hover:bg-[#D7E6DC] cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#365B48]" />
            <span className="sm:hidden">Rekomendasi</span>
            <span className="hidden sm:inline">Rekomendasi Nutrisi</span>
          </button>
          <button
            type="button"
            onClick={onFallbackManual}
            className="rounded-full border border-[#D7E6DC] px-4 py-1.5 text-xs font-semibold text-[#365B48] sm:text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            <span className="sm:hidden">Manual</span>
            <span className="hidden sm:inline">Input Manual</span>
          </button>
        </div>
      </div>

      {/* Desktop Alur Scanner Stepper */}
      <div className="hidden sm:flex rounded-[20px] bg-white border border-[#D7E6DC] px-4 py-2.5 items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-semibold text-[#53625A]">Alur Scanner:</span>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="rounded-full bg-[#365B48] px-3 py-1 text-xs font-semibold text-white">
            1. Unggah Foto
          </span>
          <span className="rounded-full bg-[#F8FAF7] border border-[#D7E6DC] px-3 py-1 text-xs font-semibold text-[#26372F]">
            2. Pratinjau
          </span>
          <span className="rounded-full bg-[#F8FAF7] border border-[#D7E6DC] px-3 py-1 text-xs font-semibold text-[#26372F]">
            3. Proses AI
          </span>
          <span className="rounded-full bg-[#F8FAF7] border border-[#D7E6DC] px-3 py-1 text-xs font-semibold text-[#26372F]">
            4. Hasil &amp; Simpan
          </span>
          <button
            type="button"
            onClick={simulateBlurryError}
            className="rounded-full bg-[#FFEDEA] px-3 py-1 text-xs font-semibold text-[#690005] hover:opacity-85 cursor-pointer"
          >
            Simulasi Foto Buram
          </button>
          <button
            type="button"
            onClick={simulateNetworkError}
            className="rounded-full bg-[#FFEDEA] px-3 py-1 text-xs font-semibold text-[#690005] hover:opacity-85 cursor-pointer"
          >
            Simulasi Gagal Jaringan
          </button>
        </div>
      </div>

      {/* Mobile Segmented Tabs */}
      <div className="sm:hidden rounded-full bg-[#E5F0E6] p-1 grid grid-cols-3 gap-1">
        <span className="rounded-full bg-white py-1.5 text-center text-[11px] font-medium text-[#26372F] shadow-xs">
          1. Foto
        </span>
        <span className="py-1.5 text-center text-[11px] font-medium text-[#53625A]">
          2. Hasil AI
        </span>
        <button
          type="button"
          onClick={simulateBlurryError}
          className="py-1.5 text-center text-[11px] font-medium text-[#53625A] cursor-pointer"
        >
          3. Error
        </button>
      </div>

      {/* Upload Dropzone */}
      <section
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          acceptFile(e.dataTransfer.files?.[0] || null);
        }}
        className={`rounded-3xl border-2 p-6 sm:p-12 flex flex-col items-center text-center gap-4 transition-colors ${
          dragOver
            ? "bg-[#E5F0E6]/60 border-[#365B48]"
            : "bg-[#E5F0E6] sm:bg-white border-[#D7E6DC] sm:border-dashed sm:border-[#789B82]"
        }`}
      >
        <div className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full bg-white sm:bg-[#E5F0E6] text-[#365B48]">
          <Camera className="h-7 w-7 sm:h-8 sm:w-8" />
        </div>

        <div className="flex flex-col gap-1 max-w-lg">
          <h3 className="font-display text-2xl sm:text-[22px] font-bold text-[#26372F]">
            <span className="sm:hidden">Apa yang Ada di Piringmu?</span>
            <span className="hidden sm:inline">Unggah Foto Makananmu</span>
          </h3>
          <p className="text-xs sm:text-sm text-[#53625A]">
            <span className="sm:hidden">
              Ambil foto atau pilih dari galeri untuk melihat estimasi nutrisi.
            </span>
            <span className="hidden sm:inline">
              Seret foto piringmu ke sini atau pilih salah satu opsi di bawah untuk melihat estimasi komposisi gizi dan sinergi nutrisinya.
            </span>
          </p>
        </div>

        <div className="w-full sm:w-auto flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="sm:hidden w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#365B48] py-3 text-sm font-semibold text-white cursor-pointer"
          >
            <Camera className="h-4 w-4" />
            <span>Ambil Foto Makanan</span>
          </button>
          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="sm:hidden w-full inline-flex items-center justify-center gap-2 rounded-full bg-white border border-[#D7E6DC] py-3 text-sm font-semibold text-[#26372F] cursor-pointer"
          >
            <ImageIcon className="h-4 w-4" />
            <span>Pilih dari Galeri</span>
          </button>

          <button
            type="button"
            onClick={() => galleryInputRef.current?.click()}
            className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#365B48] px-6 py-3 text-sm font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
          >
            <ImageIcon className="h-4 w-4" />
            <span>Unggah dari Galeri</span>
          </button>
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="hidden sm:inline-flex items-center gap-2 rounded-full bg-[#E5F0E6] px-6 py-3 text-sm font-semibold text-[#26372F] hover:bg-[#D7E6DC] cursor-pointer"
          >
            <Camera className="h-4 w-4" />
            <span>Ambil Foto</span>
          </button>
          <button
            type="button"
            onClick={onFallbackManual}
            className="hidden sm:inline-flex items-center gap-2 rounded-full bg-white border border-[#D7E6DC] px-6 py-3 text-sm font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            <Pencil className="h-4 w-4" />
            <span>Input Makanan Manual</span>
          </button>
        </div>

        <p className="hidden sm:block text-xs text-[#53625A]">
          Format didukung: JPG, PNG, WEBP (Maks. 10 MB) • EXIF GPS dihapus otomatis
        </p>
      </section>

      {/* Panduan Foto Makanan */}
      <section className="rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-4">
        <div>
          <h3 className="font-display text-base sm:text-lg font-semibold text-[#26372F]">
            <span className="sm:hidden">Contoh Foto yang Baik vs Kurang Jelas</span>
            <span className="hidden sm:inline">Panduan Foto Makanan</span>
          </h3>
          <p className="hidden sm:block text-xs text-[#53625A]">
            Agar hasil lebih akurat, pastikan makananmu terlihat jelas dan cukup cahaya.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <div className="rounded-[20px] bg-[#E5F0E6]/30 border border-[#D7E6DC] p-3 sm:p-4 flex flex-col gap-2">
            <img
              src="/images/energi-stabil.jpg"
              alt="Contoh foto makanan terang dan jelas"
              className="h-24 sm:h-36 w-full rounded-2xl object-cover"
            />
            <span className="self-start rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-semibold text-[#1E4332]">
              <span className="sm:hidden">Bagus: Terang &amp; jelas</span>
              <span className="hidden sm:inline">CONTOH BAGUS</span>
            </span>
            <p className="hidden sm:block text-xs text-[#53625A]">
              Seluruh piring terlihat dari atas, pencahayaan terang, setiap lauk terpisah jelas.
            </p>
          </div>

          <div className="hidden sm:flex rounded-[20px] border border-[#D7E6DC] p-4 flex-col gap-2">
            <img
              src="/images/hero-bowl.jpg"
              alt="Contoh foto makanan cukup baik"
              className="h-36 w-full rounded-2xl object-cover"
            />
            <span className="self-start rounded-full bg-[#F1C98B] px-2.5 py-0.5 text-xs font-semibold text-[#281900]">
              CUKUP BAIK
            </span>
            <p className="text-xs text-[#53625A]">
              Sudut foto sedikit miring namun bahan makanan masih dapat dibedakan dengan baik.
            </p>
          </div>

          <div className="rounded-[20px] bg-[#FFEDEA]/30 border border-[#D7E6DC] p-3 sm:p-4 flex flex-col gap-2">
            <div className="relative h-24 sm:h-36 w-full rounded-2xl overflow-hidden bg-[#F8FAF7]">
              <img
                src="/images/energi-stabil.jpg"
                alt="Contoh foto kurang jelas"
                className="h-full w-full object-cover blur-[4px] brightness-50"
              />
            </div>
            <span className="self-start rounded-full bg-[#FFEDEA] px-2.5 py-0.5 text-[11px] font-semibold text-[#690005]">
              <span className="sm:hidden">Kurang: Gelap / buram</span>
              <span className="hidden sm:inline">KURANG JELAS</span>
            </span>
            <p className="hidden sm:block text-xs text-[#53625A]">
              Gelap, buram, tertutup bayangan, atau terlalu banyak piring bertumpuk.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
