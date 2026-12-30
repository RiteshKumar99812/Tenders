"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";

export default function GovtVendorsRegistryPage() {
  const [vendors, setVendors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<any[]>("/api/analytics/vendors")
      .then((d) => setVendors(d))
      .catch((e: any) => setError(e.message || "Failed to load vendors."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="border-b border-[#e2e8f0] pb-4">
        <h1 className="text-[22px] font-semibold text-[#0f172a]">Vendors</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          Registered suppliers, document status counts, and profile links.
        </p>
      </div>

      {error && <div className="banner-error">{error}</div>}

      <div className="panel overflow-x-auto">
        {loading ? (
          <div className="p-5 text-sm text-[#475569]">Loading vendors...</div>
        ) : vendors.length === 0 ? (
          <div className="p-6 text-sm text-[#475569]">No vendors registered yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Category</th>
                <th>Location</th>
                <th>GSTIN</th>
                <th>Turnover</th>
                <th>Documents</th>
                <th>Readiness</th>
                <th>Profile</th>
              </tr>
            </thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.id}>
                  <td className="font-medium">{v.company_name}</td>
                  <td className="text-xs">{v.category}</td>
                  <td className="text-xs">{v.city || "—"}, {v.state || "—"}</td>
                  <td className="font-mono text-xs">{v.gstin || "—"}</td>
                  <td className="text-xs tabular-nums whitespace-nowrap">
                    ₹{v.annual_turnover_lakhs}L ({v.years_in_business}y)
                  </td>
                  <td className="text-xs whitespace-nowrap">
                    <span>{v.doc_count} total</span>
                    {v.expired_docs > 0 && (
                      <span className="ml-2 text-[#991b1b] font-semibold">{v.expired_docs} expired</span>
                    )}
                    {v.expiring_docs > 0 && (
                      <span className="ml-2 text-[#92400e] font-semibold">{v.expiring_docs} expiring</span>
                    )}
                  </td>
                  <td>
                    <StatusBadge
                      status={v.readiness_score >= 70 ? "QUALIFIED" : "PENDING"}
                      label={`${v.readiness_score}%`}
                    />
                  </td>
                  <td className="whitespace-nowrap">
                    <Link href={`/vendors/${v.id}`} className="text-xs font-semibold text-[#0f2942] underline">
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
