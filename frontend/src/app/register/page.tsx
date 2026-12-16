"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Leaf, Lock, Mail, User } from "lucide-react";
import { authApi, ApiClientError } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) {
      setError("Persetujuan kebijakan privasi (UU PDP) wajib dicentang.");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await authApi.register({
        email: email.trim(),
        password,
        full_name: fullName.trim() || undefined,
        privacy_consent_accepted: consent,
      });
      router.push("/onboarding");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Pendaftaran gagal. Pastikan kata sandi memiliki huruf besar, kecil, dan angka.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAF7] flex flex-col justify-between px-4 py-8">
      <div className="mx-auto w-full max-w-md">
        <Link href="/" className="mb-8 inline-flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#365B48] text-white">
            <Leaf className="h-5 w-5" />
          </div>
          <span className="font-display text-lg font-semibold text-[#26372F]">NutriBalance</span>
        </Link>

        <div className="rounded-3xl bg-white border border-[#D7E6DC] p-6 md:p-8 shadow-xs">
          <h1 className="font-display text-2xl font-bold text-[#26372F]">
            Mulai Perjalanan Sehatmu
          </h1>
          <p className="mt-1 text-sm text-[#53625A]">
            Buat akun NutriBalance untuk profil AKG 2019 dan menu lokal hemat biaya.
          </p>

          {error && (
            <div className="mt-4 rounded-2xl bg-[#FFEDEA] px-4 py-3 text-xs font-medium text-[#690005]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#26372F]">
                Nama Panggilan
              </label>
              <div className="relative">
                <User className="absolute left-3.5 top-3 h-4 w-4 text-[#53625A]" />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Misal: Alex"
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] py-2.5 pl-10 pr-4 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#26372F]">Email</label>
              <div className="relative">
                <Mail className="absolute left-3.5 top-3 h-4 w-4 text-[#53625A]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@kampus.ac.id"
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] py-2.5 pl-10 pr-4 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#26372F]">
                Kata Sandi
              </label>
              <div className="relative">
                <Lock className="absolute left-3.5 top-3 h-4 w-4 text-[#53625A]" />
                <input
                  type="password"
                  required
                  minLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 10 karakter (huruf besar, kecil, angka)"
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] py-2.5 pl-10 pr-4 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-2xl bg-[#F8FAF7] border border-[#D7E6DC] p-3 text-xs text-[#53625A] cursor-pointer">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 accent-[#365B48]"
              />
              <span>
                Saya menyetujui pemrosesan data profil nutrisi dan jurnal pribadi sesuai prinsip
                perlindungan data pribadi (UU No. 27 Tahun 2022).
              </span>
            </label>

            <button
              type="submit"
              disabled={loading}
              className="mt-1 flex w-full items-center justify-center gap-2 rounded-full bg-[#365B48] py-3 text-sm font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span>{loading ? "Membuat Akun..." : "Daftar & Lengkapi Profil"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#53625A]">
            Sudah punya akun?{" "}
            <Link href="/login" className="font-semibold text-[#365B48] hover:underline">
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>

      <p className="mt-8 text-center text-xs text-[#53625A]">
        NutriBalance menjaga privasi foto makanan &amp; catatan suasana hatimu secara terpisah.
      </p>
    </div>
  );
}
