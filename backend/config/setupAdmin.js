const { Client } = require("pg");
const fs = require("node:fs"),
  path = require("node:path");
const { randomBytes } = require("node:crypto");
const read = (name) => fs.readFileSync(path.join(__dirname, name), "utf8");
async function setup() {
  const db = new Client({
    host: "127.0.0.1",
    port: 5432,
    user: "aegis_migrator",
    database: "aegis_cloud",
    password: read("../.env.migrator").trim(),
  });
  await db.connect();
  try {
    await db.query("BEGIN");
    await db.query("SET LOCAL lock_timeout='5s'");
    await db.query(read("../../database/004_admin.sql"));
    const {
      rows: [admin],
    } = await db.query("SELECT email FROM aegis.users WHERE is_admin LIMIT 1");
    if (admin) {
      await db.query("COMMIT");
      console.log("Admin already configured:", admin.email);
      return;
    }
    const email = "admin-" + randomBytes(5).toString("hex") + "@example.test";
    const password = randomBytes(20).toString("base64url");
    const {
      rows: [{ id }],
    } = await db.query(
      "SELECT aegis.register_user('Local Administrator',$1,$2) AS id",
      [email, password],
    );
    if (!id) throw Error("Email conflict. Retry setup.");
    await db.query("UPDATE aegis.users SET is_admin=true WHERE id=$1", [id]);
    await db.query(
      "INSERT INTO aegis.audit_logs(user_id,event_type) VALUES($1,'admin_created')",
      [id],
    );
    await db.query("COMMIT");
    console.log("Local admin created. Save privately. Password shown once.");
    console.log("Email:", email);
    console.log("Password:", password);
  } finally {
    await db.end();
  }
}
setup().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
