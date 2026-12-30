import Link from "next/link";

export function Logo({
  dark = false,
  href = "/",
  subtitle,
}: {
  dark?: boolean;
  href?: string;
  subtitle?: string;
}) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 group">
      <div className="w-9 h-9 rounded-xl bg-[#E85527] flex items-center justify-center shadow-sm group-hover:bg-[#C9441B] transition-colors">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
          <path d="m8.5 11.2 1.8 1.8 3.6-3.8" />
        </svg>
      </div>
      <div className="leading-tight">
        <div
          className={`text-lg font-bold tracking-tight ${
            dark ? "text-white" : "text-[#1F2421]"
          }`}
        >
          Tender<span className="text-[#E85527]">Lens</span>
        </div>
        {subtitle && (
          <div
            className={`text-[10px] font-semibold uppercase tracking-widest ${
              dark ? "text-stone-400" : "text-stone-500"
            }`}
          >
            {subtitle}
          </div>
        )}
      </div>
    </Link>
  );
}
