const express = require("express");
const { pool } = require("./config/db");
const app = express();
if (process.env.AEGIS_PROXY === "nginx") app.set("trust proxy", 1);
const { origin } = require("./config/runtime");
app.use(require("helmet")());
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (req.headers.origin && req.headers.origin !== origin)
    return res.sendStatus(403);
  if (req.method === "POST" && !req.is("application/json"))
    return res.sendStatus(415);
  next();
});
app.use(require("cors")({ origin, credentials: true }));
app.use(express.json({ limit: "8kb" }));
app.use(require("cookie-parser")());
const { redis } = require("./config/redis");
app.get("/api/live", (_req, res) => res.json({ status: "alive" }));
app.get("/api/health", async (req, res) => {
  const [db, cache] = await Promise.all([
    pool.query("SELECT 1").then(
      () => true,
      () => false,
    ),
    redis.ping().then(
      (v) => v === "PONG",
      () => false,
    ),
  ]);
  res
    .status(db && cache ? 200 : 503)
    .json({
      status: db && cache ? "ok" : "degraded",
      database: db ? "connected" : "unavailable",
      redis: cache ? "connected" : "unavailable",
    });
});
async function start() {
  await pool.query("SELECT current_user");
  await redis.connect();
  await redis.ping();
  console.log("PostgreSQL and Redis connected");
  app.use("/api/auth", require("./routes/authRoutes"));
  app.use((err, req, res, next) => {
    console.error("Request failed:", err.code || err.type || err.name);
    res.status(err.status || 500).json({ error: "Unable to process request" });
  });
  const port = Number(process.env.AEGIS_PORT || 5000);
  return app.listen(port, process.env.AEGIS_BIND || "127.0.0.1", () =>
    console.log("API ready at http://127.0.0.1:" + port + "/api/health"),
  );
}
if (require.main === module)
  start().catch((e) => {
    console.error("Startup failed:", e.code || e.name);
    process.exit(1);
  });
module.exports = { app, start };
