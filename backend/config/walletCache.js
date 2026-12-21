const { pool } = require("./db");
const { redis } = require("./redis");

// A fresh authenticated database snapshot supplies the balance and ledger count.
// The append-only ledger gains one row per participant on each new transfer.
async function walletView(uid, sid) {
  const db = await pool.connect();
  let result, key;
  try {
    await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    await db.query("SELECT set_config('aegis.user_id',$1,true)", [uid]);
    const {
      rows: [w],
    } = await db.query(
      `
 SELECT w.id,w.balance_paise::text AS balance,
 (SELECT count(*) FROM aegis.ledger_entries l WHERE l.wallet_id=w.id) AS version
 FROM aegis.wallets w WHERE w.user_id=$1 AND aegis.session_valid($1,$2)`,
      [uid, sid],
    );
    if (!w) {
      await db.query("ROLLBACK");
      return null;
    }
    key = "aegis:history:v1:" + w.id + ":" + w.version;
    let items;
    if (redis.isReady) {
      try {
        const value = await redis.get(key);
        if (value) items = JSON.parse(value);
      } catch {
        /* PostgreSQL remains available on a cache miss. */
      }
    }
    const hit = Array.isArray(items);
    if (!hit) {
      const {
        rows: [row],
      } = await db.query(
        "SELECT aegis.wallet_summary($1,$2)->'items' AS items",
        [uid, sid],
      );
      items = row.items;
    }
    result = { balance: w.balance, items, owner: uid, hit };
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
  if (!result.hit && redis.isReady && result.items.length <= 250) {
    await redis
      .set(key, JSON.stringify(result.items), { EX: 30 })
      .catch(() => {});
  }
  return result;
}
module.exports = walletView;
