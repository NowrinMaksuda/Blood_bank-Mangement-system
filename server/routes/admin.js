// Admin-only pages: users, hospitals, blood groups, alerts.
const { run, q, q1 } = require("../db");
const { randomPasswordHash } = require("../password");
const firebase = require("../firebase");
const { HttpError, wrap, auth, like, where, orderBy, int, text } = require("../util");

module.exports = (app) => {
  // ---------------- users ----------------
  app.get("/api/users", auth("admin"), wrap(async (req, res) => {
    const a = req.query, w = where();
    if (a.q) w.add("u.email ILIKE ?", like(a.q));
    if (a.role) w.add("u.role = ?::user_role", a.role);
    if (a.status) w.add("u.status = ?::user_status", a.status);
    const order = orderBy(a, { id: "u.user_id", email: "u.email", role: "u.role::text",
                               status: "u.status::text", created: "u.created_at" }, "id");
    res.json(await q(`SELECT u.user_id, u.email, u.role, u.status, u.created_at, h.name AS hospital
                      FROM users u LEFT JOIN hospitals h ON h.hospital_id = u.hospital_id
                      ${w.sql} ORDER BY ${order} LIMIT 300`, w.params));
  }));

  app.get("/api/users/:id", auth("admin"), wrap(async (req, res) => {
    const u = await q1("SELECT user_id, email, role, hospital_id, status FROM users WHERE user_id = $1", [int(req.params.id)]);
    if (!u) throw new HttpError(404, "User not found.");
    res.json(u);
  }));

  // Staff / admin accounts are created ONLY here (admin-only route). The account is created in Firebase
  // (so the person can log in at once) and in PostgreSQL with the role and hospital, linked by firebase_uid.
  app.post("/api/users", auth("admin"), wrap(async (req, res) => {
    const b = req.body || {};
    const email = text(b.email).toLowerCase();
    const role = b.role;
    const status = b.status === "inactive" ? "inactive" : "active";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, "Enter a valid email address.");
    if (!["staff", "admin"].includes(role)) throw new HttpError(400, "Role must be staff or admin. Donors register themselves.");
    if (!b.password || String(b.password).length < 6) throw new HttpError(400, "Password must be at least 6 characters.");
    let hospitalId = null;
    if (role === "staff") {
      hospitalId = int(b.hospital_id);
      if (!hospitalId || !(await q1("SELECT 1 AS ok FROM hospitals WHERE hospital_id = $1", [hospitalId])))
        throw new HttpError(400, "Staff accounts need a hospital. Please choose one.");
    }
    if (await q1("SELECT 1 AS ok FROM users WHERE LOWER(email) = $1", [email])) throw new HttpError(409, "A user with this email already exists.");

    // A Firebase account for this email may already exist (e.g. left over from an earlier attempt). Reuse it
    // only if no BloodBridge user is linked to it; the administrator sets its password and verified status.
    let fb = await firebase.findUserByEmail(email), created = false;
    if (fb) {
      if (await q1("SELECT 1 AS ok FROM users WHERE firebase_uid = $1", [fb.uid])) throw new HttpError(409, "This Firebase account is already linked to another user.");
      fb = await firebase.updateUser(fb.uid, { password: String(b.password), emailVerified: true, disabled: false });
    } else { fb = await firebase.createUser({ email, password: String(b.password) }); created = true; }
    try {
      await run(`INSERT INTO users (email, password_hash, role, hospital_id, status, firebase_uid)
                 VALUES ($1, $2, $3::user_role, $4, $5::user_status, $6)`,
        [email, await randomPasswordHash(), role, hospitalId, status, fb.uid]);
    } catch (err) {
      if (created) await firebase.deleteUser(fb.uid); // keep Firebase and PostgreSQL consistent
      throw err;
    }
    res.json({ ok: true, message: `${role === "staff" ? "Staff" : "Admin"} account created. They can log in now with this email and password.` });
  }));

  app.put("/api/users/:id", auth("admin"), wrap(async (req, res) => {
    const id = int(req.params.id), b = req.body || {};
    const u = await q1("SELECT * FROM users WHERE user_id = $1", [id]);
    if (!u) throw new HttpError(404, "User not found.");
    const role = u.role === "donor" ? "donor" : b.role;
    if (!["admin", "staff", "donor"].includes(role)) throw new HttpError(400, "Invalid role.");
    const hospital = role === "staff" ? (int(b.hospital_id) || null) : null;
    const email = text(b.email).toLowerCase();
    const status = b.status === "inactive" ? "inactive" : "active";
    if (b.password && String(b.password).length < 6) throw new HttpError(400, "Password must be at least 6 characters.");
    if (id === req.user.user_id && (status !== "active" || role !== u.role)) throw new HttpError(400, "You cannot deactivate or change the role of your own account.");
    await run(`UPDATE users SET email = $1, role = $2::user_role, hospital_id = $3, status = $4::user_status
               WHERE user_id = $5`, [email, role, hospital, status, id]);
    try {
      if (u.firebase_uid) {
        const changes = { email, disabled: status !== "active" };
        if (b.password) changes.password = String(b.password);
        await firebase.updateUser(u.firebase_uid, changes);
      } else if (b.password) {
        // older account that never had a Firebase login: create it now so the person can log in
        let fb = await firebase.findUserByEmail(email);
        fb = fb ? await firebase.updateUser(fb.uid, { password: String(b.password), emailVerified: true }) : await firebase.createUser({ email, password: String(b.password) });
        await run("UPDATE users SET firebase_uid = $1 WHERE user_id = $2", [fb.uid, id]);
      }
    } catch (err) { // undo the database change if Firebase refused it
      await run(`UPDATE users SET email = $1, role = $2::user_role, hospital_id = $3, status = $4::user_status WHERE user_id = $5`,
        [u.email, u.role, u.hospital_id, u.status, id]);
      throw err;
    }
    res.json({ ok: true, message: "User updated." });
  }));

  app.delete("/api/users/:id", auth("admin"), wrap(async (req, res) => {
    const id = int(req.params.id);
    if (id === req.user.user_id) throw new HttpError(400, "You cannot delete your own account.");
    const u = await q1("SELECT firebase_uid FROM users WHERE user_id = $1", [id]);
    await run("DELETE FROM users WHERE user_id = $1", [id]);
    if (u) await firebase.deleteUser(u.firebase_uid);
    res.json({ ok: true, message: "User deleted." });
  }));

  // ---------------- hospitals ----------------
  app.get("/api/hospitals", auth("admin"), wrap(async (req, res) => {
    const a = req.query, w = where();
    if (a.q) w.add("(h.name ILIKE ? OR h.address ILIKE ?)", like(a.q), like(a.q));
    if (a.city) w.add("h.city = ?", a.city);
    const order = orderBy(a, { id: "h.hospital_id", name: "h.name", city: "h.city", requests: "requests" }, "name");
    res.json(await q(`SELECT h.*, COUNT(r.request_id) AS requests
                      FROM hospitals h LEFT JOIN blood_requests r ON r.hospital_id = h.hospital_id
                      ${w.sql} GROUP BY h.hospital_id ORDER BY ${order}`, w.params));
  }));

  app.get("/api/hospitals/:id", auth("admin"), wrap(async (req, res) => {
    const h = await q1("SELECT * FROM hospitals WHERE hospital_id = $1", [int(req.params.id)]);
    if (!h) throw new HttpError(404, "Hospital not found.");
    res.json(h);
  }));

  app.post("/api/hospitals", auth("admin"), wrap(async (req, res) => {
    const b = req.body;
    await run("INSERT INTO hospitals (name, city, address, phone) VALUES ($1, $2, $3, $4)",
      [text(b.name), text(b.city), text(b.address), text(b.phone)]);
    res.json({ ok: true, message: "Hospital added." });
  }));

  app.put("/api/hospitals/:id", auth("admin"), wrap(async (req, res) => {
    const b = req.body;
    await run("UPDATE hospitals SET name = $1, city = $2, address = $3, phone = $4 WHERE hospital_id = $5",
      [text(b.name), text(b.city), text(b.address), text(b.phone), int(req.params.id)]);
    res.json({ ok: true, message: "Hospital updated." });
  }));

  app.delete("/api/hospitals/:id", auth("admin"), wrap(async (req, res) => {
    await run("DELETE FROM hospitals WHERE hospital_id = $1", [int(req.params.id)]);
    res.json({ ok: true, message: "Hospital deleted." });
  }));

  // ---------------- blood groups ----------------
  app.get("/api/blood-groups", auth("admin"), wrap(async (req, res) =>
    res.json(await q("SELECT * FROM v_stock_summary ORDER BY group_name"))));

  app.put("/api/blood-groups/:id", auth("admin"), wrap(async (req, res) => {
    await run("UPDATE blood_groups SET min_stock_level = $1 WHERE blood_group_id = $2",
      [int(req.body.min_stock_level), int(req.params.id)]);
    res.json({ ok: true, message: "Minimum stock level updated." });
  }));

  // ---------------- alerts ----------------
  app.get("/api/alerts", auth("admin", "staff"), wrap(async (req, res) => {
    const filter = req.query.show === "all" ? "" : "WHERE NOT a.is_resolved";
    res.json(await q(`SELECT a.*, bg.group_name FROM stock_alerts a
                      JOIN blood_groups bg ON bg.blood_group_id = a.blood_group_id
                      ${filter} ORDER BY a.is_resolved, a.created_at DESC LIMIT 200`));
  }));

  app.post("/api/alerts/refresh", auth("admin"), wrap(async (req, res) => {
    await run("CALL sp_refresh_stock()");
    res.json({ ok: true, message: "Stock refreshed: expired units marked, eligibility and alerts updated." });
  }));

  app.post("/api/alerts/:id/resolve", auth("admin"), wrap(async (req, res) => {
    await run("UPDATE stock_alerts SET is_resolved = TRUE WHERE alert_id = $1", [int(req.params.id)]);
    res.json({ ok: true, message: "Alert resolved." });
  }));
};
