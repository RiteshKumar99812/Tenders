"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthSession, getSession } from "@/lib/auth";

export function ProtectedPortal({
  role,
  children,
}: {
  role: "VENDOR" | "GOVT_OFFICER";
  children: (session: AuthSession) => React.ReactNode;
}) {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const s = getSession();
    if (!s || s.role !== role) {
      router.replace(role === "VENDOR" ? "/vendor/login" : "/govt/login");
      return;
    }
    setSession(s);
    setReady(true);
  }, [role, router]);

  if (!ready || !session) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-6">
        <p className="text-sm text-[#475569]">Checking session...</p>
      </div>
    );
  }

  return <>{children(session)}</>;
}
