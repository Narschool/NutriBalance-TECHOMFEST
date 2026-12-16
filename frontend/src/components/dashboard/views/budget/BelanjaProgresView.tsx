"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Plus,
  Sparkles,
  Trash2,
  TrendingDown,
  Wallet,
} from "lucide-react";
import type { DashboardTab } from "@/components/dashboard/DashboardShell";
import type {
  ExpenseSummaryResponse,
  FoodSummary,
  NourishQuestSummaryResponse,
  NutritionAiInsightResponse,
  ProfileResponse,
  ShoppingListResponse,
  WeeklyProgressResponse,
} from "@/lib/types";

interface BelanjaProgresViewProps {
  profile: ProfileResponse;
  weekly: WeeklyProgressResponse | null;
  quests: NourishQuestSummaryResponse | null;
  aiInsight: NutritionAiInsightResponse | null;
  shoppingList: ShoppingListResponse | null;
  expenseSummary: ExpenseSummaryResponse | null;
  foods: FoodSummary[];
  cookCost: number;
  canteenCost: number;
  deliveryCost: number;
  onSwitchMode: (tab: DashboardTab) => void;
  onAddShoppingItem: (payload: {
    item_name: string;
    quantity_grams?: number;
    estimated_cost_idr?: number | null;
  }) => Promise<void>;
  onToggleShoppingItem: (itemId: string, nextPurchased: boolean) => Promise<void>;
  onDeleteShoppingItem: (itemId: string) => Promise<void>;
}

const formatIdr = (value: number) =>
  `Rp${Math.round(value).toLocaleString("id-ID")}`;

