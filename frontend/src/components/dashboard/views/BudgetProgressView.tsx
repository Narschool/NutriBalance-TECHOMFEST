"use client";

import { useState } from "react";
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
import { BelanjaProgresView } from "./budget/BelanjaProgresView";
import { CatatBiayaView } from "./budget/CatatBiayaView";

interface BudgetProgressViewProps {
  mode: "biaya" | "progres";
  profile: ProfileResponse;
  weekly: WeeklyProgressResponse | null;
  quests: NourishQuestSummaryResponse | null;
  aiInsight: NutritionAiInsightResponse | null;
  shoppingList: ShoppingListResponse | null;
  expenseSummary: ExpenseSummaryResponse | null;
  foods: FoodSummary[];
  onSwitchMode: (tab: DashboardTab) => void;
  onAddShoppingItem: (payload: {
    item_name: string;
    quantity_grams?: number;
    estimated_cost_idr?: number | null;
  }) => Promise<void>;
  onToggleShoppingItem: (itemId: string, nextPurchased: boolean) => Promise<void>;
  onDeleteShoppingItem: (itemId: string) => Promise<void>;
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

export function BudgetProgressView({
  mode,
  profile,
  weekly,
  quests,
  aiInsight,
  shoppingList,
  expenseSummary,
  foods,
  onSwitchMode,
  onAddShoppingItem,
  onToggleShoppingItem,
  onDeleteShoppingItem,
  onCreateExpense,
  onUpdateExpense,
  onDeleteExpense,
  onUpdateDailyBudget,
}: BudgetProgressViewProps) {
  const [cookCost, setCookCost] = useState(12000);
  const [canteenCost, setCanteenCost] = useState(18000);
  const [deliveryCost, setDeliveryCost] = useState(28000);

  const handleChangeComparisonCosts = (next: {
    cookCost?: number;
    canteenCost?: number;
    deliveryCost?: number;
  }) => {
    if (next.cookCost !== undefined) setCookCost(next.cookCost);
    if (next.canteenCost !== undefined) setCanteenCost(next.canteenCost);
    if (next.deliveryCost !== undefined) setDeliveryCost(next.deliveryCost);
  };

  const SubModeSwitcher = (
    <div className="mb-4 inline-flex rounded-full border border-[#D7E6DC] bg-white p-1 shadow-xs">
      <button
        type="button"
        onClick={() => onSwitchMode("progres")}
        className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
          mode === "progres"
            ? "bg-[#365B48] text-white"
            : "text-[#53625A] hover:text-[#26372F]"
        }`}
      >
        Belanja &amp; Progres
      </button>
      <button
        type="button"
        onClick={() => onSwitchMode("biaya")}
        className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
          mode === "biaya"
            ? "bg-[#365B48] text-white"
            : "text-[#53625A] hover:text-[#26372F]"
        }`}
      >
        Catat Biaya
      </button>
    </div>
  );

  if (mode === "biaya") {
    return (
      <div>
        {SubModeSwitcher}
        <CatatBiayaView
          profile={profile}
          expenseSummary={expenseSummary}
          foods={foods}
          cookCost={cookCost}
          canteenCost={canteenCost}
          deliveryCost={deliveryCost}
          onChangeComparisonCosts={handleChangeComparisonCosts}
          onSwitchMode={onSwitchMode}
          onCreateExpense={onCreateExpense}
          onUpdateExpense={onUpdateExpense}
          onDeleteExpense={onDeleteExpense}
          onUpdateDailyBudget={onUpdateDailyBudget}
        />
      </div>
    );
  }

  return (
    <div>
      {SubModeSwitcher}
      <BelanjaProgresView
        profile={profile}
        weekly={weekly}
        quests={quests}
        aiInsight={aiInsight}
        shoppingList={shoppingList}
        expenseSummary={expenseSummary}
        foods={foods}
        cookCost={cookCost}
        canteenCost={canteenCost}
        deliveryCost={deliveryCost}
        onSwitchMode={onSwitchMode}
        onAddShoppingItem={onAddShoppingItem}
        onToggleShoppingItem={onToggleShoppingItem}
        onDeleteShoppingItem={onDeleteShoppingItem}
      />
    </div>
  );
}
