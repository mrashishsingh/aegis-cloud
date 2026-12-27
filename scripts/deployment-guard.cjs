"use strict";

const assert = require("node:assert/strict");

const account = "532132110410";
const region = "ap-south-1";

const prefix = `arn:aws:ecs:${region}:${account}`;

const clusterArn =
  `${prefix}:cluster/aegis-staging-cluster`;

const serviceArn =
  `${prefix}:service/aegis-staging-cluster/aegis-staging-wallet-service`;

const taskPattern = new RegExp(
  `^${prefix}:task-definition/aegis-staging-wallet:[1-9][0-9]*$`,
);

function validateLiveService(service) {
  assert.ok(service, "ECS service unavailable");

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
    "ECS service is inactive",
  );

  assert.equal(
    service.desiredCount,
    1,
    "Staging must have one desired task",
  );

  assert.equal(
    service.runningCount,
    1,
    "Expected exactly one running task",
  );

  assert.equal(
    service.pendingCount,
    0,
    "Pending tasks detected",
  );

  assert.equal(
    service.deploymentController?.type,
    "ECS",
    "Unexpected deployment controller",
  );

  assert.equal(
    service.deployments?.length,
    1,
    "Concurrent deployment detected",
  );

  const deployment = service.deployments[0];

  assert.equal(
    deployment.status,
    "PRIMARY",
    "Primary deployment unavailable",
  );

  assert.equal(
    deployment.rolloutState,
    "COMPLETED",
    "Previous deployment is incomplete",
  );

  assert.match(
    service.taskDefinition,
    taskPattern,
    "Unexpected task definition family",
  );

  assert.equal(
    deployment.taskDefinition,
    service.taskDefinition,
    "Task definition mismatch",
  );

  const breaker =
    service.deploymentConfiguration?.deploymentCircuitBreaker;

  assert.equal(
    breaker?.enable,
    true,
    "Deployment circuit breaker disabled",
  );

  assert.equal(
    breaker?.rollback,
    true,
    "Automatic rollback disabled",
  );

  assert.equal(
    service.enableExecuteCommand,
    false,
    "Unexpected ECS Exec configuration",
  );

  return Object.freeze({
    previousTaskDefinition: service.taskDefinition,
    serviceArn: service.serviceArn,
    clusterArn: service.clusterArn,
  });
}

module.exports = {
  validateLiveService,
};
