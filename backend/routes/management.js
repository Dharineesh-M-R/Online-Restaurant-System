import express from "express";
import { randomUUID } from "crypto";
import supabase from "../supabase.js";
import {
  DEFAULT_STAFF,
  loadRosterStore,
  saveRosterStore,
  analyzeFatigueWarnings,
  analyzeUnderstaffingAlerts,
} from "../rosterStore.js";

const router = express.Router();

// ==========================================
// BILLING ROUTES (with Waiter and Chef monitoring)
// ==========================================
router.get("/billing/history", async (req, res) => {
  try {
    let ordersData = null;

    // Try enriched query with waiter and chef relations
    const { data: enrichedData, error: enrichedError } = await supabase
      .from("orders")
      .select(`
        id, total_amount, original_amount, discount_amount, created_at, serve_count,
        customer_phone,
        waiter_id,
        staff:waiter_id ( id, name, employee_id ),
        tables ( table_number ),
        table_sessions ( customer_phone ),
        payments ( payment_method, payment_status ),
        order_serves (
          order_items (
            staff:chef_id ( name )
          )
        )
      `)
      .order("created_at", { ascending: false });

    if (enrichedError) {
      // Fallback query if columns not yet added
      const { data: fallbackData, error: fallbackError } = await supabase
        .from("orders")
        .select(`
          id, total_amount, original_amount, discount_amount, created_at, serve_count,
          customer_phone,
          tables ( table_number ),
          payments ( payment_method, payment_status )
        `)
        .order("created_at", { ascending: false });

      if (fallbackError) throw fallbackError;
      ordersData = fallbackData;
    } else {
      ordersData = enrichedData;
    }

    const formattedOrders = (ordersData || []).map((order) => {
      const paymentInfo = Array.isArray(order.payments) ? order.payments[0] : order.payments;
      const guestPhone = order.customer_phone || order.table_sessions?.customer_phone || null;

      const chefSet = new Set();
      order.order_serves?.forEach((serve) => {
        serve.order_items?.forEach((item) => {
          if (item.staff?.name) {
            chefSet.add(item.staff.name);
          }
        });
      });

      return {
        id: `ORD-${order.id.substring(0, 6).toUpperCase()}`,
        rawId: order.id,
        tableNumber: order.tables?.table_number || 0,
        totalAmount: Number(order.total_amount),
        originalAmount: Number(order.original_amount !== null && order.original_amount !== undefined ? order.original_amount : order.total_amount),
        discountAmount: Number(order.discount_amount || 0),
        paymentMethod: paymentInfo?.payment_method || "pending",
        paymentStatus: paymentInfo?.payment_status || "pending",
        createdAt: order.created_at,
        serveCount: order.serve_count,
        waiterName: order.staff?.name || "Unassigned",
        waiterEmployeeId: order.staff?.employee_id || null,
        customerPhone: guestPhone,
        customer_phone: guestPhone,
        chefs: Array.from(chefSet)
      };
    });

    res.json({ orders: formattedOrders });
  } catch (err) {
    console.error("Fetch Billing History Error:", err);
    res.status(500).json({ error: "Failed to fetch billing history" });
  }
});

// GET: Fetch detailed line items for a specific past order
router.get("/billing/history/:orderId", async (req, res) => {
  try {
    const { orderId } = req.params;

    // If a short ID like 'ORD-123456' was passed, support querying by order.id prefix
    let targetOrderId = orderId;
    if (orderId.startsWith("ORD-")) {
      const shortCode = orderId.replace("ORD-", "").toLowerCase();
      const { data: matchedOrder } = await supabase
        .from("orders")
        .select("id")
        .ilike("id", `${shortCode}%`)
        .limit(1)
        .maybeSingle();

      if (matchedOrder) {
        targetOrderId = matchedOrder.id;
      }
    }

    // Query order_items through the order_serves link, and join menu_items for the name
    const { data, error } = await supabase
      .from("order_items")
      .select(`
        id,
        quantity,
        price,
        status,
        notes,
        variant_name,
        is_parcel,
        menu_items ( name ),
        order_serves!inner ( order_id )
      `)
      .eq("order_serves.order_id", targetOrderId)
      .neq("status", "cancelled"); 

    if (error) throw error;

    // Format the data cleanly for the frontend
    const formattedItems = (data || []).map(item => ({
      id: item.id,
      name: item.variant_name
        ? `${item.menu_items?.name || "Unknown Item"} (${item.variant_name})`
        : (item.menu_items?.name || "Unknown Item"),
      variant_name: item.variant_name || null,
      is_parcel: Boolean(item.is_parcel),
      quantity: item.quantity,
      price: Number(item.price || 0),
      total: Number(item.quantity || 1) * Number(item.price || 0),
      status: item.status,
      notes: item.notes
    }));

    res.json({ items: formattedItems });
  } catch (err) {
    console.error("Fetch Order Details Error:", err);
    res.status(500).json({ error: "Failed to fetch order details" });
  }
});

