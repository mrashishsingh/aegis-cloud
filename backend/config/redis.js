const fs = require("node:fs");
const path = require("node:path");
const { createClient } = require("redis");
const { RedisStore } = require("rate-limit-redis");
const { rateLimit } = require("express-rate-limit");
const config = fs.readFileSync(
  process.env.AEGIS_REDIS_FILE || path.join(__dirname, "../.env.redis.conf"),
  "utf8",
);
const password = config.match(/^requirepass\s+([a-f0-9]{64})\s*$/i)?.[1];
if (!password) throw Error("Check backend/.env.redis.conf");
const redis = createClient({
  password,
  disableOfflineQueue: true,
  socket: {
    host: process.env.AEGIS_REDIS_HOST || "127.0.0.1",
    port: 6379,
    connectTimeout: 3000,
    reconnectStrategy: (retries) => Math.min(250 * (retries + 1), 5000),
  },
});
redis.on("error", (err) =>
  console.error("Redis unavailable:", err.code || err.name),
);
function limit(scope, max) {
  const middleware = rateLimit({
    windowMs: 60000,
    limit: max,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests. Wait a minute before retrying." },
    store: new RedisStore({
      prefix: "aegis:limit:" + scope + ":",
      sendCommand: (...args) => redis.sendCommand(args),
    }),
  });
  return (req, res, next) => {
    const unavailable = () =>
      res
        .status(503)
        .json({ error: "Rate limiter unavailable. Retry shortly." });
    if (!redis.isReady) return unavailable();
    return middleware(req, res, (err) => (err ? unavailable() : next()));
  };
}
module.exports = { redis, limit };
