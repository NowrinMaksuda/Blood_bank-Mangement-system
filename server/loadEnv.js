// Minimal .env loader (no extra dependency). Loads server/.env into process.env.
// Real environment variables always win over the file, so deployment settings are never overwritten.
const fs = require("fs");
const path = require("path");

function parse(text) {
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    else v = v.replace(/\s+#.*$/, ""); // trailing comment on unquoted values
    out[m[1]] = v;
  }
  return out;
}

function loadEnv(file = path.join(__dirname, ".env")) {
  if (!fs.existsSync(file)) return false;
  const vars = parse(fs.readFileSync(file, "utf8"));
  for (const [k, v] of Object.entries(vars)) if (process.env[k] === undefined) process.env[k] = v;
  return true;
}

module.exports = { loadEnv, parse };
