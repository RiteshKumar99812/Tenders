"use client";

import Link from "next/link";
import { ShieldCheck } from "lucide-react";

interface NodeItem {
  id: number;
  label: string;
  city: string;
  category: string;
  flagged_bids: number;
  disqualified_bids: number;
  total_bids: number;
}

interface EdgeItem {
  source: number;
  target: number;
  source_name: string;
  target_name: string;
  reasons: string[];
  severity: string;
}

export function FraudGraph({
  nodes,
  edges,
}: {
  nodes: NodeItem[];
  edges: EdgeItem[];
}) {
  if (!nodes || nodes.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-stone-300 bg-[#FAFAF8] p-10 text-center space-y-2">
        <div className="w-11 h-11 rounded-2xl bg-stone-100 text-stone-500 flex items-center justify-center mx-auto">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="text-sm font-bold text-[#1F2421]">
          No vendors or bids to analyze yet
        </div>
        <p className="text-xs text-stone-500 max-w-md mx-auto">
          Once vendors register and submit bids on tenders, the system automatically maps
          shared addresses, phone numbers, and directors here to highlight potential bid-rigging.
        </p>
        <div className="pt-2">
          <Link
            href="/govt/tenders/new"
            className="text-xs font-bold text-[#E85527] hover:underline"
          >
            Publish a tender to get started ΓåÆ
          </Link>
        </div>
      </div>
    );
  }

  const width = 760;
  const height = 360;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.34;

  const positioned = nodes.map((n, idx) => {
    const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
    return {
      ...n,
      x: cx + Math.cos(angle) * radius * 1.18,
      y: cy + Math.sin(angle) * radius * 0.92,
    };
  });

  const posMap = new Map(positioned.map((n) => [n.id, n]));
  const riskyIds = new Set<number>();
  edges.forEach((e) => {
    riskyIds.add(e.source);
    riskyIds.add(e.target);
  });

  return (
    <div className="w-full overflow-x-auto space-y-4">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto max-h-[380px] bg-[#FAFAF8] rounded-xl border border-stone-200"
      >
        <defs>
          <pattern id="fg-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="rgba(31,36,33,0.045)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={width} height={height} fill="url(#fg-grid)" />

        {edges.map((e, i) => {
          const a = posMap.get(e.source);
          const b = posMap.get(e.target);
          if (!a || !b) return null;
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          return (
            <g key={i}>
              <line
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="#E85527"
                strokeWidth={e.severity === "HIGH" ? 3.5 : 2}
                strokeDasharray="6 4"
              />
              <rect x={mx - 86} y={my - 14} width="172" height="24" rx="12" fill="#FFF7F4" stroke="#E85527" strokeWidth="1" />
              <text x={mx} y={my + 2} textAnchor="middle" fontSize="10" fontWeight="700" fill="#B91C1C">
                {e.reasons.length} Shared Signal(s) ┬╖ {e.severity}
              </text>
            </g>
          );
        })}

        {positioned.map((n) => {
          const isRisky = riskyIds.has(n.id) || n.flagged_bids > 0;
          const short = n.label.length > 22 ? n.label.slice(0, 20) + "ΓÇª" : n.label;
          return (
            <g key={n.id}>
              <circle
                cx={n.x}
                cy={n.y}
                r={isRisky ? 26 : 22}
                fill={isRisky ? "#FEE2E2" : "#ECFDF5"}
                stroke={isRisky ? "#DC2626" : "#059669"}
                strokeWidth={isRisky ? 2.5 : 1.8}
              />
              <text x={n.x} y={n.y + 4} textAnchor="middle" fontSize="10" fontWeight="700" fill={isRisky ? "#991B1B" : "#065F46"}>
                V{n.id}
              </text>
              <text x={n.x} y={n.y + 42} textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#1F2421">
                {short}
              </text>
              <text x={n.x} y={n.y + 56} textAnchor="middle" fontSize="10" fill="#6B7280">
                {n.city}
              </text>
            </g>
          );
        })}
      </svg>

      {edges.length === 0 ? (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          No shared address, phone number, or director overlaps detected across the {nodes.length} registered vendor(s).
        </div>
      ) : (
        <div className="space-y-2">
          {edges.map((e, idx) => (
            <div key={idx} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50/70 border border-red-200 px-4 py-3 text-sm">
              <div>
                <span className="font-bold text-red-900">{e.source_name}</span>
                <span className="mx-2 text-red-500">Γåö</span>
                <span className="font-bold text-red-900">{e.target_name}</span>
                <div className="text-xs text-red-700 mt-0.5">
                  Signals: {e.reasons.join(" ┬╖ ")}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link href={`/vendors/${e.source}`} className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-800 hover:bg-red-100">
                  Profile V{e.source}
                </Link>
                <Link href={`/vendors/${e.target}`} className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-red-200 text-red-800 hover:bg-red-100">
                  Profile V{e.target}
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
