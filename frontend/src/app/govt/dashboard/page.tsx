"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Cpu,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";

export default function GovtDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch("/api/analytics/govt-dashboard")
      .then((d) => setData(d))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="text-sm text-stone-500 animate-pulse">Loading command center...</div>;
  }

  const k = data?.kpis || {};
  const providers = data?.ai_providers || [];
  const recent = data?.recent_tenders || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
            Procurement Evaluation Command
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
            Verified Bid Intelligence
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">
            AI understands NIT clauses, parallel agents verify public registries,
            deterministic rules rank L1/QCBS, and officers approve every award.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href="/govt/tenders/new"
            className="btn-ember px-4 py-2.5 text-sm inline-flex items-center gap-2"
          >
            <PlusCircle className="w-4 h-4" /> Publish & Extract NIT
          </Link>
          <Link
            href="/govt/analytics"
            className="btn-charcoal px-4 py-2.5 text-sm inline-flex items-center gap-2"
          >
            <ShieldAlert className="w-4 h-4" /> Collusion Graph
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-elevated p-5">
          <div className="text-xs font-semibold text-stone-500">Total Tenders</div>
          <div className="text-3xl font-extrabold text-[#1F2421] mt-1">{k.total_tenders ?? 0}</div>
          <div className="text-xs text-stone-500 mt-1">{k.evaluated_tenders ?? 0} evaluated</div>
        </div>
        <div className="card-elevated p-5">
          <div className="text-xs font-semibold text-stone-500">Qualified Bids</div>
          <div className="text-3xl font-extrabold text-emerald-700 mt-1">{k.qualified_bids ?? 0}</div>
          <div className="text-xs text-stone-500 mt-1">{k.disqualified_bids ?? 0} disqualified w/ proof</div>
        </div>
        <div className="card-elevated p-5 border-amber-200 bg-amber-50/40">
          <div className="text-xs font-semibold text-amber-800">Flagged Fraud Signals</div>
          <div className="text-3xl font-extrabold text-amber-700 mt-1">{k.flagged_bids ?? 0}</div>
          <div className="text-xs text-amber-800 mt-1">Price / collusion review</div>
        </div>
        <div className="card-elevated p-5">
          <div className="text-xs font-semibold text-stone-500">Evidence Proofs Stored</div>
          <div className="text-3xl font-extrabold text-[#E85527] mt-1">{k.evidence_proofs ?? 0}</div>
          <div className="text-xs text-stone-500 mt-1">{k.expired_vendor_docs ?? 0} expired vendor docs</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Recent tenders */}
        <div className="lg:col-span-7 card-elevated p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-extrabold text-[#1F2421]">
              Tenders Queue
            </h2>
            <Link href="/govt/tenders" className="text-xs font-semibold text-[#E85527] hover:underline">
              All tenders →
            </Link>
          </div>
          <div className="space-y-3">
            {recent.map((t: any) => (
              <Link
                key={t.id}
                href={`/govt/tenders/${t.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 p-4 hover:border-[#E85527] transition-colors"
              >
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-bold text-stone-500">
                    <span>{t.portal_name}</span>
                    <span>·</span>
                    <span className="font-mono">{t.tender_ref}</span>
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="text-sm font-bold text-[#1F2421] mt-1">{t.title}</div>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold text-stone-600">{t.bid_count} bids</span>
                  {t.flagged_count > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                      {t.flagged_count} flagged
                    </span>
                  )}
                  <ArrowRight className="w-4 h-4 text-[#E85527]" />
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Multi-AI Engine Status */}
        <div className="lg:col-span-5 card-elevated p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-[#1F2421] inline-flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[#E85527]" />
            Multi-AI Model Orchestrator
          </h2>
          <p className="text-xs text-stone-500">
            Select any live model for NIT extraction and explainable summaries.
            Deterministic rules always make the final pass/fail verdict.
          </p>
          <div className="space-y-2.5">
            {providers.map((p: any) => (
              <div
                key={p.id}
                className="rounded-xl border border-stone-200 p-3.5 flex items-start justify-between gap-2"
              >
                <div>
                  <div className="text-sm font-bold text-[#1F2421]">{p.name}</div>
                  <div className="text-[11px] text-stone-500">{p.vendor} · {p.role}</div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                    p.available
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-stone-100 text-stone-500 border border-stone-200"
                  }`}
                >
                  {p.available ? "READY" : "SET API KEY"}
                </span>
              </div>
            ))}
          </div>
          <div className="rounded-xl bg-[#232624] text-stone-200 p-3.5 text-xs flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#E85527] shrink-0" />
            <span>
              Add <code>GEMINI_API_KEY</code> or <code>OPENAI_API_KEY</code> in{" "}
              <code>backend/.env</code> to activate cloud LLMs alongside the Local NLP Engine.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
