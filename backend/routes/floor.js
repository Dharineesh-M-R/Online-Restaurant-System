import express from "express";
import supabase from "../supabase.js";

const router = express.Router();

// =========================================================================
// 1. ZONES CRUD
// =========================================================================

// GET /management/floor/zones - List zones with table count & total seating capacity
router.get("/zones", async (req, res) => {
  try {
    const { data: zones, error: zonesErr } = await supabase
      .from("dining_zones")
      .select("id, name, color, created_at")
      .order("name", { ascending: true });

    if (zonesErr) throw zonesErr;

    // Fetch active dine-in tables to compute counts per zone
    const { data: tables, error: tablesErr } = await supabase
      .from("tables")
      .select("id, zone_id, capacity, is_active, status, table_type")
      .eq("table_type", "dine_in")
      .eq("is_active", true);

    if (tablesErr) throw tablesErr;

    const zoneStats = (zones || []).map((zone) => {
      const zoneTables = (tables || []).filter((t) => t.zone_id === zone.id);
      const totalSeats = zoneTables.reduce((sum, t) => sum + (t.capacity || 4), 0);
      const occupiedTables = zoneTables.filter((t) => t.status === "occupied").length;

      return {
        ...zone,
        tableCount: zoneTables.length,
        totalSeats,
        occupiedTables,
      };
    });

    // Unassigned tables calculation
    const unassignedTables = (tables || []).filter((t) => !t.zone_id);
    const unassignedStats = {
      id: "unassigned",
      name: "Unassigned",
      color: "#94a3b8",
      tableCount: unassignedTables.length,
      totalSeats: unassignedTables.reduce((sum, t) => sum + (t.capacity || 4), 0),
      occupiedTables: unassignedTables.filter((t) => t.status === "occupied").length,
    };

    res.json({
      success: true,
      zones: zoneStats,
      unassigned: unassignedStats,
    });
  } catch (err) {
    console.error("Get zones error:", err);
    res.status(500).json({ error: "Failed to load dining zones" });
  }
});

// POST /management/floor/zones - Create a new zone
router.post("/zones", async (req, res) => {
  const { name, color } = req.body;
  if (!name || !name.trim()) {
    return res.status(400).json({ error: "Zone name is required" });
  }

  try {
    const finalColor = color && color.trim() ? color.trim() : "#f97316";

    const { data, error } = await supabase
      .from("dining_zones")
      .insert([{ name: name.trim(), color: finalColor }])
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return res.status(400).json({ error: "A zone with this name already exists" });
      }
      throw error;
    }

    res.status(201).json({ success: true, zone: data });
  } catch (err) {
    console.error("Create zone error:", err);
    res.status(500).json({ error: "Failed to create dining zone" });
  }
});

// PATCH /management/floor/zones/:id - Update zone name or color
router.patch("/zones/:id", async (req, res) => {
  const { id } = req.params;
  const { name, color } = req.body;

  try {
    const updatePayload = {};
    if (name && name.trim()) updatePayload.name = name.trim();
    if (color && color.trim()) updatePayload.color = color.trim();

    if (Object.keys(updatePayload).length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    const { data, error } = await supabase
      .from("dining_zones")
      .update(updatePayload)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      if (error.code === "23505") {
        return res.status(400).json({ error: "A zone with this name already exists" });
      }
      throw error;
    }

    res.json({ success: true, zone: data });
  } catch (err) {
    console.error("Update zone error:", err);
    res.status(500).json({ error: "Failed to update zone" });
  }
});

// DELETE /management/floor/zones/:id - Delete zone (sets table zone_id = NULL)
router.delete("/zones/:id", async (req, res) => {
  const { id } = req.params;

  try {
    // Explicitly unassign tables first to guarantee no foreign key issue
    await supabase.from("tables").update({ zone_id: null }).eq("zone_id", id);

    const { error } = await supabase.from("dining_zones").delete().eq("id", id);
    if (error) throw error;

    res.json({ success: true, message: "Zone deleted successfully" });
  } catch (err) {
    console.error("Delete zone error:", err);
    res.status(500).json({ error: "Failed to delete zone" });
  }
});

// =========================================================================
// 2. TABLES & PARCEL TOKENS CRUD
// =========================================================================

// GET /management/floor/tables - List all tables & parcel tokens with joined zone
router.get("/tables", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("tables")
      .select(`
        id,
        table_number,
        qr_code,
        status,
        zone_id,
        capacity,
        table_type,
        is_active,
        created_at,
        dining_zones ( id, name, color )
      `)
      .order("table_number", { ascending: true });

    if (error) throw error;

    res.json({ success: true, tables: data || [] });
  } catch (err) {
    console.error("Get tables error:", err);
    res.status(500).json({ error: "Failed to fetch tables" });
  }
});

