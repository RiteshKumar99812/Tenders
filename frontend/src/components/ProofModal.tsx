"use client";

import { useState } from "react";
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
      setError("Both a written reason and a proof file (PDF, JPG, or PNG) are required.");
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
      setError(err.message || "Failed to record override.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0f172a]/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="proof-modal-title"
    >
      <div className="bg-white border border-[#cbd5e1] rounded-md max-w-3xl w-full max-h-[90vh] overflow-y-auto shadow-md">
        <div className="sticky top-0 bg-white border-b border-[#cbd5e1] px-5 py-3.5 flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#475569]">
              <span>{check.source_name || check.agent_name}</span>
              <StatusBadge status={check.status} />
              {check.is_simulated && (
                <span className="px-2 py-0.5 rounded bg-[#fef2f2] border border-[#fecaca] text-[#991b1b] text-xs font-bold">
                  SIMULATED
                </span>
              )}
              {check.cached_hit && (
                <span className="px-2 py-0.5 rounded bg-[#f8fafc] border border-[#cbd5e1] text-[#334155] text-xs font-medium">
                  Cached
                </span>
              )}
            </div>
            <h3 id="proof-modal-title" className="text-base font-semibold text-[#0f172a]">
              {check.requirement_text}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary text-sm px-2.5 py-1"
            aria-label="Close dialog"
          >
            Close
          </button>
        </div>

        <div className="p-5 space-y-5">
          {check.is_simulated && (
            <div className="banner-error font-semibold">
              SIMULATED — Demo verification result. Not checked against a live government registry.
            </div>
          )}

          <div className="panel overflow-hidden">
            <table className="data-table">
              <tbody>
                <tr>
                  <th className="w-44 bg-[#f8fafc] text-left font-semibold text-[#334155] px-3.5 py-2.5 border-b border-[#e2e8f0] text-xs">
                    Vendor claim (not proof)
                  </th>
                  <td className="px-3.5 py-2.5 border-b border-[#e2e8f0] text-sm">
                    {check.vendor_claim || "Not provided"}
                  </td>
                </tr>
                <tr>
                  <th className="w-44 bg-[#f8fafc] text-left font-semibold text-[#334155] px-3.5 py-2.5 text-xs">
                    Verification finding
                  </th>
                  <td className="px-3.5 py-2.5 text-sm">
                    <div>{check.agent_finding || "No details recorded."}</div>
                    {check.source_url && (
                      <a
                        href={check.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-block mt-1.5 text-xs font-semibold text-[#0f2942] underline"
                      >
                        Open source registry
                      </a>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {check.evidence?.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-[#0f172a]">
                Evidence records ({check.evidence.length})
              </h4>
              <div className="panel overflow-x-auto">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Notes</th>
                      <th>File</th>
                    </tr>
                  </thead>
                  <tbody>
                    {check.evidence.map((ev) => (
                      <tr key={ev.id}>
                        <td className="text-xs font-medium">{ev.artifact_type}</td>
                        <td className="text-xs text-[#475569]">{ev.notes || ev.source_url || "-"}</td>
                        <td className="whitespace-nowrap">
                          {ev.image_url.startsWith("http") ? (
                            <a
                              href={ev.image_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-semibold text-[#0f2942] underline"
                            >
                              Open capture
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => downloadProtectedFile(ev.image_url, `evidence_${ev.id}`)}
                              className="btn-secondary text-xs px-2.5 py-1"
                            >
                              Download proof
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {check.raw_json && (
            <details className="panel p-3">
              <summary className="text-xs font-semibold text-[#334155] cursor-pointer">
                Raw verification record (JSON)
              </summary>
              <pre className="mt-2 text-xs text-[#0f172a] overflow-x-auto bg-[#f8fafc] p-3 border border-[#e2e8f0] rounded font-mono">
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
            <form onSubmit={handleOverride} className="bg-[#f8fafc] border border-[#cbd5e1] rounded-md p-4 space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-[#0f172a]">
                  Officer override
                </h4>
                <p className="text-xs text-[#475569]">
                  Requires a written reason and a proof file. Recorded in the audit log under your account and recomputes bid ranking.
                </p>
              </div>
              {error && <div className="banner-error text-xs">{error}</div>}
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="override-status" className="field-label">Decision</label>
                  <select
                    id="override-status"
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value)}
                    className="field-input"
                  >
                    <option value="PASS">Pass (verified by officer)</option>
                    <option value="FAIL">Fail (disqualifying)</option>
                    <option value="FLAGGED">Flagged (committee review)</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="override-file" className="field-label">Proof file (PDF, JPG, or PNG)</label>
                  <input
                    id="override-file"
                    type="file"
                    required
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="field-input text-xs py-1.5"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="override-notes" className="field-label">Reason and reference number</label>
                <input
                  id="override-notes"
                  type="text"
                  required
                  minLength={5}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Describe what you verified and the reference number"
                  className="field-input"
                />
              </div>
              <div className="flex justify-end">
                <button type="submit" disabled={saving} className="btn-primary">
                  {saving ? "Saving..." : "Upload proof and save override"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
