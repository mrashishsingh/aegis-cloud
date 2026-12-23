const { Pool } = require("pg");
const runtime = require("./runtime");

const pool = new Pool({
  host: runtime.dbHost,
  ssl: runtime.dbTLS
    ? {
        rejectUnauthorized: true,
        ...(runtime.ecs
          ? {
              ca: require("node:fs").readFileSync(
                require("node:path").join(__dirname, "rds-ca.crt"),
                "utf8"
              ),
            }
          : {}),
      }
    : false,
  port: 5432,
  database: "aegis_cloud",
  user: "aegis_app",
  password: runtime.dbPassword,
  connectionTimeoutMillis: runtime.ecs ? 60000 : 5000,
  max: 8,
});
pool.on("error", (e) => console.error("Pool error", e.code));

// Keep the verified user ID on one connection, only for this transaction.
async function profile(uid, sid) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query(
      "SELECT aegis.session_valid($1,$2) AS valid",
      [uid, sid],
    );
    if (!rows[0].valid) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query("SELECT set_config('aegis.user_id',$1,true)", [uid]);
    const result = await client.query(
      `
      SELECT u.id, u.is_admin AS "isAdmin", w.frozen, u.full_name AS "fullName", u.email, w.balance_paise AS "balancePaise"
      FROM aegis.users u JOIN aegis.wallets w ON w.user_id=u.id WHERE u.id=$1
    `,
      [uid],
    );
    await client.query("COMMIT");
    return result.rows[0];
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }
}
module.exports = { pool, profile };
