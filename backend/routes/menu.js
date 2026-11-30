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
    const { data, error } = await supabase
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
      .order("name", { ascending: true });

    if (error) {
      return res.status(500).json({ error: error.message });
    }

    // Format data for frontend with availability status, dietary info & variants
    const menuItems = data.map((item) => ({
      id: item.id,
      name: item.name,
      description: item.description,
      price: Number(item.price),
      image: item.image_url,
      image_url: item.image_url,
      category: item.categories?.name || "Uncategorized",
      categoryId: item.categories?.id,
      isAvailable: item.is_available !== false,
      dietaryType: item.dietary_type || "veg",
      isVeg: item.dietary_type === "veg",
      spiceLevel: item.spice_level || "medium",
      prepTimeMins: item.prep_time_mins || 15,
      variants: Array.isArray(item.variants) ? item.variants : [],
    }));

    res.json({ menuItems });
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