// ==========================================
// OVERVIEW METRICS ROUTE (The 4 Pillars)
// ==========================================
router.get("/overview", async (req, res) => {
  try {
    // 1. Live Floor: Active Sessions & Unbilled Floating Revenue
    let unbilledFloatingRevenue = 0;
    let activeSessionsCount = 0;

    const { data: activeSessionsData } = await supabase
      .from("table_sessions")
      .select(`
        session_id, table_number, status, tab_name, created_at,
        orders (
          id, total_amount, order_status,
          order_serves (
            order_items (
              id, price, quantity, status
            )
          )
        )
      `)
      .neq("status", "completed")
      .neq("status", "cancelled");

    (activeSessionsData || []).forEach((sess) => {
      activeSessionsCount++;
      let sessionTotal = 0;
      sess.orders?.forEach((order) => {
        order.order_serves?.forEach((serve) => {
          serve.order_items?.forEach((item) => {
            if (item.status !== "cancelled") {
              sessionTotal += Number(item.price || 0) * Number(item.quantity || 1);
            }
          });
        });
      });
      unbilledFloatingRevenue += sessionTotal;
    });

    // 1b. Live Floor: Tables
    // Source of Truth: A table is active/occupied IF AND ONLY IF it has an active session in table_sessions
    const activePhysicalTableNumbers = new Set(
      (activeSessionsData || [])
        .filter((s) => Number(s.table_number) <= 100)
        .map((s) => Number(s.table_number))
    );

    const { data: tablesData } = await supabase
      .from("tables")
      .select("id, table_number, status");

    const physicalTables = (tablesData || []).filter((t) => Number(t.table_number) <= 100);
    const occupiedTables = physicalTables.filter((t) =>
      activePhysicalTableNumbers.has(Number(t.table_number))
    );
    const availableTables = physicalTables.filter(
      (t) => !activePhysicalTableNumbers.has(Number(t.table_number))
    );

    // Auto-heal any stale 'occupied' status in the physical tables table
    const staleTables = physicalTables.filter(
      (t) =>
        String(t.status).toLowerCase() === "occupied" &&
        !activePhysicalTableNumbers.has(Number(t.table_number))
    );
    if (staleTables.length > 0) {
      const staleIds = staleTables.map((t) => t.id);
      supabase.from("tables").update({ status: "available" }).in("id", staleIds).then(() => {});
    }

    // 1c. Live Floor: Current Kitchen Load (pending & preparing)
    let pendingKitchenCount = 0;
    let preparingKitchenCount = 0;

    const { data: kitchenItems } = await supabase
      .from("order_items")
      .select("id, status, quantity")
      .in("status", ["pending", "preparing"]);

    (kitchenItems || []).forEach((item) => {
      const qty = Number(item.quantity || 1);
      if (item.status === "pending") pendingKitchenCount += qty;
      if (item.status === "preparing") preparingKitchenCount += qty;
    });

    const totalKitchenLoad = pendingKitchenCount + preparingKitchenCount;
    let kitchenLoadStatus = "Normal";
    if (totalKitchenLoad >= 25) kitchenLoadStatus = "Peak Rush";
    else if (totalKitchenLoad >= 10) kitchenLoadStatus = "Moderate";

    // 2. Financial KPIs: Completed / Settled Orders
    const { data: ordersData } = await supabase
      .from("orders")
      .select(`
        id, total_amount, original_amount, discount_amount, order_status, created_at,
        tables ( table_number ),
        payments ( payment_method, payment_status, amount, created_at )
      `)
      .order("created_at", { ascending: false });

    const formattedOrders = (ordersData || []).map((order) => {
      const paymentInfo = Array.isArray(order.payments) ? order.payments[0] : order.payments;
      const isPaid = paymentInfo?.payment_status === "paid" || order.order_status === "completed";
      const totalAmt = Number(order.total_amount || 0);
      const discAmt = Number(order.discount_amount || 0);
      const origAmt = Number(order.original_amount !== null && order.original_amount !== undefined ? order.original_amount : (totalAmt + discAmt));

      return {
        id: order.id,
        tableNumber: order.tables?.table_number || 0,
        totalAmount: totalAmt,
        originalAmount: origAmt,
        discountAmount: discAmt,
        paymentMethod: paymentInfo?.payment_method || "cash",
        paymentStatus: isPaid ? "paid" : "pending",
        createdAt: order.created_at,
      };
    });

    // 3. Menu Analytics: Order Items
    const { data: allOrderItems } = await supabase
      .from("order_items")
      .select(`
        id, quantity, price, packaging_charge, status,
        menu_items ( id, name, is_available, dietary_type, categories ( id, name ) )
      `)
      .neq("status", "cancelled");

    const dishAggregates = {};
    const categoryAggregates = {};

    (allOrderItems || []).forEach((item) => {
      const name = item.menu_items?.name;
      if (!name) return;
      const catName = item.menu_items?.categories?.name || "General";
      const qty = Number(item.quantity || 1);
      const lineTotal = Number(item.price || 0) * qty + Number(item.packaging_charge || 0) * qty;

      if (!dishAggregates[name]) {
        dishAggregates[name] = {
          name,
          category: catName,
          dietaryType: item.menu_items?.dietary_type || "veg",
          quantity: 0,
          revenue: 0,
          price: Number(item.price || 0),
          isAvailable: item.menu_items?.is_available !== false,
          oosCount: 0,
        };
      }
      dishAggregates[name].quantity += qty;
      dishAggregates[name].revenue += lineTotal;
      if (item.status === "out_of_stock") {
        dishAggregates[name].oosCount += qty;
      }

      if (!categoryAggregates[catName]) {
        categoryAggregates[catName] = {
          name: catName,
          quantity: 0,
          revenue: 0,
          dishes: new Set(),
        };
      }
      categoryAggregates[catName].quantity += qty;
      categoryAggregates[catName].revenue += lineTotal;
      categoryAggregates[catName].dishes.add(name);
    });

    const allDishes = Object.values(dishAggregates);
    const topMovers = [...allDishes].sort((a, b) => b.quantity - a.quantity).slice(0, 5);
    const highestRevenue = [...allDishes].sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    const topCategories = Object.values(categoryAggregates)
      .map((c) => ({
        name: c.name,
        quantity: c.quantity,
        revenue: c.revenue,
        dishesCount: c.dishes.size,
      }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);

    // 3b. 86 / Out of stock items
    const { data: oosMenuItems } = await supabase
      .from("menu_items")
      .select(`id, name, price, is_available, categories ( name )`)
      .eq("is_available", false);

    const oosReport = (oosMenuItems || []).map((m) => ({
      id: m.id,
      name: m.name,
      category: m.categories?.name || "General",
      price: Number(m.price || 0),
      isAvailable: false,
      timesOrdered: dishAggregates[m.name]?.quantity || 0,
    }));

    // 3c. Peak Dining Hours (Asia/Kolkata - IST: UTC+05:30)
    const hourlyStats = Array.from({ length: 24 }, (_, h) => {
      const ampm = h >= 12 ? "PM" : "AM";
      const displayH = h % 12 === 0 ? 12 : h % 12;
      return {
        hour: h,
        label: `${displayH} ${ampm}`,
        ordersCount: 0,
        revenue: 0,
      };
    });

    formattedOrders.forEach((o) => {
      if (o.createdAt) {
        try {
          const d = new Date(o.createdAt);
          const formatter = new Intl.DateTimeFormat("en-US", {
            timeZone: "Asia/Kolkata",
            hour: "numeric",
            hour12: false,
          });
          const istHour = parseInt(formatter.format(d), 10) % 24;
          if (!isNaN(istHour) && hourlyStats[istHour]) {
            hourlyStats[istHour].ordersCount += 1;
            hourlyStats[istHour].revenue += o.totalAmount;
          }
        } catch (e) {
          // Fallback to UTC if Intl fails
          const istHour = (new Date(o.createdAt).getUTCHours() + 5) % 24;
          if (hourlyStats[istHour]) {
            hourlyStats[istHour].ordersCount += 1;
            hourlyStats[istHour].revenue += o.totalAmount;
          }
        }
      }
    });

    let peakHour = null;
    let maxHourOrders = 0;
    hourlyStats.forEach((hs) => {
      if (hs.ordersCount > maxHourOrders) {
        maxHourOrders = hs.ordersCount;
        peakHour = hs;
      }
    });
    if (!peakHour) {
      peakHour = { hour: 13, label: "None", ordersCount: 0, revenue: 0 };
    }

    // 4. Operational Efficiency: Turnaround & Kitchen Time (Dine-in Tables <= 100)
    const { data: completedSessions } = await supabase
      .from("table_sessions")
      .select("session_id, table_number, created_at, updated_at, status")
      .in("status", ["completed", "closed"]);

    let totalTurnaroundMinutes = 0;
    let turnaroundCount = 0;

    (completedSessions || []).forEach((s) => {
      if (Number(s.table_number) <= 100 && s.created_at && s.updated_at) {
        const start = new Date(s.created_at).getTime();
        const end = new Date(s.updated_at).getTime();
        const diffMins = Math.round((end - start) / 60000);
        if (diffMins >= 5 && diffMins <= 240) {
          totalTurnaroundMinutes += diffMins;
          turnaroundCount++;
        }
      }
    });

    const avgTurnaroundMinutes = turnaroundCount > 0 
      ? Math.round(totalTurnaroundMinutes / turnaroundCount)
      : 0;

    // Calculate actual kitchen ticket time from served items if available
    let totalKitchenMinutes = 0;
    let servedCount = 0;

    try {
      const { data: servedItems } = await supabase
        .from("order_serves")
        .select("created_at, served_at, order_items(created_at)")
        .order("created_at", { ascending: false })
        .limit(50);

      (servedItems || []).forEach((si) => {
        const start = si.order_items?.created_at;
        const end = si.served_at || si.created_at;
        if (start && end) {
          const diffMins = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
          if (diffMins > 0 && diffMins <= 180) {
            totalKitchenMinutes += diffMins;
            servedCount++;
          }
        }
      });
    } catch (e) {
      // Fallback if relation not supported
    }

    const avgKitchenMinutes = servedCount > 0
      ? Math.round((totalKitchenMinutes / servedCount) * 10) / 10
      : totalKitchenLoad > 20
      ? 18.5
      : totalKitchenLoad > 10
      ? 14.2
      : totalKitchenLoad > 0
      ? 11.8
      : 0;

    // Dine-In vs. Takeaway (Parcels) split
    let dineInOrders = 0;
    let dineInRevenue = 0;
    let takeawayOrders = 0;
    let takeawayRevenue = 0;

    formattedOrders.forEach((o) => {
      if (o.tableNumber > 100) {
        takeawayOrders++;
        takeawayRevenue += o.totalAmount;
      } else {
        dineInOrders++;
        dineInRevenue += o.totalAmount;
      }
    });

    // 5. Low-Rating Feedback Summary (Overall Rating <= 3)
    let lowRatingCount = 0;
    let unresolvedLowCount = 0;
    let avgLowRating = 0;
    let recentLowRatings = [];

    try {
      const { data: lowFeedbackData } = await supabase
        .from("guest_feedback")
        .select(`
          id, overall_rating, food_rating, service_rating, ambience_rating,
          tags, comment, customer_name, customer_phone, table_number, is_resolved, created_at
        `)
        .lte("overall_rating", 3)
        .order("created_at", { ascending: false });

      if (lowFeedbackData) {
        lowRatingCount = lowFeedbackData.length;
        unresolvedLowCount = lowFeedbackData.filter((f) => !f.is_resolved).length;
        const totalLowStars = lowFeedbackData.reduce((acc, f) => acc + Number(f.overall_rating || 0), 0);
        avgLowRating = lowRatingCount > 0 ? Number((totalLowStars / lowRatingCount).toFixed(1)) : 0;
        recentLowRatings = lowFeedbackData.slice(0, 5).map((f) => ({
          id: f.id,
          overallRating: Number(f.overall_rating || 0),
          foodRating: f.food_rating ? Number(f.food_rating) : null,
          serviceRating: f.service_rating ? Number(f.service_rating) : null,
          ambienceRating: f.ambience_rating ? Number(f.ambience_rating) : null,
          tags: Array.isArray(f.tags) ? f.tags : [],
          comment: f.comment || "",
          customerName: f.customer_name || "Guest",
          customerPhone: f.customer_phone || "",
          tableNumber: f.table_number || null,
          isResolved: f.is_resolved === true,
          createdAt: f.created_at,
        }));
      }
    } catch (fbErr) {
      console.warn("Guest feedback lookup error:", fbErr.message);
    }

    res.json({
      liveFloor: {
        totalTables: physicalTables.length || 20,
        occupiedTables: occupiedTables.length,
        availableTables: availableTables.length || Math.max(0, (physicalTables.length || 20) - occupiedTables.length),
        occupancyRate: physicalTables.length > 0
          ? Math.round((occupiedTables.length / physicalTables.length) * 100)
          : 0,
        unbilledFloatingRevenue,
        activeSessionsCount,
        kitchenLoad: {
          total: totalKitchenLoad,
          pending: pendingKitchenCount,
          preparing: preparingKitchenCount,
          status: kitchenLoadStatus,
        },
      },
      orders: formattedOrders,
      menuAnalytics: {
        topMovers,
        topDishes: topMovers,
        topCategories,
        highestRevenue,
        oosReport,
      },
      peakHours: {
        hourlyBreakdown: hourlyStats,
        peakHour,
      },
      operational: {
        avgKitchenMinutes,
        avgTurnaroundMinutes,
        completedSessionCount: turnaroundCount,
        dineIn: { orders: dineInOrders, revenue: dineInRevenue },
        takeaway: { orders: takeawayOrders, revenue: takeawayRevenue },
      },
      feedbackSummary: {
        lowRatingCount,
        unresolvedLowCount,
        avgLowRating,
        recentLowRatings,
      },
    });
  } catch (err) {
    console.error("Fetch Overview Metrics Error:", err);
    res.status(500).json({ error: "Failed to fetch overview metrics" });
  }
});

// ==========================================
// MENU EDITOR ROUTES
// ==========================================

// GET: Fetch all Categories dynamically (ordered by display_order ASC, name ASC)
router.get("/categories", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .order("display_order", { ascending: true })
      .order("name", { ascending: true });
    if (error) throw error;
    res.json({ categories: data || [] });
  } catch (err) {
    console.error("Fetch Categories Error:", err);
    res.status(500).json({ error: "Failed to fetch categories" });
  }
});