// POST /management/floor/tables - Add single dine-in table OR batch parcel tokens
router.post("/tables", async (req, res) => {
  const { table_type = "dine_in", table_number, zone_id, capacity = 4, batchCount = 1 } = req.body;

  try {
    if (table_type === "parcel") {
      // 1. Batch create Parcel Tokens (Token numbers >= 101)
      const count = Math.max(1, Math.min(10, parseInt(batchCount, 10) || 1));

      // Query highest existing parcel token number
      const { data: existingParcels } = await supabase
        .from("tables")
        .select("table_number")
        .gte("table_number", 101)
        .order("table_number", { ascending: false })
        .limit(1);

      const highestNumber =
        existingParcels && existingParcels.length > 0
          ? Number(existingParcels[0].table_number)
          : 100;

      const newRows = [];
      const now = Date.now();
      for (let i = 1; i <= count; i++) {
        const nextNum = highestNumber + i;
        newRows.push({
          table_number: nextNum,
          table_type: "parcel",
          capacity: 1,
          is_active: true,
          status: "available",
          zone_id: null,
          qr_code: `qr_parcel_${nextNum}_${now}_${i}`,
        });
      }

      const { data: inserted, error: insertErr } = await supabase
        .from("tables")
        .insert(newRows)
        .select(`
          id,
          table_number,
          qr_code,
          status,
          zone_id,
          capacity,
          table_type,
          is_active,
          created_at,
          dining_zones ( id, name, color )
        `);

      if (insertErr) throw insertErr;

      return res.status(201).json({
        success: true,
        message: `Created ${count} parcel token(s)`,
        tokens: inserted,
      });
    }

    // 2. Single Dine-In Table
    const parsedTableNum = parseInt(table_number, 10);
    if (!parsedTableNum || parsedTableNum <= 0) {
      return res.status(400).json({ error: "Valid table number is required" });
    }
    if (parsedTableNum > 100) {
      return res.status(400).json({ error: "Dine-in table numbers must be 1 to 100. Numbers > 100 are reserved for parcel tokens." });
    }

    const parsedCapacity = Math.max(1, parseInt(capacity, 10) || 4);
    const uniqueQr = `qr_table_${parsedTableNum}_${Date.now()}`;

    const { data: inserted, error: insertErr } = await supabase
      .from("tables")
      .insert([
        {
          table_number: parsedTableNum,
          zone_id: zone_id || null,
          capacity: parsedCapacity,
          table_type: "dine_in",
          is_active: true,
          status: "available",
          qr_code: uniqueQr,
        },
      ])
      .select(`
        id,
        table_number,
        qr_code,
        status,
        zone_id,
        capacity,
        table_type,
        is_active,
        created_at,
        dining_zones ( id, name, color )
      `)
      .single();

    if (insertErr) {
      if (insertErr.code === "23505") {
        return res.status(400).json({ error: `Table #${parsedTableNum} already exists` });
      }
      throw insertErr;
    }

    res.status(201).json({ success: true, table: inserted });
  } catch (err) {
    console.error("Create table error:", err);
    res.status(500).json({ error: "Failed to create table" });
  }
});

// PATCH /management/floor/tables/:id - Update zone, capacity, or soft active status
router.patch("/tables/:id", async (req, res) => {
  const { id } = req.params;
  const { zone_id, capacity, is_active } = req.body;

  try {
    const updatePayload = {};
    if (zone_id !== undefined) updatePayload.zone_id = zone_id || null;
    if (capacity !== undefined) updatePayload.capacity = Math.max(1, parseInt(capacity, 10) || 4);
    if (is_active !== undefined) updatePayload.is_active = Boolean(is_active);

    if (Object.keys(updatePayload).length === 0) {
      return res.status(400).json({ error: "No fields to update" });
    }

    const { data, error } = await supabase
      .from("tables")
      .update(updatePayload)
      .eq("id", id)
      .select(`
        id,
        table_number,
        qr_code,
        status,
        zone_id,
        capacity,
        table_type,
        is_active,
        created_at,
        dining_zones ( id, name, color )
      `)
      .single();

    if (error) throw error;

    res.json({ success: true, table: data });
  } catch (err) {
    console.error("Update table error:", err);
    res.status(500).json({ error: "Failed to update table" });
  }
});

// DELETE /management/floor/tables/:id - Delete if no order/session history, else guard
router.delete("/tables/:id", async (req, res) => {
  const { id } = req.params;

  try {
    // 1. Fetch table details
    const { data: table, error: tableErr } = await supabase
      .from("tables")
      .select("id, table_number")
      .eq("id", id)
      .maybeSingle();

    if (tableErr || !table) {
      return res.status(404).json({ error: "Table not found" });
    }

    // 2. Check for order history
    const { count: orderCount } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("table_id", id);

    // 3. Check for session history
    const { count: sessionCount } = await supabase
      .from("table_sessions")
      .select("session_id", { count: "exact", head: true })
      .eq("table_number", table.table_number);

    const totalHistory = (orderCount || 0) + (sessionCount || 0);

    if (totalHistory > 0) {
      return res.status(400).json({
        error: `Table #${table.table_number} has ${totalHistory} past orders/sessions linked to it. To protect billing and tax history, please disable (deactivate) this table instead of deleting it.`,
        canDeactivate: true,
      });
    }

    // 4. Safe to hard-delete
    const { error: delErr } = await supabase.from("tables").delete().eq("id", id);
    if (delErr) throw delErr;

    res.json({
      success: true,
      message: `Table #${table.table_number} deleted successfully`,
    });
  } catch (err) {
    console.error("Delete table error:", err);
    res.status(500).json({ error: "Failed to delete table" });
  }
});

export default router;
