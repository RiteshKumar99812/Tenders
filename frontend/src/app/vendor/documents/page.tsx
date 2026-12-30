"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, downloadProtectedFile, formatDate } from "@/lib/api";
import { VendorDocument } from "@/lib/types";

const DOC_TYPES = [
  { value: "BIS_LICENCE", label: "BIS licence" },
  { value: "GST_CERT", label: "GST certificate" },
  { value: "MCA_INC", label: "MCA incorporation certificate" },
  { value: "ISO_9001", label: "ISO 9001 certificate" },
  { value: "MSME_UDYAM", label: "MSME / Udyam registration" },
  { value: "BALANCE_SHEET", label: "Audited balance sheet" },
  { value: "EXPERIENCE_CERT", label: "Work completion certificate" },
  { value: "PAN", label: "PAN card" },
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
      setErr(e.message || "Failed to load documents.");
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
      setErr("Attach a PDF, JPG, or PNG file.");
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
        `Uploaded "${created.title}". Review and confirm extracted fields below. Status remains Manual required until verified by a live source or officer.`
      );
      setForm({ doc_type: "BIS_LICENCE", title: "", doc_number: "", product_code: "", issue_date: "", expiry_date: "" });
      setFile(null);
      await loadDocs();
    } catch (error: any) {
      setErr(error.message || "Upload failed.");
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
    setErr("");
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
      setMsg("Extracted fields confirmed. Values remain claims until verified against a registry or by an officer.");
      await loadDocs();
    } catch (e: any) {
      setErr(e.message || "Confirmation failed.");
    }
  }

  async function handleDelete(id: number) {
    setErr("");
    try {
      await apiFetch(`/api/vendor/documents/${id}`, { method: "DELETE" });
      await loadDocs();
    } catch (e: any) {
      setErr(e.message || "Delete failed.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-[#e2e8f0] pb-4">
        <h1 className="text-[22px] font-semibold text-[#0f172a]">Documents</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          Upload PDF, JPG, or PNG files (maximum 10 MB). Vendor-entered values are treated as claims, not proof.
        </p>
      </div>

      {msg && <div className="banner-pass" role="status">{msg}</div>}
      {err && <div className="banner-error" role="alert">{err}</div>}

      <form onSubmit={handleUpload} className="panel p-5 space-y-4">
        <h2 className="text-base font-semibold text-[#0f172a]">Upload document</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div>
            <label htmlFor="d-type" className="field-label">Document type</label>
            <select id="d-type" value={form.doc_type} onChange={(e) => setForm({ ...form, doc_type: e.target.value })} className="field-input">
              {DOC_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="d-title" className="field-label">Document title</label>
            <input id="d-title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="field-input" />
          </div>
          <div>
            <label htmlFor="d-num" className="field-label">Claimed document number (optional)</label>
            <input id="d-num" value={form.doc_number} onChange={(e) => setForm({ ...form, doc_number: e.target.value })} className="field-input font-mono" />
          </div>
          <div>
            <label htmlFor="d-code" className="field-label">IS / scope code (optional)</label>
            <input id="d-code" value={form.product_code} onChange={(e) => setForm({ ...form, product_code: e.target.value })} className="field-input" />
          </div>
          <div>
            <label htmlFor="d-issue" className="field-label">Claimed issue date (optional)</label>
            <input id="d-issue" type="date" value={form.issue_date} onChange={(e) => setForm({ ...form, issue_date: e.target.value })} className="field-input" />
          </div>
          <div>
            <label htmlFor="d-exp" className="field-label">Claimed expiry date (optional)</label>
            <input id="d-exp" type="date" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} className="field-input" />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            <label htmlFor="d-file" className="field-label">File (PDF, JPG, or PNG)</label>
            <input
              id="d-file"
              type="file"
              required
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
              className="text-sm text-[#334155]"
            />
          </div>
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? "Uploading..." : "Upload document"}
          </button>
        </div>
      </form>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-[#0f172a]">
          Uploaded documents ({docs.length})
        </h2>
        <div className="panel overflow-x-auto">
          {loading ? (
            <div className="p-5 text-sm text-[#475569]">Loading documents...</div>
          ) : docs.length === 0 ? (
            <div className="p-6 text-sm text-[#475569]">No documents uploaded yet.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Claimed number</th>
                  <th>Extracted number</th>
                  <th>Expiry date</th>
                  <th>Status</th>
                  <th>Confirmation</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <div className="font-medium">{d.title}</div>
                      <div className="text-xs text-[#475569]">
                        {d.doc_type.replace(/_/g, " ")}
                        {d.ocr_used ? " (OCR)" : ""}
                      </div>
                      {d.ai_fallback_used && (
                        <div className="mt-1 text-xs font-semibold text-[#92400e] bg-[#fffbeb] border border-[#fde68a] rounded px-1.5 py-0.5 inline-block">
                          Local fallback used: {d.ai_error || "AI unavailable"}
                        </div>
                      )}
                    </td>
                    <td className="font-mono text-xs">{d.doc_number || "—"}</td>
                    <td className="font-mono text-xs">{d.extracted_doc_number || "—"}</td>
                    <td className="text-xs whitespace-nowrap">
                      <div>{formatDate(d.expiry_date || d.extracted_expiry_date)}</div>
                      {d.days_remaining !== null && d.days_remaining !== undefined && (
                        <div
                          className={
                            d.days_remaining < 0
                              ? "text-[#991b1b] font-semibold"
                              : d.days_remaining <= 60
                              ? "text-[#92400e] font-semibold"
                              : "text-[#166534]"
                          }
                        >
                          {d.days_remaining < 0
                            ? `Expired ${Math.abs(d.days_remaining)}d ago`
                            : `${d.days_remaining}d left`}
                        </div>
                      )}
                    </td>
                    <td className="space-y-1">
                      <StatusBadge status={d.status} />
                      {d.is_simulated && (
                        <div className="text-xs font-bold text-[#991b1b]">SIMULATED</div>
                      )}
                    </td>
                    <td className="text-xs whitespace-nowrap">
                      {d.vendor_confirmed ? (
                        <span className="text-[#166534] font-semibold">Confirmed</span>
                      ) : (
                        <span className="text-[#92400e] font-semibold">Needs confirmation</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <div className="flex flex-wrap items-center gap-2">
                        {!d.vendor_confirmed && (
                          <button type="button" onClick={() => openConfirm(d)} className="btn-secondary text-xs px-2.5 py-1">
                            Confirm fields
                          </button>
                        )}
                        {d.file_download_url && (
                          <button
                            type="button"
                            onClick={() => downloadProtectedFile(d.file_download_url!, d.original_filename || `doc_${d.id}`)}
                            className="btn-secondary text-xs px-2.5 py-1"
                          >
                            Download
                          </button>
                        )}
                        <button type="button" onClick={() => handleDelete(d.id)} className="btn-danger text-xs px-2.5 py-1">
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {confirmDoc && (
        <div
          className="fixed inset-0 z-50 bg-[#0f172a]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-doc-title"
        >
          <form onSubmit={handleConfirmSubmit} className="bg-white border border-[#cbd5e1] rounded-md max-w-md w-full p-5 space-y-3 shadow-md">
            <h3 id="confirm-doc-title" className="text-base font-semibold text-[#0f172a]">
              Confirm extracted fields
            </h3>
            <p className="text-xs text-[#475569]">
              Review values extracted from <strong>{confirmDoc.original_filename}</strong>. Confirmed values remain claims until verified on a registry or by an officer.
            </p>
            <div>
              <label htmlFor="c-num" className="field-label">Document number</label>
              <input id="c-num" value={confirmForm.doc_number} onChange={(e) => setConfirmForm({ ...confirmForm, doc_number: e.target.value })} className="field-input font-mono" />
            </div>
            <div>
              <label htmlFor="c-auth" className="field-label">Issuing authority</label>
              <input id="c-auth" value={confirmForm.issuing_authority} onChange={(e) => setConfirmForm({ ...confirmForm, issuing_authority: e.target.value })} className="field-input" />
            </div>
            <div>
              <label htmlFor="c-code" className="field-label">Product / IS code</label>
              <input id="c-code" value={confirmForm.product_code} onChange={(e) => setConfirmForm({ ...confirmForm, product_code: e.target.value })} className="field-input" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="c-issue" className="field-label">Issue date</label>
                <input id="c-issue" type="date" value={confirmForm.issue_date} onChange={(e) => setConfirmForm({ ...confirmForm, issue_date: e.target.value })} className="field-input" />
              </div>
              <div>
                <label htmlFor="c-exp" className="field-label">Expiry date</label>
                <input id="c-exp" type="date" value={confirmForm.expiry_date} onChange={(e) => setConfirmForm({ ...confirmForm, expiry_date: e.target.value })} className="field-input" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setConfirmDoc(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Confirm fields
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
