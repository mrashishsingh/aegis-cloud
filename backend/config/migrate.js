const { Client } = require("pg");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const assert = require("node:assert/strict");

function connectAs(role) {
  const password = readFileSync(join(__dirname, "..", ".env." + role), "utf8").trim();
  return new Client({host:"127.0.0.1", port:5432, database:"aegis_cloud",
    user:"aegis_" + role, password, connectionTimeoutMillis:5000});
}

async function main() {
  const db = connectAs("migrator");
  const app = connectAs("app");
  const sql = readFileSync(join(__dirname, "../../database/001_wallet.sql"), "utf8");
  try {
    await db.connect();
    await app.connect();
    await db.query("BEGIN");
    await db.query("SET LOCAL lock_timeout='5s'");
    const marker = "aegis:001_wallet";
    const {rows:[state]} = await db.query(
      "SELECT to_regclass('aegis.users') AS existing, obj_description(to_regclass('aegis.users'),'pg_class') AS marker"
    );
    if (!state.existing) {
      await db.query(sql);
      await db.query("COMMENT ON TABLE aegis.users IS 'aegis:001_wallet'");
    } else if (state.marker !== marker) {
      throw new Error("Existing users table detected. No changes made.");
    }
    const {rows} = await db.query(
      "SELECT relname, relrowsecurity, pg_get_userbyid(relowner) AS owner FROM pg_class WHERE relnamespace='aegis'::regnamespace AND relkind='r' ORDER BY relname"
    );
    assert.deepEqual(rows.map(r=>r.relname),["audit_logs","ledger_entries","notifications","transactions","users","wallets"]);
    assert(rows.every(r=>r.relrowsecurity && r.owner==="aegis_migrator"), "Check table ownership and RLS");
    await db.query("COMMIT");
    console.log(state.existing ? "Migration already applied" : "Migration applied");
    console.table(rows);
    const {rows:[checks]} = await app.query(`
      SELECT current_user AS role,
        (SELECT count(*)::int FROM aegis.wallets) AS visible_wallets,
        has_column_privilege('aegis.users','password_hash','SELECT') AS can_read_hash,
        has_table_privilege('aegis.audit_logs','SELECT') AS can_read_logs,
        has_column_privilege('aegis.wallets','balance_paise','UPDATE') AS can_change_balance
    `);
    console.table([checks]);
    assert.deepEqual(checks, {role:"aegis_app",visible_wallets:0,can_read_hash:false,can_read_logs:false,can_change_balance:false});
    console.log("App permission checks passed");
  } finally {
    // Closing the connection rolls back an uncommitted migration.
    await Promise.allSettled([db.end(), app.end()]);
  }
}
main().catch(error => {
  console.error("Setup error:",error.message);
  process.exitCode=1;
});
