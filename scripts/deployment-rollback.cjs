"use strict";

const assert = require("node:assert/strict");

const {
  validateLiveService,
} = require("./deployment-guard.cjs");

const {
  inspectDeployment,
} = require("./deployment-monitor.cjs");

const taskPattern =
  /^arn:aws:ecs:ap-south-1:532132110410:task-definition\/aegis-staging-wallet:([1-9][0-9]*)$/;

function prepareRollback({
  service,
  previous,
  target,
  deploymentId,
  reason,
}) {
  assert.equal(
    reason,
    "APPLICATION_HEALTH_FAILED",
    "Rollback reason not authorized",
  );

  assert.ok(
    typeof deploymentId === "string" &&
      deploymentId.trim().length > 0,
    "Deployment ID unavailable",
  );

  assert.match(
    previous,
    taskPattern,
    "Invalid rollback revision",
  );

  assert.match(
    target,
    taskPattern,
    "Invalid target revision",
  );

  const previousRevision = Number(
    taskPattern.exec(previous)[1],
  );

  const targetRevision = Number(
    taskPattern.exec(target)[1],
  );

  assert.ok(
    Number.isSafeInteger(previousRevision) &&
      Number.isSafeInteger(targetRevision),
    "Invalid revision number",
  );

  assert.ok(
    previousRevision < targetRevision,
    "Rollback must restore an earlier revision",
  );

  const verified = validateLiveService(service);

  const primary = service.deployments[0];

  if (service.taskDefinition === previous) {
    assert.equal(
      primary.runningCount,
      1,
      "Previous revision is not running",
    );

    assert.equal(
      primary.pendingCount,
      0,
      "Previous revision has pending tasks",
    );

    return Object.freeze({
      action: "PREVIOUS_ALREADY_ACTIVE",
      taskDefinition: previous,
    });
  }

  assert.equal(
    service.taskDefinition,
    target,
    "Service changed since deployment",
  );

  assert.equal(
    primary.id,
    deploymentId,
    "Deployment ownership changed",
  );

  const inspection = inspectDeployment({
    service,
    target,
    previous,
    deploymentId,
  });

  assert.equal(
    inspection.state,
    "COMPLETED",
    "Target deployment is not stable",
  );

  const request = Object.freeze({
    cluster: verified.clusterArn,
    service: verified.serviceArn,
    taskDefinition: previous,
  });

  return Object.freeze({
    action: "ROLLBACK",
    reason,
    failedTaskDefinition: target,
    restoreTaskDefinition: previous,
    deploymentId,
    request,
  });
}

module.exports = {
  prepareRollback,
};
