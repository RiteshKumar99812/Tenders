export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const s = (status || "").toUpperCase();
  let cls = "bg-stone-100 text-stone-700 border-stone-200";
  if (
    ["PASS", "VERIFIED", "QUALIFIED", "AWARDED", "APPROVED", "ACTIVE", "L1", "L2"].includes(s)
  ) {
    cls = "bg-emerald-50 text-emerald-700 border-emerald-200";
  } else if (
    ["FAIL", "EXPIRED", "DISQUALIFIED", "REJECTED", "DEBARRED", "CRITICAL"].includes(s)
  ) {
    cls = "bg-red-50 text-red-700 border-red-200";
  } else if (
    ["FLAGGED", "EXPIRING_SOON", "WARNING", "FLAGGED_COMMITTEE"].includes(s)
  ) {
    cls = "bg-amber-50 text-amber-800 border-amber-200";
  } else if (["MANUAL_REQUIRED", "PENDING", "OPEN", "SUBMITTED"].includes(s)) {
    cls = "bg-indigo-50 text-indigo-700 border-indigo-200";
  } else if (["EVALUATED", "CHECKLIST_CONFIRMED"].includes(s)) {
    cls = "bg-orange-50 text-[#C9441B] border-orange-200";
  }

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${cls}`}
    >
      {label || status.replace(/_/g, " ")}
    </span>
  );
}
