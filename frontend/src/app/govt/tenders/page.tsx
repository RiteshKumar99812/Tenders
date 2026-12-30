"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, PlusCircle } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate } from "@/lib/api";
import { Tender } from "@/lib/types";

export default function GovtTendersListPage() {
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Tender[]>("/api/tenders/")
      .then((d) => setTenders(d))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
            Procurement Portfolio
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
            Tenders & Evaluation Workbench
          </h1>
        </div>
        <Link
          href="/govt/tenders/new"
          className="btn-ember px-4 py-2.5 text-sm inline-flex items-center gap-2"
        >
          <PlusCircle className="w-4 h-4" /> New Tender / Upload NIT
        </Link>
      </div>

      {loading ? (
        <div className="text-sm text-stone-500">Loading tenders...</div>
      ) : (
        <div className="grid gap-4">
          {tenders.map((t) => (
            <div key={t.id} className="card-elevated p-6 flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-2xl space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#232624] text-white text-[10px] font-bold">
                    {t.portal_name}
                  </span>
                  <span className="font-mono text-xs text-stone-500">{t.tender_ref}</span>
                  <StatusBadge status={t.status} />
                  <StatusBadge status={t.evaluation_method} />
                </div>
                <h2 className="text-lg font-extrabold text-[#1F2421]">{t.title}</h2>
                <div className="text-xs text-stone-500">
                  {t.department} · {t.rules?.length || 0} rules · {t.bid_count} bids · Deadline{" "}
                  {formatDate(t.submission_deadline)}
                </div>
                <a
                  href={t.official_apply_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#E85527] hover:underline"
                >
                  Official {t.portal_name} link <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <Link
                href={`/govt/tenders/${t.id}`}
                className="btn-charcoal px-4 py-2.5 text-sm inline-flex items-center gap-2"
              >
                Open Workbench <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