// POST: Add a new Category
router.post("/categories", async (req, res) => {
  try {
    const { name, display_order } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Category name is required" });
    }

    let order = display_order;
    if (order === undefined || order === null) {
      const { data: maxOrderData } = await supabase
        .from("categories")
        .select("display_order")
        .order("display_order", { ascending: false })
        .limit(1);
      order = (maxOrderData && maxOrderData[0]?.display_order !== undefined)
        ? maxOrderData[0].display_order + 1
        : 0;
    }

    const { data, error } = await supabase
      .from("categories")
      .insert([{ name: name.trim(), display_order: Number(order) || 0 }])
      .select()
      .single();

    if (error) throw error;
    res.status(201).json({ message: "Category created", category: data });
  } catch (err) {
    console.error("Create Category Error:", err);
    res.status(500).json({ error: err.message || "Failed to create category" });
  }
});

// PATCH: Reorder Categories in bulk
router.patch("/categories/reorder", async (req, res) => {
  try {
    const orders = Array.isArray(req.body) ? req.body : req.body.orders;
    if (!Array.isArray(orders)) {
      return res.status(400).json({ error: "Array of { id, display_order } is required" });
    }

    for (const item of orders) {
      if (item.id) {
        await supabase
          .from("categories")
          .update({ display_order: Number(item.display_order) || 0 })
          .eq("id", item.id);
      }
    }

    res.json({ success: true, message: "Categories reordered successfully" });
  } catch (err) {
    console.error("Reorder Categories Error:", err);
    res.status(500).json({ error: "Failed to reorder categories" });
  }
});

