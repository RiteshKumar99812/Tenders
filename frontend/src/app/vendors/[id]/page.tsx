"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Logo } from "@/components/Logo";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate } from "@/lib/api";

export default function PublicVendorProfilePage() {
  const params = useParams();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!params?.id) return;
    apiFetch(`/api/vendor/public/${params.id}`)
      .then((d) => setData(d))
      .catch((e) => setError(e.message));
  }, [params?.id]);

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-[#cbd5e1] bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between">
          <Logo subtitle="Vendor profile" />
          <Link href="/" className="text-sm font-medium text-[#0f2942] underline">
            Home
          </Link>
        </div>
      </header>

      <main id="main-content" className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {error && (
          <div className="banner-error space-y-2">
            <div>{error}</div>
            <div className="flex gap-4 text-xs font-semibold">
              <Link href="/vendor/login" className="underline text-[#991b1b]">Vendor sign in</Link>
              <Link href="/govt/login" className="underline text-[#991b1b]">Officer sign in</Link>
            </div>
          </div>
        )}
        {!data && !error && (
          <p className="text-sm text-[#475569]">Loading vendor profile...</p>
        )}
        {data && (
          <>
            <div className="border-b border-[#e2e8f0] pb-4 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-[22px] font-semibold text-[#0f172a]">
                  {data.profile.company_name}
                </h1>
                <StatusBadge status={data.profile.verification_status} />
              </div>
              {data.profile.headline && (
                <p className="text-sm text-[#475569]">{data.profile.headline}</p>
              )}
              {data.is_redacted && (
                <div className="banner-neutral text-xs mt-2">
                  PAN, phone, GSTIN, address, directors, turnover, and document numbers are visible only to evaluation officers and the account owner.
                </div>
              )}
            </div>

            <div className="panel overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Location</th>
                    <th>Category</th>
                    {data.profile.gstin && <th>GSTIN</th>}
                    {data.profile.pan && <th>PAN</th>}
                    <th>Readiness</th>
                    <th>Qualified / won</th>
                    <th>Disqualified</th>
                    <th>Avg tech score</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{data.profile.city || "—"}, {data.profile.state || "—"}</td>
                    <td>{data.profile.category}</td>
                    {data.profile.gstin && <td className="font-mono text-xs">{data.profile.gstin}</td>}
                    {data.profile.pan && <td className="font-mono text-xs">{data.profile.pan}</td>}
                    <td className="tabular-nums">{data.profile.readiness_score}%</td>
                    <td className="tabular-nums">{data.track_record.qualified_or_won}</td>
                    <td className="tabular-nums">{data.track_record.disqualified}</td>
                    <td className="tabular-nums">{data.track_record.avg_tech_score}</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#0f172a]">Credentials</h2>
              <div className="panel overflow-x-auto">
                {data.verified_credentials.length === 0 ? (
                  <div className="p-5 text-sm text-[#475569]">No credentials uploaded.</div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Title</th>
                        <th>Type</th>
                        {!data.is_redacted && <th>Document number</th>}
                        <th>Expiry date</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.verified_credentials.map((c: any) => (
                        <tr key={c.id}>
                          <td className="font-medium">{c.title}</td>
                          <td className="text-xs">{c.doc_type.replace(/_/g, " ")}</td>
                          {!data.is_redacted && (
                            <td className="font-mono text-xs">{c.doc_number || "—"}</td>
                          )}
                          <td className="text-xs">{formatDate(c.expiry_date)}</td>
                          <td>
                            <div className="flex items-center gap-1.5">
                              <StatusBadge status={c.status} />
                              {c.is_simulated && (
                                <span className="text-xs font-bold text-[#991b1b]">SIMULATED</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section className="space-y-2">
              <h2 className="text-base font-semibold text-[#0f172a]">Experience</h2>
              <div className="panel overflow-x-auto">
                {data.experiences.length === 0 ? (
                  <div className="p-5 text-sm text-[#475569]">No past work orders listed.</div>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Project</th>
                        <th>Client department</th>
                        <th>Year</th>
                        <th>Contract value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.experiences.map((e: any) => (
                        <tr key={e.id}>
                          <td className="font-medium">{e.project_title}</td>
                          <td>{e.client_department}</td>
                          <td className="tabular-nums">{e.completion_year}</td>
                          <td className="tabular-nums">₹{e.contract_value_lakhs} lakh</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
