"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  isDeepStrictEqual,
} = require("node:util");

const {
  validateExecutionContext,
  verifyIdentity,
} = require("./aws-task-register.cjs");

const {
  createAwsDeploymentAdapters,
} = require("./aws-service-update.cjs");

const {
  readService,
} = require("./aws-ecs-reader.cjs");

const {
  verifyRevision,
} = require("./aws-revision-verifier.cjs");

const {
  validateLiveService,
} = require("./deployment-guard.cjs");

const {
  runDeployment,
} = require("./deployment-controller.cjs");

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

const manifestPath = path.resolve(
  __dirname,
  "../releases/staging.json",
);

function validateDomain(domain, task) {
  assert.equal(
    typeof domain,
    "string",
    "Staging domain unavailable",
  );

  assert.match(
    domain,
    /^[a-z0-9]+\.cloudfront\.net$/,
    "Invalid staging domain",
  );

  const backend = task.containerDefinitions.filter(
    container => container.name === "backend",
  );

  assert.equal(
    backend.length,
    1,
    "Unexpected backend container count",
  );

  const origins = (backend[0].environment || []).filter(
    item => item.name === "AEGIS_ORIGIN",
  );

  assert.equal(
    origins.length,
    1,
    "Application origin unavailable",
  );

  assert.ok(
    origins[0].value === "https://" + domain,
    "Staging domain differs from application origin",
  );

  return true;
}

async function main() {
  const args = process.argv.slice(2);

  assert.equal(
    args.length,
    1,
    "Exactly one release selection required",
  );

  const release = args[0];

  assert.ok(
    ["baseline", "candidate"].includes(release),
    "Invalid release selection",
  );

  validateExecutionContext();
  verifyIdentity();

  console.log("AEGIS CLOUD STAGING DEPLOYMENT");
  console.log("--------------------------------");
  console.log("Selected release:", release);
  console.log("PASS: Deployment identity verified");

  const service = await readService();

  const source = validateLiveService(service);

  const previousArn = source.previousTaskDefinition;

  const deploymentId = service.deployments[0].id;

  assert.ok(
    typeof deploymentId === "string" &&
      deploymentId.trim().length > 0,
    "Original deployment ID unavailable",
  );

  const previous = getTaskDefinition(previousArn);

  validateTaskTags(previous.tags);
  validateImages(previous);

  const domain = process.env.AEGIS_STAGING_DOMAIN;

  validateDomain(domain, previous);

  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, "utf8"),
  );

  assert.equal(manifest.environment, "staging");
  assert.equal(manifest.region, "ap-south-1");

  const currentRelease = identifyCurrentRelease(
    previous,
    manifest,
  );

  console.log("Current release:", currentRelease);
  console.log("Current revision:", previous.revision);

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

  const prepared = prepareRevision(
    previous,
    manifest.releases[release].images,
  );

  const definition = prepared.definition;

  validateTaskTags(definition.tags);
  validateImages(definition);
  validateDomain(domain, definition);
  validatePayload(definition);

  assert.equal(
    identifyCurrentRelease(definition, manifest),
    release,
    "Prepared release mismatch",
  );

  const adapters = createAwsDeploymentAdapters({
    release,
    previousArn,
    deploymentId,
  });

  const expectedDefinition =
    structuredClone(definition);

  const result = await runDeployment({
    previous,
    definition,
    domain,
    readService,
    verifyRevision,

    register: adapters.register,
    updateService: adapters.updateService,

    request: globalThis.fetch,

    verifyRelease: async input => {
      assert.ok(
        isDeepStrictEqual(
          input.definition,
          expectedDefinition,
        ),
        "Deployment definition changed",
      );

      assert.equal(
        input.previous.taskDefinitionArn,
        previousArn,
        "Unexpected source revision",
      );

      validateDomain(input.domain, input.previous);

      assert.ok(
        isDeepStrictEqual(
          manifest,
          JSON.parse(
            fs.readFileSync(manifestPath, "utf8"),
          ),
        ),
        "Release manifest changed",
      );

      assert.equal(
        identifyCurrentRelease(
          input.definition,
          manifest,
        ),
        release,
        "Requested release mismatch",
      );

      return true;
    },
  });

  assert.ok(
    ["SUCCESS", "NO_CHANGE"].includes(result.state),
    "Unexpected deployment result",
  );

  console.log("\nDEPLOYMENT RESULT");
  console.log("--------------------------------");
  console.log("State:", result.state);
  console.log("Release:", release);
  console.log(
    "Revision:",
    result.taskDefinition.split(":").at(-1),
  );

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      [
        "deployment_state=" + result.state,
        "release=" + release,
        "revision=" +
          result.taskDefinition.split(":").at(-1),
      ].join("\n") + "\n",
    );
  }
}

module.exports = {
  validateDomain,
};

if (require.main === module) {
  main().catch(error => {
    if (error.code === "ROLLBACK_VERIFIED") {
      console.error(
        "DEPLOYMENT FAILED: Previous revision restored",
      );
    } else if (error.code === "ERR_ASSERTION") {
      console.error(
        "DEPLOYMENT BLOCKED:",
        error.message.split("\n")[0],
      );
    } else {
      console.error(
        "DEPLOYMENT FAILED: Inspect deployment state",
      );
    }

    process.exitCode = 1;
  });
}
