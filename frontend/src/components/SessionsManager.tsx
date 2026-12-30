"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Laptop, LogOut, RefreshCw, ShieldCheck } from "lucide-react";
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
      setErr(e.message || "Failed to load sessions");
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
      setMsg(`Session ${tokenId.slice(0, 8)}ΓÇª revoked immediately.`);
      await load();
    } catch (e: any) {
      setErr(e.message || "Failed to revoke session");
    } finally {
      setRevoking(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
            Account Security
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
            Active Device Sessions
          </h1>
          <p className="text-sm text-stone-500 mt-1">
            Review every signed-in browser/device and revoke suspicious sessions instantly.
          </p>
        </div>
        <button onClick={load} className="btn-charcoal px-4 py-2 text-xs inline-flex items-center gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800">{msg}</div>}
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700">{err}</div>}

      <div className="card-elevated overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-stone-500">Loading active sessions...</div>
        ) : sessions.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500">No sessions recorded.</div>
        ) : (
          <div className="divide-y divide-stone-200">
            {sessions.map((s) => {
              const isRevoked = Boolean(s.revoked_at);
              return (
                <div key={s.token_id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0 max-w-2xl">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isRevoked ? "bg-stone-100 text-stone-400" : s.is_current ? "bg-emerald-50 text-emerald-700" : "bg-orange-50 text-[#E85527]"}`}>
                      <Laptop className="w-5 h-5" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-bold text-[#1F2421]">
                          {s.ip_address || "Unknown IP"}
                        </span>
                        {s.is_current && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3" /> Current Device
                          </span>
                        )}
                        {s.is_new_device && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" /> New Device Alert
                          </span>
                        )}
                        {isRevoked && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                            Revoked
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-600 truncate">{s.user_agent || "Unknown browser"}</div>
                      <div className="text-[11px] text-stone-400 font-mono">
                        ID: {s.token_id.slice(0, 12)}ΓÇª ┬╖ Started {formatDate(s.created_at)} ┬╖ Expires {formatDate(s.expires_at)}
                      </div>
                    </div>
                  </div>
                  {!isRevoked && (
                    <button
                      onClick={() => handleRevoke(s.token_id)}
                      disabled={revoking === s.token_id}
                      className="px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      {revoking === s.token_id ? "Revoking..." : s.is_current ? "Sign Out Here" : "Revoke"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
