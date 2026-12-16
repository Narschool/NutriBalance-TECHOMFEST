"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  BatteryCharging,
  ChevronDown,
  ChevronUp,
  Frown,
  Meh,
  Moon,
  PenLine,
  Smile,
  Sprout,
} from "lucide-react";
import type { MoodCheckinResponse, ProfileResponse } from "@/lib/types";

export type MoodValue = "happy" | "calm" | "anxious" | "tired" | "overwhelmed" | "stressed" | "low";

export interface CheckinFormSubmitPayload {
  mood_state: MoodValue;
  stress_level: number;
  academic_workload: number;
  energy_level: number | null;
  optional_note?: string;
  recordOnly: boolean;
}

interface CekKondisiViewProps {
  profile: ProfileResponse;
  initialPreset?: {
    mood_state: MoodValue;
    stress_level: number;
    academic_workload: number;
  } | null;
  editingCheckin?: MoodCheckinResponse | null;
  onSubmit: (payload: CheckinFormSubmitPayload) => Promise<void>;
  onOpenHistory: () => void;
  onBackToHub: () => void;
}

const MOOD_CARDS: Array<{
  value: "happy" | "calm" | "anxious" | "tired" | "overwhelmed";
  label: string;
  desc: string;
  shortDesc: string;
  iconBg: string;
  iconColor: string;
  Icon: typeof Smile;
}> = [
  {
    value: "happy",
    label: "Senang",
    desc: "Ringan & bersemangat",
    shortDesc: "Ringan",
    iconBg: "bg-[#E5F0E6]",
    iconColor: "text-[#365B48]",
    Icon: Smile,
  },
  {
    value: "calm",
    label: "Tenang",
    desc: "Stabil & terkendali",
    shortDesc: "Stabil",
    iconBg: "bg-[#DCEAF4]",
    iconColor: "text-[#365B48]",
    Icon: Meh,
  },
  {
    value: "anxious",
    label: "Cemas",
    desc: "Gelisah memikirkan tugas",
    shortDesc: "Gelisah",
    iconBg: "bg-[#F1C98B]/60",
    iconColor: "text-[#281900]",
    Icon: Frown,
  },
  {
    value: "tired",
    label: "Lelah",
    desc: "Butuh jeda & istirahat",
    shortDesc: "Butuh jeda",
    iconBg: "bg-[#DCEAF4]",
    iconColor: "text-[#101D24]",
    Icon: Moon,
  },
  {
    value: "overwhelmed",
    label: "Kewalahan",
    desc: "Terlalu banyak tuntutan",
    shortDesc: "Terlalu banyak tuntutan hari ini",
    iconBg: "bg-[#F1C98B]/70",
    iconColor: "text-[#281900]",
    Icon: BatteryCharging,
  },
];

const STRESS_CARDS = [
  { value: 1, label: "Sangat Rendah" },
  { value: 2, label: "Rendah" },
  { value: 3, label: "Sedang" },
  { value: 4, label: "Tinggi" },
  { value: 5, label: "Sangat Tinggi" },
];

const WORKLOAD_CARDS = [
  {
    value: 1,
    label: "Ringan",
    desc: "Jadwal santai, belum ada tenggat waktu mendesak.",
    shortDesc: "Jadwal santai",
  },
  {
    value: 3,
    label: "Sedang",
    desc: "Kuliah, tugas rutin, dan kegiatan berjalan normal.",
    shortDesc: "Normal",
  },
  {
    value: 4,
    label: "Berat",
    desc: "Banyak laporan, praktikum, atau rapat organisasi.",
    shortDesc: "Banyak tugas",
  },
  {
    value: 5,
    label: "Sangat Padat",
    desc: "Minggu ujian, revisi, atau deadline bertumpuk.",
    shortDesc: "Ujian / deadline",
  },
];

const ENERGY_CHIPS = [
  { value: 5, label: "Sangat Berenergi" },
  { value: 4, label: "Cukup Berenergi" },
  { value: 3, label: "Biasa Saja" },
  { value: 2, label: "Lelah" },
  { value: 1, label: "Sangat Lelah" },
];

