import express from "express";
import cors from "cors";
import dotenv from "dotenv";

import menuRoutes from "./routes/menu.js";
import orderRoutes from "./routes/orders.js";
import sessionRoutes from "./routes/sessions.js";
import billingRoutes from "./routes/billing.js";
import kitchenRoutes from "./routes/kitchen.js";
import waiterRoutes from "./routes/waiter.js";
import authRoutes from "./routes/auth.js";
import managementRoutes from "./routes/management.js";
import attendanceRoutes from "./routes/attendance.js";
import feedbackRoutes from "./routes/feedback.js";
import floorRoutes from "./routes/floor.js";
import demoRoutes, { purgeDemoRecords } from "./routes/demo.js";
import { blockDemoWrites } from "./middleware/demoGuard.js";

dotenv.config();

const app = express();
app.set("etag", false);

// Dynamic CORS & Private Network Access support for Vercel, LAN, and Localhost
const allowedOrigins = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  process.env.CLIENT_URL,
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  
  // Allow requests with no origin (like mobile apps, curl, server-to-server) or Vercel, localhost, LAN IPs
  if (
    !origin ||
    origin.includes("vercel.app") ||
    origin.includes("localhost") ||
    origin.includes("127.0.0.1") ||
    allowedOrigins.includes(origin) ||
    /^https?:\/\/(\d{1,3}\.){3}\d{1,3}(:\d+)?$/.test(origin)
  ) {
    res.header("Access-Control-Allow-Origin", origin || "*");
  } else {
    res.header("Access-Control-Allow-Origin", "*");
  }

  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept, Authorization, bypass-tunnel-reminder, x-device-id, x-demo-mode, x-staff-employee-id");
  res.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
  res.header("Access-Control-Allow-Private-Network", "true");
  res.header("Access-Control-Allow-Credentials", "true");
  res.header("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.header("Pragma", "no-cache");
  res.header("Expires", "0");

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "10mb" }));

// Test API
app.get("/", (req, res) => {
  res.send("Server running with Supabase 🚀");
});

// Routes
app.use("/menu", menuRoutes);
app.use("/orders", orderRoutes);
app.use("/sessions", sessionRoutes);
app.use("/admin/billing", billingRoutes);
app.use("/admin/kitchen", kitchenRoutes);
app.use("/admin/waiter", waiterRoutes);
app.use("/admin/auth", authRoutes);
app.use("/auth", authRoutes);
app.use("/management/floor", blockDemoWrites, floorRoutes);
app.use("/management/hr", blockDemoWrites, attendanceRoutes);
app.use("/management", blockDemoWrites, managementRoutes);
app.use("/feedback/management", blockDemoWrites);
app.use("/feedback", feedbackRoutes);
app.use("/demo", demoRoutes);

const DEMO_PURGE_INTERVAL_MS = 30 * 60 * 1000;
const demoCleanupTimer = setInterval(() => {
  purgeDemoRecords({ olderThanHours: 2 }).catch((err) => {
    console.error("Scheduled demo purge failed:", err);
  });
}, DEMO_PURGE_INTERVAL_MS);
if (typeof demoCleanupTimer.unref === "function") {
  demoCleanupTimer.unref();
}

const PORT = process.env.PORT || 5000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
