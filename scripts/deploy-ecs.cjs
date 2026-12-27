"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");

const region = "ap-south-1";
const account = "532132110410";
const cluster = "aegis-staging-cluster";
const service = "aegis-staging-wallet-service";
const family = "aegis-staging-wallet";

const manifestPath = path.resolve(
  __dirname,
  "../releases/staging.json",
);

function check(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function ecs(...args) {
  const result = execFileSync(
    "aws",
    [
      "ecs",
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
      windowsHide: true,
    },
  );

  return JSON.parse(result);
}

function verifyRelease(release) {
  const env = { ...process.env };

  delete env.GITHUB_OUTPUT;

  execFileSync(
    process.execPath,
    [
      path.join(__dirname, "verify-release.cjs"),
      release,
    ],
    {
      env,
      stdio: "inherit",
      windowsHide: true,
    },
  );
}

function getCurrentService() {
  const result = ecs(
    "describe-services",
    "--cluster",
    cluster,
    "--services",
    service,
  );

  check(
    result.failures.length === 0 &&
      result.services.length === 1,
    "Unable to retrieve staging service",
  );

  const current = result.services[0];

  check(
    current.status === "ACTIVE",
    "ECS service is inactive",
  );

  check(
    current.serviceName === service,
    "Unexpected ECS service",
  );

  check(
    current.desiredCount === 0 &&
      current.runningCount === 0 &&
      current.pendingCount === 0,
    "Offline verification requires zero ECS tasks",
  );

  return current;
}

function getTaskDefinition(arn) {
  const result = ecs(
    "describe-task-definition",
    "--task-definition",
    arn,
    "--include", "TAGS",
  );

  const task = result.taskDefinition;

  check(
    task.taskDefinitionArn === arn,
    "Task definition ARN mismatch",
  );

  check(
    task.family === family &&
      task.status === "ACTIVE",
    "Unexpected task definition",
  );

  check(
    task.networkMode === "awsvpc" &&
      task.requiresCompatibilities.includes("FARGATE"),
    "Unexpected runtime configuration",
  );

  check(
    task.cpu === "256" &&
      task.memory === "512",
    "Unexpected CPU or memory configuration",
  );

  check(
    task.executionRoleArn ===
      `arn:aws:iam::${account}:role/aegis-staging-ecs-execution-role`,
    "Unexpected execution role",
  );

  check(
    task.taskRoleArn ===
      `arn:aws:iam::${account}:role/aegis-staging-ecs-task-role`,
    "Unexpected application task role",
  );

  check(Array.isArray(result.tags), "Task tags unavailable");

  const tags = result.tags.filter(
    t => !/^aws:/i.test(t.key)
  );

  return tags.length ? { ...task, tags } : task;
}

function identifyCurrentRelease(task, manifest) {
  const registry =
    account + ".dkr.ecr." + region + ".amazonaws.com";

  const containers = task.containerDefinitions;

  check(
    Array.isArray(containers) &&
      containers.length === 3 &&
      containers.map(c => c.name).sort().join(",") ===
        "backend,frontend,redis",
    "Unexpected container configuration",
  );

  const matches = [];

  for (const name of ["baseline", "candidate"]) {
    const release = manifest.releases[name];

    check(
      release && release.images,
      "Approved release unavailable",
    );

    const matched = ["frontend", "backend"].every(
      serviceName => {
        const container = containers.find(
          c => c.name === serviceName,
        );

        const digest = release.images[serviceName];

        check(
          typeof digest === "string" &&
            /^sha256:[a-f0-9]{64}$/.test(digest),
          "Invalid approved image digest",
        );

        const expected =
          registry +
          "/aegis-staging-" +
          serviceName +
          "@" +
          digest;

        return container.image === expected;
      },
    );

    if (matched) {
      matches.push(name);
    }
  }

  check(
    matches.length === 1,
    "Current images are unknown, mixed or ambiguous",
  );

  return matches[0];
}

function prepareRevision(task, images) {
  const fields = ecs(
    "register-task-definition",
    "--generate-cli-skeleton",
    "input",
  );

  const definition = {};

  for (const key of Object.keys(fields)) {
    if (Object.hasOwn(task, key)) {
      definition[key] = structuredClone(task[key]);
    }
  }

  const containers = definition.containerDefinitions;

  check(
    containers
      .map((container) => container.name)
      .sort()
      .join(",") === "backend,frontend,redis",
    "Unexpected container set",
  );

  check(
    containers.every(
      (container) =>
        container.essential &&
        container.readonlyRootFilesystem &&
        container.healthCheck,
    ),
    "Container safeguards differ from baseline",
  );

  const registry =
    `${account}.dkr.ecr.${region}.amazonaws.com`;

  const changes = [];

  for (const name of ["frontend", "backend"]) {
    const container = containers.find(
      (item) => item.name === name,
    );

    const prefix =
      `${registry}/aegis-staging-${name}@`;

    check(
      container.image.startsWith(prefix),
      `Unexpected ${name} repository`,
    );

    check(
      /^sha256:[a-f0-9]{64}$/.test(images[name]),
      `Invalid ${name} digest`,
    );

    const nextImage = prefix + images[name];

    if (container.image !== nextImage) {
      changes.push(name);
    }

    container.image = nextImage;
  }

  const restored = structuredClone(containers);

  restored.forEach((container, index) => {
    if (container.name !== "redis") {
      container.image =
        task.containerDefinitions[index].image;
    }
  });

  check(
    isDeepStrictEqual(
      restored,
      task.containerDefinitions,
    ),
    "Unexpected container configuration change",
  );

  return { definition, changes };
}

function validateTaskTags(tags) {
  const expected = {
    Project: "Aegis-Cloud",
    Environment: "staging",
    ManagedBy: "OpenTofu",
  };

  check(
    Array.isArray(tags) &&
      tags.length === Object.keys(expected).length,
    "Unexpected task definition tag count",
  );

  const seen = new Set();

  for (const tag of tags) {
    check(
      tag &&
        typeof tag.key === "string" &&
        Object.hasOwn(expected, tag.key),
      "Unexpected task definition tag",
    );

    check(
      !seen.has(tag.key),
      "Duplicate task definition tag",
    );

    check(
      tag.value === expected[tag.key],
      "Task definition tag value mismatch",
    );

    seen.add(tag.key);
  }

  console.log("PASS: Task definition tags verified");
}

function validatePayload(definition) {
  validateTaskTags(definition.tags);
  const image = "bridgecrew/checkov@sha256:acd111fb24e3d81856817aa2fbd113f39f0d40fcc895fb7670e5421731a053bc";

  const python = `
import sys
import json
import botocore

from botocore.session import get_session
from botocore.validate import validate_parameters
from botocore.exceptions import ParamValidationError

shape = (
    get_session()
    .get_service_model("ecs")
    .operation_model("RegisterTaskDefinition")
    .input_shape
)

payload = json.load(sys.stdin)

try:
    validate_parameters(payload, shape)
except ParamValidationError as err:
    for line in str(err).splitlines()[1:]:
        print(
            line.split(", value:")[0].split(", type:")[0][:150],
            file=sys.stderr
        )
    sys.exit(1)

try:
    validate_parameters(
        dict(payload, __invalid_field=True),
        shape
    )
except ParamValidationError:
    print(
        "PASS: Botocore",
        botocore.__version__,
        "accepted input and rejected invalid control"
    )
else:
    sys.exit("Validator failed negative control")
`;

  const result = require("node:child_process").spawnSync(
    "docker",
    [
      "run",
      "--rm",
      "-i",
      "--network",
      "none",
      "--pull=never",
      "--entrypoint",
      "python",
      image,
      "-c",
      python,
    ],
    {
      input: JSON.stringify(definition),
      timeout: 60000,
      stdio: ["pipe", "inherit", "inherit"],
    },
  );

  if (result.error) {
    throw result.error;
  }

  check(
    result.status === 0,
    "Offline payload check failed",
  );

  console.log(
    "User-managed tags retained:",
    definition.tags?.length ?? 0,
  );
}

function simulateRegistration(
  task,
  definition,
  changes,
  manifest,
  release,
) {
  const {
    registerRevision,
    validateImages,
  } = require("./task-registration.cjs");

  validateImages(task);
  validateImages(definition);

  check(
    identifyCurrentRelease(definition, manifest) === release,
    "Prepared images differ from requested release",
  );

  validateTaskTags(definition.tags);

  for (const field of [
    "family",
    "cpu",
    "memory",
    "networkMode",
    "executionRoleArn",
    "taskRoleArn",
  ]) {
    check(
      definition[field] === task[field],
      "Unexpected configuration change: " + field,
    );
  }

  let registrationCalls = 0;

  const result = registerRevision({
    previous: task,
    definition,

    register(input) {
      registrationCalls++;

      const simulatedRevision = task.revision + 1;

      const simulatedArn =
        task.taskDefinitionArn.replace(
          /:[0-9]+$/,
          ":" + simulatedRevision,
        );

      return {
        taskDefinition: {
          ...input,
          taskDefinitionArn: simulatedArn,
          revision: simulatedRevision,
          status: "ACTIVE",
        },
        tags: structuredClone(input.tags),
      };
    },
  });

  check(
    result.previousTaskDefinition === task.taskDefinitionArn,
    "Rollback reference mismatch",
  );

  if (changes.length === 0) {
    check(
      result.action === "NO_CHANGE" &&
        registrationCalls === 0,
      "Unexpected registration for unchanged release",
    );
  } else {
    check(
      result.action === "REGISTERED" &&
        registrationCalls === 1,
      "Registration simulation failed",
    );
  }

  console.log("\nRegistration simulation");
  console.log("--------------------------------");
  console.log("Mode: SIMULATION ONLY");
  console.log("Previous revision:", task.revision);
  console.log("Simulated action:", result.action);
  console.log("Simulated revision:", result.revision);
  console.log("Simulated registration calls:", registrationCalls);
  console.log("PASS: Approved Redis digest verified");
  console.log("PASS: Requested release verified");
  console.log("PASS: Previous revision captured");
  console.log("PASS: Rollback reference verified");
  console.log("PASS: Registration simulation completed");

  return result;
}

function verifyOfflineUpdateProtection(
  current,
  registration,
) {
  const assert = require("node:assert/strict");

  const {
    prepareServiceUpdate,
  } = require("./service-update.cjs");

  check(
    current.desiredCount === 0 &&
      current.runningCount === 0 &&
      current.pendingCount === 0,
    "Expected staging to remain offline",
  );

  check(
    registration.previousTaskDefinition ===
      current.taskDefinition,
    "Previous revision reference mismatch",
  );

  assert.throws(
    () => prepareServiceUpdate({
      current,
      registration,
    }),
    /Staging must have one desired task/,
  );

  console.log("\nService update protection");
  console.log("--------------------------------");
  console.log("PASS: Service update module integrated");
  console.log("PASS: Previous revision reference verified");
  console.log("PASS: Offline service update rejected");
  console.log("PASS: No live update request produced");
}

function main() {
  const [mode, release] = process.argv.slice(2);

  check(
    process.argv.length === 4 &&
      mode === "--dry-run",
    "Only dry-run mode is currently enabled",
  );

  check(
    ["baseline", "candidate"].includes(release),
    "Invalid release selection",
  );

  console.log("\nAEGIS CLOUD DEPLOYMENT DRY RUN");
  console.log("--------------------------------");

  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, "utf8"),
  );

  verifyRelease(release);

  check(
    isDeepStrictEqual(
      manifest,
      JSON.parse(fs.readFileSync(manifestPath, "utf8")),
    ),
    "Release manifest changed during verification",
  );

  const current = getCurrentService();

  console.log("PASS: ECS service verified");
  console.log("PASS: Staging is offline");

  const task = getTaskDefinition(
    current.taskDefinition,
  );

  console.log("PASS: Task definition verified");
  console.log("PASS: IAM roles verified");

  const currentRelease = identifyCurrentRelease(
    task,
    manifest,
  );

  console.log("PASS: Current release verified");
  console.log("Current release:", currentRelease);
  console.log("Requested release:", release);

  if (currentRelease === release) {
    console.log("Deployment action: NO CHANGE");
  } else {
    console.log("Deployment action: RELEASE CHANGE");
  }

  const { definition, changes } = prepareRevision(
    task,
    manifest.releases[release].images,
  );

  console.log("\nDeployment preview");
  console.log("--------------------------------");
  console.log("Release:", release);
  validatePayload(definition);

  const registration = simulateRegistration(
    task,
    definition,
    changes,
    manifest,
    release,
  );

  console.log("Current revision:", task.revision);
  console.log("CPU:", task.cpu);
  console.log("Memory:", task.memory);
  console.log("Image changes:", changes.length);
  console.log(
    "Containers to update:",
    changes.join(", ") || "none",
  );

  verifyOfflineUpdateProtection(
    current,
    registration,
  );

  console.log("\nSafety verification");
  console.log("--------------------------------");
  console.log("PASS: Redis configuration preserved");
  console.log("PASS: Container health checks preserved");
  console.log("PASS: Secret references preserved");
  console.log("PASS: Container dependencies preserved");
  console.log("PASS: No task registration performed");
  console.log("PASS: No ECS service update performed");

  console.log("\nSUCCESS: Deployment dry run completed");
}


module.exports = {
  getTaskDefinition,
  identifyCurrentRelease,
  validateTaskTags,
  validatePayload,
  prepareRevision,
  verifyRelease,
};

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("FAILED:", error.message);
    process.exitCode = 1;
  }
}
