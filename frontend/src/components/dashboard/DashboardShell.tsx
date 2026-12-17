"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Apple,
  BookOpen,
  Camera,
  Home,
  Leaf,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
  Wallet,
  Wind,
  X,
} from "lucide-react";
import type { NotificationItem, NotificationPreferences } from "@/lib/types";
import { NotificationMenu } from "./NotificationMenu";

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
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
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
  notifications: NotificationItem[];
  unreadNotificationCount: number;
  notificationPreferences: NotificationPreferences;
  notificationsLoading: boolean;
  onOpenNotifications: () => void;
  onSelectNotification: (item: NotificationItem) => void;
  onMarkAllNotificationsRead: () => void | Promise<void>;
  onDismissNotification: (id: string) => void | Promise<void>;
  onUpdateNotificationPreferences: (patch: Partial<NotificationPreferences>) => void | Promise<void>;
  children: React.ReactNode;
}

export function DashboardShell({
  activeTab,
  onTabChange,
  userName,
  mode,
  sproutCount,
  onLogout,
  notifications,
  unreadNotificationCount,
  notificationPreferences,
  notificationsLoading,
  onOpenNotifications,
  onSelectNotification,
  onMarkAllNotificationsRead,
  onDismissNotification,
  onUpdateNotificationPreferences,
  children,
}: DashboardShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);

  const handleToggleNotifications = () => {
    setMobileMenuOpen(false);
    setNotifOpen((prev) => {
      const next = !prev;
      if (next) onOpenNotifications();
      return next;
    });
  };
  const currentNav =
    DASHBOARD_NAV.find((n) =>
      n.id === "progres" ? activeTab === "progres" || activeTab === "biaya" : n.id === activeTab
    ) || DASHBOARD_NAV[0];
  const firstName = (userName || "Alex").split(" ")[0];

  return (
    <div className="min-h-screen w-full bg-[#F8FAF7] text-[#26372F] flex">
      {/* Desktop Left Sidebar (Expanded & Mini Icon Rail) */}
      <aside
        aria-label="Navigasi utama"
        className={`hidden lg:flex shrink-0 bg-white border-r border-[#D7E6DC] flex-col justify-between sticky top-0 h-screen z-20 transition-[width] duration-200 ease-in-out ${
          sidebarOpen ? "w-64 overflow-hidden" : "w-[76px] overflow-visible"
        }`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {sidebarOpen ? (
            <div className="flex items-center justify-between gap-2 px-5 pt-6 pb-8">
              <Link href="/" className="flex items-center gap-2.5 pl-1 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#365B48] text-white">
                  <Leaf className="h-5 w-5" />
                </div>
                <span className="font-display text-lg font-semibold text-[#26372F] whitespace-nowrap">
                  NutriBalance
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                aria-label="Tutup sidebar navigasi"
                title="Perkecil navigasi"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#53625A] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
              >
                <PanelLeftClose className="h-5 w-5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3.5 pt-5 pb-4 border-b border-[#D7E6DC]">
              <Link
                href="/"
                aria-label="NutriBalance Beranda"
                title="NutriBalance"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#365B48] text-white hover:bg-[#2C4B3B] transition-colors"
              >
                <Leaf className="h-5 w-5" />
              </Link>
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Buka sidebar navigasi"
                title="Buka navigasi"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-[#53625A] hover:bg-[#E5F0E6] hover:text-[#365B48] active:scale-95 transition-all cursor-pointer"
              >
                <PanelLeftOpen className="h-5 w-5" />
              </button>
            </div>
          )}

          <nav
            className={
              sidebarOpen
                ? "flex flex-col gap-1 px-5"
                : "flex flex-col gap-1.5 pl-2 pr-0 py-4"
            }
          >
            {DASHBOARD_NAV.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.id === "progres"
                  ? activeTab === "progres" || activeTab === "biaya"
                  : activeTab === item.id;

              if (!sidebarOpen) {
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.label}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => onTabChange(item.id)}
                    className={`group relative flex h-12 w-full items-center justify-center pr-2 rounded-l-2xl transition-colors cursor-pointer active:scale-[0.98] ${
                      isActive
                        ? "bg-[#E5F0E6]/80 text-[#365B48]"
                        : "text-[#53625A] hover:bg-[#E5F0E6]/50 hover:text-[#26372F]"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" strokeWidth={isActive ? 2.2 : 1.9} />
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute right-0 top-0 bottom-0 w-[3.5px] rounded-l-full bg-[#365B48]"
                      />
                    )}
                    <span
                      role="tooltip"
                      className="pointer-events-none absolute left-full ml-3 z-50 whitespace-nowrap rounded-xl bg-[#26372F] px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 shadow-md transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                    >
                      {item.label}
                    </span>
                  </button>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => onTabChange(item.id)}
                  className={`flex w-full items-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-semibold transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
                    isActive
                      ? "bg-[#365B48] text-white shadow-xs"
                      : "text-[#53625A] hover:bg-[#E5F0E6]/70 hover:text-[#26372F] active:bg-[#E5F0E6]"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Contextual Sidebar Card (expanded only) */}
        {sidebarOpen && (
          <div className="px-5 pb-6 pt-4">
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
                      Susun rencana makanmu di sini, lalu catat di Jurnal Makanan saat sudah
                      dikonsumsi.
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
          </div>
        )}
      </aside>

      {/* Main Area */}
      <div className="flex-1 min-w-0 flex flex-col pb-24 lg:pb-10">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 bg-white border-b border-[#D7E6DC] px-4 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                setNotifOpen(false);
                setMobileMenuOpen(true);
              }}
              aria-label="Buka menu navigasi"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E5F0E6] text-[#365B48] font-display font-bold text-sm"
            >
              {firstName.slice(0, 1).toUpperCase()}
            </button>
            <div className="min-w-0">
              <p className="font-display text-base font-semibold text-[#26372F] truncate">
                Selamat pagi, {firstName}!
              </p>
              <p className="text-xs text-[#53625A] truncate">
                Target AKG 2019 • {mode === "backend" ? "Ringkasan Harian" : "Mode Pratinjau"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <NotificationMenu
              open={notifOpen}
              onToggle={handleToggleNotifications}
              onClose={() => setNotifOpen(false)}
              items={notifications}
              unreadCount={unreadNotificationCount}
              preferences={notificationPreferences}
              loading={notificationsLoading}
              onSelectItem={onSelectNotification}
              onMarkAllRead={onMarkAllNotificationsRead}
              onDismissItem={onDismissNotification}
              onUpdatePreferences={onUpdateNotificationPreferences}
            />
            <button
              type="button"
              onClick={() => {
                setNotifOpen(false);
                setMobileMenuOpen(true);
              }}
              aria-label="Pengaturan dan menu"
              className={`flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] transition-all active:scale-95 ${
                mobileMenuOpen
                  ? "border-[#365B48] bg-[#E5F0E6] text-[#365B48] shadow-xs"
                  : "border-[#D7E6DC] bg-white text-[#26372F] hover:border-[#365B48] hover:bg-[#E5F0E6]/70 active:border-[#365B48] active:bg-[#E5F0E6]"
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Desktop Top Bar */}
        <header className="hidden lg:flex relative z-30 items-center justify-between bg-white border-b border-[#D7E6DC] px-8 py-4">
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
            {mode !== "backend" && (
              <Link
                href="/login"
                className="rounded-full px-3 py-1 text-[11px] font-semibold bg-[#F1C98B]/60 text-[#281900] hover:bg-[#F1C98B]"
              >
                Mode Demo Offline • Masuk Akun
              </Link>
            )}
            <NotificationMenu
              open={notifOpen}
              onToggle={handleToggleNotifications}
              onClose={() => setNotifOpen(false)}
              items={notifications}
              unreadCount={unreadNotificationCount}
              preferences={notificationPreferences}
              loading={notificationsLoading}
              onSelectItem={onSelectNotification}
              onMarkAllRead={onMarkAllNotificationsRead}
              onDismissItem={onDismissNotification}
              onUpdatePreferences={onUpdateNotificationPreferences}
            />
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
                        aria-current={active ? "page" : undefined}
                        onClick={() => {
                          onTabChange(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`flex items-center gap-2.5 rounded-2xl border-[1.5px] px-3.5 py-2.5 text-sm font-semibold transition-all active:scale-[0.98] ${
                          active
                            ? "bg-[#E5F0E6] border-[#365B48] text-[#1D3B2C] shadow-xs"
                            : "border-transparent text-[#53625A] hover:bg-[#E5F0E6]/60 hover:border-[#365B48]/40 hover:text-[#26372F] active:bg-[#E5F0E6] active:border-[#365B48]"
                        }`}
                      >
                        <Icon
                          className={`h-4 w-4 ${active ? "text-[#365B48]" : "text-[#53625A]"}`}
                        />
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
                  className="flex items-center justify-center gap-2 rounded-full py-2.5 text-xs font-semibold text-[#690005] bg-[#FFEDEA] hover:bg-[#FFDAD4] transition-colors cursor-pointer"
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
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-sm border-t border-[#D7E6DC] px-3 py-2 flex items-center justify-between gap-1 shadow-[0_-2px_10px_rgba(38,55,47,0.05)]">
        <button
          type="button"
          aria-current={activeTab === "beranda" ? "page" : undefined}
          onClick={() => onTabChange("beranda")}
          className={`flex flex-col items-center justify-center gap-0.5 min-w-[60px] rounded-2xl border-[1.5px] px-2.5 py-1.5 transition-all active:scale-95 ${
            activeTab === "beranda"
              ? "border-[#365B48] bg-[#E5F0E6] text-[#264636] shadow-xs"
              : "border-transparent bg-transparent text-[#53625A] hover:border-[#365B48]/40 hover:bg-[#E5F0E6]/50 active:border-[#365B48] active:bg-[#E5F0E6] active:text-[#264636]"
          }`}
        >
          <Home
            className={`h-5 w-5 ${activeTab === "beranda" ? "text-[#365B48]" : ""}`}
            strokeWidth={activeTab === "beranda" ? 2.4 : 1.9}
          />
          <span
            className={`text-[11px] leading-tight ${
              activeTab === "beranda" ? "font-bold text-[#264636]" : "font-medium"
            }`}
          >
            Beranda
          </span>
        </button>

        <button
          type="button"
          aria-current={activeTab === "scan" ? "page" : undefined}
          onClick={() => onTabChange("scan")}
          className={`flex flex-col items-center justify-center gap-0.5 min-w-[60px] rounded-2xl border-[1.5px] px-2.5 py-1.5 transition-all active:scale-95 ${
            activeTab === "scan"
              ? "border-[#365B48] bg-[#E5F0E6] text-[#264636] shadow-xs"
              : "border-transparent bg-transparent text-[#53625A] hover:border-[#365B48]/40 hover:bg-[#E5F0E6]/50 active:border-[#365B48] active:bg-[#E5F0E6] active:text-[#264636]"
          }`}
        >
          <Camera
            className={`h-5 w-5 ${activeTab === "scan" ? "text-[#365B48]" : ""}`}
            strokeWidth={activeTab === "scan" ? 2.4 : 1.9}
          />
          <span
            className={`text-[11px] leading-tight ${
              activeTab === "scan" ? "font-bold text-[#264636]" : "font-medium"
            }`}
          >
            Scan
          </span>
        </button>

        <button
          type="button"
          aria-label="Perencana Menu AI"
          aria-current={activeTab === "planner" ? "page" : undefined}
          onClick={() => onTabChange("planner")}
          className={`-mt-6 flex h-13 w-13 items-center justify-center rounded-full border-2 transition-all active:scale-95 ${
            activeTab === "planner"
              ? "bg-[#365B48] border-[#264636] text-white ring-4 ring-[#E5F0E6] shadow-lg scale-105"
              : "bg-[#365B48] border-[#365B48] text-white shadow-md hover:bg-[#2C4B3B] active:ring-4 active:ring-[#E5F0E6]"
          }`}
        >
          <Sparkles className="h-6 w-6" strokeWidth={activeTab === "planner" ? 2.4 : 2} />
        </button>

        <button
          type="button"
          aria-current={activeTab === "biaya" || activeTab === "progres" ? "page" : undefined}
          onClick={() => onTabChange("biaya")}
          className={`flex flex-col items-center justify-center gap-0.5 min-w-[60px] rounded-2xl border-[1.5px] px-2.5 py-1.5 transition-all active:scale-95 ${
            activeTab === "biaya" || activeTab === "progres"
              ? "border-[#365B48] bg-[#E5F0E6] text-[#264636] shadow-xs"
              : "border-transparent bg-transparent text-[#53625A] hover:border-[#365B48]/40 hover:bg-[#E5F0E6]/50 active:border-[#365B48] active:bg-[#E5F0E6] active:text-[#264636]"
          }`}
        >
          <Wallet
            className={`h-5 w-5 ${
              activeTab === "biaya" || activeTab === "progres" ? "text-[#365B48]" : ""
            }`}
            strokeWidth={activeTab === "biaya" || activeTab === "progres" ? 2.4 : 1.9}
          />
          <span
            className={`text-[11px] leading-tight ${
              activeTab === "biaya" || activeTab === "progres"
                ? "font-bold text-[#264636]"
                : "font-medium"
            }`}
          >
            Biaya
          </span>
        </button>

        <button
          type="button"
          aria-current={activeTab === "jurnal" ? "page" : undefined}
          onClick={() => onTabChange("jurnal")}
          className={`flex flex-col items-center justify-center gap-0.5 min-w-[60px] rounded-2xl border-[1.5px] px-2.5 py-1.5 transition-all active:scale-95 ${
            activeTab === "jurnal"
              ? "border-[#365B48] bg-[#E5F0E6] text-[#264636] shadow-xs"
              : "border-transparent bg-transparent text-[#53625A] hover:border-[#365B48]/40 hover:bg-[#E5F0E6]/50 active:border-[#365B48] active:bg-[#E5F0E6] active:text-[#264636]"
          }`}
        >
          <BookOpen
            className={`h-5 w-5 ${activeTab === "jurnal" ? "text-[#365B48]" : ""}`}
            strokeWidth={activeTab === "jurnal" ? 2.4 : 1.9}
          />
          <span
            className={`text-[11px] leading-tight ${
              activeTab === "jurnal" ? "font-bold text-[#264636]" : "font-medium"
            }`}
          >
            Jurnal
          </span>
        </button>
      </nav>
    </div>
  );
}
