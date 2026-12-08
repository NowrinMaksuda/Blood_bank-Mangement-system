// Password hashing with Node's built-in scrypt.
// The format is the same as Werkzeug's ("scrypt:32768:8:1$salt$hex"), so the demo
// passwords in 04_sample_data.sql keep working.
const crypto = require("crypto");

function scrypt(password, salt, N, r, p) {
  return new Promise((resolve, reject) =>
    crypto.scrypt(password, salt, 64, { N, r, p, maxmem: 256 * N * r }, (err, key) => (err ? reject(err) : resolve(key)))
  );
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(12).toString("base64url").slice(0, 16);
  const key = await scrypt(password, salt, 32768, 8, 1);
  return `scrypt:32768:8:1$${salt}$${key.toString("hex")}`;
}

async function checkPassword(password, stored) {
  const [method, salt, hash] = String(stored).split("$");
  const [alg, N, r, p] = String(method).split(":");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const key = await scrypt(password, salt, Number(N), Number(r), Number(p));
  const expected = Buffer.from(hash, "hex");
  return expected.length === key.length && crypto.timingSafeEqual(expected, key);
}

// Firebase owns the real password. The NOT NULL password_hash column gets a random, unusable value.
const randomPasswordHash = () => hashPassword(crypto.randomBytes(48).toString("hex"));

module.exports = { hashPassword, checkPassword, randomPasswordHash };
