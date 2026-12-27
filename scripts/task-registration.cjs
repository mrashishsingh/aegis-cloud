"use strict";

const assert = require("node:assert/strict");

const family = "aegis-staging-wallet";

const arnPrefix =
  "arn:aws:ecs:ap-south-1:532132110410:task-definition/" +
  family + ":";

const approvedRedis =
  "docker.io/library/redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe";

function validateImages(definition) {
  const containers = definition.containerDefinitions;

  assert.ok(
    Array.isArray(containers),
    "Container definitions unavailable",
  );

  assert.deepEqual(
    containers.map(c => c.name).sort(),
    ["backend", "frontend", "redis"],
    "Unexpected container set",
  );

  const redis = containers.find(
    c => c.name === "redis",
  );

  assert.equal(
    redis.image,
    approvedRedis,
    "Redis image differs from approved digest",
  );

  for (const name of ["frontend", "backend"]) {
    const container = containers.find(
      c => c.name === name,
    );

    const expectedPrefix =
      "532132110410.dkr.ecr.ap-south-1.amazonaws.com/" +
      "aegis-staging-" + name + "@";

    assert.ok(
      typeof container.image === "string" &&
        container.image.startsWith(expectedPrefix),
      "Unexpected application image repository",
    );

    assert.match(
      container.image.slice(expectedPrefix.length),
      /^sha256:[a-f0-9]{64}$/,
      "Application image must use a SHA256 digest",
    );
  }
}

function imageMap(definition) {
  return Object.fromEntries(
    definition.containerDefinitions.map(
      c => [c.name, c.image],
    ),
  );
}

function registerRevision({
  previous,
  definition,
  register,
}) {
  assert.equal(
    typeof register,
    "function",
    "Registration callback unavailable",
  );

  assert.equal(
    previous.family,
    family,
    "Unexpected previous task family",
  );

  assert.equal(
    previous.status,
    "ACTIVE",
    "Previous revision is inactive",
  );

  assert.ok(
    Number.isSafeInteger(previous.revision) &&
      previous.revision > 0,
    "Invalid previous revision",
  );

  assert.equal(
    previous.taskDefinitionArn,
    arnPrefix + previous.revision,
    "Unexpected previous task ARN",
  );

  assert.equal(
    definition.family,
    family,
    "Unexpected registration family",
  );

  validateImages(previous);
  validateImages(definition);

  const before = imageMap(previous);
  const requested = imageMap(definition);

  const changes = ["frontend", "backend"].filter(
    name => before[name] !== requested[name],
  );

  if (changes.length === 0) {
    return Object.freeze({
      action: "NO_CHANGE",
      previousTaskDefinition: previous.taskDefinitionArn,
      taskDefinition: previous.taskDefinitionArn,
      revision: previous.revision,
    });
  }

  const response = register(
    structuredClone(definition),
  );

  const registered = response?.taskDefinition;

  assert.ok(
    registered,
    "Registration response unavailable",
  );

  assert.equal(
    registered.family,
    family,
    "Registered task family mismatch",
  );

  assert.equal(
    registered.status,
    "ACTIVE",
    "Registered revision is inactive",
  );

  assert.ok(
    Number.isSafeInteger(registered.revision) &&
      registered.revision > previous.revision,
    "Invalid registered revision",
  );

  assert.equal(
    registered.taskDefinitionArn,
    arnPrefix + registered.revision,
    "Registered task ARN mismatch",
  );

  validateImages(registered);

  assert.deepEqual(
    imageMap(registered),
    requested,
    "Registered image mismatch",
  );

  for (const field of [
    "cpu",
    "memory",
    "networkMode",
    "executionRoleArn",
    "taskRoleArn",
  ]) {
    assert.ok(
      definition[field],
      "Missing configuration field: " + field,
    );

    assert.equal(
      registered[field],
      definition[field],
      "Registered configuration mismatch: " + field,
    );
  }

  return Object.freeze({
    action: "REGISTERED",
    previousTaskDefinition: previous.taskDefinitionArn,
    taskDefinition: registered.taskDefinitionArn,
    revision: registered.revision,
  });
}

module.exports = {
  registerRevision,
  validateImages,
};
