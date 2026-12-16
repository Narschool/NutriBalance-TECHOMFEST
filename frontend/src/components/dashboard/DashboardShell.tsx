"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Apple,
  Bell,
  BookOpen,
  Camera,
  Home,
  Leaf,
  LogOut,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
  Wallet,
  Wind,
  X,
} from "lucide-react";

export type DashboardTab =
  | "beranda"
  | "profil"
  | "scan"
  | "planner"
  | "jurnal"
  | "tenang"
  | "biaya"
  | "progres";

interface NavItem {
  id: DashboardTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const DASHBOARD_NAV: NavItem[] = [
  { id: "beranda", label: "Beranda", icon: Home },
  { id: "profil", label: "Profil Gizi", icon: Apple },
  { id: "scan", label: "Cek Nutrisi Foto", icon: Camera },
  { id: "planner", label: "Perencana Menu", icon: UtensilsCrossed },
  { id: "jurnal", label: "Jurnal Makanan", icon: BookOpen },
  { id: "tenang", label: "Ruang Tenang", icon: Wind },
  { id: "progres", label: "Belanja & Biaya", icon: ShoppingBag },
];

interface DashboardShellProps {
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  userName: string;
  mode: "backend" | "offline_demo" | "guest";
  sproutCount: number;
  onLogout: () => void;
  children: React.ReactNode;
}

export function DashboardShell({
  activeTab,
  onTabChange,
  userName,
  mode,
  sproutCount,
  onLogout,
  children,
}: DashboardShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const currentNav =
    DASHBOARD_NAV.find((n) =>
      n.id === "progres" ? activeTab === "progres" || activeTab === "biaya" : n.id === activeTab
    ) || DASHBOARD_NAV[0];
  const firstName = (userName || "Alex").split(" ")[0];

  return (
    <div className="min-h-screen w-full bg-[#F8FAF7] text-[#26372F] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-white border-r border-[#D7E6DC] flex-col justify-between p-6 sticky top-0 h-screen">
        <div className="flex flex-col gap-8">
          <Link href="/" className="flex items-center gap-2.5 px-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#365B48] text-white">
              <Leaf className="h-5 w-5" />
            </div>
            <span className="font-display text-lg font-semibold text-[#26372F]">NutriBalance</span>
          </Link>

          <nav className="flex flex-col gap-1">
            {DASHBOARD_NAV.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.id === "progres"
                  ? activeTab === "progres" || activeTab === "biaya"
                  : activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#365B48] text-white"
                      : "text-[#53625A] hover:bg-[#E5F0E6]/60 hover:text-[#26372F]"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Contextual Sidebar Card */}
        {activeTab === "jurnal" ? (
          <p className="px-1 text-xs leading-[18px] text-[#53625A]">
            Catatan makanan bersifat suportif, tanpa label penghakiman.
          </p>
        ) : (
          <div className="rounded-[20px] bg-[#E5F0E6] border border-[#D7E6DC] p-4 flex flex-col gap-1">
            {activeTab === "planner" ? (
              <>
                <p className="text-xs font-semibold text-[#26372F]">Data Pangan TKPI 2020</p>
                <p className="text-xs leading-[18px] text-[#53625A]">
                  Estimasi gizi &amp; harga bahan lokal Indonesia.
                </p>
              </>
            ) : activeTab === "profil" || activeTab === "scan" ? (
              <>
                <p className="text-xs font-semibold text-[#26372F]">Pusat Gizi Harian</p>
                <p className="text-xs leading-[18px] text-[#53625A]">
                  Makanan yang direncanakan tidak dihitung sampai kamu mengonfirmasi konsumsinya.
                </p>
              </>
            ) : (
              <>
                <p className="text-xs font-semibold text-[#26372F]">Taman Keseimbangan</p>
                <p className="text-xs leading-[18px] text-[#53625A]">
                  {sproutCount} kebiasaan positif minggu ini membuat tunasmu segar.
                </p>
              </>
            )}
          </div>
        )}
      </aside>

      {/* Main Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-24 lg:pb-10">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between bg-white border-b border-[#D7E6DC] px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D7E6DC] bg-[#E5F0E6] text-[#365B48] font-display font-bold text-sm"
            >
              {firstName.slice(0, 1).toUpperCase()}
            </button>
            <div>
              <p className="font-display text-base font-semibold text-[#26372F]">
                Selamat pagi, {firstName}!
              </p>
              <p className="text-xs text-[#53625A]">
                Target AKG 2019 • {mode === "backend" ? "Terhubung API" : "Mode Pratinjau"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Pengaturan dan menu"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D7E6DC] text-[#26372F]"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </header>

        {/* Desktop Top Bar */}
        <header className="hidden lg:flex items-center justify-between bg-white border-b border-[#D7E6DC] px-8 py-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1.5 text-xs text-[#53625A]">
              <span className="text-[#26372F]">Beranda</span>
              <span>/</span>
              <span>
                {activeTab === "beranda" ? "Ringkasan Harian" : currentNav.label}
              </span>
            </div>
            <h1 className="font-display text-[22px] font-bold leading-[30px] text-[#26372F]">
              Selamat pagi, {firstName}!
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {mode === "backend" ? (
              <span className="rounded-full px-3 py-1 text-[11px] font-semibold bg-[#E5F0E6] text-[#365B48]">
                Backend FastAPI Aktif
              </span>
            ) : (
              <Link
                href="/login"
                className="rounded-full px-3 py-1 text-[11px] font-semibold bg-[#F1C98B]/60 text-[#281900] hover:bg-[#F1C98B]"
              >
                Mode Demo Offline • Masuk Akun
              </Link>
            )}
            <button
              type="button"
              onClick={() => onTabChange("tenang")}
              aria-label="Notifikasi dukungan"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D7E6DC] text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
            >
              <Bell className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onTabChange("profil")}
              className="flex items-center gap-2 rounded-full border border-[#D7E6DC] py-1 pl-1.5 pr-3 text-xs font-semibold text-[#26372F] hover:bg-[#F8FAF7] cursor-pointer"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#365B48] text-white font-display">
                {firstName.slice(0, 1).toUpperCase()}
              </span>
              <span>{firstName}</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              title="Keluar"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#D7E6DC] text-[#53625A] hover:text-[#690005] hover:bg-[#FFEDEA] transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="fixed inset-0 bg-black/30"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="relative z-10 w-72 max-w-[85vw] bg-white h-full p-5 flex flex-col justify-between border-r border-[#D7E6DC]">
              <div>
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#365B48] text-white">
                      <Leaf className="h-4 w-4" />
                    </div>
                    <span className="font-display font-semibold text-[#26372F]">NutriBalance</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    className="p-1.5 rounded-full hover:bg-[#F8FAF7]"
                  >
                    <X className="h-5 w-5 text-[#53625A]" />
                  </button>
                </div>
                <nav className="flex flex-col gap-1">
                  {DASHBOARD_NAV.map((item) => {
                    const Icon = item.icon;
                    const active =
                      item.id === "progres"
                        ? activeTab === "progres" || activeTab === "biaya"
                        : activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          onTabChange(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 text-sm font-semibold ${
                          active ? "bg-[#365B48] text-white" : "text-[#53625A]"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
              <div className="flex flex-col gap-3">
                <div className="rounded-2xl bg-[#E5F0E6] border border-[#D7E6DC] p-3">
                  <p className="text-xs font-semibold text-[#26372F]">Taman Keseimbangan</p>
                  <p className="text-xs text-[#53625A]">{sproutCount} tunas segar minggu ini.</p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="flex items-center justify-center gap-2 rounded-full border border-[#D7E6DC] py-2.5 text-xs font-semibold text-[#690005] bg-[#FFEDEA]"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Keluar Akun</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main View Content */}
        <main className="mx-auto w-full max-w-[1152px] p-4 md:p-6 lg:p-8 flex flex-col gap-4 lg:gap-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#D7E6DC] px-4 py-2 flex items-center justify-between">
        <button
          type="button"
          onClick={() => onTabChange("beranda")}
          className={`flex flex-col items-center gap-1 min-w-[52px] ${
            activeTab === "beranda" ? "text-[#365B48]" : "text-[#53625A]"
          }`}
        >
          <Home className="h-5 w-5" />
          <span className="text-[11px] font-medium">Beranda</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("scan")}
          className={`flex flex-col items-center gap-1 min-w-[52px] ${
            activeTab === "scan" ? "text-[#365B48]" : "text-[#53625A]"
          }`}
        >
          <Camera className="h-5 w-5" />
          <span className="text-[11px] font-medium">Scan</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("planner")}
          aria-label="Perencana Menu AI"
          className="-mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-[#365B48] text-white shadow-md"
        >
          <Sparkles className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={() => onTabChange("biaya")}
          className={`flex flex-col items-center gap-1 min-w-[52px] ${
            activeTab === "biaya" || activeTab === "progres" ? "text-[#365B48]" : "text-[#53625A]"
          }`}
        >
          <Wallet className="h-5 w-5" />
          <span className="text-[11px] font-medium">Biaya</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("jurnal")}
          className={`flex flex-col items-center gap-1 min-w-[52px] ${
            activeTab === "jurnal" ? "text-[#365B48]" : "text-[#53625A]"
          }`}
        >
          <BookOpen className="h-5 w-5" />
          <span className="text-[11px] font-medium">Jurnal</span>
        </button>
      </nav>
    </div>
  );
}
