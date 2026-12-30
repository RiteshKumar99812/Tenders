"use client";

import { useEffect, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate, formatINR } from "@/lib/api";
import { Tender } from "@/lib/types";

export default function VendorTendersPage() {
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [search, setSearch] = useState("");
  const [portalFilter, setPortalFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [activeTender, setActiveTender] = useState<Tender | null>(null);
  const [bidForm, setBidForm] = useState({
    quoted_price: "",
    portal_bid_ref: "",
    claimed_bis_licence: "",
    technical_proposal: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function load() {
    setLoading(true);
    try {
      const d = await apiFetch<Tender[]>("/api/tenders/vendor/discover");
      setTenders(d);
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Failed to load tenders." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleBidSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeTender) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/tenders/${activeTender.id}/bids`, {
        method: "POST",
        body: JSON.stringify({
          quoted_price: Number(bidForm.quoted_price),
          price_unit: activeTender.price_unit,
          portal_bid_ref: bidForm.portal_bid_ref || undefined,
          claimed_bis_licence: bidForm.claimed_bis_licence || undefined,
          technical_proposal: bidForm.technical_proposal || undefined,
        }),
      });
      setActiveTender(null);
      setBidForm({ quoted_price: "", portal_bid_ref: "", claimed_bis_licence: "", technical_proposal: "" });
      setFeedback({ type: "success", text: "Bid reference recorded for evaluation." });
      await load();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Could not submit bid." });
    } finally {
      setSubmitting(false);
    }
  }

  const filtered = tenders.filter((t) => {
    const matchPortal = portalFilter === "ALL" || t.portal_name === portalFilter;
    const q = search.toLowerCase();
    const matchQ =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.tender_ref.toLowerCase().includes(q) ||
      t.department.toLowerCase().includes(q);
    return matchPortal && matchQ;
  });

  return (
    <div className="space-y-5">
      <div className="border-b border-[#e2e8f0] pb-4">
        <h1 className="text-[22px] font-semibold text-[#0f172a]">Tenders</h1>
        <p className="text-sm text-[#475569] mt-0.5">
          Submit your official bid on the government website first (GeM or CPPP), then record the bid reference here.
        </p>
      </div>

      {feedback && (
        <div className={feedback.type === "error" ? "banner-error" : "banner-pass"} role="alert">
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px]">
          <label htmlFor="tender-search" className="sr-only">Search tenders</label>
          <input
            id="tender-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by reference, title, or department"
            className="field-input"
          />
        </div>
        <div className="flex items-center gap-1" role="group" aria-label="Filter by portal">
          {["ALL", "GeM", "CPPP"].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPortalFilter(p)}
              className={portalFilter === p ? "btn-primary text-xs py-2 px-3" : "btn-secondary text-xs py-2 px-3"}
            >
              {p === "ALL" ? "All portals" : p}
            </button>
          ))}
        </div>
      </div>

      <div className="panel overflow-x-auto">
        {loading ? (
          <div className="p-5 text-sm text-[#475569]">Loading tenders...</div>
        ) : filtered.length === 0 ? (
          <div className="p-6 text-sm text-[#475569]">
            {tenders.length === 0
              ? "No government tenders have been published yet."
              : "No tenders match your current search or filter."}
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Reference</th>
                <th>Tender title</th>
                <th>Department</th>
                <th>Portal</th>
                <th>Deadline</th>
                <th>Status</th>
                <th>Claim match</th>
                <th>Official link</th>
                <th>Bid</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((t) => (
                <tr key={t.id}>
                  <td className="font-mono text-xs whitespace-nowrap">{t.tender_ref}</td>
                  <td>
                    <div className="font-medium">{t.title}</div>
                    {t.eligibility?.missing?.length ? (
                      <div className="text-xs text-[#92400e] mt-1">
                        Missing: {t.eligibility.missing.join(", ")}
                      </div>
                    ) : null}
                  </td>
                  <td className="text-xs text-[#334155]">{t.department}</td>
                  <td className="text-xs whitespace-nowrap">
                    <div>{t.portal_name}</div>
                    <div className="text-[#475569]">{t.evaluation_method}</div>
                  </td>
                  <td className="text-xs whitespace-nowrap">{formatDate(t.submission_deadline)}</td>
                  <td>
                    <StatusBadge status={t.status} />
                  </td>
                  <td className="text-xs tabular-nums whitespace-nowrap">
                    {t.rules?.length ? `${t.eligibility?.match_percent ?? 0}%` : "No rules"}
                  </td>
                  <td className="whitespace-nowrap">
                    <a
                      href={t.official_apply_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-[#0f2942] underline"
                    >
                      Apply on {t.portal_name}
                    </a>
                  </td>
                  <td className="whitespace-nowrap">
                    {t.my_bid ? (
                      <div className="space-y-1">
                        <div className="text-xs font-mono">{formatINR(t.my_bid.quoted_price)}</div>
                        <StatusBadge status={t.my_bid.status} label={t.my_bid.rank_label || undefined} />
                      </div>
                    ) : t.status === "EVALUATED" || t.status === "AWARDED" ? (
                      <span className="text-xs text-[#475569]">Closed</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveTender(t)}
                        className="btn-primary text-xs px-2.5 py-1"
                      >
                        Submit bid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {activeTender && (
        <div
          className="fixed inset-0 z-50 bg-[#0f172a]/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bid-modal-title"
        >
          <form onSubmit={handleBidSubmit} className="bg-white border border-[#cbd5e1] rounded-md max-w-md w-full p-5 space-y-4 shadow-md">
            <div className="space-y-1 border-b border-[#e2e8f0] pb-2.5">
              <div className="font-mono text-xs text-[#475569]">{activeTender.tender_ref}</div>
              <h3 id="bid-modal-title" className="text-base font-semibold text-[#0f172a]">
                Submit bid
              </h3>
            </div>
            <div className="banner-neutral text-xs">
              Complete your official bid on{" "}
              <a href={activeTender.official_apply_url} target="_blank" rel="noreferrer" className="font-semibold underline text-[#0f2942]">
                {activeTender.portal_name}
              </a>{" "}
              first, then record your reference and price here.
            </div>
            <div>
              <label htmlFor="b-price" className="field-label">
                Quoted price (INR {activeTender.price_unit || "per unit"})
              </label>
              <input
                id="b-price"
                type="number"
                step="0.01"
                required
                value={bidForm.quoted_price}
                onChange={(e) => setBidForm({ ...bidForm, quoted_price: e.target.value })}
                className="field-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="b-ref" className="field-label">
                Official {activeTender.portal_name} bid reference ID (optional)
              </label>
              <input
                id="b-ref"
                value={bidForm.portal_bid_ref}
                onChange={(e) => setBidForm({ ...bidForm, portal_bid_ref: e.target.value })}
                className="field-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="b-bis" className="field-label">
                Claimed BIS licence number (optional)
              </label>
              <input
                id="b-bis"
                value={bidForm.claimed_bis_licence}
                onChange={(e) => setBidForm({ ...bidForm, claimed_bis_licence: e.target.value })}
                className="field-input font-mono"
              />
            </div>
            <div>
              <label htmlFor="b-prop" className="field-label">
                Technical proposal summary (optional)
              </label>
              <textarea
                id="b-prop"
                rows={3}
                value={bidForm.technical_proposal}
                onChange={(e) => setBidForm({ ...bidForm, technical_proposal: e.target.value })}
                className="field-input"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setActiveTender(null)} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-primary">
                {submitting ? "Submitting..." : "Submit bid"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
