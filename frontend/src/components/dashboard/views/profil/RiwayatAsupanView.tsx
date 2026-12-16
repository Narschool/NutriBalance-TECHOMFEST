"use client";

import { useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import type { AKGTargetResponse, WeeklyProgressResponse } from "@/lib/types";

interface RiwayatAsupanViewProps {
  weekly: WeeklyProgressResponse;
  akg: AKGTargetResponse;
  onOpenDate: (isoDate: string) => void;
  onAddFood: () => void;
  onBack: () => void;
}

const SHORT_DAYS_ID = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

function formatShortDay(dateStr: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return SHORT_DAYS_ID[dt.getUTCDay()];
  }
  return dateStr.slice(0, 3);
}

function formatLongDateId(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

function formatKcalCompact(kcal: number): string {
  if (kcal >= 1000) {
    return `${(kcal / 1000).toFixed(1)}k`;
  }
  return `${Math.round(kcal)}`;
}

export function RiwayatAsupanView({
  weekly,
  akg,
  onOpenDate,
  onAddFood,
  onBack,
}: RiwayatAsupanViewProps) {
  const [showEmptyDemo, setShowEmptyDemo] = useState(false);

  const days = showEmptyDemo ? [] : weekly.days;
  const loggedDaysList = days.filter((d) => d.meal_count > 0);
  const loggedCount = loggedDaysList.length;

  const avgKcal =
    loggedCount > 0
      ? Math.round(
          loggedDaysList.reduce((acc, d) => acc + Number(d.totals.energy_kcal ?? 0), 0) / loggedCount
        )
      : null;
  const avgProtein =
    loggedCount > 0
      ? Math.round(
          loggedDaysList.reduce((acc, d) => acc + Number(d.totals.protein_g ?? 0), 0) / loggedCount
        )
      : null;
  const ironDays = loggedDaysList.filter((d) => d.totals.iron_mg !== undefined && d.totals.iron_mg !== null);
  const avgIron =
    ironDays.length > 0
      ? Number(
          (
            ironDays.reduce((acc, d) => acc + Number(d.totals.iron_mg ?? 0), 0) / ironDays.length
          ).toFixed(1)
        )
      : null;

  const proteinTarget = akg.targets_json.protein_g || 65;
  const ironTarget = akg.targets_json.iron_mg || 15;
  const maxBarKcal = Math.max(
    akg.targets_json.energy_kcal || 2000,
    ...days.map((d) => Number(d.totals.energy_kcal ?? 0))
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="rounded-3xl bg-white border border-[#D7E6DC] px-4 py-4 sm:px-6 sm:py-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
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
              <span className="text-[#26372F]">Riwayat Asupan Gizi</span>
            </div>
            <h2 className="font-display text-base sm:text-[22px] font-bold text-[#26372F]">
              Riwayat Asupan Gizi
            </h2>
            <p className="hidden sm:block text-xs text-[#53625A]">
              Tinjau catatan harian sebelumnya dan pola asupan mingguanmu.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowEmptyDemo((v) => !v)}
            className="hidden sm:inline-flex rounded-full border border-[#D7E6DC] bg-white px-4 py-2 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
          >
            {showEmptyDemo ? "Tampilkan Data Asli" : "Lihat Tampilan Kosong"}
          </button>
          <button
            type="button"
            onClick={onAddFood}
            className="inline-flex items-center gap-1 rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white hover:bg-[#2C4B3B] cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="sm:hidden">Catat</span>
            <span className="hidden sm:inline">Catat Makanan</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-3xl bg-white border border-[#D7E6DC] p-4 sm:p-5 shadow-xs flex flex-col gap-1">
          <span className="text-xs text-[#53625A]">Rata-rata Kalori Harian</span>
          <p className="font-display text-xl sm:text-2xl font-bold text-[#365B48] sm:text-[#26372F]">
            {avgKcal !== null ? `${avgKcal.toLocaleString("id-ID")} kkal` : "—"}
          </p>
          <span className="hidden sm:block text-xs text-[#53625A]">
            Dari {loggedCount} hari tercatat
          </span>
        </div>

        <div className="hidden sm:flex rounded-3xl bg-white border border-[#D7E6DC] p-5 shadow-xs flex-col gap-1">
          <span className="text-xs text-[#53625A]">Rata-rata Protein</span>
          <p className="font-display text-2xl font-bold text-[#26372F]">
            {avgProtein !== null ? `${avgProtein} g / hari` : "—"}
          </p>
          <span className="text-xs text-[#53625A]">
            {avgProtein !== null ? `${Math.round((avgProtein / proteinTarget) * 100)}% target harian` : "Belum ada catatan"}
          </span>
        </div>

        <div className="hidden sm:flex rounded-3xl bg-white border border-[#D7E6DC] p-5 shadow-xs flex-col gap-1">
          <span className="text-xs text-[#53625A]">Kontribusi Zat Besi</span>
          <p className="font-display text-2xl font-bold text-[#26372F]">
            {avgIron !== null ? `${avgIron} mg / hari` : "—"}
          </p>
          <span className="text-xs text-[#53625A]">
            {avgIron !== null ? `${Math.round((avgIron / ironTarget) * 100)}% target harian` : "Belum ada catatan"}
          </span>
        </div>

        <div className="rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-4 sm:p-5 shadow-xs flex flex-col gap-1">
          <span className="text-xs text-[#53625A]">
            <span className="sm:hidden">Konsistensi</span>
            <span className="hidden sm:inline">Konsistensi Pencatatan</span>
          </span>
          <p className="font-display text-xl sm:text-2xl font-bold text-[#26372F]">
            {loggedCount} / 7 hari
          </p>
          <span className="hidden sm:block text-xs text-[#53625A]">Minggu ini</span>
        </div>
      </div>

      {loggedCount === 0 ? (
        <div className="rounded-3xl bg-white border border-[#D7E6DC] p-8 text-center flex flex-col items-center gap-3">
          <p className="font-display text-base font-bold text-[#26372F]">
            Belum ada riwayat asupan minggu ini
          </p>
          <p className="text-xs text-[#53625A] max-w-md">
            Hari tanpa catatan ditampilkan apa adanya tanpa mengisi data perkiraan palsu. Mulai catat makanan hari ini untuk melihat tren mingguanmu.
          </p>
          <button
            type="button"
            onClick={onAddFood}
            className="rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            + Catat Makanan Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Tren Kalori Mingguan Bar Chart */}
          <section className="lg:col-span-7 rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-5">
            <h3 className="font-display text-base sm:text-lg font-bold text-[#26372F]">
              Tren Kalori Mingguan
            </h3>

            <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-52 pt-4">
              {days.map((d, idx) => {
                const kcal = Number(d.totals.energy_kcal ?? 0);
                const hasData = d.meal_count > 0 && kcal > 0;
                const heightPct = hasData ? Math.max(18, Math.round((kcal / maxBarKcal) * 100)) : 10;
                const dayLabel = formatShortDay(d.date);
                const barTone =
                  !hasData
                    ? "bg-[#E5F0E6]"
                    : idx >= days.length - 2
                      ? "bg-[#789B82]"
                      : "bg-[#365B48]";

                return (
                  <div key={`${d.date}-${idx}`} className="flex flex-col items-center gap-2 h-full justify-end">
                    <span className="hidden sm:block text-[11px] font-medium text-[#53625A]">
                      {hasData ? formatKcalCompact(kcal) : "-"}
                    </span>
                    <div className="w-full max-w-[34px] flex-1 flex items-end justify-center">
                      <div
                        className={`w-full rounded-t-2xl rounded-b-sm transition-all ${barTone}`}
                        style={{ height: `${heightPct}%` }}
                        title={hasData ? `${Math.round(kcal)} kkal` : "Belum ada catatan"}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-[#53625A]">
                      <span className="sm:hidden">{dayLabel.slice(0, 1)}</span>
                      <span className="hidden sm:inline">{dayLabel}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Tinjau Tanggal Sebelumnya */}
          <section className="lg:col-span-5 rounded-3xl bg-white border border-[#D7E6DC] p-5 sm:p-6 shadow-xs flex flex-col gap-3">
            <h3 className="font-display text-base sm:text-lg font-bold text-[#26372F]">
              <span className="sm:hidden">Tanggal Sebelumnya</span>
              <span className="hidden sm:inline">Tinjau Tanggal Sebelumnya</span>
            </h3>

            <div className="flex flex-col gap-2.5">
              {[...loggedDaysList].reverse().map((d) => {
                const kcal = Math.round(Number(d.totals.energy_kcal ?? 0));
                const prot = Math.round(Number(d.totals.protein_g ?? 0));
                const iron = d.totals.iron_mg !== null && d.totals.iron_mg !== undefined
                  ? Number(d.totals.iron_mg).toFixed(1)
                  : null;
                const isIso = /^\d{4}-\d{2}-\d{2}$/.test(d.date);

                return (
                  <div
                    key={d.date}
                    className="rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#26372F]">
                        {formatLongDateId(d.date)}
                      </p>
                      <p className="text-xs text-[#53625A]">
                        {kcal.toLocaleString("id-ID")} kkal • Protein {prot}g
                        {iron !== null && (
                          <span className="hidden sm:inline"> • Fe {iron}mg</span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (isIso) onOpenDate(d.date);
                        else onBack();
                      }}
                      className="shrink-0 rounded-full px-3 py-1 text-xs font-semibold text-[#365B48] hover:bg-[#E5F0E6] cursor-pointer"
                    >
                      Buka
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
