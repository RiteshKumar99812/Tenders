"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
          <Logo subtitle="Evaluation portal" />
          <Link href="/" className="text-sm font-medium text-[#0f2942] underline">
            Home
          </Link>
        </div>
      </header>

      <main id="main-content" className="flex-1 flex items-start justify-center px-4 py-10">
        <div className="panel w-full max-w-md p-6 space-y-5">
          <div className="space-y-1 border-b border-[#e2e8f0] pb-3">
            <h1 className="text-xl font-semibold text-[#0f172a]">
              {mode === "login" && "Officer sign in"}
              {mode === "forgot" && "Forgot password"}
              {mode === "reset" && "Reset password"}
            </h1>
            <p className="text-xs text-[#475569]">
              Authorised evaluation officers only. Public officer registration is disabled.
            </p>
          </div>

          {error && <div className="banner-error text-sm" role="alert">{error}</div>}
          {info && <div className="banner-pass text-sm" role="status">{info}</div>}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="g-email" className="field-label">Official email address</label>
                <input
                  id="g-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field-input"
                />
              </div>
              <div>
                <label htmlFor="g-password" className="field-label">Password</label>
                <input
                  id="g-password"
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

          {mode === "forgot" && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <label htmlFor="gf-email" className="field-label">Official email address</label>
                <input id="gf-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field-input" />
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
                <label htmlFor="gr-code" className="field-label">Reset code</label>
                <input id="gr-code" required value={resetCode} onChange={(e) => setResetCode(e.target.value)} className="field-input font-mono" />
              </div>
              <div>
                <label htmlFor="gr-pw" className="field-label">New password (min 8 characters)</label>
                <input id="gr-pw" type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="field-input" />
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
            Supplier or vendor?{" "}
            <Link href="/vendor/login" className="font-semibold text-[#0f2942] underline">
              Go to vendor sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
