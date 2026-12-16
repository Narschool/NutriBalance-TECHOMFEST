"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Leaf, Lock, Mail, Sparkles } from "lucide-react";
import { authApi, ApiClientError } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const session = await authApi.login(email, password);
      router.push(session.onboarding_completed ? "/dashboard" : "/onboarding");
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Gagal masuk. Periksa kembali email dan kata sandi.");
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleDemo() {
    setError(null);
    setLoading(true);
    try {
      await authApi.demoLogin();
      router.push("/dashboard");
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
          <h1 className="font-display text-2xl font-bold text-[#26372F]">Masuk ke Akunmu</h1>
          <p className="mt-1 text-sm text-[#53625A]">
            Lanjutkan pelacakan AKG 2019, jurnal makanan, dan ruang tenangmu.
          </p>

          {error && (
            <div className="mt-4 rounded-2xl bg-[#FFEDEA] px-4 py-3 text-xs font-medium text-[#690005]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 10 karakter"
                  className="w-full rounded-2xl border border-[#D7E6DC] bg-[#F8FAF7] py-2.5 pl-10 pr-4 text-sm text-[#26372F] focus:border-[#365B48] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-[#365B48] py-3 text-sm font-semibold text-white hover:bg-[#2C4B3B] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <span>{loading ? "Memproses..." : "Masuk"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#D7E6DC]" />
            <span className="text-xs text-[#53625A]">atau</span>
            <div className="h-px flex-1 bg-[#D7E6DC]" />
          </div>

          <button
            type="button"
            onClick={handleDemo}
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-[#E5F0E6] border border-[#D7E6DC] py-3 text-sm font-semibold text-[#26372F] hover:bg-[#d7e8d9] transition-colors cursor-pointer"
          >
            <Sparkles className="h-4 w-4 text-[#365B48]" />
            <span>Coba Demo Dasbor (Alex)</span>
          </button>

          <p className="mt-6 text-center text-xs text-[#53625A]">
            Belum punya akun?{" "}
            <Link href="/register" className="font-semibold text-[#365B48] hover:underline">
              Daftar Sekarang
            </Link>
          </p>
        </div>
      </div>

      <p className="mt-8 text-center text-xs text-[#53625A]">
        Sesi disimpan aman melalui cookie HttpOnly — bebas penyimpanan token di localStorage.
      </p>
    </div>
  );
}
