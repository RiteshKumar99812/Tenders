"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";

export default function GovtDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/api/analytics/govt-dashboard")
      .then((d) => setData(d))
      .catch((e: any) => setError(e.message || "Failed to load dashboard."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="text-sm text-[#475569]">Loading dashboard...</p>;
  }
  if (error) {
    return <div className="banner-error">{error}</div>;
  }

  const k = data?.kpis || {};
  const providers = data?.ai_providers || [];
  const recent = data?.recent_tenders || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#0f172a]">Evaluation dashboard</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Overview of tenders, bid checks, and configured verification services.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/govt/tenders/new" className="btn-primary">
            Publish tender
          </Link>
          <Link href="/govt/analytics" className="btn-secondary">
            Collusion and price
          </Link>
        </div>
      </div>

      {data?.verification_mode === "demo" && (
        <div className="banner-error font-semibold" role="alert">
          SIMULATED — Verification mode is set to demo. Registry checks are not executed live and will return Manual required.
        </div>
      )}

      <div className="panel overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>Tenders</th>
              <th>Evaluated</th>
              <th>Total bids</th>
              <th>Qualified</th>
              <th>Disqualified</th>
              <th>Manual required</th>
              <th>Flagged</th>
              <th>Expired vendor docs</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="font-semibold tabular-nums">{k.total_tenders ?? 0}</td>
              <td className="font-semibold tabular-nums">{k.evaluated_tenders ?? 0}</td>
              <td className="font-semibold tabular-nums">{k.total_bids ?? 0}</td>
              <td className="font-semibold tabular-nums text-[#166534]">{k.qualified_bids ?? 0}</td>
              <td className="font-semibold tabular-nums text-[#991b1b]">{k.disqualified_bids ?? 0}</td>
              <td className="font-semibold tabular-nums text-[#92400e]">{k.manual_review_bids ?? 0}</td>
              <td className="font-semibold tabular-nums text-[#92400e]">{k.flagged_bids ?? 0}</td>
              <td className="font-semibold tabular-nums text-[#991b1b]">{k.expired_vendor_docs ?? 0}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0f172a]">Recent tenders</h2>
          <Link href="/govt/tenders" className="text-xs font-semibold text-[#0f2942] underline">
            View all tenders
          </Link>
        </div>
        <div className="panel overflow-x-auto">
          {recent.length === 0 ? (
            <div className="p-5 text-sm text-[#475569]">
              No tenders published yet. Use Publish tender to add a tender and its NIT.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Title</th>
                  <th>Portal</th>
                  <th>Method</th>
                  <th>Checklist</th>
                  <th>Bids</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((t: any) => (
                  <tr key={t.id}>
                    <td className="font-mono text-xs whitespace-nowrap">{t.tender_ref}</td>
                    <td className="font-medium">{t.title}</td>
                    <td className="whitespace-nowrap">{t.portal_name}</td>
                    <td className="whitespace-nowrap">{t.evaluation_method}</td>
                    <td className="text-xs whitespace-nowrap">
                      {t.checklist_confirmed ? "Confirmed" : "Unconfirmed"}
                    </td>
                    <td className="tabular-nums whitespace-nowrap">
                      {t.bid_count}
                      {t.flagged_count > 0 ? ` (${t.flagged_count} flagged)` : ""}
                    </td>
                    <td><StatusBadge status={t.status} /></td>
                    <td className="whitespace-nowrap">
                      <Link href={`/govt/tenders/${t.id}`} className="text-xs font-semibold text-[#0f2942] underline">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-[#0f172a]">Configured services</h2>
        <div className="panel overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Provider</th>
                <th>Role</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {providers.map((p: any) => (
                <tr key={p.id}>
                  <td className="font-mono text-xs">{p.name}</td>
                  <td>{p.vendor}</td>
                  <td className="text-sm text-[#334155]">{p.role}</td>
                  <td>
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-semibold border ${
                        p.available
                          ? "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]"
                          : "bg-[#fffbeb] text-[#92400e] border-[#fde68a]"
                      }`}
                    >
                      {p.available ? "Configured" : "Key not set"}
                    </span>
                  </td>
                </tr>
              ))}
              <tr>
                <td className="font-mono text-xs">TinyFish web agents</td>
                <td>TinyFish</td>
                <td className="text-sm text-[#334155]">BIS, GST, MCA, and debarment checks</td>
                <td>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-xs font-semibold border ${
                      data?.tinyfish_configured
                        ? "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]"
                        : "bg-[#fffbeb] text-[#92400e] border-[#fde68a]"
                    }`}
                  >
                    {data?.tinyfish_configured ? "Configured" : "Key not set"}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
