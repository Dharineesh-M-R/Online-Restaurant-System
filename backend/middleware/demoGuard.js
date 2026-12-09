const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Identifies requests originating from the interactive /demo sandbox.
 */
export function isDemoRequest(req) {
  if (!req || !req.headers) return false;
  const demoHeader = String(req.headers["x-demo-mode"] || "").trim().toLowerCase();
  const empIdHeader = String(req.headers["x-staff-employee-id"] || "").trim().toUpperCase();
  return demoHeader === "true" || empIdHeader.startsWith("DEMO-");
}

/**
 * Enforces strict read-only access for demo management sessions.
 * Allows GET / HEAD / OPTIONS while blocking all mutations with HTTP 403.
 */
export function blockDemoWrites(req, res, next) {
  if (WRITE_METHODS.has(req.method) && isDemoRequest(req)) {
    return res.status(403).json({
      error: "Disabled in Demo Mode",
      code: "DEMO_READ_ONLY",
    });
  }
  next();
}
