"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Search,
  Send,
  AlertCircle,
  X,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { apiFetch, formatDate } from "@/lib/api";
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
      setFeedback({ type: "success", text: "Bid packet recorded for TenderLens verification!" });
      await load();
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "Could not submit bid" });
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
    <div className="space-y-6">
      <div>
        <div className="text-xs font-bold uppercase tracking-widest text-[#E85527]">
          Multi-Portal Tender Discovery
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F2421]">
          Open Government Tenders
        </h1>
        <p className="text-sm text-stone-500 mt-1">
          Official bidding always happens on the government website first (GeM /
          CPPP / eProcure). Use the direct apply link below, then record your bid
          reference here for instant compliance verification and tracking.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-sm border ${
            feedback.type === "error"
              ? "bg-red-50 border-red-200 text-red-700"
              : "bg-emerald-50 border-emerald-200 text-emerald-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by tender title, reference, department..."
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-300 bg-white text-sm"
          />
        </div>
        <div className="flex gap-1.5 bg-white border border-stone-200 rounded-xl p-1">
          {["ALL", "GeM", "CPPP"].map((p) => (
            <button
              key={p}
              onClick={() => setPortalFilter(p)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                portalFilter === p
                  ? "bg-[#232624] text-white"
                  : "text-stone-600 hover:bg-stone-100"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="text-sm text-stone-500 animate-pulse">Loading tenders...</div>
      ) : filtered.length === 0 ? (
        <div className="card-elevated p-10 text-center space-y-1.5">
          <div className="text-sm font-bold text-[#1F2421]">No matching tenders found</div>
          <p className="text-xs text-stone-500">
            {tenders.length === 0
              ? "No government tenders have been published yet. Check back once an evaluation officer publishes a tender."
              : "Try clearing your search or switching the portal filter."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {filtered.map((t) => {
            const pct = t.eligibility?.match_percent ?? 0;
            return (
              <div key={t.id} className="card-elevated p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span className="px-2 py-0.5 rounded bg-[#232624] text-white text-[10px] font-bold">
                        {t.portal_name}
                      </span>
                      <span className="font-mono text-xs text-stone-500">
                        {t.tender_ref}
                      </span>
                      <StatusBadge status={t.status} />
                      <StatusBadge status={t.evaluation_method} />
                    </div>
                    <h2 className="text-lg font-extrabold text-[#1F2421]">
                      {t.title}
                    </h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {t.department} · Est. Value: ₹{t.estimated_value_lakhs} Lakh · Deadline:{" "}
                      {formatDate(t.submission_deadline)}
                    </p>
                  </div>

                  {/* Pre-check match gauge */}
                  <div className="bg-stone-50 border border-stone-200 rounded-xl px-4 py-3 min-w-[160px] text-center">
                    <div className="text-[11px] font-bold uppercase text-stone-400">
                      Vault Eligibility Match
                    </div>
                    <div
                      className={`text-2xl font-extrabold mt-0.5 ${
                        pct >= 80
                          ? "text-emerald-700"
                          : pct >= 50
                          ? "text-amber-700"
                          : "text-red-600"
                      }`}
                    >
                      {pct}%
                    </div>
                    <div className="mt-1.5 h-1.5 rounded-full bg-stone-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 80
                            ? "bg-emerald-600"
                            : pct >= 50
                            ? "bg-amber-500"
                            : "bg-red-500"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {t.eligibility?.missing?.length ? (
                  <div className="rounded-xl bg-amber-50/70 border border-amber-200 p-3 flex items-start gap-2 text-xs text-amber-900">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                    <div>
                      <span className="font-bold">Missing / Expiring Gates: </span>
                      {t.eligibility.missing.join(" · ")}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl bg-stone-50 border border-stone-200 p-3 flex items-center gap-2 text-xs text-stone-700 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    {(t.rules?.length || 0) === 0
                      ? "No rules published on this tender yet — officer confirmation pending."
                      : "Vault has matching claimed documents (official PASS still requires live registry or officer verification)."}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100">
                  <a
                    href={t.official_apply_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border-2 border-[#E85527] text-[#E85527] hover:bg-orange-50 text-xs font-bold transition-colors"
                  >
                    Apply on Official {t.portal_name} Portal
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  {t.my_bid ? (
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-stone-500">Your Bid: ₹{t.my_bid.quoted_price}</span>
                      <StatusBadge
                        status={t.my_bid.status}
                        label={t.my_bid.rank_label || t.my_bid.status}
                      />
                    </div>
                  ) : (
                    <button
                      onClick={() => setActiveTender(t)}
                      className="btn-charcoal px-4 py-2 text-xs inline-flex items-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" /> Record Bid for Verification
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bid Modal */}
      {activeTender && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleBidSubmit}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-stone-200"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-[#E85527]">
                  {activeTender.tender_ref}
                </div>
                <h3 className="text-lg font-extrabold text-[#1F2421]">
                  Submit Bid Packet for Verification
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveTender(null)}
                className="p-1.5 rounded-lg hover:bg-stone-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-stone-500 bg-stone-50 p-3 rounded-lg border border-stone-200">
              Note: Complete official bid submission on{" "}
              <a
                href={activeTender.official_apply_url}
                target="_blank"
                rel="noreferrer"
                className="font-bold text-[#E85527] underline"
              >
                {activeTender.portal_name}
              </a>{" "}
              first, then record your reference ID and quote here.
            </p>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Quoted Price (₹ {activeTender.price_unit || "unit"}) *
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={bidForm.quoted_price}
                onChange={(e) =>
                  setBidForm({ ...bidForm, quoted_price: e.target.value })
                }
                placeholder={
                  activeTender.price_benchmark
                    ? `Benchmark: ${activeTender.price_benchmark}`
                    : "Enter quote"
                }
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Official {activeTender.portal_name} Bid Reference ID
              </label>
              <input
                value={bidForm.portal_bid_ref}
                onChange={(e) =>
                  setBidForm({ ...bidForm, portal_bid_ref: e.target.value })
                }
                placeholder="e.g. GEM-BID-2026-90821"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Claimed BIS Licence Number (optional — verified during evaluation)
              </label>
              <input
                value={bidForm.claimed_bis_licence}
                onChange={(e) =>
                  setBidForm({ ...bidForm, claimed_bis_licence: e.target.value })
                }
                placeholder="e.g. CM/L-9023411"
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Technical Proposal / Delivery Commitment
              </label>
              <textarea
                rows={3}
                value={bidForm.technical_proposal}
                onChange={(e) =>
                  setBidForm({ ...bidForm, technical_proposal: e.target.value })
                }
                placeholder="Summarize delivery SLA, product grade, and quality assurance..."
                className="w-full px-3 py-2 rounded-lg border border-stone-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveTender(null)}
                className="px-4 py-2 rounded-lg text-sm font-semibold text-stone-600 hover:bg-stone-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-ember px-5 py-2 text-sm"
              >
                {submitting ? "Submitting..." : "Submit for Verification"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
