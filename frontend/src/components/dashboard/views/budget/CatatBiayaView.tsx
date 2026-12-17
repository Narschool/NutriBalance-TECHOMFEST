"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Calculator,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { DashboardTab } from "@/components/dashboard/DashboardShell";
import type {
  ExpenseRecordOut,
  ExpenseSummaryResponse,
  FoodSummary,
  ProfileResponse,
} from "@/lib/types";

interface CatatBiayaViewProps {
  profile: ProfileResponse;
  expenseSummary: ExpenseSummaryResponse | null;
  foods: FoodSummary[];
  cookCost: number;
  canteenCost: number;
  deliveryCost: number;
  onChangeComparisonCosts: (next: {
    cookCost?: number;
    canteenCost?: number;
    deliveryCost?: number;
  }) => void;
  onSwitchMode: (tab: DashboardTab) => void;
  onCreateExpense: (payload: {
    title: string;
    amount_idr: number;
    category: string;
    source_place?: string;
    expense_date?: string;
  }) => Promise<void>;
  onUpdateExpense: (
    expenseId: string,
    payload: {
      title?: string;
      amount_idr?: number;
      category?: string;
      source_place?: string;
      expense_date?: string;
    },
  ) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  onUpdateDailyBudget: (dailyBudgetIdr: number) => Promise<void>;
}

const EXPENSE_CATEGORIES = [
  "Makan Pagi",
  "Makan Siang",
  "Makan Malam",
  "Camilan",
  "Bahan Masak",
  "Minuman",
];

const PURCHASE_UNITS = [
  "Gram (g)",
  "Kilogram (kg)",
  "Porsi / Buah",
  "Ikat / Bungkus",
  "Mililiter (ml)",
];

const formatIdr = (value: number) =>
  `Rp${Math.round(value).toLocaleString("id-ID")}`;

const getTodayIso = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

