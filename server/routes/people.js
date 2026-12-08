// Donors and donations.
const { run, q, q1 } = require("../db");
const { HttpError, wrap, auth, like, where, orderBy, int, text } = require("../util");

module.exports = (app) => {
  // ---------------- donors ----------------
  app.get("/api/donors", auth("admin", "staff"), wrap(async (req, res) => {
    const a = req.query, w = where();
    if (a.q) w.add("(d.full_name ILIKE ? OR d.phone LIKE ?)", like(a.q), like(a.q));
    if (a.group) w.add("d.blood_group_id = ?", int(a.group));
    if (a.city) w.add("d.city = ?", a.city);
    if (a.eligible === "yes") w.add("d.is_eligible");
    else if (a.eligible === "no") w.add("NOT d.is_eligible");
    const order = orderBy(a, { name: "d.full_name", group: "bg.group_name", city: "d.city",
                               last: "d.last_donation_date", donations: "donations", id: "d.donor_id" }, "name");
    res.json(await q(`SELECT d.donor_id, d.full_name, d.gender, d.phone, d.city, d.last_donation_date, d.is_eligible,
                             bg.group_name, u.status, COUNT(dn.donation_id) FILTER (WHERE dn.status = 'completed') AS donations
                      FROM donors d
                      JOIN blood_groups bg ON bg.blood_group_id = d.blood_group_id
                      JOIN users u         ON u.user_id = d.user_id
                      LEFT JOIN donations dn ON dn.donor_id = d.donor_id
                      ${w.sql}
                      GROUP BY d.donor_id, bg.group_name, u.status ORDER BY ${order} NULLS LAST LIMIT 300`, w.params));
  }));

  // admin can open any donor, a donor only their own profile
  const ownOrAdmin = (req, res, next) => {
    const u = req.user;
    if (u.role === "donor" && u.donor_id !== int(req.params.id)) return next(new HttpError(403, "You do not have access to this page."));
    next();
  };

  app.get("/api/donors/:id", auth("admin", "donor"), ownOrAdmin, wrap(async (req, res) => {
    const d = await q1("SELECT * FROM donors WHERE donor_id = $1", [int(req.params.id)]);
    if (!d) throw new HttpError(404, "Donor not found.");
    res.json(d);
  }));

  app.put("/api/donors/:id", auth("admin", "donor"), ownOrAdmin, wrap(async (req, res) => {
    const b = req.body;
    await run(`UPDATE donors SET full_name = $1, gender = $2::gender_type, date_of_birth = $3::date,
                      blood_group_id = $4, phone = $5, city = $6 WHERE donor_id = $7`,
      [text(b.full_name), b.gender, b.date_of_birth, int(b.blood_group_id), text(b.phone), text(b.city), int(req.params.id)]);
    res.json({ ok: true, message: "Profile updated." });
  }));

  app.delete("/api/donors/:id", auth("admin"), wrap(async (req, res) => {
    const u = await q1("SELECT u.firebase_uid FROM users u JOIN donors d ON d.user_id = u.user_id WHERE d.donor_id = $1", [int(req.params.id)]);
    await run("DELETE FROM users WHERE user_id = (SELECT user_id FROM donors WHERE donor_id = $1)", [int(req.params.id)]);
    if (u) await require("../firebase").deleteUser(u.firebase_uid);
    res.json({ ok: true, message: "Donor and login account deleted." });
  }));

  // ---------------- donations ----------------
  app.get("/api/donations", auth("admin", "staff"), wrap(async (req, res) => {
    const a = req.query, w = where();
    if (a.q) w.add("d.full_name ILIKE ?", like(a.q));
    if (a.status) w.add("dn.status = ?::donation_status", a.status);
    if (a.from && a.to) w.add("dn.donation_date BETWEEN ?::date AND ?::date", a.from, a.to);
    const order = orderBy(a, { id: "dn.donation_id", date: "dn.donation_date", donor: "d.full_name",
                               group: "bg.group_name", hb: "dn.hemoglobin", ml: "dn.volume_ml" }, "date", "DESC");
    res.json(await q(`SELECT dn.*, d.full_name, bg.group_name
                      FROM donations dn JOIN donors d ON d.donor_id = dn.donor_id
                      JOIN blood_groups bg ON bg.blood_group_id = d.blood_group_id
                      ${w.sql} ORDER BY ${order} LIMIT 300`, w.params));
  }));

  // donor list for the "record donation" dropdown
  app.get("/api/donor-options", auth("admin", "staff"), wrap(async (req, res) =>
    res.json(await q(`SELECT d.donor_id, d.full_name, d.city, bg.group_name FROM donors d
                      JOIN blood_groups bg ON bg.blood_group_id = d.blood_group_id ORDER BY d.full_name`))));

  app.post("/api/donations", auth("admin", "staff"), wrap(async (req, res) => {
    const b = req.body;
    await run(`INSERT INTO donations (donor_id, donation_date, volume_ml, hemoglobin, status)
               VALUES ($1, $2::date, $3, $4, $5::donation_status)`,
      [int(b.donor_id), b.donation_date, int(b.volume_ml), b.hemoglobin, b.status]);
    res.json({ ok: true, message: "Donation saved. If completed, a blood unit was created automatically." });
  }));

  app.put("/api/donations/:id/status", auth("admin", "staff"), wrap(async (req, res) => {
    await run("UPDATE donations SET status = $1::donation_status WHERE donation_id = $2", [req.body.status, int(req.params.id)]);
    res.json({ ok: true, message: "Donation updated." });
  }));

  app.delete("/api/donations/:id", auth("admin"), wrap(async (req, res) => {
    await run("DELETE FROM donations WHERE donation_id = $1", [int(req.params.id)]);
    res.json({ ok: true, message: "Donation deleted." });
  }));
};