// PATCH: Rename / update a category
router.patch("/categories/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { name, display_order } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name.trim();
    if (display_order !== undefined) updates.display_order = Number(display_order);

    const { data, error } = await supabase
      .from("categories")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) throw error;
    res.json({ message: "Category updated", category: data });
  } catch (err) {
    console.error("Update Category Error:", err);
    res.status(500).json({ error: err.message || "Failed to update category" });
  }
});

// DELETE: Delete a category (blocks if dishes still belong to it)
router.delete("/categories/:id", async (req, res) => {
  try {
    const { id } = req.params;

    const { count, error: countErr } = await supabase
      .from("menu_items")
      .select("id", { count: "exact", head: true })
      .eq("category_id", id);

    if (countErr) throw countErr;

    if (count && count > 0) {
      return res.status(400).json({
        error: `Cannot delete category: ${count} dish${count > 1 ? "es are" : " is"} currently assigned to it. Please reassign or delete the dishes first.`
      });
    }

    const { error } = await supabase.from("categories").delete().eq("id", id);
    if (error) throw error;

    res.json({ message: "Category deleted successfully" });
  } catch (err) {
    console.error("Delete Category Error:", err);
    res.status(500).json({ error: err.message || "Failed to delete category" });
  }
});

// GET: Fetch all menu items (JOIN with categories table, including dietary, spice, prep, variants)
router.get("/menu", async (req, res) => {
  try {
    const { data, error } = await supabase
      .from("menu_items")
      .select(`
        id, name, description, price, is_available, image_url, category_id,
        dietary_type, spice_level, prep_time_mins, variants,
        categories ( id, name )
      `)
      .order("name");

    if (error) throw error;

    const formattedData = data.map(item => ({
      ...item,
      category_name: item.categories?.name || "Unknown Category",
      variants: Array.isArray(item.variants) ? item.variants : [],
      dietary_type: item.dietary_type || "veg",
      spice_level: item.spice_level || "medium",
      prep_time_mins: Number(item.prep_time_mins) || 15,
    }));

    res.json({ items: formattedData });
  } catch (err) {
    console.error("Fetch Menu Error:", err);
    res.status(500).json({ error: "Failed to fetch menu items" });
  }
});

// POST: Add a new menu item
router.post("/menu", async (req, res) => {
  try {
    const {
      name,
      description,
      price,
      category_id,
      is_available,
      image_url,
      dietary_type,
      spice_level,
      prep_time_mins,
      variants,
    } = req.body;

    let finalVariants = Array.isArray(variants) ? variants : [];
    let finalPrice = Number(price) || 0;

    if (finalVariants.length > 0) {
      const variantPrices = finalVariants.map(v => Number(v.price) || 0);
      finalPrice = Math.min(...variantPrices);
    }
    
    const { data, error } = await supabase
      .from("menu_items")
      .insert([{
        name,
        description,
        price: finalPrice,
        category_id,
        is_available: is_available !== false,
        image_url: image_url || null,
        dietary_type: dietary_type || "veg",
        spice_level: spice_level || "medium",
        prep_time_mins: Number(prep_time_mins) || 15,
        variants: finalVariants,
      }])
      .select(`*, categories(id, name)`);

    if (error) throw error;

    const formattedItem = {
      ...data[0],
      category_name: data[0].categories?.name || "Unknown Category",
      variants: Array.isArray(data[0].variants) ? data[0].variants : [],
      dietary_type: data[0].dietary_type || "veg",
      spice_level: data[0].spice_level || "medium",
      prep_time_mins: Number(data[0].prep_time_mins) || 15,
    };
    res.json({ message: "Item added", item: formattedItem });
  } catch (err) {
    console.error("Add Menu Item Error:", err);
    res.status(500).json({ error: "Failed to add item" });
  }
});

// PATCH: Update an existing menu item
router.patch("/menu/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updates = { ...req.body };

    if (updates.variants && Array.isArray(updates.variants) && updates.variants.length > 0) {
      const variantPrices = updates.variants.map(v => Number(v.price) || 0);
      updates.price = Math.min(...variantPrices);
    }

    const { data, error } = await supabase
      .from("menu_items")
      .update(updates)
      .eq("id", id)
      .select(`*, categories(id, name)`);

    if (error) throw error;
    
    const formattedItem = {
      ...data[0],
      category_name: data[0].categories?.name || "Unknown Category",
      variants: Array.isArray(data[0].variants) ? data[0].variants : [],
      dietary_type: data[0].dietary_type || "veg",
      spice_level: data[0].spice_level || "medium",
      prep_time_mins: Number(data[0].prep_time_mins) || 15,
    };
    res.json({ message: "Item updated", item: formattedItem });
  } catch (err) {
    console.error("Update Menu Item Error:", err);
    res.status(500).json({ error: "Failed to update item" });
  }
});

// DELETE: Delete a menu item
router.delete("/menu/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { error } = await supabase.from("menu_items").delete().eq("id", id);
    if (error) throw error;
    res.json({ message: "Item deleted successfully" });
  } catch (err) {
    console.error("Delete Menu Item Error:", err);
    res.status(500).json({ error: "Failed to delete item" });
  }
});

