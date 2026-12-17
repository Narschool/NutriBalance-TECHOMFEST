"use client";

import { useEffect, useState } from "react";
import {
  Award,
  Check,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  Smile,
  Sprout,
} from "lucide-react";
import type { DashboardTab } from "@/components/dashboard/DashboardShell";
import type {
  FoodSummary,
  MealPlanResponse,
  MoodCheckinResponse,
  NourishQuestSummaryResponse,
  PlannerSlotSyncPayload,
  ProfileResponse,
} from "@/lib/types";
import { CekKondisiView, type MoodValue } from "./tenang/CekKondisiView";
import { DukunganHariIniView } from "./tenang/DukunganHariIniView";
import { RiwayatMoodView } from "./tenang/RiwayatMoodView";

type TenangSubView = "hub" | "checkin" | "support" | "history";

interface QuietRoomViewProps {
  profile: ProfileResponse;
  foods: FoodSummary[];
  checkins: MoodCheckinResponse[];
  quests: NourishQuestSummaryResponse;
  subView?: TenangSubView;
  onSubViewChange?: (next: TenangSubView) => void;
  initialPreset?: {
    mood_state: MoodValue;
    stress_level: number;
    academic_workload: number;
  } | null;
  onSubmitCheckin: (payload: {
    mood_state: MoodValue;
    stress_level: number;
    academic_workload: number;
    energy_level?: number;
    optional_note?: string;
  }) => Promise<MoodCheckinResponse>;
  onUpdateCheckin: (
    checkinId: string,
    payload: {
      mood_state?: MoodValue;
      stress_level?: number;
      academic_workload?: number;
      energy_level?: number | null;
      optional_note?: string | null;
    }
  ) => Promise<MoodCheckinResponse>;
  onDeleteCheckin: (checkinId: string) => Promise<void>;
  onLogBreathing: (payload: {
    technique: "box_4_4_4_4" | "physiological_sigh" | "calm_4_7_8";
    planned_seconds: number;
    completed_seconds: number;
    completed: boolean;
  }) => Promise<void>;
  onCompleteQuest: (questCode: string) => Promise<NourishQuestSummaryResponse>;
  onSaveComposedPlan: (payload: {
    title: string;
    meal_type: "breakfast" | "lunch" | "dinner" | "snack";
    daily_budget: number;
    items: Array<{ food_id: string; portion_grams: number }>;
  }) => Promise<MealPlanResponse>;
  onSyncPlannerSlot?: (payload: PlannerSlotSyncPayload) => Promise<MealPlanResponse>;
  onNavigate?: (tab: DashboardTab) => void;
}

type QuestTab = "daily" | "weekly" | "badges";

const TECHNIQUES = {
  box_4_4_4_4: { name: "Napas 1 Menit", seconds: 60 },
  physiological_sigh: { name: "Physiological Sigh", seconds: 90 },
  calm_4_7_8: { name: "4-7-8 Tenang", seconds: 120 },
} as const;

