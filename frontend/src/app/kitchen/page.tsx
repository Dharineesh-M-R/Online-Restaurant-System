"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  Bell,
  BellOff,
  ChefHat,
  Clock,
  Flame,
  CheckCircle,
  LayoutGrid,
  X,
  List,
  Grip,
  AlertTriangle,
  LogOut,
  ShoppingBag,
  Search,
  Check,
  AlertCircle,
  ChevronDown,
  MoreVertical,
} from "lucide-react";
import { useRouter } from "next/navigation";
import StaffRouteGuard from "@/components/StaffRouteGuard";
import { getApiUrl } from "@/lib/utils";
import { PollGuard } from "@/lib/pollGuard";

interface KitchenItem {
  id: string;
  menuItemId?: string;
  name: string;
  quantity: number;
  notes: string | null;
  status: "pending" | "preparing" | "ready" | "served" | "waiting_confirmation";
  category: string;
  chefName?: string | null;
  chefEmployeeId?: string | null;
  chefId?: string | null;
  is_parcel?: boolean;
  packaging_charge?: number;
  variant_name?: string | null;
  variantName?: string | null;
}

interface KitchenTicket {
  serveId: string;
  tableNumber: number;
  tabName?: string | null;
  serveNumber: number;
  orderTime: string;
  waiterName?: string | null;
  waiterEmployeeId?: string | null;
  items: KitchenItem[];
}