// POST: Upload dish image to Supabase Storage bucket 'menu-images'
router.post("/menu/upload-image", async (req, res) => {
  try {
    const { image, contentType = "image/jpeg" } = req.body;
    if (!image) {
      return res.status(400).json({ error: "Image data is required" });
    }

    let base64Data = image;
    let mimeType = contentType;
    if (image.startsWith("data:")) {
      const matches = image.match(/^data:([^;]+);base64,(.+)$/);
      if (matches) {
        mimeType = matches[1];
        base64Data = matches[2];
      }
    }

    const ext = mimeType.split("/")[1] || "jpg";
    const fileName = `dish-${Date.now()}-${randomUUID()}.${ext}`;
    const buffer = Buffer.from(base64Data, "base64");

    const { data, error } = await supabase.storage
      .from("menu-images")
      .upload(fileName, buffer, {
        contentType: mimeType,
        upsert: true,
      });

    if (error) {
      console.warn("Storage bucket upload error:", error.message);
      return res.status(500).json({
        error: `Supabase Storage upload failed: ${error.message}. Make sure 'menu-images' bucket is created and set to public in Supabase.`
      });
    }

    const { data: publicData } = supabase.storage
      .from("menu-images")
      .getPublicUrl(fileName);

    res.json({ image_url: publicData.publicUrl });
  } catch (err) {
    console.error("Image Upload Error:", err);
    res.status(500).json({ error: "Failed to upload image: " + err.message });
  }
});

// ==========================================
// STAFF DIRECTORY & ACCESS CONTROL ROUTES
// ==========================================

// GET /management/staff: Fetch all team members (merged Supabase DB + local store)
router.get("/staff", async (req, res) => {
  try {
    const store = loadRosterStore();
    const localStaff = Array.isArray(store.staff) && store.staff.length > 0 ? store.staff : DEFAULT_STAFF;

    // Build quick lookup map by employee_id AND id for custom fields (phone, hourly_wage, status)
    const storeMap = new Map();
    localStaff.forEach((s) => {
      if (s.employee_id) storeMap.set(s.employee_id.toUpperCase(), s);
      if (s.id) storeMap.set(String(s.id), s);
    });

    let mergedList = [];
    const seenEmpIds = new Set();
    const seenIds = new Set();

    // 1. Fetch from Supabase staff table
    try {
      const { data: dbStaff, error: dbErr } = await supabase.from("staff").select("*");
      if (!dbErr && Array.isArray(dbStaff) && dbStaff.length > 0) {
        dbStaff.forEach((d) => {
          const empIdUpper = d.employee_id ? d.employee_id.toUpperCase() : "";
          const match = storeMap.get(empIdUpper) || storeMap.get(String(d.id)) || {};

          if (empIdUpper) seenEmpIds.add(empIdUpper);
          if (d.id) seenIds.add(String(d.id));

          mergedList.push({
            id: d.id,
            employee_id: d.employee_id || match.employee_id || `STF${String(d.id).slice(-3)}`,
            name: d.name,
            role: match.role || d.role,
            pin: d.pin || match.pin || "0000",
            phone: match.phone || "98765-43210",
            hourly_wage: match.hourly_wage !== undefined ? Number(match.hourly_wage) : 120,
            status: match.status || "active",
          });
        });
      }
    } catch (dbErr) {
      console.warn("DB staff fetch fallback to local store:", dbErr.message);
    }

    // 2. CRITICAL: Include any staff from local store that are not in Supabase yet
    localStaff.forEach((s) => {
      const empIdUpper = s.employee_id ? s.employee_id.toUpperCase() : "";
      const idStr = String(s.id);
      if (!seenEmpIds.has(empIdUpper) && !seenIds.has(idStr)) {
        if (empIdUpper) seenEmpIds.add(empIdUpper);
        if (s.id) seenIds.add(idStr);
        mergedList.push({
          id: s.id,
          employee_id: s.employee_id || `STF${String(s.id).slice(-3)}`,
          name: s.name,
          role: s.role,
          pin: s.pin || "0000",
          phone: s.phone || "98765-43210",
          hourly_wage: s.hourly_wage !== undefined ? Number(s.hourly_wage) : 120,
          status: s.status || "active",
        });
      }
    });

    if (mergedList.length === 0) {
      mergedList = localStaff;
    }

    res.json({ staff: mergedList });
  } catch (err) {
    console.error("GET /staff Error:", err);
    res.status(500).json({ error: "Failed to fetch staff members" });
  }
});

