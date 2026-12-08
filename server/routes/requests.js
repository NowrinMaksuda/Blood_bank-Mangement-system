// Blood requests: list, detail, allocation, emergency donor matching.
// admin sees every request, staff only the requests of their own hospital.
const { run, q, q1 } = require("../db");
const { HttpError, wrap, auth, where, orderBy, int } = require("../util");

const OPEN = ["pending"];

// Loads a request and checks that this user may manage it.
async function loadRequest(req, id) {
  const r = await q1("SELECT * FROM v_request_overview WHERE request_id = $1", [id]);
  if (!r) throw new HttpError(404, "Request not found.");
  const u = req.user;
  if (!(u.role === "admin" || (u.role === "staff" && u.hospital_id === r.hospital_id)))
    throw new HttpError(403, "You do not have access to this page.");
  return r;
}

module.exports = (app) => {
  app.get("/api/requests", auth("admin", "staff"), wrap(async (req, res) => {
    const u = req.user, a = req.query, w = where();
    if (u.role === "staff") w.add("v.hospital_id = ?", u.hospital_id);
    else if (a.hospital) w.add("v.hospital_id = ?", int(a.hospital));
    if (a.status) w.add("v.status = ?::request_status", a.status);
    if (a.urgency) w.add("v.urgency = ?::urgency_type", a.urgency);
    if (a.group) w.add("v.group_name = ?", a.group);
    const order = orderBy(a, { id: "v.request_id", hospital: "v.hospital", group: "v.group_name",
                               units: "v.units_needed", urgency: "v.urgency::text", status: "v.status::text",
                               required: "v.required_by", date: "v.request_date" }, "required");
    res.json(await q(`SELECT v.* FROM v_request_overview v ${w.sql} ORDER BY ${order} LIMIT 300`, w.params));
  }));

  app.post("/api/requests", auth("staff"), wrap(async (req, res) => {
    const u = req.user, b = req.body;
    await run(`INSERT INTO blood_requests (hospital_id, requested_by, blood_group_id, units_needed, urgency, required_by)
               VALUES ($1, $2, $3, $4, $5::urgency_type, $6::timestamp)`,
      [u.hospital_id, u.user_id, int(b.blood_group_id), int(b.units_needed), b.urgency, b.required_by]);
    res.json({ ok: true, message: "Request submitted." });
  }));

  app.get("/api/requests/:id", auth("admin", "staff"), wrap(async (req, res) => {
    const id = int(req.params.id);
    const request = await loadRequest(req, id);
    const isOpen = OPEN.includes(request.status);
    const sameCity = req.query.all_cities !== "1";
    res.json({
      request,
      is_open: isOpen,
      same_city: sameCity,
      allocations: await q(`SELECT ra.allocation_id, ra.status, ra.allocated_at, bu.unit_id, bu.expiry_date,
                                   bg.group_name, d.full_name AS donor
                            FROM request_allocations ra
                            JOIN blood_units bu  ON bu.unit_id = ra.unit_id
                            JOIN blood_groups bg ON bg.blood_group_id = bu.blood_group_id
                            JOIN donations dn    ON dn.donation_id = bu.donation_id
                            JOIN donors d        ON d.donor_id = dn.donor_id
                            WHERE ra.request_id = $1 ORDER BY ra.allocated_at, bu.expiry_date`, [id]),
      contacts: await q(`SELECT c.contact_id, c.contacted_at, c.response, d.full_name, d.phone, d.city
                         FROM donor_contact_log c JOIN donors d ON d.donor_id = c.donor_id
                         WHERE c.request_id = $1 ORDER BY c.contacted_at`, [id]),
      matches: isOpen ? await q("SELECT * FROM fn_find_emergency_donors($1, $2)", [id, sameCity]) : [],
    });
  }));

  app.put("/api/requests/:id", auth("admin", "staff"), wrap(async (req, res) => {
    const id = int(req.params.id), b = req.body;
    const r = await loadRequest(req, id);
    if (!OPEN.includes(r.status)) throw new HttpError(400, "Only open requests can be edited.");
    await run(`UPDATE blood_requests SET units_needed = $1, urgency = $2::urgency_type, required_by = $3::timestamp
               WHERE request_id = $4`, [int(b.units_needed), b.urgency, b.required_by, id]);
    res.json({ ok: true, message: "Request updated." });
  }));

  // Allocate stock: the procedure picks the oldest-expiry units, a trigger updates unit + request status.
  app.post("/api/requests/:id/allocate", auth("admin", "staff"), wrap(async (req, res) => {
    const id = int(req.params.id);
    await loadRequest(req, id);
    const rows = await run("CALL sp_allocate_units($1, 0)", [id]);
    const n = rows[0] ? Number(rows[0].p_allocated) : 0;
    if (n) res.json({ ok: true, message: `${n} unit(s) allocated (oldest expiry first).` });
    else throw new HttpError(400, "No matching stock available right now.");
  }));

  app.post("/api/requests/:id/cancel", auth("admin", "staff"), wrap(async (req, res) => {
    const id = int(req.params.id);
    await loadRequest(req, id);
    await run("CALL sp_cancel_request($1)", [id]);
    res.json({ ok: true, message: "Request cancelled and reserved units released." });
  }));

  app.delete("/api/requests/:id", auth("admin", "staff"), wrap(async (req, res) => {
    const id = int(req.params.id);
    await loadRequest(req, id);
    const rows = await run(`DELETE FROM blood_requests WHERE request_id = $1 AND status IN ('pending', 'cancelled')
                            AND NOT EXISTS (SELECT 1 FROM request_allocations WHERE request_id = $1 AND status <> 'released')
                            RETURNING request_id`, [id]);
    if (!rows.length) throw new HttpError(400, "Only pending or cancelled requests without reserved units can be deleted.");
    res.json({ ok: true, message: "Request deleted." });
  }));

  // issue / release one allocated unit
  app.post("/api/allocations/:id/:action", auth("admin", "staff"), wrap(async (req, res) => {
    const id = int(req.params.id), action = req.params.action;
    const a = await q1("SELECT request_id, status FROM request_allocations WHERE allocation_id = $1", [id]);
    if (!a) throw new HttpError(404, "Allocation not found.");
    await loadRequest(req, a.request_id);
    if (!["issued", "released"].includes(action) || a.status !== "reserved")
      throw new HttpError(400, "Only reserved units can be issued or released.");
    await run("UPDATE request_allocations SET status = $1::alloc_status WHERE allocation_id = $2", [action, id]);
    res.json({ ok: true, message: "Unit marked as " + action + "." });
  }));

  app.post("/api/requests/:id/contact/:did", auth("admin", "staff"), wrap(async (req, res) => {
    const id = int(req.params.id);
    await loadRequest(req, id);
    const donorId = int(req.params.did);
    const eligible = await q1(
      `SELECT d.donor_id
       FROM donors d
       JOIN users u ON u.user_id = d.user_id AND u.status = 'active'
       JOIN blood_requests r ON r.request_id = $1 AND r.blood_group_id = d.blood_group_id
       WHERE d.donor_id = $2
         AND fn_is_donor_eligible(d.donor_id)
         AND NOT EXISTS (
           SELECT 1 FROM donor_contact_log c
           WHERE c.request_id = r.request_id AND c.donor_id = d.donor_id
         )`,
      [id, donorId]
    );
    if (!eligible) throw new HttpError(400, "This donor is not eligible for this request.");
    await run("INSERT INTO donor_contact_log (request_id, donor_id) VALUES ($1, $2)", [id, donorId]);
    res.json({ ok: true, message: "Eligible donor added to the contact list." });
  }));

  // staff/admin can set any answer, a donor can only answer their own call (accepted / declined)
  app.put("/api/contacts/:id/response", auth("admin", "staff", "donor"), wrap(async (req, res) => {
    const u = req.user, id = int(req.params.id), resp = req.body.response;
    const c = await q1("SELECT request_id, donor_id FROM donor_contact_log WHERE contact_id = $1", [id]);
    if (!c) throw new HttpError(404, "Not found.");
    if (u.role === "donor") {
      if (c.donor_id !== u.donor_id || !["accepted", "declined"].includes(resp))
        throw new HttpError(403, "You do not have access to this page.");
    } else {
      await loadRequest(req, c.request_id);
    }
    await run("UPDATE donor_contact_log SET response = $1::response_type WHERE contact_id = $2", [resp, id]);
    res.json({ ok: true, message: "Response saved." });
  }));
};
