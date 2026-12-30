"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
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
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (pathname === "/vendor/login") return;
    apiFetch<{ unread: number }>("/api/notifications/unread-count")
      .then((d) => setUnread(d.unread))
      .catch(() => {});
  }, [pathname]);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  if (pathname === "/vendor/login") {
    return <>{children}</>;
  }

  const nav = [
    { href: "/vendor/dashboard", label: "Overview" },
    { href: "/vendor/documents", label: "Documents" },
    { href: "/vendor/tenders", label: "Tenders" },
    { href: "/vendor/profile", label: "Vendor profile" },
    {
      href: "/vendor/notifications",
      label: unread > 0 ? `Expiry alerts (${unread})` : "Expiry alerts",
    },
    { href: "/vendor/sessions", label: "Active sessions" },
  ];

  async function handleSignOut() {
    await apiFetch("/auth/logout", { method: "POST" }).catch(() => {});
    clearSession();
    router.push("/vendor/login");
  }

  return (
    <ProtectedPortal role="VENDOR">
      {(session) => (
        <div className="min-h-screen bg-white flex flex-col">
          <header className="border-b border-[#cbd5e1] bg-white sticky top-0 z-30">
            <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-controls="vendor-sidebar-nav"
                  className="md:hidden btn-secondary text-xs px-2.5 py-1.5"
                >
                  {menuOpen ? "Close" : "Menu"}
                </button>
                <Logo href="/vendor/dashboard" subtitle="Vendor portal" />
              </div>
              <div className="flex items-center gap-3 text-xs sm:text-sm">
                <span className="hidden sm:inline text-[#334155]">
                  {session.full_name || session.email}
                </span>
                <button type="button" onClick={handleSignOut} className="btn-secondary text-xs py-1.5 px-3">
                  Sign out
                </button>
              </div>
            </div>
          </header>

          <div className="flex-1 flex">
            <aside
              id="vendor-sidebar-nav"
              className={`${
                menuOpen ? "block fixed inset-x-0 top-14 z-20 border-b border-[#cbd5e1]" : "hidden"
              } md:block md:static md:w-56 shrink-0 bg-[#f8fafc] md:border-r border-[#e2e8f0] p-3`}
            >
              <nav aria-label="Vendor navigation" className="space-y-0.5">
                {nav.map((item) => {
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`block px-3 py-2 rounded text-sm font-medium ${
                        active
                          ? "bg-[#0f2942] text-white"
                          : "text-[#334155] hover:bg-[#e2e8f0]/60 hover:text-[#0f172a]"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
              {session.vendor_profile_id && (
                <div className="mt-4 pt-3 border-t border-[#e2e8f0]">
                  <Link
                    href={`/vendors/${session.vendor_profile_id}`}
                    className="block px-3 py-1.5 text-xs font-semibold text-[#0f2942] underline"
                  >
                    View public profile
                  </Link>
                </div>
              )}
              <div className="mt-4 pt-3 border-t border-[#e2e8f0] px-3 text-xs text-[#475569] break-all">
                {session.email}
              </div>
            </aside>

            <main id="main-content" className="flex-1 min-w-0 p-4 sm:p-6 max-w-6xl w-full">
              {children}
            </main>
          </div>
        </div>
      )}
    </ProtectedPortal>
  );
}