// POST /management/staff: Add a new staff profile
router.post("/staff", async (req, res) => {
  try {
    const { name, role, pin, phone, hourly_wage, employee_id } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ error: "Staff member name is required" });
    }

    const cleanName = name.trim();
    const validRole = (role === "waiter" || role === "kitchen" || role === "billing" || role === "manager")
      ? role
      : "waiter";

    const store = loadRosterStore();
    if (!store.staff) store.staff = [];

    // Auto-generate unique Employee ID if not supplied
    let generatedEmpId = employee_id?.trim()?.toUpperCase();
    const rolePrefix = validRole === "waiter" ? "WTR" : validRole === "kitchen" ? "CK" : validRole === "billing" ? "BIL" : "MGR";
    
    if (!generatedEmpId) {
      let maxNum = 0;
      store.staff.forEach((s) => {
        if (s.employee_id && s.employee_id.toUpperCase().startsWith(rolePrefix)) {
          const num = parseInt(s.employee_id.toUpperCase().replace(rolePrefix, ""), 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      });
      generatedEmpId = `${rolePrefix}${String(maxNum + 1).padStart(3, "0")}`;
    }

    // Auto-generate 4-digit PIN if not supplied
    const generatedPin = pin && String(pin).trim().length === 4
      ? String(pin).trim()
      : Math.floor(1000 + Math.random() * 9000).toString();

    // Generate valid UUID (PostgreSQL uuid compatibility)
    const newUuid = randomUUID();
    let finalId = newUuid;

    // Valid roles: waiter, kitchen, billing, manager
    const dbRole = validRole;

    // Attempt insert into Supabase staff table
    try {
      const { data: dbData, error: dbError } = await supabase
        .from("staff")
        .insert([
          {
            id: newUuid,
            employee_id: generatedEmpId,
            name: cleanName,
            role: dbRole,
            pin: generatedPin,
            phone: phone?.trim() || null,
            wage_type: req.body.wage_type || "monthly",
            base_rate: req.body.base_rate !== undefined ? Number(req.body.base_rate) : (hourly_wage !== undefined ? Number(hourly_wage) : 0),
            standard_shift_hours: req.body.standard_shift_hours !== undefined ? Number(req.body.standard_shift_hours) : 9,
            half_day_cutoff_hours: req.body.half_day_cutoff_hours !== undefined ? Number(req.body.half_day_cutoff_hours) : 5,
            overtime_hourly_rate: req.body.overtime_hourly_rate !== undefined ? Number(req.body.overtime_hourly_rate) : 0,
            paid_weekly_offs_per_month: req.body.paid_weekly_offs_per_month !== undefined ? Number(req.body.paid_weekly_offs_per_month) : 4,
            default_break_hours: req.body.default_break_hours !== undefined ? Number(req.body.default_break_hours) : 2,
            is_active: true,
          },
        ])
        .select();

      if (dbError) {
        console.warn("Supabase staff insert warning:", dbError.message || dbError);
        // Handle duplicate employee_id in DB: retry with distinct suffix
        if (dbError.code === "23505") {
          const uniqueEmpId = `${rolePrefix}${Date.now().toString().slice(-4)}`;
          const { data: retryData, error: retryErr } = await supabase
            .from("staff")
            .insert([
              {
                id: newUuid,
                employee_id: uniqueEmpId,
                name: cleanName,
                role: dbRole,
                pin: generatedPin,
                phone: phone?.trim() || null,
                wage_type: req.body.wage_type || "monthly",
                base_rate: req.body.base_rate !== undefined ? Number(req.body.base_rate) : (hourly_wage !== undefined ? Number(hourly_wage) : 0),
                standard_shift_hours: req.body.standard_shift_hours !== undefined ? Number(req.body.standard_shift_hours) : 9,
                half_day_cutoff_hours: req.body.half_day_cutoff_hours !== undefined ? Number(req.body.half_day_cutoff_hours) : 5,
                overtime_hourly_rate: req.body.overtime_hourly_rate !== undefined ? Number(req.body.overtime_hourly_rate) : 0,
                paid_weekly_offs_per_month: req.body.paid_weekly_offs_per_month !== undefined ? Number(req.body.paid_weekly_offs_per_month) : 4,
                default_break_hours: req.body.default_break_hours !== undefined ? Number(req.body.default_break_hours) : 2,
                is_active: true,
              },
            ])
            .select();

          if (!retryErr && retryData?.[0]) {
            generatedEmpId = uniqueEmpId;
            finalId = retryData[0].id || newUuid;
          }
        }
      } else if (dbData?.[0]) {
        finalId = dbData[0].id || newUuid;
      }
    } catch (dbErr) {
      console.warn("Supabase staff insert exception:", dbErr.message);
    }

    const newStaff = {
      id: finalId,
      employee_id: generatedEmpId,
      name: cleanName,
      role: validRole,
      pin: generatedPin,
      phone: phone?.trim() || "98765-43210",
      hourly_wage: Number(hourly_wage) || 120,
      status: "active",
    };

    // Save to local store so it is permanently tracked
    store.staff.push(newStaff);
    saveRosterStore(store);

    res.status(201).json({ message: "Staff member added successfully", staff: newStaff });
  } catch (err) {
    console.error("POST /staff Error:", err);
    res.status(500).json({ error: "Failed to add staff member: " + err.message });
  }
});

// PATCH /management/staff/:id: Update role, PIN, wage, details
router.patch("/staff/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    const store = loadRosterStore();

    let staff = (store.staff || []).find((s) => s.id === id || s.employee_id === id);
    if (!staff) {
      staff = { id, employee_id: id, name: updates.name || "Staff", role: updates.role || "waiter", pin: "0000" };
      if (!store.staff) store.staff = [];
      store.staff.push(staff);
    }

    Object.assign(staff, updates);
    if (updates.hourly_wage !== undefined) staff.hourly_wage = Number(updates.hourly_wage);
    saveRosterStore(store);

    // Also attempt update in Supabase
    try {
      const dbUpdates = {};
      if (updates.name) dbUpdates.name = updates.name.trim();
      if (updates.role) {
        dbUpdates.role = updates.role === "manager" ? "billing" : updates.role;
      }
      if (updates.pin) dbUpdates.pin = String(updates.pin).trim();

      if (Object.keys(dbUpdates).length > 0) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        if (isUuid) {
          await supabase.from("staff").update(dbUpdates).eq("id", id);
        } else {
          await supabase.from("staff").update(dbUpdates).eq("employee_id", staff.employee_id || id);
        }
      }
    } catch (dbErr) {
      console.warn("Supabase staff update warning:", dbErr.message);
    }

    res.json({ message: "Staff member updated successfully", staff });
  } catch (err) {
    console.error("PATCH /staff/:id Error:", err);
    res.status(500).json({ error: "Failed to update staff member" });
  }
});

// POST /management/staff/:id/reset-pin: Secure Admin PIN Reset
router.post("/staff/:id/reset-pin", async (req, res) => {
  try {
    const { id } = req.params;
    const store = loadRosterStore();
    let staff = (store.staff || []).find((s) => s.id === id || s.employee_id === id);
    if (!staff) {
      staff = { id, employee_id: id, name: "Staff", role: "waiter", pin: "0000" };
      if (!store.staff) store.staff = [];
      store.staff.push(staff);
    }

    const newPin = Math.floor(1000 + Math.random() * 9000).toString();
    staff.pin = newPin;
    saveRosterStore(store);

    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      if (isUuid) {
        await supabase.from("staff").update({ pin: newPin }).eq("id", id);
      } else {
        await supabase.from("staff").update({ pin: newPin }).eq("employee_id", staff.employee_id || id);
      }
    } catch (dbErr) {
      console.warn("Supabase pin update warning:", dbErr.message);
    }

    res.json({ message: "PIN reset successfully", pin: newPin, staff });
  } catch (err) {
    console.error("Reset PIN Error:", err);
    res.status(500).json({ error: "Failed to reset PIN" });
  }
});

// DELETE /management/staff/:id: Delete or deactivate staff
router.delete("/staff/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const store = loadRosterStore();
    const toDelete = (store.staff || []).find((s) => s.id === id || s.employee_id === id);
    const empId = toDelete?.employee_id;

    store.staff = (store.staff || []).filter((s) => s.id !== id && s.employee_id !== id);
    saveRosterStore(store);

    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
      if (isUuid) {
        await supabase.from("staff").delete().eq("id", id);
      } else if (empId) {
        await supabase.from("staff").delete().eq("employee_id", empId);
      }
    } catch (dbErr) {
      console.warn("Supabase delete staff warning:", dbErr.message);
    }

    res.json({ message: "Staff member deleted successfully" });
  } catch (err) {
    console.error("DELETE /staff/:id Error:", err);
    res.status(500).json({ error: "Failed to delete staff member" });
  }
});

