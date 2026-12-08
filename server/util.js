// Small helpers shared by all route files.
const { q } = require("./db");
const { HttpError } = require("./httpError");

// Lets async route functions throw errors that reach the error handler.
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Login + role check: auth() = any logged-in user, auth("admin", "staff") = only those roles.
// Every request carries a Firebase ID token; it is verified here and mapped to the PostgreSQL user, so the
// server keeps no login state of its own (nothing is lost when the server restarts).
const auth = (...roles) => async (req, res, next) => {
  try {
    const { verifyFirebaseToken } = require("./firebase");
    const { resolveAccount } = require("./accounts");
    req.user = await resolveAccount(await verifyFirebaseToken(req));
    if (roles.length && !roles.includes(req.user.role)) throw new HttpError(403, "You do not have access to this page.");
    next();
  } catch (err) { next(err); }
};

const like = (s) => "%" + String(s).trim() + "%";

// Builds a WHERE clause safely. w.add("d.city = ?", value) -> uses $1, $2, ... placeholders.
function where() {
  const parts = [], params = [];
  return {
    add(sql, ...values) {
      let i = 0;
      parts.push(sql.replace(/\?/g, () => "$" + (params.length + 1 + i++)));
      params.push(...values);
    },
    get sql() { return parts.length ? "WHERE " + parts.join(" AND ") : ""; },
    params,
  };
}

// ORDER BY from ?sort=&dir= using a whitelist (never put user text in SQL).
function orderBy(query, allowed, def, defaultDir = "ASC") {
  const key = allowed[query.sort] ? query.sort : def;
  const dir = query.dir ? (query.dir === "desc" ? "DESC" : "ASC") : defaultDir;
  return `${allowed[key]} ${dir}`;
}

const groups = () => q("SELECT blood_group_id, group_name FROM blood_groups ORDER BY group_name");
const hospitalsList = () => q("SELECT hospital_id, name FROM hospitals ORDER BY name");

const num = (v) => Number(v);
const int = (v) => parseInt(v, 10);
const text = (v) => (v === undefined || v === null ? "" : String(v).trim());

module.exports = { HttpError, wrap, auth, like, where, orderBy, groups, hospitalsList, num, int, text };
