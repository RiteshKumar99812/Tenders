"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate } from "@/lib/api";
import { NotificationItem } from "@/lib/types";

export default function VendorNotificationsPage() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [scanMsg, setScanMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    setLoading(true);
    try {
      const data = await apiFetch<NotificationItem[]>("/api/notifications/");
      setItems(data);
    } catch (e: any) {
      setErr(e.message || "Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function runScan() {
    setScanning(true);
    setScanMsg("");
    setErr("");
    try {
      const r = await apiFetch<{ in_app_sent: number; emails_sent: number }>(
        "/api/notifications/scan-expiries",
        { method: "POST" }
      );
      setScanMsg(`Expiry check complete: ${r.in_app_sent} in-app alert(s), ${r.emails_sent} email(s) sent.`);
      await load();
    } catch (e: any) {
      setErr(e.message || "Expiry check failed.");
    } finally {
      setScanning(false);
    }
  }

  async function markAll() {
    setErr("");
    try {
      await apiFetch("/api/notifications/read-all", { method: "POST" });
      await load();
    } catch (e: any) {
      setErr(e.message || "Action failed.");
    }
  }

  async function markOne(id: number) {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: "POST" });
      await load();
    } catch (e: any) {
      setErr(e.message || "Action failed.");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div>
          <h1 className="text-[22px] font-semibold text-[#0f172a]">Expiry alerts</h1>
          <p className="text-sm text-[#475569] mt-0.5">
            In-app and email alerts for expiring documents (60, 30, 7, and 0 days) and bid updates.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={runScan} disabled={scanning} className="btn-primary">
            {scanning ? "Checking..." : "Check expiries"}
          </button>
          <button type="button" onClick={markAll} className="btn-secondary">
            Mark all read
          </button>
        </div>
      </div>

      {scanMsg && <div className="banner-pass">{scanMsg}</div>}
      {err && <div className="banner-error">{err}</div>}

      <div className="panel overflow-x-auto">
        {loading ? (
          <div className="p-5 text-sm text-[#475569]">Loading alerts...</div>
        ) : items.length === 0 ? (
          <div className="p-6 text-sm text-[#475569]">No notifications yet.</div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Severity</th>
                <th>Alert</th>
                <th>Message</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {items.map((n) => (
                <tr key={n.id}>
                  <td className="text-xs whitespace-nowrap">{formatDate(n.created_at)}</td>
                  <td><StatusBadge status={n.severity} /></td>
                  <td className="font-medium">{n.title}</td>
                  <td className="text-sm text-[#334155] max-w-md">{n.message}</td>
                  <td className="text-xs whitespace-nowrap">
                    {n.is_read ? "Read" : <strong className="text-[#0f2942]">Unread</strong>}
                  </td>
                  <td className="whitespace-nowrap space-x-2 text-xs">
                    {n.link_url && (
                      <Link href={n.link_url} className="font-semibold text-[#0f2942] underline">
                        Open
                      </Link>
                    )}
                    {!n.is_read && (
                      <button type="button" onClick={() => markOne(n.id)} className="font-semibold text-[#334155] underline cursor-pointer">
                        Mark read
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
