"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const repository = "mrashishsingh/aegis-cloud";
const region = "ap-south-1";

function execute(program, args) {
  return execFileSync(program, args, {
    encoding: "utf8",
    timeout: 60000,
    windowsHide: true,
    stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

function verify(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function main() {
  const selected = process.argv[2];

  verify(
    ["baseline", "candidate"].includes(selected),
    "Invalid release selection",
  );

  const manifestPath = path.resolve(
    __dirname,
    "../releases/staging.json",
  );

  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, "utf8"),
  );

  verify(
    manifest.environment === "staging",
    "Unexpected environment",
  );

  verify(
    manifest.region === region,
    "Unexpected AWS region",
  );

  const release = manifest.releases[selected];

  verify(release, "Release missing");

  verify(
    /^[a-f0-9]{40}$/.test(release.commit),
    "Invalid commit SHA",
  );

  verify(
    typeof release.securityRun === "string" &&
      /^[0-9]+$/.test(release.securityRun),
    "Invalid security workflow run ID",
  );

  verify(
    Number.isSafeInteger(release.attempt) &&
      release.attempt > 0,
    "Invalid workflow attempt",
  );

  const expectedTag =
    `ci-${release.commit}-${release.securityRun}-${release.attempt}`;

  verify(
    release.tag === expectedTag,
    "Release tag mismatch",
  );

  console.log(`Selected release: ${selected}`);
  console.log(`Commit: ${release.commit}`);

  const run = JSON.parse(
    execute("gh", [
      "api",
      `repos/${repository}/actions/runs/${release.securityRun}/attempts/${release.attempt}`,
    ]),
  );

  verify(
    run.conclusion === "success" &&
      run.status === "completed" &&
      run.head_sha === release.commit &&
      run.head_branch === "main" &&
      run.event === "push" &&
      run.path === ".github/workflows/security.yml" &&
      run.run_attempt === release.attempt &&
      run.repository.full_name === repository,
    "Security workflow verification failed",
  );

  console.log("PASS: GitHub security workflow verified");

  const account = execute("aws", [
    "sts",
    "get-caller-identity",
    "--query",
    "Account",
    "--output",
    "text",
    "--region",
    region,
  ]);

  verify(
    account === "532132110410",
    "Unexpected AWS account",
  );

  console.log("PASS: AWS account verified");

  const verifiedImages = {};

  for (const service of ["frontend", "backend"]) {
    const expected = release.images[service];

    verify(
      /^sha256:[a-f0-9]{64}$/.test(expected),
      `Invalid ${service} digest`,
    );

    const repo = `aegis-staging-${service}`;

    const actual = execute("aws", [
      "ecr",
      "describe-images",
      "--repository-name",
      repo,
      "--image-ids",
      `imageTag=${expectedTag}`,
      "--region",
      region,
      "--query",
      "imageDetails[0].imageDigest",
      "--output",
      "text",
    ]);

    verify(
      actual === expected,
      `${service} image digest mismatch`,
    );

    verifiedImages[service] =
      `${account}.dkr.ecr.${region}.amazonaws.com/${repo}@${actual}`;

    console.log(`PASS: ${service} image verified`);
  }

  if (process.env.GITHUB_OUTPUT) {
    const outputs = [
      `release=${selected}`,
      `commit=${release.commit}`,
      `frontend=${verifiedImages.frontend}`,
      `backend=${verifiedImages.backend}`,
    ];

    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      outputs.join("\n") + "\n",
    );
  }

  console.log("SUCCESS: Release verification completed");
}

try {
  main();
} catch (error) {
  console.error(`FAILED: ${error.message}`);
  process.exitCode = 1;
}
