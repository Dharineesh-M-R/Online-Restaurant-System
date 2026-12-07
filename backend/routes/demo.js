import express from "express";
import supabase from "../supabase.js";
import { loadRosterStore, DEFAULT_STAFF } from "../rosterStore.js";

const router = express.Router();

const DEMO_EMPLOYEE_IDS = {
  waiter: "DEMO-WTR",
  kitchen: "DEMO-KDS",
  billing: "DEMO-BIL",
  manager: "DEMO-ADM",
};

// POST /demo/login — 1-click server-side lookup for demo staff roles (never exposes PINs)
router.post("/login", async (req, res) => {
  const rawRole = typeof req.body?.role === "string" ? req.body.role.trim().toLowerCase() : "";
  const demoEmpId = DEMO_EMPLOYEE_IDS[rawRole];

  if (!demoEmpId) {
    return res.status(400).json({
      error: "Invalid demo role. Expected one of: waiter, kitchen, billing, manager.",
    });
  }

  try {
    let staffMember = null;

    // 1. Prefer dedicated seeded DEMO-* account in Supabase
    try {
      const { data: demoRow, error: demoErr } = await supabase
        .from("staff")
        .select("id, employee_id, role, name, is_active")
        .ilike("employee_id", demoEmpId)
        .eq("is_active", true)
        .maybeSingle();

      if (!demoErr && demoRow) {
        staffMember = demoRow;
      }

      // 2. Fallback to any active staff member with the requested role in Supabase
      if (!staffMember) {
        const { data: roleRows, error: roleErr } = await supabase
          .from("staff")
          .select("id, employee_id, role, name, is_active")
          .eq("role", rawRole)
          .eq("is_active", true)
          .limit(1);

        if (!roleErr && Array.isArray(roleRows) && roleRows.length > 0) {
          staffMember = roleRows[0];
        }
      }
    } catch (dbErr) {
      console.warn("Demo DB staff lookup warning:", dbErr.message);
    }

    // 3. Fallback to local rosterStore / DEFAULT_STAFF
    if (!staffMember) {
      const store = loadRosterStore();
      const localStaff =
        Array.isArray(store.staff) && store.staff.length > 0 ? store.staff : DEFAULT_STAFF;
      staffMember =
        localStaff.find(
          (s) =>
            s.employee_id?.toUpperCase() === demoEmpId &&
            s.is_active !== false &&
            s.status !== "inactive"
        ) ||
        localStaff.find(
          (s) =>
            String(s.role).toLowerCase() === rawRole &&
            s.is_active !== false &&
            s.status !== "inactive"
        ) ||
        null;
    }

    if (!staffMember) {
      return res.status(404).json({
        error: `No active staff account found for role "${rawRole}". Run the demo SQL seed first.`,
      });
    }

    return res.json({
      success: true,
      id: staffMember.id,
      staffId: staffMember.id,
      role: staffMember.role,
      name: staffMember.name,
      employeeId: staffMember.employee_id,
      is_active: true,
    });
  } catch (err) {
    console.error("Demo Login Error:", err);
    return res.status(500).json({ error: "Internal server error during demo login." });
  }
});

// GET /demo/status — Live pulse counters & dine-in table list for /demo launchpad
router.get("/status", async (req, res) => {
  try {
    const [tablesRes, sessionsRes, kdsItemsRes] = await Promise.all([
      supabase
        .from("tables")
        .select("table_number, table_type, status, is_active")
        .eq("table_type", "dine_in")
        .eq("is_active", true)
        .order("table_number", { ascending: true }),
      supabase
        .from("table_sessions")
        .select("session_id, table_number, status")
        .neq("status", "completed")
        .neq("status", "cancelled"),
      supabase
        .from("order_items")
        .select("id, status")
        .in("status", ["pending", "preparing", "ready"]),
    ]);

    if (tablesRes.error) throw tablesRes.error;
    if (sessionsRes.error) throw sessionsRes.error;
    if (kdsItemsRes.error) throw kdsItemsRes.error;

    const activeSessions = sessionsRes.data || [];
    const activeDineInSet = new Set(
      activeSessions
        .map((s) => Number(s.table_number))
        .filter((n) => Number.isFinite(n) && n <= 100)
    );

    const dineInTables = (tablesRes.data || []).map((t) => ({
      tableNumber: Number(t.table_number),
      isOccupied: t.status === "occupied" || activeDineInSet.has(Number(t.table_number)),
    }));

    const availableTableNumbers = dineInTables
      .filter((t) => !t.isOccupied)
      .map((t) => t.tableNumber);

    const activeDineInTables = dineInTables.filter((t) => t.isOccupied).length;
    const availableTables = availableTableNumbers.length;

    const items = kdsItemsRes.data || [];
    const openKdsItems = items.filter(
      (i) => i.status === "pending" || i.status === "preparing"
    ).length;
    const readyToServeItems = items.filter((i) => i.status === "ready").length;

    return res.json({
      activeDineInTables,
      openKdsItems,
      readyToServeItems,
      availableTables,
      availableTableNumbers,
      dineInTables,
    });
  } catch (err) {
    console.error("Demo Status Error:", err);
    return res.status(500).json({ error: "Failed to load live demo status." });
  }
});

// POST /demo/reset — Cancel open sessions & clear device_sessions for a single demo table
router.post("/reset", async (req, res) => {
  const parsedTable = parseInt(req.body?.tableNumber ?? 1, 10);
  const targetTable = Number.isFinite(parsedTable) && parsedTable > 0 ? parsedTable : 1;

  try {
    const { data: openSessions, error: openErr } = await supabase
      .from("table_sessions")
      .select("session_id")
      .eq("table_number", targetTable)
      .neq("status", "completed")
      .neq("status", "cancelled");

    if (openErr) throw openErr;

    const sessionIds = (openSessions || []).map((s) => s.session_id).filter(Boolean);

    if (sessionIds.length > 0) {
      const { error: cancelErr } = await supabase
        .from("table_sessions")
        .update({ status: "cancelled" })
        .in("session_id", sessionIds);
      if (cancelErr) throw cancelErr;

      const { error: devBySessErr } = await supabase
        .from("device_sessions")
        .delete()
        .in("session_id", sessionIds);
      if (devBySessErr) throw devBySessErr;
    }

    const { error: devByTableErr } = await supabase
      .from("device_sessions")
      .delete()
      .eq("table_number", targetTable);
    if (devByTableErr) throw devByTableErr;

    const { error: tableErr } = await supabase
      .from("tables")
      .update({ status: "available" })
      .eq("table_number", targetTable);
    if (tableErr) throw tableErr;

    return res.json({
      success: true,
      tableNumber: targetTable,
      cancelledSessions: sessionIds.length,
      message: `Table #${targetTable} has been reset and is ready for a fresh order.`,
    });
  } catch (err) {
    console.error("Demo Reset Error:", err);
    return res.status(500).json({ error: "Failed to reset demo table." });
  }
});

export default router;
