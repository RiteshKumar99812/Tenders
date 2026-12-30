"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ProofModal } from "@/components/ProofModal";
import { StatusBadge } from "@/components/StatusBadge";
import { API_BASE, apiFetch, formatDate, formatINR } from "@/lib/api";
import { getToken } from "@/lib/auth";
import { Bid, Tender, VerificationCheck } from "@/lib/types";

export default function EvaluationWorkbenchPage() {
  const params = useParams();
  const tenderId = Number(params?.id);

  const [tender, setTender] = useState<Tender | null>(null);
  const [bids, setBids] = useState<Bid[]>([]);
  const [running, setRunning] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [uploadingNit, setUploadingNit] = useState(false);
  const [serverMode, setServerMode] = useState<string>("demo");
  const [selectedCheck, setSelectedCheck] = useState<VerificationCheck | null>(null);
  const [decisionBid, setDecisionBid] = useState<Bid | null>(null);
  const [decForm, setDecForm] = useState({ decision: "APPROVED", reason: "" });
  const [expandedBids, setExpandedBids] = useState<Record<number, boolean>>({});
  const [showAddRule, setShowAddRule] = useState(false);
  const [newRule, setNewRule] = useState({
    rule_code: "R-NEW",
    rule_type: "DOC_REQUIRED",
    title: "",
    required_value: "",
    is_mandatory: true,
    weight: 10,
  });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!tenderId) return;
    setLoading(true);
    try {
      const [t, ev, cfg] = await Promise.all([
        apiFetch<Tender>(`/api/tenders/${tenderId}`),
        apiFetch<{ bids: Bid[] }>(`/api/evaluation/tenders/${tenderId}/bids`),
        apiFetch<{ verification_mode: string }>("/auth/login-config").catch(() => ({ verification_mode: "demo" })),
      ]);
      setTender(t);
      setBids(ev.bids || []);
      setServerMode(cfg.verification_mode || "demo");
    } catch (e: any) {
      setErr(e.message || "Failed to load evaluation workbench.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [tenderId]);

  async function confirmChecklist() {
    setConfirming(true);
    setErr("");
    try {
      await apiFetch(`/api/tenders/${tenderId}/confirm-checklist`, { method: "POST" });
      setMsg("Checklist confirmed by officer.");
      await load();
    } catch (e: any) {
      setErr(e.message || "Could not confirm checklist.");
    } finally {
      setConfirming(false);
    }
  }

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    try {
      await apiFetch(`/api/tenders/${tenderId}/rules`, {
        method: "POST",
        body: JSON.stringify(newRule),
      });
      setShowAddRule(false);
      setNewRule({
        rule_code: `R${(tender?.rules.length || 0) + 1}`,
        rule_type: "DOC_REQUIRED",
        title: "",
        required_value: "",
        is_mandatory: true,
        weight: 10,
      });
      await load();
    } catch (e: any) {
      setErr(e.message || "Failed to add rule.");
    }
  }

  async function handleDeleteRule(ruleId: number) {
    setErr("");
    try {
      await apiFetch(`/api/tenders/${tenderId}/rules/${ruleId}`, { method: "DELETE" });
      await load();
    } catch (e: any) {
      setErr(e.message || "Failed to delete rule.");
    }
  }

  async function handleUploadNit(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingNit(true);
    setErr("");
    setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const updated = await apiFetch<Tender>(`/api/tenders/${tenderId}/upload-nit`, {
        method: "POST",
        body: fd,
      });
      setMsg(
        updated.ai_fallback_used
          ? `NIT uploaded. Local fallback used (${updated.ai_error || "AI unavailable"}). Review and confirm rules.`
          : `NIT uploaded and ${updated.rules.length} rule(s) extracted via ${updated.ai_model_used}. Review and confirm rules.`
      );
      await load();
    } catch (err: any) {
      setErr(err.message || "NIT upload failed.");
    } finally {
      setUploadingNit(false);
      e.target.value = "";
    }
  }

  async function runPipeline() {
    setRunning(true);
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/api/evaluation/tenders/${tenderId}/run`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      setMsg("Evaluation completed.");
      await load();
    } catch (e: any) {
      setErr(e.message || "Evaluation could not run.");
    } finally {
      setRunning(false);
    }
  }

  async function submitDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!decisionBid) return;
    setErr("");
    try {
      await apiFetch(`/api/evaluation/bids/${decisionBid.id}/decision`, {
        method: "POST",
        body: JSON.stringify(decForm),
      });
      setDecisionBid(null);
      setDecForm({ decision: "APPROVED", reason: "" });
      setMsg("Officer decision recorded and vendor notified.");
      await load();
    } catch (e: any) {
      setErr(e.message || "Failed to record decision.");
    }
  }

  async function downloadPdf() {
    const token = getToken();
    const res = await fetch(`${API_BASE}/api/evaluation/tenders/${tenderId}/report-pdf`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      setErr(`Could not export PDF report (HTTP ${res.status}).`);
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `TenderLens_${tender?.tender_ref || tenderId}_Report.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function toggleBid(bidId: number) {
    setExpandedBids((prev) => ({ ...prev, [bidId]: !prev[bidId] }));
  }

  if (loading) {
    return <p className="text-sm text-[#475569]">Loading evaluation workbench...</p>;
  }
  if (!tender) {
    return <div className="banner-error">{err || "Tender not found."}</div>;
  }

  const anySimulated =
    tender.verification_mode_used === "demo" ||
    serverMode === "demo" ||
    bids.some((b) => b.checks.some((c) => c.is_simulated));

  return (
    <div className="space-y-6">
      {anySimulated && (
        <div className="banner-error font-semibold" role="alert">
          SIMULATED — Demo verification mode is active. Checks marked SIMULATED were not verified on live government registries.
        </div>
      )}

      <div className="border-b border-[#e2e8f0] pb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
            <span className="font-mono">{tender.tender_ref}</span>
            <span>{tender.portal_name}</span>
            <StatusBadge status={tender.status} />
            <span className="font-semibold text-[#0f172a]">{tender.evaluation_method}</span>
          </div>
          <h1 className="text-[22px] font-semibold text-[#0f172a]">{tender.title}</h1>
          <div className="text-xs text-[#475569] space-x-3">
            <span>{tender.department}</span>
            <span>Deadline: {formatDate(tender.submission_deadline)}</span>
            <a
              href={tender.official_apply_url}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[#0f2942] underline"
            >
              Official apply link
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={runPipeline}
            disabled={running || !tender.checklist_confirmed || bids.length === 0}
            className="btn-primary"
          >
            {running
              ? "Evaluating..."
              : serverMode === "demo"
              ? "Run evaluation (DEMO)"
              : "Run evaluation"}
          </button>
          <button type="button" onClick={downloadPdf} className="btn-secondary">
            Export PDF
          </button>
        </div>
      </div>

      {msg && <div className="banner-pass" role="status">{msg}</div>}
      {err && <div className="banner-error" role="alert">{err}</div>}

      {tender.ai_summary && (
        <div className="banner-neutral space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#334155]">
            <span>Summary ({tender.ai_model_used || "Local"})</span>
            {tender.ai_fallback_used && (
              <span className="px-1.5 py-0.5 rounded bg-[#fffbeb] border border-[#fde68a] text-[#92400e]">
                Local fallback used
              </span>
            )}
          </div>
          <p className="text-sm text-[#0f172a]">{tender.ai_summary}</p>
          {tender.ai_error && (
            <p className="text-xs text-[#92400e]">Provider error: {tender.ai_error}</p>
          )}
        </div>
      )}

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#0f172a]">
            Compliance rules ({tender.rules.length})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <label className="btn-secondary text-xs py-1.5 px-3 cursor-pointer">
              {uploadingNit ? "Extracting NIT..." : "Upload NIT PDF"}
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                disabled={uploadingNit}
                onChange={handleUploadNit}
                className="sr-only"
              />
            </label>
            <button type="button" onClick={() => setShowAddRule(!showAddRule)} className="btn-secondary text-xs py-1.5 px-3">
              {showAddRule ? "Close form" : "Add rule"}
            </button>
            {tender.checklist_confirmed ? (
              <StatusBadge status="APPROVED" label="Checklist confirmed" />
            ) : (
              <button
                type="button"
                onClick={confirmChecklist}
                disabled={confirming || tender.rules.length === 0}
                className="btn-primary text-xs py-1.5 px-3"
              >
                {confirming ? "Confirming..." : "Confirm checklist"}
              </button>
            )}
          </div>
        </div>

        {showAddRule && (
          <form onSubmit={handleAddRule} className="panel p-4 bg-[#f8fafc] grid sm:grid-cols-6 gap-2 items-end">
            <div>
              <label htmlFor="nr-code" className="field-label">Code</label>
              <input id="nr-code" required value={newRule.rule_code} onChange={(e) => setNewRule({ ...newRule, rule_code: e.target.value })} className="field-input font-mono text-xs" />
            </div>
            <div>
              <label htmlFor="nr-type" className="field-label">Type</label>
              <select id="nr-type" value={newRule.rule_type} onChange={(e) => setNewRule({ ...newRule, rule_type: e.target.value })} className="field-input text-xs">
                <option value="LICENCE_VALID">LICENCE_VALID</option>
                <option value="GST_ACTIVE">GST_ACTIVE</option>
                <option value="NOT_DEBARRED">NOT_DEBARRED</option>
                <option value="MIN_TURNOVER">MIN_TURNOVER</option>
                <option value="MIN_EXPERIENCE">MIN_EXPERIENCE</option>
                <option value="DOC_REQUIRED">DOC_REQUIRED</option>
                <option value="PRICE_BENCHMARK">PRICE_BENCHMARK</option>
                <option value="NO_COLLUSION">NO_COLLUSION</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="nr-title" className="field-label">Requirement</label>
              <input id="nr-title" required value={newRule.title} onChange={(e) => setNewRule({ ...newRule, title: e.target.value })} className="field-input text-xs" />
            </div>
            <div>
              <label htmlFor="nr-val" className="field-label">Required value</label>
              <input id="nr-val" value={newRule.required_value} onChange={(e) => setNewRule({ ...newRule, required_value: e.target.value })} className="field-input font-mono text-xs" />
            </div>
            <button type="submit" className="btn-primary text-xs py-2">Save rule</button>
          </form>
        )}

        <div className="panel overflow-x-auto">
          {tender.rules.length === 0 ? (
            <div className="p-5 text-sm text-[#475569]">
              No rules added yet. Upload an NIT PDF or add rules manually before confirming.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Type</th>
                  <th>Requirement</th>
                  <th>Required value</th>
                  <th>Mandatory</th>
                  <th>Weight</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {tender.rules.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono text-xs">{r.rule_code}</td>
                    <td className="text-xs">{r.rule_type}</td>
                    <td className="font-medium">{r.title}</td>
                    <td className="font-mono text-xs">{r.required_value || "—"}</td>
                    <td className="text-xs">{r.is_mandatory ? "Yes" : "No"}</td>
                    <td className="tabular-nums text-xs">{r.weight}</td>
                    <td>
                      <button type="button" onClick={() => handleDeleteRule(r.id)} className="btn-danger text-xs px-2 py-1">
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
        <h2 className="text-base font-semibold text-[#0f172a]">
          Bids and verification checks ({bids.length})
        </h2>
        <div className="panel overflow-x-auto">
          {bids.length === 0 ? (
            <div className="p-5 text-sm text-[#475569]">
              No bids submitted yet. Vendors record bid references from the Vendor portal.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Vendor</th>
                  <th>Rank</th>
                  <th>Quoted price</th>
                  <th>Tech / composite</th>
                  <th>Status</th>
                  <th>Officer decision</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {bids.map((b) => {
                  const isOpen = expandedBids[b.id] ?? true;
                  return (
                    <Fragment key={b.id}>
                      <tr>
                        <td>
                          <div className="font-medium">{b.vendor_name}</div>
                          <div className="text-xs text-[#475569] space-x-2">
                            <Link href={`/vendors/${b.vendor_id}`} className="text-[#0f2942] underline">
                              Profile
                            </Link>
                            {b.ai_verdict_summary && <span>{b.ai_verdict_summary}</span>}
                          </div>
                          {b.officer_reason && (
                            <div className="text-xs text-[#334155] mt-1">
                              Officer note: {b.officer_reason}
                            </div>
                          )}
                        </td>
                        <td className="text-xs font-semibold whitespace-nowrap">{b.rank_label || "—"}</td>
                        <td className="font-mono text-xs whitespace-nowrap">{formatINR(b.quoted_price)}</td>
                        <td className="tabular-nums text-xs whitespace-nowrap">
                          {b.technical_score.toFixed(1)} / {b.composite_score.toFixed(1)}
                        </td>
                        <td><StatusBadge status={b.status} /></td>
                        <td className="whitespace-nowrap">
                          {b.officer_decision ? <StatusBadge status={b.officer_decision} /> : <span className="text-xs text-[#475569]">Pending</span>}
                        </td>
                        <td className="whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleBid(b.id)}
                              className="btn-secondary text-xs px-2.5 py-1"
                              aria-expanded={isOpen}
                            >
                              {isOpen ? "Hide checks" : `Show checks (${b.checks.length})`}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDecisionBid(b);
                                setDecForm({
                                  decision: b.status === "QUALIFIED" ? "APPROVED" : "REJECTED",
                                  reason: b.officer_reason || "",
                                });
                              }}
                              className="btn-primary text-xs px-2.5 py-1"
                            >
                              Decide
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isOpen && b.checks.length > 0 && (
                        <tr>
                          <td colSpan={7} className="bg-[#f8fafc] p-3">
                            <div className="border border-[#cbd5e1] rounded bg-white overflow-x-auto">
                              <table className="data-table">
                                <thead>
                                  <tr>
                                    <th>Source / check</th>
                                    <th>Requirement</th>
                                    <th>Finding</th>
                                    <th>Status</th>
                                    <th>Proof</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {b.checks.map((c) => (
                                    <tr key={c.id}>
                                      <td className="text-xs whitespace-nowrap">{c.source_name || c.agent_name}</td>
                                      <td className="text-xs font-medium">{c.requirement_text}</td>
                                      <td className="text-xs text-[#334155] max-w-md">{c.agent_finding}</td>
                                      <td className="whitespace-nowrap">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <StatusBadge status={c.status} />
                                          {c.is_simulated && (
                                            <span className="px-1.5 py-0.5 rounded bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs font-bold">
                                              SIMULATED
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                      <td className="whitespace-nowrap">
                                        <button
                                          type="button"
                                          onClick={() => setSelectedCheck(c)}
                                          className="btn-secondary text-xs px-2 py-1"
                                        >
                                          Upload proof / view
                                        </button>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <ProofModal check={selectedCheck} onClose={() => setSelectedCheck(null)} allowOverride onUpdated={load} />

      {decisionBid && (
        <div
          className="fixed inset-0 z-50 bg-[#0f172a]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="decision-modal-title"
        >
          <form onSubmit={submitDecision} className="bg-white border border-[#cbd5e1] rounded-md max-w-md w-full p-5 space-y-4 shadow-md">
            <h3 id="decision-modal-title" className="text-base font-semibold text-[#0f172a]">
              Record decision: {decisionBid.vendor_name}
            </h3>
            <div>
              <label htmlFor="dec-type" className="field-label">Decision</label>
              <select
                id="dec-type"
                value={decForm.decision}
                onChange={(e) => setDecForm({ ...decForm, decision: e.target.value })}
                className="field-input"
              >
                <option value="APPROVED">Approve / recommend award</option>
                <option value="REJECTED">Reject / disqualify</option>
                <option value="FLAGGED_COMMITTEE">Escalate to committee</option>
              </select>
            </div>
            <div>
              <label htmlFor="dec-reason" className="field-label">Written reason (sent to vendor and audit log)</label>
              <textarea
                id="dec-reason"
                rows={3}
                required
                minLength={5}
                value={decForm.reason}
                onChange={(e) => setDecForm({ ...decForm, reason: e.target.value })}
                className="field-input"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDecisionBid(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Save decision
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
