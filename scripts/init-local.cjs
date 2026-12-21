// Fresh clone only. Existing secret files are never replaced.
const { randomBytes } = require("node:crypto");
const fs = require("node:fs"),
  path = require("node:path");
const root = path.resolve(__dirname, "..");
const names = [
  ".env.postgres",
  ".env.redis.conf",
  ".env.app",
  ".env.migrator",
  ".env.jwt",
];
if (names.some((name) => fs.existsSync(path.join(root, "backend", name)))) {
  console.error(
    "Existing secrets detected. Keep them with their original volumes. No files changed.",
  );
  process.exit(1);
}
for (const name of names) {
  const secret = randomBytes(32).toString("hex");
  fs.writeFileSync(
    path.join(root, "backend", name),
    name === ".env.redis.conf" ? "requirepass " + secret + "\n" : secret,
    { flag: "wx", mode: 0o600 },
  );
}
console.log("Local secret files created. Keep them private.");
