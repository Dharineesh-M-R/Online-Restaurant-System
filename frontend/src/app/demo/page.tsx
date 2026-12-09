"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ChefHat,
  CheckCircle2,
  ExternalLink,
  Flame,
  LayoutDashboard,
  Loader2,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Store,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import { getApiUrl } from "@/lib/utils";
import { clearDemoSession } from "@/lib/staffAuth";

interface DineInTableStatus {
  tableNumber: number;
  isOccupied: boolean;
}

interface DemoStatus {
  activeDineInTables: number;
  openKdsItems: number;
  readyToServeItems: number;
  availableTables: number[];
  dineInTables: DineInTableStatus[];
}

const FLOW_STEPS = [
  { step: 1, title: "Place Order", actor: "Customer" },
  { step: 2, title: "Cook & Ready", actor: "Kitchen" },
  { step: 3, title: "Serve Dish", actor: "Waiter" },
  { step: 4, title: "Settle Bill", actor: "Billing" },
  { step: 5, title: "Live Revenue", actor: "Admin" },
] as const;

const STAFF_CARDS = [
  {
    role: "kitchen",
    title: "Kitchen Display (KDS)",
    subtitle: "Chef Station • Live Ticket Queue",
    description:
      "Watch incoming dine-in and takeaway tickets arrive live, mark dishes Preparing or Ready, and control 86 stock toggles.",
    cta: "Launch Kitchen KDS",
    icon: ChefHat,
    accent: "bg-amber-50 text-amber-600 border-amber-200",
    buttonClass: "bg-amber-600 hover:bg-amber-700 text-white",
    stepTag: "Step 2",
  },
  {
    role: "waiter",
    title: "Waiter Floor POS",
    subtitle: "Floor Plan • Runner & Table POS",
    description:
      "Confirm guest orders, claim tables, punch speed POS rounds, respond to service bells, and serve plated dishes.",
    cta: "Launch Waiter POS",
    icon: Users,
    accent: "bg-blue-50 text-blue-600 border-blue-200",
    buttonClass: "bg-blue-600 hover:bg-blue-700 text-white",
    stepTag: "Step 3",
  },
  {
    role: "billing",
    title: "Cashier Billing Desk",
    subtitle: "Settlement Terminal • UPI / Card / Cash",
    description:
      "Review itemized bills, apply quick discounts, collect via Cash/Card/UPI, and automatically free tables upon settlement.",
    cta: "Launch Billing Desk",
    icon: Receipt,
    accent: "bg-emerald-50 text-emerald-600 border-emerald-200",
    buttonClass: "bg-emerald-600 hover:bg-emerald-700 text-white",
    stepTag: "Step 4",
  },
  {
    role: "manager",
    title: "Executive Management",
    subtitle: "Analytics • Menu • Floor • HR & Khata",
    description:
      "Track live revenue, hourly rush analytics, billing history, guest ratings, menu items, QR tables, and staff attendance.",
    cta: "Launch Admin Console",
    icon: LayoutDashboard,
    accent: "bg-purple-50 text-purple-600 border-purple-200",
    buttonClass: "bg-stone-900 hover:bg-black text-white",
    stepTag: "Step 5",
  },
] as const;

