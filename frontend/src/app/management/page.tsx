"use client";

import { useState, useEffect } from "react";
import {
  LayoutDashboard,
  LayoutGrid,
  Receipt,
  UtensilsCrossed,
  Users,
  Star,
  LogOut,
  ChevronRight,
  Menu,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import BillingHistory from "./components/BillingHistory";
import MenuEditor from "./components/MenuEditor";
import OverviewMetrics from "./components/OverviewMetrics";
import StaffRoster from "./components/StaffRoster";
import GuestFeedback from "./components/GuestFeedback";
import TableManager from "./components/TableManager";
import StaffRouteGuard from "@/components/StaffRouteGuard";
import {
  clearStaffAuth,
  DEMO_READONLY_EVENT,
  DEMO_READ_ONLY_MESSAGE,
} from "@/lib/staffAuth";

const NAV_ITEMS = [
  { id: "billing", icon: Receipt, label: "Billing & Revenue", shortTitle: "Billing History & Financials" },
  { id: "tables", icon: LayoutGrid, label: "Tables & Zones", shortTitle: "Tables, Zones & Parcel Tokens" },
  { id: "menu", icon: UtensilsCrossed, label: "Menu Catalog", shortTitle: "Menu Item Catalog" },
  { id: "dashboard", icon: LayoutDashboard, label: "Overview Metrics", shortTitle: "Overview Metrics & Real-Time Pulse" },
  { id: "staff", icon: Users, label: "Staff Roster & Scheduling Hub", shortTitle: "Staff Roster & Scheduling Hub" },
  { id: "reviews", icon: Star, label: "Guest Feedback", shortTitle: "Guest Feedback & Review Intelligence" },
] as const;

export default function ManagementDashboard() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [demoToast, setDemoToast] = useState<string | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const handleDemoReadOnly = (e: Event) => {
      const custom = e as CustomEvent<{ message?: string }>;
      setDemoToast(custom.detail?.message || DEMO_READ_ONLY_MESSAGE);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setDemoToast(null), 3200);
    };
    window.addEventListener(DEMO_READONLY_EVENT, handleDemoReadOnly);
    return () => {
      window.removeEventListener(DEMO_READONLY_EVENT, handleDemoReadOnly);
      if (timer) clearTimeout(timer);
    };
  }, []);
  const router = useRouter();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileDrawerOpen(false);
    };
    if (mobileDrawerOpen) {
      document.addEventListener("keydown", onKeyDown);
    }
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [mobileDrawerOpen]);

  const handleSelectTab = (id: string) => {
    setActiveTab(id);
    setMobileDrawerOpen(false);
  };

  const handleLogout = () => {
    clearStaffAuth();
    router.push("/login");
  };

  const activeMeta = NAV_ITEMS.find((n) => n.id === activeTab);

  return (
    <StaffRouteGuard allowedRoles={["manager"]} portalName="Management Console">
      <div className="min-h-screen bg-[#faf9f6] flex font-sans selection:bg-orange-500/20">
      
      {/* Desktop Sidebar Navigation */}
      <aside className="w-64 bg-white border-r border-stone-200/80 hidden md:flex flex-col justify-between shrink-0">
        <div>
          {/* Logo Brand Header */}
          <div className="p-6 border-b border-stone-100 flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-600 text-white flex items-center justify-center shadow-md shadow-orange-600/20 font-black">
              FD
            </div>
            <div>
              <h1 className="text-base font-black text-stone-900 leading-none">
                Foodie Admin
              </h1>
              <p className="text-[10px] font-black text-orange-600 uppercase tracking-widest mt-1">
                Management Portal
              </p>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-4 space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleSelectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl font-black text-xs transition-all cursor-pointer ${
                    isActive
                      ? "bg-stone-900 text-white shadow-sm"
                      : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                  }`}
                >
                  <Icon size={17} strokeWidth={isActive ? 2.5 : 2} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-stone-100 space-y-2">
          <Link
            href="/billing"
            className="w-full flex items-center justify-between px-3.5 py-2.5 bg-stone-50 hover:bg-stone-100 rounded-xl text-xs font-bold text-stone-700 transition"
          >
            <span className="flex items-center gap-2">
              <Receipt size={14} className="text-orange-600" />
              <span>Cashier Desk</span>
            </span>
            <ChevronRight size={14} className="text-stone-400" />
          </Link>

          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl font-bold text-xs transition cursor-pointer"
          >
            <LogOut size={15} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Hamburger Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-stone-950/60 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-[100dvh] bg-white border-r border-stone-200 flex flex-col justify-between shadow-2xl animate-in slide-in-from-left duration-200">
            <div className="overflow-y-auto flex-1">
              <div className="p-4 border-b border-stone-100 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shadow-sm font-black text-sm">
                    FD
                  </div>
                  <div>
                    <h1 className="text-sm font-black text-stone-900 leading-none">
                      Foodie Admin
                    </h1>
                    <p className="text-[10px] font-black text-orange-600 uppercase tracking-widest mt-1">
                      Management Portal
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="w-9 h-9 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center"
                  aria-label="Close navigation menu"
                >
                  <X size={18} />
                </button>
              </div>

              <nav className="p-3 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleSelectTab(item.id)}
                      className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl font-black text-xs text-left transition-all cursor-pointer ${
                        isActive
                          ? "bg-stone-900 text-white shadow-xs"
                          : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                      }`}
                    >
                      <Icon size={17} strokeWidth={isActive ? 2.5 : 2} className="shrink-0" />
                      <span className="leading-snug">{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-stone-100 space-y-2 bg-[#faf9f6]">
              <Link
                href="/billing"
                onClick={() => setMobileDrawerOpen(false)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 bg-white border border-stone-200 hover:bg-stone-50 rounded-xl text-xs font-bold text-stone-700 transition"
              >
                <span className="flex items-center gap-2">
                  <Receipt size={15} className="text-orange-600" />
                  <span>Cashier Desk</span>
                </span>
                <ChevronRight size={14} className="text-stone-400" />
              </Link>

              <button
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-rose-50 text-rose-700 hover:bg-rose-100 rounded-xl font-bold text-xs transition cursor-pointer"
              >
                <LogOut size={15} />
                <span>Sign Out</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-[100dvh] md:h-screen overflow-hidden min-w-0">
        
        {/* Top Header */}
        <header className="bg-white border-b border-stone-200/80 px-3.5 py-3 sm:px-6 sm:py-4 flex justify-between items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden w-10 h-10 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 flex items-center justify-center shrink-0 transition cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu size={20} />
            </button>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-black text-stone-900 tracking-tight truncate">
                <span className="sm:hidden">{activeMeta?.label || activeTab}</span>
                <span className="hidden sm:inline">{activeMeta?.shortTitle || activeTab}</span>
              </h2>
              <p className="hidden sm:block text-xs text-stone-400 font-medium">
                Real-time enterprise overview and operational management
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 md:hidden shrink-0">
            <Link
              href="/billing"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-900 hover:bg-black text-white text-[11px] font-black transition whitespace-nowrap"
            >
              <Receipt size={13} className="text-orange-400" />
              <span>Cashier</span>
            </Link>
          </div>
        </header>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-6 lg:p-8">
          {activeTab === "dashboard" && <OverviewMetrics onNavigateTab={(tab) => setActiveTab(tab as any)} />}
          {activeTab === "billing" && <BillingHistory />}
          {activeTab === "tables" && <TableManager />}
          {activeTab === "menu" && <MenuEditor />}
          {activeTab === "staff" && <StaffRoster />}
          {activeTab === "reviews" && <GuestFeedback />}

          {activeTab !== "dashboard" &&
            activeTab !== "billing" &&
            activeTab !== "tables" &&
            activeTab !== "menu" &&
            activeTab !== "staff" &&
            activeTab !== "reviews" && (
            <div className="h-full flex flex-col items-center justify-center text-center p-8">
              <div className="w-16 h-16 rounded-3xl bg-stone-100 flex items-center justify-center text-stone-400 mb-4">
                <LayoutDashboard size={32} />
              </div>
              <h3 className="text-base font-black text-stone-800">Module Under Construction</h3>
              <p className="text-xs text-stone-500 max-w-xs mt-1">
                The {activeTab} analytics module is scheduled for release in the next enterprise update.
              </p>
            </div>
          )}
        </div>

      </main>

      {demoToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[120] flex items-center gap-2.5 rounded-2xl border border-amber-400/50 bg-stone-950 px-4 py-3 text-xs font-bold text-amber-200 shadow-2xl"
        >
          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-amber-400/20 text-amber-300 text-[11px]">
            !
          </span>
          <span>{demoToast}</span>
        </div>
      )}

    </div>
    </StaffRouteGuard>
  );
}
