function humanize(value: string): string {
  const s = (value || "").trim();
  if (!s) return "Unknown";
  if (/^(L\d+|QCBS #\d+|QCBS)$/i.test(s)) return s;
  const lower = s.replace(/_/g, " ").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const s = (status || "").toUpperCase();
  let cls = "bg-[#f8fafc] text-[#334155] border-[#cbd5e1]";

  if (["PASS", "VERIFIED", "QUALIFIED", "AWARDED", "APPROVED", "ACTIVE", "L1", "L2", "SUCCESS"].includes(s)) {
    cls = "bg-[#f0fdf4] text-[#166534] border-[#bbf7d0]";
  } else if (["FAIL", "EXPIRED", "DISQUALIFIED", "REJECTED", "DEBARRED", "CRITICAL"].includes(s)) {
    cls = "bg-[#fef2f2] text-[#991b1b] border-[#fecaca]";
  } else if (["FLAGGED", "EXPIRING_SOON", "WARNING", "FLAGGED_COMMITTEE", "MANUAL_REQUIRED", "PENDING"].includes(s)) {
    cls = "bg-[#fffbeb] text-[#92400e] border-[#fde68a]";
  }

  return (
    <span
      className={`inline-block px-2 py-0.5 rounded text-xs font-semibold border whitespace-nowrap ${cls}`}
    >
      {label || humanize(status)}
    </span>
  );
}
