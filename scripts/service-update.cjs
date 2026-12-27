"use strict";

const assert = require("node:assert/strict");

const {
  validateLiveService,
} = require("./deployment-guard.cjs");

const taskPattern =
  /^arn:aws:ecs:ap-south-1:532132110410:task-definition\/aegis-staging-wallet:([1-9][0-9]*)$/;

function prepareServiceUpdate({
  current,
  registration,
}) {
  const verified = validateLiveService(current);

  assert.ok(
    registration,
    "Registration result unavailable",
  );

  assert.equal(
    registration.previousTaskDefinition,
    verified.previousTaskDefinition,
    "Service revision changed during deployment",
  );

  if (registration.action === "NO_CHANGE") {
    assert.equal(
      registration.taskDefinition,
      verified.previousTaskDefinition,
      "Invalid unchanged task definition",
    );

    return Object.freeze({
      action: "NO_CHANGE",
      previousTaskDefinition:
        verified.previousTaskDefinition,
    });
  }

  assert.equal(
    registration.action,
    "REGISTERED",
    "Unexpected registration action",
  );

  const previous = taskPattern.exec(
    verified.previousTaskDefinition,
  );

  const next = taskPattern.exec(
    registration.taskDefinition,
  );

  assert.ok(previous, "Invalid previous revision ARN");
  assert.ok(next, "Invalid target revision ARN");

  const previousRevision = Number(previous[1]);
  const nextRevision = Number(next[1]);

  assert.ok(
    Number.isSafeInteger(previousRevision) &&
      Number.isSafeInteger(nextRevision),
    "Invalid revision number",
  );

  assert.equal(
    nextRevision,
    registration.revision,
    "Registration revision mismatch",
  );

  assert.ok(
    nextRevision > previousRevision,
    "Target revision must be newer",
  );

  const request = Object.freeze({
    cluster: verified.clusterArn,
    service: verified.serviceArn,
    taskDefinition: registration.taskDefinition,
  });

  return Object.freeze({
    action: "UPDATE_SERVICE",
    previousTaskDefinition:
      verified.previousTaskDefinition,
    targetTaskDefinition:
      registration.taskDefinition,
    request,
  });
}

module.exports = {
  prepareServiceUpdate,
};
