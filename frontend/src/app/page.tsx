"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileSearch,
  Globe,
  Landmark,
  Lock,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { apiFetch } from "@/lib/api";

export default function LandingPage() {
  const [stats, setStats] = useState({
    tenders_active: 4,
    vendors_registered: 5,
    bids_verified: 4,
    evidence_proofs: 17,
    flagged_risks: 1,
  });

  useEffect(() => {
    apiFetch("/api/analytics/public-stats")
      .then((d) => setStats(d))
      .catch(() => {});
  }, []);

  const pipeline = [
    {
      step: "01",
      title: "EXTRACT",
      desc: "Multi-model AI turns any NIT document into a structured compliance checklist & rulebook.",
      icon: FileSearch,
    },
    {
      step: "02",
      title: "VERIFY",
      desc: "3 parallel web agents check BIS licences, GSTIN/MCA status, pricing & collusion signals.",
      icon: Globe,
    },
    {
      step: "03",
      title: "COMPLY",
      desc: "Deterministic Python rules engine — not the LLM — marks every clause pass or fail.",
      icon: Scale,
    },
    {
      step: "04",
      title: "RECOMMEND",
      desc: "Ranked L1 / QCBS report with screenshot proofs attached. The human officer approves.",
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="min-h-screen deck-grid flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 bg-[#F4F4F1]/90 backdrop-blur-md border-b border-stone-200/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Logo subtitle="Verified Procurement" />
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600">
            <a href="#pipeline" className="hover:text-[#1F2421]">
              How it works
            </a>
            <a href="#portals" className="hover:text-[#1F2421]">
              Portals
            </a>
            <a href="#example" className="hover:text-[#1F2421]">
              Live Case Study
            </a>
          </nav>
          <div className="flex items-center gap-2.5">
            <Link
              href="/vendor/login"
              className="px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-stone-300 bg-white text-[#1F2421] hover:bg-stone-50"
            >
              Vendor Login
            </Link>
            <Link
              href="/govt/login"
              className="btn-charcoal px-3.5 py-2 text-xs sm:text-sm"
            >
              Govt Portal
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-6 pt-14 pb-16">
          <div className="grid lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-stone-200 text-xs font-semibold text-stone-700 shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#E85527]" />
                AI understands · Deterministic rules decide · Officers approve
              </div>
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#1F2421] leading-[1.06]">
                Tenders should be won on{" "}
                <span className="text-[#E85527]">proof</span>, not on what
                vendors claim.
              </h1>
              <p className="text-base sm:text-lg text-stone-600 max-w-2xl leading-relaxed">
                TenderLens connects vendors and government evaluation officers
                on one verified platform. Vendors maintain a live Document Vault
                with expiry alerts and career insights; officers evaluate bids
                with parallel verification agents, screenshot evidence, and
                explainable L1/QCBS rankings.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/vendor/login"
                  className="btn-ember px-5 py-3 text-sm inline-flex items-center gap-2"
                >
                  Enter Vendor Portal <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/govt/login"
                  className="btn-charcoal px-5 py-3 text-sm inline-flex items-center gap-2"
                >
                  Enter Government Portal <Landmark className="w-4 h-4" />
                </Link>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4">
                {[
                  { label: "Active Tenders", val: stats.tenders_active },
                  { label: "Verified Vendors", val: stats.vendors_registered },
                  { label: "Bids Evaluated", val: stats.bids_verified },
                  { label: "Audit Proofs Saved", val: stats.evidence_proofs },
                ].map((k) => (
                  <div
                    key={k.label}
                    className="bg-white/90 border border-stone-200 rounded-xl p-3.5"
                  >
                    <div className="text-2xl font-extrabold text-[#1F2421]">
                      {k.val}
                    </div>
                    <div className="text-xs text-stone-500 font-medium">
                      {k.label}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Charcoal Challenge Card matching PPT Slide 2 */}
            <div className="lg:col-span-5">
              <div className="bg-[#2B2E2C] text-white rounded-3xl p-7 shadow-xl border border-stone-700/60 space-y-5">
                <div className="text-xs font-bold uppercase tracking-[0.2em] text-[#F17A53]">
                  Why evaluation breaks today
                </div>
                <div className="text-2xl font-bold leading-snug">
                  Manual verification misses expired licences, price outliers,
                  and cartel overlaps.
                </div>
                <div className="space-y-3 pt-1">
                  {[
                    {
                      title: "BIS & GST checks are unverified",
                      sub: "Committees trust PDF text instead of live registry proof.",
                    },
                    {
                      title: "Weak rejection justifications",
                      sub: "Disqualified bids get challenged without audit artifacts.",
                    },
                    {
                      title: "₹20L Cr+ GeM procurement scale",
                      sub: "20–30% of spend faces irregularity risks (analyst est.).",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="flex items-start gap-3 bg-white/5 border border-white/10 rounded-xl p-3.5"
                    >
                      <CheckCircle2 className="w-5 h-5 text-[#E85527] shrink-0 mt-0.5" />
                      <div>
                        <div className="text-sm font-semibold">{item.title}</div>
                        <div className="text-xs text-stone-300 mt-0.5">
                          {item.sub}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-stone-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#E85527]" />
                    Role-isolated JWT / OAuth2 Auth
                  </span>
                  <span>PostgreSQL + FastAPI</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Stage Pipeline */}
        <section id="pipeline" className="max-w-7xl mx-auto px-6 py-12">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-[#E85527] mb-1">
                4-Stage Verification Pipeline
              </div>
              <h2 className="text-3xl font-extrabold text-[#1F2421]">
                From NIT upload to proof-backed award
              </h2>
            </div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-stone-600 bg-white border border-stone-200 rounded-full px-3.5 py-1.5">
              <Cpu className="w-3.5 h-3.5 text-[#E85527]" />
              Supports Gemini 3.8 Flash · Groq GPT-OSS-120B · Strict Local Fallback
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {pipeline.map((p) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.step}
                  className="card-elevated p-6 relative overflow-hidden"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#232624] text-white flex items-center justify-center mb-4">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="text-xs font-bold text-[#E85527] tracking-widest">
                    STEP {p.step}
                  </div>
                  <h3 className="text-lg font-extrabold text-[#1F2421] mt-0.5 mb-2">
                    {p.title}
                  </h3>
                  <p className="text-sm text-stone-600 leading-relaxed">
                    {p.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Dual Portals Entry */}
        <section id="portals" className="max-w-7xl mx-auto px-6 py-12">
          <div className="grid md:grid-cols-2 gap-6">
            {/* Vendor Portal Card */}
            <div className="card-elevated p-8 flex flex-col justify-between">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-orange-50 border border-orange-200 text-[#E85527] flex items-center justify-center mb-5">
                  <Building2 className="w-6 h-6" />
                </div>
                <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
                  Portal 01 · For Suppliers & MSEs
                </div>
                <h3 className="text-2xl font-extrabold text-[#1F2421] mt-1 mb-3">
                  Vendor Portal & Profile
                </h3>
                <ul className="space-y-2.5 text-sm text-stone-600 mb-6">
                  <li className="flex gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    Document Vault with AI verification & auto expiry alerts
                    (60d / 30d / expired)
                  </li>
                  <li className="flex gap-2">
                    <ExternalLink className="w-4 h-4 text-[#E85527] shrink-0 mt-0.5" />
                    Every tender includes the official GeM / CPPP apply link +
                    eligibility pre-check
                  </li>
                  <li className="flex gap-2">
                    <Sparkles className="w-4 h-4 text-[#E85527] shrink-0 mt-0.5" />
                    LinkedIn-style Vendor Profile with bid history, failed-rule
                    post-mortems & improvement roadmap
                  </li>
                </ul>
              </div>
              <Link
                href="/vendor/login"
                className="btn-ember w-full py-3 text-sm inline-flex items-center justify-center gap-2"
              >
                Sign in as Vendor <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Government Portal Card */}
            <div className="bg-[#232624] text-white rounded-2xl p-8 flex flex-col justify-between border border-stone-700 shadow-lg">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-[#E85527] text-white flex items-center justify-center mb-5">
                  <Landmark className="w-6 h-6" />
                </div>
                <div className="text-xs font-bold uppercase tracking-widest text-[#F17A53]">
                  Portal 02 · For Evaluation Officers
                </div>
                <h3 className="text-2xl font-extrabold mt-1 mb-3">
                  Government Evaluation Portal
                </h3>
                <ul className="space-y-2.5 text-sm text-stone-300 mb-6">
                  <li className="flex gap-2">
                    <FileSearch className="w-4 h-4 text-[#F17A53] shrink-0 mt-0.5" />
                    AI extracts NIT PDFs into editable compliance rules for
                    human confirmation
                  </li>
                  <li className="flex gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#F17A53] shrink-0 mt-0.5" />
                    3 parallel agents detect expired licences, price outliers &
                    shared-address cartels
                  </li>
                  <li className="flex gap-2">
                    <Scale className="w-4 h-4 text-[#F17A53] shrink-0 mt-0.5" />
                    Full explainability (reason for selection & rejection),
                    screenshot proofs & PDF audit export
                  </li>
                </ul>
              </div>
              <Link
                href="/govt/login"
                className="bg-white text-[#1F2421] hover:bg-stone-100 font-semibold rounded-[10px] w-full py-3 text-sm inline-flex items-center justify-center gap-2 transition-colors"
              >
                Sign in as Government Officer{" "}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>

        {/* Cement Bids Case Study Table (PPT Slide 3) */}
        <section id="example" className="max-w-7xl mx-auto px-6 py-12 pb-20">
          <div className="card-elevated p-7 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
                  Live Seeded Case Study · GEM/2026/B/749201
                </div>
                <h2 className="text-2xl font-extrabold text-[#1F2421]">
                  What TenderLens finds on Cement Bids (IS 269:2015)
                </h2>
              </div>
              <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-orange-50 text-[#C9441B] border border-orange-200">
                Benchmark: ₹368 / bag
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="bg-[#232624] text-white text-xs uppercase tracking-wider">
                    <th className="py-3 px-4 rounded-tl-lg">Vendor</th>
                    <th className="py-3 px-4">Quoted Price</th>
                    <th className="py-3 px-4">Agent Verification Finding</th>
                    <th className="py-3 px-4 rounded-tr-lg">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  <tr>
                    <td className="py-3.5 px-4 font-semibold">
                      Apex Cement & Infra (A)
                    </td>
                    <td className="py-3.5 px-4 font-mono">₹340 / bag</td>
                    <td className="py-3.5 px-4 text-stone-600">
                      BIS licence CM/L-7841209 expired on registry
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">
                        Disqualified
                      </span>
                    </td>
                  </tr>
                  <tr className="bg-emerald-50/40">
                    <td className="py-3.5 px-4 font-semibold">
                      BharatBuild Materials (B)
                    </td>
                    <td className="py-3.5 px-4 font-mono">₹365 / bag</td>
                    <td className="py-3.5 px-4 text-stone-600">
                      All 8 deterministic checks verified pass
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Qualified, L1
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 px-4 font-semibold">
                      Deccan Aggregates (C)
                    </td>
                    <td className="py-3.5 px-4 font-mono">₹372 / bag</td>
                    <td className="py-3.5 px-4 text-stone-600">
                      All 8 deterministic checks verified pass
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Qualified, L2
                      </span>
                    </td>
                  </tr>
                  <tr className="bg-amber-50/40">
                    <td className="py-3.5 px-4 font-semibold">
                      Delta Rapid Traders (D)
                    </td>
                    <td className="py-3.5 px-4 font-mono">₹290 / bag</td>
                    <td className="py-3.5 px-4 text-stone-600">
                      21.2% below benchmark; shares address, phone & director
                      with Vendor A
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                        Flagged for Review
                      </span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="text-xs italic text-[#C9441B] font-semibold mt-4">
              The cheapest bid is flagged/disqualified — with deterministic
              reason and screenshot proof attached.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-white/70 py-6 text-center text-xs text-stone-500">
        TenderLens · Public Procurement Verification Platform · Built with
        Next.js, Tailwind CSS, FastAPI, JWT/OAuth2 & PostgreSQL
      </footer>
    </div>
  );
}
