"use strict";
// Local, synthetic drill. No application credentials, network or host mounts.
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
const image = "postgres:16-alpine";
const name = "aegis-dr-" + randomBytes(8).toString("hex");
const source = "dr_source",
  target = "dr_recovered";
const archive = "/tmp/dr.dump";
const migrations = [
  "001_wallet.sql",
  "002_auth.sql",
  "003_wallet.sql",
  "004_admin.sql",
];
const tables = [
  "users",
  "wallets",
  "transactions",
  "ledger_entries",
  "audit_logs",
  "notifications",
];
let id;
function docker(args, input, extra = {}) {
  return execFileSync("docker", args, {
    input,
    encoding: "utf8",
    stdio: "pipe",
    timeout: 90000,
    windowsHide: true,
    env: { ...process.env, ...extra },
  }).trim();
}
function run(...args) {
  return docker(["exec", id, ...args]);
}
function sql(db, input) {
  return docker(
    [
      "exec",
      "-i",
      id,
      "psql",
      "-X",
      "-qAt",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
      "-d",
      db,
      "-f",
      "-",
    ],
    input + "\n",
  );
}
const roles = `
CREATE ROLE aegis_admin NOLOGIN;
CREATE ROLE aegis_migrator NOLOGIN;
CREATE ROLE aegis_app NOLOGIN;`;
const setup = `
CREATE SCHEMA aegis AUTHORIZATION aegis_migrator;
REVOKE ALL ON SCHEMA aegis FROM PUBLIC;
GRANT USAGE ON SCHEMA aegis TO aegis_app;
CREATE SCHEMA aegis_crypto AUTHORIZATION aegis_admin;
REVOKE ALL ON SCHEMA aegis_crypto FROM PUBLIC;
CREATE EXTENSION pgcrypto WITH SCHEMA aegis_crypto;
GRANT USAGE ON SCHEMA aegis_crypto TO aegis_migrator;`;
const password = randomBytes(24).toString("hex");
const login = `SELECT uid,sid INTO u,s FROM aegis.login_user('a@example.invalid','${password}');
 IF u IS NULL OR s IS NULL THEN RAISE EXCEPTION 'Login failed'; END IF;`;
