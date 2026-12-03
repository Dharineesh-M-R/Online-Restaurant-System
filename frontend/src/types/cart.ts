// src/types/cart.ts

export interface DishVariant {
  name: string;
  price: number;
}

export interface Dish {
  id: number;
  name: string;
  price: number;
  category: string;
  description: string;
  image?: string | null;
  image_url?: string | null;
  isVeg?: boolean;
  dietary_type?: "veg" | "non_veg" | "egg";
  dietaryType?: "veg" | "non_veg" | "egg";
  spice_level?: "none" | "mild" | "medium" | "spicy";
  spiceLevel?: "none" | "mild" | "medium" | "spicy";
  prep_time_mins?: number;
  prepTimeMins?: number;
  variants?: DishVariant[];
  isAvailable?: boolean;
  is_available?: boolean;
  recent_sales_count?: number;
}

export interface CartItem {
  id: number;
  order_item_id?: string;
  name: string;
  price: number;
  quantity: number;
  isVeg: boolean;
  notes?: string;
  status?: string;
  isOutOfStock?: boolean;
  is_parcel?: boolean;
  packaging_charge?: number;
  variant_name?: string;
  variantName?: string;
}

export interface PlacedServe {
  serveNumber: number;
  items: CartItem[];
  serveTotal: number;
  sessionId: string;
}

export interface SessionConflict {
  conflict: boolean;
  activeTableNumber: number;
  activeSessionId: string;
  hasPlacedOrders: boolean;
  requestedTableNumber: number;
}

export interface CartContextType {
  cart: CartItem[];
  sessionId: string | null;
  tableNumber: string | null;
  tabName?: string;
  customerPhone: string | null;
  sessionConflict: SessionConflict | null;
  isSwitchingTable: boolean;
  switchTable: () => Promise<void>;
  clearSessionConflict: () => void;
  addToCart: (
    dish: Dish,
    isParcel?: boolean,
    packagingCharge?: number,
    notes?: string,
    variantName?: string,
    variantPrice?: number
  ) => void;
  updateQuantity: (id: number, delta: number, isParcel?: boolean, variantName?: string) => void;
  updateNotes: (id: number, text: string, isParcel?: boolean, variantName?: string) => void;
  toggleItemParcel: (id: number, currentIsParcel?: boolean, variantName?: string) => void;
  setAllParcel: (isParcel: boolean) => void;
  clearCart: () => void;
  clearCurrentCart: () => void;
  cartCount: number;
  isLoaded: boolean;
  serveCount: number;
  placedServes: PlacedServe[];
  placeCurrentOrder: (customerPhone?: string) => void;
  cancelSession: () => Promise<void>;
  markSessionBilled: (method: string) => void;
  sessionStatus: string | null;
  outOfStockAlerts: string[];
  dismissOutOfStockAlert: (dishName: string) => void;
}
