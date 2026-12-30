export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface AuthSession {
  access_token: string;
  token_type: string;
  role: "VENDOR" | "GOVT_OFFICER";
  user_id: number;
  full_name: string;
  email: string;
  vendor_profile_id?: number | null;
}

const SESSION_KEY = "tenderlens_session";

export function saveSession(session: AuthSession) {
  if (typeof window === "undefined") return;
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export function clearSession() {
  if (typeof window === "undefined") return;
  localStorage.removeItem(SESSION_KEY);
}

export function getToken(): string | null {
  return getSession()?.access_token || null;
}
