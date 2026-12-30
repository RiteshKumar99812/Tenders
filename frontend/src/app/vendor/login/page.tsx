"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, ShieldCheck, AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/Logo";
import { RecaptchaWidget } from "@/components/RecaptchaWidget";
import { apiFetch } from "@/lib/api";
import { saveSession } from "@/lib/auth";

const RECAPTCHA_SITE_KEY = process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || "";

type Mode = "login" | "signup" | "verify_otp" | "forgot" | "reset";

export default function VendorLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  // No prefilled demo credentials!
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recaptchaToken, setRecaptchaToken] = useState<string | null>(null);
  const [needRecaptcha, setNeedRecaptcha] = useState(false);
  const [recaptchaReset, setRecaptchaReset] = useState(0);
  const [otpCode, setOtpCode] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [reg, setReg] = useState({
    full_name: "",
    company_name: "",
    email: "",
    password: "",
    phone_number: "",
    category: "Construction Materials",
    gstin: "",
    city: "",
    state: "",
    is_msme: false,
  });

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
          portal: "VENDOR",
          recaptcha_token: recaptchaToken || undefined,
        }),
      });
      saveSession(data);
      router.push("/vendor/dashboard");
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

  async function handleRequestOTP(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const res = await apiFetch("/auth/signup/request-otp", {
        method: "POST",
        body: JSON.stringify(reg),
      });
      setEmail(reg.email);
      setInfo(res.message);
      setMode("verify_otp");
    } catch (err: any) {
      setError(err.message || "Signup request failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOTP(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/signup/verify-otp", {
        method: "POST",
        body: JSON.stringify({ email, otp_code: otpCode }),
      });
      saveSession(data);
      router.push("/vendor/dashboard");
    } catch (err: any) {
      setError(err.message || "Invalid or expired OTP");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOTP() {
    setError("");
    setInfo("");
    try {
      const res = await apiFetch("/auth/signup/resend-otp", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      setInfo(res.message);
    } catch (err: any) {
      setError(err.message || "Wait before resending OTP");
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
        <Logo subtitle="Vendor Portal" />
        <Link href="/" className="text-xs font-semibold text-stone-600 hover:text-[#1F2421] inline-flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
        </Link>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="grid md:grid-cols-12 max-w-4xl w-full card-elevated overflow-hidden">
          <div className="md:col-span-5 bg-[#232624] text-white p-8 flex flex-col justify-between">
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#E85527] flex items-center justify-center mb-5">
                <Building2 className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-extrabold leading-tight">Vendor Portal</h1>
              <p className="text-sm text-stone-300 mt-3 leading-relaxed">
                Email OTP verified onboarding, protected Document Vault, expiry alerts,
                official GeM/CPPP apply links, and failure-linked improvement coaching.
              </p>
              <div className="mt-6 space-y-2 text-xs text-stone-300">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F17A53]" />
                  OTP via Python <code>secrets</code> + attempt caps
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F17A53]" />
                  Revocable device sessions + new-device alerts
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F17A53]" />
                  Strict vendor-only role isolation
                </div>
              </div>
            </div>
          </div>

          <div className="md:col-span-7 p-8">
            {(mode === "login" || mode === "signup") && (
              <div className="flex gap-2 p-1 bg-stone-100 rounded-xl mb-6">
                <button
                  type="button"
                  onClick={() => { setMode("login"); setError(""); setInfo(""); }}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold ${mode === "login" ? "bg-white text-[#1F2421] shadow-xs" : "text-stone-500"}`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => { setMode("signup"); setError(""); setInfo(""); }}
                  className={`flex-1 py-2 rounded-lg text-sm font-semibold ${mode === "signup" ? "bg-white text-[#1F2421] shadow-xs" : "text-stone-500"}`}
                >
                  Register (Email OTP)
                </button>
              </div>
            )}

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
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Vendor Email</label>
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
                <button type="submit" disabled={loading || (needRecaptcha && Boolean(RECAPTCHA_SITE_KEY) && !recaptchaToken)} className="btn-ember w-full py-2.5 text-sm">
                  {loading ? "Signing in..." : "Sign In to Vendor Portal"}
                </button>
              </form>
            )}

            {mode === "signup" && (
              <form onSubmit={handleRequestOTP} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <input required placeholder="Full Name" value={reg.full_name} onChange={(e) => setReg({ ...reg, full_name: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
                  <input required placeholder="Company Name" value={reg.company_name} onChange={(e) => setReg({ ...reg, company_name: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
                  <input type="email" required placeholder="Work Email" value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
                  <input type="password" required minLength={8} placeholder="Password (min 8 chars)" value={reg.password} onChange={(e) => setReg({ ...reg, password: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
                  <input placeholder="GSTIN (optional)" value={reg.gstin} onChange={(e) => setReg({ ...reg, gstin: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
                  <input placeholder="Phone" value={reg.phone_number} onChange={(e) => setReg({ ...reg, phone_number: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
                  <input placeholder="City" value={reg.city} onChange={(e) => setReg({ ...reg, city: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
                  <input placeholder="Category" value={reg.category} onChange={(e) => setReg({ ...reg, category: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
                </div>
                <label className="flex items-center gap-2 text-xs text-stone-600">
                  <input type="checkbox" checked={reg.is_msme} onChange={(e) => setReg({ ...reg, is_msme: e.target.checked })} />
                  Registered MSME / Udyam enterprise
                </label>
                <button type="submit" disabled={loading} className="btn-ember w-full py-2.5 text-sm">
                  {loading ? "Sending OTP..." : "Send Verification OTP"}
                </button>
              </form>
            )}

            {mode === "verify_otp" && (
              <form onSubmit={handleVerifyOTP} className="space-y-4">
                <h2 className="text-lg font-extrabold text-[#1F2421]">Verify Your Email</h2>
                <p className="text-xs text-stone-500">Enter the 6-digit OTP sent to <strong>{email}</strong>.</p>
                <input required maxLength={6} minLength={6} placeholder="6-digit OTP" value={otpCode} onChange={(e) => setOtpCode(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-center text-lg font-mono tracking-widest" />
                <button type="submit" disabled={loading} className="btn-ember w-full py-2.5 text-sm">
                  {loading ? "Verifying..." : "Verify OTP & Activate Account"}
                </button>
                <div className="flex justify-between text-xs">
                  <button type="button" onClick={handleResendOTP} className="text-[#E85527] font-semibold hover:underline">Resend OTP</button>
                  <button type="button" onClick={() => setMode("login")} className="text-stone-500 hover:underline">Back to Sign In</button>
                </div>
              </form>
            )}

            {mode === "forgot" && (
              <form onSubmit={handleForgot} className="space-y-4">
                <h2 className="text-lg font-extrabold text-[#1F2421]">Forgot Password</h2>
                <input type="email" required placeholder="Registered Email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
                <button type="submit" disabled={loading} className="btn-ember w-full py-2.5 text-sm">
                  {loading ? "Sending..." : "Send Reset Code"}
                </button>
                <button type="button" onClick={() => setMode("login")} className="text-xs text-stone-500 hover:underline">Back to Sign In</button>
              </form>
            )}

            {mode === "reset" && (
              <form onSubmit={handleReset} className="space-y-4">
                <h2 className="text-lg font-extrabold text-[#1F2421]">Reset Password</h2>
                <input required placeholder="Reset Code" value={resetCode} onChange={(e) => setResetCode(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm font-mono" />
                <input type="password" required minLength={8} placeholder="New Password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm" />
                <button type="submit" disabled={loading} className="btn-ember w-full py-2.5 text-sm">
                  {loading ? "Updating..." : "Update Password"}
                </button>
                <button type="button" onClick={() => setMode("login")} className="text-xs text-stone-500 hover:underline">Back to Sign In</button>
              </form>
            )}

            <div className="mt-6 text-center text-xs text-stone-500">
              Government officer?{" "}
              <Link href="/govt/login" className="font-semibold text-[#E85527] hover:underline">
                Go to Government Portal
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
