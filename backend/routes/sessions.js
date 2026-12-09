import express from "express";
import supabase from "../supabase.js";
import { isDemoRequest } from "../middleware/demoGuard.js";

const router = express.Router();

function normalizePhone(phone) {
  if (typeof phone !== "string") return null;
  const trimmed = phone.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function extractDeviceId(req) {
  const raw = req.headers["x-device-id"] || req.query?.device_id || req.body?.device_id || req.body?.deviceId;
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

async function getTableType(tableNumber) {
  const num = Number(tableNumber);
  if (Number.isNaN(num)) return "dine_in";
  const { data: tblRow } = await supabase
    .from("tables")
    .select("table_type")
    .eq("table_number", num)
    .maybeSingle();
  if (tblRow?.table_type) return tblRow.table_type;
  return num > 100 ? "parcel" : "dine_in";
}

async function sessionHasPlacedOrders(sessionId) {
  const { data: activeOrders, error: ordErr } = await supabase
    .from("orders")
    .select("id, order_serves ( order_items ( id, status ) )")
    .eq("session_id", sessionId)
    .neq("order_status", "cancelled");

  if (ordErr) throw ordErr;
  if (!activeOrders || activeOrders.length === 0) return false;

  for (const ord of activeOrders) {
    for (const serve of ord.order_serves || []) {
      for (const item of serve.order_items || []) {
        if (item.status !== "cancelled") {
          return true;
        }
      }
    }
  }
  return false;
}

async function linkDeviceToSession(deviceId, sessionId, tableNumber, tableType) {
  if (!deviceId || !sessionId || tableType === "parcel" || Number(tableNumber) > 100) return;
  const { error } = await supabase
    .from("device_sessions")
    .upsert(
      [{ device_id: deviceId, session_id: sessionId, table_number: Number(tableNumber) }],
      { onConflict: "device_id,session_id" }
    );
  if (error) {
    console.warn("device_sessions upsert warning:", error.message);
  }
}

async function findActiveDineInConflict(deviceId, targetTableNumber) {
  if (!deviceId) return null;

  const { data: linkedDevices, error: dsErr } = await supabase
    .from("device_sessions")
    .select(`
      session_id,
      table_number,
      table_sessions!inner (
        session_id,
        status,
        table_number
      )
    `)
    .eq("device_id", deviceId);

  if (dsErr) {
    console.warn("device_sessions lookup warning:", dsErr.message);
    return null;
  }

  if (!linkedDevices || linkedDevices.length === 0) return null;

  const openLinks = linkedDevices.filter((row) => {
    const st = row.table_sessions?.status;
    return st && !["completed", "cancelled", "closed"].includes(st);
  });

  if (openLinks.length === 0) return null;

  const linkedTableNums = [...new Set(openLinks.map((l) => Number(l.table_number)))];
  const { data: linkedTables } = await supabase
    .from("tables")
    .select("table_number, table_type")
    .in("table_number", linkedTableNums);

  const tableTypeMap = new Map(
    (linkedTables || []).map((t) => [
      Number(t.table_number),
      t.table_type || (Number(t.table_number) > 100 ? "parcel" : "dine_in"),
    ])
  );

  const conflictingLink = openLinks.find((link) => {
    const lTableNum = Number(link.table_number);
    const lType = tableTypeMap.get(lTableNum) || (lTableNum > 100 ? "parcel" : "dine_in");
    return lType === "dine_in" && targetTableNumber !== null && lTableNum !== Number(targetTableNumber);
  });

  if (!conflictingLink) return null;

  const hasPlacedOrders = await sessionHasPlacedOrders(conflictingLink.session_id);
  return {
    conflict: true,
    activeTableNumber: Number(conflictingLink.table_number),
    activeSessionId: conflictingLink.session_id,
    hasPlacedOrders,
  };
}

// 1. Get Active Session (or Create a New One, or load specific Sub-Tab session)
router.get("/", async (req, res) => {
  const { table, session } = req.query;
  if (!table && !session) return res.status(400).json({ error: "Table number or session ID is required" });

  const deviceId = extractDeviceId(req);

  try {
    // If a specific sub-tab session ID was scanned/requested
    if (session) {
      const { data: specificSession } = await supabase
        .from("table_sessions")
        .select("session_id, table_number, cart_items, tab_name, status, customer_phone")
        .eq("session_id", session)
        .neq("status", "completed")
        .neq("status", "cancelled")
        .maybeSingle();

      if (specificSession) {
        const specTableNum = Number(specificSession.table_number);
        const specTableType = await getTableType(specTableNum);

        if (specTableType === "dine_in" && deviceId) {
          const conflict = await findActiveDineInConflict(deviceId, specTableNum);
          if (conflict) {
            return res.status(409).json(conflict);
          }
          await linkDeviceToSession(deviceId, specificSession.session_id, specTableNum, specTableType);
        }

        return res.json({
          sessionId: specificSession.session_id,
          cart: specificSession.cart_items || [],
          tabName: specificSession.tab_name || "Main",
          tableNumber: specificSession.table_number,
          customerPhone: specificSession.customer_phone || null,
          customer_phone: specificSession.customer_phone || null,
        });
      }
    }

    const targetTableNum = Number(table);
    const targetTableType = await getTableType(targetTableNum);

    if (targetTableType === "dine_in" && deviceId) {
      const conflict = await findActiveDineInConflict(deviceId, targetTableNum);
      if (conflict) {
        return res.status(409).json(conflict);
      }
    }

    // Default to main active session for the table
    const { data: activeSession, error: fetchError } = await supabase
      .from("table_sessions")
      .select("session_id, cart_items, tab_name, customer_phone")
      .eq("table_number", table)
      .neq("status", "completed") 
      .neq("status", "cancelled") 
      .order("created_at", { ascending: false }) // Sort by newest first
      .limit(1)
      .maybeSingle(); 

    if (fetchError) throw fetchError;

    if (activeSession) {
      if (targetTableType === "dine_in" && deviceId) {
        await linkDeviceToSession(deviceId, activeSession.session_id, targetTableNum, targetTableType);
      }
      return res.json({
        sessionId: activeSession.session_id,
        cart: activeSession.cart_items || [],
        tabName: activeSession.tab_name || "Main",
        customerPhone: activeSession.customer_phone || null,
        customer_phone: activeSession.customer_phone || null,
      });
    }

    const newSessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const { error: insertError } = await supabase
      .from("table_sessions")
      .insert([{
        session_id: newSessionId,
        table_number: table,
        status: "active",
        cart_items: [],
        tab_name: "Main",
        is_demo: isDemoRequest(req),
      }]);

    if (insertError) throw insertError;

    if (targetTableType === "dine_in" && deviceId) {
      await linkDeviceToSession(deviceId, newSessionId, targetTableNum, targetTableType);
    }

    res.json({ sessionId: newSessionId, cart: [], tabName: "Main", customerPhone: null, customer_phone: null });

  } catch (err) {
    console.error("Get Session Error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// 2. The Master Sync Route
router.get("/:sessionId/sync", async (req, res) => {
  const { sessionId } = req.params;

  try {
    const { data: sessionData, error: sessionErr } = await supabase
      .from("table_sessions")
      .select("table_number, cart_items, status, tab_name, customer_phone")
      .eq("session_id", sessionId)
      .neq("status", "completed")
      .neq("status", "cancelled") // 🔥 FIX: Forces a 404 if the session was force closed!
      .single();

    if (sessionErr || !sessionData) return res.status(404).json({ error: "Session not found" });

    const { data: tableInfo, error: tableErr } = await supabase
      .from("tables")
      .select("id")
      .eq("table_number", sessionData.table_number)
      .single();

    if (tableErr) throw tableErr;

    const { data: activeOrder, error: orderErr } = await supabase
      .from("orders")
      .select(`
        id,
        customer_phone,
        order_serves (
          id,
          serve_number,
          order_items (
            id,
            menu_item_id,
            quantity,
            price,
            notes,
            status,
            is_parcel,
            packaging_charge,
            variant_name,
            menu_items (name)
          )
        )
      `)
      .eq("table_id", tableInfo.id)
      .eq("session_id", sessionId)
      .neq("order_status", "completed")
      .neq("order_status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (orderErr) throw orderErr;

    const formattedServes = [];
    if (activeOrder && activeOrder.order_serves) {
      for (const serve of activeOrder.order_serves) {
        let serveTotal = 0;
        
        const formattedItems = serve.order_items
          .filter(item => item !== null) 
          .map(item => {
            const isOutOfStock = item.status === "out_of_stock" || (item.notes && item.notes.includes("[OUT OF STOCK"));
            if (!isOutOfStock) {
              serveTotal += Number(item.price) * item.quantity;
            }
            return {
              id: item.menu_item_id,
              order_item_id: item.id,
              name: item.menu_items?.name || "Unknown Item",
              price: item.price,
              quantity: item.quantity,
              notes: item.notes,
              status: isOutOfStock ? "out_of_stock" : item.status,
              isOutOfStock: isOutOfStock,
              is_parcel: Boolean(item.is_parcel),
              packaging_charge: Number(item.packaging_charge) || 0,
              variant_name: item.variant_name || null,
              variantName: item.variant_name || null,
            };
          });

        if (formattedItems.length > 0) {
          formattedServes.push({
            serveNumber: serve.serve_number,
            items: formattedItems,
            serveTotal: serveTotal,
            sessionId: sessionId
          });
        }
      }
    }

    formattedServes.sort((a, b) => a.serveNumber - b.serveNumber);

    const resolvedPhone = sessionData.customer_phone || activeOrder?.customer_phone || null;

    res.json({
      cart: sessionData.cart_items || [],
      serves: formattedServes,
      sessionStatus: sessionData.status,
      tabName: sessionData.tab_name || "Main",
      tableNumber: sessionData.table_number,
      customerPhone: resolvedPhone,
      customer_phone: resolvedPhone,
    });
  } catch (err) {
    console.error("Sync Error:", err);
    res.status(500).json({ error: "Sync error" });
  }
});

// 3. Update the Shared Cart
router.patch("/:sessionId/cart", async (req, res) => {
  const { sessionId } = req.params;
  const { cart, customer_phone, customerPhone } = req.body;

  try {
    const updatePayload = { cart_items: cart };
    if (customer_phone !== undefined || customerPhone !== undefined) {
      updatePayload.customer_phone = normalizePhone(customer_phone ?? customerPhone);
    }

    const { error } = await supabase
      .from("table_sessions")
      .update(updatePayload)
      .eq("session_id", sessionId);
    
    if (error) throw error;

    res.json({ success: true });
  } catch (err) {
    console.error("Cart Update Error:", err);
    res.status(500).json({ error: "Cart update error" });
  }
});

// 4. Place a New Order
router.post("/:sessionId/orders", async (req, res) => {
  const { sessionId } = req.params;
  const { serveNumber, items, serveTotal, customer_phone, customerPhone } = req.body;
  const incomingPhone = normalizePhone(customer_phone ?? customerPhone);

  try {
    const { data: session, error: sessionErr } = await supabase
      .from("table_sessions")
      .select("table_number, customer_phone, is_demo")
      .eq("session_id", sessionId)
      .neq("status", "completed")
      .neq("status", "cancelled") 
      .single();
      
    if (sessionErr) throw sessionErr;

    const orderIsDemo = isDemoRequest(req) || Boolean(session?.is_demo);

    const { data: tableInfo, error: tableErr } = await supabase
      .from("tables")
      .select("id")
      .eq("table_number", session.table_number)
      .single();
    if (tableErr) throw tableErr;

    let orderId;
    const { data: existingOrder, error: orderFetchErr } = await supabase
      .from("orders")
      .select("id, serve_count, total_amount, customer_phone")
      .eq("table_id", tableInfo.id)
      .eq("session_id", sessionId)
      .neq("order_status", "completed")
      .neq("order_status", "cancelled")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (orderFetchErr) throw orderFetchErr;

    const resolvedPhone = incomingPhone || existingOrder?.customer_phone || session?.customer_phone || null;

    if (existingOrder) {
      orderId = existingOrder.id;
      const orderUpdate = {
        serve_count: existingOrder.serve_count + 1,
        total_amount: Number(existingOrder.total_amount) + Number(serveTotal),
      };
      if (resolvedPhone && resolvedPhone !== existingOrder.customer_phone) {
        orderUpdate.customer_phone = resolvedPhone;
      }

      const { error: updateErr } = await supabase
        .from("orders")
        .update(orderUpdate)
        .eq("id", orderId);
      
      if (updateErr) throw updateErr;
    } else {
      const { data: newOrder, error: newOrderErr } = await supabase
        .from("orders")
        .insert([{
          table_id: tableInfo.id,
          session_id: sessionId, 
          total_amount: serveTotal,
          serve_count: 1,
          order_status: "pending",
          customer_phone: resolvedPhone,
          is_demo: orderIsDemo,
        }])
        .select("id")
        .single();
      
      if (newOrderErr) throw newOrderErr;
      orderId = newOrder.id;
    }

    const { data: newServe, error: serveErr } = await supabase
      .from("order_serves")
      .insert([{
        order_id: orderId,
        serve_number: serveNumber,
        status: "received"
      }])
      .select("id")
      .single();
    
    if (serveErr) throw serveErr;
    const serveId = newServe.id;

    const orderItemsData = items.map(item => ({
      menu_item_id: item.id,
      quantity: item.quantity,
      price: item.price,
      serve_id: serveId,
      notes: item.notes || null,
      status: item.status || "waiting_confirmation",
      is_parcel: Boolean(item.is_parcel),
      packaging_charge: Number(item.packaging_charge) || 0,
      variant_name: item.variant_name || item.variantName || null,
    }));

    const { error: itemsErr } = await supabase
      .from("order_items")
      .insert(orderItemsData);
    
    if (itemsErr) throw itemsErr;

    const sessionUpdate = { cart_items: [] };
    if (resolvedPhone && resolvedPhone !== session?.customer_phone) {
      sessionUpdate.customer_phone = resolvedPhone;
    }

    const { error: clearCartErr } = await supabase
      .from("table_sessions")
      .update(sessionUpdate)
      .eq("session_id", sessionId);
    
    if (clearCartErr) throw clearCartErr;

    res.status(201).json({ success: true });
  } catch (err) {
    console.error("Order Placement Error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// 5. Request Bill
router.post("/:sessionId/bill", async (req, res) => {
  const { sessionId } = req.params;
  const { paymentMethod } = req.body; 

  try {
    const finalStatus = paymentMethod ? `billed_${paymentMethod}` : "billed";

    const { error: sessionErr } = await supabase
      .from("table_sessions")
      .update({ status: finalStatus })
      .eq("session_id", sessionId);

    if (sessionErr) throw sessionErr;

    res.json({ success: true, message: "Bill requested successfully." });
  } catch (err) {
    console.error("Billing Error:", err);
    res.status(500).json({ error: "Failed to request bill" });
  }
});

// 6. Cancel Session
router.post("/:sessionId/cancel", async (req, res) => {
  const { sessionId } = req.params;

  try {
    const { error } = await supabase
      .from("table_sessions")
      .update({ status: "cancelled" })
      .eq("session_id", sessionId);

    if (error) throw error;

    await supabase
      .from("device_sessions")
      .delete()
      .eq("session_id", sessionId);

    res.json({ success: true, message: "Session cancelled." });
  } catch (err) {
    console.error("Cancel Error:", err);
    res.status(500).json({ error: "Failed to cancel session" });
  }
});

// 7. Switch Dine-In Table (Allowed only when current session has 0 placed orders)
router.post("/switch-table", async (req, res) => {
  const deviceId = extractDeviceId(req);
  const fromSessionId = req.body?.from_session_id || req.body?.fromSessionId;
  const toTableNumber = req.body?.to_table_number || req.body?.toTableNumber;

  if (!deviceId || !fromSessionId) {
    return res.status(400).json({ error: "device_id and from_session_id are required" });
  }

  try {
    const hasOrders = await sessionHasPlacedOrders(fromSessionId);
    if (hasOrders) {
      return res.status(403).json({
        error: "Orders already placed. Please reach out to a waiter to change tables.",
      });
    }

    const { error: delErr } = await supabase
      .from("device_sessions")
      .delete()
      .eq("device_id", deviceId)
      .eq("session_id", fromSessionId);

    if (delErr) throw delErr;

    res.json({
      success: true,
      toTableNumber: toTableNumber ? Number(toTableNumber) : null,
    });
  } catch (err) {
    console.error("Switch Table Error:", err);
    res.status(500).json({ error: "Failed to switch table" });
  }
});

// 🔥 NEW & IMPROVED: Fetch available parcel tokens (Tables > 100)
router.get("/available-parcels", async (req, res) => {
  try {
    // 1. Get all parcel tables
    const { data: tables, error: tablesErr } = await supabase
      .from("tables")
      .select("table_number")
      .gt("table_number", 100)
      .order("table_number", { ascending: true });

    if (tablesErr) throw tablesErr;

    // 2. Get active sessions for parcels
    const { data: activeSessions, error: sessionsErr } = await supabase
      .from("table_sessions")
      .select("table_number")
      .gt("table_number", 100)
      .neq("status", "completed")
      .neq("status", "cancelled");

    if (sessionsErr) throw sessionsErr;

    // 3. Filter out tables that already have an active session
    const busyTableNumbers = activeSessions.map(s => s.table_number);
    const availableParcels = tables
        .map(t => t.table_number)
        .filter(num => !busyTableNumbers.includes(num));

    res.json({ parcels: availableParcels });
  } catch (err) {
    console.error("Fetch Parcels Error:", err);
    res.status(500).json({ error: "Failed to fetch parcels" });
  }
});

export default router;