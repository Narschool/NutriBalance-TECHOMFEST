"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Bell,
  BellOff,
  CheckCheck,
  ChevronRight,
  Leaf,
  Loader2,
  Settings,
  Sparkles,
  UtensilsCrossed,
  Wallet,
  Wind,
  X,
} from "lucide-react";
import type { NotificationItem, NotificationPreferences } from "@/lib/types";

interface NotificationMenuProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  items: NotificationItem[];
  unreadCount: number;
  preferences: NotificationPreferences;
  loading: boolean;
  onSelectItem: (item: NotificationItem) => void;
  onMarkAllRead: () => void | Promise<void>;
  onDismissItem: (id: string) => void | Promise<void>;
  onUpdatePreferences: (patch: Partial<NotificationPreferences>) => void | Promise<void>;
}

function formatRelativeTime(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return "Baru saja";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Baru saja";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return "Kemarin";
  if (diffDay < 7) return `${diffDay} hari lalu`;
  return new Date(ts).toLocaleDateString("id-ID", { day: "numeric", month: "short" });
}

function getCategoryVisual(category: string): {
  icon: React.ComponentType<{ className?: string }>;
  badgeClass: string;
} {
  switch (category) {
    case "meal":
      return { icon: UtensilsCrossed, badgeClass: "bg-[#E5F0E6] text-[#365B48]" };
    case "nutrition":
      return { icon: Sparkles, badgeClass: "bg-[#FFF3DC] text-[#7A4B00]" };
    case "mood":
      return { icon: Wind, badgeClass: "bg-[#E6F1F8] text-[#1F5373]" };
    case "quest":
      return { icon: Leaf, badgeClass: "bg-[#E5F0E6] text-[#264636]" };
    case "budget":
      return { icon: Wallet, badgeClass: "bg-[#FDEEE9] text-[#7A2E14]" };
    default:
      return { icon: Bell, badgeClass: "bg-[#E5F0E6] text-[#365B48]" };
  }
}

const PREF_ROWS: Array<{
  key: keyof Omit<NotificationPreferences, "enabled">;
  label: string;
  description: string;
}> = [
  {
    key: "meal_reminders",
    label: "Pengingat Waktu Makan",
    description: "Sarapan, makan siang, dan makan malam secara lembut",
  },
  {
    key: "nutrition_tips",
    label: "Tips Gizi & Sinergi",
    description: "Saran pelengkap nutrisi & pasangan zat besi + Vitamin C",
  },
  {
    key: "mood_reminders",
    label: "Pengingat Check-in Mood",
    description: "Ajakan refleksi singkat suasana hati harian",
  },
  {
    key: "quest_reminders",
    label: "Pengingat Nourish Quest",
    description: "Info misi ringan untuk Taman Keseimbangan",
  },
  {
    key: "budget_reminders",
    label: "Pengingat Anggaran Harian",
    description: "Info saat pengeluaran mendekati target harian",
  },
];

