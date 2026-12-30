"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";
import { Tender } from "@/lib/types";

export default function VendorDashboard() {
  const [data, setData] = useState<any>(null);
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch("/api/vendor/profile"),
      apiFetch<Tender[]>("/api/tenders/vendor/discover"),
    ])
      .then(([prof, tnds]) => {
        setData(prof);
        setTenders(tnds);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="text-sm text-stone-500 animate-pulse">Loading vendor workspace...</div>;
  }

  const profile = data?.profile;
  const stats = data?.stats || {};
  const roadmap = data?.improvement_roadmap || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
            Vendor Workspace
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
            {profile?.company_name}
          </h1>
          <p className="text-sm text-stone-500 mt-0.5">{profile?.headline}</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link href="/vendor/documents" className="btn-ember px-4 py-2 text-sm inline-flex items-center gap-2">
            <FileCheck2 className="w-4 h-4" /> Upload Document
          </Link>
          <Link href="/vendor/profile" className="btn-charcoal px-4 py-2 text-sm">
            My LinkedIn Profile
          </Link>
        </div>
      </div>

      {/* Expiry alert banner */}
      {(stats.expired_docs > 0 || stats.expiring_docs > 0) && (
        <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-red-900">
                Action Required: {stats.expired_docs} expired & {stats.expiring_docs} expiring soon document(s)
              </div>
              <div className="text-xs text-red-700 mt-0.5">
                Tenders requiring these licences will auto-disqualify your bid until renewed and re-verified in the vault.
              </div>
            </div>
          </div>
          <Link
            href="/vendor/documents"
            className="text-xs font-bold px-3.5 py-2 rounded-lg bg-red-600 text-white hover:bg-red-700"
          >
            Renew in Vault
          </Link>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card-elevated p-5">
          <div className="text-xs font-semibold text-stone-500">Readiness Score</div>
          <div className="text-3xl font-extrabold text-[#1F2421] mt-1">
            {profile?.readiness_score ?? 0}%
          </div>
          <div className="mt-2 h-2 rounded-full bg-stone-100 overflow-hidden">
            <div
              className="h-full bg-[#E85527] rounded-full"
              style={{ width: `${profile?.readiness_score ?? 0}%` }}
            />
          </div>
        </div>
        <div className="card-elevated p-5">
          <div className="text-xs font-semibold text-stone-500">Verified Docs</div>
          <div className="text-3xl font-extrabold text-emerald-700 mt-1">
            {stats.verified_docs ?? 0}
          </div>
          <div className="text-xs text-stone-500 mt-1">
            {stats.expiring_docs ?? 0} expiring · {stats.expired_docs ?? 0} expired
          </div>
        </div>
        <div className="card-elevated p-5">
          <div className="text-xs font-semibold text-stone-500">Total Bids</div>
          <div className="text-3xl font-extrabold text-[#1F2421] mt-1">
            {stats.total_bids ?? 0}
          </div>
          <div className="text-xs text-stone-500 mt-1">
            {stats.qualified ?? 0} qualified · {stats.disqualified ?? 0} disqualified
          </div>
        </div>
        <div className="card-elevated p-5">
          <div className="text-xs font-semibold text-stone-500">AI Improvement Tips</div>
          <div className="text-3xl font-extrabold text-[#E85527] mt-1">
            {roadmap.length}
          </div>
          <div className="text-xs text-stone-500 mt-1">Post-mortem action plans</div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Recommended Tenders */}
        <div className="lg:col-span-7 card-elevated p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-[#1F2421] inline-flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-[#E85527]" />
              Matching Government Tenders
            </h2>
            <Link href="/vendor/tenders" className="text-xs font-semibold text-[#E85527] hover:underline">
              View all →
            </Link>
          </div>
          <div className="space-y-3">
            {tenders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-xs text-stone-500">
                No open government tenders published yet.
              </div>
            ) : tenders.slice(0, 4).map((t) => (
              <div key={t.id} className="rounded-xl border border-stone-200 p-4 hover:border-stone-300 transition-colors">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[11px] font-bold text-stone-500">
                      <span>{t.portal_name}</span>
                      <span>·</span>
                      <span>{t.tender_ref}</span>
                      <StatusBadge status={t.evaluation_method} />
                    </div>
                    <div className="text-sm font-bold text-[#1F2421] mt-1">{t.title}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold text-emerald-700">
                      {t.eligibility?.match_percent ?? 0}% match
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <a
                    href={t.official_apply_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#E85527] hover:underline"
                  >
                    Apply on Official {t.portal_name} Website <ExternalLink className="w-3 h-3" />
                  </a>
                  <Link
                    href="/vendor/tenders"
                    className="text-xs font-semibold text-stone-600 hover:text-[#1F2421] inline-flex items-center gap-1"
                  >
                    Details <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* AI Coaching Preview */}
        <div className="lg:col-span-5 card-elevated p-6">
          <h2 className="text-lg font-bold text-[#1F2421] inline-flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-[#E85527]" />
            Why Bids Failed & How to Win
          </h2>
          {roadmap.length === 0 ? (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Zero failure flags!</div>
                <p className="text-xs mt-1">
                  All your verified bids passed mandatory checks. Keep your vault documents renewed ahead of expiry.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {roadmap.slice(0, 2).map((item: any) => (
                <div key={item.bid_id} className="rounded-xl bg-orange-50/70 border border-orange-200 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#C9441B]">{item.tender_ref}</span>
                    <StatusBadge status={item.status} />
                  </div>
                  <div className="text-sm font-bold text-[#1F2421]">{item.tender_title}</div>
                  <p className="text-xs text-stone-700">{item.feedback?.summary}</p>
                  <ul className="space-y-1 pt-1">
                    {(item.feedback?.recommended_actions || []).slice(0, 2).map((a: string, i: number) => (
                      <li key={i} className="text-xs text-stone-800 flex gap-1.5">
                        <span className="text-[#E85527] font-bold">→</span>
                        {a}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <Link
                href="/vendor/profile"
                className="block text-center text-xs font-bold py-2.5 rounded-xl bg-[#232624] text-white hover:bg-black"
              >
                Open Full Improvement Roadmap
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