export default function DemoLaunchpadPage() {
  const apiUrl = getApiUrl();

  const [status, setStatus] = useState<DemoStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedTable, setSelectedTable] = useState<number>(1);
  const [hasPickedTable, setHasPickedTable] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);

  const showToast = (message: string, isError = false) => {
    setToast({ message, isError });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchDemoStatus = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const res = await fetch(`${apiUrl}/demo/status`, { cache: "no-store" });
        if (res.ok) {
          const data: DemoStatus = await res.json();
          setStatus(data);
          if (!hasPickedTable && Array.isArray(data.availableTables) && data.availableTables.length > 0) {
            if (!data.availableTables.includes(selectedTable)) {
              setSelectedTable(data.availableTables[0]);
            }
          }
        }
      } catch (err) {
        console.error("Failed to load demo status:", err);
      } finally {
        setLoadingStatus(false);
        setRefreshing(false);
      }
    },
    [apiUrl, hasPickedTable, selectedTable]
  );

  useEffect(() => {
    fetchDemoStatus();
    const interval = setInterval(() => fetchDemoStatus(false), 5000);
    return () => clearInterval(interval);
  }, [fetchDemoStatus]);

  const handleResetDemoTable = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      const res = await fetch(`${apiUrl}/demo/reset`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableNumber: selectedTable }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Could not reset demo table.");
      }
      showToast(data.message || `Table #${selectedTable} reset cleanly.`);
      await fetchDemoStatus(true);
    } catch (err: any) {
      showToast(err?.message || "Failed to reset demo table.", true);
    } finally {
      setResetting(false);
    }
  };

  const handleExitDemo = () => {
    clearDemoSession();
    window.location.href = "https://dharineesh.vercel.app/contact";
  };

  const tableOptions: DineInTableStatus[] =
    status?.dineInTables && status.dineInTables.length > 0
      ? status.dineInTables
      : [1, 2, 3, 4, 5].map((n) => ({ tableNumber: n, isOccupied: false }));

  return (
    <div className="min-h-screen bg-[#faf9f6] text-stone-900 font-sans selection:bg-orange-500/20">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-6 sm:right-6 z-50 px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold border ${
            toast.isError
              ? "bg-rose-900 text-white border-rose-800"
              : "bg-stone-900 text-white border-stone-800"
          }`}
        >
          <CheckCircle2
            size={16}
            className={toast.isError ? "text-rose-300 shrink-0" : "text-emerald-400 shrink-0"}
          />
          <span>{toast.message}</span>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6 sm:space-y-8">
        {/* Header & Live Pulse Strip */}
        <header className="bg-white rounded-3xl border border-stone-200/80 p-5 sm:p-7 shadow-2xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-linear-to-br from-orange-500 to-amber-600 text-white flex items-center justify-center shadow-md shadow-orange-500/20 shrink-0">
                <Store size={26} />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-full mb-1">
                  <Sparkles size={11} />
                  <span>1-Click Multi-Role Sandbox</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-black text-stone-900 tracking-tight leading-tight">
                  Foodie Delight — Live Interactive Demo
                </h1>
                <p className="text-xs sm:text-sm text-stone-500 font-medium mt-0.5">
                  Open any role in its own tab side-by-side. Orders, prep updates, and billing sync in real time.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
              <button
                type="button"
                onClick={() => fetchDemoStatus(true)}
                disabled={refreshing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-black transition cursor-pointer"
              >
                <RefreshCw size={13} className={refreshing ? "animate-spin text-orange-600" : ""} />
                <span>{refreshing ? "Refreshing..." : "Refresh Pulse"}</span>
              </button>

              <button
                type="button"
                onClick={handleExitDemo}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-black text-white text-xs font-black transition cursor-pointer"
              >
                <span>Exit Demo</span>
                <ExternalLink size={13} />
              </button>
            </div>
          </div>

          {/* Live Counters */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3 pt-4 border-t border-stone-100">
            <div className="bg-[#faf9f6] rounded-2xl p-3 sm:p-3.5 border border-stone-200/70">
              <span className="text-[10px] font-black uppercase tracking-wider text-stone-400 block">
                Available Tables
              </span>
              <span className="text-xl sm:text-2xl font-black text-emerald-600 mt-0.5 block">
                {loadingStatus ? "—" : status?.availableTables.length ?? 0}
              </span>
            </div>

            <div className="bg-[#faf9f6] rounded-2xl p-3 sm:p-3.5 border border-stone-200/70">
              <span className="text-[10px] font-black uppercase tracking-wider text-stone-400 block">
                Active Dine-In Tables
              </span>
              <span className="text-xl sm:text-2xl font-black text-amber-600 mt-0.5 block">
                {loadingStatus ? "—" : status?.activeDineInTables ?? 0}
              </span>
            </div>

            <div className="bg-[#faf9f6] rounded-2xl p-3 sm:p-3.5 border border-stone-200/70">
              <span className="text-[10px] font-black uppercase tracking-wider text-stone-400 block">
                Open Kitchen Items
              </span>
              <span className="text-xl sm:text-2xl font-black text-orange-600 mt-0.5 block">
                {loadingStatus ? "—" : status?.openKdsItems ?? 0}
              </span>
            </div>

            <div className="bg-[#faf9f6] rounded-2xl p-3 sm:p-3.5 border border-stone-200/70">
              <span className="text-[10px] font-black uppercase tracking-wider text-stone-400 block">
                Ready to Serve
              </span>
              <span className="text-xl sm:text-2xl font-black text-blue-600 mt-0.5 block">
                {loadingStatus ? "—" : status?.readyToServeItems ?? 0}
              </span>
            </div>
          </div>
        </header>

        {/* Guided 5-Step Real-Time Flow Bar */}
        <section className="bg-white rounded-3xl border border-stone-200/80 p-4 sm:p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2 mb-3">
            <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 flex items-center gap-1.5">
              <Flame size={13} className="text-orange-500" />
              <span>Recommended Live Walkthrough</span>
            </span>
            <span className="text-[11px] font-bold text-stone-400 hidden sm:inline">
              No passwords required • Dedicated per-tab sessions
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {FLOW_STEPS.map((item, idx) => (
              <div key={item.step} className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-[#faf9f6] border border-stone-200/80">
                  <span className="w-5 h-5 rounded-full bg-stone-900 text-white text-[10px] font-black flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <div className="leading-tight">
                    <p className="text-xs font-black text-stone-900 whitespace-nowrap">
                      {item.title}
                    </p>
                    <p className="text-[10px] font-bold text-stone-400 whitespace-nowrap">
                      {item.actor}
                    </p>
                  </div>
                </div>
                {idx < FLOW_STEPS.length - 1 && (
                  <span className="text-stone-300 font-black text-xs select-none">→</span>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 5 Role Launch Cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Card 1: Customer QR Dine-In + Quick Parcel Link */}
          <div className="bg-white rounded-3xl border-2 border-orange-200 p-5 sm:p-6 shadow-xs flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="w-11 h-11 rounded-2xl bg-orange-50 text-orange-600 border border-orange-200 flex items-center justify-center shrink-0">
                  <QrCode size={22} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-orange-100 text-orange-800">
                  Step 1 • Guest View
                </span>
              </div>

              <div>
                <h2 className="text-base font-black text-stone-900">Customer QR Ordering</h2>
                <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider mt-0.5">
                  Dine-In Menu • Cart • Live Receipt
                </p>
                <p className="text-xs text-stone-600 font-medium mt-2 leading-relaxed">
                  Browse the mobile menu, add multi-portion dishes, send rounds to the kitchen, and request the final bill.
                </p>
              </div>

              <div className="pt-1">
                <label className="text-[10px] font-black uppercase tracking-wider text-stone-400 block mb-1">
                  Select Demo Dine-In Table
                </label>
                <select
                  value={selectedTable}
                  onChange={(e) => {
                    setSelectedTable(Number(e.target.value));
                    setHasPickedTable(true);
                  }}
                  className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-black text-stone-900 outline-none focus:border-orange-500 cursor-pointer"
                >
                  {tableOptions.map((t) => (
                    <option key={t.tableNumber} value={t.tableNumber}>
                      Table #{t.tableNumber} {t.isOccupied ? "(Active Session)" : "(Available)"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <a
                href={`/customer/menu?table=${selectedTable}&demo=1`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 px-4 rounded-2xl bg-orange-600 hover:bg-orange-700 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-sm shadow-orange-600/20"
              >
                <UtensilsCrossed size={15} />
                <span>Open Table #{selectedTable} Menu</span>
                <ExternalLink size={13} />
              </a>

              <a
                href="/customer/parcel?demo=1"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
              >
                <ShoppingBag size={14} />
                <span>Or Test Takeaway Parcel Flow</span>
                <ExternalLink size={12} />
              </a>
            </div>
          </div>

          {/* Cards 2-5: Tab-Isolated Staff Portals */}
          {STAFF_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.role}
                className="bg-white rounded-3xl border border-stone-200/80 p-5 sm:p-6 shadow-2xs hover:border-stone-300 transition flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${card.accent}`}
                    >
                      <Icon size={22} />
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-stone-100 text-stone-700">
                      {card.stepTag}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-base font-black text-stone-900">{card.title}</h2>
                    <p className="text-[11px] font-bold text-stone-400 uppercase tracking-wider mt-0.5">
                      {card.subtitle}
                    </p>
                    <p className="text-xs text-stone-600 font-medium mt-2 leading-relaxed">
                      {card.description}
                    </p>
                  </div>
                </div>

                <div className="pt-2">
                  <a
                    href={`/demo/launch?role=${card.role}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`w-full py-3 px-4 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition shadow-2xs ${card.buttonClass}`}
                  >
                    <Icon size={15} />
                    <span>{card.cta}</span>
                    <ExternalLink size={13} />
                  </a>
                </div>
              </div>
            );
          })}
        </section>

        {/* Demo Controls Footer */}
        <footer className="bg-white rounded-3xl border border-stone-200/80 p-5 sm:p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-black text-stone-900">
              Replay & Sandbox Controls
            </h3>
            <p className="text-xs text-stone-500 font-medium leading-relaxed max-w-2xl">
              All five portals connect directly to the live backend and sync in real time. Each launched staff tab stays isolated via{" "}
              <code className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-800 text-[11px]">
                sessionStorage
              </code>
              , so all roles can stay open simultaneously.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetDemoTable}
              disabled={resetting}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer disabled:opacity-50"
            >
              {resetting ? (
                <Loader2 size={15} className="animate-spin" />
              ) : (
                <RotateCcw size={15} />
              )}
              <span>
                {resetting ? "Resetting..." : `Reset Demo Table #${selectedTable}`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleExitDemo}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-stone-900 hover:bg-black text-white rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
            >
              <span>Exit Demo</span>
              <ExternalLink size={14} />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
