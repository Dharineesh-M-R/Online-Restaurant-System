import express from "express";
import supabase from "../supabase.js";
import { loadRosterStore, DEFAULT_STAFF } from "../rosterStore.js";

const router = express.Router();

// POST /admin/auth/login or /auth/login
router.post("/login", async (req, res) => {
  const { employeeId, pin } = req.body;

  if (!pin) {
    return res.status(400).json({ error: "PIN is required." });
  }

  const cleanEmpId = employeeId ? employeeId.trim().toUpperCase() : null;
  const cleanPin = String(pin).trim();

  try {
    let staffMember = null;

    // 1. Try finding in Supabase DB
    try {
      let query = supabase
        .from("staff")
        .select("id, employee_id, role, name, pin, is_active");

      if (cleanEmpId) {
        query = query.ilike("employee_id", cleanEmpId);
        const { data, error } = await query.maybeSingle();
        if (!error && data) staffMember = data;
      } else {
        // PIN-only login: match active member with this PIN
        query = query.eq("pin", cleanPin).eq("is_active", true);
        const { data, error } = await query.limit(1);
        if (!error && data && data.length > 0) {
          staffMember = data[0];
        }
      }
    } catch (dbErr) {
      console.warn("DB Auth lookup error:", dbErr.message);
    }

    // 2. Fallback to local roster store / DEFAULT_STAFF if not found in DB
    if (!staffMember) {
      const store = loadRosterStore();
      const localStaff = Array.isArray(store.staff) && store.staff.length > 0 ? store.staff : DEFAULT_STAFF;
      if (cleanEmpId) {
        staffMember = localStaff.find(
          (s) => s.employee_id && s.employee_id.toUpperCase() === cleanEmpId
        );
      } else {
        staffMember = localStaff.find(
          (s) => String(s.pin).trim() === cleanPin && s.is_active !== false && s.status !== "inactive"
        );
      }
    }

    if (!staffMember) {
      return res.status(401).json({ error: cleanEmpId ? "Invalid Employee ID or PIN." : "Invalid PIN." });
    }

    if (staffMember.is_active === false || staffMember.status === "inactive") {
      return res.status(403).json({ error: "This staff account is deactivated. Please contact management." });
    }

    // 3. Check PIN
    if (String(staffMember.pin).trim() !== cleanPin) {
      return res.status(401).json({ error: "Invalid PIN." });
    }

    // 4. Return staff details & authenticated role ('waiter', 'kitchen', 'billing', 'manager')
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
    console.error("Login Error:", err);
    res.status(500).json({ error: "Internal server error during login." });
  }
});

// GET /admin/auth/verify-staff/:id or /auth/verify-staff/:id
const verifyStaffHandler = async (req, res) => {
  const { id } = req.params;
  if (!id) return res.status(400).json({ error: "Staff ID or Employee ID is required." });

  try {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    let query = supabase.from("staff").select("id, employee_id, role, name, is_active");
    if (isUuid) {
      query = query.eq("id", id);
    } else {
      query = query.ilike("employee_id", id.trim());
    }

    const { data, error } = await query.maybeSingle();

    if (!error && data) {
      return res.json({
        is_active: data.is_active !== false,
        id: data.id,
        employeeId: data.employee_id,
        role: data.role,
        name: data.name,
      });
    }

    // Fallback to local roster store
    const store = loadRosterStore();
    const localStaff = Array.isArray(store.staff) && store.staff.length > 0 ? store.staff : DEFAULT_STAFF;
    const member = localStaff.find(
      (s) => (s.id && s.id === id) || (s.employee_id && s.employee_id.toUpperCase() === id.trim().toUpperCase())
    );

    if (member) {
      return res.json({
        is_active: member.is_active !== false && member.status !== "inactive",
        id: member.id,
        employeeId: member.employee_id,
        role: member.role,
        name: member.name,
      });
    }

    res.status(404).json({ is_active: false, error: "Staff member not found." });
  } catch (err) {
    console.error("Verify Staff Error:", err);
    res.status(500).json({ is_active: false, error: "Internal verification error." });
  }
};

router.get("/verify-staff/:id", verifyStaffHandler);
router.get("/staff-status/:id", verifyStaffHandler);

export default router;
