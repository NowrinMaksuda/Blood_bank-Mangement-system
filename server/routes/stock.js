// Blood units (stock).
const { run, q, q1 } = require("../db");
const { HttpError, wrap, auth, like, where, orderBy, int, text } = require("../util");

module.exports = (app) => {
  app.get("/api/stock", auth("admin", "staff"), wrap(async (req, res) => {
    const a = req.query, w = where();
    if (a.group) w.add("bu.blood_group_id = ?", int(a.group));
    if (a.status) w.add("bu.status = ?::unit_status", a.status);
    if (a.days) w.add("bu.expiry_date BETWEEN CURRENT_DATE AND CURRENT_DATE + ?::int", int(a.days));
    if (a.q) w.add("(bu.storage_location ILIKE ? OR d.full_name ILIKE ?)", like(a.q), like(a.q));
    const order = orderBy(a, { id: "bu.unit_id", group: "bg.group_name", collected: "bu.collected_date",
                               expiry: "bu.expiry_date", status: "bu.status::text" }, "expiry");
    res.json({
      rows: await q(`SELECT bu.*, bg.group_name, d.full_name AS donor, (bu.expiry_date - CURRENT_DATE) AS days_left
                     FROM blood_units bu
                     JOIN blood_groups bg ON bg.blood_group_id = bu.blood_group_id
                     JOIN donations dn    ON dn.donation_id = bu.donation_id
                     JOIN donors d        ON d.donor_id = dn.donor_id
                     ${w.sql} ORDER BY ${order} LIMIT 300`, w.params),
      summary: await q("SELECT * FROM v_stock_summary ORDER BY group_name"),
    });
  }));

  app.get("/api/units/:id", auth("admin"), wrap(async (req, res) => {
    const u = await q1("SELECT * FROM blood_units WHERE unit_id = $1", [int(req.params.id)]);
    if (!u) throw new HttpError(404, "Unit not found.");
    res.json(u);
  }));

  app.put("/api/units/:id", auth("admin"), wrap(async (req, res) => {
    const b = req.body;
    await run(`UPDATE blood_units SET status = $1::unit_status, storage_location = $2, expiry_date = $3::date
               WHERE unit_id = $4`, [b.status, text(b.storage_location), b.expiry_date, int(req.params.id)]);
    res.json({ ok: true, message: "Unit updated." });
  }));

  app.delete("/api/units/:id", auth("admin"), wrap(async (req, res) => {
    await run("DELETE FROM blood_units WHERE unit_id = $1", [int(req.params.id)]);
    res.json({ ok: true, message: "Unit deleted." });
  }));
};
