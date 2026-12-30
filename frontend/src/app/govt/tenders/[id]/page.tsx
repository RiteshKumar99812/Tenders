"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  Play,
  Plus,
  Scale,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { ProofModal } from "@/components/ProofModal";
import { StatusBadge } from "@/components/StatusBadge";
import { API_BASE, apiFetch, formatINR } from "@/lib/api";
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
      setErr(e.message || "Failed to load evaluation workbench");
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
      setMsg("Checklist explicitly confirmed by officer. Evaluation is now unlocked.");
      await load();
    } catch (e: any) {
      setErr(e.message || "Could not confirm checklist");
    } finally {
      setConfirming(false);
    }
  }

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch(`/api/tenders/${tenderId}/rules`, {
        method: "POST",
        body: JSON.stringify(newRule),
      });
      setShowAddRule(false);
      setNewRule({ rule_code: `R${(tender?.rules.length || 0) + 1}`, rule_type: "DOC_REQUIRED", title: "", required_value: "", is_mandatory: true, weight: 10 });
      await load();
    } catch (e: any) {
      setErr(e.message || "Failed to add rule");
    }
  }

  async function handleDeleteRule(ruleId: number) {
    setErr("");
    try {
      await apiFetch(`/api/tenders/${tenderId}/rules/${ruleId}`, { method: "DELETE" });
      await load();
    } catch (e: any) {
      setErr(e.message || "Failed to delete rule");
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
          ? `NIT uploaded (${updated.rules.length} rules extracted via LOCAL FALLBACK — ${updated.ai_error || "AI unavailable"}). Please review & confirm.`
          : `NIT uploaded and ${updated.rules.length} rule(s) extracted via ${updated.ai_model_used}. Please review & confirm.`
      );
      await load();
    } catch (err: any) {
      setErr(err.message || "NIT upload failed");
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
      setMsg("Verification & deterministic rules evaluation completed.");
      await load();
    } catch (e: any) {
      setErr(e.message || "Evaluation blocked or failed");
    } finally {
      setRunning(false);
    }
  }

  async function submitDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!decisionBid) return;
    try {
      await apiFetch(`/api/evaluation/bids/${decisionBid.id}/decision`, {
        method: "POST",
        body: JSON.stringify(decForm),
      });
      setDecisionBid(null);
      setDecForm({ decision: "APPROVED", reason: "" });
      setMsg("Officer decision recorded in audit trail & vendor notified.");
      await load();
    } catch (e: any) {
      setErr(e.message || "Decision failed");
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

  if (loading || !tender) {
    return <div className="text-sm text-stone-500 animate-pulse">Loading Evaluation Workbench...</div>;
  }

  const anySimulated =
    tender.verification_mode_used === "demo" ||
    bids.some((b) => b.checks.some((c) => c.is_simulated));

  return (
    <div className="space-y-6">
      {anySimulated && (
        <div className="rounded-2xl bg-red-600 text-white px-5 py-4 flex items-center gap-3 shadow-md">
          <AlertTriangle className="w-6 h-6 shrink-0" />
          <div>
            <div className="text-sm font-extrabold uppercase tracking-wider">SIMULATED — DEMO VERIFICATION MODE</div>
            <div className="text-xs text-red-100">
              Checks marked SIMULATED were NOT verified against live government registries. Set VERIFICATION_MODE=live with TINYFISH_API_KEY for real checks.
            </div>
          </div>
        </div>
      )}

      <div className="card-elevated p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#232624] text-white text-[10px] font-bold">{tender.portal_name}</span>
            <span className="font-mono text-xs text-stone-500">{tender.tender_ref}</span>
            <StatusBadge status={tender.status} />
            <StatusBadge status={tender.evaluation_method} />
          </div>
          <h1 className="text-2xl font-extrabold text-[#1F2421]">{tender.title}</h1>
          <div className="text-xs text-stone-500">
            {tender.department} ·{" "}
            <a href={tender.official_apply_url} target="_blank" rel="noreferrer" className="text-[#E85527] font-semibold inline-flex items-center gap-1 hover:underline">
              Official Apply Link <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={runPipeline}
            disabled={running || !tender.checklist_confirmed || bids.length === 0}
            title={!tender.checklist_confirmed ? "Confirm the checklist first" : ""}
            className="btn-ember px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            {running
              ? "Verifying..."
              : serverMode === "demo"
              ? "Run Evaluation (DEMO)"
              : "Run TinyFish + Rules Engine"}
          </button>
          <button onClick={downloadPdf} className="btn-charcoal px-4 py-2 text-xs inline-flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" /> Export PDF
          </button>
        </div>
      </div>

      {msg && <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800">{msg}</div>}
      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">{err}</div>}

      {tender.ai_summary && (
        <div className="bg-[#232624] text-white rounded-2xl p-5 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-[#F17A53]">
            <Cpu className="w-3.5 h-3.5" />
            Explanation · {tender.ai_model_used || "Local"}
            {tender.ai_fallback_used && (
              <span className="px-2 py-0.5 rounded bg-amber-400 text-black text-[10px]">
                LOCAL FALLBACK USED
              </span>
            )}
          </div>
          <p className="text-sm text-stone-100 leading-relaxed">{tender.ai_summary}</p>
          {tender.ai_error && (
            <div className="text-[11px] text-amber-300">Provider note: {tender.ai_error}</div>
          )}
        </div>
      )}

      {/* Explicit Officer Checklist Gate */}
      <div className={`card-elevated p-5 space-y-3 ${!tender.checklist_confirmed ? "border-amber-400 bg-amber-50/30" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-extrabold text-[#1F2421] inline-flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#E85527]" />
            Compliance Rulebook ({tender.rules.length} rules)
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold hover:bg-stone-50">
              {uploadingNit ? "Extracting NIT..." : "Upload NIT PDF"}
              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                disabled={uploadingNit}
                onChange={handleUploadNit}
                className="hidden"
              />
            </label>
            <button onClick={() => setShowAddRule(!showAddRule)} className="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-semibold inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5" /> Add Rule
            </button>
            {tender.checklist_confirmed ? (
              <span className="text-xs text-emerald-700 font-bold inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5" /> Officer Confirmed
              </span>
            ) : (
              <button onClick={confirmChecklist} disabled={confirming || tender.rules.length === 0} className="btn-ember px-4 py-1.5 text-xs">
                {confirming ? "Confirming..." : "Confirm Checklist to Unlock Evaluation"}
              </button>
            )}
          </div>
        </div>

        {showAddRule && (
          <form onSubmit={handleAddRule} className="rounded-xl bg-white border border-stone-200 p-3 grid sm:grid-cols-6 gap-2">
            <input required placeholder="Code" value={newRule.rule_code} onChange={(e) => setNewRule({ ...newRule, rule_code: e.target.value })} className="px-2.5 py-1.5 rounded border border-stone-300 text-xs" />
            <select value={newRule.rule_type} onChange={(e) => setNewRule({ ...newRule, rule_type: e.target.value })} className="px-2.5 py-1.5 rounded border border-stone-300 text-xs bg-white">
              <option value="LICENCE_VALID">LICENCE_VALID</option>
              <option value="GST_ACTIVE">GST_ACTIVE</option>
              <option value="NOT_DEBARRED">NOT_DEBARRED</option>
              <option value="MIN_TURNOVER">MIN_TURNOVER</option>
              <option value="MIN_EXPERIENCE">MIN_EXPERIENCE</option>
              <option value="DOC_REQUIRED">DOC_REQUIRED</option>
              <option value="PRICE_BENCHMARK">PRICE_BENCHMARK</option>
              <option value="NO_COLLUSION">NO_COLLUSION</option>
            </select>
            <input required placeholder="Rule Title" value={newRule.title} onChange={(e) => setNewRule({ ...newRule, title: e.target.value })} className="px-2.5 py-1.5 rounded border border-stone-300 text-xs sm:col-span-2" />
            <input placeholder="Required Value" value={newRule.required_value} onChange={(e) => setNewRule({ ...newRule, required_value: e.target.value })} className="px-2.5 py-1.5 rounded border border-stone-300 text-xs" />
            <button type="submit" className="btn-charcoal px-3 py-1.5 text-xs">Save</button>
          </form>
        )}

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {tender.rules.map((r) => (
            <div key={r.id} className="rounded-xl bg-white border border-stone-200 p-3 text-xs relative">
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono font-bold text-[#E85527]">{r.rule_code}</span>
                <button onClick={() => handleDeleteRule(r.id)} className="text-stone-400 hover:text-red-600" title="Delete rule">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="font-bold text-[#1F2421]">{r.title}</div>
              <div className="text-stone-500 mt-0.5">{r.rule_type} · Req: {r.required_value || "-"}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Bids */}
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-[#1F2421]">Bids & Evidence ({bids.length})</h2>
        {bids.length === 0 ? (
          <div className="card-elevated p-10 text-center space-y-1.5">
            <div className="text-sm font-bold text-[#1F2421]">No bids submitted yet</div>
            <p className="text-xs text-stone-500">
              Vendors discover this tender in the Vendor Portal, apply on the official government website, and record their bid reference here.
            </p>
          </div>
        ) : bids.map((b) => (
          <div key={b.id} className="card-elevated overflow-hidden">
            <div className="px-6 py-4 bg-stone-50/70 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-extrabold text-[#1F2421]">{b.vendor_name}</span>
                  <StatusBadge status={b.status} label={b.rank_label || b.status} />
                  {b.officer_decision && <StatusBadge status={b.officer_decision} label={`Officer: ${b.officer_decision}`} />}
                  <Link href={`/vendors/${b.vendor_id}`} className="text-[11px] font-semibold text-[#E85527] hover:underline">Profile →</Link>
                </div>
                <div className="text-xs text-stone-500 mt-1">{b.ai_verdict_summary || "Pending evaluation"}</div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-[10px] font-bold uppercase text-stone-400">Quoted Price</div>
                  <div className="text-lg font-extrabold font-mono text-[#1F2421]">{formatINR(b.quoted_price)}</div>
                </div>
                <button
                  onClick={() => { setDecisionBid(b); setDecForm({ decision: b.status === "QUALIFIED" ? "APPROVED" : "REJECTED", reason: b.officer_reason || "" }); }}
                  className="btn-charcoal px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Decide
                </button>
              </div>
            </div>
            <div className="p-5 grid md:grid-cols-2 gap-3">
              {b.checks.map((c) => (
                <div key={c.id} className="rounded-xl border border-stone-200 p-3.5 flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase text-stone-400">{c.agent_name}</span>
                      <StatusBadge status={c.status} />
                      {c.is_simulated && <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-extrabold">SIMULATED</span>}
                    </div>
                    <div className="text-xs font-bold text-[#1F2421]">{c.requirement_text}</div>
                    <div className="text-[11px] text-stone-600 line-clamp-2">{c.agent_finding}</div>
                  </div>
                  <button onClick={() => setSelectedCheck(c)} className="shrink-0 px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700 inline-flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" /> Inspect
                  </button>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <ProofModal check={selectedCheck} onClose={() => setSelectedCheck(null)} allowOverride onUpdated={load} />

      {decisionBid && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={submitDecision} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-stone-200">
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-lg font-extrabold text-[#1F2421]">{decisionBid.vendor_name}</h3>
              <button type="button" onClick={() => setDecisionBid(null)} className="p-1.5 rounded-lg hover:bg-stone-100"><X className="w-4 h-4" /></button>
            </div>
            <select value={decForm.decision} onChange={(e) => setDecForm({ ...decForm, decision: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm">
              <option value="APPROVED">Approve / Recommend Award</option>
              <option value="REJECTED">Reject / Disqualify</option>
              <option value="FLAGGED_COMMITTEE">Escalate to Committee</option>
            </select>
            <textarea rows={3} required minLength={5} value={decForm.reason} onChange={(e) => setDecForm({ ...decForm, reason: e.target.value })} placeholder="Mandatory justification (sent to vendor & audit log)..." className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDecisionBid(null)} className="px-4 py-2 text-xs font-semibold text-stone-600">Cancel</button>
              <button type="submit" className="btn-ember px-5 py-2 text-xs">Confirm Decision</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