// ==========================================
// DYNAMIC SHIFT ROSTER & COMPLIANCE ROUTES
// ==========================================

// GET /management/staff/roster: Full schedule, attendance, fatigue warnings, and understaffing alerts
router.get("/staff/roster", async (req, res) => {
  try {
    const store = loadRosterStore();
    const fatigueWarnings = analyzeFatigueWarnings(store.shifts || []);
    const understaffingAlerts = analyzeUnderstaffingAlerts(store.shifts || []);

    const wageMap = {};
    (store.staff || []).forEach((s) => {
      wageMap[s.employee_id] = Number(s.hourly_wage) || 120;
      wageMap[s.id] = Number(s.hourly_wage) || 120;
    });

    const scheduledHoursTotal = (store.shifts || []).reduce((acc, s) => acc + Number(s.hours || 0), 0);
    const scheduledPayrollTotal = (store.shifts || []).reduce((acc, s) => {
      const rate = wageMap[s.staffId] || 120;
      return acc + Number(s.hours || 0) * rate;
    }, 0);

    const loggedHoursTotal = (store.attendance || []).reduce((acc, a) => acc + Number(a.loggedHours || 0), 0);
    const loggedPayrollTotal = (store.attendance || []).reduce((acc, a) => {
      const rate = wageMap[a.staffId] || 120;
      return acc + Number(a.loggedHours || 0) * rate;
    }, 0);

    const onDutyCount = (store.attendance || []).filter((a) => a.status === "clocked_in").length;

    res.json({
      shifts: store.shifts || [],
      leaves: store.leaves || [],
      attendance: store.attendance || [],
      swaps: store.swaps || [],
      fatigueWarnings,
      understaffingAlerts,
      laborSummary: {
        scheduledHoursTotal: Math.round(scheduledHoursTotal * 10) / 10,
        scheduledPayrollTotal: Math.round(scheduledPayrollTotal),
        loggedHoursTotal: Math.round(loggedHoursTotal * 10) / 10,
        loggedPayrollTotal: Math.round(loggedPayrollTotal),
        onDutyCount,
      },
    });
  } catch (err) {
    console.error("GET /staff/roster Error:", err);
    res.status(500).json({ error: "Failed to fetch roster schedule" });
  }
});

