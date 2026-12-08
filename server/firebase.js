// Firebase Admin SDK: credential loading, ID-token verification and user management.
//
// Credentials are looked up in this order (first match wins), so it works the same in every terminal:
//   1. FIREBASE_SERVICE_ACCOUNT_JSON   (whole JSON on one line - for hosting platforms)
//   2. FIREBASE_SERVICE_ACCOUNT_PATH   (path to the JSON file, relative to server/)
//   3. server/firebase-service-account.json   (default location, git-ignored)
//   4. GOOGLE_APPLICATION_CREDENTIALS  (standard Google variable pointing to a JSON file)
const fs = require("fs");
const path = require("path");
const { parse } = require("./loadEnv");

const { HttpError } = require("./httpError");

// ---- credentials -----------------------------------------------------------
function validate(c, source) {
  const missing = ["project_id", "client_email", "private_key"].filter((k) => !c || !c[k]);
  if (!c || c.type !== "service_account" || missing.length)
    throw new Error(`Firebase service account from ${source} is not valid` + (missing.length ? ` (missing: ${missing.join(", ")}).` : "."));
  // .env files often turn the key's line breaks into the two characters \n
  return { ...c, private_key: String(c.private_key).replace(/\\n/g, "\n") };
}

function readJsonFile(file, source) {
  let raw;
  try { raw = fs.readFileSync(file, "utf8"); }
  catch { throw new Error(`Firebase service account file not found: ${file} (from ${source}).`); }
  try { return validate(JSON.parse(raw), file); }
  catch (e) { throw e.message.startsWith("Firebase") ? e : new Error(`Firebase service account file is not valid JSON: ${file}`); }
}

// Pure function (no Firebase calls) so it can be tested. Returns { credentials, source } or null.
function readServiceAccount(env = process.env, baseDir = __dirname) {
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    let parsed;
    try { parsed = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON); }
    catch { throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON (it must be the whole key file on ONE line)."); }
    return { credentials: validate(parsed, "FIREBASE_SERVICE_ACCOUNT_JSON"), source: "FIREBASE_SERVICE_ACCOUNT_JSON" };
  }
  if (env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    const file = path.resolve(baseDir, env.FIREBASE_SERVICE_ACCOUNT_PATH);
    return { credentials: readJsonFile(file, "FIREBASE_SERVICE_ACCOUNT_PATH"), source: file };
  }
  const def = path.join(baseDir, "firebase-service-account.json");
  if (fs.existsSync(def)) return { credentials: readJsonFile(def, "default location"), source: def };
  if (env.GOOGLE_APPLICATION_CREDENTIALS) {
    const file = path.resolve(env.GOOGLE_APPLICATION_CREDENTIALS);
    return { credentials: readJsonFile(file, "GOOGLE_APPLICATION_CREDENTIALS"), source: file };
  }
  return null;
}

// The project the React app talks to (client/.env). Returns undefined when it cannot be read.
function clientProjectId(baseDir = __dirname) {
  try {
    const vars = parse(fs.readFileSync(path.join(baseDir, "..", "client", ".env"), "utf8"));
    return vars.VITE_FIREBASE_PROJECT_ID || undefined;
  } catch { return undefined; }
}

// ---- initialisation ---------------------------------------------------------
let admin = null;
let projectId = null;

// Called once at server start-up. Throws a readable Error when something is wrong, so a broken
// Firebase set-up is reported immediately instead of failing on the first login.
function initFirebase(env = process.env, baseDir = __dirname) {
  if (admin) return projectId;
  const found = readServiceAccount(env, baseDir);
  if (!found) {
    throw new Error(
      "No Firebase service account found. Put the key file at server/firebase-service-account.json " +
      "(Firebase Console > Project settings > Service accounts > Generate new private key), " +
      "or set FIREBASE_SERVICE_ACCOUNT_PATH / FIREBASE_SERVICE_ACCOUNT_JSON in server/.env.");
  }
  const { credentials, source } = found;
  const clientProject = clientProjectId(baseDir);
  const expected = env.FIREBASE_PROJECT_ID || clientProject;
  if (expected && expected !== credentials.project_id) {
    throw new Error(
      `Firebase project mismatch: the server key (${source}) belongs to project "${credentials.project_id}" ` +
      `but the ${env.FIREBASE_PROJECT_ID ? "FIREBASE_PROJECT_ID setting" : "client (client/.env VITE_FIREBASE_PROJECT_ID)"} ` +
      `uses "${expected}". Tokens from one project are always rejected by the other. Use a key from "${expected}".`);
  }
  const sdk = require("firebase-admin");
  sdk.initializeApp({ credential: sdk.credential.cert(credentials), projectId: credentials.project_id });
  admin = sdk;
  projectId = credentials.project_id;
  return projectId;
}

