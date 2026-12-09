import express from "express";
import supabase from "../supabase.js";
import { loadRosterStore, DEFAULT_STAFF } from "../rosterStore.js";

const router = express.Router();

const DEMO_EMPLOYEE_BY_ROLE = {
  waiter: "DEMO-WTR",
  kitchen: "DEMO-KDS",
  billing: "DEMO-BIL",
  manager: "DEMO-ADM",
};

const LAZY_PURGE_THROTTLE_MS = 10 * 60 * 1000;
let lastLazyPurgeAt = 0;

/**
 * Deletes only `is_demo = true` records in strict FK order:
 * guest_feedback -> payments -> order_items -> order_serves -> orders -> device_sessions -> table_sessions
 * Then restores affected tables with zero remaining active sessions back to `available`.
 */
export async function purgeDemoRecords({ olderThanHours = null, tableNumber = null } = {}) {
  const hasCutoff = typeof olderThanHours === "number" && Number.isFinite(olderThanHours) && olderThanHours > 0;
  const cutoffIso = hasCutoff ? new Date(Date.now() - olderThanHours * 60 * 60 * 1000).toISOString() : null;
  const parsedTable =
    tableNumber !== null && tableNumber !== undefined && String(tableNumber).trim() !== ""
      ? parseInt(String(tableNumber), 10)
      : null;
  const filterTable = parsedTable && Number.isFinite(parsedTable) && parsedTable > 0 ? parsedTable : null;

  // 1. Find target demo sessions
  let sessQuery = supabase
    .from("table_sessions")
    .select("session_id, table_number")
    .eq("is_demo", true);
  if (cutoffIso) sessQuery = sessQuery.lt("created_at", cutoffIso);
  if (filterTable) sessQuery = sessQuery.eq("table_number", filterTable);

  const { data: targetSessions, error: sessErr } = await sessQuery;
  if (sessErr) throw sessErr;

  const sessionIds = Array.from(
    new Set((targetSessions || []).map((s) => s.session_id).filter(Boolean))
  );
  const affectedTableSet = new Set(
    (targetSessions || []).map((s) => Number(s.table_number)).filter((n) => Number.isFinite(n) && n > 0)
  );
  if (filterTable) affectedTableSet.add(filterTable);

  // 2. Find target demo orders (linked to matched sessions, or scoped by table/cutoff)
  const orderMap = new Map();

  if (sessionIds.length > 0) {
    const { data: sessionOrders, error: ordErr } = await supabase
      .from("orders")
      .select("id, session_id, table_id")
      .eq("is_demo", true)
      .in("session_id", sessionIds);
    if (ordErr) throw ordErr;
    for (const o of sessionOrders || []) orderMap.set(o.id, o);
  }

  if (filterTable) {
    const { data: tblRow } = await supabase
      .from("tables")
      .select("id")
      .eq("table_number", filterTable)
      .maybeSingle();

    if (tblRow?.id) {
      let tblOrdQuery = supabase
        .from("orders")
        .select("id, session_id, table_id")
        .eq("is_demo", true)
        .eq("table_id", tblRow.id);
      if (cutoffIso) tblOrdQuery = tblOrdQuery.lt("created_at", cutoffIso);
      const { data: tblOrders, error: tblOrdErr } = await tblOrdQuery;
      if (tblOrdErr) throw tblOrdErr;
      for (const o of tblOrders || []) orderMap.set(o.id, o);
    }
  } else {
    let globalOrdQuery = supabase
      .from("orders")
      .select("id, session_id, table_id")
      .eq("is_demo", true);
    if (cutoffIso) globalOrdQuery = globalOrdQuery.lt("created_at", cutoffIso);
    const { data: globalOrders, error: globalOrdErr } = await globalOrdQuery;
    if (globalOrdErr) throw globalOrdErr;
    for (const o of globalOrders || []) orderMap.set(o.id, o);
  }

  const orderIds = Array.from(orderMap.keys());
  for (const o of orderMap.values()) {
    if (o.session_id && !sessionIds.includes(o.session_id)) {
      sessionIds.push(o.session_id);
    }
  }

  // Resolve any extra table numbers from orphan demo orders if resetting globally
  const orderTableIds = Array.from(
    new Set(Array.from(orderMap.values()).map((o) => o.table_id).filter(Boolean))
  );
  if (orderTableIds.length > 0) {
    const { data: extraTables } = await supabase
      .from("tables")
      .select("table_number")
      .in("id", orderTableIds);
    for (const t of extraTables || []) {
      const n = Number(t.table_number);
      if (Number.isFinite(n) && n > 0) affectedTableSet.add(n);
    }
  }

  // 3. Delete in strict FK order:
  // guest_feedback -> payments -> order_items -> order_serves -> orders -> device_sessions -> table_sessions

  // 3a. guest_feedback (only is_demo = true)
  if (sessionIds.length > 0) {
    await supabase.from("guest_feedback").delete().eq("is_demo", true).in("session_id", sessionIds);
  }
  if (orderIds.length > 0) {
    await supabase.from("guest_feedback").delete().eq("is_demo", true).in("order_id", orderIds);
  }
  if (filterTable) {
    let fbTblQuery = supabase.from("guest_feedback").delete().eq("is_demo", true).eq("table_number", filterTable);
    if (cutoffIso) fbTblQuery = fbTblQuery.lt("created_at", cutoffIso);
    await fbTblQuery;
  } else {
    let fbGlobalQuery = supabase.from("guest_feedback").delete().eq("is_demo", true);
    if (cutoffIso) fbGlobalQuery = fbGlobalQuery.lt("created_at", cutoffIso);
    await fbGlobalQuery;
  }

  // 3b. payments -> order_items -> order_serves -> orders
  if (orderIds.length > 0) {
    await supabase.from("payments").delete().in("order_id", orderIds);

    const { data: servesData, error: servesFetchErr } = await supabase
      .from("order_serves")
      .select("id")
      .in("order_id", orderIds);
    if (servesFetchErr) throw servesFetchErr;

    const serveIds = (servesData || []).map((s) => s.id).filter(Boolean);
    if (serveIds.length > 0) {
      await supabase.from("order_items").delete().in("serve_id", serveIds);
    }

    await supabase.from("order_serves").delete().in("order_id", orderIds);
    await supabase.from("orders").delete().in("id", orderIds);
  }

  // 3c. device_sessions -> table_sessions
  if (sessionIds.length > 0) {
    await supabase.from("device_sessions").delete().in("session_id", sessionIds);
    await supabase.from("table_sessions").delete().eq("is_demo", true).in("session_id", sessionIds);
  }

  // 4. Reset affected tables that have no remaining active sessions
  for (const tNum of affectedTableSet) {
    const { count } = await supabase
      .from("table_sessions")
      .select("session_id", { count: "exact", head: true })
      .eq("table_number", tNum)
      .neq("status", "completed")
      .neq("status", "cancelled");

    if (!count || count === 0) {
      await supabase.from("tables").update({ status: "available" }).eq("table_number", tNum);
    }
  }

  return {
    purgedSessions: sessionIds.length,
    purgedOrders: orderIds.length,
    affectedTables: Array.from(affectedTableSet),
  };
}

