export interface StaffAuthSession {
  role: string;
  employeeId: string;
  dbId: string;
  name: string;
  expiry: number | null;
  source: "session" | "local";
}

const STAFF_KEYS = [
  "staff_role",
  "staff_id",
  "staff_db_id",
  "staff_name",
  "staff_expiry",
] as const;

const SHIFT_DURATION_MS = 8 * 60 * 60 * 1000;

/**
 * Reads the active staff session, preferring tab-isolated sessionStorage (demo tabs)
 * and falling back to localStorage (standard /login sessions).
 */
export function getStaffAuth(): StaffAuthSession | null {
  if (typeof window === "undefined") return null;

  const sessionRole = sessionStorage.getItem("staff_role");
  const storage = sessionRole ? sessionStorage : localStorage;
  const source: "session" | "local" = sessionRole ? "session" : "local";

  const role = storage.getItem("staff_role");
  if (!role) return null;

  const rawExpiry = storage.getItem("staff_expiry");
  const parsedExpiry = rawExpiry ? parseInt(rawExpiry, 10) : NaN;

  return {
    role,
    employeeId: storage.getItem("staff_id") || "",
    dbId: storage.getItem("staff_db_id") || "",
    name: storage.getItem("staff_name") || "Staff Member",
    expiry: Number.isFinite(parsedExpiry) ? parsedExpiry : null,
    source,
  };
}

/**
 * Stores a tab-isolated demo staff session in sessionStorage so multiple roles
 * can run simultaneously in separate browser tabs without overwriting each other.
 */
export function setStaffSessionStorage(data: {
  role: string;
  employeeId?: string;
  id?: string;
  staffId?: string;
  name?: string;
}): void {
  if (typeof window === "undefined") return;
  const expiryTime = Date.now() + SHIFT_DURATION_MS;
  sessionStorage.setItem("staff_role", data.role);
  sessionStorage.setItem("staff_id", data.employeeId || "");
  sessionStorage.setItem("staff_db_id", data.id || data.staffId || "");
  sessionStorage.setItem("staff_name", data.name || "Demo Staff");
  sessionStorage.setItem("staff_expiry", expiryTime.toString());
}

/**
 * Clears staff session keys from whichever storage holds the current tab's session.
 * Leaves other tabs' demo sessions and customer device IDs untouched.
 */
export function clearStaffAuth(): void {
  if (typeof window === "undefined") return;
  const hasSessionAuth = Boolean(sessionStorage.getItem("staff_role"));
  const targetStorage = hasSessionAuth ? sessionStorage : localStorage;
  for (const key of STAFF_KEYS) {
    targetStorage.removeItem(key);
  }
}
