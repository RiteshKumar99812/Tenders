"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  Trash2,
  Upload,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, downloadProtectedFile, formatDate } from "@/lib/api";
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
  const [confirmDoc, setConfirmDoc] = useState<VendorDocument | null>(null);
  const [confirmForm, setConfirmForm] = useState({
    doc_number: "",
    issuing_authority: "",
    product_code: "",
    issue_date: "",
    expiry_date: "",
  });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [form, setForm] = useState({
    doc_type: "BIS_LICENCE",
    title: "",
    doc_number: "",
    product_code: "",
    issue_date: "",
    expiry_date: "",
  });
  const [file, setFile] = useState<File | null>(null);

  async function loadDocs() {
    setLoading(true);
    try {
      const list = await apiFetch<VendorDocument[]>("/api/vendor/documents");
      setDocs(list);
    } catch (e: any) {
      setErr(e.message || "Failed to load documents");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDocs();
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setErr("Please attach a PDF, JPG, or PNG file.");
      return;
    }
    setSubmitting(true);
    setMsg("");
    setErr("");
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });
      fd.append("file", file);

      const created = await apiFetch<VendorDocument>("/api/vendor/documents", {
        method: "POST",
        body: fd,
      });
      setMsg(
        `Uploaded "${created.title}". Please review and confirm extracted fields below. Status remains MANUAL_REQUIRED until verified by a real source or officer.`
      );
      setForm({ doc_type: "BIS_LICENCE", title: "", doc_number: "", product_code: "", issue_date: "", expiry_date: "" });
      setFile(null);
      await loadDocs();
    } catch (error: any) {
      setErr(error.message || "Upload failed");
    } finally {
      setSubmitting(false);
    }
  }

  function openConfirm(d: VendorDocument) {
    setConfirmDoc(d);
    setConfirmForm({
      doc_number: d.extracted_doc_number || d.doc_number || "",
      issuing_authority: d.extracted_authority || d.issuing_authority || "",
      product_code: d.extracted_product_code || d.product_code || "",
      issue_date: d.extracted_issue_date || d.issue_date || "",
      expiry_date: d.extracted_expiry_date || d.expiry_date || "",
    });
  }

  async function handleConfirmSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmDoc) return;
    try {
      await apiFetch(`/api/vendor/documents/${confirmDoc.id}/confirm`, {
        method: "POST",
        body: JSON.stringify({
          doc_number: confirmForm.doc_number || null,
          issuing_authority: confirmForm.issuing_authority || null,
          product_code: confirmForm.product_code || null,
          issue_date: confirmForm.issue_date || null,
          expiry_date: confirmForm.expiry_date || null,
        }),
      });
      setConfirmDoc(null);
      setMsg("Confirmed extracted metadata (still treated as a claim until verified on registry or by officer).");
      await loadDocs();
    } catch (e: any) {
      setErr(e.message || "Confirmation failed");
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
          Protected Document Vault & Expiry Tracker
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
          Upload, Extract & Confirm
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Accepts PDF, JPG, or PNG only (max 10 MB). Vendor-typed values are recorded as claims ΓÇö never proof ΓÇö until verified by a live registry or named officer.
        </p>
      </div>

      <form onSubmit={handleUpload} className="card-elevated p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1F2421]">
          <Upload className="w-4 h-4 text-[#E85527]" />
          Upload Compliance Document (PDF / JPG / PNG)
        </div>
        {msg && <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">{msg}</div>}
        {err && <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">{err}</div>}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <select value={form.doc_type} onChange={(e) => setForm({ ...form, doc_type: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 bg-white text-sm">
            {DOC_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <input required placeholder="Document Title *" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          <input placeholder="Claimed Doc No. (optional)" value={form.doc_number} onChange={(e) => setForm({ ...form, doc_number: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          <input placeholder="Claimed IS / Scope Code" value={form.product_code} onChange={(e) => setForm({ ...form, product_code: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          <input type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" title="Claimed Issue Date" />
          <input type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" title="Claimed Expiry Date" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input type="file" required accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-xs file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-stone-200 file:text-stone-800 file:font-semibold" />
          <button type="submit" disabled={submitting} className="btn-ember px-5 py-2.5 text-sm">
            {submitting ? "Uploading & Extracting..." : "Upload & Extract Metadata"}
          </button>
        </div>
      </form>

      <div className="card-elevated overflow-hidden">
        <div className="px-6 py-4 border-b border-stone-200 flex items-center gap-2 font-bold text-sm text-[#1F2421]">
          <FileCheck2 className="w-4 h-4 text-[#E85527]" />
          Stored Documents ({docs.length})
        </div>
        {loading ? (
          <div className="p-6 text-sm text-stone-500">Loading documents...</div>
        ) : docs.length === 0 ? (
          <div className="p-8 text-center text-sm text-stone-500">No documents uploaded yet.</div>
        ) : (
          <div className="divide-y divide-stone-200">
            {docs.map((d) => (
              <div key={d.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#1F2421]">{d.title}</span>
                    <StatusBadge status={d.status} />
                    {d.is_simulated && (
                      <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-extrabold">SIMULATED</span>
                    )}
                    {d.vendor_confirmed ? (
                      <span className="text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Fields Confirmed
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-amber-700">Needs Vendor Confirmation</span>
                    )}
                  </div>
                  {d.ai_fallback_used && (
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-2 py-0.5">
                      <AlertTriangle className="w-3 h-3" /> Local fallback used ({d.ai_error || "GEMINI_API_KEY not set"})
                    </div>
                  )}
                  <div className="text-xs text-stone-600">
                    Claimed No: <span className="font-mono">{d.doc_number || "-"}</span> ┬╖ Extracted No: <span className="font-mono">{d.extracted_doc_number || "-"}</span>
                    {d.ocr_used && <span className="ml-2 px-1.5 py-0.5 rounded bg-stone-100 text-[10px] font-bold">OCR</span>}
                  </div>
                  <div className="text-xs text-stone-500 flex items-center gap-2">
                    <span>Expiry: {formatDate(d.expiry_date || d.extracted_expiry_date)}</span>
                    {d.days_remaining !== null && d.days_remaining !== undefined && (
                      <span className={`inline-flex items-center gap-1 font-semibold ${d.days_remaining < 0 ? "text-red-600" : d.days_remaining <= 60 ? "text-amber-700" : "text-emerald-700"}`}>
                        <Clock className="w-3 h-3" />
                        {d.days_remaining < 0 ? `Expired ${Math.abs(d.days_remaining)}d ago` : `${d.days_remaining}d left`}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {!d.vendor_confirmed && (
                    <button onClick={() => openConfirm(d)} className="btn-charcoal px-3 py-1.5 text-xs">
                      Confirm Extracted Fields
                    </button>
                  )}
                  {d.file_download_url && (
                    <button
                      onClick={() => downloadProtectedFile(d.file_download_url!, d.original_filename || `doc_${d.id}`)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-xs font-semibold text-stone-700"
                    >
                      <Download className="w-3.5 h-3.5" /> File
                    </button>
                  )}
                  <button onClick={() => handleDelete(d.id)} className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {confirmDoc && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmSubmit} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-3 shadow-2xl border border-stone-200">
            <h3 className="text-lg font-extrabold text-[#1F2421]">Confirm Extracted Fields</h3>
            <p className="text-xs text-stone-500">
              Review what AI extracted from <strong>{confirmDoc.original_filename}</strong>. Confirmed fields remain claims until verified against a live registry or by an officer.
            </p>
            <input placeholder="Document Number" value={confirmForm.doc_number} onChange={(e) => setConfirmForm({ ...confirmForm, doc_number: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
            <input placeholder="Issuing Authority" value={confirmForm.issuing_authority} onChange={(e) => setConfirmForm({ ...confirmForm, issuing_authority: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
            <input placeholder="Product / IS Code" value={confirmForm.product_code} onChange={(e) => setConfirmForm({ ...confirmForm, product_code: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={confirmForm.issue_date} onChange={(e) => setConfirmForm({ ...confirmForm, issue_date: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
              <input type="date" value={confirmForm.expiry_date} onChange={(e) => setConfirmForm({ ...confirmForm, expiry_date: e.target.value })} className="px-3 py-2 rounded-lg border border-stone-300 text-sm" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConfirmDoc(null)} className="px-4 py-2 text-xs font-semibold text-stone-600">Cancel</button>
              <button type="submit" className="btn-ember px-4 py-2 text-xs">Confirm Fields</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
