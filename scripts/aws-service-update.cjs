"use strict";

const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

const execute = promisify(execFile);

const {
  validateExecutionContext,
  verifyIdentity,
  createRegistrar,
} = require("./aws-task-register.cjs");

const {
  readService,
} = require("./aws-ecs-reader.cjs");

const {
  verifyRevision,
} = require("./aws-revision-verifier.cjs");

const {
  validateLiveService,
} = require("./deployment-guard.cjs");

const region = "ap-south-1";

const prefix =
  "arn:aws:ecs:ap-south-1:532132110410";

const clusterArn =
  `${prefix}:cluster/aegis-staging-cluster`;

const serviceArn =
  `${prefix}:service/aegis-staging-cluster/aegis-staging-wallet-service`;

const taskPattern =
  /^arn:aws:ecs:ap-south-1:532132110410:task-definition\/aegis-staging-wallet:([1-9][0-9]*)$/;

function validateUpdateRequest(request) {
  assert.ok(
    request && typeof request === "object",
    "Service update request unavailable",
  );

  assert.deepEqual(
    Object.keys(request).sort(),
    ["cluster", "service", "taskDefinition"],
    "Unexpected service update parameters",
  );

  assert.equal(
    request.cluster,
    clusterArn,
    "Unexpected update cluster",
  );

  assert.equal(
    request.service,
    serviceArn,
    "Unexpected update service",
  );

  assert.match(
    request.taskDefinition,
    taskPattern,
    "Invalid update task definition",
  );

  return true;
}

function createAwsDeploymentAdapters({
  release,
  previousArn,
  deploymentId,
}) {
  validateExecutionContext();

  const registrar = createRegistrar({
    release,
    previousArn,
    deploymentId,
  });

  let registeredArn = null;
  let activeDeploymentId = deploymentId;
  let phase = "INITIAL";

  function register(definition) {
    assert.equal(
      phase,
      "INITIAL",
      "Unexpected registration phase",
    );

    const result = registrar(definition);

    const task = result.taskDefinition;

    assert.match(
      task.taskDefinitionArn,
      taskPattern,
      "Unexpected registered task ARN",
    );

    const oldRevision =
      Number(previousArn.split(":").at(-1));

    const newRevision =
      Number(task.taskDefinitionArn.split(":").at(-1));

    assert.ok(
      Number.isSafeInteger(newRevision) &&
        newRevision > oldRevision,
      "Registered revision is not newer",
    );

    registeredArn = task.taskDefinitionArn;
    phase = "REGISTERED";

    return result;
  }

  async function updateService(request) {
    validateExecutionContext();
    validateUpdateRequest(request);

    const input = Object.freeze({...request});

    assert.ok(
      phase === "REGISTERED" ||
        phase === "DEPLOYED",
      "Service update not permitted in current phase",
    );

    const rollback = phase === "DEPLOYED";

    const expectedTarget = rollback
      ? previousArn
      : registeredArn;

    const expectedSource = rollback
      ? registeredArn
      : previousArn;

    assert.equal(
      input.taskDefinition,
      expectedTarget,
      "Unauthorized deployment revision",
    );

    verifyIdentity();

    assert.equal(
      await verifyRevision(expectedTarget),
      true,
      "Target revision verification failed",
    );

    const current = await readService();

    const verified = validateLiveService(current);

    assert.equal(
      verified.previousTaskDefinition,
      expectedSource,
      "Service revision changed before update",
    );

    assert.equal(
      current.deployments[0].id,
      activeDeploymentId,
      "Deployment ownership changed before update",
    );

    assert.equal(
      phase,
      rollback ? "DEPLOYED" : "REGISTERED",
      "Concurrent update detected",
    );

    phase = "SUBMITTING";

    let result;

    try {
      const { stdout } = await execute(
        "aws",
        [
          "ecs",
          "update-service",
          "--cluster",
          clusterArn,
          "--service",
          serviceArn,
          "--task-definition",
          input.taskDefinition,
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
          env: {
            ...process.env,
            AWS_MAX_ATTEMPTS: "1",
          },
        },
      );

      result = JSON.parse(stdout);
    } catch {
      phase = "UNKNOWN";

      throw Error(
        "Update failed or outcome unknown. Inspect ECS before retrying.",
      );
    }

    const updated = result.service;

    assert.equal(
      updated?.serviceArn,
      serviceArn,
      "Updated service mismatch",
    );

    assert.equal(
      updated.clusterArn,
      clusterArn,
      "Updated cluster mismatch",
    );

    assert.equal(
      updated.desiredCount,
      1,
      "Unexpected desired task count",
    );

    assert.equal(
      updated.taskDefinition,
      input.taskDefinition,
      "Updated task definition mismatch",
    );

    const primary = updated.deployments.filter(
      d => d.status === "PRIMARY",
    );

    assert.equal(
      primary.length,
      1,
      "Unexpected primary deployment count",
    );

    assert.equal(
      primary[0].taskDefinition,
      input.taskDefinition,
      "Primary deployment revision mismatch",
    );

    assert.ok(
      typeof primary[0].id === "string" &&
        primary[0].id.length > 0 &&
        primary[0].id !== activeDeploymentId,
      "New deployment ID unavailable",
    );

    activeDeploymentId = primary[0].id;

    phase = rollback
      ? "ROLLBACK_SUBMITTED"
      : "DEPLOYED";

    return Object.freeze({
      deploymentId: activeDeploymentId,
      taskDefinition: input.taskDefinition,
      action: rollback ? "ROLLBACK" : "DEPLOY",
    });
  }

  return Object.freeze({
    register,
    updateService,
  });
}

module.exports = {
  createAwsDeploymentAdapters,
  validateUpdateRequest,
};
