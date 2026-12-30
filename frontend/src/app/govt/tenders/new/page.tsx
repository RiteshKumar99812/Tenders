"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, CheckCircle2, Sparkles } from "lucide-react";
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
      setErr("Paste NIT text first so AI extracts only explicitly stated clauses.");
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
      setErr(e.message || "AI extraction failed");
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
      setErr(e.message || "Failed to publish tender");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
          Stage 01 ┬╖ Strict NIT Extraction
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
          Publish Tender & Extract Explicit Rules
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Tenders extracts ONLY rules explicitly stated in your NIT (no invented defaults).
          Extracted rules remain unconfirmed until you explicitly confirm them on the Evaluation Workbench.
        </p>
      </div>

      {err && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{err}</div>}

      <form onSubmit={handlePublish} className="card-elevated p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <input required placeholder="Tender Reference *" value={form.tender_ref} onChange={(e) => setForm({ ...form, tender_ref: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm font-mono" />
          <select value={form.portal_name} onChange={(e) => setForm({ ...form, portal_name: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="GeM">GeM</option>
            <option value="CPPP">CPPP / eProcure</option>
            <option value="State Portal">State Portal</option>
          </select>
          <input required placeholder="Tender Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          <input required type="url" placeholder="Official Government Apply Link (https://...) *" value={form.official_apply_url} onChange={(e) => setForm({ ...form, official_apply_url: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          <input required placeholder="Department *" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          <select value={form.evaluation_method} onChange={(e) => setForm({ ...form, evaluation_method: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm">
            <option value="L1">L1 (Lowest Qualified Bidder)</option>
            <option value="QCBS">QCBS (Quality + Cost Based)</option>
          </select>
          <input type="number" placeholder="Price Benchmark (optional)" value={form.price_benchmark} onChange={(e) => setForm({ ...form, price_benchmark: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          <input type="date" value={form.submission_deadline} onChange={(e) => setForm({ ...form, submission_deadline: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
        </div>

        <div>
          <label className="block text-xs font-semibold text-stone-600 mb-1">
            Upload NIT PDF / Scanned Image (optional ΓÇö extracts rules automatically via Gemini)
          </label>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => setNitFile(e.target.files?.[0] || null)}
            className="text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-stone-200 file:text-stone-800 file:font-semibold"
          />
          {nitFile && (
            <div className="text-[11px] text-emerald-700 mt-1 font-medium">
              Selected: {nitFile.name} (will be uploaded and extracted right after publishing)
            </div>
          )}
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-stone-600">
              NIT Text (paste exact clauses; nothing unstated is invented)
            </label>
            <button type="button" onClick={handleExtract} disabled={extracting} className="text-xs font-bold text-[#E85527] hover:underline inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              {extracting ? "Extracting..." : "Preview Extracted Rules"}
            </button>
          </div>
          <textarea rows={5} value={form.nit_text} onChange={(e) => setForm({ ...form, nit_text: e.target.value })} placeholder="Paste official NIT eligibility clauses here..." className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
        </div>

        {previewRules.length > 0 && (
          <div className="rounded-xl bg-orange-50/60 border border-orange-200 p-4 space-y-2">
            <div className="text-xs font-bold text-[#C9441B] flex flex-wrap items-center justify-between gap-2">
              <span>Extracted {previewRules.length} explicit rule(s)</span>
              <span>Model: {extractMeta.model}</span>
            </div>
            {extractMeta.fallback && (
              <div className="text-[11px] text-amber-900 bg-amber-100 border border-amber-300 rounded px-2.5 py-1 inline-flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" /> Local fallback used ({extractMeta.error})
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-2">
              {previewRules.map((r, i) => (
                <div key={i} className="bg-white rounded-lg border border-stone-200 p-2.5 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#1F2421]">{r.rule_code}: {r.title}</div>
                    <div className="text-stone-500">{r.rule_type} ┬╖ Req: {r.required_value || "-"}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <button type="submit" disabled={saving} className="btn-ember px-6 py-2.5 text-sm inline-flex items-center gap-2">
            {saving ? "Publishing..." : "Publish & Review Checklist"} <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
