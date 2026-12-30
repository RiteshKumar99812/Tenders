"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  Play,
  Scale,
  ShieldCheck,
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
  const [aiProvider, setAiProvider] = useState("auto");
  const [running, setRunning] = useState(false);
  const [selectedCheck, setSelectedCheck] = useState<VerificationCheck | null>(null);
  const [decisionBid, setDecisionBid] = useState<Bid | null>(null);
  const [decForm, setDecForm] = useState({ decision: "APPROVED", reason: "" });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    if (!tenderId) return;
    setLoading(true);
    try {
      const [t, ev] = await Promise.all([
        apiFetch<Tender>(`/api/tenders/${tenderId}`),
        apiFetch<{ bids: Bid[] }>(`/api/evaluation/tenders/${tenderId}/bids`),
      ]);
      setTender(t);
      setBids(ev.bids || []);
    } catch (e: any) {
      setErr(e.message || "Failed to load evaluation workbench");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [tenderId]);

  async function runPipeline() {
    setRunning(true);
    setMsg("");
    setErr("");
    try {
      await apiFetch(`/api/evaluation/tenders/${tenderId}/run`, {
        method: "POST",
        body: JSON.stringify({ ai_provider: aiProvider }),
      });
      setMsg(
        "Completed Stages 2–4: 3 parallel agents verified registries, deterministic rules ranked bids, and explainable summaries updated."
      );
      await load();
    } catch (e: any) {
      setErr(e.message || "Evaluation failed");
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
      setMsg("Human officer decision recorded in immutable audit trail & vendor notified.");
      await load();
    } catch (e: any) {
      setErr(e.message || "Decision failed");
    }
  }

  async function downloadPdf() {
    const token = getToken();
    const res = await fetch(
      `${API_BASE}/api/evaluation/tenders/${tenderId}/report-pdf`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }
    );
    if (!res.ok) return;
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="card-elevated p-6 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-3xl space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#232624] text-white text-[10px] font-bold">
              {tender.portal_name}
            </span>
            <span className="font-mono text-xs text-stone-500">{tender.tender_ref}</span>
            <StatusBadge status={tender.status} />
            <StatusBadge status={tender.evaluation_method} />
          </div>
          <h1 className="text-2xl font-extrabold text-[#1F2421]">{tender.title}</h1>
          <div className="text-xs text-stone-500">
            {tender.department} · Benchmark:{" "}
            <strong className="text-stone-800">
              {tender.price_benchmark ? `₹${tender.price_benchmark} ${tender.price_unit || ""}` : "Not set"}
            </strong>{" "}
            ·{" "}
            <a
              href={tender.official_apply_url}
              target="_blank"
              rel="noreferrer"
              className="text-[#E85527] font-semibold inline-flex items-center gap-1 hover:underline"
            >
              Official Apply Link <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={aiProvider}
            onChange={(e) => setAiProvider(e.target.value)}
            className="px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold"
          >
            <option value="auto">AI Summary: Auto</option>
            <option value="local">Local NLP Engine</option>
            <option value="gemini">Gemini 2.5 Flash</option>
            <option value="openai">GPT-4o Mini</option>
          </select>
          <button
            onClick={runPipeline}
            disabled={running || bids.length === 0}
            className="btn-ember px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            {running ? "Running 3 Agents..." : "Run Verify + Rules Engine"}
          </button>
          <button
            onClick={downloadPdf}
            className="btn-charcoal px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export PDF Audit
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs text-emerald-800 font-medium">
          {msg}
        </div>
      )}
      {err && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 font-medium">
          {err}
        </div>
      )}

      {/* Executive Recommendation Summary */}
      {tender.ai_summary && (
        <div className="bg-[#232624] text-white rounded-2xl p-5 flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 max-w-4xl">
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#F17A53] inline-flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5" />
              Explainable Recommendation Summary · {tender.ai_model_used || "Deterministic"}
            </div>
            <p className="text-sm text-stone-100 leading-relaxed">{tender.ai_summary}</p>
          </div>
          <div className="text-[11px] text-stone-400 bg-white/5 border border-white/10 rounded-xl px-3 py-2">
            Human-in-the-loop: Agent recommends, never auto-awards.
          </div>
        </div>
      )}

      {/* Compliance Rulebook */}
      <div className="card-elevated p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-extrabold text-[#1F2421] inline-flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#E85527]" />
            Deterministic Compliance Checklist ({tender.rules.length} rules)
          </h2>
          <span className="text-xs text-emerald-700 font-semibold inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {tender.checklist_confirmed ? "Officer Confirmed" : "Pending Confirmation"}
          </span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {tender.rules.map((r) => (
            <div key={r.id} className="rounded-xl bg-stone-50 border border-stone-200 p-3 text-xs">
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono font-bold text-[#E85527]">{r.rule_code}</span>
                <span className="text-[10px] font-bold uppercase text-stone-500">
                  {r.is_mandatory ? "Mandatory" : `Wt ${r.weight}`}
                </span>
              </div>
              <div className="font-bold text-[#1F2421]">{r.title}</div>
              <div className="text-stone-500 mt-0.5">Req: {r.required_value || "-"}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Bids Evaluation Matrix */}
      <div className="space-y-4">
        <h2 className="text-lg font-extrabold text-[#1F2421]">
          Ranked Bids & Evidence Proofs ({bids.length})
        </h2>

        {bids.length === 0 ? (
          <div className="card-elevated p-8 text-center text-sm text-stone-500">
            No bids submitted yet. Vendors can submit bids from the Vendor Portal Discover page.
          </div>
        ) : (
          bids.map((b) => (
            <div key={b.id} className="card-elevated overflow-hidden">
              <div className="px-6 py-4 bg-stone-50/70 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-extrabold text-[#1F2421]">
                      {b.vendor_name}
                    </span>
                    <StatusBadge
                      status={b.status}
                      label={b.rank_label || b.status}
                    />
                    {b.officer_decision && (
                      <StatusBadge
                        status={b.officer_decision}
                        label={`Officer: ${b.officer_decision}`}
                      />
                    )}
                    <Link
                      href={`/vendors/${b.vendor_id}`}
                      className="text-[11px] font-semibold text-[#E85527] hover:underline"
                    >
                      View LinkedIn Profile →
                    </Link>
                  </div>
                  <div className="text-xs text-stone-500 mt-1">
                    {b.vendor_city} · GSTIN:{" "}
                    <span className="font-mono">{b.vendor_gstin}</span> ·{" "}
                    {b.ai_verdict_summary || "Not yet evaluated"}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5">
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase text-stone-400">
                      Quoted Price
                    </div>
                    <div className="text-lg font-extrabold font-mono text-[#1F2421]">
                      {formatINR(b.quoted_price)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase text-stone-400">
                      Tech / Comp
                    </div>
                    <div className="text-sm font-bold text-stone-800">
                      {b.technical_score.toFixed(1)} / {b.composite_score.toFixed(1)}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setDecisionBid(b);
                      setDecForm({
                        decision: b.status === "QUALIFIED" ? "APPROVED" : "REJECTED",
                        reason: b.officer_reason || "",
                      });
                    }}
                    className="btn-charcoal px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Record Decision
                  </button>
                </div>
              </div>

              {b.officer_reason && (
                <div className="px-6 py-2.5 bg-orange-50 border-b border-orange-100 text-xs text-[#9A3412]">
                  <strong>Officer Decision ({b.officer_decision}):</strong>{" "}
                  {b.officer_reason}
                </div>
              )}

              {/* Verification Checks Grid */}
              <div className="p-5 grid md:grid-cols-2 gap-3">
                {b.checks.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-stone-200 p-3.5 flex items-start justify-between gap-3 hover:border-stone-300 transition-colors"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-bold uppercase text-stone-400">
                          {c.agent_name.replace(/_/g, " ")}
                        </span>
                        <StatusBadge status={c.status} />
                      </div>
                      <div className="text-xs font-bold text-[#1F2421]">
                        {c.requirement_text}
                      </div>
                      <div className="text-[11px] text-stone-600 line-clamp-2">
                        {c.agent_finding}
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedCheck(c)}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700 inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      {c.evidence?.length ? "Proof" : "Inspect"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Proof & Manual Override Modal */}
      <ProofModal
        check={selectedCheck}
        onClose={() => setSelectedCheck(null)}
        allowOverride
        onUpdated={load}
      />

      {/* Human-in-the-Loop Decision Modal */}
      {decisionBid && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={submitDecision}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-stone-200"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[#E85527]">
                  Human-in-the-Loop Decision
                </div>
                <h3 className="text-lg font-extrabold text-[#1F2421]">
                  {decisionBid.vendor_name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDecisionBid(null)}
                className="p-1.5 rounded-lg hover:bg-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Final Decision
              </label>
              <select
                value={decForm.decision}
                onChange={(e) =>
                  setDecForm({ ...decForm, decision: e.target.value })
                }
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
              >
                <option value="APPROVED">Approve / Recommend Award</option>
                <option value="REJECTED">Reject / Disqualify with Reason</option>
                <option value="FLAGGED_COMMITTEE">Escalate to Committee</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Recorded Justification (sent to Vendor & Audit Log) *
              </label>
              <textarea
                rows={3}
                required
                minLength={5}
                value={decForm.reason}
                onChange={(e) =>
                  setDecForm({ ...decForm, reason: e.target.value })
                }
                placeholder="State objective rule-based justification..."
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDecisionBid(null)}
                className="px-4 py-2 text-xs font-semibold text-stone-600"
              >
                Cancel
              </button>
              <button type="submit" className="btn-ember px-5 py-2 text-xs">
                Confirm & Notify Vendor
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
