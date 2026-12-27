"use strict";

const assert = require("node:assert/strict");

const {
  validateLiveService,
} = require("./deployment-guard.cjs");

const {
  registerRevision,
} = require("./task-registration.cjs");

const {
  prepareServiceUpdate,
} = require("./service-update.cjs");

const {
  waitForDeployment,
} = require("./deployment-poller.cjs");

const {
  prepareRollback,
} = require("./deployment-rollback.cjs");

const {
  checkApplicationHealth,
} = require("./application-health.cjs");

async function runDeployment({
  previous,
  definition,
  domain,
  readService,
  register,
  updateService,
  verifyRevision,
  verifyRelease,
  request,
  now,
  delay,
  log = console.log,
}) {
  for (const operation of [
    readService,
    register,
    updateService,
    verifyRevision,
    verifyRelease,
    request,
  ]) {
    assert.equal(
      typeof operation,
      "function",
      "Required deployment operation unavailable",
    );
  }

  assert.match(
    domain,
    /^[a-z0-9]+\.cloudfront\.net$/,
    "Invalid deployment domain",
  );

  log("Checking initial ECS service");

  const initial = await readService();

  const source = validateLiveService(initial);

  assert.equal(
    source.previousTaskDefinition,
    previous.taskDefinitionArn,
    "Initial service revision mismatch",
  );

  assert.equal(
    await verifyRelease({
      previous,
      definition,
      domain,
    }),
    true,
    "Release verification failed",
  );

  assert.equal(
    await verifyRevision(previous.taskDefinitionArn),
    true,
    "Previous revision unavailable",
  );

  log("Checking baseline application health");

  await checkApplicationHealth(domain, request);

  log("Preparing task registration");

  const registration = registerRevision({
    previous,
    definition,
    register,
  });

  const fresh = await readService();

  const update = prepareServiceUpdate({
    current: fresh,
    registration,
  });

  assert.equal(
    fresh.deployments[0].id,
    initial.deployments[0].id,
    "Deployment changed during registration",
  );

  if (update.action === "NO_CHANGE") {
    log("Requested release already active");

    return Object.freeze({
      state: "NO_CHANGE",
      taskDefinition: previous.taskDefinitionArn,
    });
  }

  assert.equal(
    update.action,
    "UPDATE_SERVICE",
    "Unexpected service update action",
  );

  log("Submitting service update");

  const deployed = await updateService(
    update.request,
  );

  assert.ok(
    typeof deployed?.deploymentId === "string" &&
      deployed.deploymentId.trim().length > 0,
    "Deployment ID unavailable",
  );

  const target = registration.taskDefinition;

  const original =
    registration.previousTaskDefinition;

  log("Monitoring target deployment");

  await waitForDeployment({
    target,
    previous: original,
    deploymentId: deployed.deploymentId,
    readService,
    now,
    delay,
    log,
  });

  log("Checking deployed application health");

  try {
    await checkApplicationHealth(domain, request);
  } catch {
    log("Application health verification failed");

    assert.equal(
      await verifyRevision(original),
      true,
      "Rollback revision unavailable",
    );

    const current = await readService();

    const rollback = prepareRollback({
      service: current,
      previous: original,
      target,
      deploymentId: deployed.deploymentId,
      reason: "APPLICATION_HEALTH_FAILED",
    });

    if (rollback.action === "ROLLBACK") {
      log("Restoring previous revision");

      const restored = await updateService(
        rollback.request,
      );

      assert.ok(
        typeof restored?.deploymentId === "string" &&
          restored.deploymentId.trim().length > 0,
        "Rollback deployment ID unavailable",
      );

      await waitForDeployment({
        target: original,
        previous: target,
        deploymentId: restored.deploymentId,
        readService,
        now,
        delay,
        log,
      });
    } else {
      assert.equal(
        rollback.action,
        "PREVIOUS_ALREADY_ACTIVE",
        "Unexpected rollback action",
      );
    }

    const restoredService = await readService();

    const verified =
      validateLiveService(restoredService);

    assert.equal(
      verified.previousTaskDefinition,
      original,
      "Rollback revision verification failed",
    );

    await checkApplicationHealth(domain, request);

    log("Previous revision successfully restored");

    const error = new Error(
      "Deployment failed; rollback verified",
    );

    error.code = "ROLLBACK_VERIFIED";

    throw error;
  }

  const finalService = await readService();

  const finalState =
    validateLiveService(finalService);

  assert.equal(
    finalState.previousTaskDefinition,
    target,
    "Final revision verification failed",
  );

  assert.equal(
    finalService.deployments[0].id,
    deployed.deploymentId,
    "Final deployment ownership changed",
  );

  log("Deployment completed successfully");

  return Object.freeze({
    state: "SUCCESS",
    previousTaskDefinition: original,
    taskDefinition: target,
    deploymentId: deployed.deploymentId,
  });
}

module.exports = {
  runDeployment,
};
