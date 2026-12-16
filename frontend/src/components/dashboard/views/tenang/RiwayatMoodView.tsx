"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Plus, Smile } from "lucide-react";
import type { MoodCheckinResponse, ProfileResponse } from "@/lib/types";

interface RiwayatMoodViewProps {
  profile: ProfileResponse;
  checkins: MoodCheckinResponse[];
  onStartCheckin: () => void;
  onEditCheckin: (checkin: MoodCheckinResponse) => void;
  onDeleteCheckin: (checkinId: string) => Promise<void>;
  onBackToHub: () => void;
}

const MOOD_LABELS: Record<string, string> = {
  happy: "Senang",
  calm: "Tenang",
  anxious: "Cemas",
  tired: "Lelah",
  overwhelmed: "Kewalahan",
  stressed: "Tertekan",
  low: "Rendah",
};

const WORKLOAD_LABELS: Record<number, string> = {
  1: "Ringan",
  2: "Ringan",
  3: "Sedang",
  4: "Berat",
  5: "Sangat Padat",
};

const DAY_NAMES_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export function RiwayatMoodView({
  profile,
  checkins,
  onStartCheckin,
  onEditCheckin,
  onDeleteCheckin,
  onBackToHub,
}: RiwayatMoodViewProps) {
  const [emptyPreview, setEmptyPreview] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const visibleCheckins = emptyPreview ? [] : checkins;

  const weeklyBars = useMemo(() => {
    const days: Array<{ iso: string; shortLabel: string; letter: string; avgStress: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getTime() - i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const shortLabel = DAY_NAMES_ID[d.getDay()];
      const dayRecords = visibleCheckins.filter(
        (c) => (c.created_at || "").slice(0, 10) === iso
      );
      const avg =
        dayRecords.length > 0
          ? dayRecords.reduce((sum, item) => sum + item.stress_level, 0) / dayRecords.length
          : 0;
      days.push({
        iso,
        shortLabel,
        letter: shortLabel.slice(0, 1),
        avgStress: Number(avg.toFixed(1)),
      });
    }
    return days;
  }, [visibleCheckins]);

  const avgStressWeek = useMemo(() => {
    if (visibleCheckins.length === 0) return 0;
    const total = visibleCheckins.reduce((sum, c) => sum + c.stress_level, 0);
    return Number((total / visibleCheckins.length).toFixed(1));
  }, [visibleCheckins]);

  async function handleDelete(id: string) {
    setDeletingId(id);
    try {
      await onDeleteCheckin(id);
    } finally {
      setDeletingId(null);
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
              <span className="text-[#26372F]">Riwayat Mood &amp; Mingguan</span>
            </div>
            <h2 className="font-display text-[22px] font-bold leading-[30px] text-[#26372F]">
              Riwayat Mood &amp; Ringkasan Mingguan
            </h2>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setEmptyPreview((v) => !v)}
            className="rounded-full border border-[#D7E6DC] bg-white px-4 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            {emptyPreview ? "Tampilkan Riwayat" : "Lihat Tampilan Kosong"}
          </button>
          <button
            type="button"
            onClick={onStartCheckin}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Cek Kondisi Sekarang</span>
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
            aria-label="Kembali"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h2 className="font-display text-lg font-semibold text-[#26372F]">Riwayat Mood</h2>
        </div>
        <button
          type="button"
          onClick={onStartCheckin}
          className="rounded-full bg-[#365B48] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
        >
          + Check-in
        </button>
      </div>

      {/* Top Row: 7-Day Trend Bars + Weekly Insight Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Desktop 7-day trend chart / Mobile combined card */}
        <section className="lg:col-span-7 rounded-3xl bg-[#DCEAF4] lg:bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="hidden lg:block text-xs font-semibold text-[#53625A]">
                Tren 7 Hari Terakhir
              </p>
              <h3 className="font-display text-sm lg:text-lg font-semibold text-[#26372F]">
                <span className="lg:hidden">Ringkasan Minggu Ini</span>
                <span className="hidden lg:inline">Pola Stres &amp; Beban</span>
              </h3>
            </div>
            <span className="rounded-full bg-[#E5F0E6] lg:bg-[#E5F0E6] px-3 py-1 text-[11px] font-semibold text-[#26372F]">
              <span className="lg:hidden">Rata-rata {avgStressWeek}/5</span>
              <span className="hidden lg:inline">Skala 1–5</span>
            </span>
          </div>

          <div className="grid grid-cols-7 gap-2 items-end h-40 pt-4">
            {weeklyBars.map((bar) => {
              const heightPct = bar.avgStress > 0 ? Math.max(20, (bar.avgStress / 5) * 100) : 14;
              const isHigh = bar.avgStress >= 3.8;
              return (
                <div key={bar.iso} className="flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[11px] font-semibold text-[#53625A]">
                    {bar.avgStress > 0 ? bar.avgStress : "-"}
                  </span>
                  <div
                    className={`w-6 sm:w-8 rounded-full transition-all duration-300 ${
                      bar.avgStress === 0
                        ? "bg-[#D7E6DC]/60"
                        : isHigh
                          ? "bg-[#7E5700]"
                          : "bg-[#365B48]"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                  <span className="text-[11px] font-medium text-[#53625A]">
                    <span className="lg:hidden">{bar.letter}</span>
                    <span className="hidden lg:inline">{bar.shortLabel}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Desktop Wawasan Tenang Card */}
        <section className="hidden lg:flex lg:col-span-5 rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-6 flex-col justify-between gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="self-start rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#101D24]">
              Ringkasan Minggu Ini
            </span>
            <h3 className="font-display text-lg font-semibold text-[#26372F]">Wawasan Tenang</h3>
            <p className="text-xs leading-[18px] text-[#53625A]">
              {visibleCheckins.length === 0
                ? "Belum ada catatan check-in pada pratinjau ini. Lakukan check-in 15 detik untuk melacak pola stresmu."
                : avgStressWeek >= 3.5
                  ? "Minggu ini beban stresmu terasa cukup tinggi. Jadwalkan jeda napas 1 menit dan menu hangat praktis sebelum belajar."
                  : "Suasana hatimu cenderung stabil saat beban kuliah ringan hingga sedang, dan meningkat tekanannya menjelang tenggat tugas."}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-white p-3.5 border border-[#D7E6DC]">
              <p className="text-[11px] text-[#53625A]">Total Check-in</p>
              <p className="font-display text-[22px] font-bold text-[#26372F]">
                {visibleCheckins.length}
              </p>
            </div>
            <div className="rounded-2xl bg-white p-3.5 border border-[#D7E6DC]">
              <p className="text-[11px] text-[#53625A]">Rata-rata Stres</p>
              <p className="font-display text-[22px] font-bold text-[#26372F]">
                {avgStressWeek} / 5
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Catatan Check-in List */}
      <section className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-6 shadow-xs flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base sm:text-lg font-semibold text-[#26372F]">
            Catatan Check-in
          </h3>
          <span className="hidden sm:inline text-xs text-[#53625A]">
            Bisa check-in lebih dari sekali sehari
          </span>
        </div>

        {visibleCheckins.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#D7E6DC] bg-[#F8FAF7] p-8 text-center flex flex-col items-center gap-3">
            <Smile className="h-8 w-8 text-[#365B48]" />
            <p className="font-display text-sm font-semibold text-[#26372F]">
              Belum Ada Catatan Check-in
            </p>
            <p className="text-xs text-[#53625A] max-w-sm">
              Luangkan 15 detik untuk mencatat suasana hati, stres, dan beban kuliah agar
              NutriBalance bisa menyesuaikan menu hangat untukmu.
            </p>
            <button
              type="button"
              onClick={onStartCheckin}
              className="rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
            >
              + Mulai Check-in Sekarang
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {visibleCheckins.map((item) => {
              const dt = new Date(item.created_at);
              const dateLabel = Number.isNaN(dt.getTime())
                ? "Baru saja"
                : dt.toLocaleString("id-ID", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                  });
              const workloadText = WORKLOAD_LABELS[item.academic_workload] || "Sedang";
              const isDeleting = deletingId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-3xl lg:rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-3.5 sm:p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-xs sm:text-sm font-semibold text-[#26372F]">
                        {MOOD_LABELS[item.mood_state] || item.mood_state}
                      </span>
                      <span className="rounded-full bg-[#DCEAF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#101D24]">
                        Stres {item.stress_level}/5
                      </span>
                      <span className="hidden sm:inline text-xs text-[#53625A]">
                        Beban: {workloadText} • {dateLabel}
                      </span>
                    </div>
                    <p className="sm:hidden text-xs text-[#53625A] mt-0.5">
                      {workloadText} • {dateLabel}
                    </p>
                    {item.optional_note && (
                      <p className="text-xs italic text-[#53625A] mt-1 truncate">
                        &ldquo;{item.optional_note}&rdquo;
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEditCheckin(item)}
                      className="rounded-full border border-[#D7E6DC] bg-white px-3 py-1 text-[11px] font-semibold text-[#26372F] hover:bg-[#E5F0E6]/40 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => void handleDelete(item.id)}
                      className="rounded-full border border-[#D7E6DC] bg-white px-3 py-1 text-[11px] font-semibold text-[#BA1A1A] hover:bg-[#FFEDEA] disabled:opacity-60 cursor-pointer"
                    >
                      {isDeleting ? "..." : "Hapus"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
