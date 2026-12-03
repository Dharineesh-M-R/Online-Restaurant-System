import express from "express";
import supabase from "../supabase.js";

const router = express.Router();

router.get("/categories", async (req, res) => {
  try {
    const { data: categories, error } = await supabase
      .from("categories")
      .select("*")
      .order("display_order", { ascending: true })
      .order("name", { ascending: true });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    res.json({ categories: categories || [] });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/items", async (req, res) => {
  try {
    const cutoffIso = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

    const [menuResult, salesResult, categoriesResult] = await Promise.all([
      supabase
        .from("menu_items")
        .select(`
          id,
          name,
          description,
          price,
          image_url,
          is_available,
          dietary_type,
          spice_level,
          prep_time_mins,
          variants,
          categories (
            id,
            name
          )
        `)
        .order("name", { ascending: true }),
      supabase
        .from("orders")
        .select(`
          id,
          order_status,
          created_at,
          order_serves (
            order_items (
              menu_item_id,
              quantity,
              status
            )
          )
        `)
        .gte("created_at", cutoffIso)
        .neq("order_status", "cancelled"),
      supabase
        .from("categories")
        .select("id, name, display_order")
        .order("display_order", { ascending: true })
        .order("name", { ascending: true }),
    ]);

    const { data, error } = menuResult;
    if (error) {
      return res.status(500).json({ error: error.message });
    }

    const salesMap = {};
    if (salesResult.error) {
      console.warn("14-day menu sales query warning:", salesResult.error.message);
    } else if (Array.isArray(salesResult.data)) {
      for (const order of salesResult.data) {
        for (const serve of order.order_serves || []) {
          for (const item of serve.order_items || []) {
            if (
              item.menu_item_id &&
              item.status !== "cancelled" &&
              item.status !== "out_of_stock"
            ) {
              const qty = Number(item.quantity || 0);
              salesMap[item.menu_item_id] = (salesMap[item.menu_item_id] || 0) + qty;
            }
          }
        }
      }
    }

    // Format data for frontend with availability status, dietary info, variants & 14-day sales
    const menuItems = (data || []).map((item) => {
      const isAvail = item.is_available !== false;
      return {
        id: item.id,
        name: item.name,
        description: item.description,
        price: Number(item.price),
        image: item.image_url,
        image_url: item.image_url,
        category: item.categories?.name || "Uncategorized",
        categoryId: item.categories?.id,
        isAvailable: isAvail,
        is_available: isAvail,
        recent_sales_count: salesMap[item.id] || 0,
        dietaryType: item.dietary_type || "veg",
        isVeg: item.dietary_type === "veg",
        spiceLevel: item.spice_level || "medium",
        prepTimeMins: item.prep_time_mins || 15,
        variants: Array.isArray(item.variants) ? item.variants : [],
      };
    });

    // Deterministic sort: available first -> 14-day sales desc -> alphabetical name asc
    menuItems.sort((a, b) => {
      if (a.isAvailable !== b.isAvailable) {
        return a.isAvailable ? -1 : 1;
      }
      if (b.recent_sales_count !== a.recent_sales_count) {
        return b.recent_sales_count - a.recent_sales_count;
      }
      return (a.name || "").localeCompare(b.name || "");
    });

    res.json({
      menuItems,
      categories: categoriesResult?.data || [],
    });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

// Call Waiter from Customer side
router.patch("/call-waiter", async (req, res) => {
  const { tableNumber } = req.body;
  try {
    const { error } = await supabase
      .from("table_sessions")
      .update({ needs_waiter: true })
      .eq("table_number", tableNumber)
      .eq("status", "active");

    if (error) throw error;
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Failed to call waiter" });
  }
});

export default router;
