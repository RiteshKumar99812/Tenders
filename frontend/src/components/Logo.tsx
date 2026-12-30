import Link from "next/link";

export function Logo({
  href = "/",
  subtitle,
}: {
  dark?: boolean;
  href?: string;
  subtitle?: string;
}) {
  return (
    <Link href={href} className="inline-flex items-baseline gap-2.5 text-[#0f2942] hover:underline decoration-1 underline-offset-4">
      <span className="text-lg font-bold tracking-tight">TenderLens</span>
      {subtitle && (
        <span className="text-xs font-medium text-[#475569] border-l border-[#cbd5e1] pl-2.5">
          {subtitle}
        </span>
      )}
    </Link>
  );
}
