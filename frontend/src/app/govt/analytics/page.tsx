"use client";

import { useEffect, useState } from "react";
import { FraudGraph } from "@/components/FraudGraph";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatINR } from "@/lib/api";

export default function FraudAnalyticsPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch("/api/analytics/fraud-graph")
      .then((d) => setData(d))
      .catch((e: any) => setError(e.message || "Failed to load collusion and price data."))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <p className="text-sm text-[#475569]">Loading collusion and price analysis...</p>;
  }
  if (error) {
    return <div className="banner-error">{error}</div>;
  }

  const anomalies = data?.price_anomalies || [];

  return (
    <div className="space-y-6">
      <div className="border-b border-[#e2e8f0] pb-4">
        <h1 className="text-[22px] font-semibold text-[#0f172a]">Collusion and price review</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          Shared registered addresses, contact phones, and directors across bidders, plus quoted price deviation against tender benchmarks.
        </p>
      </div>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-[#0f172a]">
          Bidder relationships ({data?.edges?.length || 0} shared-signal link(s))
        </h2>
        <div className="panel p-4">
          <FraudGraph nodes={data?.nodes || []} edges={data?.edges || []} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-[#0f172a]">Price deviation against benchmark</h2>
        <div className="panel overflow-x-auto">
          {anomalies.length === 0 ? (
            <div className="p-5 text-sm text-[#475569]">
              No bids on tenders with a price benchmark yet.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tender</th>
                  <th>Vendor</th>
                  <th>Quoted price</th>
                  <th>Benchmark</th>
                  <th>Deviation</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {anomalies.map((a: any, idx: number) => {
                  const dev = a.deviation_pct;
                  const isDanger = dev < -18 || dev > 25;
                  return (
                    <tr key={idx}>
                      <td className="font-mono text-xs whitespace-nowrap">{a.tender_ref}</td>
                      <td className="font-medium">{a.vendor_name}</td>
                      <td className="font-mono text-xs whitespace-nowrap">{formatINR(a.quoted_price)}</td>
                      <td className="font-mono text-xs whitespace-nowrap">{formatINR(a.benchmark)}</td>
                      <td
                        className={`tabular-nums text-xs font-semibold whitespace-nowrap ${
                          isDanger ? "text-[#991b1b]" : "text-[#166534]"
                        }`}
                      >
                        {dev > 0 ? "+" : ""}
                        {dev}%
                      </td>
                      <td><StatusBadge status={a.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
