const fs = require("node:fs");
const path = require("node:path");
const env = process.env;
const ecs = Boolean(env.ECS_CONTAINER_METADATA_URI_V4) ||
  env.AWS_EXECUTION_ENV?.startsWith("AWS_ECS_") === true ||
  env.AEGIS_RUNTIME === "ecs";

function required(name) {
  if (!env[name]) throw new Error("Missing " + name);
  return env[name];
}

function secret(name, fileVar, fallback) {
  if (ecs || env[name] !== undefined) {
    const value = required(name);
    if (!/^[0-9a-f]{64}$/i.test(value)) throw new Error("Invalid " + name);
    return value;
  }
  const raw = fs.readFileSync(env[fileVar] || path.join(__dirname, "..", fallback), "utf8").trim();
  if (name === "AEGIS_REDIS_PASSWORD") {
    const match = /^requirepass\s+([a-f0-9]{64})$/i.exec(raw);
    if (!match) throw new Error("Invalid Redis secret file");
    return match[1];
  }
  if (!raw) throw new Error("Empty " + fileVar);
  return raw;
}

const origin = ecs ? required("AEGIS_ORIGIN") : (env.AEGIS_ORIGIN || "http://localhost:5173");
const url = URL.parse(origin);
if (!url || url.origin !== origin || !["http:", "https:"].includes(url.protocol) ||
    (ecs && url.protocol !== "https:")) {
  throw new Error("Set AEGIS_ORIGIN to the exact browser origin without a trailing slash. ECS requires HTTPS.");
}

const dbHost = ecs ? required("AEGIS_DB_HOST") : env.AEGIS_DB_HOST || "127.0.0.1";
const redisHost = ecs ? required("AEGIS_REDIS_HOST") : env.AEGIS_REDIS_HOST || "127.0.0.1";
const remote = host => ecs && !["127.0.0.1", "localhost", "::1"].includes(host);

module.exports = {
  ecs, origin, dbHost, redisHost,
  secureCookie: url.protocol === "https:",
  dbTLS: remote(dbHost) || env.AEGIS_DB_TLS === "true",
  redisTLS: remote(redisHost) || env.AEGIS_REDIS_TLS === "true",
  dbPassword: secret("AEGIS_DB_PASSWORD", "AEGIS_DB_FILE", ".env.app"),
  redisPassword: secret("AEGIS_REDIS_PASSWORD", "AEGIS_REDIS_FILE", ".env.redis.conf"),
  jwtKey: secret("AEGIS_JWT_SECRET", "AEGIS_JWT_FILE", ".env.jwt"),
};
