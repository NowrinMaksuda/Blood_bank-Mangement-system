// End-to-end test of the API with REAL Firebase logins. Start the server first (npm run dev), then:
//   npm run smoke
// Needs three existing Firebase accounts (see README "Testing"), set in server/.env or the shell:
//   SMOKE_ADMIN_EMAIL / SMOKE_ADMIN_PASSWORD   an admin user
//   SMOKE_STAFF_EMAIL / SMOKE_STAFF_PASSWORD   staff of hospital 1 (Dhaka Medical)  e.g. staff.dmch@bloodbridge.org
//   SMOKE_DONOR_EMAIL / SMOKE_DONOR_PASSWORD   a donor, e.g. rahim@example.com
// It signs in through Firebase's REST API (using VITE_FIREBASE_API_KEY from client/.env), sends the ID token
// as a Bearer header, then exercises every endpoint and the database rules. It creates test records.
require("./loadEnv").loadEnv();
const fs = require("fs");
const path = require("path");
const BASE = process.env.BASE || "http://localhost:5000";
let failures = 0;

const clientEnv = require("./loadEnv").parse(fs.readFileSync(path.join(__dirname, "..", "client", ".env"), "utf8"));
const API_KEY = clientEnv.VITE_FIREBASE_API_KEY;
const need = (k) => { if (!process.env[k]) { console.error("Missing " + k + " (see the comment at the top of smoke_test.js)"); process.exit(2); } return process.env[k]; };

async function firebaseSignIn(email, password, signUp = false) {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${signUp ? "signUp" : "signInWithPassword"}?key=${API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`Firebase ${signUp ? "sign-up" : "sign-in"} failed for ${email}: ${data.error && data.error.message}`);
  return data.idToken;
}

// client(token): every request carries the Firebase ID token. client() with no token = anonymous.
function client(token) {
  return async (method, path, body) => {
    const res = await fetch(BASE + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: method === "GET" ? undefined : JSON.stringify(body || {}),
    });
    let data = null;
    try { data = await res.json(); } catch { /* empty */ }
    return { status: res.status, data };
  };
}
function check(name, cond, extra) {
  console.log((cond ? "PASS " : "FAIL ") + name + (!cond && extra ? " -> " + JSON.stringify(extra) : ""));
  if (!cond) failures++;
}

