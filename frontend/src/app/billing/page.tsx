"use client";

import { useState, useEffect, useRef } from "react";
import {
  IndianRupee,
  CreditCard,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  X,
  ReceiptText,
  UtensilsCrossed,
  Plus,
  Minus,
  Trash2,
  Tag,
  Percent,
  Search,
  Users,
  LogOut,
  ShoppingBag,
  Clock,
  Sparkles,
  LayoutDashboard,
  Phone,
  Pencil,
  Check,
  Loader2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import StaffRouteGuard from "@/components/StaffRouteGuard";
import { formatCustomerPhone, getApiUrl } from "@/lib/utils";
import { PollGuard } from "@/lib/pollGuard";
import { getStaffAuth, clearStaffAuth } from "@/lib/staffAuth";

interface OrderItem {
  name: string;
  quantity: number;
  price: number;
  chefName?: string | null;
  chefs?: string[];
  is_parcel?: boolean;
  packaging_charge?: number;
  variant_name?: string | null;
  variantName?: string | null;
}

interface TableData {
  id: string;
  tableNumber: number;
  tabName?: string;
  isSubTab?: boolean;
  status: "Available" | "Occupied" | "Billed";
  paymentMethod?: "cash" | "card" | "upi" | null;
  sessionId: string | null;
  sessionCreatedAt?: string | null;
  orderId: string | null;
  customerPhone?: string | null;
  customer_phone?: string | null;
  itemTotal: number;
  waiterName?: string | null;
  chefs?: string[];
  items: OrderItem[];
}

interface CheckoutItem {
  name: string;
  quantity: number;
  unitPrice: number;
  chefName?: string | null;
  chefs?: string[];
  is_parcel?: boolean;
  packaging_charge?: number;
  variant_name?: string | null;
  variantName?: string | null;
}

function getSessionStartTime(createdAt?: string | null, sessionId?: string | null): number | null {
  if (createdAt) {
    const t = new Date(createdAt).getTime();
    if (!isNaN(t) && t > 0) return t;
  }
  if (sessionId && sessionId.startsWith("sess_")) {
    const parts = sessionId.split("_");
    const ts = parseInt(parts[1], 10);
    if (!isNaN(ts) && ts > 1000000000000) return ts;
  }
  return null;
}

function formatSessionDuration(createdAt?: string | null, sessionId?: string | null): string {
  const startTime = getSessionStartTime(createdAt, sessionId);
  if (!startTime) return "—";
  const diffMs = Math.max(0, Date.now() - startTime);
  const totalMinutes = Math.floor(diffMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return totalMinutes === 0 ? "< 1m" : `${totalMinutes}m`;
  }
  return `${hours}h ${minutes}m`;
}

function formatSessionStartTime(createdAt?: string | null, sessionId?: string | null): string {
  const startTime = getSessionStartTime(createdAt, sessionId);
  if (!startTime) return "";
  const d = new Date(startTime);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

export default function BillingDashboard() {
  const [tables, setTables] = useState<TableData[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [filterType, setFilterType] = useState<"all" | "billed" | "occupied" | "parcels">("all");
  const [searchTable, setSearchTable] = useState("");
  const [, setTick] = useState(0);

  // Modal & Checkout State
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [checkoutItems, setCheckoutItems] = useState<CheckoutItem[]>([]);
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [discountType, setDiscountType] = useState<"percent" | "flat">("percent");
  const [editingItems, setEditingItems] = useState(false);
  const [selectedMethod, setSelectedMethod] = useState<"cash" | "card" | "upi" | null>(null);

  const apiUrl = getApiUrl();
  const router = useRouter();
  const tablesGuardRef = useRef(new PollGuard());

  const selectedTable = tables.find((t) => t.id === selectedTableId) || null;

  const [userRole, setUserRole] = useState<string | null>(null);

  useEffect(() => {
    const auth = getStaffAuth();
    if (auth?.role) setUserRole(auth.role);
  }, []);

  const fetchTables = async (force = false) => {
    const token = tablesGuardRef.current.beginPoll(force);
    if (token === null) return;
    try {
      const res = await fetch(`${apiUrl}/admin/billing/tables`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (!tablesGuardRef.current.shouldApply(token, force)) return;
        setTables(data.tables);
      }
    } catch (err) {
      console.error("Failed to fetch tables", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTables(true);
    const interval = setInterval(() => fetchTables(false), 3000);
    const tickInterval = setInterval(() => setTick((t) => t + 1), 10000);
    return () => {
      clearInterval(interval);
      clearInterval(tickInterval);
    };
  }, []);

  const openModal = (table: TableData) => {
    setSelectedTableId(table.id);
    setDiscountValue(0);
    setDiscountType("percent");
    setEditingItems(false);
    setSelectedMethod(table.paymentMethod || null);

    setCheckoutItems(
      table.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.quantity > 0 ? item.price / item.quantity : 0,
        chefName: item.chefName || (item.chefs && item.chefs[0]) || null,
        chefs: item.chefs || [],
        is_parcel: item.is_parcel,
        packaging_charge: item.packaging_charge,
        variant_name: item.variant_name || item.variantName || null,
        variantName: item.variant_name || item.variantName || null,
      }))
    );
  };

  const updateQuantity = (index: number, delta: number) => {
    setCheckoutItems((prev) =>
      prev.map((item, i) =>
        i === index ? { ...item, quantity: Math.max(1, item.quantity + delta) } : item
      )
    );
  };

  const removeCheckoutItem = (index: number) => {
    setCheckoutItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Calculations
  const subtotal = checkoutItems.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const discountAmount =
    discountType === "percent" ? (subtotal * discountValue) / 100 : discountValue;

  const discountedSubtotal = Math.max(0, subtotal - discountAmount);
  const gst = Math.round(discountedSubtotal * 0.05);
  const platformFee = checkoutItems.length > 0 ? 15 : 0;
  const grandTotal =
    checkoutItems.length > 0 ? Math.round(discountedSubtotal + gst + platformFee) : 0;

  // Process checkout
  const handlePayment = async (paymentMethod: "cash" | "card" | "upi") => {
    if (!selectedTable || !selectedTable.orderId) return;
    setProcessing(true);
    tablesGuardRef.current.beginMutation();
    let ended = false;
    const finishPay = (cooldown = 500) => {
      if (ended) return;
      ended = true;
      tablesGuardRef.current.endMutation(cooldown);
    };

    try {
      const res = await fetch(`${apiUrl}/admin/billing/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: selectedTable.orderId,
          sessionId: selectedTable.sessionId,
          tableNumber: selectedTable.tableNumber,
          paymentMethod: paymentMethod,
          finalAmount: grandTotal,
          originalAmount: Math.round(grandTotal + discountAmount),
          discountAmount: Math.round(discountAmount),
        }),
      });

      if (res.ok) {
        const targetId = selectedTable.id;
        setSelectedTableId(null);
        setTables((prev) =>
          prev.map((t) =>
            t.id === targetId
              ? {
                  ...t,
                  status: "Available",
                  paymentMethod: null,
                  sessionId: null,
                  sessionCreatedAt: null,
                  orderId: null,
                  customerPhone: null,
                  customer_phone: null,
                  itemTotal: 0,
                  waiterName: null,
                  chefs: [],
                  items: [],
                }
              : t
          )
        );
        finishPay(0);
        fetchTables(true);
      } else {
        alert("Payment failed to process.");
      }
    } catch (err) {
      console.error("Checkout Error", err);
    } finally {
      finishPay(500);
      setProcessing(false);
    }
  };

  // Clear empty table
  const handleCloseSession = async () => {
    if (!selectedTable || !selectedTable.sessionId) return;
    const confirmClose = window.confirm(
      `Clear Table ${selectedTable.tableNumber}? This will cancel the open session.`
    );
    if (!confirmClose) return;

    setProcessing(true);
    tablesGuardRef.current.beginMutation();
    let ended = false;
    const finishClose = (cooldown = 500) => {
      if (ended) return;
      ended = true;
      tablesGuardRef.current.endMutation(cooldown);
    };
    try {
      const res = await fetch(`${apiUrl}/sessions/${selectedTable.sessionId}/cancel`, {
        method: "POST",
      });
      if (res.ok) {
        const targetId = selectedTable.id;
        setSelectedTableId(null);
        setTables((prev) =>
          prev.map((t) =>
            t.id === targetId
              ? {
                  ...t,
                  status: "Available",
                  paymentMethod: null,
                  sessionId: null,
                  sessionCreatedAt: null,
                  orderId: null,
                  itemTotal: 0,
                  items: [],
                }
              : t
          )
        );
        finishClose(0);
        fetchTables(true);
      }
    } catch (err) {
      console.error("Close Session Error", err);
    } finally {
      finishClose(500);
      setProcessing(false);
    }
  };

  const handleLogout = () => {
    clearStaffAuth();
    router.push("/login");
  };

  // Stats calculations
  const totalOccupied = tables.filter((t) => t.status === "Occupied").length;
  const totalBilled = tables.filter((t) => t.status === "Billed").length;
  const totalAvailable = tables.filter((t) => t.status === "Available").length;
  const pendingCollection = tables.reduce((acc, t) => acc + (t.itemTotal || 0), 0);

  // Filtering & Priority Sorting (Billed -> Occupied -> Available)
  const statusRank: Record<TableData["status"], number> = {
    Billed: 0,
    Occupied: 1,
    Available: 2,
  };

  const filteredTables = tables
    .filter((table) => {
      const isParcel = table.tableNumber > 100;
      const guestPhone = table.customerPhone || table.customer_phone || "";
      const q = searchTable.trim().toLowerCase();
      const matchSearch =
        q === "" ||
        table.tableNumber.toString().includes(q) ||
        (isParcel && (table.tableNumber - 100).toString().includes(q)) ||
        guestPhone.toLowerCase().includes(q);

      if (!matchSearch) return false;
      if (filterType === "billed") return table.status === "Billed";
      if (filterType === "occupied") return table.status === "Occupied";
      if (filterType === "parcels") return isParcel;
      return true;
    })
    .sort((a, b) => {
      const rankDiff = statusRank[a.status] - statusRank[b.status];
      if (rankDiff !== 0) return rankDiff;
      if (a.tableNumber !== b.tableNumber) return a.tableNumber - b.tableNumber;
      return a.id.localeCompare(b.id);
    });

  if (loading) {
    return (
      <div className="min-h-screen bg-[#faf9f6] flex flex-col items-center justify-center font-sans">
        <div className="w-12 h-12 border-3 border-orange-500 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-stone-500 font-bold text-xs uppercase tracking-widest">
          Initializing Cashier Desk...
        </p>
      </div>
    );
  }

  return (
    <StaffRouteGuard allowedRoles={["billing", "manager"]} portalName="Cashier Billing Desk">
      <div className="min-h-screen bg-[#faf9f6] text-stone-900 px-3.5 py-4 sm:p-6 lg:p-8 font-sans selection:bg-orange-500/20">
      
      {/* Top Header */}
      <header className="mb-4 sm:mb-6 flex items-start sm:items-center justify-between gap-2 sm:gap-4 pb-3.5 sm:pb-4 border-b border-stone-200/80">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center shadow-xs shrink-0">
            <ReceiptText size={20} className="sm:hidden" />
            <ReceiptText size={24} className="hidden sm:block" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-black text-stone-900 leading-tight whitespace-nowrap">
              Billing Desk
            </h1>
            <div className="flex items-center gap-1.5 mt-1 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                POS Online
              </span>
              {userRole === "manager" ? (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200 whitespace-nowrap">
                  Manager
                </span>
              ) : (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 border border-stone-200 whitespace-nowrap">
                  Billing Staff
                </span>
              )}
            </div>
            <p className="hidden sm:block text-stone-500 text-xs font-medium mt-1">
              Live table settlement, discount management, and payment reconciliation.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* ONLY Restaurant Manager can access Management Portal. Billing staff cannot access management page */}
          {userRole === "manager" && (
            <Link
              href="/management"
              className="flex items-center gap-1.5 px-2.5 sm:px-4 py-2 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-black transition shadow-xs whitespace-nowrap"
              title="Management Portal"
            >
              <LayoutDashboard size={15} />
              <span className="sm:hidden">Mgmt</span>
              <span className="hidden sm:inline">Management Portal</span>
            </Link>
          )}

          <button
            onClick={handleLogout}
            className="flex items-center justify-center gap-1.5 min-w-9 min-h-9 px-2.5 sm:px-3 py-2 bg-stone-100 hover:bg-rose-50 text-stone-600 hover:text-rose-600 rounded-xl text-xs font-bold transition cursor-pointer"
            title="Sign out"
            aria-label="Logout"
          >
            <LogOut size={16} />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      {/* Mobile Compact 1-Line KPI Summary Strip */}
      <div className="md:hidden mb-4 bg-white px-3 py-2.5 rounded-2xl border border-stone-200/80 shadow-2xs flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-black whitespace-nowrap ${
              totalBilled > 0
                ? "bg-rose-100 text-rose-700 animate-pulse"
                : "bg-stone-100 text-stone-500"
            }`}
          >
            {totalBilled} Billed
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-black bg-amber-50 text-amber-700 border border-amber-200/70 whitespace-nowrap">
            {totalOccupied} Active
          </span>
          <span className="text-[11px] font-bold text-stone-400 whitespace-nowrap px-1">
            {totalAvailable} Vacant
          </span>
        </div>
        <span className="text-sm font-black text-stone-900 whitespace-nowrap shrink-0 pl-2 border-l border-stone-200">
          ₹{pendingCollection}
        </span>
      </div>

      {/* Desktop KPI Stats Bar */}
      <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        
        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
            Billed (Awaiting Payment)
          </span>
          <div className="flex items-baseline justify-between">
            <span className="text-3xl font-black text-rose-600">
              {totalBilled}
            </span>
            {totalBilled > 0 && (
              <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full animate-pulse">
                Action Required
              </span>
            )}
          </div>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
            Active Occupied Tables
          </span>
          <span className="text-3xl font-black text-amber-600">
            {totalOccupied}
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
            Vacant Tables
          </span>
          <span className="text-3xl font-black text-stone-400">
            {totalAvailable}
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-stone-200/80 shadow-2xs">
          <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-1">
            Active Orders Value
          </span>
          <span className="text-3xl font-black text-stone-900">
            ₹{pendingCollection}
          </span>
        </div>

      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2.5 sm:gap-3 mb-4 sm:mb-6 bg-white p-2.5 sm:p-3 rounded-2xl border border-stone-200/80 shadow-2xs">
        
        <div className="relative w-full sm:w-auto">
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pr-4 sm:pr-0">
            {[
              { id: "all", label: "All Tables" },
              { id: "billed", label: `Billed (${totalBilled})` },
              { id: "occupied", label: "Occupied" },
              { id: "parcels", label: "Takeaway" },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilterType(tab.id as any)}
                className={`px-3 sm:px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap shrink-0 transition cursor-pointer ${
                  filterType === tab.id
                    ? "bg-stone-900 text-white shadow-xs"
                    : "bg-stone-50 text-stone-600 hover:bg-stone-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-6 bg-gradient-to-l from-white to-transparent sm:hidden" />
        </div>

        <div className="relative w-full sm:w-64">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            placeholder="Search table, token, or mobile #..."
            value={searchTable}
            onChange={(e) => setSearchTable(e.target.value)}
            className="w-full pl-9 pr-8 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold outline-none focus:bg-white focus:border-orange-500 transition"
          />
          {searchTable && (
            <button
              type="button"
              onClick={() => setSearchTable("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 p-0.5"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Tables Grid */}
      {filteredTables.length === 0 ? (
        <div className="py-16 sm:py-20 text-center bg-white rounded-3xl border border-stone-200/80 p-8">
          <p className="text-sm font-bold text-stone-400">No tables match your selected filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-4">
          {filteredTables.map((table) => {
            const isParcel = table.tableNumber > 100;
            const isAvailable = table.status === "Available";
            const isBilled = table.status === "Billed";

            return (
              <button
                key={table.id}
                onClick={() => !isAvailable && openModal(table)}
                disabled={isAvailable}
                className={`relative p-3 sm:p-5 rounded-2xl sm:rounded-3xl border-2 transition-all duration-200 flex flex-col items-center justify-between min-h-28 sm:min-h-44 text-center cursor-pointer ${
                  isAvailable
                    ? "bg-white border-stone-200/60 opacity-55 cursor-not-allowed"
                    : isBilled
                    ? "bg-rose-50/80 border-rose-500 shadow-md sm:shadow-lg shadow-rose-500/10 active:scale-95 hover:bg-rose-50"
                    : "bg-amber-50/60 border-amber-300 hover:border-amber-400 active:scale-95 hover:bg-amber-50 shadow-2xs"
                }`}
              >
                {/* Status Badges */}
                {isBilled && (
                  <div className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-rose-600 text-white text-[8px] sm:text-[9px] font-black uppercase px-1.5 sm:px-2 py-0.5 rounded-md flex items-center gap-0.5 sm:gap-1 shadow-xs animate-pulse">
                    <AlertCircle size={9} />
                    <span>{table.paymentMethod || "Billed"}</span>
                  </div>
                )}

                {isParcel && (
                  <span className="absolute top-2 right-2 sm:top-3 sm:right-3 text-[8px] sm:text-[9px] font-black uppercase text-purple-700 bg-purple-100 px-1.5 py-0.5 rounded-md">
                    Parcel
                  </span>
                )}

                <div className={`my-auto w-full ${isBilled || isParcel ? "pt-3 sm:pt-1" : ""}`}>
                  <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-widest text-stone-400 block mb-0.5 truncate">
                    {isParcel ? "Parcel" : table.tabName && table.tabName !== "Main" ? "Party" : "Table"}
                  </span>
                  <h2 className="text-2xl sm:text-4xl font-black text-stone-900 leading-none">
                    {isParcel ? table.tableNumber - 100 : table.tableNumber}
                  </h2>
                  {table.tabName && table.tabName !== "Main" && (
                    <span className="inline-block mt-1 text-[9px] sm:text-[10px] font-black uppercase text-purple-700 bg-purple-100 border border-purple-200 px-1.5 sm:px-2 py-0.5 rounded-md truncate max-w-full">
                      👥 {table.tabName}
                    </span>
                  )}
                  {table.waiterName && (
                    <span className="hidden sm:inline-block mt-1.5 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200/80 px-2 py-0.5 rounded-md truncate max-w-[120px]">
                      🤵 {table.waiterName}
                    </span>
                  )}
                  {!isAvailable && (
                    <div className="mt-1 sm:mt-1.5 inline-flex items-center gap-1 text-[9px] sm:text-[10px] font-black text-amber-900 bg-amber-50/90 border border-amber-200/80 px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg shadow-2xs">
                      <Clock size={9} className="text-amber-600 shrink-0" />
                      <span>{formatSessionDuration(table.sessionCreatedAt, table.sessionId)}</span>
                    </div>
                  )}
                </div>

                <div className="w-full pt-1.5 sm:pt-2 mt-1.5 border-t border-stone-200/50 flex justify-between items-center text-[10px] sm:text-xs gap-1">
                  <span
                    className={`text-[9px] sm:text-[10px] font-black uppercase truncate ${
                      isAvailable
                        ? "text-stone-400"
                        : isBilled
                        ? "text-rose-600 font-extrabold"
                        : "text-amber-700"
                    }`}
                  >
                    {isAvailable ? "Free" : table.status}
                  </span>
                  {!isAvailable && (
                    <span className="font-black text-stone-900 shrink-0">
                      ₹{table.itemTotal}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Checkout Drawer / Modal */}
      {selectedTable && (
        <div className="fixed inset-0 bg-stone-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4 transition-opacity">
          <div className="bg-white w-full h-[100dvh] sm:h-auto sm:max-w-lg sm:max-h-[92dvh] rounded-none sm:rounded-3xl flex flex-col shadow-2xl border-0 sm:border sm:border-stone-200 animate-in slide-in-from-bottom-10 sm:zoom-in-95 duration-200 overflow-hidden">
            
            {/* Modal Header */}
            <div className="shrink-0 px-4 py-3.5 sm:p-5 border-b border-stone-200 flex items-start justify-between gap-3 bg-[#faf9f6] sm:rounded-t-3xl">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg sm:text-xl font-black text-stone-900 leading-tight">
                    {selectedTable.tableNumber > 100
                      ? `Parcel Token #${selectedTable.tableNumber - 100}`
                      : `Table #${selectedTable.tableNumber}${selectedTable.tabName && selectedTable.tabName !== "Main" ? ` (${selectedTable.tabName})` : ""} Settlement`}
                  </h3>
                  <span className="text-[10px] font-black text-amber-900 bg-amber-50 border border-amber-200/90 px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-2xs whitespace-nowrap">
                    <Clock size={10} className="text-amber-600 shrink-0" />
                    <span>
                      {formatSessionDuration(selectedTable.sessionCreatedAt, selectedTable.sessionId)}
                      {formatSessionStartTime(selectedTable.sessionCreatedAt, selectedTable.sessionId)
                        ? ` · ${formatSessionStartTime(selectedTable.sessionCreatedAt, selectedTable.sessionId)}`
                        : ""}
                    </span>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-stone-400 mr-1">
                    POS Terminal
                  </span>
                  {selectedTable.waiterName && (
                    <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                      🤵 {selectedTable.waiterName}
                    </span>
                  )}
                  {selectedTable.chefs && selectedTable.chefs.length > 0 && (
                    <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full whitespace-nowrap">
                      👨‍🍳 {selectedTable.chefs.join(", ")}
                    </span>
                  )}
                  {(selectedTable.customerPhone || selectedTable.customer_phone) && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap">
                      <Phone size={10} />
                      <span>
                        {formatCustomerPhone(selectedTable.customerPhone || selectedTable.customer_phone)}
                      </span>
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setSelectedTableId(null)}
                className="w-10 h-10 shrink-0 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition cursor-pointer"
                aria-label="Close settlement sheet"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="px-4 py-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
              
              {checkoutItems.length === 0 ? (
                <div className="py-12 text-center">
                  <ReceiptText size={44} className="mx-auto text-stone-300 mb-3" />
                  <p className="text-xs font-bold text-stone-400 uppercase tracking-wider mb-6">
                    No active items ordered on this table
                  </p>
                  <button
                    onClick={handleCloseSession}
                    disabled={processing}
                    className="w-full bg-rose-50 hover:bg-rose-100 text-rose-700 py-3.5 rounded-2xl text-xs font-black uppercase tracking-wider transition active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Trash2 size={16} />
                    <span>Cancel Empty Session & Free Table</span>
                  </button>
                </div>
              ) : (
                <>
                  {/* Dish List Card (no inner scroll trap; Edit toggle prevents accidental taps) */}
                  <div className="bg-[#faf9f6] rounded-2xl p-3.5 sm:p-4 border border-stone-200/80">
                    <div className="flex justify-between items-center mb-3 pb-2 border-b border-stone-200 gap-2">
                      <span className="flex items-center gap-1.5 text-stone-600 text-xs font-black uppercase tracking-wider">
                        <UtensilsCrossed size={14} />
                        <span>Items ({checkoutItems.length})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingItems((prev) => !prev)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-black transition cursor-pointer ${
                          editingItems
                            ? "bg-stone-900 text-white shadow-2xs"
                            : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-100"
                        }`}
                      >
                        {editingItems ? <Check size={12} /> : <Pencil size={12} />}
                        <span>{editingItems ? "Done Editing" : "Edit Items"}</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {checkoutItems.map((item, idx) => (
                        <div
                          key={idx}
                          className="bg-white p-3 rounded-xl border border-stone-200/70 shadow-2xs space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="inline-flex items-center justify-center min-w-6 h-5 px-1.5 rounded-md bg-stone-100 text-stone-900 text-[11px] font-black shrink-0">
                                  {item.quantity}×
                                </span>
                                <span className="text-sm font-black text-stone-900 leading-snug">
                                  {item.name}
                                </span>
                                {(item.variant_name || item.variantName) && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 border border-orange-200">
                                    {item.variant_name || item.variantName}
                                  </span>
                                )}
                                {item.is_parcel && (
                                  <span className="inline-flex items-center gap-1 bg-purple-100 text-purple-700 border border-purple-200 text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded">
                                    <ShoppingBag size={10} /> Parcel
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 mt-1">
                                <span className="text-[11px] text-stone-500 font-bold">
                                  ₹{item.unitPrice} each
                                </span>
                                {(item.chefName || (item.chefs && item.chefs.length > 0)) && (
                                  <span className="text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200/60 px-1.5 py-0.5 rounded">
                                    👨‍🍳 {item.chefName || item.chefs?.join(", ")}
                                  </span>
                                )}
                              </div>
                            </div>

                            <span className="text-sm font-black text-stone-900 shrink-0 pt-0.5">
                              ₹{item.unitPrice * item.quantity}
                            </span>
                          </div>

                          {editingItems && (
                            <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
                              <div className="flex items-center bg-stone-100 rounded-xl p-1 border border-stone-200">
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(idx, -1)}
                                  className="w-9 h-9 flex items-center justify-center bg-white hover:bg-stone-50 rounded-lg text-stone-700 shadow-2xs active:scale-95 transition cursor-pointer"
                                  aria-label={`Decrease ${item.name} quantity`}
                                >
                                  <Minus size={14} />
                                </button>
                                <span className="w-8 text-center font-black text-xs text-stone-900">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => updateQuantity(idx, 1)}
                                  className="w-9 h-9 flex items-center justify-center bg-white hover:bg-stone-50 rounded-lg text-stone-700 shadow-2xs active:scale-95 transition cursor-pointer"
                                  aria-label={`Increase ${item.name} quantity`}
                                >
                                  <Plus size={14} />
                                </button>
                              </div>

                              <button
                                type="button"
                                onClick={() => removeCheckoutItem(idx)}
                                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-black transition cursor-pointer"
                              >
                                <Trash2 size={14} />
                                <span>Remove</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Discount Controls */}
                  <div className="bg-[#faf9f6] p-3.5 sm:p-4 rounded-2xl border border-stone-200/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-stone-500 flex items-center gap-1.5">
                        <Tag size={13} />
                        <span>Promotional Discount</span>
                      </span>
                      {discountValue > 0 && (
                        <button
                          type="button"
                          onClick={() => setDiscountValue(0)}
                          className="text-[10px] font-black text-rose-600 hover:text-rose-700 uppercase cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    <div className="flex gap-1.5 flex-wrap">
                      {[5, 10, 15].map((pct) => {
                        const isActive = discountType === "percent" && discountValue === pct;
                        return (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              setDiscountType("percent");
                              setDiscountValue(isActive ? 0 : pct);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-black transition cursor-pointer ${
                              isActive
                                ? "bg-emerald-600 text-white shadow-2xs"
                                : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-100"
                            }`}
                          >
                            {pct}% Off
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex gap-2">
                      <input
                        type="number"
                        min="0"
                        placeholder="Custom discount"
                        value={discountValue || ""}
                        onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                        className="flex-1 bg-white border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-black text-stone-900 outline-none focus:border-orange-500"
                      />
                      <button
                        type="button"
                        onClick={() => setDiscountType("percent")}
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
                          discountType === "percent"
                            ? "bg-stone-900 text-white"
                            : "bg-white text-stone-600 border border-stone-200"
                        }`}
                      >
                        %
                      </button>
                      <button
                        type="button"
                        onClick={() => setDiscountType("flat")}
                        className={`px-3.5 py-2.5 rounded-xl text-xs font-black transition cursor-pointer ${
                          discountType === "flat"
                            ? "bg-stone-900 text-white"
                            : "bg-white text-stone-600 border border-stone-200"
                        }`}
                      >
                        ₹
                      </button>
                    </div>
                  </div>

                  {/* Math Breakdown */}
                  <div className="space-y-2 text-xs font-medium text-stone-600 bg-white p-4 rounded-2xl border border-stone-200/80">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="font-bold text-stone-900">₹{subtotal}</span>
                    </div>

                    {discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-600 font-bold">
                        <span>Discount Deducted</span>
                        <span>- ₹{discountAmount.toFixed(2)}</span>
                      </div>
                    )}

                    <div className="flex justify-between">
                      <span>GST (5%)</span>
                      <span className="font-bold text-stone-900">₹{gst}</span>
                    </div>

                    <div className="flex justify-between pb-2 border-b border-dashed border-stone-200">
                      <span>Platform Fee</span>
                      <span className="font-bold text-stone-900">₹{platformFee}</span>
                    </div>

                    <div className="flex justify-between items-center pt-1 text-base">
                      <span className="font-black text-stone-900">Total Settlement</span>
                      <span className="text-2xl font-black text-emerald-600">
                        ₹{grandTotal}
                      </span>
                    </div>
                  </div>
                </>
              )}

            </div>

            {/* Sticky 2-Step Tender Footer */}
            {checkoutItems.length > 0 && (
              <div className="shrink-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-stone-200 bg-[#faf9f6] sm:rounded-b-3xl space-y-3 shadow-[0_-4px_20px_rgba(0,0,0,0.05)]">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    {
                      id: "cash" as const,
                      label: "Cash",
                      icon: IndianRupee,
                      activeClass: "border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20",
                      iconClass: "text-emerald-600",
                    },
                    {
                      id: "card" as const,
                      label: "Card",
                      icon: CreditCard,
                      activeClass: "border-blue-500 bg-blue-50 text-blue-900 ring-2 ring-blue-500/20",
                      iconClass: "text-blue-600",
                    },
                    {
                      id: "upi" as const,
                      label: "UPI",
                      icon: Smartphone,
                      activeClass: "border-purple-500 bg-purple-50 text-purple-900 ring-2 ring-purple-500/20",
                      iconClass: "text-purple-600",
                    },
                  ].map(({ id, label, icon: Icon, activeClass, iconClass }) => {
                    const isSelected = selectedMethod === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSelectedMethod(id)}
                        disabled={processing || grandTotal === 0}
                        className={`relative py-2.5 px-2 rounded-2xl border-2 flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-50 cursor-pointer ${
                          isSelected
                            ? activeClass
                            : "border-stone-200 bg-white text-stone-700 hover:border-stone-300"
                        }`}
                      >
                        <Icon size={18} className={iconClass} />
                        <span className="text-xs font-black">{label}</span>
                        {selectedTable.paymentMethod === id && (
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-500" title="Requested by guest" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => selectedMethod && handlePayment(selectedMethod)}
                  disabled={!selectedMethod || processing || grandTotal === 0}
                  className={`w-full h-12 rounded-2xl font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
                    selectedMethod && grandTotal > 0
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-600/20 active:scale-98"
                      : "bg-stone-200 text-stone-500 cursor-not-allowed"
                  }`}
                >
                  {processing ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      <span>Settling Bill...</span>
                    </>
                  ) : selectedMethod ? (
                    <>
                      <CheckCircle2 size={18} />
                      <span>Confirm & Settle ₹{grandTotal} via {selectedMethod.toUpperCase()}</span>
                    </>
                  ) : (
                    <span>Select Cash, Card, or UPI above</span>
                  )}
                </button>
              </div>
            )}

          </div>
        </div>
      )}

    </div>
    </StaffRouteGuard>
  );
}