// POST /demo/login — Passwordless server-side lookup for interactive demo tabs
router.post("/login", async (req, res) => {
  const rawRole = typeof req.body?.role === "string" ? req.body.role.trim().toLowerCase() : "";
  const demoEmployeeId = DEMO_EMPLOYEE_BY_ROLE[rawRole];

  if (!demoEmployeeId) {
    return res.status(400).json({
      error: "Invalid demo role. Expected one of: waiter, kitchen, billing, manager.",
    });
  }

  try {
    let staffMember = null;

    // 1. Prefer dedicated seeded DEMO-* account from Supabase
    try {
      const { data: demoRow, error: demoErr } = await supabase
        .from("staff")
        .select("id, employee_id, role, name, is_active")
        .ilike("employee_id", demoEmployeeId)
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

        if (!roleErr && roleRows && roleRows.length > 0) {
          staffMember = roleRows[0];
        }
      }
    } catch (dbErr) {
      console.warn("Demo DB staff lookup warning:", dbErr.message);
    }

    // 3. Final fallback to local roster store / DEFAULT_STAFF
    if (!staffMember) {
      const store = loadRosterStore();
      const localStaff =
        Array.isArray(store.staff) && store.staff.length > 0 ? store.staff : DEFAULT_STAFF;
      staffMember =
        localStaff.find(
          (s) =>
            s.employee_id?.toUpperCase() === demoEmployeeId &&
            s.is_active !== false &&
            s.status !== "inactive"
        ) ||
        localStaff.find(
          (s) => s.role === rawRole && s.is_active !== false && s.status !== "inactive"
        );
    }

    if (!staffMember) {
      return res.status(404).json({
        error: `No active staff account found for role "${rawRole}". Run the demo staff SQL seed first.`,
      });
    }

    res.json({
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
    res.status(500).json({ error: "Internal server error during demo login." });
  }
});

// GET /demo/status — Live operational counters + throttled lazy purge (max once per 10 mins)
router.get("/status", async (req, res) => {
  try {
    const now = Date.now();
    if (now - lastLazyPurgeAt >= LAZY_PURGE_THROTTLE_MS) {
      lastLazyPurgeAt = now;
      purgeDemoRecords({ olderThanHours: 2 }).catch((err) => {
        console.warn("Lazy demo purge warning:", err.message);
      });
    }

    const [tablesRes, sessionsRes, itemsRes] = await Promise.all([
      supabase
        .from("tables")
        .select("table_number, table_type, status, is_active")
        .eq("table_type", "dine_in")
        .order("table_number", { ascending: true }),
      supabase
        .from("table_sessions")
        .select("session_id, table_number, status")
        .neq("status", "completed")
        .neq("status", "cancelled"),
      supabase.from("order_items").select("id, status").in("status", ["pending", "preparing", "ready"]),
    ]);

    const activeTablesSet = new Set();
    for (const sess of sessionsRes.data || []) {
      const tNum = Number(sess.table_number);
      if (tNum > 0 && tNum <= 100) {
        activeTablesSet.add(tNum);
      }
    }

    const dineInRows = (tablesRes.data || []).filter((t) => t.is_active !== false);
    const availableTables = [];
    const dineInTables = [];

    for (const row of dineInRows) {
      const num = Number(row.table_number);
      const isOccupied = activeTablesSet.has(num) || row.status === "occupied";
      dineInTables.push({ tableNumber: num, isOccupied });
      if (!isOccupied) {
        availableTables.push(num);
      }
    }

    let openKdsItems = 0;
    let readyToServeItems = 0;
    for (const item of itemsRes.data || []) {
      if (item.status === "pending" || item.status === "preparing") {
        openKdsItems += 1;
      } else if (item.status === "ready") {
        readyToServeItems += 1;
      }
    }

    res.json({
      activeDineInTables: activeTablesSet.size,
      openKdsItems,
      readyToServeItems,
      availableTables,
      dineInTables,
    });
  } catch (err) {
    console.error("Demo Status Error:", err);
    res.status(500).json({ error: "Failed to fetch live demo status." });
  }
});

// POST /demo/reset — Purges demo (`is_demo = true`) records for one table or all demo data
router.post("/reset", async (req, res) => {
  const resetAll = Boolean(req.body?.resetAll);
  const parsed = parseInt(req.body?.tableNumber ?? "1", 10);
  const tableNumber = Number.isFinite(parsed) && parsed > 0 ? parsed : 1;

  try {
    const result = await purgeDemoRecords(resetAll ? {} : { tableNumber });

    res.json({
      success: true,
      resetAll,
      tableNumber: resetAll ? null : tableNumber,
      purgedSessions: result.purgedSessions,
      purgedOrders: result.purgedOrders,
      message: resetAll
        ? `Purged ${result.purgedSessions} demo session(s) and ${result.purgedOrders} order(s).`
        : `Reset demo data on Table #${tableNumber} (${result.purgedSessions} session, ${result.purgedOrders} order purged).`,
    });
  } catch (err) {
    console.error("Demo Reset Error:", err);
    res.status(500).json({ error: "Failed to reset demo data." });
  }
});

export default router;
