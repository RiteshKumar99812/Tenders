"use client";

import { useEffect, useState } from "react";
import {
  Eye,
  FileCheck2,
  Trash2,
  Upload,
  Clock,
  ShieldCheck,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate, mediaUrl } from "@/lib/api";
import { VendorDocument } from "@/lib/types";

const DOC_TYPES = [
  { value: "BIS_LICENCE", label: "BIS Licence (CM/L)" },
  { value: "GST_CERT", label: "GST Certificate (REG-06)" },
  { value: "MCA_INC", label: "MCA Incorporation / CIN" },
  { value: "ISO_9001", label: "ISO 9001 Quality Certificate" },
  { value: "MSME_UDYAM", label: "MSME / Udyam Registration" },
  { value: "BALANCE_SHEET", label: "Audited Balance Sheet" },
  { value: "EXPERIENCE_CERT", label: "Past Work Completion Cert" },
  { value: "PAN", label: "PAN Card" },
];

export default function VendorDocumentsPage() {
  const [docs, setDocs] = useState<VendorDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [proofModalDoc, setProofModalDoc] = useState<VendorDocument | null>(null);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [form, setForm] = useState({
    doc_type: "BIS_LICENCE",
    title: "",
    doc_number: "",
    product_code: "",
    issue_date: "",
    expiry_date: "",
    ai_provider: "auto",
  });
  const [file, setFile] = useState<File | null>(null);

  async function loadDocs() {
    setLoading(true);
    try {
      const list = await apiFetch<VendorDocument[]>("/api/vendor/documents");
      setDocs(list);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDocs();
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setMsg("");
    setErr("");
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });
      if (file) fd.append("file", file);

      const created = await apiFetch<VendorDocument>("/api/vendor/documents", {
        method: "POST",
        body: fd,
      });
      setMsg(
        `Verified "${created.title}" → Status: ${created.status}. Audit screenshot proof generated!`
      );
      setForm({
        doc_type: "BIS_LICENCE",
        title: "",
        doc_number: "",
        product_code: "",
        issue_date: "",
        expiry_date: "",
        ai_provider: "auto",
      });
      setFile(null);
      await loadDocs();
    } catch (error: any) {
      setErr(error.message || "Upload failed");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: number) {
    await apiFetch(`/api/vendor/documents/${id}`, { method: "DELETE" });
    await loadDocs();
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
          Document Vault & Expiry Tracker
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
          Verify Once, Stay Bid-Ready
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Every uploaded certificate is checked by AI extraction + verification
          agents, tracked for expiry, and saved with an immutable proof screenshot.
        </p>
      </div>

      {/* Upload Form */}
      <form onSubmit={handleUpload} className="card-elevated p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1F2421]">
          <Upload className="w-4 h-4 text-[#E85527]" />
          Upload & Verify New Compliance Document
        </div>
        {msg && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">
            {msg}
          </div>
        )}
        {err && (
          <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
            {err}
          </div>
        )}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Document Type
            </label>
            <select
              value={form.doc_type}
              onChange={(e) => setForm({ ...form, doc_type: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm"
            >
              {DOC_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Title *
            </label>
            <input
              required
              placeholder="e.g. Renewed BIS Licence IS 269:2015"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Document / Licence No.
            </label>
            <input
              placeholder="e.g. CM/L-9910234"
              value={form.doc_number}
              onChange={(e) => setForm({ ...form, doc_number: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Product / IS Standard Code
            </label>
            <input
              placeholder="e.g. IS 269:2015"
              value={form.product_code}
              onChange={(e) =>
                setForm({ ...form, product_code: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Issue Date
            </label>
            <input
              type="date"
              value={form.issue_date}
              onChange={(e) => setForm({ ...form, issue_date: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              Expiry Date (for Auto Alerts)
            </label>
            <input
              type="date"
              value={form.expiry_date}
              onChange={(e) =>
                setForm({ ...form, expiry_date: e.target.value })
              }
              className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.txt"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-stone-200 file:text-stone-800 file:font-semibold"
            />
            <select
              value={form.ai_provider}
              onChange={(e) =>
                setForm({ ...form, ai_provider: e.target.value })
              }
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
            >
              <option value="auto">AI Model: Auto</option>
              <option value="local">Local NLP Engine</option>
              <option value="gemini">Gemini 2.5 Flash</option>
              <option value="openai">GPT-4o Mini</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="btn-ember px-5 py-2.5 text-sm inline-flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            {submitting ? "Verifying..." : "Upload & Verify"}
          </button>
        </div>
      </form>

      {/* Vault List */}
      <div className="card-elevated overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-[#1F2421] inline-flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-[#E85527]" />
            Stored Vault Records ({docs.length})
          </h2>
        </div>
        {loading ? (
          <div className="p-6 text-sm text-stone-500">Loading documents...</div>
        ) : docs.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500">
            No documents uploaded yet. Add your BIS, GST, or ISO certificates above.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="bg-stone-50 text-stone-500 text-xs uppercase border-b border-stone-200">
                  <th className="py-3 px-4">Document</th>
                  <th className="py-3 px-4">Number / Code</th>
                  <th className="py-3 px-4">Expiry & Countdown</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Proof / Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {docs.map((d) => (
                  <tr key={d.id} className="hover:bg-stone-50/60">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#1F2421]">{d.title}</div>
                      <div className="text-xs text-stone-500">
                        {d.doc_type.replace(/_/g, " ")} · {d.ai_model_used || "Verified"}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-stone-700">
                      <div>{d.doc_number || "-"}</div>
                      {d.product_code && (
                        <div className="text-stone-400">{d.product_code}</div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <div className="font-medium text-stone-800">
                        {formatDate(d.expiry_date)}
                      </div>
                      {d.days_remaining !== null && d.days_remaining !== undefined && (
                        <div
                          className={`inline-flex items-center gap-1 mt-0.5 font-semibold ${
                            d.days_remaining < 0
                              ? "text-red-600"
                              : d.days_remaining <= 60
                              ? "text-amber-700"
                              : "text-emerald-700"
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          {d.days_remaining < 0
                            ? `Expired ${Math.abs(d.days_remaining)}d ago`
                            : `${d.days_remaining}d left`}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusBadge status={d.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      {d.proof_image_url && (
                        <button
                          onClick={() => setProofModalDoc(d)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700"
                        >
                          <Eye className="w-3.5 h-3.5" /> Proof
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(d.id)}
                        className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50"
                        title="Remove"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Proof Modal */}
      {proofModalDoc && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full overflow-hidden shadow-2xl border border-stone-200">
            <div className="px-5 py-3.5 border-b border-stone-200 flex items-center justify-between">
              <div className="font-bold text-sm text-[#1F2421]">
                Verification Proof — {proofModalDoc.title}
              </div>
              <button
                onClick={() => setProofModalDoc(null)}
                className="p-1.5 rounded-lg hover:bg-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-stone-100">
              <img
                src={mediaUrl(proofModalDoc.proof_image_url)}
                alt="Document proof"
                className="w-full h-auto rounded-lg border border-stone-200"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
