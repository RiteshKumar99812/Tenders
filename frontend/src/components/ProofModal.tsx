"use client";

import { useState } from "react";
import { X, ExternalLink, ShieldCheck, Upload, AlertTriangle, Download } from "lucide-react";
import { apiFetch, downloadProtectedFile } from "@/lib/api";
import { VerificationCheck } from "@/lib/types";
import { StatusBadge } from "./StatusBadge";

export function ProofModal({
  check,
  onClose,
  allowOverride = false,
  onUpdated,
}: {
  check: VerificationCheck | null;
  onClose: () => void;
  allowOverride?: boolean;
  onUpdated?: () => void;
}) {
  const [newStatus, setNewStatus] = useState("PASS");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  if (!check) return null;

  async function handleOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!check || !notes.trim() || !file) {
      setError("Both a written reason and a proof file (PDF/JPG/PNG) are mandatory.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("new_status", newStatus);
      fd.append("notes", notes);
      fd.append("file", file);
      await apiFetch(`/api/evaluation/checks/${check.id}/manual-proof`, {
        method: "POST",
        body: fd,
      });
      setNotes("");
      setFile(null);
      if (onUpdated) onUpdated();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to save officer override");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 bg-white border-b border-stone-200 px-6 py-4 flex items-start justify-between gap-4 z-10">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <ShieldCheck className="w-4 h-4 text-[#E85527]" />
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                {check.agent_name.replace(/_/g, " ")}
              </span>
              <StatusBadge status={check.status} />
              {check.is_simulated && (
                <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-extrabold uppercase tracking-wider">
                  SIMULATED
                </span>
              )}
              {check.cached_hit && (
                <span className="px-2 py-0.5 rounded bg-stone-200 text-stone-700 text-[10px] font-bold">
                  CACHED
                </span>
              )}
            </div>
            <h3 className="text-lg font-bold text-[#1F2421]">{check.requirement_text}</h3>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-stone-100 text-stone-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {check.is_simulated && (
            <div className="rounded-xl bg-red-50 border-2 border-red-300 p-3 text-xs text-red-900 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              SIMULATED DEMO RESULT ΓÇö Not verified against a live government registry.
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                Vendor Claim (Not Proof)
              </div>
              <div className="text-sm font-semibold text-stone-800">{check.vendor_claim || "N/A"}</div>
            </div>
            <div className="rounded-xl bg-orange-50/60 border border-orange-200 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C9441B] mb-1">
                Verification Finding
              </div>
              <div className="text-sm text-stone-800">{check.agent_finding || "No details"}</div>
              {check.source_url && (
                <a
                  href={check.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#E85527] hover:underline mt-2"
                >
                  Open Source Registry <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </div>

          {check.evidence?.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-stone-500">
                Attached Real Evidence Artifacts ({check.evidence.length})
              </div>
              {check.evidence.map((ev) => (
                <div key={ev.id} className="rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-stone-800">{ev.artifact_type}</div>
                    <div className="text-stone-500">{ev.notes || ev.source_url}</div>
                  </div>
                  {ev.image_url.startsWith("http") ? (
                    <a href={ev.image_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#E85527] hover:underline">
                      Open Capture <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => downloadProtectedFile(ev.image_url, `evidence_${ev.id}`)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-stone-300 font-semibold text-stone-700 hover:bg-stone-100"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Proof
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {check.raw_json && (
            <details className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <summary className="text-xs font-semibold text-stone-600 cursor-pointer">
                View Raw Verification JSON
              </summary>
              <pre className="mt-2 text-xs text-stone-700 overflow-x-auto bg-white p-3 rounded-lg border border-stone-200">
                {(() => {
                  try {
                    return JSON.stringify(JSON.parse(check.raw_json), null, 2);
                  } catch {
                    return check.raw_json;
                  }
                })()}
              </pre>
            </details>
          )}

          {allowOverride && (
            <form onSubmit={handleOverride} className="rounded-xl border border-stone-200 bg-[#F9F9F7] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[#1F2421]">
                <Upload className="w-4 h-4 text-[#E85527]" />
                Named Officer Override (Reason + Proof File Required)
              </div>
              <p className="text-xs text-stone-500">
                Recorded immutably in the audit log under your officer account and recomputes rankings deterministically.
              </p>
              {error && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Verdict</label>
                  <select value={newStatus} onChange={(e) => setNewStatus(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm">
                    <option value="PASS">PASS (Verified by Officer)</option>
                    <option value="FAIL">FAIL (Disqualifying)</option>
                    <option value="FLAGGED">FLAGGED (Committee)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Proof File (PDF/JPG/PNG) *</label>
                  <input type="file" required accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-stone-200 file:text-stone-800" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Written Justification (min 5 chars) *</label>
                <input type="text" required minLength={5} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="State exactly what you verified and the reference number..." className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm" />
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="btn-ember px-4 py-2 text-sm">
                  {saving ? "Recording..." : "Save Audited Override"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
