"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Briefcase,
  FileCheck2,
  Laptop,
  LayoutDashboard,
  LogOut,
  Search,
  UserCircle2,
} from "lucide-react";
import { Logo } from "@/components/Logo";
import { ProtectedPortal } from "@/components/ProtectedPortal";
import { apiFetch } from "@/lib/api";
import { clearSession } from "@/lib/auth";

export default function VendorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (pathname === "/vendor/login") return;
    apiFetch<{ unread: number }>("/api/notifications/unread-count")
      .then((d) => setUnread(d.unread))
      .catch(() => {});
  }, [pathname]);

  if (pathname === "/vendor/login") {
    return <>{children}</>;
  }

  const nav = [
    { href: "/vendor/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/vendor/documents", label: "Document Vault", icon: FileCheck2 },
    { href: "/vendor/tenders", label: "Discover Tenders", icon: Search },
    { href: "/vendor/profile", label: "Vendor Profile", icon: UserCircle2 },
    {
      href: "/vendor/notifications",
      label: "Expiry Alerts",
      icon: Bell,
      badge: unread,
    },
    { href: "/vendor/sessions", label: "Active Sessions", icon: Laptop },
  ];

  return (
    <ProtectedPortal role="VENDOR">
      {(session) => (
        <div className="min-h-screen flex bg-[#F4F4F1]">
          <aside className="w-64 shrink-0 bg-[#232624] text-white flex flex-col justify-between p-5 hidden md:flex">
            <div>
              <Logo dark href="/vendor/dashboard" subtitle="Vendor Portal" />
              <div className="mt-8 space-y-1">
                {nav.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                        active
                          ? "bg-[#E85527] text-white shadow-sm"
                          : "text-stone-300 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </span>
                      {item.badge ? (
                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-white text-[#C9441B]">
                          {item.badge}
                        </span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
              {session.vendor_profile_id && (
                <Link
                  href={`/vendors/${session.vendor_profile_id}`}
                  className="mt-6 flex items-center gap-2 px-3.5 py-2 rounded-xl border border-white/15 text-xs text-stone-300 hover:bg-white/10"
                >
                  <Briefcase className="w-3.5 h-3.5 text-[#F17A53]" />
                  View Public Profile
                </Link>
              )}
            </div>

            <div className="pt-4 border-t border-white/10">
              <div className="text-xs font-semibold text-white truncate">
                {session.full_name || "Vendor User"}
              </div>
              <div className="text-[11px] text-stone-400 truncate mb-3">
                {session.email}
              </div>
              <button
                onClick={async () => {
                  await apiFetch("/auth/logout", { method: "POST" }).catch(() => {});
                  clearSession();
                  router.push("/vendor/login");
                }}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </aside>

          <div className="flex-1 flex flex-col min-w-0">
            <header className="md:hidden bg-[#232624] text-white px-4 py-3 flex items-center justify-between">
              <Logo dark href="/vendor/dashboard" />
              <div className="flex items-center gap-2 text-xs">
                <Link href="/vendor/documents" className="px-2 py-1 rounded bg-white/10">
                  Vault
                </Link>
                <Link href="/vendor/tenders" className="px-2 py-1 rounded bg-white/10">
                  Tenders
                </Link>
                <Link href="/vendor/profile" className="px-2 py-1 rounded bg-white/10">
                  Profile
                </Link>
              </div>
            </header>
            <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full mx-auto">
              {children}
            </main>
          </div>
        </div>
      )}
    </ProtectedPortal>
  );
}
