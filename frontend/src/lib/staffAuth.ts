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

const DEMO_MODE_KEY = "foodie_demo_mode";
const DEMO_ROLE_LABEL_KEY = "foodie_demo_role_label";
const DEMO_CHANGE_EVENT = "foodie-demo-change";
export const DEMO_READONLY_EVENT = "foodie-demo-readonly";
export const DEMO_READ_ONLY_MESSAGE = "Disabled in Demo Mode";

const SHIFT_DURATION_MS = 8 * 60 * 60 * 1000;

const ROLE_DISPLAY_LABELS: Record<string, string> = {
  kitchen: "Kitchen KDS",
  waiter: "Waiter POS",
  billing: "Cashier Desk",
  manager: "Manager (Read-Only)",
};

function emitDemoChange(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(DEMO_CHANGE_EVENT));
  }
}

export function onDemoModeChange(handler: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(DEMO_CHANGE_EVENT, handler);
  return () => window.removeEventListener(DEMO_CHANGE_EVENT, handler);
}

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
  emitDemoChange();
}

/**
 * Marks the current browser tab as running inside the isolated /demo sandbox.
 */
export function setDemoMode(roleLabel: string): void {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(DEMO_MODE_KEY, "true");
  sessionStorage.setItem(DEMO_ROLE_LABEL_KEY, roleLabel);
  emitDemoChange();
}

/**
 * Returns true only when this specific browser tab was launched from /demo
 * (or authenticated with a DEMO-* staff account in sessionStorage).
 */
export function isDemoMode(): boolean {
  if (typeof window === "undefined") return false;
  if (sessionStorage.getItem(DEMO_MODE_KEY) === "true") return true;
  const empId = sessionStorage.getItem("staff_id") || "";
  return empId.toUpperCase().startsWith("DEMO-");
}

/**
 * Returns the readable role label stored for the active demo tab.
 */
export function getDemoRoleLabel(): string | null {
  if (typeof window === "undefined" || !isDemoMode()) return null;
  const explicit = sessionStorage.getItem(DEMO_ROLE_LABEL_KEY);
  if (explicit) return explicit;
  const role = (sessionStorage.getItem("staff_role") || "").toLowerCase();
  return ROLE_DISPLAY_LABELS[role] || "Guest";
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
  emitDemoChange();
}

/**
 * Clears all demo markers and tab-scoped staff credentials from sessionStorage.
 * Leaves production localStorage data untouched.
 */
export function clearDemoSession(): void {
  if (typeof window === "undefined") return;
  sessionStorage.removeItem(DEMO_MODE_KEY);
  sessionStorage.removeItem(DEMO_ROLE_LABEL_KEY);
  for (const key of STAFF_KEYS) {
    sessionStorage.removeItem(key);
  }
  emitDemoChange();
}

/**
 * Returns demo tracking headers when this tab is running in Demo Mode.
 */
export function getDemoHeaders(): Record<string, string> {
  if (typeof window === "undefined" || !isDemoMode()) return {};
  const headers: Record<string, string> = { "x-demo-mode": "true" };
  const empId = sessionStorage.getItem("staff_id") || "";
  if (empId) {
    headers["x-staff-employee-id"] = empId;
  }
  return headers;
}

/**
 * Dispatches a global UI notification handled by the Management shell when a write is blocked.
 */
export function notifyDemoReadOnly(message: string = DEMO_READ_ONLY_MESSAGE): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DEMO_READONLY_EVENT, { detail: { message } }));
  }
}

/**
 * Checks a backend response for DEMO_READ_ONLY (HTTP 403) and surfaces the Demo Mode toast.
 */
export async function handleDemoReadOnlyResponse(res: Response): Promise<boolean> {
  if (res.status !== 403) return false;
  try {
    const cloned = res.clone();
    const data = await cloned.json();
    if (data?.code === "DEMO_READ_ONLY") {
      notifyDemoReadOnly(data.error || DEMO_READ_ONLY_MESSAGE);
      return true;
    }
  } catch {
    // Non-JSON 403
  }
  return false;
}
