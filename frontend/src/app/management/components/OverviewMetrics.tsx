"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { getApiUrl } from "@/lib/utils";
import { PollGuard } from "@/lib/pollGuard";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Receipt,
  Users,
  UtensilsCrossed,
  ChefHat,
  Flame,
  AlertTriangle,
  Clock,
  ShoppingBag,
  Percent,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  CreditCard,
  Smartphone,
  Banknote,
  ArrowUpRight,
  Layers,
  Award,
  Star,
  MessageSquare,
  AlertCircle,
  ArrowRight,
  BarChart3,
  Check,
} from "lucide-react";

export interface OverviewData {
  liveFloor: {
    totalTables: number;
    occupiedTables: number;
    availableTables: number;
    occupancyRate: number;
    unbilledFloatingRevenue: number;
    activeSessionsCount: number;
    kitchenLoad: {
      total: number;
      pending: number;
      preparing: number;
      status: string;
    };
  };
  orders: {
    id: string;
    tableNumber: number;
    totalAmount: number;
    originalAmount: number;
    discountAmount: number;
    paymentMethod: string;
    paymentStatus: string;
    createdAt: string;
  }[];
  menuAnalytics: {
    topMovers: {
      name: string;
      category: string;
      dietaryType?: "veg" | "non_veg" | "egg";
      quantity: number;
      revenue: number;
      price: number;
    }[];
    topDishes?: {
      name: string;
      category: string;
      dietaryType?: "veg" | "non_veg" | "egg";
      quantity: number;
      revenue: number;
      price: number;
    }[];
    topCategories?: {
      name: string;
      quantity: number;
      revenue: number;
      dishesCount: number;
    }[];
    highestRevenue: {
      name: string;
      category: string;
      quantity: number;
      revenue: number;
      price: number;
    }[];
    oosReport: {
      id: string | number;
      name: string;
      category: string;
      price: number;
      isAvailable: boolean;
      timesOrdered: number;
    }[];
  };
  peakHours?: {
    hourlyBreakdown: {
      hour: number;
      label: string;
      ordersCount: number;
      revenue: number;
    }[];
    peakHour: {
      hour: number;
      label: string;
      ordersCount: number;
      revenue: number;
    };
  };
  operational: {
    avgKitchenMinutes: number;
    avgTurnaroundMinutes: number;
    completedSessionCount?: number;
    dineIn: { orders: number; revenue: number };
    takeaway: { orders: number; revenue: number };
  };
  feedbackSummary?: {
    lowRatingCount: number;
    unresolvedLowCount: number;
    avgLowRating: number;
    recentLowRatings: {
      id: string;
      overallRating: number;
      foodRating?: number | null;
      serviceRating?: number | null;
      ambienceRating?: number | null;
      tags: string[];
      comment: string;
      customerName: string;
      customerPhone?: string;
      tableNumber?: number | null;
      isResolved: boolean;
      createdAt: string;
    }[];
  };
}

interface OverviewMetricsProps {
  onNavigateTab?: (tab: string) => void;
}

