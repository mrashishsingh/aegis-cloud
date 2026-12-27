"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  execFileSync,
} = require("node:child_process");

const {
  isDeepStrictEqual,
} = require("node:util");

const {
  getTaskDefinition,
  identifyCurrentRelease,
  validateTaskTags,
  validatePayload,
  prepareRevision,
  verifyRelease,
} = require("./deploy-ecs.cjs");

const {
  validateImages,
} = require("./task-registration.cjs");

const {
  validateLiveService,
} = require("./deployment-guard.cjs");

const region = "ap-south-1";
const account = "532132110410";

const repository = "mrashishsingh/aegis-cloud";

const manifestPath = path.resolve(
  __dirname,
  "../releases/staging.json",
);

function validateExecutionContext() {
  assert.equal(
    process.env.AEGIS_DEPLOY_WRITE,
    "true",
    "Deployment writes disabled",
  );

  assert.equal(
    process.env.GITHUB_ACTIONS,
    "true",
    "GitHub Actions execution required",
  );

  assert.equal(
    process.env.GITHUB_REPOSITORY,
    repository,
    "Unexpected repository",
  );

  assert.equal(
    process.env.GITHUB_REF,
    "refs/heads/main",
    "Main branch required",
  );

  assert.equal(
    process.env.GITHUB_EVENT_NAME,
    "workflow_dispatch",
    "Manual deployment required",
  );

  assert.match(
    process.env.GITHUB_RUN_ID || "",
    /^[0-9]+$/,
    "Invalid GitHub run ID",
  );

  assert.equal(
    process.platform,
    "linux",
    "Linux deployment runner required",
  );
}

function aws(args, write = false) {
  const output = execFileSync(
    "aws",
    [
      ...args,
      "--region",
      region,
      "--output",
      "json",
      "--no-cli-pager",
    ],
    {
      encoding: "utf8",
      timeout: 60000,
      maxBuffer: 4194304,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        AWS_MAX_ATTEMPTS: write ? "1" : "3",
      },
    },
  );

  return JSON.parse(output);
}

function verifyIdentity() {
  const identity = aws([
    "sts",
    "get-caller-identity",
  ]);

  assert.equal(
    identity.Account,
    account,
    "Unexpected AWS account",
  );

  const expected =
    "arn:aws:sts::" + account +
    ":assumed-role/aegis-staging-deploy-role/" +
    "AegisDeploy-" + process.env.GITHUB_RUN_ID;

  assert.equal(
    identity.Arn,
    expected,
    "Unexpected deployment role",
  );
}

function createRegistrar({
  release,
  previousArn,
  deploymentId,
}) {
  validateExecutionContext();

  assert.ok(
    ["baseline", "candidate"].includes(release),
    "Unapproved release selection",
  );

  assert.match(
    previousArn,
    /^arn:aws:ecs:ap-south-1:532132110410:task-definition\/aegis-staging-wallet:[1-9][0-9]*$/,
    "Invalid previous task ARN",
  );

  assert.ok(
    typeof deploymentId === "string" &&
      deploymentId.trim().length > 0,
    "Original deployment ID unavailable",
  );

  let submitted = false;

  return function register(definition) {
    validateExecutionContext();

    assert.equal(
      submitted,
      false,
      "Registration already submitted",
    );

    verifyIdentity();

    const manifest = JSON.parse(
      fs.readFileSync(manifestPath, "utf8"),
    );

    assert.equal(manifest.environment, "staging");
    assert.equal(manifest.region, region);

    verifyRelease(release);

    assert.ok(
      isDeepStrictEqual(
        manifest,
        JSON.parse(
          fs.readFileSync(manifestPath, "utf8"),
        ),
      ),
      "Release manifest changed",
    );

    const previous = getTaskDefinition(previousArn);

    validateTaskTags(previous.tags);
    validateImages(previous);

    const source = identifyCurrentRelease(
      previous,
      manifest,
    );

    assert.notEqual(
      source,
      release,
      "Requested release already active",
    );

    const prepared = prepareRevision(
      previous,
      manifest.releases[release].images,
    );

    assert.ok(
      prepared.changes.length > 0,
      "No image changes detected",
    );

    assert.ok(
      isDeepStrictEqual(
        definition,
        prepared.definition,
      ),
      "Registration payload differs from approved configuration",
    );

    validateTaskTags(definition.tags);
    validateImages(definition);
    validatePayload(definition);

    const result = aws([
      "ecs",
      "describe-services",
      "--cluster",
      "aegis-staging-cluster",
      "--services",
      "aegis-staging-wallet-service",
    ]);

    assert.equal(result.failures.length, 0);
    assert.equal(result.services.length, 1);

    const current = result.services[0];

    const verified = validateLiveService(current);

    assert.equal(
      verified.previousTaskDefinition,
      previousArn,
      "Service revision changed before registration",
    );

    assert.equal(
      current.deployments[0].id,
      deploymentId,
      "Deployment ownership changed before registration",
    );

    const directory = fs.mkdtempSync(
      path.join(os.tmpdir(), "aegis-register-"),
    );

    try {
      const file = path.join(
        directory,
        "task-definition.json",
      );

      fs.writeFileSync(
        file,
        JSON.stringify(definition),
        {
          encoding: "utf8",
          mode: 0o600,
          flag: "wx",
        },
      );

      submitted = true;

      let response;

      try {
        response = aws([
          "ecs",
          "register-task-definition",
          "--cli-input-json",
          "file://" + file,
        ], true);
      } catch {
        throw Error(
          "Registration failed or outcome unknown. Inspect ECS revisions before retrying.",
        );
      }

      assert.ok(
        response.taskDefinition,
        "Registration response unavailable",
      );

      validateTaskTags(
        (response.tags || []).filter(
          tag => !/^aws:/i.test(tag.key),
        ),
      );

      return response;
    } finally {
      fs.rmSync(directory, {
        recursive: true,
        force: true,
      });
    }
  };
}

module.exports = {
  createRegistrar,
  validateExecutionContext,
  verifyIdentity,
};
