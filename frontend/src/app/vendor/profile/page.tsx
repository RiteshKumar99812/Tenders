"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Award,
  Briefcase,
  Building2,
  ExternalLink,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate, formatINR } from "@/lib/api";

export default function VendorProfilePage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showExpForm, setShowExpForm] = useState(false);
  const [expForm, setExpForm] = useState({
    project_title: "",
    client_department: "",
    contract_value_lakhs: "",
    completion_year: "2025",
    work_order_ref: "",
  });

  async function load() {
    setLoading(true);
    try {
      const d = await apiFetch("/api/vendor/profile");
      setData(d);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAddExp(e: React.FormEvent) {
    e.preventDefault();
    await apiFetch("/api/vendor/experiences", {
      method: "POST",
      body: JSON.stringify({
        ...expForm,
        contract_value_lakhs: Number(expForm.contract_value_lakhs || 0),
        completion_year: Number(expForm.completion_year || 2025),
      }),
    });
    setShowExpForm(false);
    setExpForm({
      project_title: "",
      client_department: "",
      contract_value_lakhs: "",
      completion_year: "2025",
      work_order_ref: "",
    });
    await load();
  }

  async function handleDelExp(id: number) {
    await apiFetch(`/api/vendor/experiences/${id}`, { method: "DELETE" });
    await load();
  }

  if (loading || !data) {
    return <div className="text-sm text-stone-500">Loading LinkedIn-style vendor profile...</div>;
  }

  const p = data.profile;
  const exps = data.experiences || [];
  const history = data.bid_history || [];
  const roadmap = data.improvement_roadmap || [];
  const stats = data.stats || {};

  return (
    <div className="space-y-6">
      {/* LinkedIn-style Hero Banner Card */}
      <div className="card-elevated overflow-hidden">
        <div className="h-28 bg-gradient-to-r from-[#1F2421] via-[#2F3331] to-[#E85527]/85 relative" />
        <div className="px-6 pb-6">
          <div className="flex flex-wrap items-end justify-between gap-4 -mt-10 relative z-10">
            <div className="flex items-end gap-4">
              <div className="w-20 h-20 rounded-2xl bg-white border-4 border-white shadow-md flex items-center justify-center text-[#E85527]">
                <Building2 className="w-10 h-10" />
              </div>
              <div className="pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-extrabold text-[#1F2421]">
                    {p.company_name}
                  </h1>
                  <StatusBadge status={p.verification_status} />
                  {p.is_msme && (
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-50 text-[#C9441B] border border-orange-200">
                      MSME Verified
                    </span>
                  )}
                </div>
                <p className="text-sm text-stone-600 mt-0.5">{p.headline}</p>
              </div>
            </div>
            <Link
              href={`/vendors/${p.id}`}
              className="text-xs font-semibold px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 inline-flex items-center gap-1.5"
            >
              Public Profile Link <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-stone-50 p-3 border border-stone-200">
              <div className="text-stone-400 font-semibold">GSTIN / CIN</div>
              <div className="font-mono font-bold text-stone-800 mt-0.5">{p.gstin || "Pending"}</div>
              <div className="text-stone-500 font-mono">{p.cin || "-"}</div>
            </div>
            <div className="rounded-xl bg-stone-50 p-3 border border-stone-200">
              <div className="text-stone-400 font-semibold">Location</div>
              <div className="font-bold text-stone-800 mt-0.5 inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#E85527]" />
                {p.city || "India"}, {p.state || ""}
              </div>
              <div className="text-stone-500">{p.years_in_business} yrs in business</div>
            </div>
            <div className="rounded-xl bg-stone-50 p-3 border border-stone-200">
              <div className="text-stone-400 font-semibold">Annual Turnover</div>
              <div className="text-base font-extrabold text-[#1F2421] mt-0.5">
                ₹{p.annual_turnover_lakhs} Lakh
              </div>
              <div className="text-stone-500">{p.category}</div>
            </div>
            <div className="rounded-xl bg-orange-50/70 p-3 border border-orange-200">
              <div className="text-[#C9441B] font-semibold">Tender Readiness Score</div>
              <div className="text-base font-extrabold text-[#E85527] mt-0.5">
                {p.readiness_score}% / 100
              </div>
              <div className="text-stone-600">{stats.total_bids} bids · {stats.qualified} qualified</div>
            </div>
          </div>

          {p.about && (
            <p className="mt-4 text-sm text-stone-600 leading-relaxed">{p.about}</p>
          )}
        </div>
      </div>

      {/* AI Failure Post-Mortem & Improvement Roadmap */}
      <div className="card-elevated p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-[#E85527] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> AI Career Coach for Vendors
            </div>
            <h2 className="text-xl font-extrabold text-[#1F2421]">
              Where Your Tenders Failed & How to Improve
            </h2>
          </div>
          <Link
            href="/vendor/documents"
            className="text-xs font-bold text-[#E85527] hover:underline"
          >
            Fix via Document Vault →
          </Link>
        </div>

        {roadmap.length === 0 ? (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5" />
            Strong compliance record! No failed or flagged tenders requiring remediation.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {roadmap.map((item: any) => (
              <div
                key={item.bid_id}
                className="rounded-2xl border border-orange-200 bg-orange-50/40 p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono font-bold text-[#C9441B]">
                      {item.tender_ref}
                    </span>
                    <div className="text-sm font-extrabold text-[#1F2421]">
                      {item.tender_title}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {item.fallback_used && (
                      <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold">
                        LOCAL FALLBACK
                      </span>
                    )}
                    <StatusBadge status={item.status} />
                  </div>
                </div>

                {item.provider_used && (
                  <div className="text-[11px] text-stone-500">
                    Explanation model: <span className="font-mono font-semibold">{item.provider_used}</span>
                  </div>
                )}

                <p className="text-xs text-stone-700">{item.feedback?.summary}</p>

                {item.feedback?.issues?.length > 0 && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-1">
                    <div className="text-[11px] font-bold uppercase text-red-700">
                      Exact Reason(s) Failed / Flagged
                    </div>
                    {item.feedback.issues.map((iss: string, idx: number) => (
                      <div key={idx} className="text-xs text-red-900">
                        • {iss}
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-xl bg-white border border-stone-200 p-3 space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-emerald-700 flex items-center justify-between">
                    <span>Recommended Improvement Steps</span>
                    {item.feedback?.estimated_readiness_boost > 0 && (
                      <span className="inline-flex items-center gap-0.5">
                        <TrendingUp className="w-3 h-3" />+
                        {item.feedback.estimated_readiness_boost}% boost
                      </span>
                    )}
                  </div>
                  {(item.feedback?.recommended_actions || []).map(
                    (act: string, idx: number) => (
                      <div key={idx} className="text-xs text-stone-800 flex gap-2">
                        <span className="font-bold text-[#E85527]">{idx + 1}.</span>
                        <span>{act}</span>
                      </div>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Experience Timeline */}
        <div className="lg:col-span-7 card-elevated p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#1F2421] inline-flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-[#E85527]" />
              Experience & Completed Work Orders
            </h2>
            <button
              onClick={() => setShowExpForm(!showExpForm)}
              className="btn-charcoal px-3 py-1.5 text-xs inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Project
            </button>
          </div>

          {showExpForm && (
            <form
              onSubmit={handleAddExp}
              className="rounded-xl bg-stone-50 border border-stone-200 p-4 space-y-3"
            >
              <input
                required
                placeholder="Project Title"
                value={expForm.project_title}
                onChange={(e) =>
                  setExpForm({ ...expForm, project_title: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Client Department (e.g. NHAI / PWD)"
                  value={expForm.client_department}
                  onChange={(e) =>
                    setExpForm({ ...expForm, client_department: e.target.value })
                  }
                  className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
                />
                <input
                  type="number"
                  placeholder="Contract Value (₹ Lakh)"
                  value={expForm.contract_value_lakhs}
                  onChange={(e) =>
                    setExpForm({
                      ...expForm,
                      contract_value_lakhs: e.target.value,
                    })
                  }
                  className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
                />
                <input
                  type="number"
                  placeholder="Completion Year"
                  value={expForm.completion_year}
                  onChange={(e) =>
                    setExpForm({ ...expForm, completion_year: e.target.value })
                  }
                  className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
                />
                <input
                  placeholder="Work Order Ref"
                  value={expForm.work_order_ref}
                  onChange={(e) =>
                    setExpForm({ ...expForm, work_order_ref: e.target.value })
                  }
                  className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowExpForm(false)}
                  className="text-xs px-3 py-1.5 text-stone-600"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-ember px-4 py-1.5 text-xs">
                  Save Experience
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3">
            {exps.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-xs text-stone-500">
                No past work orders added yet. Click &ldquo;Add Project&rdquo; to build your public track record.
              </div>
            ) : exps.map((e: any) => (
              <div
                key={e.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-stone-200 p-4"
              >
                <div className="flex gap-3">
                  <div className="w-10 h-10 rounded-xl bg-stone-100 flex items-center justify-center text-[#1F2421] shrink-0">
                    <Award className="w-5 h-5 text-[#E85527]" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#1F2421]">
                      {e.project_title}
                    </div>
                    <div className="text-xs text-stone-600">
                      {e.client_department} · {e.completion_year}
                    </div>
                    <div className="text-xs font-semibold text-emerald-700 mt-1">
                      ₹{e.contract_value_lakhs} Lakh
                      {e.work_order_ref && (
                        <span className="text-stone-400 font-mono ml-2">
                          Ref: {e.work_order_ref}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => handleDelExp(e.id)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Bid History */}
        <div className="lg:col-span-5 card-elevated p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-[#1F2421]">
            Verified Bid Track Record
          </h2>
          {history.length === 0 ? (
            <div className="text-sm text-stone-500">No bids submitted yet.</div>
          ) : (
            <div className="space-y-3">
              {history.map((b: any) => (
                <div
                  key={b.bid_id}
                  className="rounded-xl border border-stone-200 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-stone-500">
                      {b.tender_ref}
                    </span>
                    <StatusBadge
                      status={b.status}
                      label={b.rank_label || b.status}
                    />
                  </div>
                  <div className="text-sm font-bold text-[#1F2421]">
                    {b.tender_title}
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-600">
                    <span>Quote: {formatINR(b.quoted_price)}</span>
                    <span>Score: {b.technical_score}/100</span>
                  </div>
                  <div className="text-[11px] text-stone-400">
                    Submitted {formatDate(b.submitted_at)}
                  </div>
                  {b.officer_reason && (
                    <div className="text-xs bg-stone-50 border border-stone-200 rounded-lg p-2 text-stone-700">
                      <b>Officer Note:</b> {b.officer_reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