export default function OverviewMetrics({ onNavigateTab }: OverviewMetricsProps) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<
    "today" | "yesterday" | "week" | "month" | "all"
  >("today");

  const apiUrl = getApiUrl();
  const overviewGuardRef = useRef(new PollGuard());

  const fetchOverview = async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    const token = overviewGuardRef.current.beginPoll(showSpinner);
    if (token === null) return;
    try {
      const res = await fetch(`${apiUrl}/management/overview`, { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        if (!overviewGuardRef.current.shouldApply(token, showSpinner)) return;
        setData(json);
      }
    } catch (err) {
      console.error("Failed to fetch overview metrics:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchOverview();
    const interval = setInterval(() => fetchOverview(false), 5000);
    return () => clearInterval(interval);
  }, []);

  // Parse date safely as UTC
  const parseDatabaseDate = (dateString: string) => {
    if (!dateString) return new Date();
    const safeString = dateString.replace(" ", "T") + (dateString.includes("Z") ? "" : "Z");
    return new Date(safeString);
  };

  // Filter orders by selected timeframe
  const filteredOrders = useMemo(() => {
    if (!data?.orders) return [];

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const startOfYesterday = new Date(startOfToday);
    startOfYesterday.setDate(startOfYesterday.getDate() - 1);

    const sevenDaysAgo = new Date(startOfToday);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const thirtyDaysAgo = new Date(startOfToday);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    return data.orders.filter((order) => {
      const orderDate = parseDatabaseDate(order.createdAt);

      if (selectedPeriod === "today") {
        return orderDate >= startOfToday;
      }
      if (selectedPeriod === "yesterday") {
        return orderDate >= startOfYesterday && orderDate < startOfToday;
      }
      if (selectedPeriod === "week") {
        return orderDate >= sevenDaysAgo;
      }
      if (selectedPeriod === "month") {
        return orderDate >= thirtyDaysAgo;
      }
      return true; // "all"
    });
  }, [data?.orders, selectedPeriod]);

  // Derived financial metrics for selected period
  const financialMetrics = useMemo(() => {
    let grossRevenue = 0;
    let discountsGiven = 0;
    let netRevenue = 0;

    let upiAmount = 0;
    let upiCount = 0;
    let cardAmount = 0;
    let cardCount = 0;
    let cashAmount = 0;
    let cashCount = 0;

    filteredOrders.forEach((o) => {
      const net = Number(o.totalAmount || 0);
      const disc = Number(o.discountAmount || 0);
      const gross = Number(o.originalAmount || net + disc);

      grossRevenue += gross;
      discountsGiven += disc;
      netRevenue += net;

      const method = String(o.paymentMethod || "").toLowerCase();
      if (method === "upi") {
        upiAmount += net;
        upiCount++;
      } else if (method === "card") {
        cardAmount += net;
        cardCount++;
      } else {
        cashAmount += net;
        cashCount++;
      }
    });

    const ordersCount = filteredOrders.length;
    const aov = ordersCount > 0 ? Math.round(netRevenue / ordersCount) : 0;
    const discountRate = grossRevenue > 0 ? ((discountsGiven / grossRevenue) * 100).toFixed(1) : "0";

    const totalTenderAmount = upiAmount + cardAmount + cashAmount || 1;
    const upiPct = Math.round((upiAmount / totalTenderAmount) * 100);
    const cardPct = Math.round((cardAmount / totalTenderAmount) * 100);
    const cashPct = Math.max(0, 100 - (upiPct + cardPct));

    return {
      grossRevenue,
      discountsGiven,
      netRevenue,
      ordersCount,
      aov,
      discountRate,
      tenders: {
        upi: { amount: upiAmount, count: upiCount, pct: upiPct },
        card: { amount: cardAmount, count: cardCount, pct: cardPct },
        cash: { amount: cashAmount, count: cashCount, pct: cashPct },
      },
    };
  }, [filteredOrders]);

  if (loading && !data) {
    return (
      <div className="h-96 flex flex-col items-center justify-center text-stone-400 gap-3">
        <div className="w-9 h-9 border-3 border-orange-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold uppercase tracking-widest text-stone-500">
          Compiling Real-Time Overview Metrics...
        </p>
      </div>
    );
  }

  const liveFloor = data?.liveFloor || {
    totalTables: 20,
    occupiedTables: 0,
    availableTables: 20,
    occupancyRate: 0,
    unbilledFloatingRevenue: 0,
    activeSessionsCount: 0,
    kitchenLoad: { total: 0, pending: 0, preparing: 0, status: "Normal" },
  };

  const menuAnalytics = data?.menuAnalytics || {
    topMovers: [],
    topDishes: [],
    topCategories: [],
    highestRevenue: [],
    oosReport: [],
  };

  const topDishesList = menuAnalytics.topDishes || menuAnalytics.topMovers || [];
  const topCategoriesList = menuAnalytics.topCategories || [];

  const peakHoursData = data?.peakHours || {
    hourlyBreakdown: [],
    peakHour: { hour: 13, label: "None", ordersCount: 0, revenue: 0 },
  };

  const operational = data?.operational || {
    avgKitchenMinutes: 0,
    avgTurnaroundMinutes: 0,
    completedSessionCount: 0,
    dineIn: { orders: 0, revenue: 0 },
    takeaway: { orders: 0, revenue: 0 },
  };

  const feedbackSummary = data?.feedbackSummary || {
    lowRatingCount: 0,
    unresolvedLowCount: 0,
    avgLowRating: 0,
    recentLowRatings: [],
  };

  const hasTraffic =
    (operational.dineIn.orders + operational.takeaway.orders) > 0 ||
    (operational.dineIn.revenue + operational.takeaway.revenue) > 0;
  const totalDineRevenue = operational.dineIn.revenue + operational.takeaway.revenue;
  const dineInPct =
    hasTraffic && totalDineRevenue > 0
      ? Math.round((operational.dineIn.revenue / totalDineRevenue) * 100)
      : 0;
  const takeawayPct =
    hasTraffic && totalDineRevenue > 0
      ? Math.max(0, 100 - dineInPct)
      : 0;

  // SVG Donut calculation
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (liveFloor.occupancyRate / 100) * circumference;

  // Find max orders for hourly chart normalization
  const maxHourlyOrders = Math.max(
    1,
    ...peakHoursData.hourlyBreakdown.map((h) => h.ordersCount)
  );

  const getDietaryDot = (type?: "veg" | "non_veg" | "egg") => {
    if (type === "veg") {
      return (
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" title="Vegetarian" />
      );
    }
    if (type === "egg") {
      return (
        <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" title="Contains Egg" />
      );
    }
    return (
      <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0" title="Non-Vegetarian" />
    );
  };

  return (
    <div className="space-y-5 sm:space-y-8 pb-8 sm:pb-16 animate-in fade-in duration-300">
      
      {/* Overview Top Action Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <h2 className="text-sm sm:text-base font-black text-stone-900 uppercase tracking-tight">
              Executive Pulse & Live Metrics
            </h2>
          </div>
          <p className="hidden sm:block text-xs text-stone-400 font-bold mt-0.5">
            Auto-refreshing live dashboard • Synced across POS, Waiter & KDS
          </p>
        </div>

        <button
          onClick={() => fetchOverview(true)}
          disabled={refreshing}
          className="w-full sm:w-auto flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black bg-stone-100 hover:bg-stone-200 text-stone-700 transition cursor-pointer active:scale-95 shrink-0"
        >
          <RefreshCw size={13} className={refreshing ? "animate-spin text-orange-600" : ""} />
          <span>{refreshing ? "Syncing..." : "Sync Live Pulse"}</span>
        </button>
      </div>

      {/* ========================================================= */}
      {/* 1. THE LIVE FLOOR (REAL-TIME PULSE) */}
      {/* ========================================================= */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-black text-xs shrink-0">
            1
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black text-stone-900 uppercase tracking-wider">
              The Live Floor (Real-Time Pulse)
            </h3>
            <p className="hidden sm:block text-[11px] font-bold text-stone-400">
              Live capacity, unbilled active tables, and kitchen pressure right now
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
          
          {/* Card 1A: Active Occupancy Donut */}
          <div className="col-span-2 md:col-span-1 bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs flex items-center gap-4 sm:gap-5">
            <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  className="stroke-stone-100"
                  strokeWidth="11"
                  fill="transparent"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  className="stroke-orange-600 transition-all duration-1000 ease-out"
                  strokeWidth="11"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round"
                  fill="transparent"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-black text-stone-900 leading-none">
                  {liveFloor.occupancyRate}%
                </span>
                <span className="text-[9px] font-bold text-stone-400 uppercase tracking-wider mt-0.5">
                  Occupied
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block">
                Floor Capacity
              </span>
              <div className="space-y-1.5 text-xs font-bold">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-stone-700">
                    <span className="w-2.5 h-2.5 rounded-full bg-orange-600 shrink-0" />
                    <span>Occupied</span>
                  </span>
                  <span className="font-black text-stone-900">{liveFloor.occupiedTables} Tables</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-stone-500">
                    <span className="w-2.5 h-2.5 rounded-full bg-stone-200 shrink-0" />
                    <span>Available</span>
                  </span>
                  <span className="font-black text-stone-700">{liveFloor.availableTables} Tables</span>
                </div>
              </div>
              <div className="pt-2 border-t border-stone-100 text-[10px] text-stone-400 font-bold">
                Total Dining: {liveFloor.totalTables} Physical Tables
              </div>
            </div>
          </div>

          {/* Card 1B: Unbilled Floating Revenue */}
          <div className="bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs flex flex-col justify-between gap-2">
            <div className="flex justify-between items-start gap-1.5">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
                  Floating Revenue
                </span>
                <p className="text-xl sm:text-3xl font-black text-emerald-600 tracking-tight truncate">
                  ₹{liveFloor.unbilledFloatingRevenue.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100 shrink-0">
                <DollarSign size={16} className="sm:hidden" />
                <DollarSign size={20} className="hidden sm:block" />
              </div>
            </div>

            <div className="pt-2.5 sm:pt-3 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] sm:text-xs">
              <span className="text-stone-500 font-bold truncate">
                {liveFloor.activeSessionsCount} active tables
              </span>
              <span className="self-start text-[9px] sm:text-[10px] font-black uppercase text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 sm:px-2 py-0.5 rounded-md whitespace-nowrap">
                60m Forecast
              </span>
            </div>
          </div>

          {/* Card 1C: Current Kitchen Load */}
          <div className="bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs flex flex-col justify-between gap-2">
            <div className="flex justify-between items-start gap-1.5">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
                  Kitchen Load
                </span>
                <div className="flex items-baseline gap-1 sm:gap-2">
                  <p className="text-xl sm:text-3xl font-black text-stone-900 tracking-tight">
                    {liveFloor.kitchenLoad.total}
                  </p>
                  <span className="text-[10px] sm:text-xs font-bold text-stone-400 uppercase truncate">dishes</span>
                </div>
              </div>
              <div
                className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl flex items-center justify-center border shrink-0 ${
                  liveFloor.kitchenLoad.total >= 25
                    ? "bg-rose-50 text-rose-600 border-rose-200 animate-pulse"
                    : liveFloor.kitchenLoad.total >= 10
                    ? "bg-amber-50 text-amber-600 border-amber-200"
                    : "bg-orange-50 text-orange-600 border-orange-200"
                }`}
              >
                {liveFloor.kitchenLoad.total >= 15 ? <Flame size={17} /> : <ChefHat size={17} />}
              </div>
            </div>

            <div className="pt-2.5 sm:pt-3 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] sm:text-xs font-bold">
              <span className="text-stone-500 truncate">
                {liveFloor.kitchenLoad.pending} Queue • {liveFloor.kitchenLoad.preparing} Cook
              </span>
              <span
                className={`self-start text-[9px] sm:text-[10px] font-black uppercase px-1.5 sm:px-2 py-0.5 rounded-md border whitespace-nowrap ${
                  liveFloor.kitchenLoad.total >= 25
                    ? "bg-rose-50 text-rose-700 border-rose-200"
                    : liveFloor.kitchenLoad.total >= 10
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}
              >
                {liveFloor.kitchenLoad.status}
              </span>
            </div>
          </div>

        </div>
      </section>

      {/* ========================================================= */}
      {/* 2. FINANCIAL KPIS & REVENUE */}
      {/* ========================================================= */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg sm:rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-black text-xs shrink-0">
              2
            </div>
            <div>
              <h3 className="text-xs sm:text-sm font-black text-stone-900 uppercase tracking-wider">
                Financial KPIs & Reconciliation
              </h3>
              <p className="hidden sm:block text-[11px] font-bold text-stone-400">
                Gross sales, applied discounts, Average Order Value, and tender breakdown
              </p>
            </div>
          </div>

          {/* Timeframe Filter Pills */}
          <div className="flex gap-1 bg-stone-100 p-1 rounded-2xl border border-stone-200/80 overflow-x-auto no-scrollbar max-w-full w-full sm:w-auto">
            {[
              { id: "today", label: "Today" },
              { id: "yesterday", label: "Yesterday" },
              { id: "week", label: "This Week" },
              { id: "month", label: "This Month" },
              { id: "all", label: "All Time" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSelectedPeriod(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer whitespace-nowrap shrink-0 ${
                  selectedPeriod === tab.id
                    ? "bg-stone-900 text-white shadow-xs"
                    : "text-stone-600 hover:text-stone-900 hover:bg-stone-200/60"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
          
          {/* Card 2A: Gross vs. Net Revenue */}
          <div className="bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs space-y-2.5 sm:space-y-3">
            <div className="flex justify-between items-start gap-1">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
                  Net Revenue
                </span>
                <p className="text-xl sm:text-3xl font-black text-stone-900 tracking-tight truncate">
                  ₹{financialMetrics.netRevenue.toLocaleString("en-IN")}
                </p>
              </div>
              <span className="hidden sm:inline-block text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-stone-100 text-stone-700 shrink-0">
                {financialMetrics.ordersCount} Bills Settled
              </span>
            </div>

            <div className="bg-[#faf9f6] p-2 sm:p-3 rounded-xl sm:rounded-2xl border border-stone-200/60 space-y-1 text-[10px] sm:text-xs font-bold">
              <div className="flex justify-between text-stone-600 gap-1">
                <span>Gross:</span>
                <span className="text-stone-900 font-black">
                  ₹{financialMetrics.grossRevenue.toLocaleString("en-IN")}
                </span>
              </div>
              <div className="flex justify-between text-rose-600 gap-1">
                <span className="flex items-center gap-0.5">
                  <Percent size={10} /> Disc:
                </span>
                <span className="font-black">
                  -₹{financialMetrics.discountsGiven.toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          </div>

          {/* Card 2B: Average Order Value (AOV) */}
          <div className="bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs flex flex-col justify-between gap-2">
            <div className="flex justify-between items-start gap-1.5">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
                  Avg Order Value
                </span>
                <p className="text-xl sm:text-3xl font-black text-stone-900 tracking-tight">
                  ₹{financialMetrics.aov.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center border border-orange-100 shrink-0">
                <TrendingUp size={17} />
              </div>
            </div>

            <div className="pt-2.5 sm:pt-3 border-t border-stone-100 space-y-0.5 text-[11px] sm:text-xs">
              <p className="font-bold text-stone-700 truncate">
                {financialMetrics.ordersCount} closed checks
              </p>
              <p className="hidden sm:block text-[10px] font-bold text-stone-400">
                Target AOV: ₹800 • Rising AOV indicates successful upselling
              </p>
            </div>
          </div>

          {/* Card 2C: Revenue by Tender Type */}
          <div className="col-span-2 md:col-span-1 bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs space-y-3">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
                Tender Type Breakdown
              </span>
              <p className="text-xs font-bold text-stone-500">
                Quick register settlement by payment channel
              </p>
            </div>

            <div className="w-full h-3 rounded-full bg-stone-100 flex overflow-hidden">
              <div
                style={{ width: `${financialMetrics.tenders.upi.pct}%` }}
                className="bg-purple-600 h-full transition-all duration-500"
                title={`UPI: ${financialMetrics.tenders.upi.pct}%`}
              />
              <div
                style={{ width: `${financialMetrics.tenders.card.pct}%` }}
                className="bg-blue-600 h-full transition-all duration-500"
                title={`Card: ${financialMetrics.tenders.card.pct}%`}
              />
              <div
                style={{ width: `${financialMetrics.tenders.cash.pct}%` }}
                className="bg-emerald-600 h-full transition-all duration-500"
                title={`Cash: ${financialMetrics.tenders.cash.pct}%`}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-xs">
              <div className="bg-purple-50 p-2.5 rounded-xl border border-purple-200 text-center">
                <div className="flex items-center justify-center gap-1 text-purple-700 font-black text-[10px] uppercase mb-0.5">
                  <Smartphone size={11} /> UPI ({financialMetrics.tenders.upi.pct}%)
                </div>
                <p className="font-black text-purple-900 text-xs">
                  ₹{financialMetrics.tenders.upi.amount.toLocaleString("en-IN")}
                </p>
                <span className="text-[9px] text-purple-600 font-bold block">
                  {financialMetrics.tenders.upi.count} txns
                </span>
              </div>

              <div className="bg-blue-50 p-2.5 rounded-xl border border-blue-200 text-center">
                <div className="flex items-center justify-center gap-1 text-blue-700 font-black text-[10px] uppercase mb-0.5">
                  <CreditCard size={11} /> Card ({financialMetrics.tenders.card.pct}%)
                </div>
                <p className="font-black text-blue-900 text-xs">
                  ₹{financialMetrics.tenders.card.amount.toLocaleString("en-IN")}
                </p>
                <span className="text-[9px] text-blue-600 font-bold block">
                  {financialMetrics.tenders.card.count} txns
                </span>
              </div>

              <div className="bg-emerald-50 p-2.5 rounded-xl border border-emerald-200 text-center">
                <div className="flex items-center justify-center gap-1 text-emerald-700 font-black text-[10px] uppercase mb-0.5">
                  <Banknote size={11} /> Cash ({financialMetrics.tenders.cash.pct}%)
                </div>
                <p className="font-black text-emerald-900 text-xs">
                  ₹{financialMetrics.tenders.cash.amount.toLocaleString("en-IN")}
                </p>
                <span className="text-[9px] text-emerald-600 font-bold block">
                  {financialMetrics.tenders.cash.count} txns
                </span>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* ========================================================= */}
      {/* 3. MENU ANALYTICS & TOP CATEGORIES (PRODUCT PERFORMANCE) */}
      {/* ========================================================= */}
      <section className="space-y-3.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-black">
            3
          </div>
          <div>
            <h3 className="text-sm font-black text-stone-900 uppercase tracking-wider">
              Product Performance & Category Velocity
            </h3>
            <p className="text-[11px] font-bold text-stone-400">
              Top 5 dishes by volume, category rankings, revenue generators, and the Out-of-Stock monitor
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          
          {/* 3A: Top 5 Movers (Volume) */}
          <div className="bg-white p-5 rounded-3xl border border-stone-200/80 shadow-2xs space-y-3 flex flex-col justify-between">
            <div className="flex justify-between items-center pb-2 border-b border-stone-100">
              <span className="text-xs font-black uppercase text-stone-900 flex items-center gap-1.5">
                <Award size={15} className="text-orange-600" />
                <span>Top 5 Dishes (Volume)</span>
              </span>
              <span className="text-[10px] font-bold text-stone-400 uppercase">Quantity</span>
            </div>

            <div className="space-y-2.5 flex-1">
              {topDishesList.length === 0 ? (
                <p className="text-xs text-stone-400 py-6 text-center font-bold">No dish sales recorded yet</p>
              ) : (
                topDishesList.map((dish, i) => {
                  const maxQty = topDishesList[0]?.quantity || 1;
                  const pct = Math.round((dish.quantity / maxQty) * 100);

                  return (
                    <div key={dish.name} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-stone-900 flex items-center gap-1.5 truncate max-w-[70%]">
                          <span className="w-4 text-center font-black text-orange-600 shrink-0">#{i + 1}</span>
                          {getDietaryDot(dish.dietaryType)}
                          <span className="truncate">{dish.name}</span>
                        </span>
                        <span className="font-black text-stone-900 shrink-0">
                          {dish.quantity} <span className="text-[10px] text-stone-400 font-bold">sold</span>
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-stone-100 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-orange-600 rounded-full transition-all duration-500"
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-2 border-t border-stone-100 text-[10px] text-stone-400 font-bold flex justify-between">
              <span>Includes parcel & dine-in</span>
              <span className="text-orange-600 font-black">Ranked by volume</span>
            </div>
          </div>

          {/* 3B: Top Categories Breakdown */}
          <div className="bg-white p-5 rounded-3xl border border-stone-200/80 shadow-2xs space-y-3 flex flex-col justify-between">
            <div className="flex justify-between items-center pb-2 border-b border-stone-100">
              <span className="text-xs font-black uppercase text-stone-900 flex items-center gap-1.5">
                <Layers size={15} className="text-purple-600" />
                <span>Top Categories</span>
              </span>
              <span className="text-[10px] font-bold text-stone-400 uppercase">Items Sold</span>
            </div>

            <div className="space-y-2.5 flex-1">
              {topCategoriesList.length === 0 ? (
                <p className="text-xs text-stone-400 py-6 text-center font-bold">No category data yet</p>
              ) : (
                topCategoriesList.map((cat, i) => {
                  const maxCatQty = topCategoriesList[0]?.quantity || 1;
                  const pct = Math.round((cat.quantity / maxCatQty) * 100);

                  return (
                    <div key={cat.name} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-stone-900 flex items-center gap-1.5 truncate max-w-[65%]">
                          <span className="w-4 text-center font-black text-purple-600 shrink-0">#{i + 1}</span>
                          <span className="truncate">{cat.name}</span>
                        </span>
                        <div className="text-right shrink-0">
                          <span className="font-black text-stone-900 text-xs">{cat.quantity} sold</span>
                          <span className="text-[10px] text-stone-400 font-semibold block">
                            ₹{cat.revenue.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-stone-100 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-purple-600 rounded-full transition-all duration-500"
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-2 border-t border-stone-100 text-[10px] text-stone-400 font-bold flex justify-between">
              <span>Across all categories</span>
              <span className="text-purple-600 font-black">{topCategoriesList.length} Active</span>
            </div>
          </div>

          {/* 3C: Highest Revenue Drivers */}
          <div className="bg-white p-5 rounded-3xl border border-stone-200/80 shadow-2xs space-y-3 flex flex-col justify-between">
            <div className="flex justify-between items-center pb-2 border-b border-stone-100">
              <span className="text-xs font-black uppercase text-stone-900 flex items-center gap-1.5">
                <DollarSign size={15} className="text-emerald-600" />
                <span>Top Revenue Dishes</span>
              </span>
              <span className="text-[10px] font-bold text-stone-400 uppercase">Gross Sales</span>
            </div>

            <div className="space-y-2.5 flex-1">
              {menuAnalytics.highestRevenue.length === 0 ? (
                <p className="text-xs text-stone-400 py-6 text-center font-bold">No dish sales recorded yet</p>
              ) : (
                menuAnalytics.highestRevenue.map((dish, i) => {
                  const maxRev = menuAnalytics.highestRevenue[0]?.revenue || 1;
                  const pct = Math.round((dish.revenue / maxRev) * 100);

                  return (
                    <div key={dish.name} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="font-bold text-stone-900 flex items-center gap-1.5 truncate max-w-[65%]">
                          <span className="w-4 text-center font-black text-emerald-600 shrink-0">#{i + 1}</span>
                          <span className="truncate">{dish.name}</span>
                        </span>
                        <span className="font-black text-emerald-700 shrink-0">
                          ₹{dish.revenue.toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-stone-100 overflow-hidden">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-emerald-600 rounded-full transition-all duration-500"
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-2 border-t border-stone-100 text-[10px] text-stone-400 font-bold flex justify-between">
              <span>Margin leaders</span>
              <span className="text-emerald-600 font-black">Top 5 grossing</span>
            </div>
          </div>

          {/* 3D: The "86" Report (Out-of-Stock Monitor) */}
          <div className="bg-white p-5 rounded-3xl border border-stone-200/80 shadow-2xs space-y-3 flex flex-col justify-between">
            <div className="flex justify-between items-center pb-2 border-b border-stone-100">
              <span className="text-xs font-black uppercase text-stone-900 flex items-center gap-1.5">
                <AlertTriangle size={15} className="text-rose-600" />
                <span>The "86" Monitor</span>
              </span>
              <span className="text-[10px] font-black uppercase text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md">
                {menuAnalytics.oosReport.length} Flagged
              </span>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1 flex-1">
              {menuAnalytics.oosReport.length === 0 ? (
                <div className="py-6 flex flex-col items-center justify-center text-center">
                  <CheckCircle2 size={28} className="text-emerald-500 mb-1.5" />
                  <p className="text-xs font-black text-stone-800">100% Menu Available</p>
                  <p className="text-[10px] text-stone-400 font-bold mt-0.5">
                    No dishes currently 86'd or marked out-of-stock
                  </p>
                </div>
              ) : (
                menuAnalytics.oosReport.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-2xl bg-rose-50/60 border border-rose-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-black text-xs text-rose-950 truncate">{item.name}</p>
                      <p className="text-[10px] font-bold text-rose-600 mt-0.5">
                        {item.category} • ₹{item.price}
                      </p>
                    </div>
                    <span className="text-[9px] font-black uppercase bg-rose-600 text-white px-2 py-0.5 rounded-md shrink-0">
                      86'd
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-stone-100 text-[10px] text-stone-400 font-bold flex justify-between">
              <span>Real-time kitchen toggle</span>
              <span className="text-rose-600 font-black">Needs Stock</span>
            </div>
          </div>

        </div>
      </section>

      {/* ========================================================= */}
      {/* 4. PEAK DINING HOURS (IST — ASIA/KOLKATA) */}
      {/* ========================================================= */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-black">
              4
            </div>
            <div>
              <h3 className="text-sm font-black text-stone-900 uppercase tracking-wider">
                Peak Dining Hours (IST — Asia/Kolkata +05:30)
              </h3>
              <p className="text-[11px] font-bold text-stone-400">
                Hourly order traffic and revenue rush analysis to optimize staff shifts and kitchen prep
              </p>
            </div>
          </div>

          {/* Highlight Badge for Peak Hour */}
          <div className="flex items-center gap-2 bg-orange-50 border border-orange-200/80 px-3.5 py-1.5 rounded-2xl">
            <Flame size={15} className="text-orange-600 animate-pulse" />
            <span className="text-xs font-black text-orange-950">
              Peak Rush:{" "}
              <span className="text-orange-700 uppercase">
                {peakHoursData.peakHour && peakHoursData.peakHour.ordersCount > 0 ? (
                  <>
                    {peakHoursData.peakHour.label} ({peakHoursData.peakHour.ordersCount} orders • ₹
                    {(peakHoursData.peakHour.revenue || 0).toLocaleString("en-IN")})
                  </>
                ) : (
                  "No Orders Recorded Today"
                )}
              </span>
            </span>
          </div>
        </div>

        <div className="bg-white p-5 sm:p-6 rounded-3xl border border-stone-200/80 shadow-2xs space-y-5">
          {/* Visual 24-Hour Column Chart */}
          <div className="space-y-2">
            <div className="flex justify-between items-center text-xs font-bold text-stone-400">
              <span>Traffic Distribution across 24 Hours</span>
              <span>Height = Relative Order Volume</span>
            </div>

            <div className="h-32 flex items-end gap-1.5 sm:gap-2 pt-4 px-1 border-b border-stone-100">
              {peakHoursData.hourlyBreakdown.map((slot) => {
                const isPeak = slot.hour === peakHoursData.peakHour?.hour && slot.ordersCount > 0;
                const heightPct = slot.ordersCount > 0
                  ? Math.max(12, Math.round((slot.ordersCount / maxHourlyOrders) * 100))
                  : 4;

                return (
                  <div
                    key={slot.hour}
                    className="flex-1 flex flex-col items-center group relative h-full justify-end cursor-pointer"
                  >
                    {/* Floating Tooltip */}
                    <div className="absolute -top-12 opacity-0 group-hover:opacity-100 transition-opacity bg-stone-900 text-white text-[10px] font-black rounded-lg py-1 px-2 whitespace-nowrap pointer-events-none z-20 shadow-md">
                      {slot.label}: {slot.ordersCount} orders (₹{slot.revenue.toLocaleString("en-IN")})
                    </div>

                    {/* Bar */}
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        isPeak
                          ? "bg-orange-600 shadow-sm shadow-orange-600/30"
                          : slot.ordersCount > 0
                          ? "bg-orange-200 group-hover:bg-orange-400"
                          : "bg-stone-100 group-hover:bg-stone-200"
                      }`}
                    />
                  </div>
                );
              })}
            </div>

            {/* X-Axis Hour Labels */}
            <div className="flex justify-between text-[10px] font-bold text-stone-400 pt-1 px-1">
              <span>12 AM</span>
              <span>4 AM</span>
              <span>8 AM</span>
              <span className="text-orange-600 font-black">12 PM (Lunch)</span>
              <span>4 PM</span>
              <span className="text-orange-600 font-black">8 PM (Dinner)</span>
              <span>11 PM</span>
            </div>
          </div>

          {/* Service Windows Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
            <div className="p-3 bg-stone-50 rounded-2xl border border-stone-200/60">
              <span className="text-[10px] font-black uppercase text-stone-500 block mb-0.5">
                ☀️ Lunch Service Window
              </span>
              <p className="text-xs font-bold text-stone-800">12:00 PM – 3:30 PM IST</p>
              <p className="text-[10px] text-stone-400 mt-0.5">
                High turnover, executive thalis & fast starters
              </p>
            </div>

            <div className="p-3 bg-orange-50/60 rounded-2xl border border-orange-200/60">
              <span className="text-[10px] font-black uppercase text-orange-700 block mb-0.5">
                🌙 Dinner Peak Window
              </span>
              <p className="text-xs font-bold text-stone-900">7:00 PM – 11:00 PM IST</p>
              <p className="text-[10px] text-stone-500 mt-0.5">
                Extended table turnaround, gravies & highest AOV
              </p>
            </div>

            <div className="p-3 bg-purple-50/60 rounded-2xl border border-purple-200/60">
              <span className="text-[10px] font-black uppercase text-purple-700 block mb-0.5">
                🛍️ Takeaway / Parcel Window
              </span>
              <p className="text-xs font-bold text-stone-900">Continuous 11 AM – 11 PM</p>
              <p className="text-[10px] text-stone-500 mt-0.5">
                Pre-packaged pickup tokens via express parcel desk
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ========================================================= */}
      {/* 5. OPERATIONAL EFFICIENCY (TIME & STAFF) */}
      {/* ========================================================= */}
      <section className="space-y-3.5">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-black">
            5
          </div>
          <div>
            <h3 className="text-sm font-black text-stone-900 uppercase tracking-wider">
              Operational Efficiency (Time & Turnaround)
            </h3>
            <p className="text-[11px] font-bold text-stone-400">
              Kitchen ticket prep speed, table seating turnaround, and takeaway split
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
          
          {/* Card 5A: Average Kitchen Ticket Time */}
          <div className="bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs flex flex-col justify-between gap-2">
            <div className="flex justify-between items-start gap-1">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
                  Kitchen Ticket
                </span>
                <div className="flex items-baseline gap-1">
                  <p className="text-xl sm:text-3xl font-black text-stone-900 tracking-tight">
                    {operational.avgKitchenMinutes}
                  </p>
                  <span className="text-[10px] sm:text-xs font-bold text-stone-400 uppercase">mins</span>
                </div>
              </div>
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center border border-orange-100 shrink-0">
                <Clock size={17} />
              </div>
            </div>

            <div className="pt-2.5 sm:pt-3 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] sm:text-xs font-bold">
              <span className="text-stone-500 truncate">
                {operational.avgKitchenMinutes > 0 ? "Submit → Ready" : "No active orders"}
              </span>
              <span
                className={`self-start text-[9px] sm:text-[10px] font-black uppercase px-1.5 sm:px-2 py-0.5 rounded-md border whitespace-nowrap ${
                  operational.avgKitchenMinutes === 0
                    ? "bg-stone-100 text-stone-500 border-stone-200"
                    : operational.avgKitchenMinutes > 20
                    ? "bg-amber-50 text-amber-700 border-amber-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                }`}
              >
                {operational.avgKitchenMinutes === 0
                  ? "Idle"
                  : operational.avgKitchenMinutes > 20
                  ? "High Load"
                  : "Optimal"}
              </span>
            </div>
          </div>

          {/* Card 5B: Average Table Turnaround */}
          <div className="bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs flex flex-col justify-between gap-2">
            <div className="flex justify-between items-start gap-1">
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
                  Table Turnaround
                </span>
                <div className="flex items-baseline gap-1">
                  <p className="text-xl sm:text-3xl font-black text-stone-900 tracking-tight">
                    {operational.avgTurnaroundMinutes}
                  </p>
                  <span className="text-[10px] sm:text-xs font-bold text-stone-400 uppercase">mins</span>
                </div>
              </div>
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-100 shrink-0">
                <Users size={17} />
              </div>
            </div>

            <div className="pt-2.5 sm:pt-3 border-t border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] sm:text-xs font-bold">
              <span className="text-stone-500 truncate">
                {operational.completedSessionCount && operational.completedSessionCount > 0
                  ? `${operational.completedSessionCount} sessions`
                  : "Scan → Checkout"}
              </span>
              <span
                className={`self-start text-[9px] sm:text-[10px] font-black uppercase px-1.5 sm:px-2 py-0.5 rounded-md border whitespace-nowrap ${
                  operational.avgTurnaroundMinutes === 0
                    ? "bg-stone-100 text-stone-500 border-stone-200"
                    : "bg-purple-50 text-purple-700 border-purple-200"
                }`}
              >
                {operational.avgTurnaroundMinutes === 0
                  ? "No Data"
                  : operational.avgTurnaroundMinutes <= 35
                  ? "⚡ Fast"
                  : "~1.6 turns"}
              </span>
            </div>
          </div>

          {/* Card 5C: Takeaway vs. Dine-in Split */}
          <div className="col-span-2 md:col-span-1 bg-white p-4 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs space-y-3">
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
                Takeaway vs. Dine-in Split
              </span>
              <p className="text-xs font-bold text-stone-500">
                Revenue split from parcel tokens vs physical tables
              </p>
            </div>

            <div className="w-full h-3 rounded-full bg-stone-100 flex overflow-hidden">
              {hasTraffic && (
                <>
                  <div
                    style={{ width: `${dineInPct}%` }}
                    className="bg-orange-600 h-full transition-all duration-500"
                    title={`Dine-in: ${dineInPct}%`}
                  />
                  <div
                    style={{ width: `${takeawayPct}%` }}
                    className="bg-purple-600 h-full transition-all duration-500"
                    title={`Takeaway: ${takeawayPct}%`}
                  />
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              <div className="bg-orange-50/70 p-2.5 rounded-xl border border-orange-200 text-center">
                <div className="flex items-center justify-center gap-1 text-orange-700 font-black text-[10px] uppercase mb-0.5">
                  <UtensilsCrossed size={11} /> Dine-in ({dineInPct}%)
                </div>
                <p className="font-black text-orange-950 text-xs">
                  ₹{operational.dineIn.revenue.toLocaleString("en-IN")}
                </p>
                <span className="text-[9px] text-orange-600 font-bold block">
                  {operational.dineIn.orders} tables
                </span>
              </div>

              <div className="bg-purple-50/70 p-2.5 rounded-xl border border-purple-200 text-center">
                <div className="flex items-center justify-center gap-1 text-purple-700 font-black text-[10px] uppercase mb-0.5">
                  <ShoppingBag size={11} /> Takeaway ({takeawayPct}%)
                </div>
                <p className="font-black text-purple-950 text-xs">
                  ₹{operational.takeaway.revenue.toLocaleString("en-IN")}
                </p>
                <span className="text-[9px] text-purple-600 font-bold block">
                  {operational.takeaway.orders} parcels
                </span>
              </div>
            </div>
          </div>

        </div>
      </section>

      {/* ========================================================= */}
      {/* 6. LOW-RATING FEEDBACK SUMMARY (<= 3 STARS) */}
      {/* ========================================================= */}
      <section className="space-y-3.5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-black">
              6
            </div>
            <div>
              <h3 className="text-sm font-black text-stone-900 uppercase tracking-wider">
                Low-Rating Feedback Summary (≤ 3★ Attention Required)
              </h3>
              <p className="text-[11px] font-bold text-stone-400">
                Reviews requiring operational inspection, customer care follow-up, or service recovery
              </p>
            </div>
          </div>

          {onNavigateTab && (
            <button
              onClick={() => onNavigateTab("reviews")}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-stone-200 hover:border-orange-300 hover:text-orange-600 transition shadow-2xs text-stone-700 cursor-pointer"
            >
              <span>Manage in Feedback Hub</span>
              <ArrowRight size={13} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          
          {/* Card 6A: Low Rating Counter & Status */}
          <div className="bg-white p-5 rounded-3xl border border-stone-200/80 shadow-2xs space-y-4 flex flex-col justify-between">
            <div className="flex justify-between items-start">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
                  Critical Reviews (≤ 3★)
                </span>
                <div className="flex items-baseline gap-2">
                  <p className="text-3xl font-black text-rose-600 tracking-tight">
                    {feedbackSummary.lowRatingCount}
                  </p>
                  <span className="text-xs font-bold text-stone-400">
                    avg {feedbackSummary.avgLowRating}★ on critical reviews
                  </span>
                </div>
              </div>

              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center border border-rose-100">
                <AlertCircle size={20} />
              </div>
            </div>

            <div className="bg-[#faf9f6] p-3 rounded-2xl border border-stone-200/60 space-y-2 text-xs">
              <div className="flex justify-between items-center font-bold">
                <span className="text-stone-600">Pending Resolution:</span>
                <span
                  className={`px-2 py-0.5 rounded-md font-black text-[10px] uppercase border ${
                    feedbackSummary.unresolvedLowCount > 0
                      ? "bg-rose-100 text-rose-800 border-rose-300 animate-pulse"
                      : "bg-emerald-100 text-emerald-800 border-emerald-200"
                  }`}
                >
                  {feedbackSummary.unresolvedLowCount > 0
                    ? `${feedbackSummary.unresolvedLowCount} Action Needed`
                    : "All Resolved ✓"}
                </span>
              </div>
              <div className="flex justify-between items-center font-bold text-stone-500 text-[11px]">
                <span>Source:</span>
                <span>Bill QR & Table Standees</span>
              </div>
            </div>

            {onNavigateTab && (
              <button
                onClick={() => onNavigateTab("reviews")}
                className="w-full py-2 bg-stone-900 hover:bg-stone-800 text-white font-black text-xs rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <MessageSquare size={13} />
                <span>Open Guest Feedback Portal</span>
              </button>
            )}
          </div>

          {/* Card 6B & 6C: Recent Low Rating Incident Logs (Spans 2 cols) */}
          <div className="bg-white p-5 rounded-3xl border border-stone-200/80 shadow-2xs space-y-3 lg:col-span-2">
            <div className="flex justify-between items-center pb-2 border-b border-stone-100">
              <span className="text-xs font-black uppercase text-stone-900 flex items-center gap-1.5">
                <Star size={15} className="text-amber-500 fill-amber-500" />
                <span>Recent Low-Rating Entries (≤ 3★)</span>
              </span>
              <span className="text-[10px] font-bold text-stone-400 uppercase">
                Last 5 logged incidents
              </span>
            </div>

            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {feedbackSummary.recentLowRatings.length === 0 ? (
                <div className="py-8 flex flex-col items-center justify-center text-center">
                  <CheckCircle2 size={32} className="text-emerald-500 mb-2" />
                  <p className="text-sm font-black text-stone-800">Zero Critical Reviews</p>
                  <p className="text-xs text-stone-400 font-bold mt-0.5">
                    Guests have reported 4★ and 5★ dining satisfaction across active orders!
                  </p>
                </div>
              ) : (
                feedbackSummary.recentLowRatings.map((fb) => (
                  <div
                    key={fb.id}
                    className="p-3 rounded-2xl bg-[#faf9f6] border border-stone-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Stars */}
                        <div className="flex items-center gap-0.5 text-amber-500">
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              size={12}
                              className={
                                idx < fb.overallRating
                                  ? "fill-amber-400 text-amber-400"
                                  : "text-stone-300"
                              }
                            />
                          ))}
                        </div>

                        <span className="font-black text-stone-900">
                          {fb.customerName || "Anonymous Guest"}
                        </span>

                        {fb.tableNumber && (
                          <span className="px-1.5 py-0.2 rounded bg-stone-200 text-stone-700 text-[10px] font-bold">
                            Table #{fb.tableNumber}
                          </span>
                        )}

                        <span
                          className={`text-[9px] font-black uppercase px-2 py-0.5 rounded ${
                            fb.isResolved
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                              : "bg-rose-100 text-rose-800 border border-rose-200"
                          }`}
                        >
                          {fb.isResolved ? "Resolved" : "Unresolved"}
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-stone-700 italic">
                        {fb.comment ? `"${fb.comment}"` : <span className="text-stone-400 font-normal">No comment text provided</span>}
                      </p>

                      {fb.tags && fb.tags.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap pt-0.5">
                          {fb.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-stone-200/80 text-stone-700"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="text-[10px] font-bold text-stone-400 shrink-0 text-left sm:text-right">
                      {new Date(fb.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>
      </section>

    </div>
  );
}