function sdk() {
  if (!admin) initFirebase();
  return admin;
}

// ---- token verification -----------------------------------------------------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Verifies the "Authorization: Bearer <Firebase ID token>" header. ID tokens live one hour; the browser
// SDK refreshes them automatically and sends a fresh one with every request, so expiry is handled there.
async function verifyFirebaseToken(req) {
  const match = /^Bearer\s+(.+)$/i.exec(req.headers.authorization || "");
  if (!match) throw new HttpError(401, "Please log in.");
  const token = match[1];
  const attempt = () => sdk().auth().verifyIdToken(token); // no revocation round-trip on every request
  try {
    try { return await attempt(); }
    catch (err) {
      // A server clock a few seconds behind Google's makes fresh tokens look "used too early". Retry once.
      if (/too early/i.test(err.message || "")) { await sleep(2000); return await attempt(); }
      throw err;
    }
  } catch (err) {
    const code = err.code || "";
    // Log the real reason on the server so problems are visible instead of hidden.
    console.error(`[auth] token verification failed: ${code} ${String(err.message || "").split("\n")[0]}`);
    if (code === "auth/id-token-expired") throw new HttpError(401, "Your session expired. Please log in again.");
    if (/fetching public keys|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN/i.test(err.message || "") || code === "auth/internal-error" || code === "app/network-error")
      throw new HttpError(503, "The server cannot reach Firebase right now. Check the server's internet connection and try again.");
    if (/incorrect "aud"|incorrect "iss"/i.test(err.message || ""))
      throw new HttpError(401, "This login belongs to a different Firebase project than the server. Check client/.env and the server service-account key.");
    throw new HttpError(401, "Your login is not valid. Please log in again.");
  }
}

// ---- user management (Admin SDK) ----------------------------------------------
function adminError(err, fallback) {
  const code = err.code || "";
  if (code === "auth/email-already-exists") return new HttpError(409, "A Firebase account already exists for this email.");
  if (code === "auth/invalid-password" || code === "auth/weak-password") return new HttpError(400, "Password must be at least 6 characters.");
  if (code === "auth/invalid-email") return new HttpError(400, "Invalid email address.");
  if (code === "auth/user-not-found") return new HttpError(404, "Firebase account not found.");
  console.error(`[firebase-admin] ${fallback}: ${code} ${err.message}`);
  return new HttpError(502, `Firebase request failed (${code || "unknown"}). Check the server's Firebase service account and Firebase project settings.`);
}

async function findUserByEmail(email) {
  try { return await sdk().auth().getUserByEmail(email); }
  catch (e) { if (e.code === "auth/user-not-found") return null; throw adminError(e, "getUserByEmail"); }
}

// Creates a Firebase account (marked as verified because an administrator vouches for it).
async function createUser({ email, password, displayName }) {
  try { return await sdk().auth().createUser({ email, password, displayName, emailVerified: true }); }
  catch (e) { throw adminError(e, "createUser"); }
}

async function updateUser(uid, changes) {
  try { return await sdk().auth().updateUser(uid, changes); }
  catch (e) { throw adminError(e, "updateUser"); }
}

// Best effort: a missing Firebase account is not an error when cleaning up.
async function deleteUser(uid) {
  if (!uid) return;
  try { await sdk().auth().deleteUser(uid); }
  catch (e) { if (e.code !== "auth/user-not-found") console.error(`[firebase-admin] deleteUser ${uid}: ${e.code} ${e.message}`); }
}

module.exports = { readServiceAccount, clientProjectId, initFirebase, verifyFirebaseToken, findUserByEmail, createUser, updateUser, deleteUser };