const seed = `
SET ROLE aegis_app;
SELECT aegis.register_user('Drill A','a@example.invalid','${password}');
SELECT aegis.register_user('Drill B','b@example.invalid','${password}');
RESET ROLE;
SET ROLE aegis_migrator;
UPDATE aegis.wallets SET balance_paise=10000
 WHERE user_id=(SELECT id FROM aegis.users WHERE email='a@example.invalid');
RESET ROLE;
SET ROLE aegis_app;
DO $test$
DECLARE u uuid; s uuid;
BEGIN
 ${login}
 IF aegis.send_funds(u,s,'b@example.invalid',2500,'11111111-1111-4111-8111-111111111111')
 IS DISTINCT FROM 'sent' THEN RAISE EXCEPTION 'Transfer failed'; END IF;
END $test$;
RESET ROLE;`;
const verify = `
DO $test$
BEGIN
 IF (SELECT count(*) FROM pg_tables WHERE schemaname='aegis' AND rowsecurity) <> 6
 OR (SELECT count(*) FROM aegis.transactions) <> 1
 OR (SELECT count(*) FROM aegis.ledger_entries) <> 2
 OR (SELECT sum(delta_paise) FROM aegis.ledger_entries) <> 0
 OR (SELECT count(*) FROM aegis.notifications) <> 1
 OR (SELECT count(*) FROM aegis.audit_logs) < 2
 OR (SELECT array_agg(balance_paise ORDER BY balance_paise) FROM aegis.wallets)
 IS DISTINCT FROM ARRAY[2500,7500]::bigint[]
 OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='aegis.transactions'::regclass
 AND tgname='reject_frozen' AND tgenabled='O')
 THEN RAISE EXCEPTION 'Ledger, trigger or RLS verification failed'; END IF;
END $test$;
SET ROLE aegis_app;
DO $test$
DECLARE u uuid; s uuid;
BEGIN
 IF EXISTS(SELECT 1 FROM aegis.wallets)
 OR has_column_privilege(current_user,'aegis.users','password_hash','SELECT')
 OR has_table_privilege(current_user,'aegis.wallets','UPDATE')
 THEN RAISE EXCEPTION 'Access control failed'; END IF;
 ${login}
 PERFORM set_config('aegis.user_id',u::text,true);
 IF (SELECT count(*) FROM aegis.wallets) <> 1
 OR (SELECT balance_paise FROM aegis.wallets WHERE user_id=u) IS DISTINCT FROM 7500
 OR aegis.send_funds(u,s,'b@example.invalid',2500,'11111111-1111-4111-8111-111111111111')
 IS DISTINCT FROM 'replayed' THEN RAISE EXCEPTION 'Visibility or replay failed'; END IF;
END $test$;
RESET ROLE;
DO $test$
BEGIN
 IF (SELECT count(*) FROM aegis.transactions) <> 1
 OR (SELECT count(*) FROM aegis.ledger_entries) <> 2
 OR (SELECT sum(balance_paise) FROM aegis.wallets) <> 10000
 THEN RAISE EXCEPTION 'Replay changed ledger'; END IF;
END $test$;`;
function rows(db) {
  return sql(
    db,
    tables
      .map(
        (t) =>
          `SELECT '${t}',jsonb_agg(to_jsonb(r) ORDER BY to_jsonb(r)) FROM aegis.${t} r;`,
      )
      .join("\n"),
  );
}
function drill() {
  const files = migrations.map((f) =>
    fs.readFileSync(path.join(__dirname, "..", "database", f), "utf8"),
  );
  console.log("Temporary container", name);
  const cid = docker(
    [
      "create",
      "--pull=never",
      "--name",
      name,
      "--network",
      "none",
      "--tmpfs",
      "/var/lib/postgresql/data:rw,size=512m",
      "-e",
      "POSTGRES_PASSWORD",
      image,
    ],
    undefined,
    { POSTGRES_PASSWORD: randomBytes(32).toString("hex") },
  );
  assert.match(cid, /^[a-f0-9]{64}$/);
  id = cid;
  docker(["start", id]);
  const deadline = Date.now() + 60000;
  for (;;) {
    try {
      run("pg_isready", "-h", "127.0.0.1", "-U", "postgres");
      break;
    } catch (e) {
      if (Date.now() > deadline) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
  }
  sql(
    "postgres",
    roles + "\nCREATE DATABASE dr_source;\nCREATE DATABASE dr_recovered;",
  );
  sql(source, setup);
  files.forEach((body, i) => {
    console.log("Applying", migrations[i]);
    sql(source, "BEGIN; SET LOCAL ROLE aegis_migrator;\n" + body + "\nCOMMIT;");
  });
  sql(source, seed);
  const original = rows(source);
  console.log("PASS: Registration, login and transfer of 2500 paise");
  const start = Date.now();
  run("pg_dump", "-U", "postgres", "-Fc", "-f", archive, source);
  const dumped = Date.now();
  const bytes = Number(run("stat", "-c", "%s", archive));
  assert(
    bytes > 0 &&
      run("pg_restore", "--list", archive).includes("TABLE DATA aegis"),
  );
  console.log("Backup bytes", bytes, "dump ms", dumped - start);
  const begin = Date.now();
  run(
    "pg_restore",
    "-U",
    "postgres",
    "--exit-on-error",
    "--single-transaction",
    "-d",
    target,
    archive,
  );
  console.log("Restore ms", Date.now() - begin);
  assert(rows(target) === original, "Restored data differs from source");
  console.log("PASS: All six tables match");
  sql(target, verify);
  console.log(
    "PASS: Ledger, trigger presence, RLS, login and duplicate transfer checks",
  );
}
try {
  try {
    drill();
  } finally {
    if (id) {
      docker(["rm", "-f", "-v", id]);
      console.log("PASS: Temporary container removed");
    }
  }
  console.log("SUCCESS: Local PostgreSQL recovery drill passed");
} catch (e) {
  console.error(
    "FAILED:",
    String(e.stderr || e.message)
      .replaceAll(password, "[redacted]")
      .slice(0, 1200),
  );
  process.exitCode = 1;
}
