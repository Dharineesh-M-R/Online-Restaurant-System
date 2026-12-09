"use client";

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  LayoutGrid,
  Users,
  Plus,
  QrCode,
  Download,
  Copy,
  Edit2,
  Trash2,
  CheckCircle2,
  Clock,
  ShoppingBag,
  ExternalLink,
  X,
  Palette,
  AlertTriangle,
  RefreshCw,
  Search,
  Check,
  UtensilsCrossed,
} from "lucide-react";
import { getApiUrl } from "@/lib/utils";
import {
  isDemoMode,
  getDemoHeaders,
  notifyDemoReadOnly,
  handleDemoReadOnlyResponse,
} from "@/lib/staffAuth";
import { PollGuard } from "@/lib/pollGuard";

interface DiningZone {
  id: string;
  name: string;
  color: string;
  tableCount?: number;
  totalSeats?: number;
  occupiedTables?: number;
}

interface TableRecord {
  id: string;
  table_number: number;
  qr_code: string;
  status: "available" | "occupied";
  zone_id: string | null;
  capacity: number;
  table_type: "dine_in" | "parcel";
  is_active: boolean;
  created_at: string;
  dining_zones?: { id: string; name: string; color: string } | null;
}

const PRESET_COLORS = [
  "#f97316", // Saffron / Orange
  "#10b981", // Emerald
  "#3b82f6", // Blue
  "#8b5cf6", // Purple
  "#ec4899", // Pink
  "#f43f5e", // Rose
  "#eab308", // Yellow / Amber
  "#14b8a6", // Teal
  "#6366f1", // Indigo
  "#64748b", // Slate
];

