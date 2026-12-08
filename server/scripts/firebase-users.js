// One-time / occasional helper that links BloodBridge users in PostgreSQL to Firebase accounts.
//
//   npm run firebase:sync                     create Firebase logins for admin + staff users that have none
//   npm run firebase:sync -- --roles admin,staff,donor
//   npm run create-admin -- --email you@example.com --password Secret123
//
// Password for `firebase:sync`: --password <pw>, or BOOTSTRAP_PASSWORD in the environment, or you are asked.
// Existing Firebase accounts are linked, and their password is only changed with --reset-passwords.
require("../loadEnv").loadEnv();
const readline = require("readline");
const { run, q, q1, checkDatabase, pool } = require("../db");
const firebase = require("../firebase");
const { randomPasswordHash } = require("../password");

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf("--" + name); return i === -1 ? undefined : (args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : true); };
const ask = (question) => new Promise((resolve) => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(question, (a) => { rl.close(); resolve(a); }); });

async function getPassword() {
  const pw = flag("password") || process.env.BOOTSTRAP_PASSWORD || (await ask("Password to set for new Firebase accounts (min 6 chars): "));
  if (!pw || String(pw).length < 6) throw new Error("Password must be at least 6 characters.");
  return String(pw);
}

async function sync() {
  const roles = String(flag("roles") || "admin,staff").split(",").map((r) => r.trim());
  const users = await q("SELECT user_id, email, role FROM users WHERE firebase_uid IS NULL AND role = ANY($1::user_role[]) ORDER BY user_id", [roles]);
  if (!users.length) return console.log(`Nothing to do: every ${roles.join("/")} user already has a Firebase login.`);
  const password = await getPassword();
  for (const u of users) {
    let fb = await firebase.findUserByEmail(u.email);
    if (fb) {
      const taken = await q1("SELECT email FROM users WHERE firebase_uid = $1", [fb.uid]);
      if (taken) { console.log(`SKIP  ${u.email}: Firebase account already linked to ${taken.email}`); continue; }
      const changes = { emailVerified: true, disabled: false };
      if (flag("reset-passwords")) changes.password = password;
      fb = await firebase.updateUser(fb.uid, changes);
      console.log(`LINK  ${u.email} (existing Firebase account${flag("reset-passwords") ? ", password reset" : ", password unchanged"})`);
    } else {
      fb = await firebase.createUser({ email: u.email, password });
      console.log(`NEW   ${u.email} (${u.role})`);
    }
    await run("UPDATE users SET firebase_uid = $1 WHERE user_id = $2", [fb.uid, u.user_id]);
  }
}

async function createAdmin() {
  const email = String(flag("email") || (await ask("Admin email: "))).trim().toLowerCase();
  const password = await getPassword();
  const existing = await q1("SELECT user_id, role FROM users WHERE LOWER(email) = $1", [email]);
  if (existing && existing.role !== "admin") throw new Error(`${email} already exists as ${existing.role}.`);
  let fb = await firebase.findUserByEmail(email);
  fb = fb ? await firebase.updateUser(fb.uid, { password, emailVerified: true, disabled: false }) : await firebase.createUser({ email, password });
  if (existing) await run("UPDATE users SET firebase_uid = $1, status = 'active' WHERE user_id = $2", [fb.uid, existing.user_id]);
  else await run("INSERT INTO users (email, password_hash, role, firebase_uid) VALUES ($1, $2, 'admin', $3)", [email, await randomPasswordHash(), fb.uid]);
  console.log(`Admin ready: ${email}`);
}

(async () => {
  await checkDatabase();
  firebase.initFirebase();
  if (args[0] === "create-admin") await createAdmin(); else await sync();
})().then(() => pool.end()).catch((e) => { console.error("ERROR: " + e.message); process.exit(1); });
