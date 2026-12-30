"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
      const msg = err.message || "Invalid credentials.";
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
      setError(err.message || "Signup request failed.");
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
      setError(err.message || "Invalid or expired OTP.");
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
      setError(err.message || "Please wait before resending OTP.");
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
      setError(err.message || "Request failed.");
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
      setError(err.message || "Password reset failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f8fafc] flex flex-col">
      <header className="border-b border-[#cbd5e1] bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Logo subtitle="Vendor portal" />
          <Link href="/" className="text-sm font-medium text-[#0f2942] underline">
            Home
          </Link>
        </div>
      </header>

      <main id="main-content" className="flex-1 flex items-start justify-center px-4 py-10">
        <div className="panel w-full max-w-lg p-6 space-y-5">
          <div className="space-y-1 border-b border-[#e2e8f0] pb-3">
            <h1 className="text-xl font-semibold text-[#0f172a]">
              {mode === "login" && "Vendor sign in"}
              {mode === "signup" && "Register vendor account"}
              {mode === "verify_otp" && "Verify email OTP"}
              {mode === "forgot" && "Forgot password"}
              {mode === "reset" && "Reset password"}
            </h1>
            <p className="text-xs text-[#475569]">
              Separate portal for suppliers. Government officer accounts cannot sign in here.
            </p>
          </div>

          {(mode === "login" || mode === "signup") && (
            <div className="flex border-b border-[#cbd5e1]" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                onClick={() => { setMode("login"); setError(""); setInfo(""); }}
                className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px cursor-pointer ${
                  mode === "login"
                    ? "border-[#0f2942] text-[#0f2942]"
                    : "border-transparent text-[#475569] hover:text-[#0f172a]"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                onClick={() => { setMode("signup"); setError(""); setInfo(""); }}
                className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px cursor-pointer ${
                  mode === "signup"
                    ? "border-[#0f2942] text-[#0f2942]"
                    : "border-transparent text-[#475569] hover:text-[#0f172a]"
                }`}
              >
                Register with email OTP
              </button>
            </div>
          )}

          {error && <div className="banner-error text-sm" role="alert">{error}</div>}
          {info && <div className="banner-pass text-sm" role="status">{info}</div>}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="v-email" className="field-label">Email address</label>
                <input
                  id="v-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="v-password" className="field-label">Password</label>
                <input
                  id="v-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="field-input"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => { setMode("forgot"); setError(""); setInfo(""); }}
                  className="text-xs font-semibold text-[#0f2942] underline cursor-pointer"
                >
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
              <button
                type="submit"
                disabled={loading || (needRecaptcha && Boolean(RECAPTCHA_SITE_KEY) && !recaptchaToken)}
                className="btn-primary w-full"
              >
                {loading ? "Signing in..." : "Sign in"}
              </button>
            </form>
          )}

          {mode === "signup" && (
            <form onSubmit={handleRequestOTP} className="space-y-3">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="r-name" className="field-label">Full name</label>
                  <input id="r-name" required value={reg.full_name} onChange={(e) => setReg({ ...reg, full_name: e.target.value })} className="field-input" />
                </div>
                <div>
                  <label htmlFor="r-company" className="field-label">Company name</label>
                  <input id="r-company" required value={reg.company_name} onChange={(e) => setReg({ ...reg, company_name: e.target.value })} className="field-input" />
                </div>
                <div>
                  <label htmlFor="r-email" className="field-label">Work email</label>
                  <input id="r-email" type="email" required value={reg.email} onChange={(e) => setReg({ ...reg, email: e.target.value })} className="field-input" />
                </div>
                <div>
                  <label htmlFor="r-password" className="field-label">Password (min 8 characters)</label>
                  <input id="r-password" type="password" required minLength={8} value={reg.password} onChange={(e) => setReg({ ...reg, password: e.target.value })} className="field-input" />
                </div>
                <div>
                  <label htmlFor="r-gstin" className="field-label">GSTIN (optional)</label>
                  <input id="r-gstin" value={reg.gstin} onChange={(e) => setReg({ ...reg, gstin: e.target.value })} className="field-input font-mono" />
                </div>
                <div>
                  <label htmlFor="r-phone" className="field-label">Phone (optional)</label>
                  <input id="r-phone" value={reg.phone_number} onChange={(e) => setReg({ ...reg, phone_number: e.target.value })} className="field-input" />
                </div>
                <div>
                  <label htmlFor="r-city" className="field-label">City</label>
                  <input id="r-city" value={reg.city} onChange={(e) => setReg({ ...reg, city: e.target.value })} className="field-input" />
                </div>
                <div>
                  <label htmlFor="r-cat" className="field-label">Category</label>
                  <input id="r-cat" value={reg.category} onChange={(e) => setReg({ ...reg, category: e.target.value })} className="field-input" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-[#334155] pt-1">
                <input
                  type="checkbox"
                  checked={reg.is_msme}
                  onChange={(e) => setReg({ ...reg, is_msme: e.target.checked })}
                />
                Registered MSME / Udyam enterprise
              </label>
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? "Sending OTP..." : "Send verification OTP"}
              </button>
            </form>
          )}

          {mode === "verify_otp" && (
            <form onSubmit={handleVerifyOTP} className="space-y-4">
              <p className="text-sm text-[#334155]">
                Enter the 6-digit verification code sent to <strong>{email}</strong>.
              </p>
              <div>
                <label htmlFor="v-otp" className="field-label">6-digit OTP</label>
                <input
                  id="v-otp"
                  required
                  maxLength={6}
                  minLength={6}
                  inputMode="numeric"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="field-input font-mono text-center text-base tracking-widest"
                />
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? "Verifying..." : "Verify OTP and activate account"}
              </button>
              <div className="flex justify-between text-xs">
                <button type="button" onClick={handleResendOTP} className="font-semibold text-[#0f2942] underline cursor-pointer">
                  Resend OTP
                </button>
                <button type="button" onClick={() => setMode("login")} className="text-[#475569] underline cursor-pointer">
                  Back to sign in
                </button>
              </div>
            </form>
          )}

          {mode === "forgot" && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <label htmlFor="f-email" className="field-label">Registered email address</label>
                <input id="f-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field-input" />
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? "Sending..." : "Send reset code"}
              </button>
              <button type="button" onClick={() => setMode("login")} className="text-xs text-[#475569] underline cursor-pointer">
                Back to sign in
              </button>
            </form>
          )}

          {mode === "reset" && (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <label htmlFor="rs-code" className="field-label">Reset code</label>
                <input id="rs-code" required value={resetCode} onChange={(e) => setResetCode(e.target.value)} className="field-input font-mono" />
              </div>
              <div>
                <label htmlFor="rs-pw" className="field-label">New password (min 8 characters)</label>
                <input id="rs-pw" type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="field-input" />
              </div>
              <button type="submit" disabled={loading} className="btn-primary w-full">
                {loading ? "Updating..." : "Update password"}
              </button>
              <button type="button" onClick={() => setMode("login")} className="text-xs text-[#475569] underline cursor-pointer">
                Back to sign in
              </button>
            </form>
          )}

          <div className="pt-3 border-t border-[#e2e8f0] text-xs text-[#475569]">
            Evaluation officer?{" "}
            <Link href="/govt/login" className="font-semibold text-[#0f2942] underline">
              Go to officer sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