export function CatatBiayaView({
  profile,
  expenseSummary,
  foods,
  cookCost,
  canteenCost,
  deliveryCost,
  onChangeComparisonCosts,
  onSwitchMode,
  onCreateExpense,
  onUpdateExpense,
  onDeleteExpense,
  onUpdateDailyBudget,
}: CatatBiayaViewProps) {
  const dailyBudgetIdr =
    expenseSummary?.daily_budget_idr ??
    profile.active_budget?.daily_budget ??
    25000;
  const spentToday = expenseSummary?.spent_today_idr ?? 0;
  const spentWeek = expenseSummary?.spent_week_idr ?? 0;
  const weeklyTarget =
    expenseSummary?.weekly_target_idr ?? dailyBudgetIdr * 7;
  const remainingToday =
    expenseSummary?.remaining_today_idr ?? dailyBudgetIdr - spentToday;
  const estimatedMonthlySavings =
    expenseSummary?.estimated_monthly_savings_idr ??
    Math.max(0, (deliveryCost - cookCost) * 20);
  const usagePct =
    dailyBudgetIdr > 0
      ? Math.min(100, Math.round((spentToday / dailyBudgetIdr) * 100))
      : 0;

  // Manual ingredient calculator state
  const [calcName, setCalcName] = useState("Tempe Kedelai");
  const [calcUnit, setCalcUnit] = useState("Gram (g)");
  const [calcPurchasePrice, setCalcPurchasePrice] = useState("5000");
  const [calcPurchaseQty, setCalcPurchaseQty] = useState("250");
  const [calcUsedQty, setCalcUsedQty] = useState("100");

  const calcResult = useMemo(() => {
    const price = Math.max(0, Number(calcPurchasePrice) || 0);
    const totalQty = Math.max(1, Number(calcPurchaseQty) || 1);
    const usedQty = Math.max(0, Number(calcUsedQty) || 0);
    const ratio = Math.min(1, usedQty / totalQty);
    const usedCost = Math.round(price * ratio);
    const remainingValue = Math.max(0, Math.round(price - usedCost));
    return { usedCost, remainingValue };
  }, [calcPurchasePrice, calcPurchaseQty, calcUsedQty]);

  const handleCalcFoodSelect = (value: string) => {
    setCalcName(value);
    const matched = foods.find(
      (f) => f.name_id.toLowerCase() === value.trim().toLowerCase(),
    );
    if (matched?.estimated_price_idr_per_100g) {
      setCalcUnit("Gram (g)");
      setCalcPurchasePrice(String(Math.round(matched.estimated_price_idr_per_100g * 2.5)));
      setCalcPurchaseQty("250");
      setCalcUsedQty("100");
    }
  };

  // Expense filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [periodFilter, setPeriodFilter] = useState<"week" | "today" | "all">(
    "week",
  );
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [busyExpenseId, setBusyExpenseId] = useState<string | null>(null);

  const todayIso = getTodayIso();
  const filteredExpenses = useMemo(() => {
    const items = expenseSummary?.items ?? [];
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 6);
    const weekAgoIso = `${weekAgo.getFullYear()}-${String(
      weekAgo.getMonth() + 1,
    ).padStart(2, "0")}-${String(weekAgo.getDate()).padStart(2, "0")}`;

    return items.filter((item) => {
      if (periodFilter === "today" && item.expense_date !== todayIso) {
        return false;
      }
      if (periodFilter === "week" && item.expense_date < weekAgoIso) {
        return false;
      }
      if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay =
          `${item.title} ${item.category} ${item.source_place}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenseSummary, periodFilter, categoryFilter, searchQuery, todayIso]);

  const todayExpenses = useMemo(
    () =>
      (expenseSummary?.items ?? []).filter((item) => {
        if (item.expense_date !== todayIso) return false;
        if (categoryFilter !== "ALL" && item.category !== categoryFilter) {
          return false;
        }
        return true;
      }),
    [expenseSummary, todayIso, categoryFilter],
  );

  // Create/Edit Expense Modal state
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<ExpenseRecordOut | null>(
    null,
  );
  const [formTitle, setFormTitle] = useState("");
  const [formAmount, setFormAmount] = useState("");
  const [formCategory, setFormCategory] = useState("Makan Siang");
  const [formSource, setFormSource] = useState("Kantin Kampus");
  const [formDate, setFormDate] = useState(todayIso);
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);

  // Edit Budget Modal state
  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState(String(dailyBudgetIdr));
  const [savingBudget, setSavingBudget] = useState(false);
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const openCreateModal = (prefill?: {
    title?: string;
    amount?: number;
    category?: string;
    source?: string;
  }) => {
    setEditingExpense(null);
    setFormTitle(prefill?.title ?? "");
    setFormAmount(prefill?.amount ? String(prefill.amount) : "");
    setFormCategory(prefill?.category ?? "Makan Siang");
    setFormSource(prefill?.source ?? "Kantin Kampus");
    setFormDate(getTodayIso());
    setExpenseError(null);
    setExpenseModalOpen(true);
  };

  const openEditModal = (item: ExpenseRecordOut) => {
    setEditingExpense(item);
    setFormTitle(item.title);
    setFormAmount(String(item.amount_idr));
    setFormCategory(item.category);
    setFormSource(item.source_place || "Kantin Kampus");
    setFormDate(item.expense_date);
    setExpenseError(null);
    setExpenseModalOpen(true);
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = formTitle.trim();
    const amount = Number(formAmount);
    if (!title) {
      setExpenseError("Nama pengeluaran wajib diisi.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setExpenseError("Nominal pengeluaran harus lebih besar dari Rp0.");
      return;
    }

    setSavingExpense(true);
    setExpenseError(null);
    try {
      if (editingExpense) {
        await onUpdateExpense(editingExpense.id, {
          title,
          amount_idr: Math.round(amount),
          category: formCategory,
          source_place: formSource.trim() || "Catatan Mandiri",
          expense_date: formDate,
        });
      } else {
        await onCreateExpense({
          title,
          amount_idr: Math.round(amount),
          category: formCategory,
          source_place: formSource.trim() || "Catatan Mandiri",
          expense_date: formDate,
        });
      }
      setExpenseModalOpen(false);
    } catch (err) {
      setExpenseError(
        err instanceof Error ? err.message : "Gagal menyimpan pengeluaran.",
      );
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDelete = async (expenseId: string) => {
    setBusyExpenseId(expenseId);
    try {
      await onDeleteExpense(expenseId);
    } finally {
      setBusyExpenseId(null);
    }
  };

  const openBudgetModal = () => {
    setBudgetInput(String(dailyBudgetIdr));
    setBudgetError(null);
    setBudgetModalOpen(true);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextBudget = Number(budgetInput);
    if (!Number.isFinite(nextBudget) || nextBudget < 5000) {
      setBudgetError("Masukkan anggaran harian minimal Rp5.000.");
      return;
    }
    setSavingBudget(true);
    setBudgetError(null);
    try {
      await onUpdateDailyBudget(Math.round(nextBudget));
      setBudgetModalOpen(false);
    } catch (err) {
      setBudgetError(
        err instanceof Error ? err.message : "Gagal memperbarui anggaran.",
      );
    } finally {
      setSavingBudget(false);
    }
  };

  const comparisonSavingsPerMeal = Math.max(0, deliveryCost - cookCost);

  return (
    <div className="space-y-6">
      {/* Desktop Header */}
      <div className="hidden lg:flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => onSwitchMode("progres")}
            aria-label="Kembali ke Belanja & Progres"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <p className="text-xs font-medium text-[#53625A]">
              Belanja &amp; Biaya / Catat Biaya &amp; Anggaran
            </p>
            <h1 className="font-display text-[26px] font-bold leading-tight text-[#26372F]">
              Manajemen Biaya Makan &amp; Riwayat Pengeluaran
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSwitchMode("progres")}
            className="rounded-full border border-[#D7E6DC] bg-white px-4 py-2.5 text-sm font-semibold text-[#26372F] transition hover:bg-[#E5F0E6]/60"
          >
            Lihat Daftar Belanja
          </button>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-2 rounded-full bg-[#365B48] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#2B4A3A]"
          >
            <Plus className="h-4 w-4" />
            Catat Pengeluaran
          </button>
        </div>
      </div>

      {/* Mobile Compact Header */}
      <div className="flex lg:hidden items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onSwitchMode("progres")}
            aria-label="Kembali ke Belanja & Progres"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-[1.5px] border-[#B8D4C2] bg-white text-[#26372F] shadow-xs hover:border-[#365B48] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <h1 className="font-display text-xl font-bold text-[#26372F]">
            Catat Biaya
          </h1>
        </div>
        <button
          type="button"
          onClick={() => openCreateModal()}
          className="inline-flex items-center gap-1 rounded-full bg-[#365B48] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#2B4A3A]"
        >
          <Plus className="h-3.5 w-3.5" />
          Catat
        </button>
      </div>

      {/* Mobile Compact Budget Summary Card */}
      <div className="lg:hidden rounded-2xl border border-[#D7E6DC] bg-[#E5F0E6] p-4">
        <div className="flex items-center justify-between text-xs text-[#26372F]">
          <span>Terpakai Hari Ini (Anggaran {formatIdr(dailyBudgetIdr)})</span>
          <button
            type="button"
            onClick={openBudgetModal}
            className="rounded-full bg-white border border-[#B8D4C2] px-3 py-1 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#E5F0E6] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
          >
            Ubah
          </button>
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-display text-2xl font-bold text-[#26372F]">
            {formatIdr(spentToday)}
          </span>
          <span className="text-xs text-[#53625A]">
            / {formatIdr(dailyBudgetIdr)}
          </span>
        </div>
        <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-white/80">
          <div
            className={`h-full rounded-full transition-all ${
              remainingToday < 0 ? "bg-amber-600" : "bg-[#365B48]"
            }`}
            style={{ width: `${usagePct}%` }}
          />
        </div>
      </div>

      {/* Desktop 4 KPI Cards */}
      <div className="hidden lg:grid grid-cols-4 gap-4">
        <div className="rounded-[20px] border border-[#D7E6DC] bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-[#53625A]">
            Pengeluaran Hari Ini
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-[#26372F]">
            {formatIdr(spentToday)}
          </p>
          <p
            className={`mt-1 text-xs font-medium ${
              remainingToday >= 0 ? "text-[#365B48]" : "text-amber-700"
            }`}
          >
            {remainingToday >= 0
              ? `Sisa ${formatIdr(remainingToday)}`
              : `Melebihi ${formatIdr(Math.abs(remainingToday))}`}
          </p>
        </div>

        <div className="rounded-[20px] border border-[#D7E6DC] bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[#53625A]">Anggaran Harian</p>
            <button
              type="button"
              onClick={openBudgetModal}
              className="rounded-full bg-white border border-[#B8D4C2] px-3 py-1 text-xs font-semibold text-[#26372F] shadow-xs hover:bg-[#E5F0E6] hover:border-[#365B48] active:scale-[0.98] transition-all cursor-pointer"
            >
              Ubah
            </button>
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#26372F]">
            {formatIdr(dailyBudgetIdr)}
          </p>
          <p className="mt-1 text-xs text-[#53625A]">
            Disesuaikan di profil anggaran
          </p>
        </div>

        <div className="rounded-[20px] border border-[#D7E6DC] bg-white p-5 shadow-sm">
          <p className="text-xs font-medium text-[#53625A]">Minggu Ini</p>
          <p className="mt-2 font-display text-2xl font-bold text-[#26372F]">
            {formatIdr(spentWeek)}
          </p>
          <p className="mt-1 text-xs text-[#53625A]">
            Target: {formatIdr(weeklyTarget)} / minggu
          </p>
        </div>

        <div className="rounded-[20px] border border-[#D7E6DC] bg-[#E5F0E6] p-5 shadow-sm">
          <p className="text-xs font-medium text-[#26372F]">
            Estimasi Hemat Bulan Ini
          </p>
          <p className="mt-2 font-display text-2xl font-bold text-[#365B48]">
            {formatIdr(estimatedMonthlySavings)}
          </p>
          <p className="mt-1 text-xs text-[#53625A]">Dibanding pesan antar</p>
        </div>
      </div>

      {/* Desktop Daily Usage Progress Bar */}
      <div className="hidden lg:block rounded-[20px] border border-[#D7E6DC] bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-[#26372F]">
            Pemakaian Anggaran Hari Ini
          </span>
          <span className="font-semibold text-[#365B48]">
            {usagePct}% terpakai
          </span>
        </div>
        <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-[#E5F0E6]">
          <div
            className={`h-full rounded-full transition-all ${
              remainingToday < 0 ? "bg-amber-600" : "bg-[#365B48]"
            }`}
            style={{ width: `${usagePct}%` }}
          />
        </div>
      </div>

      {/* Mobile Today's Expenses Preview (placed prominently as in mobile design) */}
      <section className="lg:hidden rounded-[20px] border border-[#D7E6DC] bg-white p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D7E6DC]">
          <h2 className="font-display text-base font-bold text-[#26372F]">
            Riwayat Hari Ini
          </h2>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-full border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-1 text-xs font-medium text-[#26372F] focus:outline-none"
          >
            <option value="ALL">Semua</option>
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-3 space-y-2.5">
          {todayExpenses.length === 0 ? (
            <p className="py-4 text-center text-xs text-[#53625A]">
              Belum ada pengeluaran hari ini. Ketuk + Catat untuk menambah.
            </p>
          ) : (
            todayExpenses.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7]/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#26372F]">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-[#53625A]">
                    {item.category} • {item.source_place || "Catatan"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="text-sm font-bold text-[#26372F]">
                    {formatIdr(item.amount_idr)}
                  </span>
                  <button
                    type="button"
                    disabled={busyExpenseId === item.id}
                    onClick={() => openEditModal(item)}
                    aria-label={`Ubah ${item.title}`}
                    className="rounded-lg p-1 text-[#53625A] hover:bg-white"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busyExpenseId === item.id}
                    onClick={() => handleDelete(item.id)}
                    aria-label={`Hapus ${item.title}`}
                    className="rounded-lg p-1 text-[#7A8A81] hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Calculator & Editable Cost Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Hitung Harga Bahan Manual */}
        <section className="rounded-[24px] border border-[#D7E6DC] bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-[#365B48]" />
            <h2 className="font-display text-lg font-bold text-[#26372F]">
              Hitung Harga Bahan Manual
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#53625A]">
            Masukkan harga beli di pasar atau warung untuk menghitung biaya per
            porsi yang terpakai.
          </p>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#26372F]">
                Nama Bahan
              </label>
              <input
                type="text"
                list="tkpi-calc-foods"
                value={calcName}
                onChange={(e) => handleCalcFoodSelect(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
              />
              <datalist id="tkpi-calc-foods">
                {foods.slice(0, 80).map((f) => (
                  <option key={f.id} value={f.name_id} />
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#26372F]">
                Satuan Pembelian
              </label>
              <select
                value={calcUnit}
                onChange={(e) => setCalcUnit(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
              >
                {PURCHASE_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#26372F]">
                Harga Pembelian (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={calcPurchasePrice}
                onChange={(e) => setCalcPurchasePrice(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#26372F]">
                Jumlah Pembelian
              </label>
              <input
                type="number"
                min={1}
                value={calcPurchaseQty}
                onChange={(e) => setCalcPurchaseQty(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#26372F]">
                Jumlah Bahan yang Digunakan ({calcUnit})
              </label>
              <input
                type="number"
                min={0}
                value={calcUsedQty}
                onChange={(e) => setCalcUsedQty(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D7E6DC] bg-[#E5F0E6] p-4">
            <div>
              <p className="text-xs font-medium text-[#53625A]">
                Biaya Porsi Dipakai
              </p>
              <p className="font-display text-xl font-bold text-[#26372F]">
                {formatIdr(calcResult.usedCost)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-medium text-[#53625A]">
                Sisa Nilai Bahan
              </p>
              <p className="font-display text-base font-bold text-[#365B48]">
                {formatIdr(calcResult.remainingValue)}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              openCreateModal({
                title: `${calcName || "Bahan Masak"} (${calcUsedQty} ${calcUnit.split(" ")[0]})`,
                amount: Math.max(100, calcResult.usedCost),
                category: "Bahan Masak",
                source: "Masak Sendiri",
              })
            }
            className="mt-3 w-full rounded-full border border-[#D7E6DC] bg-[#F8FAF7] py-2.5 text-xs font-semibold text-[#365B48] transition hover:bg-[#E5F0E6]"
          >
            + Catat Biaya Porsi ke Pengeluaran
          </button>
        </section>

        {/* Perbandingan Biaya (Dapat Diubah) */}
        <section className="rounded-[24px] border border-[#D7E6DC] bg-white p-5 sm:p-6 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-[#26372F]">
              Perbandingan Biaya (Dapat Diubah)
            </h2>
            <p className="mt-1 text-xs text-[#53625A]">
              Bandingkan biaya masak sendiri, kantin kampus, dan pesan antar.
            </p>

            <div className="mt-5 space-y-3.5">
              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-4 py-3">
                <span className="text-sm font-semibold text-[#26372F]">
                  Masak Sendiri
                </span>
                <div className="flex items-center gap-1.5 rounded-xl border border-[#D7E6DC] bg-white px-3 py-1.5">
                  <span className="text-xs text-[#53625A]">Rp</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={cookCost}
                    onChange={(e) =>
                      onChangeComparisonCosts({
                        cookCost: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-24 text-right text-sm font-semibold text-[#26372F] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-4 py-3">
                <span className="text-sm font-semibold text-[#26372F]">
                  Kantin Kampus
                </span>
                <div className="flex items-center gap-1.5 rounded-xl border border-[#D7E6DC] bg-white px-3 py-1.5">
                  <span className="text-xs text-[#53625A]">Rp</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={canteenCost}
                    onChange={(e) =>
                      onChangeComparisonCosts({
                        canteenCost: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-24 text-right text-sm font-semibold text-[#26372F] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] px-4 py-3">
                <span className="text-sm font-semibold text-[#26372F]">
                  Pesan Antar Online
                </span>
                <div className="flex items-center gap-1.5 rounded-xl border border-[#D7E6DC] bg-white px-3 py-1.5">
                  <span className="text-xs text-[#53625A]">Rp</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={deliveryCost}
                    onChange={(e) =>
                      onChangeComparisonCosts({
                        deliveryCost: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-24 text-right text-sm font-semibold text-[#26372F] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-[#C3DAE9] bg-[#DCEAF4] p-4">
            <p className="text-xs sm:text-sm font-medium leading-relaxed text-[#26372F]">
              Masak sendiri lebih hemat{" "}
              <span className="font-bold text-[#365B48]">
                {formatIdr(comparisonSavingsPerMeal)}/porsi
              </span>{" "}
              dibanding pesan antar online.
            </p>
          </div>
        </section>
      </div>

      {/* Desktop Full Riwayat Pengeluaran */}
      <section className="hidden lg:block rounded-[24px] border border-[#D7E6DC] bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#D7E6DC]">
          <h2 className="font-display text-lg font-bold text-[#26372F]">
            Riwayat Pengeluaran
          </h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7B8B82]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari catatan..."
                className="w-48 rounded-full border border-[#D7E6DC] bg-[#F8FAF7] pl-9 pr-3.5 py-2 text-xs text-[#26372F] placeholder:text-[#7B8B82] focus:border-[#365B48] focus:bg-white focus:outline-none"
              />
            </div>

            <select
              value={periodFilter}
              onChange={(e) =>
                setPeriodFilter(e.target.value as "week" | "today" | "all")
              }
              className="rounded-full border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2 text-xs font-medium text-[#26372F] focus:outline-none"
            >
              <option value="week">Minggu ini</option>
              <option value="today">Hari ini</option>
              <option value="all">Semua</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-full border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2 text-xs font-medium text-[#26372F] focus:outline-none"
            >
              <option value="ALL">Semua Kategori</option>
              {EXPENSE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          {filteredExpenses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#D7E6DC] bg-[#F8FAF7] p-8 text-center text-sm text-[#53625A]">
              Belum ada catatan pengeluaran yang sesuai filter. Klik{" "}
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="font-semibold text-[#365B48] underline"
              >
                + Catat Pengeluaran
              </button>{" "}
              untuk menambahkan.
            </div>
          ) : (
            filteredExpenses.map((item) => {
              const isBusy = busyExpenseId === item.id;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7]/50 px-4 py-3 transition hover:bg-[#F8FAF7]"
                >
                  <div>
                    <p className="text-sm font-bold text-[#26372F]">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#53625A]">
                      {item.category} • {item.source_place || "Catatan"} •{" "}
                      {item.expense_date}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-display text-sm font-bold text-[#26372F]">
                      {formatIdr(item.amount_idr)}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => openEditModal(item)}
                      aria-label={`Edit ${item.title}`}
                      className="rounded-xl p-1.5 text-[#53625A] transition hover:bg-white hover:text-[#365B48]"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(item.id)}
                      aria-label={`Hapus ${item.title}`}
                      className="rounded-xl p-1.5 text-[#7A8A81] transition hover:bg-red-50 hover:text-red-600"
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

      {/* Create/Edit Expense Modal */}
      {expenseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-[24px] border border-[#D7E6DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#26372F]">
                {editingExpense ? "Ubah Pengeluaran" : "Catat Pengeluaran Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(false)}
                className="rounded-full p-1.5 text-[#53625A] hover:bg-[#F8FAF7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveExpense} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-[#26372F]">
                  Nama Makanan / Bahan
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Mis. Nasi Ayam Geprek"
                  className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Nominal (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={50000000}
                    step={1}
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    placeholder="15000"
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Tanggal
                  </label>
                  <input
                    type="date"
                    required
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Kategori
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                  >
                    {EXPENSE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#26372F]">
                    Tempat / Sumber
                  </label>
                  <input
                    type="text"
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value)}
                    placeholder="Kantin Kampus / Warung"
                    className="mt-1 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {expenseError && (
                <p className="text-xs font-medium text-red-600">
                  {expenseError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setExpenseModalOpen(false)}
                  className="rounded-full border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#53625A] hover:bg-[#F8FAF7]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingExpense}
                  className="rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#2B4A3A] disabled:opacity-50"
                >
                  {savingExpense
                    ? "Menyimpan..."
                    : editingExpense
                      ? "Simpan Perubahan"
                      : "Simpan Pengeluaran"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Daily Budget Modal */}
      {budgetModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-sm rounded-[24px] border border-[#D7E6DC] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#26372F]">
                Ubah Anggaran Harian
              </h3>
              <button
                type="button"
                onClick={() => setBudgetModalOpen(false)}
                className="rounded-full p-1.5 text-[#53625A] hover:bg-[#F8FAF7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBudget} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#26372F]">
                  Anggaran Makan Harian (Rp)
                </label>
                <input
                  type="number"
                  required
                  min={5000}
                  step={1}
                  value={budgetInput}
                  onChange={(e) => setBudgetInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#D7E6DC] bg-[#F8FAF7] px-3.5 py-2.5 text-sm font-semibold text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                {[15000, 25000, 35000, 50000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setBudgetInput(String(preset))}
                    className="rounded-full border border-[#D7E6DC] bg-[#F8FAF7] px-3 py-1 text-xs font-medium text-[#26372F] hover:bg-[#E5F0E6]"
                  >
                    {formatIdr(preset)}
                  </button>
                ))}
              </div>

              {budgetError && (
                <p className="text-xs font-medium text-red-600">{budgetError}</p>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBudgetModalOpen(false)}
                  className="rounded-full border border-[#D7E6DC] px-4 py-2 text-xs font-semibold text-[#53625A] hover:bg-[#F8FAF7]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingBudget}
                  className="rounded-full bg-[#365B48] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#2B4A3A] disabled:opacity-50"
                >
                  {savingBudget ? "Menyimpan..." : "Simpan Anggaran"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
