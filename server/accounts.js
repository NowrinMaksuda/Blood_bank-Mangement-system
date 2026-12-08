// Connects a verified Firebase identity to a row in the PostgreSQL users table.
// PostgreSQL stays the single source of truth for roles, hospital and active/inactive status.
const { q1, run } = require("./db");
const { HttpError } = require("./httpError");

const SELECT = `SELECT u.user_id, u.email, u.role, u.hospital_id, u.status, u.firebase_uid, d.donor_id, d.full_name, h.name AS hospital_name
                FROM users u LEFT JOIN donors d ON d.user_id = u.user_id
                LEFT JOIN hospitals h ON h.hospital_id = u.hospital_id`;

const shape = (r) => ({
  user_id: r.user_id, email: r.email, role: r.role, hospital_id: r.hospital_id, donor_id: r.donor_id,
  name: r.full_name || r.hospital_name || "Administrator",
});

// Email verification is required by default. For a demo with dummy emails set REQUIRE_EMAIL_VERIFICATION=false in server/.env.
const requireEmailVerification = () => String(process.env.REQUIRE_EMAIL_VERIFICATION ?? "true").trim().toLowerCase() !== "false";

// decoded = result of verifyIdToken(). Returns the app user or throws an HttpError.
async function resolveAccount(decoded) {
  if (!decoded.email) throw new HttpError(403, "This Firebase account has no email address.");
  const verified = !!decoded.email_verified;
  if (!verified && requireEmailVerification())
    throw new HttpError(403, "Please verify your email address before logging in. Check your inbox (and spam folder) for the verification link.", "email_not_verified");
  const email = String(decoded.email).trim().toLowerCase();

  // 1) normal case: the account is already linked to this Firebase user
  let row = await q1(`${SELECT} WHERE u.firebase_uid = $1`, [decoded.uid]);

  // 2) first login: link by verified email. Only an unlinked account can be claimed, and only by a verified email.
  if (!row) {
    // Even when verification is switched off, an existing account can only be claimed by a VERIFIED email,
    // so nobody can take over a seeded account by registering its address. Link those with `npm run firebase:sync`.
    if (!verified) throw new HttpError(403, "This account is not linked to your login yet. Ask an administrator to link it.");
    row = await q1(`${SELECT} WHERE LOWER(u.email) = $1`, [email]);
    if (!row) throw new HttpError(403, "No BloodBridge account is linked to this email. Donors must register first; staff and admin accounts are created by an administrator.");
    if (row.firebase_uid && row.firebase_uid !== decoded.uid)
      throw new HttpError(409, "This BloodBridge account is already linked to a different Firebase account. Ask an administrator to fix the account.");
    const linked = await run("UPDATE users SET firebase_uid = $1 WHERE user_id = $2 AND (firebase_uid IS NULL OR firebase_uid = $1) RETURNING user_id", [decoded.uid, row.user_id]);
    if (!linked.length) throw new HttpError(409, "This BloodBridge account is already linked to a different Firebase account. Ask an administrator to fix the account.");
  }
  if (row.status !== "active") throw new HttpError(403, "This account is inactive. Contact the administrator.");
  return shape(row);
}

module.exports = { resolveAccount, requireEmailVerification };
