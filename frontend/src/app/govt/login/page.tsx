"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Landmark, ShieldCheck, AlertCircle, ArrowLeft, CheckCircle2, Lock } from "lucide-react";
import { Logo } from "@/components/Logo";
import { RecaptchaWidget } from "@/components/RecaptchaWidget";
import { apiFetch } from "@/lib/api";
import { saveSession } from "@/lib/auth";

const RECAPTCHA_SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || "";

export default function GovtLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "forgot" | "reset">("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  // No prefilled demo credentials & NO public officer signup!
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const [needRecaptcha, setNeedRecaptcha] = useState(false);
  const [recaptchaReset, setRecaptchaReset] = useState(0);
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/portal-login", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          portal: "GOVT_OFFICER",
          recaptcha_token: recaptchaToken || undefined,
        }),
      });
      saveSession(data);
      router.push("/govt/dashboard");
    } catch (err: any) {
      const msg = err.message || "Invalid credentials";
      if (msg.toLowerCase().includes("recaptcha")) {
        setNeedRecaptcha(true);
        setRecaptchaReset((n) => n + 1);
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const res = await apiFetch("/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setInfo(res.message);
      setMode("reset");
    } catch (err: any) {
      setError(err.message || "Request failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const res = await apiFetch("/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ email, reset_code: resetCode, new_password: newPassword }),
      });
      setInfo(res.message);
      setMode("login");
      setPassword("");
    } catch (err: any) {
      setError(err.message || "Reset failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen deck-grid flex flex-col">
      <div className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between">
        <Logo subtitle="Government Evaluation Portal" />
        <Link href="/" className="text-xs font-semibold text-stone-600 hover:text-[#1F2421] inline-flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
        </Link>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="grid md:grid-cols-12 max-w-4xl w-full card-elevated overflow-hidden">
          <div className="md:col-span-5 bg-[#1B1E1C] text-white p-8 flex flex-col justify-between">
            <div>
              <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center mb-5 text-[#F17A53]">
                <Landmark className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-extrabold leading-tight">Government Evaluation Portal</h1>
              <p className="text-sm text-stone-300 mt-3 leading-relaxed">
                Authorized officers only. Public officer registration is disabled;
                accounts are provisioned via CLI script or existing officer invite.
              </p>
              <div className="mt-6 space-y-2 text-xs text-stone-300">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F17A53]" />
                  Strict HS256 JWT + revocable sessions
                </div>
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#F17A53]" />
                  All overrides require reason + proof file
                </div>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 p-8">
            <h2 className="text-xl font-extrabold text-[#1F2421] mb-4">
              {mode === "login" ? "Officer Sign In" : mode === "forgot" ? "Forgot Password" : "Reset Password"}
            </h2>

            {error && (
              <div className="mb-4 flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                <AlertCircle className="w-4 h-4 shrink-0" /> {error}
              </div>
            )}
            {info && (
              <div className="mb-4 flex items-center gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" /> {info}
              </div>
            )}

            {mode === "login" && (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Official Email</label>
                  <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Password</label>
                  <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
                </div>
                <div className="flex justify-end">
                  <button type="button" onClick={() => { setMode("forgot"); setError(""); setInfo(""); }} className="text-xs font-semibold text-[#E85527] hover:underline">
                    Forgot password?
                  </button>
                </div>
                {needRecaptcha && (
                  <RecaptchaWidget
                    siteKey={RECAPTCHA_SITE_KEY}
                    onChange={setRecaptchaToken}
                    resetSignal={recaptchaReset}
                  />
                )}
                <button type="submit" disabled={loading || (needRecaptcha && Boolean(RECAPTCHA_SITE_KEY) && !recaptchaToken)} className="btn-charcoal w-full py-2.5 text-sm">
                  {loading ? "Authenticating..." : "Enter Evaluation Command"}
                </button>
              </form>
            )}

            {mode === "forgot" && (
              <form onSubmit={handleForgot} className="space-y-4">
                <input type="email" required placeholder="Official Email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
                <button type="submit" disabled={loading} className="btn-charcoal w-full py-2.5 text-sm">Send Reset Code</button>
                <button type="button" onClick={() => setMode("login")} className="text-xs text-stone-500 hover:underline">Back to Sign In</button>
              </form>
            )}

            {mode === "reset" && (
              <form onSubmit={handleReset} className="space-y-4">
                <input required placeholder="Reset Code" value={resetCode} onChange={(e) => setResetCode(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm font-mono" />
                <input type="password" required minLength={8} placeholder="New Password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
                <button type="submit" disabled={loading} className="btn-charcoal w-full py-2.5 text-sm">Update Password</button>
                <button type="button" onClick={() => setMode("login")} className="text-xs text-stone-500 hover:underline">Back to Sign In</button>
              </form>
            )}

            <div className="mt-6 text-center text-xs text-stone-500">
              Vendor looking to discover tenders?{" "}
              <Link href="/vendor/login" className="font-semibold text-[#E85527] hover:underline">
                Go to Vendor Portal
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
