const runtime = require("./runtime");
const { createClient } = require("redis");
const { RedisStore } = require("rate-limit-redis");
const { rateLimit } = require("express-rate-limit");
const redis = createClient({
  password: runtime.redisPassword,
  disableOfflineQueue: true,
  socket: {
    host: runtime.redisHost,
    ...(runtime.redisTLS ? {
      tls: true, servername: runtime.redisHost, rejectUnauthorized: true,
    } : {}),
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
