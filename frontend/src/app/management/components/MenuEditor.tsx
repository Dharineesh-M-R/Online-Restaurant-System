"use client";

import { useState, useEffect, useRef } from "react";
import { getApiUrl } from "@/lib/utils";
import {
  isDemoMode,
  getDemoHeaders,
  notifyDemoReadOnly,
  handleDemoReadOnlyResponse,
} from "@/lib/staffAuth";
import { PollGuard } from "@/lib/pollGuard";
import {
  Search,
  ChevronDown,
  Plus,
  Edit,
  Trash2,
  X,
  UtensilsCrossed,
  Check,
  AlertCircle,
  QrCode,
  Download,
  Copy,
  ExternalLink,
  Layers,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Upload,
  Link2,
  ImageIcon,
  Clock,
  Flame,
  Loader2,
} from "lucide-react";

export interface Variant {
  name: string;
  price: number | string;
}

export interface Category {
  id: string;
  name: string;
  display_order?: number;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  image_url?: string;
  category_id: string;
  category_name: string;
  is_available: boolean;
  dietary_type?: "veg" | "non_veg" | "egg";
  spice_level?: "none" | "mild" | "medium" | "spicy";
  prep_time_mins?: number;
  variants?: Variant[];
}

export default function MenuEditor() {
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [menuSearch, setMenuSearch] = useState("");
  const [menuCategoryFilter, setMenuCategoryFilter] = useState("All");
  const [dietaryFilter, setDietaryFilter] = useState<"All" | "veg" | "non_veg" | "egg">("All");
  const [availabilitySort, setAvailabilitySort] = useState<"none" | "unavailable_first" | "available_first">("none");

  const toggleAvailabilitySort = () => {
    setAvailabilitySort((prev) => {
      if (prev === "none") return "unavailable_first";
      if (prev === "unavailable_first") return "available_first";
      return "none";
    });
  };

  // QR Modal
  const [showQrModal, setShowQrModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Categories Modal
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [categoryActionLoading, setCategoryActionLoading] = useState(false);
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [editingCategory, setEditingCategory] = useState<{ id: string; name: string } | null>(null);

  // Add / Edit Dish Modal
  const [isMenuModalOpen, setIsMenuModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [menuForm, setMenuForm] = useState({
    name: "",
    description: "",
    price: "",
    category_id: "",
    is_available: true,
    dietary_type: "veg" as "veg" | "non_veg" | "egg",
    spice_level: "medium" as "none" | "mild" | "medium" | "spicy",
    prep_time_mins: 15,
    image_url: "",
    hasVariants: false,
    variants: [
      { name: "Half", price: "" },
      { name: "Full", price: "" },
    ] as { name: string; price: string }[],
  });

  const [imageInputMode, setImageInputMode] = useState<"upload" | "url">("upload");
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);

  const apiUrl = getApiUrl();
  const menuGuardRef = useRef(new PollGuard());

  // QR URL Generator
  const currentOrigin =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";
  const menuQrUrl = `${currentOrigin}/menu`;
  const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=10&data=${encodeURIComponent(
    menuQrUrl
  )}`;

  const handleCopyLink = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(menuQrUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleDownloadQr = async () => {
    try {
      const response = await fetch(qrImageUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "foodie-delight-view-only-menu-qr.png";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch {
      window.open(qrImageUrl, "_blank");
    }
  };

  const fetchData = async (force = false) => {
    const token = menuGuardRef.current.beginPoll(force);
    if (token === null) return;
    try {
      const [menuRes, catRes] = await Promise.all([
        fetch(`${apiUrl}/management/menu`, { cache: "no-store" }),
        fetch(`${apiUrl}/management/categories`, { cache: "no-store" }),
      ]);
      const menuData = menuRes.ok ? await menuRes.json() : null;
      const catData = catRes.ok ? await catRes.json() : null;
      if (!menuGuardRef.current.shouldApply(token, force)) return;

      if (menuData) {
        setMenuItems(menuData.items || []);
      }
      if (catData) {
        const cats = catData.categories || [];
        setCategories(cats);
        if (cats.length > 0 && !menuForm.category_id) {
          setMenuForm((prev) => ({ ...prev, category_id: cats[0].id }));
        }
      }
    } catch (error) {
      console.error("Failed to fetch menu data:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData(true);
    const interval = setInterval(() => fetchData(false), 4000);
    return () => clearInterval(interval);
  }, [apiUrl]);

  const toggleStock = async (id: string, currentStatus: boolean) => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    menuGuardRef.current.beginMutation();
    setMenuItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, is_available: !currentStatus } : item
      )
    );
    try {
      const res = await fetch(`${apiUrl}/management/menu/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({ is_available: !currentStatus }),
      });
      await handleDemoReadOnlyResponse(res);
      if (!res.ok) throw new Error("Failed to update stock");
    } catch (err) {
      console.error("Failed to update stock", err);
      setMenuItems((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, is_available: currentStatus } : item
        )
      );
    } finally {
      menuGuardRef.current.endMutation(500);
    }
  };

  const deleteMenuItem = async (id: string) => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    if (!confirm("Are you sure you want to permanently delete this menu item?")) return;
    const previousItems = menuItems;
    menuGuardRef.current.beginMutation();
    setMenuItems((prev) => prev.filter((item) => item.id !== id));
    try {
      const res = await fetch(`${apiUrl}/management/menu/${id}`, {
        method: "DELETE",
        headers: { ...getDemoHeaders() },
      });
      await handleDemoReadOnlyResponse(res);
      if (!res.ok) throw new Error("Failed to delete menu item");
    } catch (err) {
      console.error("Failed to delete", err);
      setMenuItems(previousItems);
    } finally {
      menuGuardRef.current.endMutation(500);
    }
  };

  // Image Upload handler
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isDemoMode()) {
      notifyDemoReadOnly();
      e.target.value = "";
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setImageUploadError("File size exceeds 5MB limit.");
      return;
    }

    setImageUploadError(null);
    setIsUploadingImage(true);

    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const base64 = reader.result as string;
        const res = await fetch(`${apiUrl}/management/menu/upload-image`, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...getDemoHeaders() },
          body: JSON.stringify({
            image: base64,
            contentType: file.type || "image/jpeg",
          }),
        });
        await handleDemoReadOnlyResponse(res);

        const data = await res.json();
        if (res.ok && data.image_url) {
          setMenuForm((prev) => ({ ...prev, image_url: data.image_url }));
        } else {
          // If storage bucket isn't configured in Supabase yet, use data URI fallback
          console.warn("Storage upload fallback:", data.error);
          setMenuForm((prev) => ({ ...prev, image_url: base64 }));
          if (data.error) {
            setImageUploadError(data.error);
          }
        }
      } catch (err) {
        console.error("Image upload failed", err);
        setImageUploadError("Failed to upload image. You can also paste an Image URL.");
      } finally {
        setIsUploadingImage(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // Category Manager Handlers
  const handleMoveCategory = async (index: number, direction: "up" | "down") => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= categories.length) return;

    const previousCategories = categories;
    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);

    const payload = reordered.map((cat, idx) => ({
      id: cat.id,
      display_order: idx + 1,
    }));

    menuGuardRef.current.beginMutation();
    setCategories(reordered.map((cat, idx) => ({ ...cat, display_order: idx + 1 })));

    try {
      const res = await fetch(`${apiUrl}/management/categories/reorder`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({ orders: payload }),
      });
      await handleDemoReadOnlyResponse(res);
      if (!res.ok) throw new Error("Failed to reorder categories");
    } catch (err) {
      console.error("Failed to reorder categories", err);
      setCategories(previousCategories);
    } finally {
      menuGuardRef.current.endMutation(500);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    if (!newCategoryName.trim()) return;
    setCategoryActionLoading(true);
    setCategoryError(null);
    menuGuardRef.current.beginMutation();
    try {
      const res = await fetch(`${apiUrl}/management/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({ name: newCategoryName.trim() }),
      });
      await handleDemoReadOnlyResponse(res);
      const data = await res.json();
      if (res.ok) {
        setCategories((prev) => [...prev, data.category]);
        setNewCategoryName("");
      } else {
        setCategoryError(data.error || "Failed to add category");
      }
    } catch (err) {
      setCategoryError("Failed to add category");
    } finally {
      menuGuardRef.current.endMutation(500);
      setCategoryActionLoading(false);
    }
  };

  const handleRenameCategory = async (id: string, name: string) => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    if (!name.trim()) return;
    const previousCategories = categories;
    menuGuardRef.current.beginMutation();
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, name: name.trim() } : c))
    );
    try {
      const res = await fetch(`${apiUrl}/management/categories/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify({ name: name.trim() }),
      });
      await handleDemoReadOnlyResponse(res);
      if (res.ok) {
        setEditingCategory(null);
      } else {
        setCategories(previousCategories);
      }
    } catch (err) {
      console.error("Rename failed", err);
      setCategories(previousCategories);
    } finally {
      menuGuardRef.current.endMutation(500);
    }
  };

  const handleDeleteCategory = async (id: string, name: string) => {
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    if (!confirm(`Are you sure you want to delete category "${name}"?`)) return;
    setCategoryError(null);
    menuGuardRef.current.beginMutation();
    try {
      const res = await fetch(`${apiUrl}/management/categories/${id}`, {
        method: "DELETE",
        headers: { ...getDemoHeaders() },
      });
      await handleDemoReadOnlyResponse(res);
      const data = await res.json();
      if (res.ok) {
        setCategories((prev) => prev.filter((c) => c.id !== id));
      } else {
        setCategoryError(data.error || "Cannot delete category");
      }
    } catch (err) {
      setCategoryError("Failed to delete category");
    } finally {
      menuGuardRef.current.endMutation(500);
    }
  };

  // Open modal for Add
  const openAddModal = () => {
    setEditingItem(null);
    setImageUploadError(null);
    setMenuForm({
      name: "",
      description: "",
      price: "",
      category_id: categories.length > 0 ? categories[0].id : "",
      is_available: true,
      dietary_type: "veg",
      spice_level: "medium",
      prep_time_mins: 15,
      image_url: "",
      hasVariants: false,
      variants: [
        { name: "Half", price: "" },
        { name: "Full", price: "" },
      ],
    });
    setIsMenuModalOpen(true);
  };

  // Open modal for Edit
  const openEditModal = (item: MenuItem) => {
    setEditingItem(item);
    setImageUploadError(null);
    const hasVars = Array.isArray(item.variants) && item.variants.length > 0;
    setMenuForm({
      name: item.name,
      description: item.description || "",
      price: item.price ? item.price.toString() : "",
      category_id: item.category_id,
      is_available: item.is_available,
      dietary_type: item.dietary_type || "veg",
      spice_level: item.spice_level || "medium",
      prep_time_mins: item.prep_time_mins || 15,
      image_url: item.image_url || "",
      hasVariants: hasVars,
      variants: hasVars
        ? (item.variants || []).map((v) => ({ name: v.name, price: v.price.toString() }))
        : [
            { name: "Half", price: "" },
            { name: "Full", price: "" },
          ],
    });
    setIsMenuModalOpen(true);
  };

  // Save Dish
  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode()) {
      notifyDemoReadOnly();
      return;
    }
    const isEdit = !!editingItem;
    const url = isEdit
      ? `${apiUrl}/management/menu/${editingItem.id}`
      : `${apiUrl}/management/menu`;

    menuGuardRef.current.beginMutation();
    try {
      const parsedVariants = menuForm.hasVariants
        ? menuForm.variants
            .filter((v) => v.name.trim() && !isNaN(Number(v.price)) && Number(v.price) > 0)
            .map((v) => ({ name: v.name.trim(), price: Number(v.price) }))
        : [];

      let finalPrice = Number(menuForm.price) || 0;
      if (parsedVariants.length > 0) {
        finalPrice = Math.min(...parsedVariants.map((v) => v.price));
      }

      const payload = {
        name: menuForm.name,
        description: menuForm.description,
        price: finalPrice,
        category_id: menuForm.category_id,
        is_available: menuForm.is_available,
        image_url: menuForm.image_url || null,
        dietary_type: menuForm.dietary_type,
        spice_level: menuForm.spice_level,
        prep_time_mins: Number(menuForm.prep_time_mins) || 15,
        variants: parsedVariants,
      };

      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", ...getDemoHeaders() },
        body: JSON.stringify(payload),
      });

      if (await handleDemoReadOnlyResponse(res)) return;

      if (res.ok) {
        const data = await res.json();
        if (isEdit) {
          setMenuItems((prev) =>
            prev.map((item) => (item.id === data.item.id ? data.item : item))
          );
        } else {
          setMenuItems((prev) => [...prev, data.item]);
        }
        setIsMenuModalOpen(false);
      } else {
        const errData = await res.json();
        alert(errData.error || "Failed to save menu item");
      }
    } catch (err) {
      console.error("Failed to save menu item", err);
      alert("Failed to save menu item");
    } finally {
      menuGuardRef.current.endMutation(500);
    }
  };

  // Filtered & sorted menu display
  const displayMenu = menuItems
    .filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(menuSearch.toLowerCase()) ||
        (item.description && item.description.toLowerCase().includes(menuSearch.toLowerCase()));

      const matchesCat =
        menuCategoryFilter === "All" || item.category_name === menuCategoryFilter;

      const matchesDiet =
        dietaryFilter === "All" || item.dietary_type === dietaryFilter;

      return matchesSearch && matchesCat && matchesDiet;
    })
    .sort((a, b) => {
      if (availabilitySort === "unavailable_first") {
        if (a.is_available === b.is_available) return 0;
        return a.is_available ? 1 : -1;
      }
      if (availabilitySort === "available_first") {
        if (a.is_available === b.is_available) return 0;
        return a.is_available ? -1 : 1;
      }
      return 0;
    });

  // Helper for dietary dot
  const getDietaryBadge = (type?: "veg" | "non_veg" | "egg") => {
    if (type === "veg") {
      return (
        <span
          className="w-3.5 h-3.5 border border-emerald-600 rounded-xs flex items-center justify-center shrink-0 bg-white"
          title="Vegetarian"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
        </span>
      );
    }
    if (type === "egg") {
      return (
        <span
          className="w-3.5 h-3.5 border border-amber-600 rounded-xs flex items-center justify-center shrink-0 bg-white"
          title="Contains Egg"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
        </span>
      );
    }
    return (
      <span
        className="w-3.5 h-3.5 border border-rose-600 rounded-xs flex items-center justify-center shrink-0 bg-white"
        title="Non-Vegetarian"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
      </span>
    );
  };

  const getSpiceBadge = (level?: string) => {
    switch (level) {
      case "none":
        return <span className="text-[10px] text-stone-400 font-bold">Mild 0/3</span>;
      case "mild":
        return <span className="text-[10px] text-amber-600 font-bold">🌶️ Mild</span>;
      case "spicy":
        return <span className="text-[10px] text-rose-600 font-black">🌶️🌶️ Spicy</span>;
      case "medium":
      default:
        return <span className="text-[10px] text-orange-600 font-bold">🌶️ Medium</span>;
    }
  };

  if (loading) {
    return (
      <div className="h-64 flex flex-col items-center justify-center text-stone-400 font-bold text-xs uppercase tracking-widest">
        <UtensilsCrossed size={32} className="animate-bounce mb-2 text-orange-500" />
        <span>Loading Menu Catalog...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      
      {/* Top Filter and Add Bar */}
      <div className="bg-white p-4 rounded-3xl border border-stone-200/80 shadow-2xs flex flex-col xl:flex-row gap-3 justify-between items-center">
        
        {/* Left: Search input */}
        <div className="relative w-full xl:w-80">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" size={17} />
          <input
            type="text"
            placeholder="Search dish title or recipe..."
            className="w-full pl-10 pr-9 py-2.5 bg-stone-50 border border-stone-200 rounded-2xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition"
            value={menuSearch}
            onChange={(e) => setMenuSearch(e.target.value)}
          />
          {menuSearch && (
            <button
              onClick={() => setMenuSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Center: Dietary Segmented Filter */}
        <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-2xl w-full xl:w-auto overflow-x-auto no-scrollbar shrink-0">
          {(["All", "veg", "non_veg", "egg"] as const).map((mode) => {
            const isSelected = dietaryFilter === mode;
            return (
              <button
                key={mode}
                onClick={() => setDietaryFilter(mode)}
                className={`px-3 py-1.5 rounded-xl font-bold text-xs transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  isSelected
                    ? "bg-white text-stone-900 shadow-2xs font-black"
                    : "text-stone-500 hover:text-stone-800"
                }`}
              >
                {mode === "veg" && <span className="w-2 h-2 rounded-full bg-emerald-600" />}
                {mode === "non_veg" && <span className="w-2 h-2 rounded-full bg-rose-600" />}
                {mode === "egg" && <span className="w-2 h-2 rounded-full bg-amber-500" />}
                <span>
                  {mode === "All"
                    ? "All Diets"
                    : mode === "veg"
                    ? "Veg"
                    : mode === "non_veg"
                    ? "Non-Veg"
                    : "Egg"}
                </span>
              </button>
            );
          })}
        </div>

        {/* Right: Category Filter + Manage Categories + QR + Add Dish */}
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full xl:w-auto justify-end">
          {/* Category Dropdown Filter */}
          <div className="relative col-span-2 sm:col-span-1">
            <select
              className="w-full appearance-none bg-stone-50 border border-stone-200 text-stone-800 py-2.5 pl-3.5 pr-8 rounded-2xl text-xs font-black outline-none focus:border-orange-500 cursor-pointer"
              value={menuCategoryFilter}
              onChange={(e) => setMenuCategoryFilter(e.target.value)}
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
            <ChevronDown
              size={14}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none"
            />
          </div>

          {/* Manage Categories Button */}
          <button
            onClick={() => {
              setCategoryError(null);
              setIsCategoriesModalOpen(true);
            }}
            className="bg-white border border-stone-200 hover:bg-stone-50 text-stone-800 px-3.5 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition active:scale-95 shadow-2xs cursor-pointer"
            title="Create, rename, reorder, or delete categories"
          >
            <Layers size={15} className="text-orange-600" />
            <span>Categories</span>
          </button>

          {/* View-Only Menu QR Trigger */}
          <button
            onClick={() => setShowQrModal(true)}
            className="bg-white border border-stone-200 hover:bg-stone-50 text-stone-800 px-3.5 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition active:scale-95 shadow-2xs cursor-pointer"
            title="Generate printable public menu QR code"
          >
            <QrCode size={15} className="text-orange-600" />
            <span>QR Standee</span>
          </button>

          {/* Add Dish Button */}
          <button
            onClick={openAddModal}
            className="col-span-2 sm:col-span-1 bg-orange-600 hover:bg-orange-700 text-white px-4 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 transition active:scale-95 shadow-md shadow-orange-600/20 cursor-pointer"
          >
            <Plus size={16} strokeWidth={3} />
            <span>Add Dish</span>
          </button>
        </div>

      </div>

      {/* Mobile Dish Cards List (< md) */}
      <div className="md:hidden space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-black uppercase tracking-wider text-stone-400">
            {displayMenu.length} {displayMenu.length === 1 ? "Dish" : "Dishes"}
          </span>
          <button
            type="button"
            onClick={toggleAvailabilitySort}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-stone-200 text-[11px] font-black text-stone-700 shadow-2xs"
          >
            <ArrowUpDown size={12} className="text-orange-600" />
            <span>
              {availabilitySort === "unavailable_first"
                ? "Unavailable First"
                : availabilitySort === "available_first"
                ? "In Stock First"
                : "Sort Stock"}
            </span>
          </button>
        </div>

        {displayMenu.length === 0 ? (
          <div className="bg-white rounded-2xl border border-stone-200/80 p-8 text-center text-stone-400 text-xs font-bold">
            No dishes found matching filters.
          </div>
        ) : (
          displayMenu.map((item) => {
            const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;
            const minPrice = hasVariants
              ? Math.min(...item.variants!.map((v) => Number(v.price) || 0))
              : item.price;
            const maxPrice = hasVariants
              ? Math.max(...item.variants!.map((v) => Number(v.price) || 0))
              : item.price;

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-stone-200/80 p-3.5 shadow-2xs space-y-2.5"
              >
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl bg-stone-100 border border-stone-200 overflow-hidden shrink-0 flex items-center justify-center text-stone-400">
                    {item.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.image_url}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <UtensilsCrossed size={18} />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {getDietaryBadge(item.dietary_type)}
                      <h4 className="font-black text-stone-900 text-sm truncate leading-tight">
                        {item.name}
                      </h4>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span className="bg-stone-100 text-stone-700 font-bold px-2 py-0.5 rounded-md text-[10px]">
                        {item.category_name}
                      </span>
                      <span className="text-[10px] font-black text-stone-900">
                        {hasVariants ? `₹${minPrice}–₹${maxPrice}` : `₹${item.price}`}
                      </span>
                      {hasVariants && (
                        <span className="text-[9px] font-black uppercase text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded">
                          {item.variants!.length} Sizes
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => toggleStock(item.id, item.is_available)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                        item.is_available ? "bg-emerald-500" : "bg-stone-300"
                      }`}
                      title="Toggle availability"
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          item.is_available ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider ${
                        item.is_available ? "text-emerald-700" : "text-stone-400"
                      }`}
                    >
                      {item.is_available ? "In Stock" : "Unavailable"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => openEditModal(item)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-[11px] font-black transition cursor-pointer"
                    >
                      <Edit size={13} />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => deleteMenuItem(item.id)}
                      className="p-2 text-rose-500 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl transition cursor-pointer"
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Catalog Table (md+) */}
      <div className="hidden md:block bg-white rounded-3xl border border-stone-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-stone-50/70 border-b border-stone-200/80 text-stone-400 text-[10px] uppercase tracking-widest font-black">
                <th className="py-4 px-5">Dish</th>
                <th className="py-4 px-5">Category & Meta</th>
                <th className="py-4 px-5">Price / Portions</th>
                <th
                  onClick={toggleAvailabilitySort}
                  className="py-4 px-5 cursor-pointer select-none hover:text-stone-700 transition-colors group"
                  title="Click to sort: Unavailable First → In Stock First → Default"
                >
                  <div className="flex items-center gap-2">
                    <span>Live Availability</span>
                    {availabilitySort === "none" && (
                      <span className="p-1 rounded-md bg-stone-100 text-stone-400 group-hover:text-stone-600 transition-colors" title="Click to sort by stock availability">
                        <ArrowUpDown size={12} />
                      </span>
                    )}
                    {availabilitySort === "unavailable_first" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[9px] tracking-normal normal-case">
                        <ArrowDown size={11} className="text-rose-600" />
                        <span>Unavailable First</span>
                      </span>
                    )}
                    {availabilitySort === "available_first" && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[9px] tracking-normal normal-case">
                        <ArrowUp size={11} className="text-emerald-600" />
                        <span>In Stock First</span>
                      </span>
                    )}
                  </div>
                </th>
                <th className="py-4 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 text-xs">
              {displayMenu.map((item) => {
                const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;
                const minPrice = hasVariants
                  ? Math.min(...item.variants!.map((v) => Number(v.price) || 0))
                  : item.price;
                const maxPrice = hasVariants
                  ? Math.max(...item.variants!.map((v) => Number(v.price) || 0))
                  : item.price;

                return (
                  <tr key={item.id} className="hover:bg-[#faf9f6] transition">
                    {/* 1. Thumbnail + Dietary Dot + Title + Description */}
                    <td className="py-3.5 px-5 max-w-sm">
                      <div className="flex items-center gap-3">
                        {/* 48x48 Thumbnail */}
                        <div className="w-12 h-12 rounded-xl bg-stone-100 border border-stone-200 overflow-hidden shrink-0 flex items-center justify-center text-stone-400">
                          {item.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.image_url}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <UtensilsCrossed size={18} />
                          )}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {getDietaryBadge(item.dietary_type)}
                            <span className="font-black text-stone-900 text-sm truncate block leading-tight">
                              {item.name}
                            </span>
                          </div>
                          <span className="text-[11px] text-stone-400 font-medium block truncate mt-0.5 max-w-xs">
                            {item.description || "No description provided"}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* 2. Category & Meta */}
                    <td className="py-3.5 px-5">
                      <div className="flex flex-col gap-1 items-start">
                        <span className="bg-stone-100 text-stone-700 font-bold px-2.5 py-0.5 rounded-lg text-[11px]">
                          {item.category_name}
                        </span>
                        <div className="flex items-center gap-2 text-[10px] text-stone-400 font-medium">
                          {getSpiceBadge(item.spice_level)}
                          <span>•</span>
                          <span className="flex items-center gap-0.5">
                            <Clock size={11} />
                            {item.prep_time_mins || 15}m
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* 3. Price / Variants */}
                    <td className="py-3.5 px-5">
                      {hasVariants ? (
                        <div>
                          <span className="font-black text-stone-900 text-sm block">
                            ₹{minPrice} – ₹{maxPrice}
                          </span>
                          <span className="text-[10px] text-orange-600 font-black uppercase tracking-wider block mt-0.5">
                            {item.variants!.length} Sizes ({item.variants!.map((v) => v.name).join(", ")})
                          </span>
                        </div>
                      ) : (
                        <span className="font-black text-stone-900 text-sm">
                          ₹{item.price}
                        </span>
                      )}
                    </td>

                    {/* 4. Live Availability */}
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-2.5">
                        <button
                          onClick={() => toggleStock(item.id, item.is_available)}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                            item.is_available ? "bg-emerald-500" : "bg-stone-300"
                          }`}
                          title="Toggle availability"
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                              item.is_available ? "translate-x-6" : "translate-x-1"
                            }`}
                          />
                        </button>
                        <span
                          className={`text-[10px] font-black uppercase tracking-wider ${
                            item.is_available ? "text-emerald-700" : "text-stone-400"
                          }`}
                        >
                          {item.is_available ? "In Stock" : "Unavailable"}
                        </span>
                      </div>
                    </td>

                    {/* 5. Actions */}
                    <td className="py-3.5 px-5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => openEditModal(item)}
                          className="p-2 text-stone-500 hover:text-stone-900 hover:bg-stone-100 rounded-xl transition cursor-pointer"
                          title="Edit details"
                        >
                          <Edit size={16} />
                        </button>
                        <button
                          onClick={() => deleteMenuItem(item.id)}
                          className="p-2 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-xl transition cursor-pointer"
                          title="Delete dish"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {displayMenu.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-stone-400 font-bold">
                    No dishes found matching filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MODAL 1: ADD / EDIT DISH (Full-height mobile sheet) */}
      {/* ========================================================================= */}
      {isMenuModalOpen && (
        <div className="fixed inset-0 bg-stone-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4">
          <div className="bg-white w-full h-[100dvh] sm:h-auto sm:max-h-[90vh] sm:max-w-lg rounded-none sm:rounded-3xl shadow-2xl border-0 sm:border sm:border-stone-200 overflow-hidden animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200 flex flex-col">
            
            <div className="shrink-0 p-4 sm:p-5 border-b border-stone-100 flex justify-between items-center bg-[#faf9f6]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-black">
                  <UtensilsCrossed size={16} />
                </div>
                <h3 className="text-base font-black text-stone-900">
                  {editingItem ? "Edit Dish Recipe" : "Add New Menu Item"}
                </h3>
              </div>
              <button
                onClick={() => setIsMenuModalOpen(false)}
                className="w-9 h-9 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-500 hover:text-stone-800 flex items-center justify-center transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveMenu} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-4 sm:p-5 space-y-4 flex-1 overflow-y-auto">
              
              {/* Dish Title */}
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-stone-500 mb-1 ml-1">
                  Dish Title *
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Chicken Tikka Biryani"
                  value={menuForm.name}
                  onChange={(e) => setMenuForm({ ...menuForm, name: e.target.value })}
                  className="w-full px-4 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition"
                />
              </div>

              {/* Short Description */}
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-stone-500 mb-1 ml-1">
                  Short Description
                </label>
                <textarea
                  rows={2}
                  placeholder="Appetizing description of ingredients, spices, and preparation..."
                  value={menuForm.description}
                  onChange={(e) => setMenuForm({ ...menuForm, description: e.target.value })}
                  className="w-full px-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-medium text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition resize-none"
                />
              </div>

              {/* Dietary, Spice & Prep Time Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Dietary Type Segmented */}
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-stone-500 mb-1 ml-1">
                    Dietary
                  </label>
                  <div className="grid grid-cols-3 gap-1 bg-stone-100 p-1 rounded-xl">
                    {(["veg", "non_veg", "egg"] as const).map((diet) => {
                      const isSel = menuForm.dietary_type === diet;
                      return (
                        <button
                          key={diet}
                          type="button"
                          onClick={() => setMenuForm({ ...menuForm, dietary_type: diet })}
                          className={`py-1.5 rounded-lg text-[10px] font-black transition cursor-pointer flex items-center justify-center gap-1 ${
                            isSel ? "bg-white text-stone-900 shadow-2xs" : "text-stone-500"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              diet === "veg"
                                ? "bg-emerald-600"
                                : diet === "egg"
                                ? "bg-amber-500"
                                : "bg-rose-600"
                            }`}
                          />
                          <span>{diet === "veg" ? "Veg" : diet === "egg" ? "Egg" : "Non-Veg"}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Spice Level */}
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-stone-500 mb-1 ml-1">
                    Spice Level
                  </label>
                  <select
                    value={menuForm.spice_level}
                    onChange={(e) =>
                      setMenuForm({
                        ...menuForm,
                        spice_level: e.target.value as "none" | "mild" | "medium" | "spicy",
                      })
                    }
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition cursor-pointer"
                  >
                    <option value="none">Mild (No Chili)</option>
                    <option value="mild">🌶️ Mild</option>
                    <option value="medium">🌶️ Medium</option>
                    <option value="spicy">🌶️🌶️ Spicy</option>
                  </select>
                </div>

                {/* Prep Time */}
                <div>
                  <label className="block text-[11px] font-black uppercase tracking-wider text-stone-500 mb-1 ml-1">
                    Prep Time (min)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="120"
                    value={menuForm.prep_time_mins}
                    onChange={(e) =>
                      setMenuForm({
                        ...menuForm,
                        prep_time_mins: Number(e.target.value) || 15,
                      })
                    }
                    className="w-full px-3 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition"
                  />
                </div>
              </div>

              {/* Category Dropdown */}
              <div>
                <label className="block text-[11px] font-black uppercase tracking-wider text-stone-500 mb-1 ml-1">
                  Category *
                </label>
                <select
                  required
                  value={menuForm.category_id}
                  onChange={(e) => setMenuForm({ ...menuForm, category_id: e.target.value })}
                  className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-orange-500 transition cursor-pointer"
                >
                  <option value="" disabled>
                    Select Category
                  </option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Multiple Sizes / Portions Toggle */}
              <div className="bg-stone-50/80 p-3.5 rounded-2xl border border-stone-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-black text-stone-900 block">
                      Multiple Sizes / Portions
                    </span>
                    <span className="text-[10px] text-stone-400 font-medium">
                      Enable if dish is offered in Half, Full, Large, etc.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setMenuForm({ ...menuForm, hasVariants: !menuForm.hasVariants })
                    }
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                      menuForm.hasVariants ? "bg-orange-600" : "bg-stone-300"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                        menuForm.hasVariants ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>

                {menuForm.hasVariants ? (
                  <div className="space-y-2 pt-1 border-t border-stone-200/60">
                    {menuForm.variants.map((v, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="e.g. Half, Full, Regular"
                          value={v.name}
                          onChange={(e) => {
                            const updated = [...menuForm.variants];
                            updated[idx].name = e.target.value;
                            setMenuForm({ ...menuForm, variants: updated });
                          }}
                          className="flex-1 px-3 py-1.5 bg-white border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:border-orange-500"
                        />
                        <div className="relative w-28">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-stone-400 text-xs font-bold">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="1"
                            placeholder="Price"
                            value={v.price}
                            onChange={(e) => {
                              const updated = [...menuForm.variants];
                              updated[idx].price = e.target.value;
                              setMenuForm({ ...menuForm, variants: updated });
                            }}
                            className="w-full pl-6 pr-2 py-1.5 bg-white border border-stone-200 rounded-xl text-xs font-black text-stone-900 outline-none focus:border-orange-500"
                          />
                        </div>
                        {menuForm.variants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              setMenuForm({
                                ...menuForm,
                                variants: menuForm.variants.filter((_, i) => i !== idx),
                              });
                            }}
                            className="p-1.5 text-stone-400 hover:text-rose-600 rounded-lg transition cursor-pointer"
                            title="Remove size"
                          >
                            <X size={15} />
                          </button>
                        )}
                      </div>
                    ))}

                    <button
                      type="button"
                      onClick={() =>
                        setMenuForm({
                          ...menuForm,
                          variants: [...menuForm.variants, { name: "", price: "" }],
                        })
                      }
                      className="text-[11px] font-black text-orange-600 hover:text-orange-700 flex items-center gap-1 pt-1 cursor-pointer"
                    >
                      <Plus size={14} />
                      <span>Add Another Size</span>
                    </button>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-stone-500 mb-1 ml-1">
                      Price (₹) *
                    </label>
                    <input
                      required={!menuForm.hasVariants}
                      type="number"
                      min="1"
                      placeholder="e.g. 250"
                      value={menuForm.price}
                      onChange={(e) => setMenuForm({ ...menuForm, price: e.target.value })}
                      className="w-full px-4 py-2 bg-white border border-stone-200 rounded-xl text-xs font-black text-stone-900 outline-none focus:border-orange-500 transition"
                    />
                  </div>
                )}
              </div>

              {/* Dual Photo Input: Upload vs URL */}
              <div className="bg-stone-50/80 p-3.5 rounded-2xl border border-stone-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-black uppercase tracking-wider text-stone-500 block">
                    Dish Photo
                  </label>
                  <div className="flex items-center gap-1 bg-stone-200/60 p-0.5 rounded-lg text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setImageInputMode("upload")}
                      className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                        imageInputMode === "upload"
                          ? "bg-white text-stone-900 shadow-2xs"
                          : "text-stone-500"
                      }`}
                    >
                      Upload File
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageInputMode("url")}
                      className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                        imageInputMode === "url"
                          ? "bg-white text-stone-900 shadow-2xs"
                          : "text-stone-500"
                      }`}
                    >
                      Paste URL
                    </button>
                  </div>
                </div>

                {imageInputMode === "upload" ? (
                  <div>
                    <label className="flex flex-col items-center justify-center border-2 border-dashed border-stone-200 hover:border-orange-500 rounded-xl p-3 bg-white cursor-pointer transition">
                      {isUploadingImage ? (
                        <div className="flex items-center gap-2 text-xs font-bold text-orange-600">
                          <Loader2 size={16} className="animate-spin" />
                          <span>Uploading image...</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-xs font-bold text-stone-600">
                          <Upload size={16} className="text-orange-600" />
                          <span>Choose image from computer (PNG, JPG, WebP)</span>
                        </div>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                ) : (
                  <div>
                    <div className="relative">
                      <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={14} />
                      <input
                        type="url"
                        placeholder="https://images.unsplash.com/photo-..."
                        value={menuForm.image_url}
                        onChange={(e) => setMenuForm({ ...menuForm, image_url: e.target.value })}
                        className="w-full pl-8 pr-3 py-2 bg-white border border-stone-200 rounded-xl text-xs font-medium text-stone-900 outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>
                )}

                {imageUploadError && (
                  <p className="text-[11px] text-amber-600 font-bold">{imageUploadError}</p>
                )}

                {/* Preview Thumbnail */}
                {menuForm.image_url && (
                  <div className="flex items-center gap-3 pt-1">
                    <div className="w-14 h-14 rounded-xl border border-stone-200 overflow-hidden bg-stone-100 shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={menuForm.image_url}
                        alt="Preview"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-bold text-stone-700 block truncate">
                        {menuForm.image_url}
                      </span>
                      <button
                        type="button"
                        onClick={() => setMenuForm({ ...menuForm, image_url: "" })}
                        className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
                      >
                        Remove Photo
                      </button>
                    </div>
                  </div>
                )}
              </div>
              </div>

              {/* Sticky Footer Action Buttons */}
              <div className="shrink-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:p-5 border-t border-stone-200 bg-[#faf9f6] flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsMenuModalOpen(false)}
                  className="flex-1 py-3 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-orange-600 hover:bg-orange-700 text-white rounded-xl font-black text-xs uppercase tracking-wider shadow-md shadow-orange-600/20 transition cursor-pointer"
                >
                  {editingItem ? "Save Changes" : "Create Dish"}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: MANAGE CATEGORIES (Mobile Bottom Sheet) */}
      {/* ========================================================================= */}
      {isCategoriesModalOpen && (
        <div className="fixed inset-0 bg-stone-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl w-full sm:max-w-lg max-h-[92dvh] flex flex-col shadow-2xl border border-stone-200 overflow-hidden animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="p-5 border-b border-stone-100 flex justify-between items-center bg-[#faf9f6]">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-black">
                  <Layers size={16} />
                </div>
                <div>
                  <h3 className="text-base font-black text-stone-900 leading-tight">
                    Manage Menu Categories
                  </h3>
                  <p className="text-[11px] text-stone-400 font-medium">
                    Order categories using Up/Down arrows to control customer menu display order.
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCategoriesModalOpen(false)}
                className="p-1 rounded-full text-stone-400 hover:text-stone-800 transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-4 sm:p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-5 space-y-4 overflow-y-auto flex-1">
              
              {/* Add New Category Input */}
              <form onSubmit={handleAddCategory} className="flex gap-2">
                <input
                  type="text"
                  placeholder="New category name (e.g. Chef's Specials)..."
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  className="flex-1 px-4 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs font-bold text-stone-900 outline-none focus:bg-white focus:border-orange-500"
                />
                <button
                  type="submit"
                  disabled={categoryActionLoading || !newCategoryName.trim()}
                  className="px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:bg-stone-300 text-white rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
                >
                  Add
                </button>
              </form>

              {categoryError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs font-medium flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0 text-rose-600" />
                  <span>{categoryError}</span>
                </div>
              )}

              {/* Categories Reorderable List */}
              <div className="max-h-72 overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-2xl bg-[#faf9f6]/40">
                {categories.map((cat, idx) => {
                  const isEditingThis = editingCategory?.id === cat.id;

                  return (
                    <div
                      key={cat.id}
                      className="p-3 flex items-center justify-between gap-2 hover:bg-white transition"
                    >
                      {/* Left: Reorder Arrows & Name */}
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div className="flex flex-col gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveCategory(idx, "up")}
                            className="p-1 text-stone-400 hover:text-stone-900 disabled:opacity-20 rounded-md transition cursor-pointer"
                            title="Move Up"
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === categories.length - 1}
                            onClick={() => handleMoveCategory(idx, "down")}
                            className="p-1 text-stone-400 hover:text-stone-900 disabled:opacity-20 rounded-md transition cursor-pointer"
                            title="Move Down"
                          >
                            <ArrowDown size={13} />
                          </button>
                        </div>

                        <span className="text-stone-400 text-xs font-mono w-5 text-center">
                          {idx + 1}.
                        </span>

                        {isEditingThis ? (
                          <div className="flex items-center gap-1.5 flex-1">
                            <input
                              type="text"
                              value={editingCategory.name}
                              onChange={(e) =>
                                setEditingCategory({ ...editingCategory, name: e.target.value })
                              }
                              className="px-2.5 py-1 bg-white border border-orange-500 rounded-lg text-xs font-bold text-stone-900 outline-none flex-1"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => handleRenameCategory(cat.id, editingCategory.name)}
                              className="p-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 cursor-pointer"
                              title="Save"
                            >
                              <Check size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCategory(null)}
                              className="p-1.5 bg-stone-100 text-stone-500 rounded-lg hover:bg-stone-200 cursor-pointer"
                              title="Cancel"
                            >
                              <X size={13} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs font-bold text-stone-900 truncate">
                            {cat.name}
                          </span>
                        )}
                      </div>

                      {/* Right: Actions */}
                      {!isEditingThis && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingCategory({ id: cat.id, name: cat.name })}
                            className="p-1.5 text-stone-400 hover:text-stone-900 hover:bg-stone-100 rounded-lg transition cursor-pointer"
                            title="Rename"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(cat.id, cat.name)}
                            className="p-1.5 text-stone-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                            title="Delete category"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 text-right">
                <button
                  type="button"
                  onClick={() => setIsCategoriesModalOpen(false)}
                  className="px-5 py-2.5 bg-stone-900 hover:bg-black text-white rounded-xl text-xs font-black uppercase tracking-wider transition cursor-pointer"
                >
                  Done
                </button>
              </div>

            </div>

          </div>
        </div>
      )}

      {/* MODAL 3: VIEW-ONLY PUBLIC MENU QR (Mobile Bottom Sheet) */}
      {/* ========================================================================= */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-stone-950/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:pb-6 max-h-[92dvh] overflow-y-auto shadow-2xl border border-stone-200 animate-in slide-in-from-bottom-6 sm:zoom-in-95">
            
            {/* Modal Header */}
            <div className="flex justify-between items-center mb-4 pb-2 border-b border-stone-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center">
                  <QrCode size={18} />
                </div>
                <h3 className="text-base font-black text-stone-900">
                  View-Only Menu QR Standee
                </h3>
              </div>
              <button
                onClick={() => setShowQrModal(false)}
                className="p-1.5 rounded-full hover:bg-stone-100 text-stone-400 hover:text-stone-700 transition cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-stone-500 font-medium mb-4 leading-relaxed">
              Print or display this scannable QR code at your entrance, waiting lobby, window stickers, or takeout flyers for contactless menu browsing without table ordering.
            </p>

            {/* QR Code Graphic Container */}
            <div className="bg-[#faf9f6] p-6 rounded-3xl border border-stone-200/80 flex flex-col items-center justify-center text-center mb-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrImageUrl}
                alt="View-Only Menu QR Code"
                width={200}
                height={200}
                className="rounded-2xl border-2 border-white shadow-md bg-white p-2 mb-3"
              />
              <span className="text-xs font-black text-stone-900">
                Public View-Only Menu
              </span>
              <span className="text-[10px] text-stone-400 font-mono mt-0.5 max-w-xs truncate">
                {menuQrUrl}
              </span>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 gap-2 mb-2">
              <button
                onClick={handleDownloadQr}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-xs font-black shadow-xs shadow-orange-600/20 transition cursor-pointer"
              >
                <Download size={14} />
                <span>Download PNG</span>
              </button>

              <button
                onClick={handleCopyLink}
                className="flex items-center justify-center gap-1.5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                <Copy size={14} />
                <span>{copiedLink ? "Link Copied!" : "Copy Link"}</span>
              </button>
            </div>

            <a
              href={menuQrUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center justify-center gap-1 text-[11px] text-stone-500 hover:text-orange-600 font-bold py-1.5 text-center transition"
            >
              <span>Test /menu in New Tab</span>
              <ExternalLink size={12} />
            </a>
          </div>
        </div>
      )}

    </div>
  );
}
