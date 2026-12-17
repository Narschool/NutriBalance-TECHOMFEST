"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  HeartPulse,
  Leaf,
  Plus,
  SlidersHorizontal,
  Sparkles,
  User,
  Utensils,
} from "lucide-react";
import { authApi, backendApi } from "@/lib/api";

type WizardStep = 1 | 2 | 3 | 4;

interface WizardState {
  // Step 1
  nickname: string;
  biologicalSex: "male" | "female";
  ageYears: number;
  weightKg: number;
  heightCm: number;
  // Step 2
  activityLevel: "sedentary" | "light" | "moderate" | "active" | "very_active";
  dailyRoutines: string[];
  exerciseFrequency: string;
  mealsPerDay: number;
  breakfastHabit: string;
  mealTimes: string[];
  prepTimeLabel: string;
  maxCookingMinutes: number;
  // Step 3
  dietPreference: string;
  allergens: string[];
  otherAllergy: string;
  intoleranceText: string;
  dislikedTags: string[];
  dislikedInput: string;
  dailyBudget: number | null;
  weeklyBudget: number | null;
  budgetPreset: string;
  foodSources: string[];
  // Step 4
  confirmed: boolean;
}

const INITIAL_STATE: WizardState = {
  nickname: "Alex",
  biologicalSex: "male",
  ageYears: 20,
  weightKg: 65,
  heightCm: 170,
  activityLevel: "moderate",
  dailyRoutines: [],
  exerciseFrequency: "1-2x",
  mealsPerDay: 3,
  breakfastHabit: "Sering",
  mealTimes: ["Sarapan", "Makan siang", "Makan malam"],
  prepTimeLabel: "10–20 menit",
  maxCookingMinutes: 20,
  dietPreference: "none",
  allergens: [],
  otherAllergy: "",
  intoleranceText: "",
  dislikedTags: [],
  dislikedInput: "",
  dailyBudget: 25000,
  weeklyBudget: null,
  budgetPreset: "15-25",
  foodSources: [],
  confirmed: false,
};

const STEPS_META = [
  { num: 1 as const, title: "Data Diri", sub: "Usia, BB & TB", mobileSub: "Data Diri" },
  {
    num: 2 as const,
    title: "Gaya Hidup",
    sub: "Aktivitas & pola makan",
    mobileSub: "Gaya Hidup & Aktivitas",
  },
  {
    num: 3 as const,
    title: "Preferensi & Biaya",
    sub: "Alergi & anggaran",
    mobileSub: "Preferensi & Biaya",
  },
  { num: 4 as const, title: "Tinjau Profil", sub: "Konfirmasi data", mobileSub: "Tinjau Profil" },
];

const ACTIVITY_CARDS = [
  {
    value: "sedentary" as const,
    label: "Sangat Ringan",
    desc: "Sebagian besar waktu dihabiskan untuk duduk atau belajar. Jarang melakukan aktivitas fisik.",
  },
  {
    value: "light" as const,
    label: "Ringan",
    desc: "Sesekali berjalan kaki. Aktivitas fisik ringan sehari-hari.",
  },
  {
    value: "moderate" as const,
    label: "Sedang",
    desc: "Cukup sering berjalan. Melakukan aktivitas fisik secara rutin.",
  },
  {
    value: "active" as const,
    label: "Aktif",
    desc: "Sering berolahraga. Memiliki rutinitas fisik yang cukup tinggi.",
  },
  {
    value: "very_active" as const,
    label: "Sangat Aktif",
    desc: "Aktivitas fisik intensif. Sering melakukan olahraga atau aktivitas fisik berat.",
  },
];

const DAILY_ROUTINES = [
  "Belajar atau bekerja di depan laptop",
  "Sering berjalan di lingkungan kampus",
  "Mengikuti kegiatan organisasi",
  "Sering bepergian atau commuting",
  "Melakukan aktivitas fisik di luar ruangan",
  "Lainnya",
];

const EXERCISE_OPTIONS = [
  { value: "rare", label: "Tidak pernah / Jarang" },
  { value: "1-2x", label: "1–2 kali per minggu" },
  { value: "3-4x", label: "3–4 kali per minggu" },
  { value: "5+x", label: "5 kali atau lebih per minggu" },
];

const DIET_OPTIONS = [
  { value: "none", label: "Tidak ada pantangan" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "pescatarian", label: "Pescatarian" },
  { value: "other", label: "Lainnya" },
];

const ALLERGEN_PILLS = [
  { code: "egg", label: "Telur" },
  { code: "dairy", label: "Susu" },
  { code: "peanut", label: "Kacang tanah" },
  { code: "tree_nut", label: "Kacang pohon" },
  { code: "soy", label: "Kedelai" },
  { code: "fish", label: "Ikan" },
  { code: "shrimp", label: "Udang" },
  { code: "shellfish", label: "Kerang" },
  { code: "wheat", label: "Gandum" },
];

const BUDGET_PRESETS = [
  { id: "<15", label: "Di bawah Rp15.000", amount: 15000 },
  { id: "15-25", label: "Rp15.000–Rp25.000", amount: 25000 },
  { id: "25-35", label: "Rp25.000–Rp35.000", amount: 35000 },
  { id: "35-50", label: "Rp35.000–Rp50.000", amount: 50000 },
  { id: ">50", label: "Di atas Rp50.000", amount: 65000 },
];

const FOOD_SOURCES = [
  "Memasak sendiri",
  "Kantin kampus",
  "Warung makan",
  "Restoran",
  "Food delivery",
  "Supermarket",
  "Pasar tradisional",
  "Lainnya",
];

