"use client";

import { useEffect, useState, useRef } from "react";
import {
  Search,
  ShoppingBag,
  X,
  Plus,
  Minus,
  Info,
  ReceiptText,
  BellRing,
  CheckCircle2,
  ChevronRight,
  Flame,
  Leaf,
  Loader2,
  LayoutGrid,
  ChevronDown,
  Check,
  Clock,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";
import { useCart } from "@/context/CartContext";
import { Dish } from "@/types/cart";
import { getApiUrl, sortMenuItems } from "@/lib/utils";
import { PollGuard } from "@/lib/pollGuard";

function DishImage({
  src,
  alt,
  className = "w-full h-full object-cover",
  aspect = "thumb",
  category,
}: {
  src?: string | null;
  alt: string;
  className?: string;
  aspect?: "thumb" | "card" | "banner";
  category?: string;
}) {
  const [error, setError] = useState(false);

  if (!src || error) {
    if (aspect === "thumb") {
      return (
        <div className="w-full h-full bg-gradient-to-br from-stone-100 via-stone-50 to-stone-200/60 rounded-2xl border border-stone-200/60 flex flex-col items-center justify-center text-stone-300 select-none">
          <div className="w-9 h-9 rounded-xl bg-white/90 shadow-2xs flex items-center justify-center text-stone-400">
            <UtensilsCrossed size={18} className="text-stone-400" />
          </div>
        </div>
      );
    }
    if (aspect === "card") {
      return (
        <div className="w-full h-full bg-gradient-to-br from-stone-100 via-stone-50 to-stone-200/60 flex flex-col items-center justify-center text-stone-300 group-hover:scale-105 transition-transform duration-500 select-none">
          <div className="w-12 h-12 rounded-2xl bg-white/90 shadow-xs flex items-center justify-center text-stone-400">
            <UtensilsCrossed size={22} className="text-stone-400" />
          </div>
          {category && (
            <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider mt-2 px-2 text-center truncate max-w-full">
              {category}
            </span>
          )}
        </div>
      );
    }
    return (
      <div className="w-full h-full bg-gradient-to-br from-stone-100 via-stone-50 to-stone-200/70 flex flex-col items-center justify-center text-stone-400 py-6 select-none">
        <div className="w-16 h-16 rounded-2xl bg-white shadow-xs flex items-center justify-center mb-2 text-stone-400">
          <UtensilsCrossed size={30} className="text-stone-400" />
        </div>
        <span className="text-xs font-black uppercase tracking-wider text-stone-500">
          {category || "Chef's Special"}
        </span>
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => setError(true)}
    />
  );
}

export default function MenuPage() {
  const { cart, addToCart, updateQuantity, updateNotes, cartCount, isLoaded, tableNumber } =
    useCart();

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedDish, setSelectedDish] = useState<Dish | null>(null);
  const [dishNotes, setDishNotes] = useState("");

  const [categories, setCategories] = useState<string[]>(["All"]);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Waiter call state & feedback
  const [isCallingWaiter, setIsCallingWaiter] = useState(false);
  const [waiterNotified, setWaiterNotified] = useState(false);

  // Veg only filter toggle
  const [vegOnly, setVegOnly] = useState(false);

  // Category dropdown state
  const [isCategoryOpen, setIsCategoryOpen] = useState(false);
  const categoryDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent | TouchEvent) {
      if (
        categoryDropdownRef.current &&
        !categoryDropdownRef.current.contains(event.target as Node)
      ) {
        setIsCategoryOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsCategoryOpen(false);
      }
    }

    if (isCategoryOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("touchstart", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isCategoryOpen]);

  const isParcel = Number(tableNumber) > 100;
  const [sheetIsParcel, setSheetIsParcel] = useState(false);
  const [selectedVariant, setSelectedVariant] = useState<string>("");
  const prevDishIdRef = useRef<number | null>(null);

  // Initialize variant and reset state ONLY when opening a fresh dish
  useEffect(() => {
    if (selectedDish) {
      if (prevDishIdRef.current !== selectedDish.id) {
        prevDishIdRef.current = selectedDish.id;
        if (selectedDish.variants && selectedDish.variants.length > 0) {
          setSelectedVariant(selectedDish.variants[0].name);
        } else {
          setSelectedVariant("");
        }
        setSheetIsParcel(false);
        setDishNotes("");
      }
    } else {
      prevDishIdRef.current = null;
      setSelectedVariant("");
      setSheetIsParcel(false);
      setDishNotes("");
    }
  }, [selectedDish]);

  // Sync existing notes from cart if this exact item/variant/parcel is already in cart
  useEffect(() => {
    if (selectedDish) {
      const item = cart.find(
        (i) =>
          i.id === selectedDish.id &&
          Boolean(i.is_parcel) === Boolean(sheetIsParcel) &&
          (i.variant_name || "") === (selectedVariant || "")
      );
      if (item?.notes) {
        setDishNotes(item.notes);
      }
    }
  }, [selectedDish?.id, sheetIsParcel, selectedVariant]);

  const handleNotesChange = (text: string) => {
    setDishNotes(text);
    if (selectedDish) {
      const inCart = cart.find(
        (i) =>
          i.id === selectedDish.id &&
          Boolean(i.is_parcel) === Boolean(sheetIsParcel) &&
          (i.variant_name || "") === (selectedVariant || "")
      );
      if (inCart) {
        updateNotes(selectedDish.id, text, sheetIsParcel, selectedVariant || undefined);
      }
    }
  };

  const currentVariant = selectedDish?.variants?.find((v) => v.name === selectedVariant);
  const currentPrice = currentVariant ? Number(currentVariant.price) : Number(selectedDish?.price || 0);

  const handleAddFromSheet = () => {
    if (!selectedDish) return;
    addToCart(
      selectedDish,
      sheetIsParcel,
      0,
      dishNotes.trim(),
      selectedVariant || undefined,
      currentPrice
    );
  };

  const callWaiter = async () => {
    if (isCallingWaiter || waiterNotified) return;
    setIsCallingWaiter(true);

    try {
      const apiUrl =
        getApiUrl();
      const res = await fetch(`${apiUrl}/menu/call-waiter`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tableNumber }),
      });
      if (res.ok) {
        setWaiterNotified(true);
        setTimeout(() => setWaiterNotified(false), 5000);
      }
    } catch (err) {
      console.error("Error calling waiter", err);
    } finally {
      setIsCallingWaiter(false);
    }
  };

  useEffect(() => {
    const menuGuard = new PollGuard();
    const fetchMenuData = async () => {
      const token = menuGuard.beginPoll(true);
      if (token === null) return;
      try {
        const apiUrl = getApiUrl();

        const [categoryRes, menuRes] = await Promise.all([
          fetch(`${apiUrl}/menu/categories`, { cache: "no-store" }),
          fetch(`${apiUrl}/menu/items`, { cache: "no-store" }),
        ]);
        if (!categoryRes.ok) throw new Error("Failed to fetch categories");
        if (!menuRes.ok) throw new Error("Failed to fetch menu items");
        const [categoryData, menuData] = await Promise.all([
          categoryRes.json(),
          menuRes.json(),
        ]);
        if (!menuGuard.shouldApply(token, true)) return;

        const categoryNames = categoryData.categories.map((c: any) => c.name);
        setCategories(["All", ...categoryNames]);
        setDishes(menuData.menuItems);
      } catch (error) {
        console.error("Error fetching menu:", error);
        setError("Failed to load the menu. Please try again later.");
      } finally {
        setLoading(false);
      }
    };

    fetchMenuData();
    const interval = setInterval(fetchMenuData, 6000);
    return () => {
      menuGuard.invalidate();
      clearInterval(interval);
    };
  }, []);

  // Sync category from URL parameter (e.g. ?category=Desserts for upsells)
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const catParam = params.get("category");
      if (catParam) {
        setSelectedCategory(catParam);
      }
    }
  }, []);

  const getDishDietary = (dish: Dish) => {
    if (dish.dietary_type) return dish.dietary_type;
    if (dish.dietaryType) return dish.dietaryType;
    if (dish.isVeg !== undefined) return dish.isVeg ? "veg" : "non_veg";
    return dish.category?.toLowerCase().includes("non veg") ? "non_veg" : "veg";
  };

  const filteredDishes = sortMenuItems(
    dishes.filter((dish) => {
      const matchesSearch =
        dish.name.toLowerCase().includes(search.toLowerCase()) ||
        (dish.description && dish.description.toLowerCase().includes(search.toLowerCase()));
      
      const matchesCategory =
        selectedCategory === "All" || dish.category === selectedCategory;

      const dietary = getDishDietary(dish);
      const matchesVeg = !vegOnly || dietary === "veg";

      return matchesSearch && matchesCategory && matchesVeg;
    })
  );

  const getCategoryCount = (cat: string) => {
    return dishes.filter((dish) => {
      const matchesSearch =
        dish.name.toLowerCase().includes(search.toLowerCase()) ||
        (dish.description && dish.description.toLowerCase().includes(search.toLowerCase()));
      const dietary = getDishDietary(dish);
      const matchesVeg = !vegOnly || dietary === "veg";
      const matchesCategory = cat === "All" || dish.category === cat;
      return matchesSearch && matchesCategory && matchesVeg;
    }).length;
  };

  const getDishQuantity = (dishId: number, parcelMode?: boolean, variantName?: string) => {
    return cart
      .filter((item) => {
        const matchId = item.id === dishId;
        const matchParcel = parcelMode === undefined || Boolean(item.is_parcel) === Boolean(parcelMode);
        const matchVariant = variantName === undefined || (item.variant_name || "") === (variantName || "");
        return matchId && matchParcel && matchVariant;
      })
      .reduce((sum, item) => sum + item.quantity, 0);
  };

  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#faf9f6] flex flex-col items-center justify-center text-stone-900 font-sans p-6">
        <div className="w-14 h-14 rounded-2xl bg-orange-100 flex items-center justify-center text-orange-600 mb-4 animate-bounce">
          <Loader2 size={28} className="animate-spin" />
        </div>
        <h2 className="text-xl font-black tracking-tight text-stone-800">Preparing Delicious Menu</h2>
        <p className="text-stone-400 text-xs font-bold uppercase tracking-wider mt-1">Syncing with kitchen...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-[#faf9f6]">
        <div className="bg-white p-8 rounded-3xl border border-red-200 shadow-sm max-w-sm w-full">
          <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <X size={24} />
          </div>
          <h3 className="text-lg font-black text-stone-900 mb-1">Unable to Load Menu</h3>
          <p className="text-stone-500 text-xs mb-6">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="w-full bg-stone-900 hover:bg-stone-800 text-white py-3 rounded-xl font-bold text-xs uppercase tracking-wider"
          >
            Retry Loading
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf9f6] text-stone-900 pb-36 font-sans selection:bg-orange-500/20">
      
      {/* Toast Notification for Waiter Call */}
      {waiterNotified && (
        <div className="fixed top-4 left-4 right-4 z-50 flex justify-center animate-in slide-in-from-top-4 duration-300">
          <div className="bg-stone-900 text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-stone-700 max-w-sm w-full">
            <CheckCircle2 size={20} className="text-emerald-400 shrink-0" />
            <div className="flex-1">
              <p className="text-xs font-bold">Waiter Alerted!</p>
              <p className="text-[11px] text-stone-400">A service member has been assigned to your table.</p>
            </div>
            <button onClick={() => setWaiterNotified(false)} className="text-stone-400 hover:text-white">
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-[#faf9f6]/95 backdrop-blur-md px-4 sm:px-6 py-4 border-b border-stone-200/60 flex items-center justify-between transition-all">
        <div className="flex items-center gap-3">
          <Link href="/" className="group">
            <div className="w-10 h-10 rounded-2xl bg-white border border-stone-200 flex items-center justify-center text-stone-700 shadow-2xs group-hover:bg-stone-100 transition">
              <span className="text-lg font-black leading-none">🍽️</span>
            </div>
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-stone-900 leading-none">
              Foodie Menu
            </h1>
            <div className="flex items-center gap-2 mt-1">
              <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                isParcel ? "bg-purple-100 text-purple-700" : "bg-orange-100 text-orange-700"
              }`}>
                <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                {isParcel ? `Takeaway #${Number(tableNumber) - 100}` : `Table #${tableNumber}`}
              </span>
              <span className="text-stone-400 text-[10px] font-medium hidden sm:inline">• Live Ordering</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Call Waiter Action Button */}
          {!isParcel && (
            <button
              onClick={callWaiter}
              disabled={isCallingWaiter || waiterNotified}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs transition-all border active:scale-95 ${
                waiterNotified
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50 hover:text-stone-900 shadow-2xs"
              }`}
            >
              {isCallingWaiter ? (
                <Loader2 size={15} className="animate-spin text-orange-600" />
              ) : waiterNotified ? (
                <CheckCircle2 size={15} className="text-emerald-600" />
              ) : (
                <BellRing size={15} className="text-orange-600" />
              )}
              <span className="hidden sm:inline">
                {waiterNotified ? "Notified" : "Call Waiter"}
              </span>
            </button>
          )}

          {/* Quick Bill Link */}
          <Link href={`/customer/getbill?table=${tableNumber}`}>
            <button className="flex items-center gap-1.5 bg-orange-600 hover:bg-orange-700 text-white px-3.5 py-2 rounded-xl font-black text-xs shadow-xs transition-all active:scale-95 shrink-0">
              <ReceiptText size={15} />
              <span>Bill</span>
            </button>
          </Link>
        </div>
      </header>

      {/* Search & Dietary Filter Section */}
      <div className="px-4 sm:px-6 pt-4 pb-2 max-w-6xl mx-auto">
        <div className="flex gap-2.5 items-center">
          <div className="relative flex-1">
            <Search
              className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
              size={18}
            />
            <input
              type="text"
              placeholder="Search delicious starters, biryanis, breads..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-11 pr-10 py-3 rounded-2xl bg-white border border-stone-200/80 shadow-2xs focus:border-orange-500 focus:bg-white focus:outline-none text-sm font-medium text-stone-900 placeholder:text-stone-400 transition"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 p-1"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {/* Pure Veg Toggle Chip */}
          <button
            onClick={() => setVegOnly(!vegOnly)}
            className={`flex items-center gap-1.5 px-3.5 py-3 rounded-2xl border font-black text-xs transition-all active:scale-95 shrink-0 ${
              vegOnly
                ? "bg-emerald-600 text-white border-emerald-600 shadow-sm shadow-emerald-600/20"
                : "bg-white text-stone-600 border-stone-200/80 hover:bg-stone-50"
            }`}
          >
            <div className={`w-3.5 h-3.5 border rounded-xs flex items-center justify-center ${vegOnly ? "border-white" : "border-emerald-600"}`}>
              <div className={`w-1.5 h-1.5 rounded-full ${vegOnly ? "bg-white" : "bg-emerald-600"}`} />
            </div>
            <span className="hidden sm:inline">Pure Veg</span>
          </button>
        </div>
      </div>

      {/* Category Dropdown Bar (Sticky) */}
      <div className="sticky top-[73px] z-25 bg-[#faf9f6]/95 backdrop-blur-md py-2.5 border-b border-stone-200/50">
        <div className="px-4 sm:px-6 max-w-6xl mx-auto relative" ref={categoryDropdownRef}>
          <button
            type="button"
            onClick={() => setIsCategoryOpen(!isCategoryOpen)}
            className={`w-full flex items-center justify-between px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl border transition-all cursor-pointer select-none ${
              selectedCategory !== "All"
                ? "bg-orange-50/80 border-orange-300 text-orange-950 shadow-xs shadow-orange-500/10"
                : "bg-white border-stone-200/90 text-stone-800 shadow-2xs hover:border-stone-300"
            }`}
            aria-expanded={isCategoryOpen}
            aria-label="Filter menu by category"
          >
            {/* Left: Category Icon + Label + Current Selection + Count */}
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  selectedCategory !== "All"
                    ? "bg-orange-500 text-white shadow-xs"
                    : "bg-stone-100 text-stone-500"
                }`}
              >
                <LayoutGrid size={15} />
              </div>

              <div className="flex items-center gap-1.5 min-w-0 truncate text-left">
                <span className="text-[11px] font-bold uppercase tracking-wider text-stone-400 shrink-0">
                  Category:
                </span>
                <span className="text-sm font-black text-stone-900 truncate">
                  {selectedCategory === "All" ? "All Categories" : selectedCategory}
                </span>
                <span className="text-xs font-bold text-stone-400 shrink-0">
                  ({filteredDishes.length})
                </span>
              </div>
            </div>

            {/* Right: Quick Reset (if filtered) + Chevron */}
            <div className="flex items-center gap-1.5 shrink-0 pl-2">
              {selectedCategory !== "All" && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedCategory("All");
                  }}
                  className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-orange-200/70 hover:bg-orange-200 text-orange-900 transition flex items-center gap-1 cursor-pointer"
                  title="Reset to All"
                >
                  <span>Reset</span>
                  <X size={12} />
                </span>
              )}
              <div className="w-6 h-6 flex items-center justify-center text-stone-400">
                <ChevronDown
                  size={18}
                  className={`transition-transform duration-200 ${
                    isCategoryOpen ? "rotate-180 text-orange-600" : ""
                  }`}
                />
              </div>
            </div>
          </button>

          {/* Custom Dropdown Menu Panel */}
          {isCategoryOpen && (
            <div className="absolute left-4 right-4 sm:left-6 sm:right-6 mt-2 bg-white rounded-2xl border border-stone-200 shadow-xl shadow-stone-900/10 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
              <div className="p-2.5 border-b border-stone-100 bg-stone-50/60 flex items-center justify-between text-xs font-bold text-stone-500 px-3.5">
                <span>Select Menu Category</span>
                <span className="text-[11px] text-stone-400 font-medium">
                  {categories.length - 1} categories
                </span>
              </div>

              <div className="max-h-72 overflow-y-auto p-1.5 divide-y divide-stone-50">
                {categories.map((cat) => {
                  const isSelected = selectedCategory === cat;
                  const count = getCategoryCount(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        setIsCategoryOpen(false);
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
                          {cat === "All" ? "All Categories" : cat}
                        </span>
                      </div>

                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0 ml-2 ${
                          isSelected
                            ? "bg-orange-200/70 text-orange-900"
                            : "bg-stone-100 text-stone-500"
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
      </div>

      {/* Menu Dishes Grid */}
      <div className="px-4 sm:px-6 pt-4 max-w-6xl mx-auto">

        {filteredDishes.length === 0 ? (
          <div className="py-20 text-center bg-white rounded-3xl border border-stone-200/80 p-8">
            <div className="w-16 h-16 rounded-full bg-stone-100 flex items-center justify-center mx-auto mb-3 text-stone-400">
              <Search size={28} />
            </div>
            <h3 className="text-base font-black text-stone-800">No matching dishes</h3>
            <p className="text-stone-500 text-xs mt-1 max-w-xs mx-auto">
              We couldn't find anything matching your search. Try adjusting filters or searching a different term.
            </p>
            {(search || vegOnly || selectedCategory !== "All") && (
              <button
                onClick={() => {
                  setSearch("");
                  setVegOnly(false);
                  setSelectedCategory("All");
                }}
                className="mt-4 px-4 py-2 bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-bold rounded-xl transition"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* 1. Mobile Horizontal List (< 768px - Swiggy/Zomato style) */}
            <div className="flex flex-col gap-3 md:hidden">
              {filteredDishes.map((dish) => {
                const quantity = getDishQuantity(dish.id);
                const cartItem = cart.find((i) => i.id === dish.id);
                const hasVariants = Boolean(dish.variants && dish.variants.length > 0);
                const minPrice = hasVariants
                  ? Math.min(...dish.variants!.map((v) => Number(v.price) || 0))
                  : dish.price;

                return (
                  <div
                    key={dish.id}
                    onClick={() => setSelectedDish(dish)}
                    className={`bg-white rounded-2xl p-3.5 border border-stone-200/80 shadow-xs flex items-center justify-between gap-3 active:scale-[0.99] transition-all cursor-pointer ${
                      dish.isAvailable === false ? "opacity-60 bg-stone-50/60" : "hover:border-stone-300"
                    }`}
                  >
                    {/* Left Column (flex-1 min-w-0 pr-2) */}
                    <div className="flex-1 min-w-0 pr-2">
                      {/* Dietary Indicator + Category */}
                      <div className="flex items-center gap-2 mb-1">
                        {(() => {
                          const diet = getDishDietary(dish);
                          if (diet === "veg") {
                            return (
                              <div className="w-3.5 h-3.5 border border-emerald-600 rounded-xs flex items-center justify-center shrink-0 bg-white" title="Vegetarian">
                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                              </div>
                            );
                          }
                          if (diet === "egg") {
                            return (
                              <div className="w-3.5 h-3.5 border border-amber-600 rounded-xs flex items-center justify-center shrink-0 bg-white" title="Contains Egg">
                                <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              </div>
                            );
                          }
                          return (
                            <div className="w-3.5 h-3.5 border border-rose-600 rounded-xs flex items-center justify-center shrink-0 bg-white" title="Non-Vegetarian">
                              <div className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                            </div>
                          );
                        })()}
                        {dish.category && (
                          <span className="text-[10px] font-bold text-stone-400 uppercase tracking-wider truncate">
                            {dish.category}
                          </span>
                        )}
                      </div>

                      {/* Dish Name */}
                      <h3 className="font-bold text-gray-900 text-[15px] leading-snug line-clamp-1">
                        {dish.name}
                      </h3>

                      {/* Price / Multi-size */}
                      {hasVariants ? (
                        <p className="font-black text-gray-900 text-sm mt-0.5">
                          From ₹{minPrice}
                          <span className="text-[10px] text-orange-600 font-bold ml-1.5">
                            ({dish.variants!.length} sizes)
                          </span>
                        </p>
                      ) : (
                        <p className="font-black text-gray-900 text-sm mt-0.5">
                          ₹{dish.price}
                        </p>
                      )}

                      {/* Short 2-line Description */}
                      <p className="text-xs text-gray-500 line-clamp-2 mt-1 leading-relaxed font-normal">
                        {dish.description ||
                          "Authentic chef's recipe made with fresh ingredients and signature spices."}
                      </p>

                      {/* Note indicator if note added */}
                      {cartItem?.notes && (
                        <p className="text-[10px] text-orange-600 font-bold mt-1.5 truncate">
                          Note: {cartItem.notes}
                        </p>
                      )}
                    </div>

                    {/* Right Column (relative w-[108px] h-[108px] shrink-0) */}
                    <div className="relative w-[108px] h-[108px] shrink-0 mb-2">
                      <div className="w-full h-full rounded-2xl overflow-hidden bg-stone-100">
                        <DishImage
                          src={dish.image}
                          alt={dish.name}
                          aspect="thumb"
                          category={dish.category}
                          className="w-full h-full object-cover rounded-2xl bg-stone-100"
                        />
                      </div>

                      {/* Overlapping ADD / Stepper / Out of Stock */}
                      <div
                        className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 w-[88px] shadow-md z-10"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {dish.isAvailable === false ? (
                          <div className="bg-rose-50 border border-rose-200 text-rose-600 font-black text-[9px] py-1.5 rounded-xl uppercase tracking-wider text-center select-none shadow-xs">
                            Sold Out
                          </div>
                        ) : hasVariants ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDish(dish);
                            }}
                            className="w-full bg-orange-600 hover:bg-orange-700 text-white font-black text-xs py-1.5 rounded-xl shadow-md shadow-orange-600/25 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Plus size={13} strokeWidth={3} />
                            <span>{quantity > 0 ? `${quantity} in Cart` : "ADD"}</span>
                          </button>
                        ) : quantity === 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              addToCart(dish);
                            }}
                            className="w-full bg-orange-600 hover:bg-orange-700 text-white font-black text-xs py-1.5 rounded-xl shadow-md shadow-orange-600/25 active:scale-95 transition-all flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Plus size={13} strokeWidth={3} />
                            <span>ADD</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between bg-stone-900 text-white rounded-xl p-0.5 shadow-md shadow-stone-900/25">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateQuantity(dish.id, -1);
                              }}
                              className="p-1 hover:bg-stone-800 rounded-lg transition-colors active:scale-90 text-stone-200 cursor-pointer"
                            >
                              <Minus size={13} strokeWidth={3} />
                            </button>
                            <span className="font-black text-xs text-white px-1">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateQuantity(dish.id, 1);
                              }}
                              className="p-1 hover:bg-stone-800 rounded-lg transition-colors active:scale-90 text-stone-200 cursor-pointer"
                            >
                              <Plus size={13} strokeWidth={3} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 2. Desktop & Tablet Grid (>= 768px) */}
            <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {filteredDishes.map((dish) => {
                const quantity = getDishQuantity(dish.id);
                const hasVariants = Boolean(dish.variants && dish.variants.length > 0);
                const minPrice = hasVariants
                  ? Math.min(...dish.variants!.map((v) => Number(v.price) || 0))
                  : dish.price;
                const diet = getDishDietary(dish);

                return (
                  <div
                    key={dish.id}
                    onClick={() => setSelectedDish(dish)}
                    className="bg-white rounded-3xl p-3.5 border border-stone-200/70 shadow-xs hover:shadow-md hover:border-stone-300 transition-all flex flex-col justify-between group cursor-pointer"
                  >
                    <div>
                      {/* Dish Image Container */}
                      <div className="relative rounded-2xl overflow-hidden mb-3 aspect-4/3 bg-stone-100">
                        <DishImage
                          src={dish.image}
                          alt={dish.name}
                          aspect="card"
                          category={dish.category}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />

                        {/* Dietary Tag Badge */}
                        <div className="absolute top-2.5 left-2.5 bg-white/95 backdrop-blur-md px-2 py-1 rounded-lg flex items-center gap-1.5 shadow-xs">
                          {diet === "veg" ? (
                            <div className="w-3 h-3 border border-emerald-600 rounded-xs flex items-center justify-center">
                              <div className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            </div>
                          ) : diet === "egg" ? (
                            <div className="w-3 h-3 border border-amber-600 rounded-xs flex items-center justify-center">
                              <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                            </div>
                          ) : (
                            <div className="w-3 h-3 border border-rose-600 rounded-xs flex items-center justify-center">
                              <div className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                            </div>
                          )}
                          <span className="text-[10px] font-black uppercase tracking-wider text-stone-700">
                            {diet === "veg" ? "Veg" : diet === "egg" ? "Egg" : "Non-Veg"}
                          </span>
                        </div>

                        {/* Sold Out Badge */}
                        {dish.isAvailable === false && (
                          <div className="absolute top-2.5 right-2.5 bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md shadow-sm">
                            Out of Stock
                          </div>
                        )}

                        {/* Category tag */}
                        <div className="absolute bottom-2.5 left-2.5 bg-stone-900/80 backdrop-blur-md px-2.5 py-0.5 rounded-md text-[9px] font-bold text-white shadow-xs">
                          {dish.category}
                        </div>
                      </div>

                      {/* Content */}
                      <div className="px-1">
                        <div className="flex items-start justify-between gap-2 mb-1">
                          <h3 className="text-base font-black text-stone-900 leading-snug group-hover:text-orange-600 transition-colors line-clamp-1">
                            {dish.name}
                          </h3>
                        </div>

                        <p className="text-stone-500 text-xs line-clamp-2 leading-relaxed mb-3 min-h-8">
                          {dish.description ||
                            "Authentic chef's recipe made with fresh ingredients and signature spices."}
                        </p>
                      </div>
                    </div>

                    {/* Price & Action Row */}
                    <div className="px-1 pt-3 border-t border-stone-100 flex items-center justify-between gap-2 mt-auto">
                      <div>
                        {hasVariants ? (
                          <div>
                            <span className="text-lg font-black text-stone-900 block leading-tight">
                              From ₹{minPrice}
                            </span>
                            <span className="text-[10px] text-orange-600 font-bold block mt-0.5">
                              {dish.variants!.length} sizes
                            </span>
                          </div>
                        ) : (
                          <span className="text-lg font-black text-stone-900">
                            ₹{dish.price}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDish(dish);
                          }}
                          className="p-2 text-stone-400 hover:text-stone-700 hover:bg-stone-50 rounded-xl transition-colors cursor-pointer"
                          title="Dish details & chef notes"
                        >
                          <Info size={16} />
                        </button>

                        {dish.isAvailable === false ? (
                          <span className="bg-rose-50 border border-rose-200 text-rose-600 font-black text-[10px] px-2.5 py-2 rounded-xl uppercase tracking-wider select-none">
                            Sold Out
                          </span>
                        ) : hasVariants ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDish(dish);
                            }}
                            className="bg-orange-600 hover:bg-orange-700 text-white font-black text-xs px-3.5 py-2.5 rounded-xl shadow-xs hover:shadow-md hover:shadow-orange-600/20 active:scale-90 transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <Plus size={14} strokeWidth={3} />
                            <span>{quantity > 0 ? `${quantity} in Cart` : "ADD"}</span>
                          </button>
                        ) : quantity === 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              addToCart(dish);
                            }}
                            className="bg-orange-600 hover:bg-orange-700 text-white font-black text-xs px-3.5 py-2.5 rounded-xl shadow-xs hover:shadow-md hover:shadow-orange-600/20 active:scale-90 transition-all flex items-center gap-1 cursor-pointer"
                          >
                            <Plus size={14} strokeWidth={3} />
                            <span>ADD</span>
                          </button>
                        ) : (
                          <div className="flex items-center bg-stone-900 text-white rounded-xl p-0.5 shadow-md shadow-stone-900/20">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateQuantity(dish.id, -1);
                              }}
                              className="p-1.5 hover:bg-stone-800 rounded-lg transition-colors active:scale-90 text-stone-200 cursor-pointer"
                            >
                              <Minus size={14} strokeWidth={3} />
                            </button>
                            <span className="w-6 text-center font-black text-xs text-white">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                updateQuantity(dish.id, 1);
                              }}
                              className="p-1.5 hover:bg-stone-800 rounded-lg transition-colors active:scale-90 text-stone-200 cursor-pointer"
                            >
                              <Plus size={14} strokeWidth={3} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Floating Bottom Cart Pill (hidden when Bottom Sheet is open) */}
      {isLoaded && cartCount > 0 && !selectedDish && (
        <div className="fixed bottom-5 left-4 right-4 z-40 flex justify-center animate-in slide-in-from-bottom-5 duration-300">
          <Link
            href={`/customer/cart?table=${tableNumber}`}
            className="flex items-center justify-between w-full max-w-md bg-stone-900 hover:bg-black text-white px-5 py-3.5 rounded-2xl shadow-xl shadow-stone-900/30 border border-stone-800 active:scale-98 transition-all group"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-600 flex items-center justify-center text-white font-black text-sm shadow-sm">
                <ShoppingBag size={18} />
              </div>
              <div className="flex flex-col text-left">
                <span className="text-xs font-black leading-none text-white">
                  {cartCount} {cartCount === 1 ? "Item" : "Items"} in Cart
                </span>
                <span className="text-[11px] font-bold text-orange-400 mt-1 leading-none">
                  Total: ₹{cartTotal}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5 bg-white/10 group-hover:bg-white/20 px-3.5 py-2 rounded-xl text-xs font-black transition">
              <span>View Order</span>
              <ChevronRight size={15} className="group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        </div>
      )}

      {/* 3. Dish Detail Bottom Sheet / Modal (Slide-up on mobile, centered modal on desktop) */}
      {selectedDish && (
        <div
          className="fixed inset-0 bg-stone-950/60 backdrop-blur-sm z-50 flex items-end md:items-center justify-center p-0 md:p-4 animate-in fade-in duration-200"
          onClick={() => setSelectedDish(null)}
        >
          <div
            className="bg-white w-full md:max-w-md rounded-t-[2rem] md:rounded-3xl shadow-2xl border border-stone-200 max-h-[88vh] overflow-y-auto flex flex-col animate-in slide-in-from-bottom duration-300 md:animate-in md:zoom-in-95 relative"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Mobile Drag Handle */}
            <div className="w-12 h-1.5 bg-stone-300 rounded-full mx-auto my-3 md:hidden shrink-0" />

            {/* Close button */}
            <button
              onClick={() => setSelectedDish(null)}
              className="absolute top-3 right-3 bg-stone-900/80 hover:bg-stone-900 text-white p-2 rounded-full transition-colors shadow-md z-10 cursor-pointer"
            >
              <X size={18} />
            </button>

            <div className="p-5 sm:p-6 flex-1 overflow-y-auto">
              {/* Large Dish Image */}
              <div className="relative rounded-2xl overflow-hidden aspect-16/10 mb-4 bg-stone-100 border border-stone-200/60">
                <DishImage
                  src={selectedDish.image}
                  alt={selectedDish.name}
                  aspect="banner"
                  category={selectedDish.category}
                  className="w-full h-full object-cover"
                />

                {/* Dietary tag on photo */}
                <div className="absolute top-2.5 left-2.5 bg-white/95 backdrop-blur-md px-2.5 py-1 rounded-lg flex items-center gap-1.5 shadow-xs">
                  {(() => {
                    const diet = getDishDietary(selectedDish);
                    if (diet === "veg") {
                      return (
                        <div className="w-3.5 h-3.5 border border-emerald-600 rounded-xs flex items-center justify-center shrink-0 bg-white" title="Vegetarian">
                          <div className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        </div>
                      );
                    }
                    if (diet === "egg") {
                      return (
                        <div className="w-3.5 h-3.5 border border-amber-600 rounded-xs flex items-center justify-center shrink-0 bg-white" title="Contains Egg">
                          <div className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        </div>
                      );
                    }
                    return (
                      <div className="w-3.5 h-3.5 border border-rose-600 rounded-xs flex items-center justify-center shrink-0 bg-white" title="Non-Vegetarian">
                        <div className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                      </div>
                    );
                  })()}
                  <span className="text-[10px] font-black uppercase tracking-wider text-stone-700">
                    {getDishDietary(selectedDish) === "veg" ? "Veg" : getDishDietary(selectedDish) === "egg" ? "Egg" : "Non-Veg"}
                  </span>
                </div>

                {selectedDish.isAvailable === false && (
                  <div className="absolute top-2.5 right-12 bg-rose-600 text-white text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-md shadow-sm">
                    Out of Stock
                  </div>
                )}
              </div>

              {/* Category & Title & Price */}
              <div className="flex justify-between items-start gap-3 mb-1">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-wider text-orange-600 block mb-0.5">
                    {selectedDish.category}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-black text-stone-900 leading-tight">
                    {selectedDish.name}
                  </h2>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-2xl font-black text-stone-900 block leading-tight">
                    ₹{currentPrice}
                  </span>
                  {selectedDish.variants && selectedDish.variants.length > 0 && selectedVariant && (
                    <span className="text-[10px] font-bold text-orange-600 uppercase tracking-wider block">
                      {selectedVariant}
                    </span>
                  )}
                </div>
              </div>

              {/* Metadata Badges (Spice & Prep Time) */}
              <div className="flex items-center gap-2 mb-3">
                {selectedDish.spice_level && (
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700">
                    {selectedDish.spice_level === "none"
                      ? "Mild 0/3"
                      : selectedDish.spice_level === "mild"
                      ? "🌶️ Mild"
                      : selectedDish.spice_level === "spicy"
                      ? "🌶️🌶️ Spicy"
                      : "🌶️ Medium"}
                  </span>
                )}
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-stone-100 text-stone-700 flex items-center gap-1">
                  <Clock size={12} />
                  ~{selectedDish.prep_time_mins || 15} mins prep
                </span>
              </div>

              {/* Full Untruncated Description */}
              <p className="text-stone-600 text-xs sm:text-sm leading-relaxed mb-4 font-normal">
                {selectedDish.description ||
                  "Prepared fresh to order by our master chefs with regional seasonings and authentic ingredients."}
              </p>

              {/* Portion Sizes Selector Pills (Multi-variants) */}
              {selectedDish.variants && selectedDish.variants.length > 0 && (
                <div className="bg-stone-50 p-3.5 rounded-2xl border border-stone-200/80 mb-3">
                  <label className="text-[11px] font-black uppercase tracking-wider text-stone-600 block mb-2">
                    Choose Portion Size
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {selectedDish.variants.map((v) => {
                      const isSel = selectedVariant === v.name;
                      const varQty = getDishQuantity(selectedDish.id, sheetIsParcel, v.name);
                      return (
                        <button
                          key={v.name}
                          type="button"
                          onClick={() => setSelectedVariant(v.name)}
                          className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex justify-between items-center ${
                            isSel
                              ? "bg-white border-orange-500 shadow-xs ring-1 ring-orange-500"
                              : "bg-white/80 border-stone-200 hover:border-stone-300"
                          }`}
                        >
                          <div>
                            <span className="text-xs font-black text-stone-900 block leading-tight">
                              {v.name}
                            </span>
                            {varQty > 0 && (
                              <span className="text-[10px] text-orange-600 font-bold block mt-0.5">
                                ({varQty} in cart)
                              </span>
                            )}
                          </div>
                          <span className="text-sm font-black text-stone-900">₹{v.price}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Pack as Parcel Toggle */}
              {!isParcel && (
                <div className="bg-stone-50 p-3.5 rounded-2xl border border-stone-200/80 mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                        sheetIsParcel ? "bg-purple-100 text-purple-700" : "bg-stone-200/70 text-stone-600"
                      }`}
                    >
                      <ShoppingBag size={16} />
                    </div>
                    <div>
                      <h4 className="text-xs font-black text-stone-900 leading-tight">
                        Pack as Parcel (Takeaway)
                      </h4>
                      <p className="text-[10px] text-stone-500 font-medium">
                        Packed in sealed containers to take home
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSheetIsParcel(!sheetIsParcel)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                      sheetIsParcel
                        ? "bg-purple-600 text-white shadow-xs"
                        : "bg-white text-stone-600 border border-stone-200 hover:bg-stone-100"
                    }`}
                  >
                    {sheetIsParcel ? "✓ Parcel" : "Dine-In"}
                  </button>
                </div>
              )}

              {/* Chef Notes / Special Instructions Input */}
              <div className="bg-stone-50 p-3.5 rounded-2xl border border-stone-200/80 mb-2">
                <label className="text-[10px] font-black uppercase tracking-wider text-stone-500 block mb-1.5">
                  Special Instructions / Chef Notes
                </label>
                <input
                  type="text"
                  placeholder="e.g. Less spicy, extra lemon, well done..."
                  value={dishNotes}
                  onChange={(e) => handleNotesChange(e.target.value)}
                  className="w-full bg-white px-3.5 py-2.5 rounded-xl border border-stone-200 text-xs font-bold text-stone-900 outline-none placeholder:text-stone-400 placeholder:font-normal focus:border-orange-500 transition"
                  maxLength={120}
                />
                <p className="text-[10px] text-stone-400 mt-1">
                  Note will be shared with the kitchen when you place the order.
                </p>
              </div>
            </div>

            {/* Sticky Bottom Action */}
            <div className="p-4 sm:p-5 border-t border-stone-100 bg-white rounded-b-[2rem] md:rounded-b-3xl">
              {selectedDish.isAvailable === false ? (
                <div className="w-full bg-rose-50 border border-rose-200 text-rose-600 py-3.5 rounded-2xl font-black text-xs uppercase tracking-wider text-center select-none">
                  Item Out of Stock
                </div>
              ) : (() => {
                const activeQty = getDishQuantity(
                  selectedDish.id,
                  sheetIsParcel,
                  selectedDish.variants && selectedDish.variants.length > 0 ? selectedVariant : undefined
                );

                if (activeQty === 0) {
                  return (
                    <button
                      type="button"
                      onClick={handleAddFromSheet}
                      className={`w-full py-3.5 rounded-2xl font-black text-sm tracking-wide shadow-lg active:scale-98 transition-all flex items-center justify-center gap-2 cursor-pointer text-white ${
                        sheetIsParcel
                          ? "bg-purple-600 hover:bg-purple-700 shadow-purple-600/25"
                          : "bg-orange-600 hover:bg-orange-700 shadow-orange-600/25"
                      }`}
                    >
                      <Plus size={18} strokeWidth={3} />
                      <span>
                        Add to Cart ({sheetIsParcel ? "Parcel" : "Dine-In"})
                        {selectedVariant ? ` • ${selectedVariant}` : ""} — ₹{currentPrice}
                      </span>
                    </button>
                  );
                }

                return (
                  <div className="flex items-center justify-between bg-stone-100 rounded-2xl p-2 border border-stone-200">
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(
                          selectedDish.id,
                          -1,
                          sheetIsParcel,
                          selectedDish.variants && selectedDish.variants.length > 0 ? selectedVariant : undefined
                        )
                      }
                      className="bg-white text-stone-800 p-2.5 rounded-xl shadow-xs hover:bg-stone-50 transition active:scale-90 cursor-pointer"
                    >
                      <Minus size={18} strokeWidth={3} />
                    </button>
                    <div className="flex flex-col items-center">
                      <span className="text-[10px] font-black text-stone-400 uppercase tracking-widest flex items-center gap-1">
                        <span>In Cart ({activeQty})</span>
                        {selectedVariant && (
                          <span className="text-[9px] font-black text-orange-600 bg-orange-100 px-1 rounded">
                            {selectedVariant}
                          </span>
                        )}
                        {sheetIsParcel && (
                          <span className="text-[9px] font-black text-purple-700 bg-purple-100 px-1 rounded">
                            Parcel
                          </span>
                        )}
                      </span>
                      <span className="text-lg font-black text-stone-900">
                        ₹{currentPrice * activeQty}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateQuantity(
                          selectedDish.id,
                          1,
                          sheetIsParcel,
                          selectedDish.variants && selectedDish.variants.length > 0 ? selectedVariant : undefined
                        )
                      }
                      className={`p-2.5 rounded-xl shadow-xs transition active:scale-90 cursor-pointer text-white ${
                        sheetIsParcel
                          ? "bg-purple-600 hover:bg-purple-700"
                          : "bg-orange-600 hover:bg-orange-700"
                      }`}
                    >
                      <Plus size={18} strokeWidth={3} />
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
