const { Client } = require("pg");
const fs = require("node:fs"),
  path = require("node:path");
const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
const db = new Client({
  user: "aegis_migrator",
  password: read("../.env.migrator").trim(),
  host: "127.0.0.1",
  database: "aegis_cloud",
  port: 5432,
});
async function setup() {
  await db.connect();
  try {
    await db.query("BEGIN");
    await db.query(read("../../database/003_wallet.sql"));
    const email = process.argv[2]?.trim().toLowerCase();
    let message = "Wallet migration applied";
    if (email) {
      const {
        rows: [account],
      } = await db.query(
        "SELECT w.id,w.user_id FROM aegis.users a JOIN aegis.wallets w ON a.id=w.user_id WHERE a.email=$1 FOR UPDATE OF w",
        [email],
      );
      if (!account)
        throw Error(
          "No wallet for this email. Use a registered local account.",
        );
      const credit = await db.query(
        "INSERT INTO aegis.audit_logs(user_id,event_type) VALUES($1,'opening_credit_5000') ON CONFLICT DO NOTHING",
        [account.user_id],
      );
      if (credit.rowCount)
        await db.query(
          "UPDATE aegis.wallets SET balance_paise=balance_paise+500000 WHERE id=$1",
          [account.id],
        );
      message += credit.rowCount
        ? " | INR 5,000 simulated opening credit added"
        : " | Opening credit already applied";
    }
    await db.query("COMMIT");
    console.log(message);
  } finally {
    await db.end();
  }
}
setup().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