export default function TableManager() {
  const [activeTab, setActiveTab] = useState<"dine_in" | "parcel">("dine_in");
  const [zones, setZones] = useState<DiningZone[]>([]);
  const [unassignedZone, setUnassignedZone] = useState<DiningZone | null>(null);
  const [tables, setTables] = useState<TableRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [selectedZoneFilter, setSelectedZoneFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modals
  const [showZoneModal, setShowZoneModal] = useState(false);
  const [showAddTableModal, setShowAddTableModal] = useState(false);
  const [editingTable, setEditingTable] = useState<TableRecord | null>(null);
  const [qrModalTable, setQrModalTable] = useState<TableRecord | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Form states: New Zone
  const [newZoneName, setNewZoneName] = useState("");
  const [newZoneColor, setNewZoneColor] = useState("#f97316");
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [editZoneName, setEditZoneName] = useState("");
  const [editZoneColor, setEditZoneColor] = useState("#f97316");

  // Form states: Add Table
  const [newTableNum, setNewTableNum] = useState("");
  const [newTableZoneId, setNewTableZoneId] = useState("");
  const [newTableCapacity, setNewTableCapacity] = useState(4);
  const [isSubmittingTable, setIsSubmittingTable] = useState(false);

  // Form states: Edit Table
  const [editTableZoneId, setEditTableZoneId] = useState("");
  const [editTableCapacity, setEditTableCapacity] = useState(4);
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // Batch token creation loading
  const [isAddingTokens, setIsAddingTokens] = useState(false);

  const apiUrl = getApiUrl();
  const tableGuardRef = useRef(new PollGuard());

  // 1. Fetch Zones & Tables
  const fetchData = useCallback(async (force = false) => {
    const token = tableGuardRef.current.beginPoll(force);
    if (token === null) return;
    try {
      const [zonesRes, tablesRes] = await Promise.all([
        fetch(`${apiUrl}/management/floor/zones`, { cache: "no-store" }),
        fetch(`${apiUrl}/management/floor/tables`, { cache: "no-store" }),
      ]);

      const zData = zonesRes.ok ? await zonesRes.json() : null;
      const tData = tablesRes.ok ? await tablesRes.json() : null;
      if (!tableGuardRef.current.shouldApply(token, force)) return;

      if (zData) {
        setZones(zData.zones || []);
        if (zData.unassigned) setUnassignedZone(zData.unassigned);
      }

      if (tData) {
        setTables(tData.tables || []);
      }
    } catch (err) {
      console.error("Error fetching floor data:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    fetchData(true);
  }, [fetchData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchData(true);
  };

  // 2. Filtered Lists
  const dineInTables = useMemo(() => {
    return tables
      .filter((t) => t.table_type === "dine_in")
      .filter((t) => {
        if (selectedZoneFilter === "all") return true;
        if (selectedZoneFilter === "unassigned") return !t.zone_id;
        return t.zone_id === selectedZoneFilter;
      })
      .filter((t) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          t.table_number.toString().includes(q) ||
          (t.dining_zones?.name || "unassigned").toLowerCase().includes(q)
        );
      });
  }, [tables, selectedZoneFilter, searchQuery]);

  const parcelTokens = useMemo(() => {
    return tables
      .filter((t) => t.table_type === "parcel")
      .filter((t) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          t.table_number.toString().includes(q) ||
          `token ${t.table_number - 100}`.includes(q)
        );
      });
  }, [tables, searchQuery]);

  // KPIs
  const dineInKPIs = useMemo(() => {
    const allDineIn = tables.filter((t) => t.table_type === "dine_in");
    const active = allDineIn.filter((t) => t.is_active);
    const occupied = active.filter((t) => t.status === "occupied");
    const totalCapacity = active.reduce((acc, t) => acc + (t.capacity || 4), 0);

    return {
      total: allDineIn.length,
      active: active.length,
      occupied: occupied.length,
      totalCapacity,
    };
  }, [tables]);

  const parcelKPIs = useMemo(() => {
    const allParcel = tables.filter((t) => t.table_type === "parcel");
    const active = allParcel.filter((t) => t.is_active);
    const occupied = active.filter((t) => t.status === "occupied");

    return {
      total: allParcel.length,
      active: active.length,
      occupied: occupied.length,
    };
  }, [tables]);

  // 3. Zone Operations
  const handleCreateZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    if (!newZoneName.trim()) return;

    try {
      const res = await fetch(`${apiUrl}/management/floor/zones`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({ name: newZoneName.trim(), color: newZoneColor }),
      });

      if (await handleDemoReadOnlyResponse(res)) return;

      if (res.ok) {
        setNewZoneName("");
        setNewZoneColor("#f97316");
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to create zone");
      }
    } catch {
      alert("Network error creating zone");
    }
  };

  const handleUpdateZone = async (id: string) => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    if (!editZoneName.trim()) return;

    try {
      const res = await fetch(`${apiUrl}/management/floor/zones/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({ name: editZoneName.trim(), color: editZoneColor }),
      });

      if (await handleDemoReadOnlyResponse(res)) return;

      if (res.ok) {
        setEditingZoneId(null);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to update zone");
      }
    } catch {
      alert("Network error updating zone");
    }
  };

  const handleDeleteZone = async (id: string, name: string) => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    if (!confirm(`Are you sure you want to delete zone "${name}"? Any tables in this zone will become "Unassigned".`)) {
      return;
    }

    try {
      const res = await fetch(`${apiUrl}/management/floor/zones/${id}`, {
        method: "DELETE",
        headers: { ...getDemoHeaders() },
      });

      if (await handleDemoReadOnlyResponse(res)) return;

      if (res.ok) {
        if (selectedZoneFilter === id) setSelectedZoneFilter("all");
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to delete zone");
      }
    } catch {
      alert("Network error deleting zone");
    }
  };

  // 4. Table Operations
  const handleAddTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    const tableNum = parseInt(newTableNum, 10);
    if (!tableNum || tableNum <= 0) {
      alert("Please enter a valid table number (1-100)");
      return;
    }

    setIsSubmittingTable(true);
    try {
      const res = await fetch(`${apiUrl}/management/floor/tables`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({
          table_type: "dine_in",
          table_number: tableNum,
          zone_id: newTableZoneId || null,
          capacity: newTableCapacity,
        }),
      });

      if (res.ok) {
        setNewTableNum("");
        setNewTableZoneId("");
        setNewTableCapacity(4);
        setShowAddTableModal(false);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to add table");
      }
    } catch {
      alert("Network error adding table");
    } finally {
      setIsSubmittingTable(false);
    }
  };

  const handleBatchParcelTokens = async (count: number) => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    setIsAddingTokens(true);
    try {
      const res = await fetch(`${apiUrl}/management/floor/tables`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({
          table_type: "parcel",
          batchCount: count,
        }),
      });

      if (res.ok) {
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to generate parcel tokens");
      }
    } catch {
      alert("Network error generating tokens");
    } finally {
      setIsAddingTokens(false);
    }
  };

  const handleToggleTableActive = async (table: TableRecord) => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    const nextActive = !table.is_active;
    tableGuardRef.current.beginMutation();
    setTables((prev) =>
      prev.map((t) => (t.id === table.id ? { ...t, is_active: nextActive } : t))
    );
    try {
      const res = await fetch(`${apiUrl}/management/floor/tables/${table.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({ is_active: nextActive }),
      });

      const isDemoBlocked = await handleDemoReadOnlyResponse(res);
      if (!res.ok) {
        setTables((prev) =>
          prev.map((t) => (t.id === table.id ? { ...t, is_active: table.is_active } : t))
        );
        if (!isDemoBlocked) alert("Failed to toggle table status");
      }
    } catch {
      setTables((prev) =>
        prev.map((t) => (t.id === table.id ? { ...t, is_active: table.is_active } : t))
      );
      alert("Network error toggling table status");
    } finally {
      tableGuardRef.current.endMutation(400);
    }
  };

  const openEditTableModal = (table: TableRecord) => {
    setEditingTable(table);
    setEditTableZoneId(table.zone_id || "");
    setEditTableCapacity(table.capacity || 4);
  };

  const handleSaveTableEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTable) return;
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }

    setIsSubmittingEdit(true);
    try {
      const res = await fetch(`${apiUrl}/management/floor/tables/${editingTable.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({
          zone_id: editTableZoneId || null,
          capacity: editTableCapacity,
        }),
      });

      if (await handleDemoReadOnlyResponse(res)) return;

      if (res.ok) {
        setEditingTable(null);
        await fetchData();
      } else {
        const err = await res.json();
        alert(err.error || "Failed to update table details");
      }
    } catch {
      alert("Network error updating table");
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleDeleteTable = async (table: TableRecord) => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    const isParcel = table.table_type === "parcel";
    const label = isParcel ? `Parcel Token #${table.table_number - 100}` : `Table #${table.table_number}`;

    if (!confirm(`Are you sure you want to delete ${label}?`)) return;

    try {
      const res = await fetch(`${apiUrl}/management/floor/tables/${table.id}`, {
        method: "DELETE",
        headers: { ...getDemoHeaders() },
      });

      if (await handleDemoReadOnlyResponse(res)) return;

      if (res.ok) {
        await fetchData();
      } else {
        const err = await res.json();
        if (err.canDeactivate) {
          if (confirm(`${err.error}\n\nWould you like to disable (deactivate) this table instead?`)) {
            await handleToggleTableActive({ ...table, is_active: true });
            await fetchData();
          }
        } else {
          alert(err.error || "Failed to delete table");
        }
      }
    } catch {
      alert("Network error deleting table");
    }
  };

  // 5. QR Code Modal & Download
  const currentOrigin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  const getTargetQrUrl = (table: TableRecord) => {
    return `${currentOrigin}/customer/menu?table=${table.table_number}`;
  };

  const getQrImageUrl = (table: TableRecord) => {
    const targetUrl = getTargetQrUrl(table);
    return `https://api.qrserver.com/v1/create-qr-code/?size=350x350&margin=12&data=${encodeURIComponent(targetUrl)}`;
  };

  const handleCopyLink = (url: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const handleDownloadQr = async (table: TableRecord) => {
    const isParcel = table.table_type === "parcel";
    const qrUrl = getQrImageUrl(table);
    const filename = isParcel
      ? `parcel-token-${table.table_number - 100}-qr.png`
      : `table-${table.table_number}-qr.png`;

    try {
      const response = await fetch(qrUrl);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(qrUrl, "_blank");
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex flex-col items-center justify-center gap-3">
        <div className="w-8 h-8 border-3 border-orange-500 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-stone-400 uppercase tracking-widest">
          Loading Tables & Zones...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6 max-w-7xl mx-auto">
      
      {/* Top Header & Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-3 sm:pb-4 border-b border-stone-200/80">
        <div>
          <h2 className="text-lg sm:text-2xl font-black text-stone-900 tracking-tight flex items-center gap-2">
            <LayoutGrid className="text-orange-600 shrink-0" size={20} />
            <span>Tables & Zones</span>
          </h2>
          <p className="hidden sm:block text-xs text-stone-500 font-medium mt-0.5">
            Configure dining floor sections, seating capacity, scannable tabletop QR codes, and takeaway parcel tokens.
          </p>
        </div>

        {/* Tab Switcher & Refresh */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="flex flex-1 sm:flex-initial p-1 bg-stone-100 rounded-2xl border border-stone-200">
            <button
              onClick={() => setActiveTab("dine_in")}
              className={`flex-1 sm:flex-initial px-3 sm:px-4 py-2 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === "dine_in"
                  ? "bg-white text-stone-900 shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <UtensilsCrossed size={14} />
              <span>Dine-In</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-stone-100 text-stone-600 font-bold">
                {tables.filter((t) => t.table_type === "dine_in").length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab("parcel")}
              className={`flex-1 sm:flex-initial px-3 sm:px-4 py-2 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === "parcel"
                  ? "bg-purple-600 text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <ShoppingBag size={14} />
              <span>Parcels</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-purple-100 text-purple-700 font-bold">
                {tables.filter((t) => t.table_type === "parcel").length}
              </span>
            </button>
          </div>

          <button
            onClick={handleRefresh}
            disabled={refreshing}
            className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-stone-600 transition shadow-2xs cursor-pointer"
            title="Refresh floor status"
          >
            <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: DINE-IN TABLES & ZONES */}
      {/* ========================================================================= */}
      {activeTab === "dine_in" && (
        <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
          
          {/* Top KPI Cards Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
            <div className="bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-widest text-stone-400 truncate">
                  Active Tables
                </p>
                <h3 className="text-xl sm:text-2xl font-black text-stone-900 mt-0.5">
                  {dineInKPIs.active}{" "}
                  <span className="text-[11px] font-bold text-stone-400 font-normal">
                    / {dineInKPIs.total}
                  </span>
                </h3>
              </div>
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                <UtensilsCrossed size={18} className="sm:hidden" />
                <UtensilsCrossed size={22} className="hidden sm:block" />
              </div>
            </div>

            <div className="bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-widest text-stone-400 truncate">
                  Occupied Now
                </p>
                <h3 className="text-xl sm:text-2xl font-black text-amber-600 mt-0.5">
                  {dineInKPIs.occupied}{" "}
                  <span className="hidden sm:inline text-xs font-bold text-stone-400 font-normal">
                    seated dining
                  </span>
                </h3>
              </div>
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                <Clock size={18} className="sm:hidden" />
                <Clock size={22} className="hidden sm:block" />
              </div>
            </div>

            <div className="col-span-2 sm:col-span-1 bg-white p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-stone-400">
                  Total Seating Capacity
                </p>
                <h3 className="text-xl sm:text-2xl font-black text-emerald-600 mt-0.5">
                  {dineInKPIs.totalCapacity}{" "}
                  <span className="text-xs font-bold text-stone-400 font-normal">
                    guest seats
                  </span>
                </h3>
              </div>
              <div className="w-9 h-9 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Users size={18} className="sm:hidden" />
                <Users size={22} className="hidden sm:block" />
              </div>
            </div>
          </div>

          {/* Zone Filter Strip & Action Buttons */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 bg-white p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-2xs">
            
            {/* Zone Filter Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
              <button
                onClick={() => setSelectedZoneFilter("all")}
                className={`px-3 py-1.5 rounded-xl text-xs font-black transition whitespace-nowrap cursor-pointer ${
                  selectedZoneFilter === "all"
                    ? "bg-stone-900 text-white shadow-xs"
                    : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                }`}
              >
                All Zones ({dineInKPIs.total})
              </button>

              {zones.map((zone) => {
                const isSelected = selectedZoneFilter === zone.id;
                return (
                  <button
                    key={zone.id}
                    onClick={() => setSelectedZoneFilter(zone.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                      isSelected
                        ? "text-white shadow-xs"
                        : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                    }`}
                    style={isSelected ? { backgroundColor: zone.color } : {}}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: isSelected ? "#ffffff" : zone.color }}
                    />
                    <span>{zone.name}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                        isSelected ? "bg-white/25 text-white" : "bg-stone-200 text-stone-600"
                      }`}
                    >
                      {zone.tableCount || 0}
                    </span>
                  </button>
                );
              })}

              {unassignedZone && unassignedZone.tableCount! > 0 && (
                <button
                  onClick={() => setSelectedZoneFilter("unassigned")}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black transition whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
                    selectedZoneFilter === "unassigned"
                      ? "bg-stone-500 text-white shadow-xs"
                      : "bg-stone-100 text-stone-500 hover:bg-stone-200"
                  }`}
                >
                  <span>Unassigned</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-stone-200 text-stone-600 font-bold">
                    {unassignedZone.tableCount}
                  </span>
                </button>
              )}
            </div>

            {/* Actions: Search, Manage Zones, Add Table */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full md:w-auto">
              <div className="relative w-full sm:w-44">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  placeholder="Search table #..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2.5 sm:py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition"
                />
              </div>

              <div className="grid grid-cols-2 sm:flex items-center gap-2">
                <button
                  onClick={() => setShowZoneModal(true)}
                  className="px-3.5 py-2.5 sm:py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Palette size={14} className="text-orange-600" />
                  <span>Zones</span>
                </button>

                <button
                  onClick={() => setShowAddTableModal(true)}
                  className="px-4 py-2.5 sm:py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs shadow-orange-600/20 active:scale-95"
                >
                  <Plus size={15} />
                  <span>Add Table</span>
                </button>
              </div>
            </div>
          </div>

          {/* Dine-In Tables Grid */}
          {dineInTables.length === 0 ? (
            <div className="bg-white p-12 rounded-3xl border border-stone-200/80 text-center">
              <UtensilsCrossed size={40} className="mx-auto text-stone-300 mb-3" />
              <h4 className="text-sm font-black text-stone-800 mb-1">No tables match your criteria</h4>
              <p className="text-xs text-stone-400 font-medium mb-4">
                Try selecting a different zone or add your first dining table.
              </p>
              <button
                onClick={() => setShowAddTableModal(true)}
                className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-black transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={15} />
                <span>+ Add Table Now</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4">
              {dineInTables.map((table) => {
                const isOccupied = table.status === "occupied";
                const zoneColor = table.dining_zones?.color || "#94a3b8";

                return (
                  <div
                    key={table.id}
                    className={`bg-white rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border transition-all flex flex-col justify-between ${
                      !table.is_active
                        ? "opacity-60 bg-stone-50 border-stone-200"
                        : isOccupied
                        ? "border-amber-300 shadow-md shadow-amber-500/5"
                        : "border-stone-200/80 shadow-2xs hover:border-orange-300 hover:shadow-md"
                    }`}
                  >
                    <div>
                      {/* Card Header: Table # & Live Status */}
                      <div className="flex items-start justify-between gap-1.5 mb-2.5 sm:mb-3">
                        <div className="flex items-center gap-2 min-w-0">
                          <div
                            className={`w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl flex items-center justify-center font-black text-sm sm:text-base transition-colors shrink-0 ${
                              !table.is_active
                                ? "bg-stone-200 text-stone-500"
                                : isOccupied
                                ? "bg-amber-500 text-white shadow-xs"
                                : "bg-stone-900 text-white shadow-xs"
                            }`}
                          >
                            {table.table_number}
                          </div>
                          <div className="min-w-0">
                            <h4 className="text-xs sm:text-sm font-black text-stone-900 leading-tight truncate">
                              Table #{table.table_number}
                            </h4>
                            <span
                              className={`text-[9px] sm:text-[10px] font-black uppercase tracking-wider block mt-0.5 ${
                                !table.is_active
                                  ? "text-stone-400"
                                  : isOccupied
                                  ? "text-amber-600"
                                  : "text-emerald-600"
                              }`}
                            >
                              {!table.is_active ? "Off" : isOccupied ? "Occupied" : "Free"}
                            </span>
                          </div>
                        </div>

                        {/* Soft Active / Deactivate Toggle */}
                        <button
                          onClick={() => handleToggleTableActive(table)}
                          className={`text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2 py-0.5 rounded-md border transition cursor-pointer shrink-0 ${
                            table.is_active
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                              : "bg-stone-100 text-stone-500 border-stone-200 hover:bg-stone-200"
                          }`}
                          title={table.is_active ? "Click to disable table" : "Click to re-enable table"}
                        >
                          {table.is_active ? "Active" : "Off"}
                        </button>
                      </div>

                      {/* Badges: Zone & Capacity */}
                      <div className="flex flex-wrap items-center gap-1 mb-3 sm:mb-4">
                        <span
                          className="text-[9px] sm:text-[10px] font-black px-2 py-0.5 rounded-full text-white shadow-2xs truncate max-w-full"
                          style={{ backgroundColor: zoneColor }}
                        >
                          {table.dining_zones?.name || "Unassigned"}
                        </span>

                        <span className="text-[9px] sm:text-[10px] font-bold text-stone-600 bg-stone-100 border border-stone-200/60 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <Users size={10} className="text-stone-500" />
                          <span>{table.capacity || 4}</span>
                        </span>
                      </div>
                    </div>

                    {/* Card Actions: Edit, QR, Delete */}
                    <div className="pt-2.5 sm:pt-3 border-t border-stone-100 flex items-center justify-between gap-1">
                      <button
                        onClick={() => openEditTableModal(table)}
                        className="p-2 rounded-xl bg-stone-50 hover:bg-stone-100 text-stone-700 transition cursor-pointer flex items-center gap-1 text-[11px] font-bold"
                        title="Edit Zone & Seating Capacity"
                      >
                        <Edit2 size={13} />
                        <span className="hidden sm:inline">Edit</span>
                      </button>

                      <button
                        onClick={() => setQrModalTable(table)}
                        className="flex-1 sm:flex-initial py-2 px-2.5 rounded-xl bg-orange-50 hover:bg-orange-100 text-orange-700 transition cursor-pointer flex items-center justify-center gap-1 text-[11px] font-bold"
                        title="View & Download Table QR Code"
                      >
                        <QrCode size={13} />
                        <span>QR</span>
                      </button>

                      <button
                        onClick={() => handleDeleteTable(table)}
                        className="p-2 rounded-xl hover:bg-rose-50 text-stone-400 hover:text-rose-600 transition cursor-pointer"
                        title="Delete Table"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: PARCEL TOKEN POOL */}
      {/* ========================================================================= */}
      {activeTab === "parcel" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          
          {/* Parcel KPIs & Batch Creation Strip */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-stone-200/80 shadow-2xs">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-purple-600">
                Reusable Takeaway Tokens
              </p>
              <h3 className="text-2xl font-black text-stone-900 mt-1">
                {parcelKPIs.total} Tokens in Pool{" "}
                <span className="text-xs font-bold text-stone-400 font-normal">
                  ({parcelKPIs.occupied} in-use / {parcelKPIs.active - parcelKPIs.occupied} available)
                </span>
              </h3>
              <p className="text-xs text-stone-500 font-medium mt-0.5">
                Each token corresponds to a durable acrylic counter token or printed standee (#101, #102, ...).
              </p>
            </div>

            {/* Batch Actions */}
            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={() => handleBatchParcelTokens(1)}
                disabled={isAddingTokens}
                className="px-3.5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-2xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus size={15} />
                <span>+ 1 Token</span>
              </button>

              <button
                onClick={() => handleBatchParcelTokens(5)}
                disabled={isAddingTokens}
                className="px-3.5 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-2xl text-xs font-black transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs shadow-purple-600/25 active:scale-95 disabled:opacity-50"
              >
                <Plus size={15} />
                <span>+ 5 Tokens</span>
              </button>
            </div>
          </div>

          {/* Tokens Grid */}
          {parcelTokens.length === 0 ? (
            <div className="bg-white p-12 rounded-3xl border border-stone-200/80 text-center">
              <ShoppingBag size={40} className="mx-auto text-purple-300 mb-3" />
              <h4 className="text-sm font-black text-stone-800 mb-1">No parcel tokens generated yet</h4>
              <p className="text-xs text-stone-400 font-medium mb-4">
                Click "+ Add 5 Tokens" to generate your first pool of reusable takeaway tokens.
              </p>
              <button
                onClick={() => handleBatchParcelTokens(5)}
                disabled={isAddingTokens}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={15} />
                <span>+ Generate 5 Tokens Now</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-4">
              {parcelTokens.map((token) => {
                const isOccupied = token.status === "occupied";
                const tokenDisplayNum = token.table_number - 100;

                return (
                  <div
                    key={token.id}
                    className={`bg-white rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 border transition-all flex flex-col justify-between ${
                      !token.is_active
                        ? "opacity-60 bg-stone-50 border-stone-200"
                        : isOccupied
                        ? "border-purple-300 shadow-md shadow-purple-500/10 bg-purple-50/20"
                        : "border-stone-200/80 shadow-2xs hover:border-purple-300 hover:shadow-md"
                    }`}
                  >
                    <div>
                      {/* Token # and Status */}
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center font-black text-sm transition-colors ${
                              !token.is_active
                                ? "bg-stone-200 text-stone-500"
                                : isOccupied
                                ? "bg-purple-600 text-white shadow-xs"
                                : "bg-stone-900 text-white shadow-xs"
                            }`}
                          >
                            #{tokenDisplayNum}
                          </div>
                          <div>
                            <h4 className="text-sm font-black text-stone-900 leading-tight">
                              Token #{tokenDisplayNum}
                            </h4>
                            <span
                              className={`text-[10px] font-black uppercase tracking-wider block mt-0.5 ${
                                !token.is_active
                                  ? "text-stone-400"
                                  : isOccupied
                                  ? "text-purple-600"
                                  : "text-emerald-600"
                              }`}
                            >
                              {!token.is_active ? "Disabled" : isOccupied ? "In Use" : "Available"}
                            </span>
                          </div>
                        </div>

                        {/* Soft Active Toggle */}
                        <button
                          onClick={() => handleToggleTableActive(token)}
                          className={`text-[10px] font-black px-2 py-0.5 rounded-md border transition cursor-pointer ${
                            token.is_active
                              ? "bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100"
                              : "bg-stone-100 text-stone-500 border-stone-200 hover:bg-stone-200"
                          }`}
                        >
                          {token.is_active ? "Active" : "Disabled"}
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 mb-3">
                        <span className="text-[10px] font-bold text-stone-500 bg-stone-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                          <ShoppingBag size={10} className="text-purple-600" />
                          <span>System #{token.table_number}</span>
                        </span>
                      </div>
                    </div>

                    {/* Token Card Actions */}
                    <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-1.5">
                      <button
                        onClick={() => setQrModalTable(token)}
                        className="flex-1 py-1.5 px-3 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 transition cursor-pointer flex items-center justify-center gap-1.5 text-xs font-bold"
                        title="Download Standee / Token QR"
                      >
                        <QrCode size={13} />
                        <span>Token QR</span>
                      </button>

                      <button
                        onClick={() => handleDeleteTable(token)}
                        className="p-1.5 rounded-xl hover:bg-rose-50 text-stone-400 hover:text-rose-600 transition cursor-pointer"
                        title="Delete Token"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: MANAGE DINING ZONES (Mobile Bottom Sheet) */}
      {/* ========================================================================= */}
      {showZoneModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-stone-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 max-h-[92dvh] overflow-y-auto shadow-2xl border border-stone-200 animate-in slide-in-from-bottom-6 sm:zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-stone-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                  <Palette size={18} />
                </div>
                <h3 className="text-base font-black text-stone-900">Manage Dining Zones</h3>
              </div>
              <button
                onClick={() => setShowZoneModal(false)}
                className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Create New Zone Form */}
            <form onSubmit={handleCreateZone} className="p-3.5 bg-stone-50 rounded-2xl border border-stone-200/80 mb-4 space-y-3">
              <span className="text-[10px] font-black uppercase tracking-wider text-stone-400 block">
                Create New Zone
              </span>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="e.g. AC Lounge, Rooftop, Patio"
                  value={newZoneName}
                  onChange={(e) => setNewZoneName(e.target.value)}
                  className="flex-1 px-3 py-2 bg-white border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:border-orange-500"
                  required
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-black shadow-xs transition cursor-pointer shrink-0"
                >
                  Add Zone
                </button>
              </div>

              {/* Color Preset Palette */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                <span className="text-[10px] font-bold text-stone-400 mr-1">Badge Color:</span>
                {PRESET_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setNewZoneColor(c)}
                    className={`w-5 h-5 rounded-full transition-transform cursor-pointer ${
                      newZoneColor === c ? "scale-125 ring-2 ring-stone-900 ring-offset-1" : "hover:scale-110"
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </form>

            {/* Existing Zones List */}
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {zones.map((zone) => {
                const isEditing = editingZoneId === zone.id;

                if (isEditing) {
                  return (
                    <div key={zone.id} className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editZoneName}
                          onChange={(e) => setEditZoneName(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 bg-white border border-stone-200 rounded-lg text-xs font-bold text-stone-900 outline-none focus:border-orange-500"
                        />
                        <button
                          type="button"
                          onClick={() => handleUpdateZone(zone.id)}
                          className="px-3 py-1.5 bg-stone-900 text-white rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingZoneId(null)}
                          className="px-2.5 py-1.5 bg-stone-200 text-stone-700 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {PRESET_COLORS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setEditZoneColor(c)}
                            className={`w-4 h-4 rounded-full ${
                              editZoneColor === c ? "scale-125 ring-2 ring-stone-900" : ""
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={zone.id}
                    className="flex items-center justify-between p-3 bg-white rounded-xl border border-stone-200/80 shadow-2xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: zone.color }} />
                      <span className="text-xs font-black text-stone-900">{zone.name}</span>
                      <span className="text-[10px] text-stone-400 font-bold">
                        ({zone.tableCount || 0} tables • {zone.totalSeats || 0} seats)
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingZoneId(zone.id);
                          setEditZoneName(zone.name);
                          setEditZoneColor(zone.color);
                        }}
                        className="p-1.5 rounded-lg hover:bg-stone-100 text-stone-500 hover:text-stone-800 transition cursor-pointer"
                        title="Rename or recolor"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        onClick={() => handleDeleteZone(zone.id, zone.name)}
                        className="p-1.5 rounded-lg hover:bg-rose-50 text-stone-400 hover:text-rose-600 transition cursor-pointer"
                        title="Delete zone"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-stone-100 mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowZoneModal(false)}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: ADD DINE-IN TABLE (Mobile Bottom Sheet) */}
      {/* ========================================================================= */}
      {showAddTableModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-stone-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 max-h-[92dvh] overflow-y-auto shadow-2xl border border-stone-200 animate-in slide-in-from-bottom-6 sm:zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-stone-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                  <Plus size={18} />
                </div>
                <h3 className="text-base font-black text-stone-900">Add Dine-In Table</h3>
              </div>
              <button
                onClick={() => setShowAddTableModal(false)}
                className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleAddTable} className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-stone-500 block mb-1">
                  Table Number (1 to 100)
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  placeholder="e.g. 12"
                  value={newTableNum}
                  onChange={(e) => setNewTableNum(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-sm font-black text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition"
                  required
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-stone-500 block mb-1">
                  Dining Zone / Section
                </label>
                <select
                  value={newTableZoneId}
                  onChange={(e) => setNewTableZoneId(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition cursor-pointer"
                >
                  <option value="">(Unassigned)</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-stone-500 block mb-1">
                  Seating Capacity (Guests)
                </label>
                <div className="flex items-center gap-2">
                  {[2, 4, 6, 8, 10].map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => setNewTableCapacity(cap)}
                      className={`flex-1 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                        newTableCapacity === cap
                          ? "bg-stone-900 text-white shadow-xs"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                      }`}
                    >
                      {cap}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTableModal(false)}
                  className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingTable}
                  className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-black shadow-xs shadow-orange-600/20 transition cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingTable ? "Creating..." : "Create Table"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: EDIT TABLE (Mobile Bottom Sheet) */}
      {/* ========================================================================= */}
      {editingTable && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-stone-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 max-h-[92dvh] overflow-y-auto shadow-2xl border border-stone-200 animate-in slide-in-from-bottom-6 sm:zoom-in-95">
            <div className="flex justify-between items-center pb-3 border-b border-stone-100 mb-4">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                  <Edit2 size={16} />
                </div>
                <h3 className="text-base font-black text-stone-900">
                  Edit Table #{editingTable.table_number}
                </h3>
              </div>
              <button
                onClick={() => setEditingTable(null)}
                className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveTableEdit} className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-stone-500 block mb-1">
                  Dining Zone / Section
                </label>
                <select
                  value={editTableZoneId}
                  onChange={(e) => setEditTableZoneId(e.target.value)}
                  className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition cursor-pointer"
                >
                  <option value="">(Unassigned)</option>
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase tracking-wider text-stone-500 block mb-1">
                  Seating Capacity (Guests)
                </label>
                <div className="flex items-center gap-2">
                  {[2, 4, 6, 8, 10, 12].map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => setEditTableCapacity(cap)}
                      className={`flex-1 py-2 rounded-xl text-xs font-black transition cursor-pointer ${
                        editTableCapacity === cap
                          ? "bg-stone-900 text-white shadow-xs"
                          : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                      }`}
                    >
                      {cap}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-stone-100 flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingTable(null)}
                  className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="flex-1 py-2.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-black shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  {isSubmittingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: QR CODE PREVIEW (Mobile Bottom Sheet) */}
      {/* ========================================================================= */}
      {qrModalTable && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-stone-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 max-h-[92dvh] overflow-y-auto shadow-2xl border border-stone-200 animate-in slide-in-from-bottom-6 sm:zoom-in-95 text-center">
            
            <div className="flex justify-between items-center pb-3 border-b border-stone-100 mb-4">
              <div className="flex items-center gap-2 text-left">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                  <QrCode size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-stone-900 leading-tight">
                    {qrModalTable.table_type === "parcel"
                      ? `Takeaway Parcel Token #${qrModalTable.table_number - 100}`
                      : `Table #${qrModalTable.table_number} Standee QR`}
                  </h3>
                  <span className="text-[10px] text-stone-400 font-bold uppercase tracking-wider block">
                    {qrModalTable.table_type === "parcel" ? "Express Counter Pickup" : "Tabletop QR Ordering"}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setQrModalTable(null)}
                className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* QR Code Container */}
            <div className="bg-[#faf9f6] p-5 rounded-3xl border border-stone-200/80 flex flex-col items-center justify-center mb-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getQrImageUrl(qrModalTable)}
                alt="Table QR Code"
                width={210}
                height={210}
                className="rounded-2xl border-2 border-white shadow-md bg-white p-2 mb-3"
              />
              <span className="text-xs font-black text-stone-900">
                {qrModalTable.table_type === "parcel"
                  ? `Parcel Token #${qrModalTable.table_number - 100}`
                  : `Dining Table #${qrModalTable.table_number}`}
              </span>
              <span className="text-[10px] text-stone-400 font-mono mt-0.5 max-w-xs truncate">
                {getTargetQrUrl(qrModalTable)}
              </span>
            </div>

            {/* Actions: Download PNG & Copy Link */}
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button
                onClick={() => handleDownloadQr(qrModalTable)}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-black shadow-xs shadow-orange-600/20 transition cursor-pointer"
              >
                <Download size={14} />
                <span>Download PNG</span>
              </button>

              <button
                onClick={() => handleCopyLink(getTargetQrUrl(qrModalTable))}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-black transition cursor-pointer"
              >
                {copiedLink ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                <span>{copiedLink ? "Copied!" : "Copy Link"}</span>
              </button>
            </div>

            <a
              href={getTargetQrUrl(qrModalTable)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-1 text-[11px] text-stone-400 hover:text-orange-600 font-bold py-1 transition"
            >
              <span>Test Link in New Tab</span>
              <ExternalLink size={11} />
            </a>
          </div>
        </div>
      )}

    </div>
  );
}
