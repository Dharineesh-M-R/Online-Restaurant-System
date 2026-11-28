// src/context/CartContext.tsx
"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
  Suspense,
  useRef,
} from "react";
import { useSearchParams, usePathname } from "next/navigation";
import { AlertTriangle, X } from "lucide-react";
import { Dish, CartItem, PlacedServe, CartContextType } from "../types/cart";
import {
  getDistanceFromLatLonInM,
  RESTAURANT_LAT,
  RESTAURANT_LNG,
  MAX_DISTANCE_METERS,
} from "../lib/utils";
import RouteGuard from "../components/RouteGuard";

const CartContext = createContext<CartContextType | undefined>(undefined);

function CartProviderInner({ children }: { children: ReactNode }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const urlTable = searchParams.get("table");
  const urlSession = searchParams.get("session");

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

  const [cart, setCart] = useState<CartItem[]>([]);
  const [placedServes, setPlacedServes] = useState<PlacedServe[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [serveCount, setServeCount] = useState(0);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [tableNumber, setTableNumber] = useState<string | null>(null);
  const [tabName, setTabName] = useState<string>("Main");
  const [sessionStatus, setSessionStatus] = useState<string | null>(null);
  const [outOfStockAlerts, setOutOfStockAlerts] = useState<string[]>([]);
  const dismissedAlertsRef = useRef<Set<string>>(new Set());

  const [isLocationValid, setIsLocationValid] = useState<boolean | null>(null);
  const [locationMessage, setLocationMessage] = useState<string>("");

  const isUpdatingCart = useRef(false);

  const isCustomerRoute = pathname?.startsWith("/customer") || false;
  const isParcelLandingPage = pathname === "/customer/parcel";

  // --- 0. GPS GEOFENCE CHECK ---
  useEffect(() => {
    if (!isCustomerRoute) return;

    // GPS Bypassed for local testing
    if (!isCustomerRoute) return;
    setIsLocationValid(true); 
    return;

    if (!("geolocation" in navigator)) {
      setLocationMessage("GPS is not supported on your browser.");
      setIsLocationValid(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const distance = getDistanceFromLatLonInM(
          RESTAURANT_LAT,
          RESTAURANT_LNG,
          position.coords.latitude,
          position.coords.longitude,
        );

        if (distance <= MAX_DISTANCE_METERS) {
          setIsLocationValid(true);
        } else {
          setLocationMessage(
            `You are ${Math.round(distance)} meters away. You must be inside the restaurant to place an order.`,
          );
          setIsLocationValid(false);
        }
      },
      (error) => {
        console.warn("Location error:", error);
        setLocationMessage(
          "Please allow Location Access in your browser settings to verify you are at the restaurant.",
        );
        setIsLocationValid(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }, [isCustomerRoute]);

  // --- 1. INITIALIZE SESSION ---
  useEffect(() => {
    let activeTable = urlTable || localStorage.getItem("restaurant_table");

    if (
      !activeTable ||
      activeTable === "null" ||
      activeTable === "NULL" ||
      activeTable === "undefined"
    ) {
      setTableNumber(null);
      setIsLoaded(true);
      localStorage.removeItem("restaurant_table");
      return;
    }

    setTableNumber(activeTable);
    localStorage.setItem("restaurant_table", activeTable);

    const initializeSession = async () => {
      const storedSessionId = localStorage.getItem("restaurant_sessionId");
      const storedTable = localStorage.getItem("restaurant_table");

      if (urlSession) {
        // If diner scanned a dynamic sub-tab QR code for a shared party
        localStorage.setItem("restaurant_sessionId", urlSession);
      } else if (urlTable && urlTable !== storedTable) {
        localStorage.removeItem("restaurant_sessionId");
      } else if (storedSessionId) {
        try {
          const verifyRes = await fetch(
            `${apiUrl}/sessions/${storedSessionId}/sync`,
          );
          if (verifyRes.status === 404) {
            console.log(
              "Previous session was closed. Preventing ghost session creation.",
            );
            clearCart();
            window.location.replace("/");
            return;
          }
        } catch (err) {
          console.error("Verification ping failed", err);
        }
      }

      try {
        const sessionQuery = urlSession ? `&session=${urlSession}` : "";
        const res = await fetch(`${apiUrl}/sessions?table=${activeTable}${sessionQuery}`);
        if (!res.ok) {
          const errorData = await res.json();
          throw new Error(
            `Backend Error: ${errorData.error || res.statusText}`,
          );
        }
        const data = await res.json();

        setSessionId(data.sessionId);
        if (data.tabName) setTabName(data.tabName);
        localStorage.setItem("restaurant_sessionId", data.sessionId);
      } catch (err) {
        console.error("Session Initialization Error:", err);
      } finally {
        setIsLoaded(true);
      }
    };

    initializeSession();
  }, [urlTable, urlSession, apiUrl]);

  // --- 2. GLOBAL POLLING ---
  useEffect(() => {
    if (!sessionId) return;

    const syncTableData = async () => {
      if (isUpdatingCart.current) return;

      try {
        const res = await fetch(`${apiUrl}/sessions/${sessionId}/sync`);

        if (res.status === 404) {
          console.log("Session closed by restaurant. Auto-kicking to home...");
          clearCart();
          window.location.replace("/");
          return;
        }

        if (res.ok) {
          const data = await res.json();
          if (data.cart) {
            setCart((prev) => {
              if (JSON.stringify(prev) === JSON.stringify(data.cart)) {
                return prev;
              }
              return data.cart;
            });
          }
          if (data.serves) {
            setPlacedServes((prev) => {
              if (JSON.stringify(prev) === JSON.stringify(data.serves)) {
                return prev;
              }
              return data.serves;
            });
            setServeCount(data.serves.length);
          }
          if (data.sessionStatus !== undefined) {
            setSessionStatus(data.sessionStatus);
          }
          if (data.tabName) setTabName(data.tabName);

          const detectedOutOfStock: string[] = [];
          (data.serves || []).forEach((serve: PlacedServe) => {
            (serve.items || []).forEach((item: CartItem) => {
              if (item.status === "out_of_stock" || item.isOutOfStock) {
                if (!dismissedAlertsRef.current.has(item.name) && !detectedOutOfStock.includes(item.name)) {
                  detectedOutOfStock.push(item.name);
                }
              }
            });
          });
          if (detectedOutOfStock.length > 0) {
            setOutOfStockAlerts((prev) => Array.from(new Set([...prev, ...detectedOutOfStock])));
          }
        }
      } catch (err) {
        console.error("Failed to sync table data", err);
      }
    };

    syncTableData();
    const interval = setInterval(syncTableData, 3000);

    return () => clearInterval(interval);
  }, [sessionId, apiUrl]);

  // --- 3. HELPER: PUSH CART UPDATES TO SERVER ---
  const updateSharedCart = async (newCart: CartItem[]) => {
    setCart(newCart);
    if (!sessionId) return;
    isUpdatingCart.current = true;
    try {
      await fetch(`${apiUrl}/sessions/${sessionId}/cart`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cart: newCart }),
      });
    } catch (error) {
      console.error("Failed to update shared cart", error);
    } finally {
      setTimeout(() => {
        isUpdatingCart.current = false;
      }, 500);
    }
  };

  // --- 4. CART ACTIONS ---
  const dismissOutOfStockAlert = (dishName: string) => {
    dismissedAlertsRef.current.add(dishName);
    setOutOfStockAlerts((prev) => prev.filter((name) => name !== dishName));
  };

  const addToCart = (
    dish: Dish,
    isParcel: boolean = false,
    packagingCharge: number = 0,
    notes: string = "",
    variantName?: string,
    variantPrice?: number
  ) => {
    if (dish.isAvailable === false) {
      alert(`Sorry, "${dish.name}" is currently out of stock.`);
      return;
    }
    const forceParcel = isParcel || Number(tableNumber) > 100;
    const finalPrice = variantPrice !== undefined ? Number(variantPrice) : Number(dish.price);

    let newCart;
    const existingIndex = cart.findIndex(
      (item) =>
        item.id === dish.id &&
        (item.variant_name || "") === (variantName || "") &&
        Boolean(item.is_parcel) === Boolean(forceParcel)
    );
    if (existingIndex > -1) {
      newCart = cart.map((item, idx) =>
        idx === existingIndex
          ? {
              ...item,
              quantity: item.quantity + 1,
              notes: notes || item.notes || "",
            }
          : item
      );
    } else {
      newCart = [
        ...cart,
        {
          ...dish,
          price: finalPrice,
          quantity: 1,
          isVeg: dish.isVeg ?? (dish.dietary_type === "veg" || dish.dietaryType === "veg"),
          notes: notes || "",
          is_parcel: forceParcel,
          packaging_charge: packagingCharge || 0,
          variant_name: variantName,
          variantName: variantName,
        },
      ];
    }
    updateSharedCart(newCart);
  };

  const updateQuantity = (id: number, delta: number, isParcel?: boolean, variantName?: string) => {
    const newCart = cart
      .map((item) => {
        const matches =
          item.id === id &&
          (isParcel === undefined || Boolean(item.is_parcel) === Boolean(isParcel)) &&
          (variantName === undefined || (item.variant_name || "") === (variantName || ""));
        return matches
          ? { ...item, quantity: Math.max(0, item.quantity + delta) }
          : item;
      })
      .filter((item) => item.quantity > 0);
    updateSharedCart(newCart);
  };

  const updateNotes = (id: number, text: string, isParcel?: boolean, variantName?: string) => {
    const newCart = cart.map((item) => {
      const matches =
        item.id === id &&
        (isParcel === undefined || Boolean(item.is_parcel) === Boolean(isParcel)) &&
        (variantName === undefined || (item.variant_name || "") === (variantName || ""));
      return matches ? { ...item, notes: text } : item;
    });
    updateSharedCart(newCart);
  };

  const toggleItemParcel = (id: number, currentIsParcel: boolean = false, variantName?: string) => {
    const targetIsParcel = !currentIsParcel;
    const itemToToggle = cart.find(
      (i) =>
        i.id === id &&
        Boolean(i.is_parcel) === Boolean(currentIsParcel) &&
        (variantName === undefined || (i.variant_name || "") === (variantName || ""))
    );
    if (!itemToToggle) return;

    const existingTarget = cart.find(
      (i) =>
        i.id === id &&
        Boolean(i.is_parcel) === Boolean(targetIsParcel) &&
        (i.variant_name || "") === (itemToToggle.variant_name || "")
    );

    let newCart;
    if (existingTarget) {
      newCart = cart
        .map((item) => {
          if (
            item.id === id &&
            Boolean(item.is_parcel) === Boolean(targetIsParcel) &&
            (item.variant_name || "") === (itemToToggle.variant_name || "")
          ) {
            return { ...item, quantity: item.quantity + itemToToggle.quantity };
          }
          return item;
        })
        .filter(
          (item) =>
            !(
              item.id === id &&
              Boolean(item.is_parcel) === Boolean(currentIsParcel) &&
              (item.variant_name || "") === (itemToToggle.variant_name || "")
            )
        );
    } else {
      newCart = cart.map((item) => {
        if (
          item.id === id &&
          Boolean(item.is_parcel) === Boolean(currentIsParcel) &&
          (item.variant_name || "") === (itemToToggle.variant_name || "")
        ) {
          return { ...item, is_parcel: targetIsParcel };
        }
        return item;
      });
    }
    updateSharedCart(newCart);
  };

  const setAllParcel = (isParcel: boolean) => {
    const merged: Record<string, CartItem> = {};
    cart.forEach((item) => {
      const key = `${item.id}_${item.variant_name || ""}`;
      if (merged[key]) {
        merged[key].quantity += item.quantity;
        if (item.notes && !merged[key].notes) {
          merged[key].notes = item.notes;
        }
      } else {
        merged[key] = {
          ...item,
          is_parcel: isParcel,
        };
      }
    });
    updateSharedCart(Object.values(merged));
  };

  const clearCurrentCart = () => {
    updateSharedCart([]);
  };

  const placeCurrentOrder = async () => {
    if (cart.length === 0 || !sessionId) return;

    const isParcel = Number(tableNumber) > 100;
    if (isParcel && placedServes.length > 0) {
      alert(
        "Takeaway orders can only be placed once! If you need to add items, please talk to the billing counter.",
      );
      return;
    }

    const serveTotal = cart.reduce(
      (acc, item) =>
        acc +
        (Number(item.price) + (Number(item.packaging_charge) || 0)) *
          item.quantity,
      0,
    );
    const newServeNum = serveCount + 1;
    const itemsWithStatus = cart.map((item) => ({
      ...item,
      status: "waiting_confirmation",
    }));

    const newServe: PlacedServe = {
      serveNumber: newServeNum,
      items: itemsWithStatus,
      serveTotal: serveTotal,
      sessionId: sessionId,
    };

    try {
      setPlacedServes((prev) => [...prev, newServe]);
      setServeCount(newServeNum);
      setCart([]);

      await fetch(`${apiUrl}/sessions/${sessionId}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newServe),
      });
    } catch (err) {
      console.error("Order Placement Error:", err);
    }
  };

  const clearCart = () => {
    setCart([]);
    setPlacedServes([]);
    setServeCount(0);
    setSessionId(null);
    setTableNumber(null);
    localStorage.removeItem("restaurant_table");
    localStorage.removeItem("restaurant_sessionId");
  };

  const cancelSession = async () => {
    if (!sessionId) return;
    try {
      await fetch(`${apiUrl}/sessions/${sessionId}/cancel`, { method: "POST" });
      clearCart();
    } catch (error) {
      console.error("Failed to cancel session", error);
    }
  };

  const cartCount = cart.reduce((total, item) => total + item.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        cart,
        sessionId,
        tableNumber,
        tabName,
        addToCart,
        updateQuantity,
        updateNotes,
        toggleItemParcel,
        setAllParcel,
        clearCart,
        clearCurrentCart,
        cartCount,
        isLoaded,
        serveCount,
        placedServes,
        placeCurrentOrder,
        cancelSession,
        sessionStatus,
        outOfStockAlerts,
        dismissOutOfStockAlert,
      }}
    >
      {outOfStockAlerts.length > 0 && (
        <div className="fixed top-4 left-4 right-4 z-50 max-w-lg mx-auto bg-rose-600 text-white p-4 rounded-2xl shadow-xl border border-rose-500 animate-in slide-in-from-top-4 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="shrink-0 mt-0.5 text-rose-200" size={18} />
            <div>
              <h4 className="text-xs font-black uppercase tracking-wider text-rose-100">
                Kitchen Stock Alert
              </h4>
              <p className="text-xs font-bold mt-0.5 leading-snug">
                The kitchen marked <span className="underline font-black">{outOfStockAlerts.join(", ")}</span> as out of stock. It has been removed from your bill. A waiter will assist you shortly.
              </p>
            </div>
          </div>
          <button
            onClick={() => outOfStockAlerts.forEach(dismissOutOfStockAlert)}
            className="p-1 rounded-lg hover:bg-rose-700 text-rose-200 hover:text-white transition"
            title="Dismiss"
          >
            <X size={16} />
          </button>
        </div>
      )}
      <RouteGuard
        isCustomerRoute={isCustomerRoute}
        isLocationValid={isLocationValid}
        locationMessage={locationMessage}
        isParcelLandingPage={isParcelLandingPage}
        tableNumber={tableNumber}
        isLoaded={isLoaded}
      >
        {children}
      </RouteGuard>
    </CartContext.Provider>
  );
}

export function CartProvider({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-stone-50 flex items-center justify-center font-bold text-stone-500">
          Loading Session...
        </div>
      }
    >
      <CartProviderInner>{children}</CartProviderInner>
    </Suspense>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined)
    throw new Error("useCart must be used within a CartProvider");
  return context;
}
