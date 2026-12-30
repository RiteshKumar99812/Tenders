"use client";

import { useEffect, useState } from "react";
import { apiFetch, formatDate } from "@/lib/api";

export default function GovtAuditLogPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    apiFetch<any[]>("/api/analytics/audit-logs?limit=150")
      .then((d) => setLogs(d))
      .catch((e: any) => setError(e.message || "Failed to load audit log."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-5">
      <div className="border-b border-[#e2e8f0] pb-4">
        <h1 className="text-[22px] font-semibold text-[#0f172a]">Audit log</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          Recorded logins, document uploads, rule confirmations, evaluations, overrides, and officer decisions.
        </p>
      </div>

      {error && <div className="banner-error">{error}</div>}

      <div className="panel overflow-x-auto">
        {loading ? (
          <div className="p-5 text-sm text-[#475569]">Loading audit log...</div>
        ) : logs.length === 0 ? (
          <div className="p-6 text-sm text-[#475569]">No audit events recorded yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Actor</th>
                <th>Role</th>
                <th>Action</th>
                <th>Entity</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="text-xs whitespace-nowrap">{formatDate(l.created_at)}</td>
                  <td className="text-xs font-medium">{l.actor_email}</td>
                  <td className="text-xs text-[#475569] whitespace-nowrap">{l.actor_role}</td>
                  <td className="font-mono text-xs whitespace-nowrap">{l.action}</td>
                  <td className="font-mono text-xs whitespace-nowrap">
                    {l.entity_type} #{l.entity_id}
                  </td>
                  <td className="text-xs text-[#334155] max-w-md">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
