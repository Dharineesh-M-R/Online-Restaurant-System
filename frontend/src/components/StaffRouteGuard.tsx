// src/components/StaffRouteGuard.tsx
"use client";

import { ReactNode, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShieldAlert,
  Lock,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  RefreshCw,
  LogOut,
  UserX,
  ChefHat,
  Receipt,
  UtensilsCrossed,
  LayoutDashboard,
} from "lucide-react";
import { getApiUrl } from "@/lib/utils";

interface StaffRouteGuardProps {
  children: ReactNode;
  allowedRoles: string[];
  portalName: string;
}

interface StoredStaff {
  role: string;
  name: string;
  employeeId: string;
  dbId: string;
}

export default function StaffRouteGuard({
  children,
  allowedRoles,
  portalName,
}: StaffRouteGuardProps) {
  const router = useRouter();
  const [status, setStatus] = useState<
    "loading" | "authorized" | "deactivated" | "unauthenticated" | "role_mismatch"
  >("loading");
  const [staff, setStaff] = useState<StoredStaff | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const apiUrl = getApiUrl();

  const verifyActiveWithBackend = useCallback(
    async (staffIdentifier: string) => {
      try {
        const res = await fetch(`${apiUrl}/auth/verify-staff/${encodeURIComponent(staffIdentifier)}`, {
          cache: "no-store",
        });

        if (res.status === 404 || res.status === 401 || res.status === 403) {
          localStorage.clear();
          setStatus("deactivated");
          return false;
        }

        if (res.ok) {
          const json = await res.json();
          if (json.is_active === false) {
            localStorage.clear();
            setStatus("deactivated");
            return false;
          }
          return true;
        }
        return true;
      } catch (err) {
        console.warn("Staff verification network warning:", err);
        return true; // Don't block offline / transient errors if session is valid locally
      }
    },
    [apiUrl]
  );

  const checkAuth = useCallback(async () => {
    const role = localStorage.getItem("staff_role");
    const expiry = localStorage.getItem("staff_expiry");
    const employeeId = localStorage.getItem("staff_id") || "";
    const dbId = localStorage.getItem("staff_db_id") || "";
    const name = localStorage.getItem("staff_name") || "Staff Member";
    const now = new Date().getTime();

    // 1. Missing or Expired Shift Session
    if (!role || !expiry || now > parseInt(expiry, 10)) {
      localStorage.clear();
      setStaff(null);
      setStatus("unauthenticated");
      return;
    }

    const currentStaff: StoredStaff = {
      role: role.toLowerCase(),
      name,
      employeeId,
      dbId,
    };
    setStaff(currentStaff);

    // 2. Role Check
    const isRoleAllowed = allowedRoles.map((r) => r.toLowerCase()).includes(currentStaff.role);
    if (!isRoleAllowed) {
      setStatus("role_mismatch");
      return;
    }

    // 3. Verify Active Status with Backend
    const lookupId = dbId || employeeId;
    if (lookupId) {
      setIsVerifying(true);
      const isActive = await verifyActiveWithBackend(lookupId);
      setIsVerifying(false);
      if (!isActive) return;
    }

    setStatus("authorized");
  }, [allowedRoles, verifyActiveWithBackend]);

  useEffect(() => {
    checkAuth();

    // Re-verify on window focus so deactivations in the Roster kick in immediately
    const handleFocus = () => {
      const lookupId = localStorage.getItem("staff_db_id") || localStorage.getItem("staff_id");
      if (lookupId) {
        verifyActiveWithBackend(lookupId);
      }
    };

    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [checkAuth, verifyActiveWithBackend]);

  const handleLogout = () => {
    localStorage.clear();
    router.push("/login");
  };

  // --- STATE 1: LOADING ---
  if (status === "loading") {
    return (
      <div className="min-h-screen bg-[#faf9f6] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-10 h-10 border-3 border-orange-500 border-t-transparent rounded-full animate-spin mb-4" />
        <h2 className="text-sm font-black text-stone-900 uppercase tracking-widest">
          Authenticating {portalName}...
        </h2>
        <p className="text-stone-400 text-xs font-bold mt-1">
          Verifying security clearance and active shift session
        </p>
      </div>
    );
  }

  // --- STATE 2: DEACTIVATED ---
  if (status === "deactivated") {
    return (
      <div className="min-h-screen bg-[#faf9f6] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-16 h-16 bg-rose-50 text-rose-600 rounded-3xl flex items-center justify-center mb-4 border border-rose-200 shadow-xs">
          <UserX size={32} />
        </div>
        <h2 className="text-xl font-black text-stone-900 mb-1">Account Deactivated</h2>
        <p className="text-stone-500 text-xs max-w-sm mx-auto leading-relaxed mb-6 font-medium">
          This staff account has been deactivated by management. Your operational portal credentials and session access have been revoked.
        </p>
        <div className="flex flex-col gap-2.5 w-full max-w-xs">
          <button
            onClick={handleLogout}
            className="w-full bg-stone-900 hover:bg-black text-white py-3 rounded-2xl font-black text-xs uppercase tracking-wider shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut size={14} />
            <span>Switch Staff PIN</span>
          </button>
          <Link
            href="/"
            className="w-full bg-white hover:bg-stone-100 text-stone-700 py-3 rounded-2xl font-bold text-xs uppercase tracking-wider border border-stone-200 transition text-center flex items-center justify-center gap-1.5"
          >
            <ArrowLeft size={14} />
            <span>Return to Customer Site</span>
          </Link>
        </div>
      </div>
    );
  }

  // --- STATE 3: UNAUTHENTICATED ---
  if (status === "unauthenticated") {
    return (
      <div className="min-h-screen bg-[#faf9f6] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-16 h-16 bg-orange-50 text-orange-600 rounded-3xl flex items-center justify-center mb-4 border border-orange-200 shadow-xs">
          <Lock size={30} />
        </div>
        <h2 className="text-xl font-black text-stone-900 mb-1">
          Staff Authentication Required
        </h2>
        <p className="text-stone-500 text-xs max-w-sm mx-auto leading-relaxed mb-4 font-medium">
          Please log in with your Employee ID and PIN to access the <strong>{portalName}</strong>.
        </p>

        {/* Required Roles Badge */}
        <div className="mb-6 flex items-center gap-1.5 justify-center flex-wrap">
          <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">
            Clearance Level:
          </span>
          {allowedRoles.map((r) => (
            <span
              key={r}
              className="px-2 py-0.5 rounded-md bg-stone-200 text-stone-800 text-[10px] font-black uppercase tracking-wider"
            >
              {r}
            </span>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 w-full max-w-xs">
          <button
            onClick={() => router.push("/login")}
            className="w-full bg-orange-600 hover:bg-orange-700 text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider shadow-md shadow-orange-600/20 transition flex items-center justify-center gap-2 cursor-pointer active:scale-95"
          >
            <span>Log In with Staff PIN</span>
            <ArrowRight size={14} />
          </button>
          <Link
            href="/"
            className="w-full bg-white hover:bg-stone-100 text-stone-700 py-3 rounded-2xl font-bold text-xs uppercase tracking-wider border border-stone-200 transition text-center flex items-center justify-center gap-1.5"
          >
            <ArrowLeft size={14} />
            <span>Customer Site</span>
          </Link>
        </div>
      </div>
    );
  }

  // --- STATE 4: ROLE MISMATCH ---
  if (status === "role_mismatch") {
    const userRole = staff?.role || "staff";

    const getRolePortalLink = (role: string) => {
      if (role === "waiter") return { href: "/waiter", label: "Open Waiter Portal", icon: UtensilsCrossed };
      if (role === "kitchen") return { href: "/kitchen", label: "Open Kitchen KDS", icon: ChefHat };
      if (role === "billing") return { href: "/billing", label: "Open Billing Desk", icon: Receipt };
      if (role === "manager") return { href: "/management", label: "Open Management", icon: LayoutDashboard };
      return null;
    };

    const ownPortal = getRolePortalLink(userRole);
    const OwnIcon = ownPortal?.icon;

    return (
      <div className="min-h-screen bg-[#faf9f6] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-16 h-16 bg-amber-50 text-amber-600 rounded-3xl flex items-center justify-center mb-4 border border-amber-200 shadow-xs">
          <AlertTriangle size={32} />
        </div>
        <h2 className="text-xl font-black text-stone-900 mb-1">Access Restricted</h2>
        <p className="text-stone-500 text-xs max-w-sm mx-auto leading-relaxed mb-4 font-medium">
          You are currently signed in as <strong>{staff?.name}</strong> (
          <span className="font-bold text-amber-800 uppercase">{userRole}</span>
          ), which does not have permission to access the <strong>{portalName}</strong>.
        </p>

        {/* Allowed Roles Badge */}
        <div className="mb-6 flex items-center gap-1.5 justify-center flex-wrap">
          <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider">
            Required Role:
          </span>
          {allowedRoles.map((r) => (
            <span
              key={r}
              className="px-2 py-0.5 rounded-md bg-stone-200 text-stone-800 text-[10px] font-black uppercase tracking-wider"
            >
              {r}
            </span>
          ))}
        </div>

        <div className="flex flex-col gap-2.5 w-full max-w-xs">
          {ownPortal && OwnIcon && (
            <Link
              href={ownPortal.href}
              className="w-full bg-orange-600 hover:bg-orange-700 text-white py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider shadow-md shadow-orange-600/20 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <OwnIcon size={16} />
              <span>{ownPortal.label}</span>
            </Link>
          )}

          <button
            onClick={handleLogout}
            className="w-full bg-stone-900 hover:bg-black text-white py-3 rounded-2xl font-black text-xs uppercase tracking-wider shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogOut size={14} />
            <span>Switch Staff PIN</span>
          </button>

          <Link
            href="/"
            className="w-full bg-white hover:bg-stone-100 text-stone-700 py-3 rounded-2xl font-bold text-xs uppercase tracking-wider border border-stone-200 transition text-center flex items-center justify-center gap-1.5"
          >
            <ArrowLeft size={14} />
            <span>Customer Site</span>
          </Link>
        </div>
      </div>
    );
  }

  // --- STATE 5: AUTHORIZED ---
  return <>{children}</>;
}
