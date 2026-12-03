// src/lib/utils.ts

export const RESTAURANT_LAT = parseFloat(process.env.NEXT_PUBLIC_LATITUDE || "0");
export const RESTAURANT_LNG = parseFloat(process.env.NEXT_PUBLIC_LONGITUDE || "0");
export const MAX_DISTANCE_METERS = 100;

export function getDistanceFromLatLonInM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) {
  const R = 6371000;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
    Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function getApiUrl(): string {
  // If explicitly configured via environment variable (e.g. in Vercel production), always use it
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
  }

  if (typeof window !== "undefined") {
    // When running in browser on localhost or loopback, prioritize local port 5000
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
      return "http://localhost:5000";
    }
    // If accessed via a raw IP address (e.g. mobile phone testing over local Wi-Fi / LAN)
    const isIpAddress = /^(\d{1,3}\.){3}\d{1,3}$/.test(window.location.hostname);
    if (isIpAddress) {
      return `${window.location.protocol}//${window.location.hostname}:5000`;
    }
  }

  return "http://localhost:5000";
}

export function formatCustomerPhone(phone?: string | null): string {
  if (!phone) return "";
  const trimmed = phone.trim();
  if (!trimmed) return "";
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return trimmed;
}

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "";
  const storageKey = "foodie_device_id";
  let deviceId = localStorage.getItem(storageKey);
  if (!deviceId) {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      deviceId = crypto.randomUUID();
    } else {
      deviceId = `dev_${Date.now()}_${Math.random().toString(36).substring(2, 11)}`;
    }
    localStorage.setItem(storageKey, deviceId);
  }
  return deviceId;
}

export function sortMenuItems<
  T extends {
    is_available?: boolean;
    isAvailable?: boolean;
    recent_sales_count?: number;
    name: string;
  }
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aAvail = (a.is_available ?? a.isAvailable ?? true) !== false;
    const bAvail = (b.is_available ?? b.isAvailable ?? true) !== false;
    if (aAvail !== bAvail) return aAvail ? -1 : 1;

    const aSales = Number(a.recent_sales_count ?? 0);
    const bSales = Number(b.recent_sales_count ?? 0);
    if (bSales !== aSales) return bSales - aSales;

    return (a.name || "").localeCompare(b.name || "");
  });
}
