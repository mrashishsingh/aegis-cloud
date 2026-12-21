const { Client } = require("pg");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const file = (name) => path.resolve(__dirname, "..", name);

async function runAs(user, secret, sql) {
  const client = new Client({
    host: "127.0.0.1",
    database: "aegis_cloud",
    port: 5432,
    user,
    password: fs.readFileSync(file(secret), "utf8").trim(),
    connectionTimeoutMillis: 5000,
  });
  try {
    await client.connect();
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout='5s'");
    await client.query(sql);
    await client.query("COMMIT");
  } finally {
    await client.end();
  }
}

async function setup() {
  const sql = fs.readFileSync(file("../database/002_auth.sql"), "utf8");
  await runAs(
    "aegis_admin",
    ".env.postgres",
    `
    CREATE SCHEMA IF NOT EXISTS aegis_crypto AUTHORIZATION aegis_admin;
    REVOKE ALL ON SCHEMA aegis_crypto FROM PUBLIC;
    CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA aegis_crypto;
    GRANT USAGE ON SCHEMA aegis_crypto TO aegis_migrator;
    SELECT aegis_crypto.gen_salt('bf',12);
  `,
  );
  await runAs("aegis_migrator", ".env.migrator", sql);
  if (!fs.existsSync(file(".env.jwt"))) {
    fs.writeFileSync(file(".env.jwt"), randomBytes(32).toString("hex"), {
      flag: "wx",
      mode: 0o600,
    });
  }
  console.log("Authentication setup complete");
}
setup().catch((e) => {
  console.error("Setup failed:", e.message);
  process.exitCode = 1;
});