export function BelanjaProgresView({
  profile,
  weekly,
  quests,
  aiInsight,
  shoppingList,
  expenseSummary,
  foods,
  cookCost,
  canteenCost,
  deliveryCost,
  onSwitchMode,
  onAddShoppingItem,
  onToggleShoppingItem,
  onDeleteShoppingItem,
}: BelanjaProgresViewProps) {
  const [newItemName, setNewItemName] = useState("");
  const [newItemGrams, setNewItemGrams] = useState("100");
  const [newItemPrice, setNewItemPrice] = useState("");
  const [submittingItem, setSubmittingItem] = useState(false);
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [itemError, setItemError] = useState<string | null>(null);

  const items = shoppingList?.items ?? [];
  const totalShoppingCost = useMemo(() => {
    if (shoppingList?.total_estimated_cost_idr !== undefined) {
      return shoppingList.total_estimated_cost_idr;
    }
    return items.reduce((sum, item) => sum + (item.estimated_cost_idr ?? 0), 0);
  }, [shoppingList, items]);

  const purchasedCount = items.filter((item) => item.is_purchased).length;

  const maxComparisonCost = Math.max(cookCost, canteenCost, deliveryCost, 1);
  const weeklySavingsEstimate = Math.max(0, (deliveryCost - cookCost) * 14);

  const handleSelectFoodSuggestion = (value: string) => {
    setNewItemName(value);
    const matched = foods.find(
      (f) => f.name_id.toLowerCase() === value.trim().toLowerCase(),
    );
    if (matched && matched.estimated_price_idr_per_100g && !newItemPrice) {
      setNewItemPrice(String(Math.round(matched.estimated_price_idr_per_100g)));
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newItemName.trim();
    if (!trimmed) return;
    setItemError(null);
    setSubmittingItem(true);
    try {
      const matched = foods.find(
        (f) => f.name_id.toLowerCase() === trimmed.toLowerCase(),
      );
      const parsedGrams = Math.max(10, Number(newItemGrams) || 100);
      const parsedPrice = newItemPrice.trim()
        ? Math.max(0, Number(newItemPrice))
        : matched?.estimated_price_idr_per_100g
          ? Math.round((matched.estimated_price_idr_per_100g * parsedGrams) / 100)
          : 5000;

      await onAddShoppingItem({
        item_name: trimmed,
        quantity_grams: parsedGrams,
        estimated_cost_idr: Number.isFinite(parsedPrice) ? parsedPrice : 5000,
      });
      setNewItemName("");
      setNewItemGrams("100");
      setNewItemPrice("");
    } catch (err) {
      setItemError(
        err instanceof Error ? err.message : "Gagal menambahkan bahan belanja.",
      );
    } finally {
      setSubmittingItem(false);
    }
  };

  const handleToggle = async (itemId: string, nextPurchased: boolean) => {
    setBusyItemId(itemId);
    try {
      await onToggleShoppingItem(itemId, nextPurchased);
    } finally {
      setBusyItemId(null);
    }
  };

  const handleDelete = async (itemId: string) => {
    setBusyItemId(itemId);
    try {
      await onDeleteShoppingItem(itemId);
    } finally {
      setBusyItemId(null);
    }
  };

  const loggedDays = weekly?.logged_days ?? 0;
  const avgEnergy = weekly?.averages?.energy_kcal
    ? Math.round(weekly.averages.energy_kcal)
    : null;
  const avgProtein = weekly?.averages?.protein_g
    ? Math.round(weekly.averages.protein_g)
    : null;
  const completedQuestsCount =
    (quests?.daily_quests.filter((q) => q.completed).length ?? 0) +
    (quests?.weekly_quests.filter((q) => q.completed).length ?? 0);
  const dailyBudgetIdr =
    expenseSummary?.daily_budget_idr ??
    profile.active_budget?.daily_budget ??
    25000;

  const weeklyInsightSentence = useMemo(() => {
    if (aiInsight?.insight_text) {
      return aiInsight.insight_text;
    }
    if (loggedDays >= 3) {
      return `Kamu telah mencatat ${loggedDays} hari dengan rata-rata ${avgEnergy ?? 0} kkal dan ${avgProtein ?? 0}g protein. Terus eksplorasi kombinasi sayur dan sumber zat besi yang nyaman untuk tubuhmu!`;
    }
    return "Kamu telah mencoba kombinasi bahan lokal yang beragam minggu ini. Terus eksplorasi cara masak sederhana dan menyenangkan untuk merawat tubuhmu!";
  }, [aiInsight, loggedDays, avgEnergy, avgProtein]);

  const goodProgressText = useMemo(() => {
    if (loggedDays > 0 && avgProtein !== null) {
      return `Konsistensi mencatat ${loggedDays} hari minggu ini dengan rata-rata ${avgProtein}g protein dan ${quests?.sprout_points ?? 0} Poin Tunas di Taman Keseimbangan.`;
    }
    return "Konsistensi sarapan meningkat dengan tambahan protein lokal seperti telur rebus dan tempe orek.";
  }, [loggedDays, avgProtein, quests]);

  const improvingHabitText = useMemo(() => {
    if (completedQuestsCount > 0) {
      return `${completedQuestsCount} misi harian/mingguan telah selesai tanpa tekanan. Kamu mulai terbiasa memilih menu sesuai kondisi energi harian.`;
    }
    if (aiInsight?.practical_tips?.[0]) {
      return aiInsight.practical_tips[0];
    }
    return "Memilih air putih setelah makan siang sebagian besar hari pada minggu padat aktivitas.";
  }, [completedQuestsCount, aiInsight]);

  const nextWeekExplorationText = useMemo(() => {
    if (aiInsight?.practical_tips?.[1]) {
      return aiInsight.practical_tips[1];
    }
    return `Coba tambah variasi lauk nabati hemat atau buah Vitamin C dalam anggaran ${formatIdr(dailyBudgetIdr)}/hari agar penyerapan zat besi makin optimal.`;
  }, [aiInsight, dailyBudgetIdr]);

  return (
    <div className="space-y-6">
      {/* Desktop Header */}
      <div className="hidden lg:flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-[26px] font-bold leading-tight text-[#26372F]">
            Daftar Belanja Pintar & Progres Mingguan
          </h1>
          <p className="mt-1 text-sm text-[#53625A]">
            Otomatis dibuat dari menu rencana makanmu untuk belanja pasar atau
            swalayan yang hemat.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onSwitchMode("biaya")}
          className="inline-flex items-center gap-2 rounded-full bg-[#365B48] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#2B4A3A]"
        >
          <Wallet className="h-4 w-4" />
          Catat & Kelola Biaya
        </button>
      </div>

      {/* Mobile Compact Header */}
      <div className="flex lg:hidden items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#26372F]">
            Belanja & Progres
          </h1>
          <p className="text-xs text-[#53625A]">
            {purchasedCount}/{items.length} bahan dibeli
          </p>
        </div>
        <span className="rounded-full bg-[#E5F0E6] border border-[#D7E6DC] px-3 py-1.5 text-xs font-bold text-[#365B48]">
          {formatIdr(totalShoppingCost)}
        </span>
      </div>

      {/* Top Grid: Shopping List + Cost Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Daftar Belanja Otomatis */}
        <section className="lg:col-span-6 rounded-[24px] border border-[#D7E6DC] bg-white p-5 sm:p-6 shadow-sm flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#D7E6DC]">
            <div>
              <h2 className="font-display text-lg font-bold text-[#26372F]">
                <span className="hidden sm:inline">Daftar Belanja Otomatis</span>
                <span className="sm:hidden">Daftar Belanja Pintar</span>
              </h2>
              <p className="text-xs text-[#53625A]">
                {items.length} bahan • {purchasedCount} sudah dibeli
              </p>
            </div>
            <div className="text-right">
              <span className="text-xs text-[#53625A] block sm:inline sm:mr-1">
                Total:
              </span>
              <span className="font-display text-base sm:text-lg font-bold text-[#365B48]">
                {formatIdr(totalShoppingCost)}
              </span>
            </div>
          </div>

          {/* Add Custom Shopping Item Form */}
          <form onSubmit={handleAddSubmit} className="mt-4 space-y-2">
            <div className="flex items-center gap-2">
              <input
                type="text"
                list="tkpi-shopping-foods"
                value={newItemName}
                onChange={(e) => handleSelectFoodSuggestion(e.target.value)}
                placeholder="Tambah bahan lain (mis. Bawang putih)"
                className="min-w-0 flex-1 rounded-full border border-[#D7E6DC] bg-[#F8FAF7] px-4 py-2.5 text-sm text-[#26372F] placeholder:text-[#7B8B82] focus:border-[#365B48] focus:bg-white focus:outline-none"
              />
              <datalist id="tkpi-shopping-foods">
                {foods.slice(0, 80).map((f) => (
                  <option key={f.id} value={f.name_id} />
                ))}
              </datalist>
              <button
                type="submit"
                disabled={submittingItem || !newItemName.trim()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#365B48] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-[#2B4A3A] disabled:opacity-50"
              >
                <Plus className="h-4 w-4" />
                <span>{submittingItem ? "..." : "Tambah"}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="flex items-center gap-1.5 rounded-full border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-1">
                <span className="text-[#53625A]">Takaran:</span>
                <input
                  type="number"
                  min={1}
                  value={newItemGrams}
                  onChange={(e) => setNewItemGrams(e.target.value)}
                  className="w-14 bg-transparent font-medium text-[#26372F] focus:outline-none"
                />
                <span className="text-[#53625A]">g</span>
              </div>
              <div className="flex items-center gap-1.5 rounded-full border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-1">
                <span className="text-[#53625A]">Est. Harga Rp</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={newItemPrice}
                  onChange={(e) => setNewItemPrice(e.target.value)}
                  placeholder="5000"
                  className="w-20 bg-transparent font-medium text-[#26372F] placeholder:text-[#96A59D] focus:outline-none"
                />
              </div>
            </div>
            {itemError && (
              <p className="text-xs font-medium text-red-600">{itemError}</p>
            )}
          </form>

          {/* Items List */}
          <div className="mt-4 space-y-2.5">
            {items.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#D7E6DC] bg-[#F8FAF7] p-6 text-center text-sm text-[#53625A]">
                Daftar belanja masih kosong. Tambahkan bahan di atas atau buat
                rencana menu di tab Perencana Menu.
              </div>
            ) : (
              items.map((item) => {
                const isBusy = busyItemId === item.id;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 transition ${
                      item.is_purchased
                        ? "border-[#D7E6DC] bg-[#E5F0E6]/45"
                        : "border-[#D7E6DC] bg-white hover:bg-[#F8FAF7]"
                    }`}
                  >
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggle(item.id, !item.is_purchased)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                          item.is_purchased
                            ? "border-[#365B48] bg-[#365B48] text-white"
                            : "border-[#9CB4A7] bg-white"
                        }`}
                      >
                        {item.is_purchased && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-sm font-semibold ${
                            item.is_purchased
                              ? "line-through text-[#6A7B72]"
                              : "text-[#26372F]"
                          }`}
                        >
                          {item.item_name}
                        </p>
                        <p className="text-xs text-[#53625A]">
                          {Math.round(item.quantity_grams)}g •{" "}
                          {item.estimated_cost_idr !== null
                            ? formatIdr(item.estimated_cost_idr)
                            : "Estimasi belum tersedia"}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.estimated_cost_idr !== null && (
                        <span className="hidden sm:inline text-xs font-semibold text-[#365B48]">
                          {formatIdr(item.estimated_cost_idr)}
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Hapus ${item.item_name}`}
                        className="rounded-xl p-1.5 text-[#7A8A81] transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Perbandingan Biaya Harian */}
        <section className="lg:col-span-6 rounded-[24px] border border-[#D7E6DC] bg-white p-5 sm:p-6 shadow-sm flex flex-col justify-between">
          <div>
            <p className="hidden sm:block text-xs font-semibold uppercase tracking-wide text-[#53625A]">
              Perbandingan Biaya Harian
            </p>
            <h2 className="font-display text-lg font-bold text-[#26372F] sm:mt-0.5">
              <span className="hidden sm:inline">Hemat Anggaran Anak Kos</span>
              <span className="sm:hidden">Perbandingan Biaya</span>
            </h2>
            <p className="mt-1 text-xs text-[#53625A] lg:hidden">
              Masak sendiri di kos lebih hemat dibanding pesan antar online.
            </p>

            <div className="mt-5 space-y-4">
              {/* Bar 1: Masak Sendiri */}
              <div>
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-[#26372F]">
                    Masak Sendiri (NutriBalance)
                  </span>
                  <span className="font-semibold text-[#365B48]">
                    {formatIdr(cookCost)} / porsi
                  </span>
                </div>
                <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-[#E5F0E6]">
                  <div
                    className="h-full rounded-full bg-[#365B48] transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((cookCost / maxComparisonCost) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              {/* Bar 2: Kantin Kampus */}
              <div>
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-[#26372F]">
                    Beli di Kantin Kampus
                  </span>
                  <span className="font-semibold text-[#53625A]">
                    {formatIdr(canteenCost)} / porsi
                  </span>
                </div>
                <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-[#E5F0E6]">
                  <div
                    className="h-full rounded-full bg-[#6B8F7B] transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((canteenCost / maxComparisonCost) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              {/* Bar 3: Pesan Antar Online */}
              <div>
                <div className="flex items-center justify-between text-xs sm:text-sm">
                  <span className="font-semibold text-[#26372F]">
                    Pesan Antar Online
                  </span>
                  <span className="font-semibold text-[#7C5828]">
                    {formatIdr(deliveryCost)} / porsi
                  </span>
                </div>
                <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-[#F5EFE6]">
                  <div
                    className="h-full rounded-full bg-[#8A5A19] transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((deliveryCost / maxComparisonCost) * 100))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Savings Highlight Box */}
          <div className="mt-6 rounded-2xl border border-[#D7E6DC] bg-[#E5F0E6] p-4 sm:p-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#365B48]">
              <TrendingDown className="h-4 w-4" />
              <span>Potensi Hemat Mingguan</span>
            </div>
            <p className="mt-1 font-display text-xl sm:text-2xl font-bold text-[#26372F]">
              Hemat ~{formatIdr(weeklySavingsEstimate)} / minggu
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#53625A]">
              Estimasi untuk 14 kali makan/minggu dibanding membeli semua
              makanan lewat aplikasi pesan antar. Nilai perbandingan dapat
              diubah di menu Catat Biaya.
            </p>
          </div>
        </section>
      </div>

      {/* Refleksi & Progres Mingguan */}
      <section className="rounded-[24px] border border-[#D7E6DC] bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="hidden sm:block text-xs font-semibold uppercase tracking-wide text-[#53625A]">
              Refleksi & Progres Mingguan
            </p>
            <h2 className="font-display text-lg sm:text-xl font-bold text-[#26372F]">
              <span className="hidden sm:inline">
                Perjalanan Keseimbanganmu Minggu Ini
              </span>
              <span className="sm:hidden">Refleksi Minggu Ini</span>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSwitchMode("biaya")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#2B4A3A]"
            >
              <Plus className="h-3.5 w-3.5" />
              Catat Pengeluaran
            </button>
            <span className="rounded-full bg-[#DCEAF4] px-3.5 py-2 text-xs font-semibold text-[#26372F]">
              Nada Positif & Bebas Penghakiman
            </span>
          </div>
        </div>

        {/* Wawasan Minggu Ini Banner */}
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-[#D7E6DC] bg-[#E5F0E6] p-4">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#365B48]">
            <Sparkles className="h-4 w-4" />
          </div>
          <p className="text-xs sm:text-sm leading-relaxed text-[#26372F]">
            <span className="font-bold">Wawasan Minggu Ini: </span>
            {weeklyInsightSentence}
          </p>
        </div>

        {/* 3 Reflection Cards */}
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] p-4">
            <h3 className="text-sm font-bold text-[#26372F]">
              Apa yang berjalan baik?
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#53625A]">
              {goodProgressText}
            </p>
          </div>

          <div className="rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] p-4">
            <h3 className="text-sm font-bold text-[#26372F]">
              Kebiasaan yang membaik
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#53625A]">
              {improvingHabitText}
            </p>
          </div>

          <div className="rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] p-4">
            <h3 className="text-sm font-bold text-[#26372F]">
              Eksplorasi minggu depan
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-[#53625A]">
              {nextWeekExplorationText}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
