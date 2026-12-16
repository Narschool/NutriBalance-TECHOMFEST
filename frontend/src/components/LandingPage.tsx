"use client";

import Link from "next/link";
import {
  ArrowRight,
  Apple,
  Leaf,
  Sparkles,
  UtensilsCrossed,
  Wind,
  HeartHandshake,
} from "lucide-react";

export function LandingPage() {
  return (
    <div className="min-h-screen w-full bg-[#F8FAF7] text-[#26372F] flex flex-col">
      {/* Top Navbar (Web & Mobile Responsive) */}
      <header className="sticky top-0 z-30 w-full bg-white/90 backdrop-blur-md border-b border-[#D7E6DC]">
        <div className="mx-auto flex w-full max-w-[1280px] items-center justify-between px-4 py-4 md:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 md:h-10 md:w-10 items-center justify-center rounded-full bg-[#365B48] text-white shadow-xs">
              <Leaf className="h-5 w-5" />
            </div>
            <span className="font-display text-base md:text-lg font-semibold leading-6 text-[#26372F]">
              NutriBalance
            </span>
          </Link>

          {/* Desktop Center Nav */}
          <nav className="hidden md:flex items-center gap-6">
            <a
              href="#fitur-utama"
              className="text-sm font-semibold text-[#53625A] hover:text-[#365B48] transition-colors"
            >
              Fitur Utama
            </a>
            <a
              href="#nutrisi-mental"
              className="text-sm font-semibold text-[#53625A] hover:text-[#365B48] transition-colors"
            >
              Nutrisi &amp; Mental
            </a>
            <Link
              href="/dashboard"
              className="text-sm font-semibold text-[#53625A] hover:text-[#365B48] transition-colors"
            >
              Demo Dasbor
            </Link>
          </nav>

          {/* Right Auth Actions */}
          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-full bg-[#E5F0E6] md:bg-transparent px-4 py-2 md:py-2.5 text-xs md:text-sm font-semibold text-[#26372F] hover:bg-[#E5F0E6] transition-colors"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="hidden md:inline-flex items-center justify-center rounded-full bg-[#365B48] px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-[#2C4B3B] transition-colors"
            >
              Mulai Sekarang
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 pb-12">
        {/* Hero Section */}
        <section className="mx-auto w-full max-w-[1280px] px-4 py-6 md:px-8 md:py-12">
          {/* Mobile Hero Card (matches Mobile screenshot) */}
          <div className="md:hidden rounded-3xl bg-[#E5F0E6] border border-[#D7E6DC] p-6 flex flex-col items-center gap-4">
            <Sparkles className="h-7 w-7 text-[#365B48]" />
            <div className="w-full overflow-hidden rounded-[20px] border border-white shadow-xs">
              <img
                src="/images/hero-bowl.jpg"
                alt="Mangkuk makanan seimbang Indonesia: nasi putih, bayam, tempe orek, telur, dan jeruk"
                className="h-[208px] w-full object-cover"
              />
            </div>
            <h1 className="font-display text-center text-[30px] font-extrabold leading-[38px] text-[#26372F]">
              Kesehatanmu
              <br />
              Layak Seimbang.
            </h1>
            <p className="text-center text-sm leading-[21px] text-[#53625A]">
              Rekomendasi gizi AKG 2019 &amp; menu hemat lokal yang peka terhadap tingkat stres
              mahasiswa.
            </p>
            <div className="w-full pt-1 flex flex-col gap-2">
              <Link
                href="/register"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#365B48] py-3.5 text-sm font-semibold text-white shadow-xs hover:bg-[#2C4B3B] transition-colors"
              >
                <span>Mulai Perjalanan Sehatmu</span>
                <ArrowRight className="h-[18px] w-[18px]" />
              </Link>
              <a
                href="#fitur-utama"
                className="flex w-full items-center justify-center rounded-full bg-white border border-[#D7E6DC] py-3 text-sm font-semibold text-[#26372F]"
              >
                Jelajahi Fitur
              </a>
            </div>
          </div>

          {/* Desktop Hero Grid (matches Web screenshot) */}
          <div className="hidden md:grid md:grid-cols-12 md:items-center md:gap-10">
            <div className="md:col-span-6 flex flex-col items-start gap-6">
              <h1 className="font-display text-[44px] font-extrabold leading-[52px] tracking-tight text-[#26372F]">
                Kesehatanmu
                <br />
                Layak Seimbang.
              </h1>
              <p className="max-w-[656px] text-base leading-6 text-[#53625A]">
                Pendamping nutrisi personal dan kesejahteraan digital yang menyesuaikan rekomendasi
                makanan lokal hemat biaya dengan kondisi stres dan jadwal kuliahmu.{" "}
                <strong className="font-bold text-[#53625A]">
                  Makan Lebih Sehat, Rasa Lebih Tenang, Hidup Seimbang.
                </strong>
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#365B48] px-6 py-3.5 text-sm font-semibold text-white shadow-xs hover:bg-[#2C4B3B] transition-colors"
                >
                  <span>Mulai Perjalanan Sehatmu</span>
                  <ArrowRight className="h-5 w-5" />
                </Link>
                <a
                  href="#fitur-utama"
                  className="inline-flex items-center justify-center rounded-full bg-[#E5F0E6] border border-[#D7E6DC] px-6 py-3.5 text-sm font-semibold text-[#26372F] hover:bg-[#d8e8da] transition-colors"
                >
                  Jelajahi Fitur
                </a>
              </div>

              {/* Metrics Strip */}
              <div className="w-full pt-4 border-t border-[#D7E6DC] grid grid-cols-3 gap-4">
                <div className="flex flex-col">
                  <span className="font-display text-[22px] font-bold leading-[30px] text-[#365B48]">
                    Rp15rb–30rb
                  </span>
                  <span className="text-xs leading-[18px] text-[#53625A]">
                    Ramah anggaran anak kos
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-display text-[22px] font-bold leading-[30px] text-[#365B48]">
                    AKG 2019
                  </span>
                  <span className="text-xs leading-[18px] text-[#53625A]">
                    Standar gizi Indonesia
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-display text-[22px] font-bold leading-[30px] text-[#365B48]">
                    1 Menit
                  </span>
                  <span className="text-xs leading-[18px] text-[#53625A]">
                    Jeda napas sadar harian
                  </span>
                </div>
              </div>
            </div>

            {/* Right Hero Showcase Card */}
            <div className="md:col-span-6 rounded-3xl bg-[#E5F0E6] border border-[#D7E6DC] p-6 shadow-xs flex flex-col gap-4">
              <div className="overflow-hidden rounded-[20px]">
                <img
                  src="/images/hero-bowl.jpg"
                  alt="Mangkuk makanan seimbang Indonesia: nasi putih, bayam, tempe orek, telur, dan jeruk"
                  className="h-[360px] w-full object-cover"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex items-center gap-3 rounded-[20px] bg-white border border-[#D7E6DC] p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F1C98B] text-[#281900]">
                    <Sparkles className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-4 text-[#26372F]">
                      Sinergi Zat Besi + Vit C
                    </p>
                    <p className="text-xs leading-[18px] text-[#53625A]">
                      Bayam + Tempe + Jeruk
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 rounded-[20px] bg-[#DCEAF4] border border-[#D7E6DC] p-4">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white text-[#365B48]">
                    <Wind className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold leading-4 text-[#26372F]">
                      Mode Adaptif Stres
                    </p>
                    <p className="text-xs leading-[18px] text-[#53625A]">
                      Menu nyaman saat tugas padat
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Three Pillars Section */}
        <section
          id="fitur-utama"
          className="mx-auto w-full max-w-[1280px] px-4 py-6 md:px-8 md:py-12 flex flex-col gap-6 md:gap-8"
        >
          <div className="max-w-[672px] flex flex-col gap-2">
            <h2 className="font-display text-2xl md:text-[32px] font-bold leading-8 md:leading-10 text-[#26372F]">
              <span className="md:hidden">Mengapa NutriBalance?</span>
              <span className="hidden md:inline">Dirancang untuk Ritme Kerjamu</span>
            </h2>
            <p className="hidden md:block text-base leading-6 text-[#53625A]">
              Tiga pilar utama yang membantu kamu makan lebih baik tanpa merasa terbebani angka
              kalori.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
            {/* Card 1 */}
            <div className="rounded-[20px] bg-white border border-[#D7E6DC] p-5 md:p-6 shadow-xs flex md:flex-col items-start gap-4">
              <div className="flex h-11 w-11 md:h-12 md:w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E5F0E6] text-[#365B48]">
                <Apple className="h-6 w-6" />
              </div>
              <div className="flex flex-col gap-2 flex-1">
                <h3 className="font-display text-base md:text-lg font-semibold leading-6 md:leading-[26px] text-[#26372F]">
                  Nutrisi Personal (AKG 2019)
                </h3>
                <p className="text-xs md:text-sm leading-[18px] md:leading-[21px] text-[#53625A]">
                  Hitung kebutuhan energi, protein, serat, zat besi, kalsium, dan Vitamin C sesuai
                  profil tubuh dan aktivitasmu.
                </p>
                <span className="hidden md:inline-block pt-1 text-xs font-semibold text-[#365B48]">
                  Label suportif &amp; bebas tekanan
                </span>
              </div>
            </div>

            {/* Card 2 */}
            <div className="rounded-[20px] bg-white border border-[#D7E6DC] p-5 md:p-6 shadow-xs flex md:flex-col items-start gap-4">
              <div className="flex h-11 w-11 md:h-12 md:w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F1C98B] text-[#281900]">
                <UtensilsCrossed className="h-6 w-6" />
              </div>
              <div className="flex flex-col gap-2 flex-1">
                <h3 className="font-display text-base md:text-lg font-semibold leading-6 md:leading-[26px] text-[#26372F]">
                  Perencana Menu Pintar
                </h3>
                <p className="text-xs md:text-sm leading-[18px] md:leading-[21px] text-[#53625A]">
                  Kombinasikan bahan lokal TKPI 2020 seperti tempe, tahu, bayam, dan telur sesuai
                  anggaran harian dengan optimasi penyerapan gizi.
                </p>
                <span className="hidden md:inline-block pt-1 text-xs font-semibold text-[#365B48]">
                  Deteksi sinergi zat besi otomatis
                </span>
              </div>
            </div>

            {/* Card 3 */}
            <div className="rounded-[20px] bg-[#DCEAF4] md:bg-white border border-[#D7E6DC] p-5 md:p-6 shadow-xs flex md:flex-col items-start gap-4">
              <div className="flex h-11 w-11 md:h-12 md:w-12 shrink-0 items-center justify-center rounded-2xl bg-white md:bg-[#DCEAF4] text-[#365B48] md:text-[#101D24]">
                <Wind className="h-6 w-6" />
              </div>
              <div className="flex flex-col gap-2 flex-1">
                <h3 className="font-display text-base md:text-lg font-semibold leading-6 md:leading-[26px] text-[#26372F]">
                  Makan Sadar &amp; Tenang
                </h3>
                <p className="text-xs md:text-sm leading-[18px] md:leading-[21px] text-[#53625A]">
                  Mode adaptif stres dengan pilihan menu nyaman, dukungan jeda napas 1 menit, dan
                  pelacakan kebiasaan tanpa tekanan streak.
                </p>
                <span className="hidden md:inline-block pt-1 text-xs font-semibold text-[#365B48]">
                  Tanpa streak yang bikin stres
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Mind-Body Banner */}
        <section
          id="nutrisi-mental"
          className="mx-auto w-full max-w-[1280px] px-4 py-4 md:px-8 md:py-6"
        >
          <div className="rounded-3xl bg-[#DCEAF4] border border-[#D7E6DC] p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:items-center">
            <div className="lg:col-span-7 flex flex-col items-start gap-4">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#101D24]">
                <HeartHandshake className="h-4 w-4" />
                Keseimbangan Tubuh &amp; Pikiran
              </span>
              <h2 className="font-display text-2xl md:text-[32px] font-bold leading-8 md:leading-10 text-[#26372F]">
                Mengapa Nutrisi &amp; Kesejahteraan Mental Harus Berjalan Bersama?
              </h2>
              <p className="text-sm leading-[21px] text-[#53625A]">
                Stres tugas kuliah sering memicu makan terburu-buru, melewatkan sarapan, atau
                memilih makanan tinggi gula. Sebaliknya, kekurangan zat besi dan mikronutrien membuat
                tubuh cepat lelah dan sulit fokus. NutriBalance menjembatani keduanya dengan pilihan
                menu yang menenangkan dan praktis.
              </p>
              <div className="pt-2">
                <Link
                  href="/onboarding"
                  className="inline-flex items-center gap-2 rounded-full bg-[#365B48] px-6 py-3 text-sm font-semibold text-white hover:bg-[#2C4B3B] transition-colors"
                >
                  <span>Coba Profil Nutrisi</span>
                  <ArrowRight className="h-[18px] w-[18px]" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 gap-4">
              <div className="rounded-[20px] bg-white border border-[#D7E6DC] p-4 flex flex-col">
                <img
                  src="/images/energi-stabil.jpg"
                  alt="Energi Stabil: nasi, tempe, bayam, dan jeruk"
                  className="h-32 w-full rounded-2xl object-cover"
                />
                <p className="pt-2.5 text-xs font-semibold text-[#26372F]">Energi Stabil</p>
                <p className="text-xs leading-[18px] text-[#53625A]">
                  Karbohidrat kompleks &amp; protein nabati
                </p>
              </div>
              <div className="rounded-[20px] bg-white border border-[#D7E6DC] p-4 flex flex-col">
                <img
                  src="/images/menu-stres.jpg"
                  alt="Menu Saat Stres: bubur hangat dengan pisang dan kacang"
                  className="h-32 w-full rounded-2xl object-cover"
                />
                <p className="pt-2.5 text-xs font-semibold text-[#26372F]">Menu Saat Stres</p>
                <p className="text-xs leading-[18px] text-[#53625A]">
                  Hangat, lembut, dan siap dalam 5 menit
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full bg-white border-t border-[#D7E6DC] py-6">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col md:flex-row items-center justify-between gap-4 px-4 md:px-8">
          <div className="flex items-center gap-2">
            <Leaf className="h-5 w-5 text-[#365B48]" />
            <span className="font-display text-base font-semibold text-[#26372F]">
              NutriBalance
            </span>
          </div>
          <p className="max-w-[672px] text-center md:text-left text-xs leading-[18px] text-[#53625A]">
            NutriBalance adalah alat bantu gaya hidup dan edukasi nutrisi, bukan pengganti
            diagnosis medis, konsultasi klinis, atau layanan psikologis profesional.
          </p>
        </div>
      </footer>
    </div>
  );
}
