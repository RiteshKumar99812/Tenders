"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Award, Building2, CheckCircle2, MapPin } from "lucide-react";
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
    <div className="min-h-screen deck-grid">
      <header className="bg-white/90 border-b border-stone-200 px-6 h-16 flex items-center justify-between max-w-6xl mx-auto">
        <Logo subtitle="Verified Vendor Profile" />
        <Link
          href="/"
          className="text-xs font-semibold text-stone-600 hover:text-[#1F2421] inline-flex items-center gap-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Home
        </Link>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-6">
        {error && (
          <div className="card-elevated p-6 text-sm text-red-700 space-y-2">
            <div>{error}</div>
            <div className="flex gap-3 text-xs font-semibold">
              <Link href="/vendor/login" className="text-[#E85527] hover:underline">Vendor Sign In</Link>
              <Link href="/govt/login" className="text-stone-700 hover:underline">Officer Sign In</Link>
            </div>
          </div>
        )}
        {!data && !error && (
          <div className="text-sm text-stone-500">Loading verified profile...</div>
        )}
        {data && (
          <>
            <div className="card-elevated overflow-hidden">
              <div className="h-24 bg-gradient-to-r from-[#1F2421] to-[#E85527]/80" />
              <div className="px-6 pb-6 -mt-8">
                <div className="flex flex-wrap items-end gap-4">
                  <div className="w-16 h-16 rounded-2xl bg-white border-4 border-white shadow flex items-center justify-center text-[#E85527]">
                    <Building2 className="w-8 h-8" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h1 className="text-2xl font-extrabold text-[#1F2421]">
                        {data.profile.company_name}
                      </h1>
                      <StatusBadge status={data.profile.verification_status} />
                    </div>
                    <p className="text-sm text-stone-600">{data.profile.headline}</p>
                    <p className="text-xs text-stone-500 mt-1 inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#E85527]" />
                      {data.profile.city}, {data.profile.state}
                      {data.profile.gstin && (
                        <>
                          {" "}· GSTIN: <span className="font-mono">{data.profile.gstin}</span>
                        </>
                      )}
                      {data.is_redacted && (
                        <span className="ml-2 px-2 py-0.5 rounded bg-stone-100 border border-stone-200 text-[10px] font-semibold text-stone-600">
                          Sensitive details hidden (officer/owner only)
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                {data.profile.about && (
                  <p className="mt-4 text-sm text-stone-600">{data.profile.about}</p>
                )}

                <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-xl bg-stone-50 p-3 border border-stone-200">
                    <div className="text-stone-400">Readiness</div>
                    <div className="text-xl font-extrabold text-[#E85527]">
                      {data.profile.readiness_score}%
                    </div>
                  </div>
                  <div className="rounded-xl bg-stone-50 p-3 border border-stone-200">
                    <div className="text-stone-400">Qualified / Won</div>
                    <div className="text-xl font-extrabold text-emerald-700">
                      {data.track_record.qualified_or_won}
                    </div>
                  </div>
                  <div className="rounded-xl bg-stone-50 p-3 border border-stone-200">
                    <div className="text-stone-400">Disqualified</div>
                    <div className="text-xl font-extrabold text-red-700">
                      {data.track_record.disqualified}
                    </div>
                  </div>
                  <div className="rounded-xl bg-stone-50 p-3 border border-stone-200">
                    <div className="text-stone-400">Avg Tech Score</div>
                    <div className="text-xl font-extrabold text-[#1F2421]">
                      {data.track_record.avg_tech_score}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="card-elevated p-6 space-y-3">
                <h2 className="text-base font-extrabold text-[#1F2421] inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Verified Credentials
                </h2>
                {data.verified_credentials.map((c: any) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 p-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#1F2421]">{c.title}</div>
                      <div className="text-stone-500 font-mono">
                        {c.doc_number ? `${c.doc_number} · ` : ""}Exp: {formatDate(c.expiry_date)}
                      </div>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>

              <div className="card-elevated p-6 space-y-3">
                <h2 className="text-base font-extrabold text-[#1F2421] inline-flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#E85527]" />
                  Experience Timeline
                </h2>
                {data.experiences.map((e: any) => (
                  <div key={e.id} className="rounded-xl border border-stone-200 p-3 text-xs">
                    <div className="font-bold text-[#1F2421]">{e.project_title}</div>
                    <div className="text-stone-600">
                      {e.client_department} · {e.completion_year} · ₹{e.contract_value_lakhs}L
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
