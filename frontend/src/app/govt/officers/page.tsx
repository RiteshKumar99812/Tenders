"use client";

import { useState } from "react";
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
      setError(err.message || "Failed to create officer account.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="border-b border-[#e2e8f0] pb-4">
        <h1 className="text-[22px] font-semibold text-[#0f172a]">Invite officer</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          Public officer signup is disabled. Create an evaluation officer account here or via{" "}
          <code className="font-mono text-xs">backend/scripts/create_officer.py</code>.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="panel p-5 space-y-4">
        {error && <div className="banner-error" role="alert">{error}</div>}
        {created && (
          <div className="banner-pass" role="status">
            Created officer account for {created.full_name} ({created.email}), department {created.department}, ID {created.officer_id}.
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="o-name" className="field-label">Full name</label>
            <input id="o-name" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="field-input" />
          </div>
          <div>
            <label htmlFor="o-email" className="field-label">Official email address</label>
            <input id="o-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="field-input" />
          </div>
          <div>
            <label htmlFor="o-dept" className="field-label">Department / ministry</label>
            <input id="o-dept" required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="field-input" />
          </div>
          <div>
            <label htmlFor="o-id" className="field-label">Officer ID</label>
            <input id="o-id" required value={form.officer_id} onChange={(e) => setForm({ ...form, officer_id: e.target.value })} className="field-input font-mono" />
          </div>
          <div>
            <label htmlFor="o-pw" className="field-label">Temporary password (min 8 characters)</label>
            <input id="o-pw" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="field-input" />
          </div>
          <div>
            <label htmlFor="o-phone" className="field-label">Phone (optional)</label>
            <input id="o-phone" value={form.phone_number} onChange={(e) => setForm({ ...form, phone_number: e.target.value })} className="field-input" />
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-[#e2e8f0]">
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? "Creating..." : "Create officer account"}
          </button>
        </div>
      </form>
    </div>
  );
}
