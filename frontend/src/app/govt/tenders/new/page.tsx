"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, CheckCircle2, ArrowRight } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function NewTenderPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    tender_ref: `GEM/2026/B/${Math.floor(820000 + Math.random() * 170000)}`,
    title: "",
    department: "Central Public Works Department (CPWD)",
    category: "Construction Materials",
    portal_name: "GeM",
    official_apply_url: "https://gem.gov.in/view_contracts?bid=GEM-NEW",
    description: "",
    nit_text:
      "Notice Inviting Tender mandates valid BIS licence covering IS 1786:2008, active GSTIN and MCA company status, non-debarment affidavit, minimum average annual turnover of 75 lakh, at least 4 years of relevant experience, ISO 9001 certificate, and strict anti-collusion compliance.",
    estimated_value_lakhs: "150",
    emd_amount: "300000",
    price_benchmark: "62000",
    price_unit: "per MT",
    evaluation_method: "L1",
    tech_weight: "70",
    fin_weight: "30",
    submission_deadline: "",
    ai_provider: "auto",
  });
  const [previewRules, setPreviewRules] = useState<any[]>([]);
  const [modelUsed, setModelUsed] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  async function handleExtract() {
    setExtracting(true);
    setErr("");
    try {
      const res = await apiFetch("/api/tenders/ai-extract", {
        method: "POST",
        body: JSON.stringify({
          nit_text: form.nit_text,
          category: form.category,
          evaluation_method: form.evaluation_method,
          ai_provider: form.ai_provider,
        }),
      });
      setPreviewRules(res.rules || []);
      setModelUsed(res.ai_model_used || "");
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
          price_benchmark: form.price_benchmark
            ? Number(form.price_benchmark)
            : null,
          tech_weight: Number(form.tech_weight || 70),
          fin_weight: Number(form.fin_weight || 30),
          submission_deadline: form.submission_deadline || null,
        }),
      });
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
          Stage 01 · AI NIT Extraction
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
          Publish Tender & Extract Compliance Rulebook
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Include the official government portal apply link so vendors apply on
          GeM / CPPP first, and let AI draft the deterministic checklist rules.
        </p>
      </div>

      {err && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {err}
        </div>
      )}

      <form onSubmit={handlePublish} className="card-elevated p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Tender Reference *
            </label>
            <input
              required
              value={form.tender_ref}
              onChange={(e) => setForm({ ...form, tender_ref: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Portal Source
            </label>
            <select
              value={form.portal_name}
              onChange={(e) => setForm({ ...form, portal_name: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
            >
              <option value="GeM">GeM</option>
              <option value="CPPP">CPPP / eProcure</option>
              <option value="State Portal">State Portal</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Tender Title *
            </label>
            <input
              required
              placeholder="e.g. Supply of 300 MT Fe-550D TMT Steel Bars"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Official Government Apply Link *
            </label>
            <input
              required
              type="url"
              value={form.official_apply_url}
              onChange={(e) =>
                setForm({ ...form, official_apply_url: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Department
            </label>
            <input
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Evaluation Method
            </label>
            <select
              value={form.evaluation_method}
              onChange={(e) =>
                setForm({ ...form, evaluation_method: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
            >
              <option value="L1">L1 (Lowest Qualified Bidder)</option>
              <option value="QCBS">QCBS (Quality + Cost Based)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Price Benchmark (₹)
            </label>
            <input
              type="number"
              value={form.price_benchmark}
              onChange={(e) =>
                setForm({ ...form, price_benchmark: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              AI Extraction Model
            </label>
            <select
              value={form.ai_provider}
              onChange={(e) =>
                setForm({ ...form, ai_provider: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
            >
              <option value="auto">Auto (Best Available)</option>
              <option value="local">TenderLens Local NLP Engine</option>
              <option value="gemini">Gemini 2.5 Flash</option>
              <option value="openai">GPT-4o Mini</option>
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-xs font-semibold text-stone-600">
              NIT Clauses / Document Text
            </label>
            <button
              type="button"
              onClick={handleExtract}
              disabled={extracting}
              className="text-xs font-bold text-[#E85527] hover:underline inline-flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {extracting ? "Extracting..." : "Preview AI Checklist"}
            </button>
          </div>
          <textarea
            rows={5}
            value={form.nit_text}
            onChange={(e) => setForm({ ...form, nit_text: e.target.value })}
            className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
          />
        </div>

        {previewRules.length > 0 && (
          <div className="rounded-xl bg-orange-50/60 border border-orange-200 p-4 space-y-2">
            <div className="text-xs font-bold text-[#C9441B] flex items-center justify-between">
              <span>
                Extracted {previewRules.length} Compliance Rules
              </span>
              <span>Model: {modelUsed}</span>
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {previewRules.map((r, i) => (
                <div
                  key={i}
                  className="bg-white rounded-lg border border-stone-200 p-2.5 text-xs flex items-start gap-2"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold text-[#1F2421]">
                      {r.rule_code}: {r.title}
                    </div>
                    <div className="text-stone-500">
                      {r.is_mandatory ? "Mandatory" : "Weighted"} · Wt: {r.weight}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="btn-ember px-6 py-2.5 text-sm inline-flex items-center gap-2"
          >
            {saving ? "Publishing..." : "Publish Tender & Open Workbench"}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
}
