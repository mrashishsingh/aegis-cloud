const { Client } = require("pg");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const backendPath = path.join(__dirname, "..");

const adminPassword = fs
  .readFileSync(path.join(backendPath, ".env.postgres"), "utf8")
  .trim();

const client = new Client({
  host: "127.0.0.1",
  port: 5432,
  database: "aegis_cloud",
  user: "aegis_admin",
  password: adminPassword
});

function getPassword(filename) {
  const file = path.join(backendPath, filename);

  if (!fs.existsSync(file)) {
    fs.writeFileSync(
      file,
      crypto.randomBytes(32).toString("hex"),
      { flag: "wx", mode: 0o600 }
    );
  }

  const password = fs.readFileSync(file, "utf8").trim();

  if (!/^[a-f0-9]{64}$/.test(password)) {
    throw new Error(`Invalid password file: ${filename}`);
  }

  return password;
}

async function setupRoles() {
  try {
    await client.connect();

    console.log("PostgreSQL connected successfully");

    const appPassword = getPassword(".env.app");
    const migratorPassword = getPassword(".env.migrator");

    await client.query("BEGIN");

    const roles = [
      ["aegis_app", appPassword],
      ["aegis_migrator", migratorPassword]
    ];

    for (const [role, password] of roles) {
      const result = await client.query(
        "SELECT 1 FROM pg_roles WHERE rolname = $1",
        [role]
      );

      if (result.rowCount === 0) {
        await client.query(`
          CREATE ROLE ${role}
          LOGIN
          PASSWORD '${password}'
          NOSUPERUSER
          NOCREATEDB
          NOCREATEROLE
          NOBYPASSRLS
        `);

        console.log(`${role} created`);
      } else {
        console.log(`${role} already exists`);
      }
    }

    await client.query(`
      REVOKE CREATE ON SCHEMA public FROM PUBLIC;

      CREATE SCHEMA IF NOT EXISTS aegis
      AUTHORIZATION aegis_migrator;

      GRANT CONNECT ON DATABASE aegis_cloud
      TO aegis_app, aegis_migrator;

      GRANT USAGE ON SCHEMA aegis
      TO aegis_app;

      ALTER ROLE aegis_app
      IN DATABASE aegis_cloud
      SET search_path TO aegis;

      ALTER ROLE aegis_migrator
      IN DATABASE aegis_cloud
      SET search_path TO aegis;
    `);

    await client.query("COMMIT");

    console.log("Database permissions configured");
    console.log("Database role setup completed successfully");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Setup failed:", error.message);
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

setupRoles();