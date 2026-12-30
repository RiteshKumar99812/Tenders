"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate } from "@/lib/api";

export default function GovtAuditLogPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<any[]>("/api/analytics/audit-logs?limit=150")
      .then((d) => setLogs(d))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
          Compliance & Accountability
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
          Immutable Audit Trail
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Every login, document verification, AI extraction, parallel agent run,
          manual proof override, and officer decision is recorded permanently.
        </p>
      </div>

      <div className="card-elevated overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center gap-2 font-bold text-sm text-[#1F2421]">
          <History className="w-4 h-4 text-[#E85527]" />
          Recorded Events ({logs.length})
        </div>
        {loading ? (
          <div className="p-6 text-sm text-stone-500 animate-pulse">Loading audit events...</div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center text-xs text-stone-500">
            No audit events recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-stone-50 text-stone-500 uppercase border-b border-stone-200">
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4">Actor</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Entity</th>
                  <th className="py-3 px-4">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {logs.map((l) => (
                  <tr key={l.id} className="hover:bg-stone-50/60">
                    <td className="py-3 px-4 whitespace-nowrap text-stone-500">
                      {formatDate(l.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-stone-800">{l.actor_email}</div>
                      <div className="text-[10px] text-stone-400">{l.actor_role}</div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={l.action} />
                    </td>
                    <td className="py-3 px-4 font-mono text-stone-600">
                      {l.entity_type} #{l.entity_id}
                    </td>
                    <td className="py-3 px-4 text-stone-700 max-w-md">{l.details}</td>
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
