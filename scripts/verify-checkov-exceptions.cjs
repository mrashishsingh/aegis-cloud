"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");

const report = process.argv[2];

assert(report, "Checkov JSON report required");

const expiry = Date.parse("2027-01-28T00:00:00Z");

const staging =
  "infrastructure/environments/staging/database.tf";

const database =
  "infrastructure/modules/database/main.tf";

const logging =
  "infrastructure/modules/database/logging.tf";

const cluster =
  "module.database.aws_rds_cluster.main";

const instance =
  "module.database.aws_rds_cluster_instance.main";

const logs =
  "module.database.aws_cloudwatch_log_group.postgresql";

const approved = new Map([
  ["CKV_AWS_96", [cluster, database]],
  ["CKV_AWS_327", [cluster, database]],
  ["CKV_AWS_158", [logs, logging]],
  ["CKV_AWS_338", [logs, logging]],
  ["CKV_AWS_353", [instance, database]],
  ["CKV2_AWS_8", [cluster, database]],
]);

function normalize(value) {
  return String(value || "")
    .replaceAll("\\", "/")
    .replace(/^\/+/, "")
    .replace(/^src\//, "");
}

const raw = fs.readFileSync(report, "utf8")
  .replace(/^\uFEFF/, "");

const parsed = JSON.parse(raw);
const reports = Array.isArray(parsed) ? parsed : [parsed];

assert(reports.length > 0, "Empty security report");

const frameworks = new Set();
const accepted = new Set();
const rejected = [];

let passed = 0;
let skipped = 0;
let failed = 0;

for (const scan of reports) {
  assert(scan.results, "Missing scan results");
  assert(scan.summary, "Missing scan summary");
  assert(Array.isArray(scan.results.failed_checks));
  assert(Array.isArray(scan.results.passed_checks));

  frameworks.add(scan.check_type);

  assert.equal(
    scan.summary.parsing_errors,
    0,
    "Checkov parsing errors detected"
  );

  assert.equal(
    scan.summary.failed,
    scan.results.failed_checks.length,
    "Inconsistent failure count"
  );

  assert.equal(
    scan.summary.passed,
    scan.results.passed_checks.length,
    "Inconsistent pass count"
  );

  assert(scan.summary.passed > 0, "Empty framework scan");

  passed += scan.summary.passed;
  skipped += scan.summary.skipped;
  failed += scan.summary.failed;

  for (const finding of scan.results.failed_checks) {
    const id = finding.check_id;
    const rule = approved.get(id);
    const resource = finding.resource;
    const file = normalize(finding.file_path);
    const directCaller = finding.caller_file_path;
    let caller = normalize(directCaller);

    // AEGIS-SEC-006: graph check staging attribution.
    // Require staging breadcrumbs and related caller evidence.
    if (
      id === "CKV2_AWS_8" &&
      resource === cluster &&
      file === database
    ) {
      const groups = Object.values(
        finding.breadcrumbs || {}
      );

      const modules = groups
        .filter(Array.isArray)
        .flat()
        .filter(entry =>
          entry && entry.type === "module"
        );

      const validBreadcrumbs =
        modules.length > 0 &&
        modules.every(entry =>
          entry.name === "database" &&
          typeof entry.path === "string" &&
          normalize(entry.path) === staging
        );

      const related = [
        ...scan.results.passed_checks,
        ...scan.results.failed_checks,
        ...(scan.results.skipped_checks || [])
      ].filter(entry =>
        entry.resource === cluster &&
        normalize(entry.file_path) === database &&
        entry.caller_file_path
      );

      const validRelatedCallers =
        related.length > 0 &&
        related.every(entry =>
          normalize(entry.caller_file_path) === staging
        );

      if (
        !validBreadcrumbs ||
        !validRelatedCallers ||
        (directCaller != null && caller !== staging)
      ) {
        caller = "";
      } else {
        caller = staging;
      }
    }

    const allowed =
      scan.check_type === "terraform" &&
      rule &&
      resource === rule[0] &&
      file === rule[1] &&
      caller === staging &&
      !accepted.has(id) &&
      Date.now() < expiry;

    if (allowed) {
      accepted.add(id);
      console.log("ACCEPTED:", id, resource);
    } else {
      rejected.push({
        id,
        resource,
        file,
        caller
      });
    }
  }
}

assert(frameworks.has("terraform"), "Terraform scan missing");
assert(frameworks.has("dockerfile"), "Dockerfile scan missing");

console.log("\nSECURITY POLICY SUMMARY");
console.log("Passed:", passed);
console.log("Raw failures:", failed);
console.log("Existing skipped:", skipped);
console.log("Approved staging exceptions:", accepted.size);
console.log("Unapproved failures:", rejected.length);
console.log("Expiry: 2027-01-28 UTC");

if (rejected.length > 0) {
  console.error(JSON.stringify(rejected, null, 2));
  console.error("FAILED: Security findings require review");
  process.exitCode = 1;
} else {
  console.log("SUCCESS: No unapproved security failures");
}
