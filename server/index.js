// BloodBridge API server.  Run:  npm run dev   (default port 5000)
require("./loadEnv").loadEnv();           // reads server/.env so settings survive every new terminal
const fs = require("fs");
const path = require("path");
const express = require("express");
const { HttpError } = require("./httpError");
const { checkDatabase } = require("./db");
const { initFirebase } = require("./firebase");

const app = express();
app.disable("x-powered-by");
app.use(express.json());

// Authentication is stateless: each request carries a Firebase ID token in the Authorization header
// (see util.js auth()). There are no cookies, so there is no CSRF risk and no session to lose on restart.
// Extra safety: every changing request must be JSON.
app.use("/api", (req, res, next) =>
  req.method === "GET" || req.is("json") ? next() : next(new HttpError(400, "JSON body required.")));

["auth", "admin", "people", "stock", "requests"].forEach((name) => require("./routes/" + name)(app));

app.use("/api", (req, res, next) => next(new HttpError(404, "Not found.")));

// In production the built React app (client/dist) is served by this same server.
const dist = path.join(__dirname, "..", "client", "dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get("*", (req, res) => res.sendFile(path.join(dist, "index.html")));
}

// one place for all errors: JSON { error: "message" }
app.use((err, req, res, next) => {
  const status = err.status || (err.isDb ? 400 : 500);
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? "Something went wrong on the server." : err.message, ...(err.code && status < 500 ? { code: err.code } : {}) });
});

process.on("unhandledRejection", (e) => console.error("[unhandledRejection]", e));

async function start() {
  if (!fs.existsSync(path.join(__dirname, ".env")))
    console.warn("! server/.env not found - using defaults. Copy server/.env.example to server/.env and fill in DB_PASSWORD.");
  try {
    await checkDatabase();
    console.log("PostgreSQL: connected");
    const project = initFirebase();
    console.log(`Firebase Admin: ready (project "${project}")`);
  } catch (err) {
    console.error("\nStartup check failed:\n  " + err.message + "\n");
    process.exit(1);
  }
  const port = Number(process.env.PORT || 5000);
  const server = app.listen(port, () => console.log(`BloodBridge API running on http://localhost:${port}`));
  server.on("error", (err) => {
    console.error(err.code === "EADDRINUSE"
      ? `\nPort ${port} is already in use (another server instance, or another program). Stop it, or set PORT in server/.env and the same port in client/.env VITE_API_PROXY_TARGET.\n`
      : err);
    process.exit(1);
  });
}
start();