export function ProfileWizard() {
  const router = useRouter();
  const [step, setStep] = useState<WizardStep>(1);
  const [form, setForm] = useState<WizardState>(INITIAL_STATE);
  const [showMobileSummary, setShowMobileSummary] = useState(false);
  const [mode, setMode] = useState<"backend" | "offline_demo">("offline_demo");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      try {
        let session = await authApi.me();
        if (!session.authenticated) {
          session = await authApi.demoLogin();
        }
        if (!active) return;
        setMode(session.mode === "backend" ? "backend" : "offline_demo");
        if (session.user?.full_name) {
          setForm((prev) => ({ ...prev, nickname: session.user?.full_name || prev.nickname }));
        }
        if (session.mode === "backend") {
          const prof = await backendApi.getProfile();
          if (!active) return;
          const knownCodes = new Set(ALLERGEN_PILLS.map((a) => a.code));
          const knownAllergens = prof.allergies
            .map((a) => a.allergen_code)
            .filter((code) => knownCodes.has(code));
          const customAllergens = prof.allergies
            .filter((a) => !knownCodes.has(a.allergen_code))
            .map((a) => a.allergen_name)
            .join(", ");
          const dietMatch = prof.dietary_preferences.find(
            (d) => d !== "halal" && DIET_OPTIONS.some((opt) => opt.value === d)
          );
          const cookMins = prof.max_cooking_minutes;
          const matchedDailyBudget = prof.active_budget?.daily_budget ?? null;
          const matchedPreset = matchedDailyBudget
            ? BUDGET_PRESETS.find((b) => b.amount === matchedDailyBudget)?.id
            : undefined;
          setForm((prev) => ({
            ...prev,
            nickname: prof.full_name || session.user?.full_name || prev.nickname,
            ageYears: prof.age_years ?? prev.ageYears,
            biologicalSex: prof.biological_sex ?? prev.biologicalSex,
            activityLevel: prof.activity_level ?? prev.activityLevel,
            weightKg: prof.latest_anthropometric?.weight_kg ?? prev.weightKg,
            heightCm: prof.latest_anthropometric?.height_cm ?? prev.heightCm,
            maxCookingMinutes: cookMins ?? prev.maxCookingMinutes,
            prepTimeLabel:
              cookMins !== null && cookMins !== undefined
                ? cookMins <= 10
                  ? "< 10 menit"
                  : cookMins <= 20
                    ? "10–20 menit"
                    : cookMins <= 35
                      ? "20–35 menit"
                      : "> 35 menit"
                : prev.prepTimeLabel,
            dietPreference: dietMatch ?? prev.dietPreference,
            allergens: prof.allergies.length > 0 ? knownAllergens : prev.allergens,
            otherAllergy: customAllergens || prev.otherAllergy,
            intoleranceText:
              prof.intolerances.length > 0
                ? prof.intolerances.map((i) => i.intolerance_name).join(", ")
                : prev.intoleranceText,
            dislikedTags:
              prof.disliked_foods.length > 0
                ? prof.disliked_foods.map((d) => d.keyword)
                : prev.dislikedTags,
            dailyBudget: matchedDailyBudget ?? prev.dailyBudget,
            weeklyBudget: prof.active_budget?.weekly_budget ?? prev.weeklyBudget,
            budgetPreset: matchedPreset ?? prev.budgetPreset,
            mealsPerDay: prof.lifestyle?.meals_per_day_target ?? prev.mealsPerDay,
            exerciseFrequency: prof.lifestyle?.exercise_frequency ?? prev.exerciseFrequency,
            breakfastHabit: prof.lifestyle?.breakfast_habit ?? prev.breakfastHabit,
            dailyRoutines: prof.lifestyle?.daily_routines_json?.length
              ? prof.lifestyle.daily_routines_json
              : prev.dailyRoutines,
            mealTimes: prof.lifestyle?.preferred_meal_times_json?.length
              ? prof.lifestyle.preferred_meal_times_json
              : prev.mealTimes,
            foodSources: prof.lifestyle?.food_sources_json?.length
              ? prof.lifestyle.food_sources_json
              : prev.foodSources,
          }));
        }
      } catch {
        // Offline preview mode fallback
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const progressPct = step * 25;
  const activeMeta = STEPS_META[step - 1];
  const activityLabel =
    ACTIVITY_CARDS.find((a) => a.value === form.activityLevel)?.label || "Sedang";
  const exerciseLabel =
    EXERCISE_OPTIONS.find((e) => e.value === form.exerciseFrequency)?.label || "-";
  const dietLabel = DIET_OPTIONS.find((d) => d.value === form.dietPreference)?.label || "-";

  function toggleArrayValue(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  }

  function addDislikedTag() {
    const val = form.dislikedInput.trim();
    if (!val) return;
    setForm((prev) => ({
      ...prev,
      dislikedTags: prev.dislikedTags.includes(val)
        ? prev.dislikedTags
        : [...prev.dislikedTags, val],
      dislikedInput: "",
    }));
  }

  function handleNext() {
    setErrorMsg(null);
    if (step === 1) {
      if (!form.nickname.trim()) {
        setErrorMsg("Nama panggilan wajib diisi.");
        return;
      }
      if (form.ageYears < 13 || form.ageYears > 100) {
        setErrorMsg("Usia harus antara 13–100 tahun.");
        return;
      }
      if (form.weightKg < 30 || form.weightKg > 200 || form.heightCm < 100 || form.heightCm > 250) {
        setErrorMsg("Berat badan (30–200 kg) dan tinggi badan (100–250 cm) harus valid.");
        return;
      }
    }
    if (step === 3 && (!form.dailyBudget || form.dailyBudget <= 0)) {
      setErrorMsg("Pilih atau masukkan estimasi anggaran makan harian.");
      return;
    }
    if (step < 4) {
      setStep((step + 1) as WizardStep);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function handleBack() {
    setErrorMsg(null);
    if (step > 1) {
      setStep((step - 1) as WizardStep);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      router.push("/dashboard?skip_onboarding=1");
    }
  }

  async function handleSubmitProfile() {
    if (!form.confirmed) {
      setErrorMsg("Centang kotak konfirmasi terlebih dahulu sebelum menghitung kebutuhan gizi.");
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      if (mode === "backend") {
        const allergyList = [
          ...form.allergens.map((code) => ({
            allergen_code: code,
            allergen_name: ALLERGEN_PILLS.find((a) => a.code === code)?.label || code,
            severity: "severe",
          })),
          ...(form.otherAllergy.trim()
            ? [
                {
                  allergen_code: form.otherAllergy.trim().toLowerCase().replace(/\s+/g, "_"),
                  allergen_name: form.otherAllergy.trim(),
                  severity: "moderate",
                },
              ]
            : []),
        ];

        const intolerances = form.intoleranceText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((item) => ({
            intolerance_code: item.toLowerCase().replace(/\s+/g, "_"),
            intolerance_name: item,
          }));

        const disliked = [
          ...form.dislikedTags.map((kw) => ({ keyword: kw.toLowerCase() })),
          ...(form.dislikedInput.trim()
            ? [{ keyword: form.dislikedInput.trim().toLowerCase() }]
            : []),
        ];

        const cookingAvailability =
          form.maxCookingMinutes <= 10
            ? "minimal"
            : form.maxCookingMinutes <= 25
              ? "moderate"
              : "full";

        await backendApi.updateProfile({
          full_name: form.nickname.trim(),
          onboarding_completed: true,
          age_years: form.ageYears,
          biological_sex: form.biologicalSex,
          activity_level: form.activityLevel,
          weight_kg: form.weightKg,
          height_cm: form.heightCm,
          cooking_availability: cookingAvailability,
          max_cooking_minutes: form.maxCookingMinutes,
          dietary_preferences:
            form.dietPreference && form.dietPreference !== "none"
              ? ["halal", form.dietPreference]
              : ["halal"],
          allergies: allergyList,
          intolerances,
          disliked_foods: disliked,
          budget: {
            currency: "IDR",
            daily_budget: form.dailyBudget ?? 25000,
            weekly_budget: form.weeklyBudget ?? (form.dailyBudget ?? 25000) * 7,
          },
          lifestyle: {
            meals_per_day_target: form.mealsPerDay,
            exercise_frequency: form.exerciseFrequency,
            breakfast_habit: form.breakfastHabit,
            daily_routines: form.dailyRoutines,
            preferred_meal_times: form.mealTimes,
            food_sources: form.foodSources,
          },
        });
        await backendApi.recalculateAkg();
      }
      router.push("/dashboard");
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan profil. Coba beberapa saat lagi."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#F8FAF7] text-[#26372F] flex flex-col">
      {/* Desktop Header */}
      <header className="hidden lg:flex w-full bg-white border-b border-[#D7E6DC] px-8 py-4 items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#365B48] text-white">
            <Leaf className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-semibold text-[#26372F]">NutriBalance</span>
        </Link>

        <div className="flex items-center gap-4">
          <span className="text-xs font-semibold text-[#53625A]">
            Pengaturan Profil Personal • AKG 2019
          </span>
          <Link
            href="/dashboard?skip_onboarding=1"
            className="rounded-full border border-[#D7E6DC] px-4 py-1.5 text-xs font-semibold text-[#26372F] hover:bg-[#E5F0E6] transition-colors"
          >
            Lewati ke Dasbor
          </Link>
        </div>
      </header>

      {/* Mobile Header */}
      <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between bg-white border-b border-[#D7E6DC] px-4 py-3.5">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Kembali"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#D7E6DC] text-[#26372F]"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        <div className="text-center">
          <p className="font-display text-base font-semibold text-[#26372F]">Profil AKG 2019</p>
          <p className="text-xs text-[#53625A]">{activeMeta.mobileSub}</p>
        </div>

        <span className="text-xs font-semibold text-[#365B48] min-w-[32px] text-right">
          {step}/4
        </span>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1152px] px-4 py-6 pb-28 lg:px-8 lg:py-8 lg:pb-16 flex flex-col gap-6">
        {/* Mobile Progress Bar & Summary Toggle */}
        <div className="lg:hidden flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            {step > 1 && (
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#53625A]">Langkah {step} dari 4</span>
                <span className="font-semibold text-[#365B48]">{progressPct}%</span>
              </div>
            )}
            <div className="h-2 w-full rounded-full bg-[#E5F0E6] border border-[#D7E6DC] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#365B48] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {step > 1 && step < 4 && (
            <div className="rounded-3xl bg-[#E5F0E6] border border-[#D7E6DC] px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-[#26372F]">
                {step === 2 ? "Mengapa Aktivitas Penting?" : "Rekomendasi Lebih Personal"}
              </span>
              <button
                type="button"
                onClick={() => setShowMobileSummary((s) => !s)}
                className="text-xs font-medium text-[#365B48] underline"
              >
                {showMobileSummary ? "Tutup ringkasan" : "Lihat ringkasan"}
              </button>
            </div>
          )}

          {showMobileSummary && (
            <div className="rounded-2xl bg-white border border-[#D7E6DC] p-4 text-xs flex flex-col gap-1.5">
              <div className="flex justify-between">
                <span className="text-[#53625A]">Nama</span>
                <span className="font-medium">{form.nickname || "Belum diisi"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#53625A]">Usia / BB / TB</span>
                <span className="font-medium">
                  {form.ageYears} th • {form.weightKg} kg • {form.heightCm} cm
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#53625A]">Aktivitas</span>
                <span className="font-medium text-[#365B48]">{activityLabel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#53625A]">Anggaran</span>
                <span className="font-medium text-[#365B48]">
                  {form.dailyBudget ? `Rp${form.dailyBudget.toLocaleString("id-ID")}/hari` : "Belum diisi"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Header & Stepper */}
        <div className="hidden lg:flex flex-col gap-4">
          <div className="flex items-end justify-between gap-6">
            <div>
              <span className="inline-block rounded-full bg-[#E5F0E6] px-3 py-1 text-xs font-semibold text-[#26372F]">
                Langkah {step} dari 4
              </span>
              <h1 className="font-display text-[22px] font-bold leading-[30px] text-[#26372F] mt-1.5">
                {step === 1 && "Data Diri & Antropometri"}
                {step === 2 && "Gaya Hidup & Aktivitas"}
                {step === 3 && "Preferensi Makanan & Biaya"}
                {step === 4 && "Tinjau Profilmu"}
              </h1>
              <p className="text-sm text-[#53625A] mt-0.5 max-w-2xl">
                {step === 1 &&
                  "Informasi dasar ini membantu menghitung estimasi kebutuhan energimu sesuai standar AKG 2019."}
                {step === 2 &&
                  "Ceritakan sedikit tentang rutinitas harianmu agar kami bisa menyesuaikan estimasi kebutuhan energi dan rekomendasi makanan."}
                {step === 3 &&
                  "Sesuaikan rekomendasi makanan dengan kebutuhan, preferensi, dan anggaran harianmu."}
                {step === 4 &&
                  "Pastikan semua informasi sudah sesuai sebelum kami menghitung kebutuhan gizimu."}
              </p>
            </div>

            <div className="w-64 shrink-0 flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#53625A]">Progres Pengisian</span>
                <span className="font-semibold text-[#365B48]">{progressPct}%</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#E5F0E6] border border-[#D7E6DC] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#365B48] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 4 Step Cards */}
          <div className="grid grid-cols-4 gap-4">
            {STEPS_META.map((item) => {
              const isCurrent = step === item.num;
              const isCompleted = step > item.num;
              return (
                <button
                  key={item.num}
                  type="button"
                  onClick={() => setStep(item.num)}
                  className={`flex items-center gap-3 rounded-[20px] p-4 text-left transition-all cursor-pointer ${
                    isCurrent
                      ? "bg-[#E5F0E6] border-2 border-[#365B48]"
                      : isCompleted
                        ? "bg-white border border-[#365B48]/50"
                        : "bg-white border border-[#D7E6DC]"
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isCurrent
                        ? "bg-[#365B48] text-white"
                        : isCompleted
                          ? "bg-[#E5F0E6] text-[#365B48]"
                          : "bg-[#D7E6DC] text-[#26372F]"
                    }`}
                  >
                    {isCompleted ? <Check className="h-4 w-4" /> : item.num}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#26372F] truncate">{item.title}</p>
                    <p className="text-xs text-[#53625A] truncate">{item.sub}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main 2-Column Body */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form Card */}
          <section className="lg:col-span-8 rounded-3xl bg-white border border-[#D7E6DC] p-6 md:p-8 shadow-xs flex flex-col gap-6">
            {errorMsg && (
              <div className="rounded-2xl bg-[#FFEDEA] px-4 py-3 text-xs font-medium text-[#690005]">
                {errorMsg}
              </div>
            )}

            {/* STEP 1: DATA DIRI & ANTROPOMETRI */}
            {step === 1 && (
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-4 pb-4 border-b border-[#D7E6DC]">
                  <div className="hidden sm:flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-[#D7E6DC] bg-[#F8FAF7] text-[#365B48]">
                    <User className="h-6 w-6" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl lg:text-lg font-bold lg:font-semibold text-[#26372F]">
                      <span className="lg:hidden">Data Diri</span>
                      <span className="hidden lg:inline">Kenalan Dulu, Yuk!</span>
                    </h2>
                    <p className="text-xs lg:text-sm text-[#53625A]">
                      Semua kolom bertanda <span className="font-semibold text-[#365B48]">*</span>{" "}
                      wajib diisi agar hitungan gizimu akurat.
                    </p>
                  </div>
                </div>

                {/* Nickname */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-[#26372F]">
                    Nama Panggilan <span className="text-[#365B48]">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.nickname}
                    onChange={(e) => setForm({ ...form, nickname: e.target.value })}
                    placeholder="Alex"
                    className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-4 py-3 text-sm focus:border-[#365B48] focus:outline-none"
                  />
                  <p className="hidden lg:block text-xs text-[#53625A]">
                    Nama ini akan tampil di sapaan harian dan rencana makanmu.
                  </p>
                </div>

                {/* Biological Sex */}
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-[#26372F]">
                    Jenis Kelamin Biologis <span className="text-[#365B48]">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {(
                      [
                        { value: "male", title: "Laki-laki", sub: "Acuan AKG pria" },
                        { value: "female", title: "Perempuan", sub: "Acuan AKG wanita" },
                      ] as const
                    ).map((opt) => {
                      const active = form.biologicalSex === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setForm({ ...form, biologicalSex: opt.value })}
                          className={`flex items-center gap-3 rounded-[20px] p-3.5 md:p-4 text-left transition-all cursor-pointer ${
                            active
                              ? "bg-[#E5F0E6] border-2 border-[#365B48]"
                              : "bg-white border border-[#D7E6DC]"
                          }`}
                        >
                          <User className="hidden sm:block h-5 w-5 text-[#365B48] shrink-0" />
                          <div>
                            <p className="font-display text-xs md:text-base font-semibold text-[#26372F]">
                              {opt.title}
                            </p>
                            <p className="hidden md:block text-xs text-[#53625A]">{opt.sub}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-[#53625A]">
                    Informasi ini digunakan khusus untuk estimasi metabolisme dasar (BMR) dan
                    kebutuhan zat besi.
                  </p>
                </div>

                {/* Age + Weight + Height */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-xs font-semibold text-[#26372F]">
                      Usia <span className="text-[#365B48]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min={13}
                        max={100}
                        value={form.ageYears}
                        onChange={(e) => setForm({ ...form, ageYears: Number(e.target.value) })}
                        className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-4 py-3 pr-14 text-sm focus:border-[#365B48] focus:outline-none"
                      />
                      <span className="absolute right-4 top-3.5 text-xs font-semibold text-[#53625A]">
                        tahun
                      </span>
                    </div>
                    <p className="text-xs text-[#53625A]">
                      Acuan utama AKG mahasiswa: 19–29 tahun.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 md:col-span-2 gap-3 md:gap-4">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[#26372F]">
                        Berat Badan <span className="text-[#365B48]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="0.5"
                          min={30}
                          max={200}
                          value={form.weightKg}
                          onChange={(e) => setForm({ ...form, weightKg: Number(e.target.value) })}
                          className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-4 py-3 pr-10 text-sm focus:border-[#365B48] focus:outline-none"
                        />
                        <span className="absolute right-4 top-3.5 text-xs font-semibold text-[#53625A]">
                          kg
                        </span>
                      </div>
                      <p className="hidden md:block text-xs text-[#53625A]">Rentang 30–200 kg</p>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label className="text-xs font-semibold text-[#26372F]">
                        Tinggi Badan <span className="text-[#365B48]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type="number"
                          step="0.5"
                          min={100}
                          max={250}
                          value={form.heightCm}
                          onChange={(e) => setForm({ ...form, heightCm: Number(e.target.value) })}
                          className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-4 py-3 pr-10 text-sm focus:border-[#365B48] focus:outline-none"
                        />
                        <span className="absolute right-4 top-3.5 text-xs font-semibold text-[#53625A]">
                          cm
                        </span>
                      </div>
                      <p className="hidden md:block text-xs text-[#53625A]">Rentang 100–250 cm</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: GAYA HIDUP & AKTIVITAS */}
            {step === 2 && (
              <div className="flex flex-col gap-6">
                {/* A. Physical Activity */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base md:text-lg font-semibold text-[#26372F]">
                        A. Seberapa aktif aktivitas fisikmu sehari-hari?{" "}
                        <span className="text-[#365B48]">*</span>
                      </h2>
                      <p className="text-xs text-[#53625A]">
                        Pilih satu tingkat yang paling sesuai dengan keseharianmu saat ini.
                      </p>
                    </div>
                    <span className="hidden sm:inline-block rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-medium text-[#26372F]">
                      Wajib dipilih
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {ACTIVITY_CARDS.map((card) => {
                      const active = form.activityLevel === card.value;
                      return (
                        <button
                          key={card.value}
                          type="button"
                          onClick={() => setForm({ ...form, activityLevel: card.value })}
                          className={`rounded-[20px] p-4 text-left flex md:flex-col items-start gap-3 md:gap-1.5 transition-all cursor-pointer ${
                            active
                              ? "bg-[#E5F0E6] border-2 border-[#365B48]"
                              : "bg-white border border-[#D7E6DC] hover:border-[#789B82]"
                          }`}
                        >
                          <HeartPulse className="h-5 w-5 text-[#365B48] shrink-0" />
                          <div>
                            <p className="font-display text-base font-semibold text-[#26372F]">
                              {card.label}
                            </p>
                            <p className="text-xs leading-[18px] text-[#53625A] mt-0.5">
                              {card.desc}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* B. Daily Routines */}
                <div className="pt-4 border-t border-[#D7E6DC] flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm md:text-lg font-semibold text-[#26372F]">
                        B. Bagaimana aktivitasmu sehari-hari?
                      </h3>
                      <p className="text-xs text-[#53625A]">
                        Pilih satu atau lebih rutinitas yang paling sering kamu lakukan.
                      </p>
                    </div>
                    <span className="rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-medium text-[#53625A]">
                      Opsional
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {DAILY_ROUTINES.map((routine) => {
                      const active = form.dailyRoutines.includes(routine);
                      return (
                        <button
                          key={routine}
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              dailyRoutines: toggleArrayValue(form.dailyRoutines, routine),
                            })
                          }
                          className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? "bg-[#365B48] text-white"
                              : "bg-white border border-[#D7E6DC] text-[#26372F]"
                          }`}
                        >
                          {routine}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* C. Exercise Frequency */}
                <div className="pt-4 border-t border-[#D7E6DC] flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm md:text-lg font-semibold text-[#26372F]">
                        C. Seberapa sering kamu berolahraga?{" "}
                        <span className="text-[#365B48]">*</span>
                      </h3>
                      <p className="text-xs text-[#53625A]">
                        Membantu menyesuaikan kebutuhan energi dan pemulihan otot.
                      </p>
                    </div>
                    <span className="hidden sm:inline-block rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-medium text-[#26372F]">
                      Wajib dipilih
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2">
                    {EXERCISE_OPTIONS.map((opt) => {
                      const active = form.exerciseFrequency === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setForm({ ...form, exerciseFrequency: opt.value })}
                          className={`flex items-center gap-2.5 rounded-[20px] p-3.5 text-left text-xs font-semibold cursor-pointer ${
                            active
                              ? "bg-[#E5F0E6] border-2 border-[#365B48] text-[#26372F]"
                              : "bg-white border border-[#D7E6DC] text-[#26372F]"
                          }`}
                        >
                          <span
                            className={`h-4 w-4 shrink-0 rounded-full border-2 flex items-center justify-center ${
                              active ? "border-[#365B48] bg-[#365B48]" : "border-[#7C8B82]"
                            }`}
                          >
                            {active && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                          </span>
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* D. Eating Patterns */}
                <div className="rounded-[20px] bg-[#DCEAF4]/50 border border-[#D7E6DC] p-5 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm md:text-lg font-semibold text-[#26372F]">
                        D. Bagaimana pola makanmu sehari-hari?
                      </h3>
                      <p className="text-xs text-[#53625A]">
                        Bantu kami menyusun jadwal dan porsi rekomendasi menu yang realistis.
                      </p>
                    </div>
                    <span className="rounded-full bg-white border border-[#D7E6DC] px-2.5 py-0.5 text-[11px] font-medium text-[#53625A]">
                      Opsional
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                        Frekuensi makan per hari
                      </label>
                      <select
                        value={form.mealsPerDay}
                        onChange={(e) => setForm({ ...form, mealsPerDay: Number(e.target.value) })}
                        className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-4 py-2.5 text-sm"
                      >
                        <option value={2}>2 kali sehari</option>
                        <option value={3}>3 kali sehari</option>
                        <option value={4}>4 kali sehari</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                        Kebiasaan sarapan
                      </label>
                      <select
                        value={form.breakfastHabit}
                        onChange={(e) => setForm({ ...form, breakfastHabit: e.target.value })}
                        className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-4 py-2.5 text-sm"
                      >
                        <option value="Selalu">Selalu</option>
                        <option value="Sering">Sering</option>
                        <option value="Kadang-kadang">Kadang-kadang</option>
                        <option value="Jarang">Jarang</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-[#26372F]">
                      Waktu makan yang biasanya dilakukan
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {["Sarapan", "Makan siang", "Makan malam", "Camilan"].map((mt) => {
                        const active = form.mealTimes.includes(mt);
                        return (
                          <button
                            key={mt}
                            type="button"
                            onClick={() =>
                              setForm({
                                ...form,
                                mealTimes: toggleArrayValue(form.mealTimes, mt),
                              })
                            }
                            className={`flex items-center justify-between rounded-2xl px-3 py-2.5 text-xs font-semibold cursor-pointer ${
                              active
                                ? "bg-white border-2 border-[#365B48] text-[#26372F]"
                                : "bg-white border border-[#D7E6DC] text-[#53625A]"
                            }`}
                          >
                            <span>{mt}</span>
                            <span
                              className={`flex h-4 w-4 items-center justify-center rounded-full ${
                                active ? "bg-[#365B48] text-white" : "border border-[#D7E6DC]"
                              }`}
                            >
                              {active && <Check className="h-3 w-3" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                      Waktu yang tersedia untuk menyiapkan makanan
                    </label>
                    <select
                      value={form.maxCookingMinutes}
                      onChange={(e) => {
                        const mins = Number(e.target.value);
                        const label =
                          mins <= 10
                            ? "Di bawah 10 menit"
                            : mins <= 20
                              ? "10–20 menit"
                              : mins <= 40
                                ? "20–40 menit"
                                : "Lebih dari 40 menit";
                        setForm({ ...form, maxCookingMinutes: mins, prepTimeLabel: label });
                      }}
                      className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-4 py-2.5 text-sm"
                    >
                      <option value={10}>Di bawah 10 menit (serba cepat)</option>
                      <option value={20}>10–20 menit</option>
                      <option value={35}>20–40 menit</option>
                      <option value={60}>Lebih dari 40 menit</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 3: PREFERENSI MAKANAN & BIAYA */}
            {step === 3 && (
              <div className="flex flex-col gap-6">
                {/* A. Diet Preference */}
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-base md:text-lg font-semibold text-[#26372F]">
                        A. Apakah kamu memiliki preferensi pola makan tertentu?{" "}
                        <span className="text-[#365B48]">*</span>
                      </h2>
                      <p className="text-xs text-[#53625A]">
                        Pilih satu preferensi pola makan utama yang kamu ikuti.
                      </p>
                    </div>
                    <span className="hidden sm:inline-block rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-medium">
                      Wajib dipilih
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {DIET_OPTIONS.map((opt) => {
                      const active = form.dietPreference === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setForm({ ...form, dietPreference: opt.value })}
                          className={`rounded-[20px] p-3.5 text-left flex flex-col gap-2 cursor-pointer transition-all ${
                            active
                              ? "bg-[#E5F0E6] border-2 border-[#365B48]"
                              : "bg-white border border-[#D7E6DC]"
                          }`}
                        >
                          <Utensils className="h-4 w-4 text-[#365B48]" />
                          <span className="text-xs font-semibold text-[#26372F]">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* B. Allergens, Intolerances, Dislikes */}
                <div className="pt-4 border-t border-[#D7E6DC] flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-sm md:text-lg font-semibold text-[#26372F]">
                        B. Apakah ada bahan makanan yang perlu kami hindari?
                      </h3>
                      <p className="text-xs text-[#53625A]">
                        Pilih pemicu alergi. Kami memisahkan alergi, intoleransi, dan makanan yang
                        kurang disukai.
                      </p>
                    </div>
                    <span className="rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-medium text-[#53625A]">
                      Opsional
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {ALLERGEN_PILLS.map((pill) => {
                      const active = form.allergens.includes(pill.code);
                      return (
                        <button
                          key={pill.code}
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              allergens: toggleArrayValue(form.allergens, pill.code),
                            })
                          }
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                            active
                              ? "bg-[#690005] text-white"
                              : "bg-white border border-[#D7E6DC] text-[#26372F]"
                          }`}
                        >
                          {pill.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                        Alergi makanan lainnya
                      </label>
                      <input
                        type="text"
                        value={form.otherAllergy}
                        onChange={(e) => setForm({ ...form, otherAllergy: e.target.value })}
                        placeholder="Misal: wijen, stroberi"
                        className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-3.5 py-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                        Intoleransi makanan
                      </label>
                      <input
                        type="text"
                        value={form.intoleranceText}
                        onChange={(e) => setForm({ ...form, intoleranceText: e.target.value })}
                        placeholder="Misal: laktosa, gluten"
                        className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-3.5 py-2.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                        Makanan yang tidak disukai
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={form.dislikedInput}
                          onChange={(e) => setForm({ ...form, dislikedInput: e.target.value })}
                          placeholder="Misal: pare, petai..."
                          className="flex-1 min-w-0 rounded-2xl border border-[#D7E6DC] bg-white px-3.5 py-2.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={addDislikedTag}
                          aria-label="Tambah makanan tidak disukai"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E5F0E6] text-[#365B48] cursor-pointer"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      {form.dislikedTags.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {form.dislikedTags.map((t) => (
                            <span
                              key={t}
                              className="rounded-full bg-[#E5F0E6] px-2 py-0.5 text-[11px] font-medium"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* C. Daily Budget */}
                <div className="rounded-[20px] bg-[#E5F0E6]/60 border border-[#D7E6DC] p-5 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm md:text-lg font-semibold text-[#26372F]">
                        C. Berapa anggaran makan yang biasanya kamu miliki dalam sehari?{" "}
                        <span className="text-[#365B48]">*</span>
                      </h3>
                      <p className="text-xs text-[#53625A]">
                        Pilih rentang anggaran atau atur nominal sendiri dalam Rupiah.
                      </p>
                    </div>
                    <span className="rounded-full bg-white border border-[#D7E6DC] px-3 py-1 text-xs font-semibold text-[#365B48]">
                      {form.dailyBudget
                        ? `Rp${form.dailyBudget.toLocaleString("id-ID")}/hari`
                        : "Belum diisi"}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {BUDGET_PRESETS.map((bp) => {
                      const active = form.budgetPreset === bp.id;
                      return (
                        <button
                          key={bp.id}
                          type="button"
                          onClick={() =>
                            setForm({ ...form, budgetPreset: bp.id, dailyBudget: bp.amount })
                          }
                          className={`rounded-2xl px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                            active
                              ? "bg-[#365B48] text-white"
                              : "bg-white border border-[#D7E6DC] text-[#26372F]"
                          }`}
                        >
                          {bp.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="rounded-2xl bg-white/80 border border-[#D7E6DC] p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                        Anggaran Harian (Rp / hari)
                      </label>
                      <input
                        type="number"
                        step={1}
                        min={5000}
                        value={form.dailyBudget ?? ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            budgetPreset: "custom",
                            dailyBudget: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="Contoh: 22000"
                        className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-3.5 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-[#26372F]">
                        Anggaran Mingguan (Opsional)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={form.weeklyBudget ?? ""}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            weeklyBudget: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        placeholder="Contoh: 150000"
                        className="w-full rounded-2xl border border-[#D7E6DC] bg-white px-3.5 py-2 text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* D. Food Sources */}
                <div className="pt-2 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-display text-sm md:text-lg font-semibold text-[#26372F]">
                        D. Biasanya kamu mendapatkan makanan dari mana?
                      </h3>
                      <p className="text-xs text-[#53625A]">
                        Boleh pilih lebih dari satu sumber makanan utama.
                      </p>
                    </div>
                    <span className="rounded-full bg-[#E5F0E6] px-2.5 py-0.5 text-[11px] font-medium text-[#53625A]">
                      Opsional
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {FOOD_SOURCES.map((src) => {
                      const active = form.foodSources.includes(src);
                      return (
                        <button
                          key={src}
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              foodSources: toggleArrayValue(form.foodSources, src),
                            })
                          }
                          className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                            active
                              ? "bg-[#365B48] text-white"
                              : "bg-white border border-[#D7E6DC] text-[#26372F]"
                          }`}
                        >
                          {src}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: TINJAU PROFILMU */}
            {step === 4 && (
              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Card 1 */}
                  <div className="rounded-[20px] border border-[#D7E6DC] bg-[#F8FAF7] p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between pb-2 border-b border-[#D7E6DC]">
                      <h3 className="font-display text-sm font-bold text-[#26372F]">
                        1. Data Diri
                      </h3>
                      <button
                        type="button"
                        onClick={() => setStep(1)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#365B48] hover:underline cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit Data</span>
                      </button>
                    </div>
                    <div className="text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">Nama panggilan</span>
                        <span className="font-semibold">{form.nickname}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">Jenis kelamin</span>
                        <span className="font-semibold">
                          {form.biologicalSex === "male" ? "Laki-laki" : "Perempuan"}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">Usia</span>
                        <span className="font-semibold">{form.ageYears} tahun</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">BB / TB</span>
                        <span className="font-semibold">
                          {form.weightKg} kg • {form.heightCm} cm
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card 2 */}
                  <div className="rounded-[20px] border border-[#D7E6DC] bg-[#F8FAF7] p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between pb-2 border-b border-[#D7E6DC]">
                      <h3 className="font-display text-sm font-bold text-[#26372F]">
                        2. Gaya Hidup
                      </h3>
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#365B48] hover:underline cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit Data</span>
                      </button>
                    </div>
                    <div className="text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">Aktivitas fisik</span>
                        <span className="font-semibold">{activityLabel}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">Olahraga</span>
                        <span className="font-semibold">{exerciseLabel}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">Frekuensi makan</span>
                        <span className="font-semibold">{form.mealsPerDay} kali/hari</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">Waktu memasak</span>
                        <span className="font-semibold">{form.prepTimeLabel}</span>
                      </div>
                    </div>
                  </div>

                  {/* Card 3 */}
                  <div className="rounded-[20px] border border-[#D7E6DC] bg-[#F8FAF7] p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between pb-2 border-b border-[#D7E6DC]">
                      <h3 className="font-display text-sm font-bold text-[#26372F]">
                        3. Preferensi Makanan
                      </h3>
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#365B48] hover:underline cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit Data</span>
                      </button>
                    </div>
                    <div className="text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">Pola diet</span>
                        <span className="font-semibold">{dietLabel}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#53625A]">Alergi</span>
                        <span className="font-semibold text-right">
                          {form.allergens.length > 0
                            ? form.allergens
                                .map((c) => ALLERGEN_PILLS.find((a) => a.code === c)?.label || c)
                                .join(", ")
                            : "Tidak ada"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#53625A]">Intoleransi</span>
                        <span className="font-semibold text-right">
                          {form.intoleranceText.trim() || "Tidak ada"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#53625A]">Makanan dihindari</span>
                        <span className="font-semibold text-right">
                          {form.dislikedTags.length > 0
                            ? form.dislikedTags.join(", ")
                            : "Tidak ada"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card 4 */}
                  <div className="rounded-[20px] border border-[#D7E6DC] bg-[#F8FAF7] p-4 flex flex-col gap-2">
                    <div className="flex items-center justify-between pb-2 border-b border-[#D7E6DC]">
                      <h3 className="font-display text-sm font-bold text-[#26372F]">
                        4. Anggaran &amp; Sumber Makanan
                      </h3>
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#365B48] hover:underline cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        <span>Edit Data</span>
                      </button>
                    </div>
                    <div className="text-xs space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-[#53625A]">Anggaran harian</span>
                        <span className="font-semibold text-[#365B48]">
                          {form.dailyBudget
                            ? `Rp${form.dailyBudget.toLocaleString("id-ID")}/hari`
                            : "Belum diisi"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-[#53625A]">Sumber makanan</span>
                        <span className="font-semibold text-right">
                          {form.foodSources.length > 0
                            ? form.foodSources.join(", ")
                            : "Fleksibel"}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Confirmation Box */}
                <div className="rounded-[20px] bg-[#DCEAF4]/60 border border-[#D7E6DC] p-5 flex flex-col gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#26372F]">
                      Semua sudah sesuai?
                    </h3>
                    <p className="text-xs text-[#53625A]">
                      Informasi ini akan digunakan untuk menghitung estimasi kebutuhan energi dan
                      rekomendasi gizi personalmu.
                    </p>
                  </div>

                  <label className="flex items-center gap-3 rounded-2xl bg-white border border-[#D7E6DC] px-4 py-3 text-xs font-medium text-[#26372F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.confirmed}
                      onChange={(e) => setForm({ ...form, confirmed: e.target.checked })}
                      className="h-4 w-4 accent-[#365B48]"
                    />
                    <span>
                      Saya telah memeriksa dan memastikan informasi profil yang saya masukkan sudah
                      benar.
                    </span>
                  </label>
                </div>
              </div>
            )}

            {/* Desktop Footer Navigation inside Card */}
            <div className="hidden lg:flex items-center justify-between pt-4 border-t border-[#D7E6DC]">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#D7E6DC] px-6 py-3 text-sm font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Kembali</span>
                </button>
              ) : (
                <div />
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-8 py-3 text-sm font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
                >
                  <span>Lanjutkan</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSubmitProfile}
                  className="inline-flex items-center gap-2 rounded-full bg-[#365B48] px-8 py-3 text-sm font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-60 cursor-pointer"
                >
                  <span>{saving ? "Menghitung..." : "Hitung Kebutuhan Giziku"}</span>
                  <CheckCircle2 className="h-4 w-4" />
                </button>
              )}
            </div>
          </section>

          {/* Desktop Right Context Sidebar */}
          <aside className="hidden lg:flex lg:col-span-4 flex-col gap-4">
            <div className="rounded-3xl bg-[#E5F0E6] border border-[#D7E6DC] p-6 flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#365B48] text-white">
                  {step === 1 && <Sparkles className="h-5 w-5" />}
                  {step === 2 && <HeartPulse className="h-5 w-5" />}
                  {step === 3 && <SlidersHorizontal className="h-5 w-5" />}
                  {step === 4 && <ClipboardCheck className="h-5 w-5" />}
                </div>
                <div>
                  <p className="font-display text-base font-semibold text-[#26372F]">
                    {step === 1 && "Pendamping Gizi Personal"}
                    {step === 2 && "Mengapa Aktivitas Penting?"}
                    {step === 3 && "Rekomendasi Lebih Personal"}
                    {step === 4 && "Siap Dihitung!"}
                  </p>
                  <p className="text-xs text-[#53625A]">
                    {step === 1 && "Bukan diet ketat, tapi seimbang"}
                    {step === 2 && "Konteks perhitungan TDEE"}
                    {step === 3 && "Aman, sesuai selera & hemat"}
                    {step === 4 && "Standar AKG Indonesia 2019"}
                  </p>
                </div>
              </div>
              <p className="text-xs leading-[18px] text-[#26372F]">
                {step === 1 &&
                  "Kami memakai standar AKG Indonesia 2019 yang disesuaikan dengan rutinitas mahasiswa dan anggaran harianmu."}
                {step === 2 &&
                  "Tingkat aktivitas membantu memperkirakan kebutuhan energi harianmu berdasarkan rutinitas dan pergerakan tubuh."}
                {step === 3 &&
                  "Kami akan menyesuaikan pilihan makanan berdasarkan alergi, preferensi, dan anggaran harianmu."}
                {step === 4 &&
                  "Setelah konfirmasi, kami akan menampilkan target energi harian, makronutrien, mikronutrien penting, dan pembagian porsi makan yang sesuai dengan profilmu."}
              </p>
            </div>

            {step < 4 ? (
              <div className="rounded-3xl bg-white border border-[#D7E6DC] p-6 flex flex-col gap-2">
                <p className="text-xs font-semibold text-[#26372F] mb-1">Ringkasan Sementara</p>
                <div className="flex justify-between py-1.5 border-b border-[#D7E6DC] text-xs">
                  <span className="text-[#53625A]">Nama</span>
                  <span className="font-medium text-[#26372F]">{form.nickname || "Belum diisi"}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#D7E6DC] text-xs">
                  <span className="text-[#53625A]">Usia / BB / TB</span>
                  <span className="font-medium text-[#26372F]">
                    {form.ageYears} th • {form.weightKg} kg • {form.heightCm} cm
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#D7E6DC] text-xs">
                  <span className="text-[#53625A]">Aktivitas</span>
                  <span className="font-medium text-[#365B48]">{activityLabel}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#D7E6DC] text-xs">
                  <span className="text-[#53625A]">Preferensi diet</span>
                  <span className="font-medium text-[#26372F]">{dietLabel}</span>
                </div>
                <div className="flex justify-between py-1.5 text-xs">
                  <span className="text-[#53625A]">Anggaran</span>
                  <span className="font-medium text-[#365B48]">
                    {form.dailyBudget
                      ? `Rp${form.dailyBudget.toLocaleString("id-ID")}/hari`
                      : "Belum diisi"}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-white border border-[#D7E6DC] p-6 flex flex-col gap-2">
                <p className="text-xs font-semibold text-[#26372F]">Catatan Privasi &amp; Edukasi</p>
                <p className="text-xs leading-[18px] text-[#53625A]">
                  NutriBalance adalah alat bantu gaya hidup dan edukasi nutrisi, bukan pengganti
                  diagnosis medis atau konsultasi klinis profesional.
                </p>
              </div>
            )}
          </aside>
        </div>
      </main>

      {/* Mobile Sticky Bottom CTA Bar */}
      <footer className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-[#D7E6DC] p-4 flex items-center gap-2">
        {step > 1 && (
          <button
            type="button"
            onClick={handleBack}
            className="flex-1 rounded-full border border-[#D7E6DC] py-3 text-sm font-semibold text-[#26372F]"
          >
            Kembali
          </button>
        )}
        {step < 4 ? (
          <button
            type="button"
            onClick={handleNext}
            className="flex-1 rounded-full bg-[#365B48] py-3 text-sm font-semibold text-white"
          >
            Lanjutkan
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={handleSubmitProfile}
            className="flex-[1.6] rounded-full bg-[#365B48] py-3 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? "Menghitung..." : "Hitung Kebutuhan Giziku"}
          </button>
        )}
      </footer>
    </div>
  );
}
