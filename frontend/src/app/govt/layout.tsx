"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  History,
  Laptop,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  ShieldAlert,
  UserPlus,
  Users,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { ProtectedPortal } from "@/components/ProtectedPortal";
import { apiFetch } from "@/lib/api";
import { clearSession } from "@/lib/auth";

export default function GovtLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  if (pathname === "/govt/login") {
    return <>{children}</>;
  }

  const nav = [
    { href: "/govt/dashboard", label: "Command Center", icon: LayoutDashboard },
    { href: "/govt/tenders", label: "Tenders & Evaluation", icon: FileSpreadsheet },
    { href: "/govt/tenders/new", label: "Publish & Extract NIT", icon: PlusCircle },
    { href: "/govt/analytics", label: "Fraud & Collusion Graph", icon: ShieldAlert },
    { href: "/govt/vendors", label: "Vendor Registry", icon: Users },
    { href: "/govt/officers", label: "Invite Officer", icon: UserPlus },
    { href: "/govt/sessions", label: "Active Sessions", icon: Laptop },
    { href: "/govt/audit", label: "Audit Trail", icon: History },
  ];

  return (
    <ProtectedPortal role="GOVT_OFFICER">
      {(session) => (
        <div className="min-h-screen flex bg-[#F4F4F1]">
          <aside className="w-64 shrink-0 bg-[#1B1E1C] text-white flex flex-col justify-between p-5 hidden md:flex">
            <div>
              <Logo dark href="/govt/dashboard" subtitle="Govt Evaluation Portal" />
              <div className="mt-8 space-y-1">
                {nav.map((item) => {
                  const Icon = item.icon;
                  const active =
                    pathname === item.href ||
                    (item.href === "/govt/tenders" &&
                      pathname.startsWith("/govt/tenders/") &&
                      pathname !== "/govt/tenders/new");
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                        active
                          ? "bg-[#E85527] text-white shadow-sm"
                          : "text-stone-300 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-white/10">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#F17A53] mb-0.5">
                Evaluation Officer
              </div>
              <div className="text-xs font-semibold text-white truncate">
                {session.full_name || "Officer"}
              </div>
              <div className="text-[11px] text-stone-400 truncate mb-3">
                {session.email}
              </div>
              <button
                onClick={async () => {
                  await apiFetch("/auth/logout", { method: "POST" }).catch(() => {});
                  clearSession();
                  router.push("/govt/login");
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </aside>

          <div className="flex-1 flex flex-col min-w-0">
            <header className="md:hidden bg-[#1B1E1C] text-white px-4 py-3 flex items-center justify-between">
              <Logo dark href="/govt/dashboard" />
              <div className="flex items-center gap-2 text-xs">
                <Link href="/govt/tenders" className="px-2 py-1 rounded bg-white/10">
                  Tenders
                </Link>
                <Link href="/govt/analytics" className="px-2 py-1 rounded bg-white/10">
                  Fraud
                </Link>
                <Link href="/govt/audit" className="px-2 py-1 rounded bg-white/10">
                  Audit
                </Link>
              </div>
            </header>
            <main className="flex-1 p-5 sm:p-8 max-w-7xl w-full mx-auto">
              {children}
            </main>
          </div>
        </div>
      )}
    </ProtectedPortal>
  );
}
