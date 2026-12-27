"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  getTaskDefinition,
  identifyCurrentRelease,
  validateTaskTags,
  verifyRelease,
} = require("./deploy-ecs.cjs");

const {
  validateImages,
} = require("./task-registration.cjs");

const manifestPath = path.resolve(
  __dirname,
  "../releases/staging.json",
);

const taskPattern =
  /^arn:aws:ecs:ap-south-1:532132110410:task-definition\/aegis-staging-wallet:[1-9][0-9]*$/;

async function verifyRevision(arn) {
  assert.match(
    arn,
    taskPattern,
    "Unexpected task definition ARN",
  );

  const manifest = JSON.parse(
    fs.readFileSync(manifestPath, "utf8"),
  );

  assert.equal(
    manifest.environment,
    "staging",
    "Unexpected release environment",
  );

  assert.equal(
    manifest.region,
    "ap-south-1",
    "Unexpected release region",
  );

  const task = getTaskDefinition(arn);

  assert.equal(
    task.taskDefinitionArn,
    arn,
    "Task definition reference mismatch",
  );

  assert.equal(
    task.status,
    "ACTIVE",
    "Task definition inactive",
  );

  validateTaskTags(task.tags);

  validateImages(task);

  const release = identifyCurrentRelease(
    task,
    manifest,
  );

  assert.ok(
    ["baseline", "candidate"].includes(release),
    "Unapproved release",
  );

  verifyRelease(release);

  assert.deepEqual(
    JSON.parse(fs.readFileSync(manifestPath, "utf8")),
    manifest,
    "Release manifest changed during verification",
  );

  console.log("PASS: Task revision active");
  console.log("PASS: Approved image configuration");
  console.log("PASS: Application images available in ECR");
  console.log("PASS: Release provenance verified");
  console.log("Verified release:", release);
  console.log("Verified revision:", task.revision);

  return true;
}

module.exports = {
  verifyRevision,
};