export function CekKondisiView({
  profile,
  initialPreset,
  editingCheckin,
  onSubmit,
  onOpenHistory,
  onBackToHub,
}: CekKondisiViewProps) {
  const [mood, setMood] = useState<MoodValue | null>(
    editingCheckin
      ? (editingCheckin.mood_state as MoodValue)
      : initialPreset?.mood_state ?? null
  );
  const [stress, setStress] = useState<number | null>(
    editingCheckin ? editingCheckin.stress_level : initialPreset?.stress_level ?? null
  );
  const [workload, setWorkload] = useState<number>(
    editingCheckin ? editingCheckin.academic_workload : initialPreset?.academic_workload ?? 3
  );
  const [energy, setEnergy] = useState<number | null>(
    editingCheckin ? editingCheckin.energy_level : null
  );
  const [noteOpen, setNoteOpen] = useState(Boolean(editingCheckin?.optional_note));
  const [note, setNote] = useState(editingCheckin?.optional_note || "");
  const [recordOnly, setRecordOnly] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (editingCheckin) {
      setMood(editingCheckin.mood_state as MoodValue);
      setStress(editingCheckin.stress_level);
      setWorkload(editingCheckin.academic_workload);
      setEnergy(editingCheckin.energy_level);
      setNote(editingCheckin.optional_note || "");
      setNoteOpen(Boolean(editingCheckin.optional_note));
    } else if (initialPreset) {
      setMood(initialPreset.mood_state);
      setStress(initialPreset.stress_level);
      setWorkload(initialPreset.academic_workload);
    }
  }, [editingCheckin, initialPreset]);

  const filledCoreCount =
    (mood ? 1 : 0) + (stress ? 1 : 0) + (workload ? 1 : 0);
  const progressPct = Math.max(10, Math.round((filledCoreCount / 3) * 100));

  async function handleSubmit() {
    if (!mood) {
      setErrorMsg("Pilih salah satu suasana hati di Bagian 1 terlebih dahulu.");
      return;
    }
    if (!stress) {
      setErrorMsg("Pilih tingkat stres (1–5) di Bagian 2 terlebih dahulu.");
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onSubmit({
        mood_state: mood,
        stress_level: stress,
        academic_workload: workload,
        energy_level: energy,
        optional_note: note.trim() ? note.trim() : undefined,
        recordOnly,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menyimpan check-in.");
    } finally {
      setSubmitting(false);
    }
  }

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
              <span className="text-[#26372F]">
                {editingCheckin ? "Ubah Check-in" : "Cek Kondisi Sekarang"}
              </span>
            </div>
            <h2 className="font-display text-[22px] font-bold leading-[30px] text-[#26372F]">
              Bagaimana Kondisimu Hari Ini?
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
            aria-label="Kembali ke Ruang Tenang"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h2 className="font-display text-base font-semibold text-[#26372F]">
              Bagaimana Kondisimu?
            </h2>
            <p className="text-xs text-[#53625A]">Check-in 15 Detik • Ruang Tenang</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenHistory}
          className="rounded-full bg-[#E5F0E6] px-3 py-1 text-[11px] font-medium text-[#26372F] cursor-pointer"
        >
          Riwayat
        </button>
      </div>

      <div className="max-w-4xl w-full mx-auto flex flex-col gap-5">
        {/* Progress Banner */}
        <section className="rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-4 sm:p-6 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#101D24]">
                Check-in 15 Detik
              </span>
              <span className="text-xs font-semibold text-[#101D24] sm:text-[#53625A]">
                <span className="sm:hidden">Progres Check-in: </span>
                {filledCoreCount} / 3{" "}
                <span className="hidden sm:inline">bagian utama </span>terisi
              </span>
            </div>
            <span className="hidden sm:inline text-xs text-[#53625A]">
              Data hanya untuk menyesuaikan dukungan harianmu
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-white overflow-hidden">
            <div
              className="h-full rounded-full bg-[#365B48] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </section>

        {errorMsg && (
          <div className="rounded-2xl bg-[#FFEDEA] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#690005]">
            {errorMsg}
          </div>
        )}

        {/* Section 1: Mood */}
        <section className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-8 shadow-xs flex flex-col gap-4">
          <div>
            <p className="text-[11px] sm:text-xs font-semibold text-[#365B48]">
              <span className="sm:hidden">1. Suasana Hati (Wajib)</span>
              <span className="hidden sm:inline">Bagian 1 • Wajib</span>
            </p>
            <h3 className="font-display text-base sm:text-lg font-semibold text-[#26372F] mt-0.5">
              <span className="sm:hidden">Apa yang paling kamu rasakan sekarang?</span>
              <span className="hidden sm:inline">
                Apa yang paling menggambarkan perasaanmu saat ini?
              </span>
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {MOOD_CARDS.map((card, idx) => {
              const Icon = card.Icon;
              const active = mood === card.value;
              return (
                <button
                  key={card.value}
                  type="button"
                  onClick={() => setMood(card.value)}
                  className={`rounded-3xl p-3 sm:p-4 text-left sm:text-center flex sm:flex-col items-center gap-2.5 sm:gap-1.5 cursor-pointer transition-all ${
                    idx === 4 ? "col-span-2 sm:col-span-1" : ""
                  } ${
                    active
                      ? "bg-[#E5F0E6]/60 border-2 border-[#365B48]"
                      : "bg-white border border-[#D7E6DC] hover:bg-[#F8FAF7]"
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full ${card.iconBg} ${card.iconColor}`}
                  >
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-display text-xs sm:text-base font-semibold text-[#26372F]">
                      {card.label}
                    </p>
                    <p className="text-xs text-[#53625A] leading-[18px]">
                      <span className="sm:hidden">{card.shortDesc}</span>
                      <span className="hidden sm:inline">{card.desc}</span>
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 2: Stress Level */}
        <section className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-8 shadow-xs flex flex-col gap-4">
          <div>
            <p className="text-[11px] sm:text-xs font-semibold text-[#365B48]">
              <span className="sm:hidden">2. Tingkat Stres (Wajib)</span>
              <span className="hidden sm:inline">Bagian 2 • Wajib</span>
            </p>
            <h3 className="font-display text-base sm:text-lg font-semibold text-[#26372F] mt-0.5">
              <span className="sm:hidden">Skala stresmu hari ini (1–5)</span>
              <span className="hidden sm:inline">Seberapa tinggi tingkat stresmu hari ini?</span>
            </h3>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {STRESS_CARDS.map((s) => {
              const active = stress === s.value;
              return (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setStress(s.value)}
                  className={`rounded-[20px] sm:rounded-3xl py-2.5 px-2 sm:p-4 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all ${
                    active
                      ? "bg-[#E5F0E6]/60 border-2 border-[#365B48]"
                      : "bg-white border border-[#D7E6DC] hover:bg-[#F8FAF7]"
                  }`}
                >
                  <span className="font-display text-base sm:text-[22px] font-semibold sm:font-bold text-[#26372F]">
                    {s.value}
                  </span>
                  <span className="hidden sm:block text-center text-xs font-semibold text-[#53625A]">
                    {s.label}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-[20px] bg-[#DCEAF4]/60 border border-[#D7E6DC] px-4 py-2.5 sm:p-4 text-xs sm:text-sm text-[#26372F]">
            <span className="sm:hidden">1 = Sangat Rendah • 5 = Sangat Tinggi</span>
            <span className="hidden sm:inline">
              Pilih angka 1 hingga 5 yang paling mendekati rasa tegang atau beban pikiranmu saat
              ini.
            </span>
          </div>
        </section>

        {/* Section 3: Academic Workload */}
        <section className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-8 shadow-xs flex flex-col gap-4">
          <div>
            <p className="text-[11px] sm:text-xs font-semibold text-[#365B48]">
              <span className="sm:hidden">3. Beban Kuliah</span>
              <span className="hidden sm:inline">Bagian 3 • Konteks Akademik</span>
            </p>
            <h3 className="font-display text-base sm:text-lg font-semibold text-[#26372F] mt-0.5">
              <span className="sm:hidden">Padatnya jadwal kuliahmu hari ini</span>
              <span className="hidden sm:inline">
                Bagaimana beban kuliah atau aktivitasmu hari ini?
              </span>
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {WORKLOAD_CARDS.map((w) => {
              const active = workload === w.value;
              return (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => setWorkload(w.value)}
                  className={`rounded-3xl p-3 sm:p-4 text-left flex flex-col justify-center gap-1 cursor-pointer transition-all ${
                    active
                      ? "bg-[#E5F0E6]/60 border-2 border-[#365B48]"
                      : "bg-white border border-[#D7E6DC] hover:bg-[#F8FAF7]"
                  }`}
                >
                  <p className="font-display text-xs sm:text-base font-semibold text-[#26372F]">
                    {w.label}
                  </p>
                  <p className="text-xs text-[#53625A] leading-[18px]">
                    <span className="sm:hidden">{w.shortDesc}</span>
                    <span className="hidden sm:inline">{w.desc}</span>
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 4: Optional Energy & Note */}
        <section className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-8 shadow-xs flex flex-col gap-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] sm:text-xs font-semibold text-[#53625A]">
                <span className="sm:hidden">4. Energi Fisik (Opsional)</span>
                <span className="hidden sm:inline">Bagian 4 • Opsional (Boleh dilewati)</span>
              </p>
              <h3 className="hidden sm:block font-display text-lg font-semibold text-[#26372F] mt-0.5">
                Bagaimana tingkat energi fisikmu sekarang?
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setEnergy(null);
                setNote("");
                setNoteOpen(false);
              }}
              className="rounded-full sm:border sm:border-[#D7E6DC] sm:px-4 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-[#365B48] sm:text-[#53625A] hover:bg-[#F8FAF7] cursor-pointer"
            >
              <span className="sm:hidden">Lewati</span>
              <span className="hidden sm:inline">Lewati Bagian Ini</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {ENERGY_CHIPS.map((chip) => {
              const active = energy === chip.value;
              return (
                <button
                  key={chip.value}
                  type="button"
                  onClick={() => setEnergy(active ? null : chip.value)}
                  className={`rounded-full px-3 sm:px-4 py-1.5 sm:py-2 text-[11px] sm:text-xs font-medium sm:font-semibold cursor-pointer transition-colors ${
                    active
                      ? "bg-[#365B48] text-white"
                      : "bg-white border border-[#D7E6DC] text-[#26372F] hover:bg-[#F8FAF7]"
                  }`}
                >
                  {chip.label}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-[#D7E6DC] flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => setNoteOpen((v) => !v)}
              className="self-start inline-flex items-center gap-1.5 text-xs font-semibold text-[#365B48] cursor-pointer"
            >
              <PenLine className="h-4 w-4" />
              <span>Ada sesuatu yang ingin kamu ceritakan? (Opsional)</span>
              {noteOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>

            {noteOpen && (
              <textarea
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Catatan singkat untuk dirimu sendiri (dijaga privat sesuai UU PDP)..."
                className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] p-3 text-xs sm:text-sm text-[#26372F] outline-hidden focus:border-[#365B48]"
              />
            )}

            <label className="inline-flex items-center gap-2 text-xs text-[#53625A] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={recordOnly}
                onChange={(e) => setRecordOnly(e.target.checked)}
                className="h-4 w-4 rounded border-[#D7E6DC] accent-[#365B48]"
              />
              <span>Saya hanya ingin mencatat perasaan hari ini tanpa rekomendasi makanan.</span>
            </label>
          </div>
        </section>

        {/* Bottom Actions */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pb-6">
          <button
            type="button"
            onClick={onBackToHub}
            className="rounded-full border border-[#D7E6DC] bg-white px-6 py-3 text-xs sm:text-sm font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer text-center"
          >
            Kembali ke Ruang Tenang
          </button>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit()}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-[#365B48] px-8 py-3 text-sm font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-60 cursor-pointer"
          >
            <Sprout className="h-4 w-4" />
            <span>
              {submitting
                ? "Menyimpan & Menyusun Dukungan..."
                : editingCheckin
                  ? "Simpan Perubahan"
                  : "Cek Kondisiku"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