(async () => {
  const health = await (await fetch(BASE + "/api/health")).json().catch(() => null);
  check("server + database reachable (/api/health)", health && health.ok, health);
  const anon = client();
  const admin = client(await firebaseSignIn(need("SMOKE_ADMIN_EMAIL"), need("SMOKE_ADMIN_PASSWORD")));
  const staff = client(await firebaseSignIn(need("SMOKE_STAFF_EMAIL"), need("SMOKE_STAFF_PASSWORD")));
  const donor = client(await firebaseSignIn(need("SMOKE_DONOR_EMAIL"), need("SMOKE_DONOR_PASSWORD")));
  const login = async (c) => (await c("GET", "/api/me"));

  // ---- login / roles ----
  check("anonymous /api/me is 401", (await anon("GET", "/api/me")).status === 401);
  check("anonymous is blocked", (await anon("GET", "/api/donors")).status === 401);
  check("garbage token rejected", (await client("not.a.token")("GET", "/api/me")).status === 401);
  check("admin login", (await login(admin)).data.role === "admin");
  check("staff login", (await login(staff)).data.role === "staff");
  check("donor login", (await login(donor)).data.role === "donor");
  check("repeat call with same token still works (stateless)", (await login(admin)).status === 200);
  check("staff cannot open users", (await staff("GET", "/api/users")).status === 403);
  check("staff cannot create users", (await staff("POST", "/api/users", { email: "x@y.com", password: "secret1", role: "admin" })).status === 403);
  check("donor cannot create users", (await donor("POST", "/api/users", { email: "x@y.com", password: "secret1", role: "admin" })).status === 403);
  check("donor cannot open stock", (await donor("GET", "/api/stock")).status === 403);
  check("non-JSON POST rejected", (await fetch(BASE + "/api/logout", { method: "POST", headers: { "Content-Type": "text/plain" }, body: "x" })).status === 400);

  // ---- dashboards ----
  const ad = (await admin("GET", "/api/dashboard/admin")).data;
  check("admin dashboard", ad && ad.stats.donors >= 16 && ad.stock.length === 8, ad && ad.stats);
  const sd = (await staff("GET", "/api/dashboard/staff")).data;
  check("staff dashboard", sd && sd.stats.total >= 1 && sd.stock.length === 8);
  const dd = (await donor("GET", "/api/dashboard/donor")).data;
  check("donor dashboard", dd && dd.profile.group_name && Array.isArray(dd.history), dd && Object.keys(dd));

  // ---- list pages (filters + sorting) ----
  for (const p of ["/api/users", "/api/hospitals", "/api/blood-groups", "/api/donors", "/api/donations", "/api/requests", "/api/alerts", "/api/options"]) {
    const r = await admin("GET", p);
    check("admin GET " + p, r.status === 200, r.data);
  }
  check("stock list", (await admin("GET", "/api/stock?sort=expiry&dir=desc")).data.rows.length > 0);
  check("donor filter by group+city", (await admin("GET", "/api/donors?group=7&city=Dhaka&eligible=yes")).status === 200);
  check("donations date range", (await admin("GET", "/api/donations?from=2020-01-01&to=2030-01-01&status=completed")).status === 200);
  check("sort whitelist ignores junk", (await admin("GET", "/api/donors?sort=1;DROP TABLE users")).status === 200);
  const mine = (await staff("GET", "/api/requests")).data;
  check("staff sees only own hospital", mine.length > 0 && mine.every((r) => r.hospital.startsWith("Dhaka Medical")), mine.map((r) => r.hospital));

  // ---- register + CRUD ----
  const email = "newdonor" + Date.now() + "@example.com";
  const profile = { group_name: "A+", full_name: "Test Donor", gender: "male", date_of_birth: "1995-05-05", phone: "01700000000", city: "Dhaka" };
  const newToken = await firebaseSignIn(email, "secret1", true);
  const reg = await client(newToken)("POST", "/api/firebase/register", { ...profile, role: "admin" }); // role in the body must be ignored
  check("register donor", reg.status === 200, reg.data);
  check("duplicate registration blocked", (await client(newToken)("POST", "/api/firebase/register", profile)).status === 409);
  check("unverified new donor cannot log in yet", (await client(newToken)("GET", "/api/me")).status === 403);
  const kidToken = await firebaseSignIn("kid" + Date.now() + "@example.com", "secret1", true);
  check("under-18 rejected by database rule", (await client(kidToken)("POST", "/api/firebase/register", { ...profile, date_of_birth: new Date().toISOString().slice(0, 10) })).status === 400);

  const h = await admin("POST", "/api/hospitals", { name: "Test Hospital", city: "Khulna", address: "x", phone: "1" });
  check("create hospital", h.status === 200, h.data);
  const hs = (await admin("GET", "/api/hospitals?q=Test Hospital")).data;
  check("update hospital", (await admin("PUT", "/api/hospitals/" + hs[0].hospital_id, { name: "Test Hospital 2", city: "Khulna", address: "y", phone: "2" })).status === 200);
  check("delete hospital", (await admin("DELETE", "/api/hospitals/" + hs[0].hospital_id)).status === 200);

  const staffEmail = "st" + Date.now() + "@example.com";
  const nu = await admin("POST", "/api/users", { email: staffEmail, password: "abc123", role: "staff", hospital_id: 1, status: "active" });
  check("admin creates staff user (Firebase + PostgreSQL)", nu.status === 200, nu.data);
  const newStaff = client(await firebaseSignIn(staffEmail, "abc123"));
  const ns = await login(newStaff);
  check("new staff can log in at once with hospital 1", ns.status === 200 && ns.data.role === "staff" && ns.data.hospital_id === 1, ns.data);
  check("new staff blocked from admin pages", (await newStaff("GET", "/api/users")).status === 403);
  check("duplicate staff email rejected", (await admin("POST", "/api/users", { email: staffEmail, password: "abc123", role: "staff", hospital_id: 1 })).status === 409);
  check("role=donor via admin form rejected", (await admin("POST", "/api/users", { email: "d" + Date.now() + "@x.com", password: "abc123", role: "donor" })).status === 400);
  const bad = await admin("POST", "/api/users", { email: "bad" + Date.now() + "@x.com", password: "abc123", role: "staff", hospital_id: "", status: "active" });
  check("staff without hospital rejected", bad.status === 400, bad.data);
  const created = (await admin("GET", "/api/users?q=" + staffEmail)).data[0];
  check("delete created staff user", created && (await admin("DELETE", "/api/users/" + created.user_id)).status === 200);
  check("cannot delete yourself", (await admin("DELETE", "/api/users/" + (await admin("GET", "/api/me")).data.user_id)).status === 400);
  check("min stock update", (await admin("PUT", "/api/blood-groups/1", { min_stock_level: 2 })).status === 200);

  // ---- donations + triggers ----
  const tania = (await admin("GET", "/api/donors?q=tania")).data[0];
  const don = await staff("POST", "/api/donations", { donor_id: tania.donor_id, donation_date: new Date().toISOString().slice(0, 10), volume_ml: 450, hemoglobin: "14.0", status: "completed" });
  check("donation saved (trigger creates unit)", don.status === 200, don.data);
  const again = await staff("POST", "/api/donations", { donor_id: tania.donor_id, donation_date: new Date().toISOString().slice(0, 10), volume_ml: 450, hemoglobin: "14.0", status: "completed" });
  check("90-day rule enforced by trigger", again.status === 400 && /90|days/i.test(again.data.error), again.data);
  const lowhb = await staff("POST", "/api/donations", { donor_id: (await admin("GET", "/api/donors?q=Rahim")).data[0].donor_id, donation_date: "2020-01-01", volume_ml: 450, hemoglobin: "9.0", status: "completed" });
  check("low hemoglobin rejected", lowhb.status === 400, lowhb.data);

  // ---- requests: create, allocate, contact, cancel ----
  const nr = await staff("POST", "/api/requests", { blood_group_id: 8, units_needed: 1, urgency: "urgent", required_by: "2030-01-01T10:00" });
  check("staff creates request", nr.status === 200, nr.data);
  const rl = (await staff("GET", "/api/requests?sort=id&dir=desc")).data;
  const rid = rl[0].request_id;
  const al = await staff("POST", `/api/requests/${rid}/allocate`);
  check("allocate stock", al.status === 200 && /allocated/.test(al.data.message), al.data);
  let det = (await staff("GET", "/api/requests/" + rid)).data;
  check("detail shows allocation + status fulfilled", det.allocations.length === 1 && det.request.status === "fulfilled", det.request);
  const aid = det.allocations[0].allocation_id;
  check("release unit", (await staff("POST", `/api/allocations/${aid}/released`)).status === 200);
  const nr2 = await staff("POST", "/api/requests", { blood_group_id: 7, units_needed: 3, urgency: "critical", required_by: "2030-01-01T10:00" });
  const rid2 = (await staff("GET", "/api/requests?sort=id&dir=desc")).data[0].request_id;
  det = (await staff("GET", "/api/requests/" + rid2)).data;
  check("emergency matches listed", Array.isArray(det.matches) && det.matches.length > 0, det.matches);
  const did = det.matches[0].donor_id;
  check("contact donor", (await staff("POST", `/api/requests/${rid2}/contact/${did}`)).status === 200);
  det = (await staff("GET", "/api/requests/" + rid2)).data;
  check("contact listed", det.contacts.length === 1);
  const otherEmail = "other" + Date.now() + "@example.com";
  await admin("POST", "/api/users", { email: otherEmail, password: "abc123", role: "staff", hospital_id: 2, status: "active" });
  const other = client(await firebaseSignIn(otherEmail, "abc123"));
  check("other hospital staff blocked", (await other("GET", "/api/requests/" + rid2)).status === 403);
  const otherRow = (await admin("GET", "/api/users?q=" + otherEmail)).data[0];
  if (otherRow) await admin("DELETE", "/api/users/" + otherRow.user_id);
  check("update request", (await staff("PUT", "/api/requests/" + rid2, { units_needed: 2, urgency: "urgent", required_by: "2030-02-02T10:00" })).status === 200);
  check("cancel request", (await staff("POST", `/api/requests/${rid2}/cancel`)).status === 200);
  check("delete cancelled request", (await staff("DELETE", "/api/requests/" + rid2)).status === 200);

  // ---- alerts / stock ----
  check("daily refresh", (await admin("POST", "/api/alerts/refresh")).status === 200);
  const alerts = (await admin("GET", "/api/alerts?show=all")).data;
  check("alerts listed", Array.isArray(alerts));
  const units = (await admin("GET", "/api/stock")).data.rows;
  check("edit unit", (await admin("PUT", "/api/units/" + units[0].unit_id, { status: units[0].status, storage_location: "Fridge Z", expiry_date: units[0].expiry_date })).status === 200);

  // ---- donor actions ----
  check("donor edits own profile", (await donor("PUT", "/api/donors/" + dd.profile.donor_id, { full_name: dd.profile.full_name, gender: dd.profile.gender, date_of_birth: dd.profile.date_of_birth, blood_group_id: dd.profile.blood_group_id, phone: dd.profile.phone || "", city: dd.profile.city })).status === 200);
  check("donor cannot edit another donor", (await donor("PUT", "/api/donors/" + (dd.profile.donor_id + 1), { full_name: "x" })).status === 403);
  const calls = (await donor("GET", "/api/dashboard/donor")).data.calls;
  if (calls.length) check("donor answers a call", (await donor("PUT", `/api/contacts/${calls[0].contact_id}/response`, { response: "accepted" })).status === 200);

  // ---- logout: handled by Firebase signOut in the browser; the server keeps no session ----
  check("logout endpoint answers", (await admin("POST", "/api/logout")).status === 200);

  console.log(failures + " failure(s)");
  process.exit(failures ? 1 : 0);
})();
