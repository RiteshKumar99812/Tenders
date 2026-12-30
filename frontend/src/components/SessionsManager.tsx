"use client";

import { useEffect, useState } from "react";
import { apiFetch, formatDate } from "@/lib/api";

interface SessionItem {
  token_id: string;
  ip_address?: string;
  user_agent?: string;
  is_new_device: boolean;
  is_current: boolean;
  revoked_at?: string | null;
  expires_at: string;
  created_at: string;
}

export function SessionsManager() {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true);
    setErr("");
    try {
      const data = await apiFetch<SessionItem[]>("/auth/sessions");
      setSessions(data || []);
    } catch (e: any) {
      setErr(e.message || "Failed to load sessions.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleRevoke(tokenId: string) {
    setRevoking(tokenId);
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/auth/sessions/${tokenId}/revoke`, { method: "POST" });
      setMsg(`Session ${tokenId.slice(0, 8)} revoked.`);
      await load();
    } catch (e: any) {
      setErr(e.message || "Failed to revoke session.");
    } finally {
      setRevoking(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#0f172a]">Active sessions</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Devices currently or recently signed in to your account.
          </p>
        </div>
        <button type="button" onClick={load} className="btn-secondary">
          Refresh
        </button>
      </div>

      {msg && <div className="banner-pass">{msg}</div>}
      {err && <div className="banner-error">{err}</div>}

      <div className="panel overflow-x-auto">
        {loading ? (
          <div className="p-5 text-sm text-[#475569]">Loading sessions...</div>
        ) : sessions.length === 0 ? (
          <div className="p-6 text-sm text-[#475569]">No sessions recorded.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>IP address</th>
                <th>Browser / device</th>
                <th>Started</th>
                <th>Expires</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => {
                const isRevoked = Boolean(s.revoked_at);
                return (
                  <tr key={s.token_id}>
                    <td className="font-mono text-xs whitespace-nowrap">
                      {s.ip_address || "Unknown"}
                    </td>
                    <td className="text-xs text-[#334155] max-w-xs break-words">
                      <div>{s.user_agent || "Unknown browser"}</div>
                      <div className="text-[#64748b] font-mono mt-0.5">
                        ID: {s.token_id.slice(0, 12)}
                      </div>
                    </td>
                    <td className="text-xs whitespace-nowrap">{formatDate(s.created_at)}</td>
                    <td className="text-xs whitespace-nowrap">{formatDate(s.expires_at)}</td>
                    <td className="whitespace-nowrap space-x-1">
                      {isRevoked ? (
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold border bg-[#fef2f2] text-[#991b1b] border-[#fecaca]">
                          Revoked
                        </span>
                      ) : s.is_current ? (
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold border bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]">
                          Current
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold border bg-[#f8fafc] text-[#334155] border-[#cbd5e1]">
                          Active
                        </span>
                      )}
                      {s.is_new_device && (
                        <span className="inline-block px-2 py-0.5 rounded text-xs font-semibold border bg-[#fffbeb] text-[#92400e] border-[#fde68a]">
                          New device
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      {!isRevoked && (
                        <button
                          type="button"
                          onClick={() => handleRevoke(s.token_id)}
                          disabled={revoking === s.token_id}
                          className="btn-danger"
                        >
                          {revoking === s.token_id ? "Revoking..." : s.is_current ? "Sign out" : "Revoke"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
