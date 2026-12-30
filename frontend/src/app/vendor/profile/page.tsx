"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate, formatINR } from "@/lib/api";

export default function VendorProfilePage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showExpForm, setShowExpForm] = useState(false);
  const [expForm, setExpForm] = useState({
    project_title: "",
    client_department: "",
    contract_value_lakhs: "",
    completion_year: "2025",
    work_order_ref: "",
  });

  async function load() {
    setLoading(true);
    setError("");
    try {
      const d = await apiFetch("/api/vendor/profile");
      setData(d);
    } catch (e: any) {
      setError(e.message || "Failed to load vendor profile.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleAddExp(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/vendor/experiences", {
        method: "POST",
        body: JSON.stringify({
          ...expForm,
          contract_value_lakhs: Number(expForm.contract_value_lakhs || 0),
          completion_year: Number(expForm.completion_year || 2025),
        }),
      });
      setShowExpForm(false);
      setExpForm({
        project_title: "",
        client_department: "",
        contract_value_lakhs: "",
        completion_year: "2025",
        work_order_ref: "",
      });
      await load();
    } catch (err: any) {
      setError(err.message || "Failed to save project.");
    }
  }

  async function handleDelExp(id: number) {
    try {
      await apiFetch(`/api/vendor/experiences/${id}`, { method: "DELETE" });
      await load();
    } catch (err: any) {
      setError(err.message || "Failed to delete project.");
    }
  }

  if (loading) {
    return <p className="text-sm text-[#475569]">Loading vendor profile...</p>;
  }
  if (error && !data) {
    return <div className="banner-error">{error}</div>;
  }

  const p = data.profile;
  const exps = data.experiences || [];
  const history = data.bid_history || [];
  const roadmap = data.improvement_roadmap || [];
  const stats = data.stats || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#e2e8f0] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold text-[#0f172a]">{p.company_name}</h1>
            <StatusBadge status={p.verification_status} />
            {p.is_msme && (
              <span className="px-2 py-0.5 rounded text-xs font-semibold border border-[#cbd5e1] bg-[#f8fafc] text-[#334155]">
                MSME
              </span>
            )}
          </div>
          {p.headline && <p className="text-sm text-[#475569] mt-0.5">{p.headline}</p>}
        </div>
        <Link href={`/vendors/${p.id}`} className="btn-secondary">
          Public profile
        </Link>
      </div>

      {error && <div className="banner-error">{error}</div>}

      <div className="panel overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr>
              <th>GSTIN / CIN</th>
              <th>Location</th>
              <th>Annual turnover</th>
              <th>Category</th>
              <th>Readiness score</th>
              <th>Bids (qualified)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="font-mono text-xs">
                <div>{p.gstin || "Not provided"}</div>
                <div className="text-[#475569]">{p.cin || "—"}</div>
              </td>
              <td className="text-sm">
                {p.city || "—"}, {p.state || "—"}
              </td>
              <td className="tabular-nums">₹{p.annual_turnover_lakhs} lakh</td>
              <td>{p.category}</td>
              <td className="font-semibold tabular-nums">{p.readiness_score}%</td>
              <td className="tabular-nums">
                {stats.total_bids ?? 0} ({stats.qualified ?? 0})
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#0f172a]">
            Failed checks and improvement advice
          </h2>
          <Link href="/vendor/documents" className="text-xs font-semibold text-[#0f2942] underline">
            Open documents
          </Link>
        </div>
        <div className="panel overflow-x-auto">
          {roadmap.length === 0 ? (
            <div className="p-5 text-sm text-[#475569]">
              No failed or flagged bid checks recorded.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tender</th>
                  <th>Status</th>
                  <th>Source / model</th>
                  <th>Issues from bid checks</th>
                  <th>Recommended actions</th>
                </tr>
              </thead>
              <tbody>
                {roadmap.map((item: any) => (
                  <tr key={item.bid_id}>
                    <td>
                      <div className="font-mono text-xs text-[#475569]">{item.tender_ref}</div>
                      <div className="font-medium">{item.tender_title}</div>
                    </td>
                    <td>
                      <div className="space-y-1">
                        <StatusBadge status={item.status} />
                        {item.fallback_used && (
                          <div className="text-xs font-semibold text-[#92400e] bg-[#fffbeb] border border-[#fde68a] rounded px-1.5 py-0.5 inline-block">
                            Local fallback used
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="text-xs font-mono text-[#475569]">
                      {item.provider_used || "—"}
                    </td>
                    <td className="text-sm text-[#991b1b] max-w-xs">
                      {(item.feedback?.issues || []).length > 0 ? (
                        <ul className="list-disc pl-4 space-y-1">
                          {item.feedback.issues.map((iss: string, idx: number) => (
                            <li key={idx}>{iss}</li>
                          ))}
                        </ul>
                      ) : (
                        <span className="text-[#475569]">{item.feedback?.summary}</span>
                      )}
                    </td>
                    <td className="text-sm max-w-xs">
                      <ol className="list-decimal pl-4 space-y-1">
                        {(item.feedback?.recommended_actions || []).map((act: string, idx: number) => (
                          <li key={idx}>{act}</li>
                        ))}
                      </ol>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#0f172a]">Past work orders</h2>
          <button type="button" onClick={() => setShowExpForm(!showExpForm)} className="btn-secondary text-xs">
            {showExpForm ? "Close form" : "Add project"}
          </button>
        </div>

        {showExpForm && (
          <form onSubmit={handleAddExp} className="panel p-4 space-y-3 bg-[#f8fafc]">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label htmlFor="ex-title" className="field-label">Project title</label>
                <input id="ex-title" required value={expForm.project_title} onChange={(e) => setExpForm({ ...expForm, project_title: e.target.value })} className="field-input" />
              </div>
              <div>
                <label htmlFor="ex-dept" className="field-label">Client department</label>
                <input id="ex-dept" required value={expForm.client_department} onChange={(e) => setExpForm({ ...expForm, client_department: e.target.value })} className="field-input" />
              </div>
              <div>
                <label htmlFor="ex-val" className="field-label">Contract value (INR lakh)</label>
                <input id="ex-val" type="number" value={expForm.contract_value_lakhs} onChange={(e) => setExpForm({ ...expForm, contract_value_lakhs: e.target.value })} className="field-input" />
              </div>
              <div>
                <label htmlFor="ex-yr" className="field-label">Completion year</label>
                <input id="ex-yr" type="number" value={expForm.completion_year} onChange={(e) => setExpForm({ ...expForm, completion_year: e.target.value })} className="field-input" />
              </div>
              <div>
                <label htmlFor="ex-ref" className="field-label">Work order reference</label>
                <input id="ex-ref" value={expForm.work_order_ref} onChange={(e) => setExpForm({ ...expForm, work_order_ref: e.target.value })} className="field-input font-mono" />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowExpForm(false)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary">Save project</button>
            </div>
          </form>
        )}

        <div className="panel overflow-x-auto">
          {exps.length === 0 ? (
            <div className="p-5 text-sm text-[#475569]">No past work orders added yet.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Client department</th>
                  <th>Year</th>
                  <th>Contract value</th>
                  <th>Reference</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {exps.map((e: any) => (
                  <tr key={e.id}>
                    <td className="font-medium">{e.project_title}</td>
                    <td>{e.client_department}</td>
                    <td className="tabular-nums">{e.completion_year}</td>
                    <td className="tabular-nums">₹{e.contract_value_lakhs} lakh</td>
                    <td className="font-mono text-xs">{e.work_order_ref || "—"}</td>
                    <td>
                      <button type="button" onClick={() => handleDelExp(e.id)} className="btn-danger text-xs px-2.5 py-1">
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-[#0f172a]">Bid history</h2>
        <div className="panel overflow-x-auto">
          {history.length === 0 ? (
            <div className="p-5 text-sm text-[#475569]">No bids submitted yet.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Tender</th>
                  <th>Quoted price</th>
                  <th>Technical score</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th>Officer reason</th>
                </tr>
              </thead>
              <tbody>
                {history.map((b: any) => (
                  <tr key={b.bid_id}>
                    <td className="font-mono text-xs whitespace-nowrap">{b.tender_ref}</td>
                    <td className="font-medium">{b.tender_title}</td>
                    <td className="font-mono text-xs whitespace-nowrap">{formatINR(b.quoted_price)}</td>
                    <td className="tabular-nums">{b.technical_score}/100</td>
                    <td><StatusBadge status={b.status} label={b.rank_label || undefined} /></td>
                    <td className="text-xs whitespace-nowrap">{formatDate(b.submitted_at)}</td>
                    <td className="text-xs text-[#334155] max-w-xs">{b.officer_reason || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
