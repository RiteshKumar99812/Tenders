"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Cpu, PlusCircle, ShieldAlert } from "lucide-react";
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
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-[#E85527]">Procurement Evaluation Command</span>
            <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${data?.verification_mode === "demo" ? "bg-red-600 text-white" : "bg-emerald-100 text-emerald-800"}`}>
              {data?.verification_mode === "demo" ? "SIMULATED / DEMO MODE" : "LIVE MODE"}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">Verified Bid Intelligence</h1>
        </div>
        <div className="flex items-center gap-2.5">
          <Link href="/govt/tenders/new" className="btn-ember px-4 py-2.5 text-sm inline-flex items-center gap-2">
            <PlusCircle className="w-4 h-4" /> Publish NIT
          </Link>
          <Link href="/govt/analytics" className="btn-charcoal px-4 py-2.5 text-sm inline-flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" /> Fraud Graph
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-elevated p-5">
          <div className="text-xs font-semibold text-stone-500">Total Tenders</div>
          <div className="text-3xl font-extrabold text-[#1F2421] mt-1">{k.total_tenders ?? 0}</div>
        </div>
        <div className="card-elevated p-5">
          <div className="text-xs font-semibold text-stone-500">Qualified Bids</div>
          <div className="text-3xl font-extrabold text-emerald-700 mt-1">{k.qualified_bids ?? 0}</div>
        </div>
        <div className="card-elevated p-5 bg-indigo-50/40 border-indigo-200">
          <div className="text-xs font-semibold text-indigo-800">Manual Review</div>
          <div className="text-3xl font-extrabold text-indigo-700 mt-1">{k.manual_review_bids ?? 0}</div>
        </div>
        <div className="card-elevated p-5 bg-amber-50/40 border-amber-200">
          <div className="text-xs font-semibold text-amber-800">Flagged Signals</div>
          <div className="text-3xl font-extrabold text-amber-700 mt-1">{k.flagged_bids ?? 0}</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 card-elevated p-6">
          <h2 className="text-lg font-extrabold text-[#1F2421] mb-4">Tenders Queue</h2>
          <div className="space-y-3">
            {recent.length === 0 ? (
              <div className="text-sm text-stone-500">No tenders yet. Publish a tender with its NIT to begin.</div>
            ) : (
              recent.map((t: any) => (
                <Link key={t.id} href={`/govt/tenders/${t.id}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 p-4 hover:border-[#E85527]">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] font-bold text-stone-500">
                      <span>{t.portal_name}</span>
                      <span className="font-mono">{t.tender_ref}</span>
                      <StatusBadge status={t.status} />
                      {!t.checklist_confirmed && <span className="text-amber-700">Unconfirmed</span>}
                    </div>
                    <div className="text-sm font-bold text-[#1F2421] mt-1">{t.title}</div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#E85527]" />
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-5 card-elevated p-6 space-y-3">
          <h2 className="text-lg font-extrabold text-[#1F2421] inline-flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[#E85527]" /> AI & Verification Status
          </h2>
          {providers.map((p: any) => (
            <div key={p.id} className="rounded-xl border border-stone-200 p-3 flex items-start justify-between gap-2 text-xs">
              <div>
                <div className="font-bold text-[#1F2421]">{p.name}</div>
                <div className="text-stone-500">{p.vendor} ┬╖ {p.role}</div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${p.available ? "bg-emerald-50 text-emerald-700" : "bg-stone-100 text-stone-500"}`}>
                {p.available ? "READY" : "KEY UNSET"}
              </span>
            </div>
          ))}
          <div className="rounded-xl border border-stone-200 p-3 flex items-center justify-between text-xs">
            <div>
              <div className="font-bold text-[#1F2421]">TinyFish Web Agents</div>
              <div className="text-stone-500">BIS ┬╖ GST ┬╖ MCA ┬╖ Debarment</div>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${data?.tinyfish_configured ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
              {data?.tinyfish_configured ? "CONFIGURED" : "KEY UNSET"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