export function NotificationMenu({
  open,
  onToggle,
  onClose,
  items,
  unreadCount,
  preferences,
  loading,
  onSelectItem,
  onMarkAllRead,
  onDismissItem,
  onUpdatePreferences,
}: NotificationMenuProps) {
  const [view, setView] = useState<"list" | "settings">("list");
  const [markingAll, setMarkingAll] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<
    NotificationPermission | "unsupported"
  >("default");
  const [browserStatusMsg, setBrowserStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setBrowserPermission("unsupported");
      return;
    }
    setBrowserPermission(window.Notification.permission);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setView("list");
      setBrowserStatusMsg(null);
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && target.closest('[data-notification-root="true"]')) {
        return;
      }
      onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleMouseDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [open, onClose]);

  async function handleMarkAll() {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await onMarkAllRead();
    } finally {
      setMarkingAll(false);
    }
  }

  async function handleEnableBrowserNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    setBrowserStatusMsg(null);
    try {
      const result = await window.Notification.requestPermission();
      setBrowserPermission(result);
      if (result === "granted") {
        setBrowserStatusMsg("Notifikasi browser berhasil diaktifkan.");
        new window.Notification("NutriBalance", {
          body: "Pengingat lembut NutriBalance kini aktif di perangkatmu.",
          icon: "/favicon.ico",
        });
      } else if (result === "denied") {
        setBrowserStatusMsg("Izin ditolak. Kamu dapat mengaktifkannya lewat pengaturan browser.");
      }
    } catch {
      setBrowserStatusMsg("Tidak dapat meminta izin notifikasi di browser ini.");
    }
  }

  function handleTestBrowserNotification() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (window.Notification.permission !== "granted") return;
    new window.Notification("Pengingat Lembut NutriBalance", {
      body: "Jangan lupa sempatkan minum air dan makan tepat waktu hari ini, ya.",
      icon: "/favicon.ico",
    });
    setBrowserStatusMsg("Notifikasi uji coba dikirim.");
  }

  const BellIcon = preferences.enabled ? Bell : BellOff;

  return (
    <div className="relative" data-notification-root="true">
      <button
        type="button"
        onClick={onToggle}
        aria-label={
          unreadCount > 0 ? `Notifikasi (${unreadCount} belum dibaca)` : "Notifikasi"
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`relative flex h-10 w-10 items-center justify-center rounded-full border-[1.5px] transition-all cursor-pointer active:scale-95 ${
          open
            ? "border-[#365B48] bg-[#E5F0E6] text-[#365B48] shadow-xs"
            : "border-[#D7E6DC] bg-white text-[#26372F] shadow-2xs hover:border-[#365B48] hover:bg-[#E5F0E6]/70 active:border-[#365B48] active:bg-[#E5F0E6]"
        }`}
      >
        <BellIcon className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white ${
              preferences.enabled ? "bg-[#BA1A1A]" : "bg-[#53625A]"
            }`}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/15 lg:hidden"
            onClick={onClose}
            aria-hidden="true"
          />
          <section
            role="dialog"
            aria-label="Panel notifikasi"
            className="fixed inset-x-3 top-[68px] z-50 flex max-h-[calc(100vh-152px)] flex-col overflow-hidden rounded-3xl border border-[#D7E6DC] bg-white shadow-[0_16px_40px_rgba(38,55,47,0.14)] lg:absolute lg:inset-x-auto lg:right-0 lg:top-full lg:mt-2.5 lg:w-[400px] lg:max-h-[560px]"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 border-b border-[#E5F0E6] px-4 py-3.5">
              <div className="flex items-center gap-2 min-w-0">
                {view === "settings" && (
                  <button
                    type="button"
                    onClick={() => setView("list")}
                    aria-label="Kembali ke daftar notifikasi"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D7E6DC] bg-white text-[#26372F] hover:border-[#365B48] hover:bg-[#E5F0E6]/60 active:scale-95 transition cursor-pointer"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
                <h2 className="font-display text-base font-bold text-[#26372F] truncate">
                  {view === "list" ? "Notifikasi" : "Atur Notifikasi"}
                </h2>
                {view === "list" && unreadCount > 0 && (
                  <span className="shrink-0 rounded-full bg-[#E5F0E6] px-2 py-0.5 text-[11px] font-semibold text-[#365B48]">
                    {unreadCount} baru
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {view === "list" && unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAll()}
                    disabled={markingAll}
                    className="inline-flex items-center gap-1 rounded-full border border-[#D7E6DC] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#365B48] shadow-2xs hover:border-[#365B48] hover:bg-[#E5F0E6]/70 active:scale-[0.98] disabled:opacity-50 transition cursor-pointer"
                  >
                    {markingAll ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <CheckCheck className="h-3.5 w-3.5" />
                    )}
                    <span>Tandai dibaca</span>
                  </button>
                )}
                {view === "list" && (
                  <button
                    type="button"
                    onClick={() => setView("settings")}
                    aria-label="Pengaturan notifikasi"
                    title="Atur pengingat"
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D7E6DC] bg-white text-[#53625A] shadow-2xs hover:border-[#365B48] hover:bg-[#E5F0E6]/70 hover:text-[#365B48] active:scale-95 transition cursor-pointer"
                  >
                    <Settings className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup panel notifikasi"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-transparent text-[#53625A] hover:border-[#D7E6DC] hover:bg-[#F8FAF7] active:scale-95 transition cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {view === "list" ? (
              <>
                {!preferences.enabled && (
                  <div className="flex items-center justify-between gap-2 border-b border-[#E5F0E6] bg-[#F8FAF7] px-4 py-2.5">
                    <div className="flex items-center gap-2 text-xs text-[#53625A]">
                      <BellOff className="h-3.5 w-3.5 shrink-0 text-[#53625A]" />
                      <span>Pengingat otomatis sedang dijeda.</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onUpdatePreferences({ enabled: true })}
                      className="shrink-0 rounded-full border border-[#365B48] bg-[#E5F0E6] px-2.5 py-1 text-[11px] font-semibold text-[#264636] hover:bg-[#365B48] hover:text-white active:scale-95 transition cursor-pointer"
                    >
                      Aktifkan
                    </button>
                  </div>
                )}

                <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2">
                  {loading && items.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-xs text-[#53625A]">
                      <Loader2 className="h-5 w-5 animate-spin text-[#365B48]" />
                      <span>Memuat pengingat harian...</span>
                    </div>
                  ) : items.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E5F0E6] text-[#365B48]">
                        <CheckCheck className="h-6 w-6" />
                      </div>
                      <p className="text-sm font-bold text-[#26372F]">Semua sudah terbaca</p>
                      <p className="text-xs leading-[18px] text-[#53625A] max-w-[260px]">
                        Belum ada notifikasi baru hari ini. Kami akan mengirimkan pengingat lembut
                        saat ada pembaruan.
                      </p>
                    </div>
                  ) : (
                    items.map((item) => {
                      const { icon: CatIcon, badgeClass } = getCategoryVisual(item.category);
                      return (
                        <div
                          key={item.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            onSelectItem(item);
                            onClose();
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              onSelectItem(item);
                              onClose();
                            }
                          }}
                          className={`group relative flex gap-3 rounded-2xl border p-3.5 text-left transition-all cursor-pointer active:scale-[0.99] ${
                            item.is_read
                              ? "border-[#E5F0E6] bg-white hover:border-[#C2D8C9] hover:bg-[#F8FAF7]"
                              : "border-[#8BB59A] bg-[#E5F0E6]/45 shadow-2xs hover:bg-[#E5F0E6]/70"
                          }`}
                        >
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${badgeClass}`}
                          >
                            <CatIcon className="h-4 w-4" />
                          </div>

                          <div className="min-w-0 flex-1 pr-5">
                            <div className="flex items-center gap-1.5">
                              {!item.is_read && (
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full bg-[#365B48]"
                                  aria-label="Belum dibaca"
                                />
                              )}
                              <p className="text-[13px] font-bold leading-snug text-[#26372F]">
                                {item.title}
                              </p>
                            </div>
                            <p className="mt-1 text-xs leading-[18px] text-[#53625A]">
                              {item.body}
                            </p>
                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-[#53625A]/90">
                                {formatRelativeTime(item.created_at)}
                              </span>
                              {item.action_label && (
                                <span className="inline-flex items-center gap-0.5 rounded-full border border-[#C2D8C9] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#365B48] shadow-2xs group-hover:border-[#365B48] group-hover:bg-[#365B48] group-hover:text-white transition-colors">
                                  <span>{item.action_label}</span>
                                  <ChevronRight className="h-3 w-3" />
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              void onDismissItem(item.id);
                            }}
                            aria-label={`Hapus notifikasi ${item.title}`}
                            className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full text-[#53625A]/75 hover:bg-white hover:text-[#690005] active:scale-90 transition cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
                {/* Master switch */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#C2D8C9] bg-[#E5F0E6]/45 p-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#26372F]">Aktifkan Notifikasi</p>
                    <p className="text-xs text-[#53625A]">
                      Terima pengingat lembut harian di NutriBalance
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={preferences.enabled}
                    aria-label="Aktifkan Notifikasi"
                    onClick={() => void onUpdatePreferences({ enabled: !preferences.enabled })}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                      preferences.enabled
                        ? "border-[#264636] bg-[#365B48]"
                        : "border-[#C2D8C9] bg-[#D7E6DC]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                        preferences.enabled ? "translate-x-5.5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>

                {/* Category switches */}
                <div
                  className={`flex flex-col divide-y divide-[#E5F0E6] rounded-2xl border border-[#D7E6DC] bg-white px-3.5 transition-opacity ${
                    preferences.enabled ? "opacity-100" : "opacity-55"
                  }`}
                >
                  {PREF_ROWS.map((row) => {
                    const checked = preferences[row.key];
                    return (
                      <div
                        key={row.key}
                        className="flex items-center justify-between gap-3 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-[#26372F]">{row.label}</p>
                          <p className="text-[11px] leading-[16px] text-[#53625A]">
                            {row.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={checked}
                          aria-label={row.label}
                          disabled={!preferences.enabled}
                          onClick={() => void onUpdatePreferences({ [row.key]: !checked })}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors disabled:cursor-not-allowed cursor-pointer ${
                            checked && preferences.enabled
                              ? "border-[#264636] bg-[#365B48]"
                              : "border-[#C2D8C9] bg-[#D7E6DC]"
                          }`}
                        >
                          <span
                            className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow-xs transition-transform ${
                              checked ? "translate-x-5.5" : "translate-x-0.5"
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Browser notification permission */}
                <div className="rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] p-3.5 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-semibold text-[#26372F]">Notifikasi Browser</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        browserPermission === "granted"
                          ? "bg-[#E5F0E6] text-[#365B48]"
                          : browserPermission === "denied"
                            ? "bg-[#FFEDEA] text-[#690005]"
                            : "bg-white border border-[#D7E6DC] text-[#53625A]"
                      }`}
                    >
                      {browserPermission === "granted"
                        ? "Aktif"
                        : browserPermission === "denied"
                          ? "Diblokir"
                          : browserPermission === "unsupported"
                            ? "Tidak Didukung"
                            : "Belum Aktif"}
                    </span>
                  </div>
                  <p className="text-[11px] leading-[16px] text-[#53625A]">
                    Tampilkan pengingat NutriBalance sebagai notifikasi pop-up di perangkat ini saat
                    halaman terbuka.
                  </p>
                  {browserPermission === "default" && (
                    <button
                      type="button"
                      onClick={() => void handleEnableBrowserNotifications()}
                      className="mt-0.5 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#365B48] border border-[#264636] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#2C4B3B] active:scale-[0.98] transition cursor-pointer"
                    >
                      <Bell className="h-3.5 w-3.5" />
                      <span>Izinkan Notifikasi Browser</span>
                    </button>
                  )}
                  {browserPermission === "granted" && (
                    <button
                      type="button"
                      onClick={handleTestBrowserNotification}
                      className="mt-0.5 inline-flex items-center justify-center gap-1.5 rounded-full border border-[#365B48] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#365B48] shadow-2xs hover:bg-[#E5F0E6] active:scale-[0.98] transition cursor-pointer"
                    >
                      <Bell className="h-3.5 w-3.5" />
                      <span>Kirim Notifikasi Uji Coba</span>
                    </button>
                  )}
                  {browserPermission === "denied" && (
                    <p className="text-[11px] text-[#690005]">
                      Buka ikon pengaturan situs di bilah alamat browser untuk mengizinkan
                      notifikasi.
                    </p>
                  )}
                  {browserStatusMsg && (
                    <p className="text-[11px] font-medium text-[#365B48]">{browserStatusMsg}</p>
                  )}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
