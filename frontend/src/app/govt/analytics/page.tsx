"use client";

import { useEffect, useState } from "react";
import { ShieldAlert, TrendingDown } from "lucide-react";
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
      .catch((e: any) => setError(e.message || "Failed to load collusion analytics"))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="text-sm text-stone-500 animate-pulse">Scanning cross-tender entity graph...</div>;
  }

  if (error) {
    return <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
          Cross-Tender Bid-Rigging Analytics
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
          Collusion Network & Price Anomalies
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Detects shared registered addresses, contact phones, and common directors
          across bidders plus bids priced abnormally below GeM market benchmarks.
        </p>
      </div>

      <div className="card-elevated p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#1F2421] inline-flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-[#E85527]" />
          Cross-Bidder Entity Resolution Graph ({data?.edges?.length || 0} collusion edge(s) found)
        </h2>
        <FraudGraph nodes={data?.nodes || []} edges={data?.edges || []} />
      </div>

      <div className="card-elevated p-6 space-y-4">
        <h2 className="text-base font-extrabold text-[#1F2421] inline-flex items-center gap-2">
          <TrendingDown className="w-5 h-5 text-[#E85527]" />
          Quoted Price vs GeM Benchmark Deviations
        </h2>
        <div className="space-y-3">
          {(data?.price_anomalies || []).length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-[#FAFAF8] p-8 text-center text-xs text-stone-500">
              No bids on tenders with a price benchmark yet. Once bids are submitted on benchmarked tenders, deviations appear here automatically.
            </div>
          ) : (data?.price_anomalies || []).map((a: any, idx: number) => {
            const dev = a.deviation_pct;
            const barWidth = Math.min(100, Math.abs(dev) * 2.5);
            const isDanger = dev < -18 || dev > 25;
            return (
              <div key={idx} className="rounded-xl border border-stone-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                  <div>
                    <span className="font-bold text-[#1F2421]">{a.vendor_name}</span>
                    <span className="text-stone-400 ml-2 font-mono">{a.tender_ref}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-stone-700">
                      {formatINR(a.quoted_price)} vs {formatINR(a.benchmark)}
                    </span>
                    <span
                      className={`font-bold ${
                        isDanger ? "text-red-600" : "text-emerald-700"
                      }`}
                    >
                      {dev > 0 ? "+" : ""}
                      {dev}%
                    </span>
                    <StatusBadge status={a.status} />
                  </div>
                </div>
                <div className="h-2.5 rounded-full bg-stone-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isDanger ? "bg-red-500" : "bg-emerald-600"
                    }`}
                    style={{ width: `${Math.max(8, barWidth)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
