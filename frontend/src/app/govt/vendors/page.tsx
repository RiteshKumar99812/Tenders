"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, ExternalLink } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch } from "@/lib/api";

export default function GovtVendorsRegistryPage() {
  const [vendors, setVendors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<any[]>("/api/analytics/vendors")
      .then((d) => setVendors(d))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
          Supplier Directory
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
          Verified Vendor Registry
        </h1>
      </div>

      <div className="card-elevated overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center gap-2 font-bold text-sm text-[#1F2421]">
          <Users className="w-4 h-4 text-[#E85527]" />
          Registered Vendors ({vendors.length})
        </div>
        {loading ? (
          <div className="p-6 text-sm text-stone-500 animate-pulse">Loading registry...</div>
        ) : vendors.length === 0 ? (
          <div className="p-10 text-center text-xs text-stone-500">
            No vendors registered yet. Vendors onboard through the Vendor Portal using email OTP verification.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="bg-stone-50 text-stone-500 text-xs uppercase border-b border-stone-200">
                  <th className="py-3 px-4">Company</th>
                  <th className="py-3 px-4">GSTIN</th>
                  <th className="py-3 px-4">Turnover</th>
                  <th className="py-3 px-4">Vault Health</th>
                  <th className="py-3 px-4">Readiness</th>
                  <th className="py-3 px-4 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {vendors.map((v) => (
                  <tr key={v.id} className="hover:bg-stone-50/60">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-[#1F2421]">{v.company_name}</div>
                      <div className="text-xs text-stone-500">
                        {v.category} ┬╖ {v.city}, {v.state}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs">{v.gstin || "-"}</td>
                    <td className="py-3.5 px-4 text-xs font-semibold">
                      Γé╣{v.annual_turnover_lakhs}L ({v.years_in_business} yrs)
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <span className="font-semibold text-stone-700">{v.doc_count} docs</span>
                      {v.expired_docs > 0 && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-red-50 text-red-700 font-bold text-[10px]">
                          {v.expired_docs} expired
                        </span>
                      )}
                      {v.expiring_docs > 0 && (
                        <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 font-bold text-[10px]">
                          {v.expiring_docs} soon
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge
                        status={v.readiness_score >= 70 ? "QUALIFIED" : "FLAGGED"}
                        label={`${v.readiness_score}%`}
                      />
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Link
                        href={`/vendors/${v.id}`}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#E85527] hover:underline"
                      >
                        Open <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
