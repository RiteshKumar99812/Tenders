"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bell, CheckCheck, RefreshCw } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate } from "@/lib/api";
import { NotificationItem } from "@/lib/types";

export default function VendorNotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState("");

  async function load() {
    const data = await apiFetch<NotificationItem[]>("/api/notifications/");
    setItems(data);
  }

  useEffect(() => {
    load();
  }, []);

  async function runScan() {
    setScanning(true);
    setScanMsg("");
    try {
      const r = await apiFetch<{ in_app_sent: number; emails_sent: number }>(
        "/api/notifications/scan-expiries",
        { method: "POST" }
      );
      setScanMsg(`Expiry scan complete ΓÇö ${r.in_app_sent} in-app alert(s) and ${r.emails_sent} email(s) sent.`);
      await load();
    } finally {
      setScanning(false);
    }
  }

  async function markAll() {
    await apiFetch("/api/notifications/read-all", { method: "POST" });
    await load();
  }

  async function markOne(id: number) {
    await apiFetch(`/api/notifications/${id}/read`, { method: "POST" });
    await load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
            Document Expiry & Bid Alerts
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
            Notifications Center
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={runScan}
            disabled={scanning}
            className="btn-ember px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} />
            Scan Document Expiries
          </button>
          <button
            onClick={markAll}
            className="btn-charcoal px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark All Read
          </button>
        </div>
      </div>

      {scanMsg && (
        <div className="text-xs bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-2.5">
          {scanMsg}
        </div>
      )}

      <div className="space-y-3">
        {items.length === 0 ? (
          <div className="card-elevated p-8 text-center text-sm text-stone-500">
            No notifications yet.
          </div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`card-elevated p-5 flex flex-wrap items-start justify-between gap-3 ${
                !n.is_read ? "border-l-4 border-l-[#E85527]" : "opacity-80"
              }`}
            >
              <div className="space-y-1 max-w-2xl">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#E85527]" />
                  <StatusBadge status={n.severity} />
                  <span className="text-[11px] text-stone-400">
                    {formatDate(n.created_at)}
                  </span>
                </div>
                <div className="text-sm font-bold text-[#1F2421]">{n.title}</div>
                <p className="text-xs text-stone-600">{n.message}</p>
              </div>
              <div className="flex items-center gap-2">
                {n.link_url && (
                  <Link
                    href={n.link_url}
                    className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-800"
                  >
                    Open
                  </Link>
                )}
                {!n.is_read && (
                  <button
                    onClick={() => markOne(n.id)}
                    className="text-xs font-semibold text-[#E85527] hover:underline"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