export function QuietRoomView({
  profile,
  foods,
  checkins,
  quests,
  subView,
  onSubViewChange,
  initialPreset,
  onSubmitCheckin,
  onUpdateCheckin,
  onDeleteCheckin,
  onLogBreathing,
  onCompleteQuest,
  onSaveComposedPlan,
  onSyncPlannerSlot,
  onNavigate,
}: QuietRoomViewProps) {
  const [localSubView, setLocalSubView] = useState<TenangSubView>(subView || "hub");
  const activeSubView = subView ?? localSubView;

  function setSubView(next: TenangSubView) {
    setLocalSubView(next);
    if (onSubViewChange) onSubViewChange(next);
  }

  const [editingCheckin, setEditingCheckin] = useState<MoodCheckinResponse | null>(null);
  const [activeSupportCheckin, setActiveSupportCheckin] = useState<MoodCheckinResponse | null>(
    checkins[0] || null
  );
  const [hideFoodRecs, setHideFoodRecs] = useState(false);

  const [technique, setTechnique] = useState<keyof typeof TECHNIQUES>("box_4_4_4_4");
  const [secondsLeft, setSecondsLeft] = useState<number>(TECHNIQUES.box_4_4_4_4.seconds);
  const [running, setRunning] = useState(false);
  const [breathDone, setBreathDone] = useState(false);

  const [questTab, setQuestTab] = useState<QuestTab>("daily");
  const [completingQuestCode, setCompletingQuestCode] = useState<string | null>(null);

  useEffect(() => {
    if (!activeSupportCheckin && checkins[0]) {
      setActiveSupportCheckin(checkins[0]);
    }
  }, [checkins, activeSupportCheckin]);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          setBreathDone(true);
          void onLogBreathing({
            technique,
            planned_seconds: TECHNIQUES[technique].seconds,
            completed_seconds: TECHNIQUES[technique].seconds,
            completed: true,
          });
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, technique, onLogBreathing]);

  function selectTechnique(next: keyof typeof TECHNIQUES) {
    setRunning(false);
    setBreathDone(false);
    setTechnique(next);
    setSecondsLeft(TECHNIQUES[next].seconds);
  }

  async function handleFinishBreathingNow() {
    const elapsed = Math.max(15, TECHNIQUES[technique].seconds - secondsLeft);
    setRunning(false);
    setBreathDone(true);
    setSecondsLeft(TECHNIQUES[technique].seconds);
    await onLogBreathing({
      technique,
      planned_seconds: TECHNIQUES[technique].seconds,
      completed_seconds: elapsed,
      completed: true,
    });
  }

  async function handleQuestAction(questCode: string) {
    if (questCode === "daily_breath_1min" && !running && !breathDone) {
      setRunning(true);
    }
    setCompletingQuestCode(questCode);
    try {
      await onCompleteQuest(questCode);
    } finally {
      setCompletingQuestCode(null);
    }
  }

  // Sub-view 2: Cek Kondisi Sekarang (Bagaimana Kondisimu Hari Ini?)
  if (activeSubView === "checkin") {
    return (
      <CekKondisiView
        profile={profile}
        initialPreset={initialPreset}
        editingCheckin={editingCheckin}
        onOpenHistory={() => {
          setEditingCheckin(null);
          setSubView("history");
        }}
        onBackToHub={() => {
          setEditingCheckin(null);
          setSubView("hub");
        }}
        onSubmit={async (payload) => {
          let result: MoodCheckinResponse;
          if (editingCheckin) {
            result = await onUpdateCheckin(editingCheckin.id, {
              mood_state: payload.mood_state,
              stress_level: payload.stress_level,
              academic_workload: payload.academic_workload,
              energy_level: payload.energy_level,
              optional_note: payload.optional_note || null,
            });
          } else {
            result = await onSubmitCheckin({
              mood_state: payload.mood_state,
              stress_level: payload.stress_level,
              academic_workload: payload.academic_workload,
              energy_level: payload.energy_level ?? undefined,
              optional_note: payload.optional_note,
            });
          }
          setEditingCheckin(null);
          setActiveSupportCheckin(result);
          setHideFoodRecs(payload.recordOnly);
          setSubView("support");
        }}
      />
    );
  }

  // Sub-view 3: Dukungan untuk Hari Ini
  if (activeSubView === "support" && (activeSupportCheckin || checkins[0])) {
    const shownCheckin = activeSupportCheckin || checkins[0];
    return (
      <DukunganHariIniView
        profile={profile}
        foods={foods}
        checkin={shownCheckin}
        hideFoodRecommendations={hideFoodRecs}
        onEditCheckin={() => {
          setEditingCheckin(shownCheckin);
          setSubView("checkin");
        }}
        onOpenHistory={() => setSubView("history")}
        onBackToHub={() => setSubView("hub")}
        onNavigate={(tab) => onNavigate && onNavigate(tab)}
        onLogBreathing={onLogBreathing}
        onSaveComfortMealPlan={onSaveComposedPlan}
        onSyncPlannerSlot={onSyncPlannerSlot}
      />
    );
  }

  // Sub-view 4: Riwayat Mood & Ringkasan Mingguan
  if (activeSubView === "history") {
    return (
      <RiwayatMoodView
        profile={profile}
        checkins={checkins}
        onStartCheckin={() => {
          setEditingCheckin(null);
          setSubView("checkin");
        }}
        onEditCheckin={(c) => {
          setEditingCheckin(c);
          setSubView("checkin");
        }}
        onDeleteCheckin={onDeleteCheckin}
        onBackToHub={() => setSubView("hub")}
      />
    );
  }

  // Hub View (Default Ruang Tenang & Nourish Quest)
  const formattedTime = `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(
    secondsLeft % 60
  ).padStart(2, "0")}`;
  const phaseLabel = !running
    ? breathDone
      ? "Selesai"
      : "Siap"
    : secondsLeft % 8 < 4
      ? "Tarik Napas"
      : "Hembuskan";

  return (
    <div className="flex flex-col gap-6">
      {/* Desktop Header Bar with Cek Kondisi Sekarang CTA */}
      <div className="hidden lg:flex items-center justify-between gap-4 rounded-3xl bg-white border border-[#D7E6DC] px-6 py-4 shadow-xs">
        <div>
          <h2 className="font-display text-[22px] font-bold leading-[30px] text-[#26372F]">
            Ruang Tenang &amp; Nourish Quest
          </h2>
          <p className="text-xs text-[#53625A]">
            Kebiasaan kecil, perubahan bermakna — selesai dalam 2–3 menit sehari.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSubView("history")}
            className="rounded-full border border-[#D7E6DC] bg-white px-4 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            Riwayat Mood
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingCheckin(null);
              setSubView("checkin");
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
          >
            <Smile className="h-4 w-4" />
            <span>Cek Kondisi Sekarang</span>
          </button>
          <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D7E6DC] bg-[#365B48] text-sm font-display font-bold text-white">
            {(profile.full_name || "A").slice(0, 1).toUpperCase()}
          </span>
        </div>
      </div>

      {/* Mobile Header Bar + Check-in CTA */}
      <div className="lg:hidden flex flex-col gap-2.5">
        <div className="flex items-center justify-between rounded-2xl bg-white border border-[#D7E6DC] px-4 py-3">
          <h2 className="font-display text-lg font-semibold text-[#26372F]">
            Ruang Tenang &amp; Quest
          </h2>
          <span className="rounded-full bg-[#E5F0E6] px-3 py-1 text-xs font-semibold text-[#365B48]">
            {quests.sprout_points} Daun
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingCheckin(null);
              setSubView("checkin");
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#365B48] py-2.5 px-3 text-xs font-semibold text-white cursor-pointer"
          >
            <Smile className="h-3.5 w-3.5" />
            <span>Cek Kondisi Sekarang</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView("history")}
            className="rounded-full border border-[#D7E6DC] bg-white py-2.5 px-3 text-xs font-semibold text-[#26372F] cursor-pointer"
          >
            Riwayat Mood
          </button>
        </div>
      </div>

      {/* Gentle Reminder: Talk to Someone */}
      <aside
        aria-label="Pengingat untuk berbagi perasaan"
        className="rounded-2xl bg-[#FBF5E9] border border-[#EADBC0] px-4 py-3.5 sm:px-6 sm:py-4"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5417]">
          Pengingat Lembut
        </p>
        <p className="mt-0.5 font-display text-sm sm:text-[15px] font-semibold text-[#26372F]">
          Kamu tidak harus memendam semuanya sendiri.
        </p>
        <p className="mt-1 text-xs sm:text-[13px] leading-[19px] text-[#53625A]">
          Jika ada yang sedang terasa berat atau mengganjal, luangkan waktu untuk bercerita jujur
          tentang apa yang benar-benar kamu rasakan kepada teman dekat, keluarga, orang yang kamu
          percaya, atau tenaga profesional. Perasaanmu layak didengar.
        </p>
      </aside>

      {/* Top Row: Breathing Exercise + Mindful Eating & Stress Meal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: 1-Min Breathing Card */}
        <section className="lg:col-span-6 rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-6 sm:p-8 flex flex-col items-center justify-between gap-4 text-center">
          <div className="flex flex-col items-center gap-2">
            <span className="hidden lg:inline-flex rounded-full bg-white px-3.5 py-1 text-xs font-semibold text-[#101D24]">
              Latihan Napas 1 Menit
            </span>
            <h3 className="font-display text-lg lg:text-[22px] font-semibold lg:font-bold text-[#26372F]">
              <span className="lg:hidden">Latihan Napas 1 Menit</span>
              <span className="hidden lg:inline">Jeda Sejenak Sebelum Makan</span>
            </h3>
          </div>

          <div className="py-2 flex items-center justify-center">
            <div
              className={`flex h-36 w-36 lg:h-44 lg:w-44 flex-col items-center justify-center rounded-full bg-white border-4 border-[#789B82] shadow-xs transition-transform duration-1000 ${
                running ? "scale-105" : "scale-100"
              }`}
            >
              <span className="font-display text-base lg:text-lg font-semibold text-[#365B48]">
                {phaseLabel}
              </span>
              <span className="font-display text-[22px] font-bold text-[#26372F]">
                {formattedTime}
              </span>
            </div>
          </div>

          {breathDone && (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-1 text-xs font-semibold text-[#365B48]">
              <CheckCircle2 className="h-4 w-4" />
              <span>Jeda napas selesai • +1 Daun Taman Keseimbangan</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBreathDone(false);
                if (secondsLeft === 0) setSecondsLeft(TECHNIQUES[technique].seconds);
                setRunning((r) => !r);
              }}
              className="inline-flex items-center gap-2 rounded-full bg-[#365B48] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
            >
              {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              <span className="lg:hidden">{running ? "Jeda" : "Mulai Napas Sadar"}</span>
              <span className="hidden lg:inline">{running ? "Jeda" : "Mulai Napas"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleFinishBreathingNow()}
              className="hidden lg:inline-flex items-center rounded-full bg-white border border-[#D7E6DC] px-6 py-2.5 text-sm font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
            >
              Selesai
            </button>

            <button
              type="button"
              onClick={() => selectTechnique(technique)}
              aria-label="Reset timer napas"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white border border-[#D7E6DC] text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap justify-center gap-1.5 pt-1">
            {(Object.keys(TECHNIQUES) as Array<keyof typeof TECHNIQUES>).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => selectTechnique(key)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold cursor-pointer ${
                  technique === key
                    ? "bg-[#365B48] text-white"
                    : "bg-white/80 text-[#26372F] hover:bg-white"
                }`}
              >
                {TECHNIQUES[key].name}
              </button>
            ))}
          </div>
        </section>

        {/* Right: Mindful Eating Guide + Quick Check-in Banner + Stress Meal */}
        <section className="lg:col-span-6 rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-8 shadow-xs flex flex-col justify-between gap-5">
          <div className="flex flex-col gap-3">
            <h3 className="font-display text-lg font-semibold text-[#26372F]">
              Panduan Makan Sadar
            </h3>

            <div className="flex flex-col gap-2.5 text-sm leading-[21px] text-[#53625A]">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-[#365B48] shrink-0 mt-0.5" />
                <span>Nikmati suapan pertama perlahan tanpa menatap layar tugas.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-[#365B48] shrink-0 mt-0.5" />
                <span>Kenali sinyal lapar fisik dan rasa kenyang yang nyaman.</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-[#365B48] shrink-0 mt-0.5" />
                <span>Tidak ada makanan yang perlu menimbulkan rasa bersalah.</span>
              </div>
            </div>

            {/* Subtle Check-in & Support Status Row */}
            <div className="mt-1 rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-3.5 flex items-center justify-between gap-3 flex-wrap">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#26372F]">
                  {checkins[0]
                    ? `Check-in terakhir: Stres ${checkins[0].stress_level}/5`
                    : "Belum ada check-in hari ini"}
                </p>
                <p className="text-[11px] text-[#53625A]">
                  Cek kondisimu untuk mendapatkan dukungan AI &amp; menu nyaman.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {checkins[0] && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSupportCheckin(checkins[0]);
                      setHideFoodRecs(false);
                      setSubView("support");
                    }}
                    className="rounded-full bg-[#DCEAF4] px-3 py-1.5 text-[11px] font-semibold text-[#101D24] cursor-pointer"
                  >
                    Lihat Dukungan
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingCheckin(null);
                    setSubView("checkin");
                  }}
                  className="rounded-full bg-[#365B48] px-3.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                >
                  Cek Kondisi
                </button>
              </div>
            </div>
          </div>

          {/* Stress-Friendly Meal Suggestion Box */}
          <div className="rounded-[20px] bg-[#E5F0E6] border border-[#D7E6DC] p-4 flex items-center gap-4">
            <img
              src="/images/menu-stres.jpg"
              alt={quests.recommended_stress_meal.title}
              className="h-16 w-16 shrink-0 rounded-2xl object-cover bg-white border border-[#D7E6DC]"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[#365B48]">Saran Menu Ramah Stres</p>
              <p className="font-display text-base font-semibold text-[#26372F] leading-snug mt-0.5">
                {quests.recommended_stress_meal.title}
              </p>
              <p className="text-xs text-[#53625A] leading-[18px]">
                {quests.recommended_stress_meal.subtitle}
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate("planner")}
                className="hidden sm:inline-flex shrink-0 rounded-full bg-white border border-[#D7E6DC] px-3 py-1.5 text-[11px] font-semibold text-[#365B48] hover:bg-[#F8FAF7] cursor-pointer"
              >
                Rencanakan
              </button>
            )}
          </div>
        </section>
      </div>

      {/* Mobile Taman Keseimbangan Banner */}
      <section className="lg:hidden rounded-3xl bg-[#E5F0E6] border border-[#D7E6DC] p-4 flex items-center gap-4">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white border border-[#D7E6DC] text-[#365B48]">
          <Sprout className="h-7 w-7" />
        </div>
        <div>
          <h3 className="font-display text-base font-semibold text-[#26372F]">
            Taman Keseimbangan
          </h3>
          <p className="text-xs leading-[18px] text-[#53625A]">
            Kebiasaan kecil menumbuhkan tunasmu tanpa tekanan streak.
          </p>
        </div>
      </section>

      {/* Bottom Section: Nourish Quest */}
      <section className="lg:rounded-3xl lg:bg-white lg:border lg:border-[#D7E6DC] lg:p-8 lg:shadow-xs flex flex-col gap-5">
        <div className="hidden lg:flex items-center justify-between gap-4 flex-wrap">
          <div>
            <p className="text-xs font-semibold text-[#365B48]">Nourish Quest</p>
            <h3 className="font-display text-[22px] font-bold leading-[30px] text-[#26372F] mt-0.5">
              Kebiasaan Kecil, Perubahan Bermakna
            </h3>
            <p className="text-sm text-[#53625A] mt-0.5">
              Setiap kebiasaan baik menumbuhkan Taman Keseimbanganmu secara bertahap.
            </p>
          </div>

          <div className="rounded-[20px] bg-[#E5F0E6] border border-[#D7E6DC] px-4 py-2.5 flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#365B48]">
              <Sprout className="h-6 w-6" />
            </div>
            <div>
              <p className="font-display text-base font-semibold text-[#26372F]">
                {quests.garden_stage_title}
              </p>
              <p className="text-xs text-[#53625A]">
                Pertumbuhan personal, bukan skor kompetisi
              </p>
            </div>
          </div>
        </div>

        <h3 className="lg:hidden font-display text-base font-semibold text-[#26372F]">
          Misi Mikro Hari Ini
        </h3>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setQuestTab("daily")}
            className={`rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
              questTab === "daily"
                ? "bg-[#365B48] text-white"
                : "bg-[#F8FAF7] border border-[#D7E6DC] text-[#26372F]"
            }`}
          >
            Misi Mikro Harian
          </button>
          <button
            type="button"
            onClick={() => setQuestTab("weekly")}
            className={`rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
              questTab === "weekly"
                ? "bg-[#365B48] text-white"
                : "bg-[#F8FAF7] border border-[#D7E6DC] text-[#26372F]"
            }`}
          >
            Misi Mingguan
          </button>
          <button
            type="button"
            onClick={() => setQuestTab("badges")}
            className={`rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
              questTab === "badges"
                ? "bg-[#365B48] text-white"
                : "bg-[#F8FAF7] border border-[#D7E6DC] text-[#26372F]"
            }`}
          >
            Koleksi Lencana
          </button>
        </div>

        {questTab === "daily" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 lg:gap-4">
            {quests.daily_quests.map((q) => {
              const loadingThis = completingQuestCode === q.code;
              return (
                <div
                  key={q.code}
                  className="rounded-3xl lg:rounded-[20px] bg-white border border-[#D7E6DC] p-4 flex lg:flex-col items-center lg:items-start justify-between gap-3 lg:gap-4"
                >
                  <div className="min-w-0">
                    <p className="hidden lg:block text-[11px] font-medium text-[#365B48]">
                      Harian • {q.points} Poin Tunas
                    </p>
                    <h4 className="font-display text-xs lg:text-base font-semibold text-[#26372F] lg:mt-1.5">
                      {q.title}
                    </h4>
                    <p className="hidden lg:block text-xs text-[#53625A] mt-1">
                      {q.description}
                    </p>
                    <p className="lg:hidden text-xs text-[#53625A] mt-0.5">
                      Lencana: {q.badge_title}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={q.completed || loadingThis}
                    onClick={() => void handleQuestAction(q.code)}
                    className={`shrink-0 lg:w-full rounded-full px-4 py-2 text-xs font-semibold cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 ${
                      q.completed
                        ? "bg-[#365B48] text-white"
                        : "bg-[#E5F0E6] text-[#26372F] hover:bg-[#d7e8d9]"
                    }`}
                  >
                    {q.completed && <Check className="h-3.5 w-3.5" />}
                    <span className="lg:hidden">
                      {q.completed ? "Selesai" : loadingThis ? "..." : "Mulai"}
                    </span>
                    <span className="hidden lg:inline">
                      {q.completed
                        ? "Misi Selesai"
                        : loadingThis
                          ? "Menyimpan..."
                          : "Mulai Misi"}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {questTab === "weekly" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {quests.weekly_quests.map((q) => {
              const loadingThis = completingQuestCode === q.code;
              return (
                <div
                  key={q.code}
                  className="rounded-[20px] bg-white border border-[#D7E6DC] p-4 flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="text-[11px] font-medium text-[#365B48]">
                      Mingguan • {q.points} Poin Tunas
                    </p>
                    <h4 className="font-display text-base font-semibold text-[#26372F] mt-1.5">
                      {q.title}
                    </h4>
                    <p className="text-xs text-[#53625A] mt-1">{q.description}</p>
                  </div>
                  <button
                    type="button"
                    disabled={q.completed || loadingThis}
                    onClick={() => void handleQuestAction(q.code)}
                    className={`w-full rounded-full py-2 text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                      q.completed
                        ? "bg-[#365B48] text-white"
                        : "bg-[#E5F0E6] text-[#26372F] hover:bg-[#d7e8d9]"
                    }`}
                  >
                    {q.completed && <Check className="h-3.5 w-3.5" />}
                    <span>
                      {q.completed
                        ? "Misi Tercapai"
                        : loadingThis
                          ? "Menyimpan..."
                          : "Tandai Selesai"}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {questTab === "badges" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {quests.badges.map((badge) => (
              <div
                key={badge.code}
                className={`rounded-[20px] border p-4 flex items-center gap-3 ${
                  badge.unlocked
                    ? "bg-[#E5F0E6]/60 border-[#365B48]/40"
                    : "bg-[#F8FAF7] border-[#D7E6DC] opacity-70"
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                    badge.unlocked
                      ? "bg-[#365B48] text-white"
                      : "bg-white border border-[#D7E6DC] text-[#53625A]"
                  }`}
                >
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-sm font-semibold text-[#26372F]">
                    {badge.title}
                  </p>
                  <p className="text-xs text-[#53625A]">{badge.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
