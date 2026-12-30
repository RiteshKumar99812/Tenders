"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, ShieldCheck, AlertCircle, ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Logo";
import { apiFetch } from "@/lib/api";
import { saveSession } from "@/lib/auth";

export default function VendorLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Login fields
  const [email, setEmail] = useState("apex@apexinfra.in");
  const [password, setPassword] = useState("vendor123");

  // Register fields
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
    is_msme: true,
    years_in_business: 3,
    annual_turnover_lakhs: 80,
  });

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/portal-login", {
        method: "POST",
        body: JSON.stringify({ email, password, portal: "VENDOR" }),
      });
      saveSession(data);
      router.push("/vendor/dashboard");
    } catch (err: any) {
      setError(err.message || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/register/vendor", {
        method: "POST",
        body: JSON.stringify(reg),
      });
      saveSession(data);
      router.push("/vendor/dashboard");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen deck-grid flex flex-col">
      <div className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between">
        <Logo subtitle="Vendor Portal" />
        <Link
          href="/"
          className="text-xs font-semibold text-stone-600 hover:text-[#1F2421] inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Home
        </Link>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="grid md:grid-cols-12 max-w-4xl w-full card-elevated overflow-hidden">
          {/* Left info panel */}
          <div className="md:col-span-5 bg-[#232624] text-white p-8 flex flex-col justify-between">
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#E85527] flex items-center justify-center mb-5">
                <Building2 className="w-5 h-5" />
              </div>
              <h1 className="text-2xl font-extrabold leading-tight">
                Vendor Portal & Verified Profile
              </h1>
              <p className="text-sm text-stone-300 mt-3 leading-relaxed">
                Upload compliance documents once, get live expiry reminders,
                discover official GeM/CPPP tenders, and learn exactly how to win
                more bids.
              </p>
              <div className="mt-6 space-y-2 text-xs text-stone-300">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F17A53]" />
                  Role-isolated JWT Bearer Auth (bcrypt hashed)
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F17A53]" />
                  Govt officer accounts cannot sign in here
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-white/10 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Demo Vendor Accounts
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setEmail("apex@apexinfra.in");
                  setPassword("vendor123");
                }}
                className="w-full text-left px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs transition-colors"
              >
                <div className="font-semibold text-white">
                  Apex Cement (Expired BIS + Alerts)
                </div>
                <div className="text-stone-400">apex@apexinfra.in / vendor123</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setEmail("shree@bharatbuild.in");
                  setPassword("vendor123");
                }}
                className="w-full text-left px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs transition-colors"
              >
                <div className="font-semibold text-white">
                  BharatBuild (Qualified L1 Winner)
                </div>
                <div className="text-stone-400">
                  shree@bharatbuild.in / vendor123
                </div>
              </button>
            </div>
          </div>

          {/* Right auth form */}
          <div className="md:col-span-7 p-8">
            <div className="flex gap-2 p-1 bg-stone-100 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError("");
                }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  mode === "login"
                    ? "bg-white text-[#1F2421] shadow-xs"
                    : "text-stone-500"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError("");
                }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition-colors ${
                  mode === "register"
                    ? "bg-white text-[#1F2421] shadow-xs"
                    : "text-stone-500"
                }`}
              >
                Register Company
              </button>
            </div>

            {error && (
              <div className="mb-4 flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            {mode === "login" ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Vendor Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#E85527]/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:outline-none focus:ring-2 focus:ring-[#E85527]/40"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-ember w-full py-2.5 text-sm mt-2"
                >
                  {loading ? "Signing in..." : "Sign In to Vendor Portal"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Authorized Person Name"
                    value={reg.full_name}
                    onChange={(e) =>
                      setReg({ ...reg, full_name: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                  <input
                    required
                    placeholder="Company Legal Name"
                    value={reg.company_name}
                    onChange={(e) =>
                      setReg({ ...reg, company_name: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Work Email"
                    value={reg.email}
                    onChange={(e) => setReg({ ...reg, email: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password (min 6 chars)"
                    value={reg.password}
                    onChange={(e) =>
                      setReg({ ...reg, password: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                  <input
                    placeholder="GSTIN (15 chars)"
                    value={reg.gstin}
                    onChange={(e) => setReg({ ...reg, gstin: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                  <input
                    placeholder="Phone"
                    value={reg.phone_number}
                    onChange={(e) =>
                      setReg({ ...reg, phone_number: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                  <input
                    placeholder="City"
                    value={reg.city}
                    onChange={(e) => setReg({ ...reg, city: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                  <input
                    placeholder="Category"
                    value={reg.category}
                    onChange={(e) =>
                      setReg({ ...reg, category: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-stone-600">
                  <input
                    type="checkbox"
                    checked={reg.is_msme}
                    onChange={(e) =>
                      setReg({ ...reg, is_msme: e.target.checked })
                    }
                  />
                  Registered MSME / Udyam enterprise
                </label>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-ember w-full py-2.5 text-sm"
                >
                  {loading ? "Creating account..." : "Create Vendor Account"}
                </button>
              </form>
            )}

            <div className="mt-6 text-center text-xs text-stone-500">
              Are you a government evaluation officer?{" "}
              <Link
                href="/govt/login"
                className="font-semibold text-[#E85527] hover:underline"
              >
                Go to Government Portal
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
