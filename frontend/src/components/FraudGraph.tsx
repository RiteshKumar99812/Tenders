"use client";

import Link from "next/link";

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
      <div className="bg-[#f8fafc] border border-[#cbd5e1] rounded p-6 text-sm text-[#475569] space-y-2">
        <div className="font-semibold text-[#0f172a]">No vendors or bids to analyze</div>
        <p>
          After vendors register and submit bids, shared addresses, phone numbers, and directors appear here.
        </p>
        <Link href="/govt/tenders/new" className="inline-block font-semibold text-[#0f2942] underline">
          Publish tender
        </Link>
      </div>
    );
  }

  const width = 760;
  const height = 340;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.34;

  const positioned = nodes.map((n, idx) => {
    const angle = (idx / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2;
    return {
      ...n,
      x: cx + Math.cos(angle) * radius * 1.18,
      y: cy + Math.sin(angle) * radius * 0.9,
    };
  });

  const posMap = new Map(positioned.map((n) => [n.id, n]));
  const riskyIds = new Set<number>();
  edges.forEach((e) => {
    riskyIds.add(e.source);
    riskyIds.add(e.target);
  });

  return (
    <div className="space-y-4">
      <div className="overflow-x-auto border border-[#cbd5e1] rounded bg-white">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-h-[360px]"
          role="img"
          aria-label="Bidder relationship diagram showing shared address, phone, or director links"
        >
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
                  stroke={e.severity === "HIGH" ? "#991b1b" : "#92400e"}
                  strokeWidth={e.severity === "HIGH" ? 2.5 : 1.5}
                  strokeDasharray="5 3"
                />
                <rect
                  x={mx - 66}
                  y={my - 11}
                  width="132"
                  height="22"
                  rx="3"
                  fill="#fef2f2"
                  stroke="#fecaca"
                  strokeWidth="1"
                />
                <text
                  x={mx}
                  y={my + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill="#991b1b"
                >
                  {e.reasons.length} shared ({e.severity.toLowerCase()})
                </text>
              </g>
            );
          })}

          {positioned.map((n) => {
            const isRisky = riskyIds.has(n.id) || n.flagged_bids > 0;
            const short = n.label.length > 22 ? n.label.slice(0, 20) + "…" : n.label;
            return (
              <g key={n.id}>
                <circle
                  cx={n.x}
                  cy={n.y}
                  r={22}
                  fill={isRisky ? "#fef2f2" : "#f8fafc"}
                  stroke={isRisky ? "#991b1b" : "#0f2942"}
                  strokeWidth={1.75}
                />
                <text
                  x={n.x}
                  y={n.y + 4}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="600"
                  fill={isRisky ? "#991b1b" : "#0f2942"}
                >
                  V{n.id}
                </text>
                <text
                  x={n.x}
                  y={n.y + 39}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="600"
                  fill="#0f172a"
                >
                  {short}
                </text>
                <text
                  x={n.x}
                  y={n.y + 53}
                  textAnchor="middle"
                  fontSize="11"
                  fill="#475569"
                >
                  {n.city}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {edges.length === 0 ? (
        <div className="banner-pass text-sm">
          No shared address, phone number, or director overlaps detected across {nodes.length} registered vendor(s).
        </div>
      ) : (
        <div className="panel overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Vendor 1</th>
                <th>Vendor 2</th>
                <th>Shared signals</th>
                <th>Severity</th>
                <th>Profiles</th>
              </tr>
            </thead>
            <tbody>
              {edges.map((e, idx) => (
                <tr key={idx}>
                  <td className="font-medium">{e.source_name}</td>
                  <td className="font-medium">{e.target_name}</td>
                  <td className="text-sm text-[#334155]">{e.reasons.join(", ")}</td>
                  <td>
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs font-semibold border ${
                        e.severity === "HIGH"
                          ? "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]"
                          : "bg-[#fffbeb] text-[#92400e] border-[#fde68a]"
                      }`}
                    >
                      {e.severity === "HIGH" ? "High" : "Medium"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap space-x-3 text-xs font-semibold">
                    <Link href={`/vendors/${e.source}`} className="text-[#0f2942] underline">
                      V{e.source}
                    </Link>
                    <Link href={`/vendors/${e.target}`} className="text-[#0f2942] underline">
                      V{e.target}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
