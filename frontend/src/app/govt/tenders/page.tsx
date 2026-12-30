"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate } from "@/lib/api";
import { Tender } from "@/lib/types";

export default function GovtTendersListPage() {
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<Tender[]>("/api/tenders/")
      .then((d) => setTenders(d))
      .catch((e: any) => setError(e.message || "Failed to load tenders."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#0f172a]">Tenders</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Manage published tenders, compliance rules, and bid evaluation.
          </p>
        </div>
        <Link href="/govt/tenders/new" className="btn-primary">
          Publish tender
        </Link>
      </div>

      {error && <div className="banner-error">{error}</div>}

      <div className="panel overflow-x-auto">
        {loading ? (
          <div className="p-5 text-sm text-[#475569]">Loading tenders...</div>
        ) : tenders.length === 0 ? (
          <div className="p-6 text-sm text-[#475569] space-y-2">
            <div>No tenders published yet.</div>
            <Link href="/govt/tenders/new" className="inline-block font-semibold text-[#0f2942] underline">
              Publish tender
            </Link>
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Title</th>
                <th>Department</th>
                <th>Portal</th>
                <th>Method</th>
                <th>Deadline</th>
                <th>Rules</th>
                <th>Bids</th>
                <th>Checklist</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {tenders.map((t) => (
                <tr key={t.id}>
                  <td className="font-mono text-xs whitespace-nowrap">{t.tender_ref}</td>
                  <td>
                    <div className="font-medium">{t.title}</div>
                    <a
                      href={t.official_apply_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-[#0f2942] underline"
                    >
                      Official {t.portal_name} link
                    </a>
                  </td>
                  <td className="text-xs text-[#334155]">{t.department}</td>
                  <td className="whitespace-nowrap">{t.portal_name}</td>
                  <td className="whitespace-nowrap">{t.evaluation_method}</td>
                  <td className="text-xs whitespace-nowrap">{formatDate(t.submission_deadline)}</td>
                  <td className="tabular-nums">{t.rules?.length || 0}</td>
                  <td className="tabular-nums">{t.bid_count}</td>
                  <td className="text-xs whitespace-nowrap">
                    {t.checklist_confirmed ? "Confirmed" : "Unconfirmed"}
                  </td>
                  <td><StatusBadge status={t.status} /></td>
                  <td className="whitespace-nowrap">
                    <Link href={`/govt/tenders/${t.id}`} className="btn-secondary text-xs px-2.5 py-1">
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
