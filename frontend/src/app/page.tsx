"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Logo } from "@/components/Logo";
import { apiFetch } from "@/lib/api";

interface PublicStats {
  tenders_active: number;
  vendors_registered: number;
  bids_verified: number;
  evidence_proofs: number;
}

export default function LandingPage() {
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [statsError, setStatsError] = useState(false);

  useEffect(() => {
    apiFetch<PublicStats>("/api/analytics/public-stats")
      .then((d) => setStats(d))
      .catch(() => setStatsError(true));
  }, []);

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <header className="border-b border-[#cbd5e1] bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Logo subtitle="Procurement Verification Portal" />
          <nav className="flex items-center gap-3 text-sm" aria-label="Portal sign in">
            <Link href="/vendor/login" className="btn-secondary text-sm py-1.5 px-3">
              Vendor sign in
            </Link>
            <Link href="/govt/login" className="btn-primary text-sm py-1.5 px-3">
              Officer sign in
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-8">
        <section className="space-y-2 border-b border-[#e2e8f0] pb-6">
          <h1 className="text-2xl font-semibold text-[#0f172a]">
            TenderLens procurement verification portal
          </h1>
          <p className="text-sm text-[#334155] max-w-2xl">
            A dual-portal system for vendor document verification, expiry tracking, tender rule extraction,
            and auditable bid evaluation. Official bids must still be submitted on GeM, CPPP, or the
            relevant government portal.
          </p>
        </section>

        <section aria-label="Portals" className="grid md:grid-cols-2 gap-5">
          <div className="panel p-5 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <h2 className="text-base font-semibold text-[#0f172a]">Vendor portal</h2>
              <p className="text-sm text-[#475569]">
                For registered suppliers and MSEs preparing to bid on government tenders.
              </p>
              <ul className="list-disc pl-5 text-sm text-[#334155] space-y-1.5">
                <li>Register with email OTP verification and manage active device sessions.</li>
                <li>Upload compliance documents (PDF, JPG, or PNG) and confirm extracted dates.</li>
                <li>Receive in-app and email alerts before documents expire (60, 30, 7, and 0 days).</li>
                <li>View tenders with official apply links, submit bid references, and review failed-check feedback.</li>
              </ul>
            </div>
            <div>
              <Link href="/vendor/login" className="btn-primary w-full sm:w-auto">
                Open vendor portal
              </Link>
            </div>
          </div>

          <div className="panel p-5 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <h2 className="text-base font-semibold text-[#0f172a]">Government evaluation portal</h2>
              <p className="text-sm text-[#475569]">
                For authorised procurement and evaluation officers.
              </p>
              <ul className="list-disc pl-5 text-sm text-[#334155] space-y-1.5">
                <li>Publish tenders with NIT documents and extract explicitly stated compliance rules.</li>
                <li>Edit and confirm rules before evaluation unlocks (no automatic confirmation).</li>
                <li>Review verification findings, evidence records, collusion links, and price deviations.</li>
                <li>Override checks only with a written reason and proof file; record final decisions.</li>
              </ul>
            </div>
            <div>
              <Link href="/govt/login" className="btn-primary w-full sm:w-auto">
                Open officer portal
              </Link>
            </div>
          </div>
        </section>

        <section aria-label="System record summary" className="space-y-2">
          <h2 className="text-base font-semibold text-[#0f172a]">Current system records</h2>
          {statsError ? (
            <div className="banner-warning text-sm">
              Live record counts are currently unavailable from the API server.
            </div>
          ) : (
            <div className="panel overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Tenders</th>
                    <th>Registered vendors</th>
                    <th>Submitted bids</th>
                    <th>Saved evidence files</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-semibold tabular-nums">{stats ? stats.tenders_active : "—"}</td>
                    <td className="font-semibold tabular-nums">{stats ? stats.vendors_registered : "—"}</td>
                    <td className="font-semibold tabular-nums">{stats ? stats.bids_verified : "—"}</td>
                    <td className="font-semibold tabular-nums">{stats ? stats.evidence_proofs : "—"}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[#e2e8f0] bg-[#f8fafc]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 text-xs text-[#475569] flex flex-wrap items-center justify-between gap-2">
          <span>TenderLens procurement verification system</span>
          <span>Evaluation rules decide outcomes. Officers approve final awards.</span>
        </div>
      </footer>
    </div>
  );
}
