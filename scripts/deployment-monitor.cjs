"use strict";

const assert = require("node:assert/strict");

const {
  validateLiveService,
} = require("./deployment-guard.cjs");

const prefix =
  "arn:aws:ecs:ap-south-1:532132110410";

const serviceArn =
  `${prefix}:service/aegis-staging-cluster/aegis-staging-wallet-service`;

const clusterArn =
  `${prefix}:cluster/aegis-staging-cluster`;

const taskPattern =
  /^arn:aws:ecs:ap-south-1:532132110410:task-definition\/aegis-staging-wallet:[1-9][0-9]*$/;

function inspectDeployment({
  service,
  target,
  previous,
  deploymentId,
}) {
  assert.ok(service, "ECS service unavailable");

  assert.match(target, taskPattern, "Invalid target ARN");

  assert.match(previous, taskPattern, "Invalid previous ARN");

  assert.notEqual(
    target,
    previous,
    "Target and previous revisions must differ",
  );

  assert.ok(
    typeof deploymentId === "string" &&
      deploymentId.length > 0,
    "Deployment ID unavailable",
  );

  assert.equal(
    service.serviceArn,
    serviceArn,
    "Unexpected ECS service",
  );

  assert.equal(
    service.clusterArn,
    clusterArn,
    "Unexpected ECS cluster",
  );

  assert.equal(
    service.status,
    "ACTIVE",
    "ECS service inactive",
  );

  assert.equal(
    service.desiredCount,
    1,
    "Unexpected desired task count",
  );

  assert.ok(
    Array.isArray(service.deployments) &&
      service.deployments.length > 0,
    "Deployment information unavailable",
  );

  const deployments = service.deployments;

  const primary = deployments.filter(
    d => d.status === "PRIMARY",
  );

  assert.equal(
    primary.length,
    1,
    "Unexpected primary deployment count",
  );

  const current = primary[0];

  const expected = deployments.find(
    d => d.id === deploymentId,
  );

  if (expected) {
    assert.equal(
      expected.taskDefinition,
      target,
      "Deployment ID does not match target",
    );
  }

  if (expected?.rolloutState === "FAILED") {
    return {
      state: "FAILED",
      reason: "Target deployment failed",
    };
  }

  if (current.taskDefinition === previous) {
    return {
      state: "PREVIOUS_ACTIVE",
      reason: "Previous revision is primary",
    };
  }

  if (
    current.taskDefinition !== target ||
    current.id !== deploymentId
  ) {
    return {
      state: "SUPERSEDED",
      reason: "Unexpected deployment became primary",
    };
  }

  if (current.rolloutState === "IN_PROGRESS") {
    return {
      state: "IN_PROGRESS",
      reason: "ECS rollout in progress",
    };
  }

  assert.equal(
    current.rolloutState,
    "COMPLETED",
    "Unknown deployment rollout state",
  );

  if (
    deployments.length !== 1 ||
    service.runningCount !== 1 ||
    service.pendingCount !== 0 ||
    current.runningCount !== 1 ||
    current.pendingCount !== 0 ||
    service.taskDefinition !== target
  ) {
    return {
      state: "IN_PROGRESS",
      reason: "Waiting for target service stability",
    };
  }

  validateLiveService(service);

  return Object.freeze({
    state: "COMPLETED",
    taskDefinition: target,
    deploymentId,
    reason: "Target revision reached steady state",
  });
}

module.exports = {
  inspectDeployment,
};
