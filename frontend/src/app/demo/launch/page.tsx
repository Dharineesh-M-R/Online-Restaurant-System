"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Loader2, ShieldCheck } from "lucide-react";
import { getApiUrl } from "@/lib/utils";
import { setDemoMode, setStaffSessionStorage } from "@/lib/staffAuth";

const ROLE_CONFIG: Record<string, { path: string; label: string; bannerLabel: string }> = {
  waiter: { path: "/waiter", label: "Waiter Floor POS", bannerLabel: "Waiter POS" },
  kitchen: { path: "/kitchen", label: "Kitchen Display (KDS)", bannerLabel: "Kitchen KDS" },
  billing: { path: "/billing", label: "Cashier Billing Desk", bannerLabel: "Cashier Desk" },
  manager: { path: "/management", label: "Executive Management", bannerLabel: "Manager (Read-Only)" },
};

function DemoLauncherInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRole = (searchParams.get("role") || "").trim().toLowerCase();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const config = ROLE_CONFIG[rawRole];
    if (!config) {
      setError("Unknown or missing demo role. Please launch a portal from the Demo Launchpad.");
      return;
    }

    let cancelled = false;

    const launchDemoSession = async () => {
      try {
        const apiUrl = getApiUrl();
        const res = await fetch(`${apiUrl}/demo/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: rawRole }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || "Unable to initialize demo staff session.");
        }

        if (cancelled) return;
        setStaffSessionStorage(data);
        setDemoMode(config.bannerLabel);
        router.replace(config.path);
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || "Connection error while starting demo session.");
        }
      }
    };

    launchDemoSession();
    return () => {
      cancelled = true;
    };
  }, [rawRole, router]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#faf9f6] flex items-center justify-center p-6 font-sans">
        <div className="bg-white border border-rose-200 rounded-3xl p-6 sm:p-8 max-w-md w-full text-center shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
            <AlertCircle size={24} />
          </div>
          <h1 className="text-lg font-black text-stone-900">Demo Launch Failed</h1>
          <p className="text-xs text-stone-500 font-medium mt-1.5 leading-relaxed">{error}</p>
          <div className="mt-6 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-black transition cursor-pointer"
            >
              Retry Demo Sign-In
            </button>
            <Link
              href="/demo"
              className="w-full py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition"
            >
              <ArrowLeft size={14} />
              <span>Back to Demo Launchpad</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const label = ROLE_CONFIG[rawRole]?.label || "Staff Portal";

  return (
    <div className="min-h-screen bg-[#faf9f6] flex items-center justify-center p-6 font-sans">
      <div className="bg-white border border-stone-200/80 rounded-3xl p-7 max-w-sm w-full text-center shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-4">
          <Loader2 size={24} className="animate-spin" />
        </div>
        <div className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full mb-2">
          <ShieldCheck size={12} />
          <span>Tab-Isolated Demo Session</span>
        </div>
        <h1 className="text-base font-black text-stone-900">Opening {label}</h1>
        <p className="text-xs text-stone-500 font-medium mt-1">
          Signing in via server-side demo credentials...
        </p>
      </div>
    </div>
  );
}

export default function DemoLaunchPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#faf9f6] flex items-center justify-center p-6 font-sans">
          <div className="flex flex-col items-center gap-3">
            <Loader2 size={28} className="animate-spin text-orange-600" />
            <p className="text-xs font-bold text-stone-400 uppercase tracking-widest">
              Preparing Demo Portal...
            </p>
          </div>
        </div>
      }
    >
      <DemoLauncherInner />
    </Suspense>
  );
}
