"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, ShieldCheck, UserPlus } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function InviteOfficerPage() {
  const [form, setForm] = useState({
    full_name: "",
    email: "",
    password: "",
    department: "",
    officer_id: "",
    phone_number: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<any>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    setCreated(null);
    try {
      const res = await apiFetch("/users/invite-officer", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          phone_number: form.phone_number || null,
        }),
      });
      setCreated(res);
      setForm({ full_name: "", email: "", password: "", department: "", officer_id: "", phone_number: "" });
    } catch (err: any) {
      setError(err.message || "Failed to invite officer");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
          Access Control
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
          Invite Government Officer
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Public officer signup is disabled. Provision new evaluation officers here or via{" "}
          <code>backend/scripts/create_officer.py</code>. Every invite is recorded in the audit log.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="card-elevated p-6 space-y-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1F2421]">
          <UserPlus className="w-4 h-4 text-[#E85527]" />
          New Officer Credentials
        </div>

        {error && (
          <div className="flex items-center gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" /> {error}
          </div>
        )}
        {created && (
          <div className="flex items-start gap-2 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Officer account created!</div>
              <div>{created.full_name} ({created.email}) ┬╖ Dept: {created.department} ┬╖ ID: {created.officer_id}</div>
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Full Name *</label>
            <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Official Email *</label>
            <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Department / Ministry *</label>
            <input required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Officer ID *</label>
            <input required value={form.officer_id} onChange={(e) => setForm({ ...form, officer_id: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-mono" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Temporary Password (min 8 chars) *</label>
            <input type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Phone (optional)</label>
            <input value={form.phone_number} onChange={(e) => setForm({ ...form, phone_number: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm" />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-[11px] text-stone-500 inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#E85527]" /> Audited via immutable log
          </span>
          <button type="submit" disabled={submitting} className="btn-ember px-5 py-2.5 text-sm">
            {submitting ? "Creating..." : "Create Officer Account"}
          </button>
        </div>
      </form>
    </div>
  );
}