export default function KitchenDashboard() {
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeStation, setActiveStation] = useState<string>("All");
  const [stations, setStations] = useState<string[]>(["All"]);
  const [isStationOpen, setIsStationOpen] = useState(false);
  const stationDropdownRef = useRef<HTMLDivElement>(null);

  const [viewMode, setViewMode] = useState<"tickets" | "allday">("tickets");
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isMuted, setIsMuted] = useState(true);
  const [openItemMenuId, setOpenItemMenuId] = useState<string | null>(null);

  // Current chef credentials
  const [currentChef, setCurrentChef] = useState<{
    id: string;
    name: string;
    employeeId: string;
  } | null>(null);

  // Kitchen 86 / Stock Control Modal state
  const [isStockModalOpen, setIsStockModalOpen] = useState(false);
  const [stockItems, setStockItems] = useState<
    { id: string; name: string; category: string; price: number; isAvailable: boolean }[]
  >([]);
  const [stockSearch, setStockSearch] = useState("");
  const [stockCategoryFilter, setStockCategoryFilter] = useState("All");
  const [notificationToast, setNotificationToast] = useState<string | null>(null);

  const prevTicketCount = useRef(0);
  const isFirstLoad = useRef(true);
  const ordersGuardRef = useRef(new PollGuard());
  const stockGuardRef = useRef(new PollGuard());

  const apiUrl = getApiUrl();
  const router = useRouter();

  // Load current logged-in Chef details
  useEffect(() => {
    const staffId = localStorage.getItem("staff_id") || "";
    const staffDbId = localStorage.getItem("staff_db_id") || "";
    const staffName = localStorage.getItem("staff_name") || "Kitchen Staff";
    setCurrentChef({
      id: staffDbId,
      name: staffName,
      employeeId: staffId,
    });
  }, []);

  // Fetch live DB categories for station filter dropdown
  const fetchStations = useCallback(async () => {
    try {
      const res = await fetch(`${apiUrl}/menu/categories`);
      if (res.ok) {
        const data = await res.json();
        const catNames = Array.isArray(data.categories)
          ? data.categories.map((c: { name: string }) => c.name).filter(Boolean)
          : [];
        if (catNames.length > 0) {
          setStations(["All", ...catNames]);
        }
      }
    } catch (err) {
      console.error("Failed to fetch kitchen stations", err);
    }
  }, [apiUrl]);

  // Fetch Orders
  const fetchKitchenOrders = useCallback(async (force = false) => {
    const token = ordersGuardRef.current.beginPoll(force);
    if (token === null) return;
    try {
      const res = await fetch(`${apiUrl}/admin/kitchen/orders`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (!ordersGuardRef.current.shouldApply(token, force)) return;
        setTickets(data.tickets || []);
      }
    } catch (err) {
      console.error("Failed to fetch kitchen orders", err);
    } finally {
      setLoading(false);
    }
  }, [apiUrl]);

  const fetchStockItems = useCallback(async (force = false) => {
    const token = stockGuardRef.current.beginPoll(force);
    if (token === null) return;
    try {
      const res = await fetch(`${apiUrl}/admin/kitchen/stock`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (!stockGuardRef.current.shouldApply(token, force)) return;
        setStockItems(data.items || []);
      }
    } catch (err) {
      console.error("Failed to fetch stock items", err);
    }
  }, [apiUrl]);

  useEffect(() => {
    fetchStations();
    fetchKitchenOrders(true);
    fetchStockItems(true);
    const interval = setInterval(() => fetchKitchenOrders(false), 3000);
    return () => clearInterval(interval);
  }, [fetchStations, fetchKitchenOrders, fetchStockItems]);

  // Close station dropdown or overflow menu on outside click / Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      const target = event.target as HTMLElement | null;
      if (
        stationDropdownRef.current &&
        target &&
        !stationDropdownRef.current.contains(target)
      ) {
        setIsStationOpen(false);
      }
      if (target && !target.closest("[data-kds-item-menu]")) {
        setOpenItemMenuId(null);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsStationOpen(false);
        setOpenItemMenuId(null);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Live 1-second dynamic clock & urgency timer ticker
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Audio Notification Trigger
  useEffect(() => {
    let currentPendingItems = 0;
    tickets.forEach((ticket) => {
      currentPendingItems += ticket.items.filter((i) => i.status === "pending").length;
    });

    if (isFirstLoad.current) {
      if (tickets.length > 0) {
        prevTicketCount.current = currentPendingItems;
        isFirstLoad.current = false;
      }
      return;
    }

    if (currentPendingItems > prevTicketCount.current && !isMuted) {
      const audio = new Audio("/ding.mp3");
      audio.play().catch((err) => console.log("Audio blocked by browser", err));
    }

    prevTicketCount.current = currentPendingItems;
  }, [tickets, isMuted]);

  // Status updates with Chef tracking
  const advanceStatus = async (itemId: string, currentStatus: string) => {
    let newStatus = "";
    if (currentStatus === "pending") newStatus = "preparing";
    else if (currentStatus === "preparing") newStatus = "ready";
    else return;

    const assignedChefName = currentChef?.name || "Chef";
    let previousChefName: string | null | undefined = null;

    ordersGuardRef.current.beginMutation();
    setTickets((prev) =>
      prev.map((ticket) => ({
        ...ticket,
        items: ticket.items.map((item) => {
          if (item.id === itemId) {
            previousChefName = item.chefName;
            return {
              ...item,
              status: newStatus as KitchenItem["status"],
              chefName: item.chefName || assignedChefName,
            };
          }
          return item;
        }),
      }))
    );

    try {
      const res = await fetch(`${apiUrl}/admin/kitchen/update-item`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          itemId,
          status: newStatus,
          chefId: currentChef?.id || null,
        }),
      });
      if (!res.ok) {
        throw new Error("Failed to update item status");
      }
    } catch (err) {
      console.error("Failed to update item status", err);
      setTickets((prev) =>
        prev.map((ticket) => ({
          ...ticket,
          items: ticket.items.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  status: currentStatus as KitchenItem["status"],
                  chefName: previousChefName,
                }
              : item
          ),
        }))
      );
      setNotificationToast("Could not save dish update. Reverted to previous stage.");
      setTimeout(() => setNotificationToast(null), 3500);
    } finally {
      ordersGuardRef.current.endMutation(500);
    }
  };

  const advanceBulkStatus = async (itemIds: string[], currentStatus: string) => {
    await Promise.all(itemIds.map((id) => advanceStatus(id, currentStatus)));
  };

  const markOutOfStock = async (itemId: string, menuItemId?: string, dishName?: string) => {
    setOpenItemMenuId(null);
    ordersGuardRef.current.beginMutation();
    stockGuardRef.current.beginMutation();

    setTickets((prev) =>
      prev
        .map((t) => ({
          ...t,
          items: t.items.filter((i) => i.id !== itemId),
        }))
        .filter((t) => t.items.length > 0)
    );
    if (menuItemId) {
      setStockItems((prev) =>
        prev.map((i) => (String(i.id) === String(menuItemId) ? { ...i, isAvailable: false } : i))
      );
    }

    let ended = false;
    const finishMutations = (cooldown = 500) => {
      if (ended) return;
      ended = true;
      ordersGuardRef.current.endMutation(cooldown);
      stockGuardRef.current.endMutation(cooldown);
    };

    try {
      const res = await fetch(`${apiUrl}/admin/kitchen/update-item`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, status: "out_of_stock", menuItemId, dishName }),
      });
      if (!res.ok) {
        throw new Error("Failed to mark out of stock");
      }
      const data = await res.json();
      setNotificationToast(
        data.message || `${dishName || "Dish"} marked Out of Stock. Waiter & Table alerted!`
      );
      setTimeout(() => setNotificationToast(null), 4000);
      finishMutations(0);
      fetchStockItems(true);
      fetchKitchenOrders(true);
    } catch (err) {
      console.error("Failed to mark out of stock", err);
      finishMutations(0);
      fetchStockItems(true);
      fetchKitchenOrders(true);
    } finally {
      finishMutations(500);
    }
  };

  const toggleStockItem = async (menuItemId: string, currentStatus: boolean) => {
    stockGuardRef.current.beginMutation();
    setStockItems((prev) =>
      prev.map((i) => (i.id === menuItemId ? { ...i, isAvailable: !currentStatus } : i))
    );
    try {
      const res = await fetch(`${apiUrl}/admin/kitchen/toggle-stock`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ menuItemId, isAvailable: !currentStatus }),
      });
      if (!res.ok) {
        throw new Error("Failed to toggle stock");
      }
      const data = await res.json();
      setNotificationToast(data.message);
      setTimeout(() => setNotificationToast(null), 3500);
    } catch (err) {
      console.error("Failed to toggle stock", err);
      setStockItems((prev) =>
        prev.map((i) => (i.id === menuItemId ? { ...i, isAvailable: currentStatus } : i))
      );
      setNotificationToast("Failed to update stock status. Reverted.");
      setTimeout(() => setNotificationToast(null), 3500);
    } finally {
      stockGuardRef.current.endMutation(500);
    }
  };

  const handleLogout = () => {
    localStorage.clear();
    router.push("/login");
  };

  const getTicketUrgency = (orderTime: string) => {
    const safeTimeString =
      orderTime.replace(" ", "T") + (orderTime.includes("Z") ? "" : "Z");
    const orderDate = new Date(safeTimeString);

    if (isNaN(orderDate.getTime())) {
      return {
        bg: "bg-[#faf9f6]",
        text: "text-stone-500",
        timerBadge: "bg-stone-100 text-stone-600 border-stone-200",
        label: "0:00",
        ring: "border-stone-200/80 shadow-2xs",
      };
    }

    const diffMs = Math.max(0, currentTime.getTime() - orderDate.getTime());
    const diffMins = Math.floor(diffMs / 60000);
    const diffSecs = Math.floor((diffMs % 60000) / 1000);
    const timeLabel = `${diffMins}:${diffSecs.toString().padStart(2, "0")}`;

    if (diffMins >= 20) {
      return {
        bg: "bg-rose-50",
        text: "text-rose-700",
        timerBadge: "bg-rose-100 text-rose-800 border-rose-300",
        label: timeLabel,
        ring: "border-rose-400 shadow-md shadow-rose-500/10",
      };
    }
    if (diffMins >= 10) {
      return {
        bg: "bg-amber-50",
        text: "text-amber-800",
        timerBadge: "bg-amber-100 text-amber-900 border-amber-300",
        label: timeLabel,
        ring: "border-amber-300 shadow-sm shadow-amber-500/5",
      };
    }

    return {
      bg: "bg-[#faf9f6]",
      text: "text-emerald-700",
      timerBadge: "bg-emerald-50 text-emerald-800 border-emerald-200",
      label: timeLabel,
      ring: "border-stone-200/80 shadow-2xs",
    };
  };

  // Derive combined ordered stations (DB categories + any active ticket category not in list)
  const orderedStations = Array.from(
    new Set([
      ...stations,
      ...tickets.flatMap((t) => t.items.map((i) => i.category).filter(Boolean)),
    ])
  );

  // Data Filtering
  const filteredTickets = tickets
    .map((ticket) => ({
      ...ticket,
      items:
        activeStation === "All"
          ? ticket.items
          : ticket.items.filter((i) => i.category === activeStation),
    }))
    .filter((ticket) => ticket.items.length > 0);

  const getStationItemCount = (stationName: string) =>
    tickets.reduce(
      (sum, ticket) =>
        sum +
        ticket.items.filter(
          (i) => stationName === "All" || i.category === stationName
        ).length,
      0
    );

  // Consolidated All-Day Prep
  const getAllDayTotals = () => {
    const totals: Record<
      string,
      {
        totalQuantity: number;
        destinations: string[];
        idsToUpdate: string[];
        status: string;
        chefs: string[];
      }
    > = {};

    filteredTickets.forEach((ticket) => {
      ticket.items.forEach((item) => {
        if (item.status === "pending" || item.status === "preparing") {
          const vName = item.variant_name || item.variantName;
          const displayKey = vName ? `${item.name} (${vName})` : item.name;

          if (!totals[displayKey]) {
            totals[displayKey] = {
              totalQuantity: 0,
              destinations: [],
              idsToUpdate: [],
              status: item.status,
              chefs: [],
            };
          }
          totals[displayKey].totalQuantity += item.quantity;
          totals[displayKey].destinations.push(
            ticket.tableNumber > 100
              ? `P${ticket.tableNumber - 100} (${item.quantity})`
              : `T${ticket.tableNumber} (${item.quantity})`
          );
          totals[displayKey].idsToUpdate.push(item.id);

          if (item.chefName && !totals[displayKey].chefs.includes(item.chefName)) {
            totals[displayKey].chefs.push(item.chefName);
          }

          if (item.status === "preparing") totals[displayKey].status = "preparing";
        }
      });
    });
    return totals;
  };

  const allDayData = getAllDayTotals();
  const totalAllDayQty = Object.values(allDayData).reduce(
    (sum, entry) => sum + entry.totalQuantity,
    0
  );
  const oosStockCount = stockItems.filter((i) => !i.isAvailable).length;

  const stockCategories = [
    "All",
    ...(stations.length > 1
      ? stations.filter((s) => s !== "All")
      : Array.from(new Set(stockItems.map((i) => i.category))).filter(Boolean)),
  ];

  if (loading) {
    return (
      <div className="min-h-screen bg-[#faf9f6] flex flex-col items-center justify-center text-stone-500 font-sans p-6">
        <ChefHat size={48} className="animate-bounce mb-3 text-orange-500" />
        <h2 className="text-lg font-black uppercase tracking-widest text-stone-900 text-center">
          Initializing Kitchen Display...
        </h2>
        <p className="text-xs text-stone-400 font-bold mt-1">
          Connecting to live station queue
        </p>
      </div>
    );
  }

  return (
    <StaffRouteGuard
      allowedRoles={["kitchen", "manager"]}
      portalName="Kitchen Display System (KDS)"
    >
      <div className="min-h-screen bg-[#faf9f6] text-stone-900 pb-28 font-sans selection:bg-orange-500/20">
        {/* Slim Sticky Top Header (Mobile-First 2-Row Layout) */}
        <header className="bg-white px-4 sm:px-6 py-3 sm:py-3.5 shadow-2xs border-b border-stone-200/80 sticky top-0 z-25">
          <div className="max-w-7xl mx-auto space-y-1.5">
            {/* Row 1: Brand + Active Ticket Pill + Sound & Logout */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-orange-50 border border-orange-200 text-orange-600 flex items-center justify-center shrink-0">
                  <ChefHat size={19} />
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <h1 className="text-lg sm:text-xl font-black text-stone-900 uppercase tracking-tight truncate">
                    Kitchen KDS
                  </h1>
                  <span className="bg-orange-100 text-orange-700 border border-orange-200 text-[10px] font-black px-2 py-0.5 rounded-full whitespace-nowrap shrink-0">
                    {filteredTickets.length} Active
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsMuted(!isMuted)}
                  className={`min-h-[38px] flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl font-bold text-[11px] sm:text-xs transition-all cursor-pointer border whitespace-nowrap ${
                    isMuted
                      ? "bg-stone-100 border-stone-200 text-stone-500 hover:bg-stone-200"
                      : "bg-emerald-50 border-emerald-200 text-emerald-700 shadow-2xs"
                  }`}
                  title={isMuted ? "Sound Off (Tap to enable alerts)" : "Sound On (Tap to mute)"}
                >
                  {isMuted ? (
                    <BellOff size={15} />
                  ) : (
                    <Bell size={15} className="animate-bounce text-emerald-600" />
                  )}
                  <span>{isMuted ? "Sound Off" : "Sound On"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center bg-stone-50 border border-stone-200/80 rounded-xl text-stone-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
                  title="Sign out"
                >
                  <LogOut size={15} />
                </button>
              </div>
            </div>

            {/* Row 2: Live Clock + Compact Chef Pill */}
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold text-stone-400 whitespace-nowrap">
                Clock:{" "}
                <span suppressHydrationWarning className="text-stone-700 font-black">
                  {currentTime.toLocaleTimeString()}
                </span>
              </p>

              {currentChef?.name && (
                <span className="text-[10px] font-bold text-stone-700 bg-stone-100 px-2.5 py-0.5 rounded-full border border-stone-200/70 whitespace-nowrap truncate max-w-[180px] sm:max-w-none">
                  {currentChef.name.split(" ")[0]} • {currentChef.employeeId}
                </span>
              )}
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="p-3.5 sm:p-6 max-w-7xl mx-auto w-full space-y-4">
          {/* Full-Width Station Filter Dropdown Bar (Zero Horizontal Overflow) */}
          <div className="relative z-20 max-w-xl mx-auto xl:mx-0" ref={stationDropdownRef}>
            <button
              type="button"
              onClick={() => setIsStationOpen(!isStationOpen)}
              className={`w-full flex items-center justify-between px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl border transition-all cursor-pointer select-none min-h-[46px] ${
                activeStation !== "All"
                  ? "bg-orange-50/90 border-orange-300 text-orange-950 shadow-xs shadow-orange-500/10"
                  : "bg-white border-stone-200/90 text-stone-800 shadow-2xs hover:border-stone-300"
              }`}
              aria-expanded={isStationOpen}
              aria-label="Filter kitchen queue by station"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                    activeStation !== "All"
                      ? "bg-orange-500 text-white shadow-xs"
                      : "bg-stone-100 text-stone-500"
                  }`}
                >
                  <LayoutGrid size={15} />
                </div>

                <div className="flex items-center gap-1.5 min-w-0 truncate text-left">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 shrink-0">
                    Station:
                  </span>
                  <span className="text-sm font-black text-stone-900 truncate">
                    {activeStation === "All" ? "All Stations" : activeStation}
                  </span>
                  <span className="text-xs font-bold text-stone-400 shrink-0">
                    ({getStationItemCount(activeStation)})
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0 pl-2">
                {activeStation !== "All" && (
                  <span
                    role="button"
                    tabIndex={0}
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveStation("All");
                    }}
                    className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-orange-200/70 hover:bg-orange-200 text-orange-900 transition flex items-center gap-1 cursor-pointer"
                    title="Reset to All Stations"
                  >
                    <span>Reset</span>
                    <X size={12} />
                  </span>
                )}
                <div className="w-6 h-6 flex items-center justify-center text-stone-400">
                  <ChevronDown
                    size={18}
                    className={`transition-transform duration-200 ${
                      isStationOpen ? "rotate-180 text-orange-600" : ""
                    }`}
                  />
                </div>
              </div>
            </button>

            {/* Custom Station Dropdown Panel */}
            {isStationOpen && (
              <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl border border-stone-200 shadow-xl shadow-stone-900/15 z-30 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                <div className="p-2.5 border-b border-stone-100 bg-stone-50/60 flex items-center justify-between text-xs font-bold text-stone-500 px-3.5">
                  <span>Select Kitchen Station</span>
                  <span className="text-[11px] text-stone-400 font-medium">
                    {Math.max(0, orderedStations.length - 1)} stations
                  </span>
                </div>

                <div className="max-h-72 overflow-y-auto p-1.5 divide-y divide-stone-50">
                  {orderedStations.map((station) => {
                    const isSelected = activeStation === station;
                    const count = getStationItemCount(station);
                    return (
                      <button
                        key={station}
                        type="button"
                        onClick={() => {
                          setActiveStation(station);
                          setIsStationOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? "bg-orange-50 text-orange-950 font-black"
                            : "text-stone-700 hover:bg-stone-50 hover:text-stone-950"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-4 h-4 rounded-md flex items-center justify-center shrink-0 ${
                              isSelected
                                ? "bg-orange-500 text-white"
                                : "border border-stone-200 bg-white"
                            }`}
                          >
                            {isSelected && <Check size={11} strokeWidth={3} />}
                          </div>
                          <span className="truncate">
                            {station === "All" ? "All Stations" : station}
                          </span>
                        </div>

                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ml-2 ${
                            isSelected
                              ? "bg-orange-200/70 text-orange-900"
                              : count > 0
                              ? "bg-amber-50 text-amber-800 border border-amber-200/70"
                              : "bg-stone-100 text-stone-400"
                          }`}
                        >
                          {count} {count === 1 ? "item" : "items"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* VIEW 1: TICKETS */}
          {viewMode === "tickets" && (
            <div className="flex flex-wrap items-start gap-4">
              {filteredTickets.length === 0 ? (
                <div className="w-full py-24 flex flex-col items-center justify-center text-stone-400">
                  <div className="w-16 h-16 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-3xl flex items-center justify-center mb-4 shadow-2xs">
                    <CheckCircle size={32} />
                  </div>
                  <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-stone-900">
                    All Orders Dispatched
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    Ready for incoming table orders
                  </p>
                </div>
              ) : (
                filteredTickets.map((ticket) => {
                  const urgency = getTicketUrgency(ticket.orderTime);
                  const isParcel = ticket.tableNumber > 100;

                  return (
                    <div
                      key={ticket.serveId}
                      className={`bg-white rounded-3xl shadow-sm flex flex-col w-full md:w-[calc(50%-8px)] lg:w-[calc(33.333%-11px)] border-2 ${urgency.ring} overflow-visible transition-all`}
                    >
                      {/* Ticket Header */}
                      <div
                        className={`${urgency.bg} p-4 flex justify-between items-center gap-2 border-b border-stone-200/80 rounded-t-[22px]`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-base shadow-2xs shrink-0 ${
                              isParcel ? "bg-purple-600" : "bg-orange-600"
                            }`}
                          >
                            {isParcel ? <ShoppingBag size={18} /> : ticket.tableNumber}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h2 className="text-base font-black text-stone-900 leading-tight whitespace-nowrap">
                                {isParcel
                                  ? `Parcel #${ticket.tableNumber - 100}`
                                  : `Table #${ticket.tableNumber}`}
                              </h2>
                              {ticket.tabName && (
                                <span className="text-[10px] font-black uppercase text-purple-700 bg-purple-50 border border-purple-200 px-2 py-0.5 rounded-md truncate max-w-[120px]">
                                  {ticket.tabName}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                              <span className="text-[10px] font-bold text-stone-400 uppercase tracking-widest whitespace-nowrap">
                                Round #{ticket.serveNumber}
                              </span>
                              {ticket.waiterName && (
                                <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 whitespace-nowrap">
                                  Waiter: {ticket.waiterName.split(" ")[0]}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div
                          className={`flex items-center gap-1.5 ${urgency.timerBadge} px-2.5 py-1 rounded-xl border font-black shrink-0 whitespace-nowrap`}
                        >
                          <Clock size={13} className={urgency.text} />
                          <span className={`text-xs font-black tracking-wider ${urgency.text}`}>
                            {urgency.label}
                          </span>
                        </div>
                      </div>

                      {/* Items List — Expands naturally on mobile (no inner scroll trap), scrollable only on md+ */}
                      <div className="p-3 sm:p-3.5 space-y-2.5 md:max-h-[65vh] md:overflow-y-auto">
                        {ticket.items.map((item) => {
                          const isMenuOpen = openItemMenuId === item.id;
                          const canMutate =
                            item.status === "pending" || item.status === "preparing";

                          return (
                            <div
                              key={item.id}
                              className={`w-full p-3 sm:p-3.5 rounded-2xl border transition-all ${
                                item.status === "pending"
                                  ? "bg-[#faf9f6] border-stone-200/80"
                                  : item.status === "preparing"
                                  ? "bg-amber-50/80 border-2 border-amber-400 shadow-xs"
                                  : "bg-emerald-50/40 border border-emerald-200 opacity-70"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2.5">
                                {/* Left: Quantity + Dish Info + Badges + Notes */}
                                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                  <span
                                    className={`w-8 h-8 rounded-xl bg-white border border-stone-200/80 flex items-center justify-center text-sm font-black shrink-0 shadow-2xs ${
                                      item.status === "pending"
                                        ? "text-stone-900"
                                        : item.status === "preparing"
                                        ? "text-amber-700"
                                        : "text-emerald-700"
                                    }`}
                                  >
                                    {item.quantity}×
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <h3
                                        className={`text-sm font-black leading-snug ${
                                          item.status === "ready"
                                            ? "line-through text-stone-400"
                                            : "text-stone-900"
                                        }`}
                                      >
                                        {item.name}
                                      </h3>
                                      {(item.variant_name || item.variantName) && (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-orange-100 text-orange-800 border border-orange-300 shadow-2xs">
                                          {item.variant_name || item.variantName}
                                        </span>
                                      )}
                                      {item.is_parcel && (
                                        <span className="inline-flex items-center gap-1 bg-purple-600 text-white text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-xs">
                                          <ShoppingBag size={10} /> PARCEL
                                        </span>
                                      )}
                                    </div>

                                    {item.chefName && (
                                      <div className="mt-1 flex items-center gap-1">
                                        <span className="text-[10px] font-bold text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-md border border-amber-200 inline-flex items-center gap-1 whitespace-nowrap">
                                          <ChefHat size={11} /> {item.chefName.split(" ")[0]}
                                        </span>
                                      </div>
                                    )}

                                    {item.notes && (
                                      <div className="mt-1.5 inline-flex items-center gap-1.5 bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wide">
                                        <AlertTriangle size={12} className="shrink-0" />
                                        <span>{item.notes}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Right: Explicit Action Button + Overflow ⋮ Menu */}
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {item.status === "pending" && (
                                    <button
                                      type="button"
                                      onClick={() => advanceStatus(item.id, item.status)}
                                      className="min-h-[44px] px-3.5 rounded-xl bg-stone-900 hover:bg-orange-600 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-xs active:scale-95 transition cursor-pointer whitespace-nowrap"
                                    >
                                      <Flame size={14} />
                                      <span>Start</span>
                                    </button>
                                  )}

                                  {item.status === "preparing" && (
                                    <button
                                      type="button"
                                      onClick={() => advanceStatus(item.id, item.status)}
                                      className="min-h-[44px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-sm shadow-emerald-600/20 active:scale-95 transition cursor-pointer whitespace-nowrap"
                                    >
                                      <CheckCircle size={14} />
                                      <span>Ready</span>
                                    </button>
                                  )}

                                  {item.status === "ready" && (
                                    <span className="min-h-[38px] px-3 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-black uppercase tracking-wider inline-flex items-center gap-1 whitespace-nowrap">
                                      <Check size={13} strokeWidth={3} />
                                      <span>Plated</span>
                                    </span>
                                  )}

                                  {canMutate && (
                                    <div className="relative" data-kds-item-menu>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setOpenItemMenuId(isMenuOpen ? null : item.id);
                                        }}
                                        className="min-h-[44px] min-w-[38px] flex items-center justify-center rounded-xl bg-white border border-stone-200 text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition cursor-pointer"
                                        aria-label="More dish actions"
                                      >
                                        <MoreVertical size={16} />
                                      </button>

                                      {isMenuOpen && (
                                        <div className="absolute right-0 mt-1.5 w-48 bg-white rounded-2xl border border-stone-200 shadow-xl z-40 p-1.5 animate-in fade-in zoom-in-95 duration-150">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              markOutOfStock(item.id, item.menuItemId, item.name)
                                            }
                                            className="w-full min-h-[42px] px-3 py-2 rounded-xl text-left text-xs font-black text-rose-700 bg-rose-50/70 hover:bg-rose-100 flex items-center gap-2 transition cursor-pointer"
                                          >
                                            <AlertTriangle size={14} className="text-rose-600 shrink-0" />
                                            <span>Mark Out of Stock (86)</span>
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* VIEW 2: ALL-DAY CONSOLIDATED SUMMARY */}
          {viewMode === "allday" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Object.keys(allDayData).length === 0 ? (
                <div className="col-span-full py-24 flex flex-col items-center justify-center text-stone-400">
                  <div className="w-16 h-16 bg-emerald-50 text-emerald-600 border border-emerald-200 rounded-3xl flex items-center justify-center mb-4 shadow-2xs">
                    <CheckCircle size={32} />
                  </div>
                  <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight text-stone-900">
                    All Prep Queues Cleared
                  </h2>
                  <p className="text-xs text-stone-500 mt-1">
                    No pending orders awaiting preparation
                  </p>
                </div>
              ) : (
                Object.entries(allDayData).map(([dishName, data]) => (
                  <div
                    key={dishName}
                    className={`p-5 rounded-3xl border-2 transition-all flex flex-col justify-between shadow-2xs ${
                      data.status === "pending"
                        ? "bg-white border-stone-200/80"
                        : "bg-amber-50/70 border-amber-400 shadow-md shadow-amber-500/10"
                    }`}
                  >
                    <div>
                      <div className="flex justify-between items-start mb-2.5">
                        <span
                          className={`text-4xl sm:text-5xl font-black tracking-tight ${
                            data.status === "preparing" ? "text-amber-700" : "text-stone-900"
                          }`}
                        >
                          {data.totalQuantity}×
                        </span>
                        {data.status === "preparing" ? (
                          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-black uppercase inline-flex items-center gap-1">
                            <Flame size={12} className="animate-pulse" /> Preparing
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-stone-100 text-stone-600 border border-stone-200 text-[10px] font-black uppercase">
                            Queued
                          </span>
                        )}
                      </div>

                      <h3 className="text-base sm:text-lg font-black text-stone-900 leading-tight uppercase">
                        {dishName}
                      </h3>

                      {data.chefs.length > 0 && (
                        <p className="text-xs font-bold text-amber-800 mt-1.5 flex items-center gap-1">
                          <ChefHat size={13} /> Cooking: {data.chefs.join(", ")}
                        </p>
                      )}

                      <div className="mt-3.5 pt-3 border-t border-stone-200/80">
                        <p className="text-[10px] font-black text-stone-400 uppercase tracking-widest mb-1.5">
                          Orders for:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {data.destinations.map((dest, i) => (
                            <span
                              key={i}
                              className="bg-stone-100 text-stone-700 border border-stone-200/60 text-[11px] font-bold px-2 py-0.5 rounded-lg"
                            >
                              {dest}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => advanceBulkStatus(data.idsToUpdate, data.status)}
                      className={`mt-4 w-full min-h-[44px] rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 active:scale-95 transition cursor-pointer shadow-xs ${
                        data.status === "preparing"
                          ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                          : "bg-stone-900 hover:bg-orange-600 text-white"
                      }`}
                    >
                      {data.status === "preparing" ? (
                        <>
                          <CheckCircle size={15} />
                          <span>Mark All Ready</span>
                        </>
                      ) : (
                        <>
                          <Flame size={15} />
                          <span>Start All</span>
                        </>
                      )}
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </main>

        {/* Fixed Thumb-Friendly Bottom Navigation Bar */}
        <nav className="fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-stone-200/80 px-4 py-2 shadow-lg z-30">
          <div className="flex justify-around max-w-md mx-auto">
            <button
              type="button"
              onClick={() => setViewMode("tickets")}
              className={`relative flex flex-col items-center py-1.5 px-5 rounded-xl transition cursor-pointer ${
                viewMode === "tickets"
                  ? "text-orange-600"
                  : "text-stone-400 hover:text-stone-700"
              }`}
            >
              {filteredTickets.length > 0 && (
                <span className="absolute top-0.5 right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-600 text-white text-[10px] font-black flex items-center justify-center">
                  {filteredTickets.length}
                </span>
              )}
              <Grip size={20} strokeWidth={2.5} />
              <span className="text-[10px] font-black mt-1 uppercase tracking-wider">
                Tickets
              </span>
            </button>

            <button
              type="button"
              onClick={() => setViewMode("allday")}
              className={`relative flex flex-col items-center py-1.5 px-5 rounded-xl transition cursor-pointer ${
                viewMode === "allday"
                  ? "text-orange-600"
                  : "text-stone-400 hover:text-stone-700"
              }`}
            >
              {totalAllDayQty > 0 && (
                <span className="absolute top-0.5 right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center">
                  {totalAllDayQty}
                </span>
              )}
              <List size={20} strokeWidth={2.5} />
              <span className="text-[10px] font-black mt-1 uppercase tracking-wider">
                All-Day
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsStockModalOpen(true);
                fetchStockItems();
              }}
              className={`relative flex flex-col items-center py-1.5 px-5 rounded-xl transition cursor-pointer ${
                isStockModalOpen
                  ? "text-rose-600"
                  : "text-stone-500 hover:text-rose-600"
              }`}
            >
              {oosStockCount > 0 && (
                <span className="absolute top-0.5 right-2.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center">
                  {oosStockCount}
                </span>
              )}
              <AlertTriangle size={20} strokeWidth={2.5} />
              <span className="text-[10px] font-black mt-1 uppercase tracking-wider">
                86 Stock
              </span>
            </button>
          </div>
        </nav>

        {/* Toast Notification */}
        {notificationToast && (
          <div className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-6 sm:w-auto z-50 bg-stone-900 text-white px-4 py-3 rounded-2xl shadow-2xl flex items-center gap-2 font-bold text-xs animate-in slide-in-from-bottom-5">
            <AlertCircle size={16} className="text-orange-400 shrink-0" />
            <span>{notificationToast}</span>
          </div>
        )}

        {/* Mobile-Friendly 86 Stock Control Sheet */}
        {isStockModalOpen && (
          <div
            className="fixed inset-0 bg-stone-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4 animate-in fade-in duration-200"
            onClick={() => setIsStockModalOpen(false)}
          >
            <div
              className="bg-white border-t sm:border border-stone-200 rounded-t-3xl sm:rounded-3xl w-full h-[92dvh] sm:h-auto sm:max-h-[88vh] sm:max-w-2xl flex flex-col shadow-2xl overflow-hidden animate-in slide-in-from-bottom-8 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Mobile Drag Handle */}
              <div className="w-12 h-1.5 rounded-full bg-stone-300 mx-auto mt-3 mb-1 shrink-0 sm:hidden" />

              {/* Modal Header */}
              <div className="px-5 py-4 border-b border-stone-100 flex justify-between items-center bg-[#faf9f6] shrink-0">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-stone-900 flex items-center gap-2">
                    <AlertTriangle size={18} className="text-rose-600 shrink-0" />
                    <span>Kitchen 86 / Stock Control</span>
                  </h3>
                  <p className="text-[11px] font-bold text-stone-400 mt-0.5">
                    Toggle dishes Out of Stock instantly across Customer &amp; Waiter apps
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsStockModalOpen(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-stone-100 hover:bg-stone-200 text-stone-500 hover:text-stone-800 transition cursor-pointer shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Search and Filters */}
              <div className="p-4 border-b border-stone-100 bg-white space-y-2.5 shrink-0">
                <div className="relative w-full">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
                  />
                  <input
                    type="text"
                    placeholder="Search dishes..."
                    value={stockSearch}
                    onChange={(e) => setStockSearch(e.target.value)}
                    className="w-full pl-10 pr-10 py-2.5 bg-stone-50 border border-stone-200 rounded-2xl text-xs font-bold text-stone-900 placeholder:text-stone-400 outline-none focus:bg-white focus:border-rose-500 transition min-h-[42px]"
                  />
                  {stockSearch.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStockSearch("")}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-stone-400 hover:text-stone-800 cursor-pointer"
                      aria-label="Clear stock search"
                    >
                      <X size={15} />
                    </button>
                  )}
                </div>

                <div className="relative">
                  <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5 pr-8">
                    {stockCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setStockCategoryFilter(cat)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-black whitespace-nowrap cursor-pointer transition shrink-0 ${
                          stockCategoryFilter === cat
                            ? "bg-rose-600 text-white shadow-xs"
                            : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-white to-transparent" />
                </div>
              </div>

              {/* Scrollable Item List */}
              <div className="p-4 overflow-y-auto divide-y divide-stone-100 flex-1">
                {stockItems
                  .filter((item) => {
                    const matchesSearch = item.name
                      .toLowerCase()
                      .includes(stockSearch.toLowerCase());
                    const matchesCat =
                      stockCategoryFilter === "All" || item.category === stockCategoryFilter;
                    return matchesSearch && matchesCat;
                  })
                  .map((item) => (
                    <div
                      key={item.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-black text-stone-900 truncate">
                          {item.name}
                        </h4>
                        <p className="text-[11px] text-stone-400 font-bold mt-0.5">
                          {item.category} • ₹{item.price}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleStockItem(item.id, item.isAvailable)}
                        className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition active:scale-95 cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap ${
                          item.isAvailable
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 shadow-2xs"
                            : "bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 shadow-2xs"
                        }`}
                      >
                        {item.isAvailable ? (
                          <>
                            <Check size={14} />
                            <span>In Stock</span>
                          </>
                        ) : (
                          <>
                            <X size={14} />
                            <span>Out of Stock</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))}
              </div>

              {/* Modal Footer */}
              <div className="p-4 bg-[#faf9f6] border-t border-stone-100 text-center shrink-0">
                <button
                  type="button"
                  onClick={() => setIsStockModalOpen(false)}
                  className="w-full min-h-[44px] bg-stone-900 hover:bg-black text-white py-3 rounded-2xl text-xs font-black uppercase tracking-wider transition shadow-sm cursor-pointer active:scale-98"
                >
                  Close Stock Control
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </StaffRouteGuard>
  );
}
