"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";

export default function NewTenderPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    tender_ref: "",
    title: "",
    department: "",
    category: "Construction Materials",
    portal_name: "GeM",
    official_apply_url: "",
    description: "",
    nit_text: "",
    estimated_value_lakhs: "0",
    emd_amount: "0",
    price_benchmark: "",
    price_unit: "per unit",
    evaluation_method: "L1",
    tech_weight: "70",
    fin_weight: "30",
    submission_deadline: "",
  });
  const [previewRules, setPreviewRules] = useState<any[]>([]);
  const [extractMeta, setExtractMeta] = useState<{ model?: string; fallback?: boolean; error?: string | null }>({});
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [nitFile, setNitFile] = useState<File | null>(null);
  const [err, setErr] = useState("");

  async function handleExtract() {
    if (!form.nit_text.trim()) {
      setErr("Paste NIT text first so only explicitly stated clauses are extracted.");
      return;
    }
    setExtracting(true);
    setErr("");
    try {
      const res = await apiFetch("/api/tenders/ai-extract", {
        method: "POST",
        body: JSON.stringify({
          nit_text: form.nit_text,
          category: form.category,
          evaluation_method: form.evaluation_method,
        }),
      });
      setPreviewRules(res.rules || []);
      setExtractMeta({
        model: res.ai_model_used,
        fallback: res.fallback_used,
        error: res.error_detail,
      });
    } catch (e: any) {
      setErr(e.message || "Rule extraction failed.");
    } finally {
      setExtracting(false);
    }
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr("");
    try {
      const created = await apiFetch("/api/tenders/", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          estimated_value_lakhs: Number(form.estimated_value_lakhs || 0),
          emd_amount: Number(form.emd_amount || 0),
          price_benchmark: form.price_benchmark ? Number(form.price_benchmark) : null,
          tech_weight: Number(form.tech_weight || 70),
          fin_weight: Number(form.fin_weight || 30),
          submission_deadline: form.submission_deadline || null,
        }),
      });
      if (nitFile) {
        const fd = new FormData();
        fd.append("file", nitFile);
        await apiFetch(`/api/tenders/${created.id}/upload-nit`, {
          method: "POST",
          body: fd,
        });
      }
      router.push(`/govt/tenders/${created.id}`);
    } catch (e: any) {
      setErr(e.message || "Failed to publish tender.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="border-b border-[#e2e8f0] pb-4">
        <h1 className="text-[22px] font-semibold text-[#0f172a]">Publish tender</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          Only rules explicitly stated in the NIT are extracted. Extracted rules remain unconfirmed until you review and confirm them.
        </p>
      </div>

      {err && <div className="banner-error" role="alert">{err}</div>}

      <form onSubmit={handlePublish} className="panel p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="nt-ref" className="field-label">Tender reference</label>
            <input id="nt-ref" required value={form.tender_ref} onChange={(e) => setForm({ ...form, tender_ref: e.target.value })} className="field-input font-mono" />
          </div>
          <div>
            <label htmlFor="nt-portal" className="field-label">Source portal</label>
            <select id="nt-portal" value={form.portal_name} onChange={(e) => setForm({ ...form, portal_name: e.target.value })} className="field-input">
              <option value="GeM">GeM</option>
              <option value="CPPP">CPPP / eProcure</option>
              <option value="State Portal">State Portal</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="nt-title" className="field-label">Tender title</label>
            <input id="nt-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="field-input" />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="nt-url" className="field-label">Official government apply link (https://...)</label>
            <input id="nt-url" required type="url" value={form.official_apply_url} onChange={(e) => setForm({ ...form, official_apply_url: e.target.value })} className="field-input" />
          </div>
          <div>
            <label htmlFor="nt-dept" className="field-label">Department</label>
            <input id="nt-dept" required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="field-input" />
          </div>
          <div>
            <label htmlFor="nt-method" className="field-label">Evaluation method</label>
            <select id="nt-method" value={form.evaluation_method} onChange={(e) => setForm({ ...form, evaluation_method: e.target.value })} className="field-input">
              <option value="L1">L1 (lowest qualified bidder)</option>
              <option value="QCBS">QCBS (quality and cost based)</option>
            </select>
          </div>
          <div>
            <label htmlFor="nt-bench" className="field-label">Price benchmark (optional)</label>
            <input id="nt-bench" type="number" step="0.01" value={form.price_benchmark} onChange={(e) => setForm({ ...form, price_benchmark: e.target.value })} className="field-input font-mono" />
          </div>
          <div>
            <label htmlFor="nt-deadline" className="field-label">Submission deadline</label>
            <input id="nt-deadline" type="date" value={form.submission_deadline} onChange={(e) => setForm({ ...form, submission_deadline: e.target.value })} className="field-input" />
          </div>
        </div>

        <div>
          <label htmlFor="nt-file" className="field-label">
            NIT PDF or scanned image (optional)
          </label>
          <input
            id="nt-file"
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => setNitFile(e.target.files?.[0] || null)}
            className="text-sm text-[#334155]"
          />
          {nitFile && (
            <p className="text-xs text-[#166534] mt-1">
              Selected: {nitFile.name} (uploaded and extracted after publishing)
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <label htmlFor="nt-text" className="field-label mb-0">
              NIT text (optional — paste exact clauses)
            </label>
            <button type="button" onClick={handleExtract} disabled={extracting} className="btn-secondary text-xs py-1 px-2.5">
              {extracting ? "Extracting..." : "Preview extracted rules"}
            </button>
          </div>
          <textarea
            id="nt-text"
            rows={5}
            value={form.nit_text}
            onChange={(e) => setForm({ ...form, nit_text: e.target.value })}
            className="field-input"
          />
        </div>

        {previewRules.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#334155]">
              <span className="font-semibold">Extracted rules ({previewRules.length})</span>
              <span>Model: {extractMeta.model}</span>
            </div>
            {extractMeta.fallback && (
              <div className="banner-warning text-xs">
                Local fallback used: {extractMeta.error || "AI provider unavailable."}
              </div>
            )}
            <div className="panel overflow-x-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Code</th>
                    <th>Type</th>
                    <th>Requirement</th>
                    <th>Required value</th>
                    <th>Mandatory</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRules.map((r, i) => (
                    <tr key={i}>
                      <td className="font-mono text-xs">{r.rule_code}</td>
                      <td className="text-xs">{r.rule_type}</td>
                      <td className="font-medium">{r.title}</td>
                      <td className="font-mono text-xs">{r.required_value || "—"}</td>
                      <td className="text-xs">{r.is_mandatory ? "Yes" : "No"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2 border-t border-[#e2e8f0]">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? "Publishing..." : "Publish tender"}
          </button>
        </div>
      </form>
    </div>
  );
}