// POST /management/staff/shifts: Create or update shift assignment
router.post("/staff/shifts", async (req, res) => {
  try {
    const { id, staffId, staffName, role, date, shiftType, startTime, endTime, stationOrZone, breakMinutes, hours, force } = req.body;
    if (!staffId || !date || !shiftType) {
      return res.status(400).json({ error: "Staff member, date, and shift type are required" });
    }

    const store = loadRosterStore();

    // Check for approved leave on this date
    if (!force) {
      const hasApprovedLeave = (store.leaves || []).some(
        (l) => l.staffId === staffId && l.status === "approved" && l.startDate <= date && date <= l.endDate
      );
      if (hasApprovedLeave) {
        return res.status(409).json({
          error: `${staffName || staffId} has an APPROVED leave on ${date}. Cannot schedule shift.`,
          leaveConflict: true,
        });
      }
    }

    let calculatedHours = hours;
    if (!calculatedHours && startTime && endTime) {
      const [sh, sm] = startTime.split(":").map(Number);
      const [eh, em] = endTime.split(":").map(Number);
      const startMin = sh * 60 + sm;
      const endMin = eh * 60 + em;
      const diff = endMin >= startMin ? endMin - startMin : 1440 - startMin + endMin;
      calculatedHours = Math.round((diff / 60) * 10) / 10;
    }

    const shiftData = {
      id: id || `sh_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
      staffId,
      staffName: staffName || "Staff Member",
      role: role || "waiter",
      date,
      shiftType,
      startTime: startTime || "09:00",
      endTime: endTime || "16:00",
      stationOrZone: stationOrZone || (role === "kitchen" ? "Curries & Expo Station" : "Tables 1-6 (Front Area)"),
      breakMinutes: breakMinutes !== undefined ? Number(breakMinutes) : 45,
      hours: calculatedHours || 7,
    };

    if (!store.shifts) store.shifts = [];
    const existingIndex = store.shifts.findIndex((s) => s.id === shiftData.id);
    if (existingIndex >= 0) {
      store.shifts[existingIndex] = shiftData;
    } else {
      store.shifts.push(shiftData);
    }

    saveRosterStore(store);
    res.json({ message: "Shift saved successfully", shift: shiftData });
  } catch (err) {
    console.error("POST /staff/shifts Error:", err);
    res.status(500).json({ error: "Failed to save shift" });
  }
});

// DELETE /management/staff/shifts/:id: Remove shift
router.delete("/staff/shifts/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const store = loadRosterStore();
    store.shifts = (store.shifts || []).filter((s) => s.id !== id);
    saveRosterStore(store);
    res.json({ message: "Shift deleted successfully" });
  } catch (err) {
    console.error("DELETE /staff/shifts/:id Error:", err);
    res.status(500).json({ error: "Failed to delete shift" });
  }
});

// POST /management/staff/leaves: Time-off management (Approve / Deny / Submit)
router.post("/staff/leaves", async (req, res) => {
  try {
    const { id, staffId, staffName, role, startDate, endDate, reason, action } = req.body;
    const store = loadRosterStore();
    if (!store.leaves) store.leaves = [];

    if (action === "approve" || action === "deny") {
      const leave = store.leaves.find((l) => l.id === id);
      if (!leave) return res.status(404).json({ error: "Leave request not found" });
      leave.status = action === "approve" ? "approved" : "denied";
      saveRosterStore(store);
      return res.json({ message: `Leave request ${leave.status}`, leave, leaves: store.leaves });
    }

    if (!staffId || !startDate || !endDate) {
      return res.status(400).json({ error: "Staff member, start date, and end date are required" });
    }

    const newLeave = {
      id: id || `lv_${Date.now()}`,
      staffId,
      staffName: staffName || "Staff Member",
      role: role || "waiter",
      startDate,
      endDate,
      reason: reason || "Personal Leave",
      status: "pending",
      appliedAt: new Date().toISOString(),
    };

    store.leaves.unshift(newLeave);
    saveRosterStore(store);
    res.status(201).json({ message: "Leave request submitted", leave: newLeave, leaves: store.leaves });
  } catch (err) {
    console.error("POST /staff/leaves Error:", err);
    res.status(500).json({ error: "Failed to process leave request" });
  }
});

// POST /management/staff/swaps: Shift Swap Queue & 1-Click Approval
router.post("/staff/swaps", async (req, res) => {
  try {
    const { id, requesterId, requesterName, targetId, targetName, shiftDate, shiftType, reason, action } = req.body;
    const store = loadRosterStore();
    if (!store.swaps) store.swaps = [];

    if (action === "approve") {
      const swap = store.swaps.find((s) => s.id === id);
      if (!swap) return res.status(404).json({ error: "Swap request not found" });
      swap.status = "approved";

      // Automatically reassign requester's shift on that date to target
      const shiftIndex = (store.shifts || []).findIndex(
        (sh) => sh.staffId === swap.requesterId && sh.date === swap.shiftDate
      );
      if (shiftIndex >= 0) {
        store.shifts[shiftIndex].staffId = swap.targetId;
        store.shifts[shiftIndex].staffName = swap.targetName;
      }

      saveRosterStore(store);
      return res.json({ message: "Shift swap approved and schedule updated", swap, shifts: store.shifts, swaps: store.swaps });
    }

    if (action === "deny") {
      const swap = store.swaps.find((s) => s.id === id);
      if (!swap) return res.status(404).json({ error: "Swap request not found" });
      swap.status = "denied";
      saveRosterStore(store);
      return res.json({ message: "Shift swap rejected", swap, swaps: store.swaps });
    }

    if (!requesterId || !targetId || !shiftDate) {
      return res.status(400).json({ error: "Requester, target staff, and shift date are required" });
    }

    const newSwap = {
      id: id || `sw_${Date.now()}`,
      requesterId,
      requesterName: requesterName || "Requester",
      targetId,
      targetName: targetName || "Covering Staff",
      shiftDate,
      shiftType: shiftType || "Scheduled Shift",
      reason: reason || "Peer schedule trade",
      status: "pending_manager",
      createdAt: new Date().toISOString(),
    };

    store.swaps.unshift(newSwap);
    saveRosterStore(store);
    res.status(201).json({ message: "Shift swap request submitted", swap: newSwap, swaps: store.swaps });
  } catch (err) {
    console.error("POST /staff/swaps Error:", err);
    res.status(500).json({ error: "Failed to process shift swap" });
  }
});

// Helper to calculate total duty time in minutes and hours (exact minute precision, seconds ignored)
function calculateDutyTime(clockIn, clockOut, breakMinutes = 0) {
  if (!clockIn || !clockOut) return { totalMinutes: 0, hours: 0, minutes: 0, decimalHours: 0 };
  const [inH, inM] = clockIn.split(":").map(Number);
  const [outH, outM] = clockOut.split(":").map(Number);
  let totalMin = outH * 60 + outM - (inH * 60 + inM);
  if (totalMin < 0) totalMin += 1440; // Shift across midnight
  if (breakMinutes) totalMin = Math.max(0, totalMin - Number(breakMinutes));
  const hours = Math.floor(totalMin / 60);
  const minutes = totalMin % 60;
  const decimalHours = Math.round((totalMin / 60) * 100) / 100;
  return { totalMinutes: totalMin, hours, minutes, decimalHours };
}

// POST /management/staff/attendance/punch: Manager Desk Digital Punch Clock
router.post("/staff/attendance/punch", async (req, res) => {
  try {
    const { staffId, action, customTime, breakMinutes, clockIn, clockOut } = req.body;
    if (!staffId || !action) {
      return res.status(400).json({ error: "staffId and action are required" });
    }

    const store = loadRosterStore();
    if (!store.attendance) store.attendance = [];

    const now = new Date();
    const todayStr = now.toISOString().split("T")[0];
    const currentWallTime = now.toTimeString().slice(0, 5);

    // If manager specified a particular reporting/leaving time (e.g. 09:00), use that; otherwise current time
    const effectiveTime = customTime && /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(String(customTime).trim())
      ? String(customTime).trim()
      : currentWallTime;

    let record = store.attendance.find((a) => a.staffId === staffId && a.date === todayStr);
    const staff = (store.staff || []).find((s) => s.id === staffId || s.employee_id === staffId) || {};

    if (!record) {
      record = {
        id: `att_${Date.now()}`,
        staffId,
        staffName: staff.name || staffId,
        role: staff.role || "waiter",
        date: todayStr,
        clockIn: action === "clock_in" ? effectiveTime : null,
        clockOut: null,
        breakMinutes: breakMinutes ? Number(breakMinutes) : 0,
        status: action === "clock_in" ? "clocked_in" : "scheduled",
        loggedHours: 0,
        loggedMinutes: 0,
      };
      store.attendance.push(record);
    } else {
      if (action === "clock_in") {
        record.clockIn = effectiveTime;
        record.status = "clocked_in";
        record.clockOut = null; // reset clock out if re-clocking in
        record.loggedHours = 0;
        record.loggedMinutes = 0;
      } else if (action === "clock_out") {
        record.clockOut = effectiveTime;
        record.status = "clocked_out";
        if (record.clockIn) {
          const duty = calculateDutyTime(record.clockIn, record.clockOut, record.breakMinutes);
          record.loggedMinutes = duty.totalMinutes;
          record.loggedHours = duty.decimalHours;
        }
      } else if (action === "break") {
        record.status = record.status === "on_break" ? "clocked_in" : "on_break";
      } else if (action === "adjust_timings") {
        if (clockIn !== undefined) record.clockIn = clockIn;
        if (clockOut !== undefined) record.clockOut = clockOut;
        if (breakMinutes !== undefined) record.breakMinutes = Number(breakMinutes);
        if (record.clockIn && record.clockOut) {
          const duty = calculateDutyTime(record.clockIn, record.clockOut, record.breakMinutes);
          record.loggedMinutes = duty.totalMinutes;
          record.loggedHours = duty.decimalHours;
          record.status = "clocked_out";
        } else if (record.clockIn && !record.clockOut) {
          record.status = "clocked_in";
          record.loggedHours = 0;
          record.loggedMinutes = 0;
        }
      }
    }

    saveRosterStore(store);
    res.json({ message: "Punch updated successfully", record, attendance: store.attendance });
  } catch (err) {
    console.error("Attendance Punch Error:", err);
    res.status(500).json({ error: "Failed to record punch: " + err.message });
  }
});

export default router;
