"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ShieldAlert, Sparkles } from "lucide-react";
import {
  getDemoRoleLabel,
  isDemoMode,
  onDemoModeChange,
} from "@/lib/staffAuth";

export default function DemoModeBanner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [roleLabel, setRoleLabel] = useState<string | null>(null);

  useEffect(() => {
    const syncState = () => {
      if (pathname === "/demo" || pathname?.startsWith("/demo/")) {
        setVisible(false);
        return;
      }
      const active = isDemoMode();
      setVisible(active);
      setRoleLabel(active ? getDemoRoleLabel() : null);
    };

    syncState();
    const unsubscribe = onDemoModeChange(syncState);
    return unsubscribe;
  }, [pathname]);

  if (!visible) return null;

  const isManagement = pathname?.startsWith("/management");
  const displayRole =
    isManagement && roleLabel && !roleLabel.toLowerCase().includes("read-only")
      ? `${roleLabel} (Read-Only)`
      : roleLabel || (isManagement ? "Manager (Read-Only)" : "Sandbox");

  return (
    <div className="sticky top-0 z-40 w-full bg-stone-950 text-amber-50 border-b border-amber-500/30 px-3 sm:px-5 py-2 shadow-sm font-sans">
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase tracking-wider shrink-0">
            {isManagement ? <ShieldAlert size={11} /> : <Sparkles size={11} />}
            <span>DEMO MODE</span>
          </span>
          <span className="text-xs font-bold text-stone-200 truncate">
            {displayRole}
          </span>
        </div>

        <Link
          href="/demo"
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-[11px] font-black transition shrink-0 whitespace-nowrap"
        >
          <ArrowLeft size={12} />
          <span>Back to Demo Hub</span>
        </Link>
      </div>
    </div>
  );
}
