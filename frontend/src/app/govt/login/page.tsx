"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Landmark, ShieldCheck, AlertCircle, ArrowLeft } from "lucide-react";
import { Logo } from "@/components/Logo";
import { apiFetch } from "@/lib/api";
import { saveSession } from "@/lib/auth";

export default function GovtLoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [email, setEmail] = useState("officer@pwd.gov.in");
  const [password, setPassword] = useState("govt123");

  const [reg, setReg] = useState({
    full_name: "",
    email: "",
    password: "",
    phone_number: "",
    department: "Central Public Works Department (CPWD)",
    officer_id: "",
  });

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch("/auth/portal-login", {
        method: "POST",
        body: JSON.stringify({ email, password, portal: "GOVT_OFFICER" }),
      });
      saveSession(data);
      router.push("/govt/dashboard");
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
      const data = await apiFetch("/auth/register/govt", {
        method: "POST",
        body: JSON.stringify(reg),
      });
      saveSession(data);
      router.push("/govt/dashboard");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen deck-grid flex flex-col">
      <div className="max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between">
        <Logo subtitle="Government Evaluation Portal" />
        <Link
          href="/"
          className="text-xs font-semibold text-stone-600 hover:text-[#1F2421] inline-flex items-center gap-1"
        >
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
              <h1 className="text-2xl font-extrabold leading-tight">
                Government Officer Command Portal
              </h1>
              <p className="text-sm text-stone-300 mt-3 leading-relaxed">
                Extract compliance checklists from NIT documents, run 3 parallel
                verification agents, inspect proof screenshots, and approve
                ranked L1 / QCBS recommendations.
              </p>
              <div className="mt-6 space-y-2 text-xs text-stone-300">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F17A53]" />
                  Strict OAuth2 + HS256 JWT role enforcement
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#F17A53]" />
                  All decisions logged in immutable audit trail
                </div>
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-white/10 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400">
                Demo Evaluation Officer
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setEmail("officer@pwd.gov.in");
                  setPassword("govt123");
                }}
                className="w-full text-left px-3 py-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs transition-colors"
              >
                <div className="font-semibold text-white">
                  Rajeshwar Nair, IAS (CPWD)
                </div>
                <div className="text-stone-400">
                  officer@pwd.gov.in / govt123
                </div>
              </button>
            </div>
          </div>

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
                Officer Sign In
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
                Register Officer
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
                    Official Government Email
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
                  className="btn-charcoal w-full py-2.5 text-sm mt-2"
                >
                  {loading ? "Authenticating..." : "Enter Evaluation Command"}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <input
                  required
                  placeholder="Officer Full Name"
                  value={reg.full_name}
                  onChange={(e) =>
                    setReg({ ...reg, full_name: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
                <input
                  required
                  placeholder="Department / Ministry"
                  value={reg.department}
                  onChange={(e) =>
                    setReg({ ...reg, department: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    required
                    placeholder="Officer ID (e.g. CPWD-901)"
                    value={reg.officer_id}
                    onChange={(e) =>
                      setReg({ ...reg, officer_id: e.target.value })
                    }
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
                    type="email"
                    required
                    placeholder="Official Email"
                    value={reg.email}
                    onChange={(e) => setReg({ ...reg, email: e.target.value })}
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Password"
                    value={reg.password}
                    onChange={(e) =>
                      setReg({ ...reg, password: e.target.value })
                    }
                    className="px-3 py-2 rounded-lg border border-stone-300 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-charcoal w-full py-2.5 text-sm"
                >
                  {loading ? "Registering..." : "Create Officer Account"}
                </button>
              </form>
            )}

            <div className="mt-6 text-center text-xs text-stone-500">
              Looking to bid on government tenders?{" "}
              <Link
                href="/vendor/login"
                className="font-semibold text-[#E85527] hover:underline"
              >
                Go to Vendor Portal
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
