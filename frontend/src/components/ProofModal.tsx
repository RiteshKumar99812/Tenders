"use client";

import { useState } from "react";
import { X, ExternalLink, ShieldCheck, Upload } from "lucide-react";
import { apiFetch, mediaUrl } from "@/lib/api";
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

  const primaryProof = check.evidence?.[0];

  async function handleOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!check || !notes.trim()) return;
    setSaving(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("new_status", newStatus);
      fd.append("notes", notes);
      if (file) fd.append("file", file);
      await apiFetch(`/api/evaluation/checks/${check.id}/manual-proof`, {
        method: "POST",
        body: fd,
      });
      setNotes("");
      setFile(null);
      if (onUpdated) onUpdated();
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to save manual proof");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-stone-200 max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 bg-white border-b border-stone-200 px-6 py-4 flex items-start justify-between gap-4 z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <ShieldCheck className="w-4 h-4 text-[#E85527]" />
              <span className="text-xs font-bold uppercase tracking-wider text-stone-500">
                {check.agent_name.replace(/_/g, " ")}
              </span>
              <StatusBadge status={check.status} />
            </div>
            <h3 className="text-lg font-bold text-[#1F2421]">
              {check.requirement_text}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-stone-100 text-stone-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-stone-50 border border-stone-200 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-400 mb-1">
                Vendor Claim
              </div>
              <div className="text-sm font-semibold text-stone-800">
                {check.vendor_claim || "N/A"}
              </div>
            </div>
            <div className="rounded-xl bg-orange-50/60 border border-orange-200 p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#C9441B] mb-1">
                Verified Agent Finding
              </div>
              <div className="text-sm text-stone-800">
                {check.agent_finding || "No details"}
              </div>
            </div>
          </div>

          {primaryProof?.image_url && (
            <div className="rounded-xl border border-stone-200 overflow-hidden bg-stone-100">
              <div className="px-4 py-2 bg-[#232624] text-stone-200 text-xs flex items-center justify-between gap-2">
                <span className="truncate font-mono">
                  Evidence Artifact #{primaryProof.id} ·{" "}
                  {primaryProof.artifact_type}
                </span>
                {check.source_url && (
                  <a
                    href={check.source_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-orange-300 hover:text-orange-200 whitespace-nowrap"
                  >
                    Source Registry <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <img
                src={mediaUrl(primaryProof.image_url)}
                alt="Verification evidence screenshot"
                className="w-full h-auto block"
              />
            </div>
          )}

          {check.raw_json && (
            <details className="rounded-xl border border-stone-200 bg-stone-50 p-3">
              <summary className="text-xs font-semibold text-stone-600 cursor-pointer">
                View Pydantic-validated JSON Payload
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
            <form
              onSubmit={handleOverride}
              className="rounded-xl border border-stone-200 bg-[#F9F9F7] p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-bold text-[#1F2421]">
                <Upload className="w-4 h-4 text-[#E85527]" />
                Human-in-the-Loop Manual Proof Override
              </div>
              <p className="text-xs text-stone-500">
                If a live portal hit a CAPTCHA or you verified offline proof,
                upload evidence below. Deterministic rankings recompute
                immediately and are logged in the immutable audit trail.
              </p>
              {error && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {error}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Override Verdict
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
                  >
                    <option value="PASS">PASS (Verified)</option>
                    <option value="FAIL">FAIL (Disqualifying)</option>
                    <option value="FLAGGED">FLAGGED (Committee)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Attach Proof File (optional)
                  </label>
                  <input
                    type="file"
                    accept=".png,.jpg,.jpeg,.pdf"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="w-full text-xs file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-stone-200 file:text-stone-800"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Officer Verification Note *
                </label>
                <input
                  type="text"
                  required
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Verified original BIS renewal certificate physically in committee meeting"
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-ember px-4 py-2 text-sm"
                >
                  {saving ? "Saving..." : "Save Override & Re-rank"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
