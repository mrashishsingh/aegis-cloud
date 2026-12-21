// Run from the repository root. Scan the Git index without mounting the working tree.
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { execFileSync } = require("node:child_process");
const git = (...args) =>
  execFileSync("git", args, { maxBuffer: 64 * 1024 * 1024 });
function check() {
  if (git("rev-parse", "--show-prefix").toString().trim())
    throw Error("Run from the project root.");
  const entries = git("ls-files", "--stage", "-z")
    .toString()
    .split("\0")
    .filter(Boolean);
  if (!entries.length) throw Error("No indexed files. Stage your files first.");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "aegis-index-"));
  try {
    for (const entry of entries) {
      const parts = /^100(?:644|755) ([a-f0-9]+) 0\t(.+)$/u.exec(entry);
      if (!parts)
        throw Error(
          "Unsupported index entry. Check conflicts, links or submodules.",
        );
      const [, hash, name] = parts;
      const dest = path.resolve(tmp, name);
      if (
        !dest.startsWith(tmp + path.sep) ||
        /(^|\/)(\.env(?!\.example$)(?:\..*)?|\.aws|\.terraform|node_modules|secrets|credentials\.json)(\/|$)|\.(pem|key|pfx|p12|tfvars|tfstate)(\..*)?$/i.test(
          name,
        )
      )
        throw Error("Review indexed path: " + name);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, git("cat-file", "blob", hash), { flag: "wx" });
    }
    console.log(
      "Checking " +
        entries.length +
        " indexed files. No working directory mount.",
    );
    execFileSync(
      "docker",
      [
        "run",
        "--rm",
        "--network",
        "none",
        "--mount",
        "type=bind,source=" + tmp + ",target=/scan,readonly",
        "ghcr.io/gitleaks/gitleaks:v8.24.3",
        "dir",
        "--redact",
        "--no-banner",
        "/scan",
      ],
      { stdio: "inherit" },
    );
    console.log("PASS: Gitleaks found no matches in the Git index.");
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
try {
  check();
} catch (e) {
  console.error("Check failed.", e.message);
  process.exitCode = 1;
}
