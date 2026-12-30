"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate } from "@/lib/api";
import { Tender } from "@/lib/types";

export default function VendorDashboard() {
  const [data, setData] = useState<any>(null);
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      apiFetch("/api/vendor/profile"),
      apiFetch<Tender[]>("/api/tenders/vendor/discover"),
    ])
      .then(([prof, tnds]) => {
        setData(prof);
        setTenders(tnds);
      })
      .catch((e: any) => setError(e.message || "Failed to load vendor overview."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="text-sm text-[#475569]">Loading overview...</p>;
  }

  if (error) {
    return <div className="banner-error">{error}</div>;
  }

  const profile = data?.profile;
  const stats = data?.stats || {};
  const roadmap = data?.improvement_roadmap || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#0f172a]">{profile?.company_name}</h1>
          {profile?.headline && (
            <p className="text-sm text-[#475569] mt-0.5">{profile.headline}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/vendor/documents" className="btn-primary">
            Upload document
          </Link>
          <Link href="/vendor/profile" className="btn-secondary">
            View profile
          </Link>
        </div>
      </div>

      {(stats.expired_docs > 0 || stats.expiring_docs > 0) && (
        <div className="banner-error flex flex-wrap items-center justify-between gap-3" role="alert">
          <span>
            {stats.expired_docs} expired and {stats.expiring_docs} expiring document(s) require attention.
          </span>
          <Link href="/vendor/documents" className="text-xs font-semibold underline text-[#991b1b]">
            Open documents
          </Link>
        </div>
      )}

      <div className="panel overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Readiness score</th>
              <th>Verified documents</th>
              <th>Expiring / expired</th>
              <th>Total bids</th>
              <th>Qualified</th>
              <th>Feedback items</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="font-semibold tabular-nums">{profile?.readiness_score ?? 0}%</td>
              <td className="font-semibold tabular-nums">{stats.verified_docs ?? 0}</td>
              <td className="font-semibold tabular-nums">
                {stats.expiring_docs ?? 0} / {stats.expired_docs ?? 0}
              </td>
              <td className="font-semibold tabular-nums">{stats.total_bids ?? 0}</td>
              <td className="font-semibold tabular-nums">{stats.qualified ?? 0}</td>
              <td className="font-semibold tabular-nums">{roadmap.length}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0f172a]">Available tenders</h2>
          <Link href="/vendor/tenders" className="text-xs font-semibold text-[#0f2942] underline">
            View all tenders
          </Link>
        </div>
        <div className="panel overflow-x-auto">
          {tenders.length === 0 ? (
            <div className="p-5 text-sm text-[#475569]">No tenders have been published yet.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Title</th>
                  <th>Portal</th>
                  <th>Deadline</th>
                  <th>Claim match</th>
                  <th>Apply</th>
                </tr>
              </thead>
              <tbody>
                {tenders.slice(0, 5).map((t) => (
                  <tr key={t.id}>
                    <td className="font-mono text-xs whitespace-nowrap">{t.tender_ref}</td>
                    <td className="font-medium">{t.title}</td>
                    <td className="whitespace-nowrap">{t.portal_name}</td>
                    <td className="text-xs whitespace-nowrap">{formatDate(t.submission_deadline)}</td>
                    <td className="tabular-nums whitespace-nowrap">{t.eligibility?.match_percent ?? 0}%</td>
                    <td className="whitespace-nowrap">
                      <a
                        href={t.official_apply_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-[#0f2942] underline"
                      >
                        Official link
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-[#0f172a]">Bid feedback and required actions</h2>
        <div className="panel overflow-x-auto">
          {roadmap.length === 0 ? (
            <div className="p-5 text-sm text-[#475569]">
              No failed or flagged bids recorded yet.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tender</th>
                  <th>Status</th>
                  <th>Summary</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {roadmap.slice(0, 5).map((item: any) => (
                  <tr key={item.bid_id}>
                    <td>
                      <div className="font-mono text-xs text-[#475569]">{item.tender_ref}</div>
                      <div className="font-medium">{item.tender_title}</div>
                    </td>
                    <td>
                      <div className="space-y-1">
                        <StatusBadge status={item.status} />
                        {item.fallback_used && (
                          <div className="text-xs font-semibold text-[#92400e]">Fallback used</div>
                        )}
                      </div>
                    </td>
                    <td className="text-sm text-[#334155] max-w-md">{item.feedback?.summary}</td>
                    <td className="text-sm">
                      <ul className="list-disc pl-4 space-y-1">
                        {(item.feedback?.recommended_actions || []).slice(0, 2).map((a: string, i: number) => (
                          <li key={i}>{a}</li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
