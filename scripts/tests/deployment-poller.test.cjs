"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  waitForDeployment,
} = require("../deployment-poller.cjs");

const prefix =
  "arn:aws:ecs:ap-south-1:532132110410";

const task =
  `${prefix}:task-definition/aegis-staging-wallet:`;

const target = task + 5;
const previous = task + 4;

const deploymentId = "ecs-svc/test-deployment-5";

function service(state) {
  const current = {
    serviceArn:
      `${prefix}:service/aegis-staging-cluster/aegis-staging-wallet-service`,

    clusterArn:
      `${prefix}:cluster/aegis-staging-cluster`,

    status: "ACTIVE",
    desiredCount: 1,
    runningCount: 1,
    pendingCount: 0,

    taskDefinition: target,

    enableExecuteCommand: false,

    deploymentController: {
      type: "ECS",
    },

    deploymentConfiguration: {
      deploymentCircuitBreaker: {
        enable: true,
        rollback: true,
      },
    },

    deployments: [
      {
        id: deploymentId,
        status: "PRIMARY",
        rolloutState: "COMPLETED",
        taskDefinition: target,
        runningCount: 1,
        pendingCount: 0,
      },
    ],
  };

  const deployment = current.deployments[0];

  switch (state) {
    case "RUNNING":
      deployment.rolloutState = "IN_PROGRESS";
      break;

    case "FAILED":
      deployment.rolloutState = "FAILED";
      break;

    case "PREVIOUS":
      deployment.id = "previous-id";
      deployment.taskDefinition = previous;
      current.taskDefinition = previous;
      break;

    case "SUPERSEDED":
      deployment.id = "another-deployment";
      deployment.taskDefinition = task + 9;
      current.taskDefinition = task + 9;
      break;

    case "OFFLINE":
      current.desiredCount = 0;
      current.runningCount = 0;
      break;

    case "PENDING":
      current.pendingCount = 1;
      deployment.pendingCount = 1;
      break;

    case "COMPLETED":
      break;

    default:
      throw Error("Unknown simulated state");
  }

  return current;
}

function simulation(states) {
  let clock = 0;
  let calls = 0;

  const options = {
    target,
    previous,
    deploymentId,

    intervalMs: 15000,
    timeoutMs: 600000,

    now: () => clock,

    delay: async ms => {
      clock += ms;
    },

    log: () => {},

    readService: async () => {
      const index = Math.min(
        calls,
        states.length - 1,
      );

      calls++;

      return service(states[index]);
    },
  };

  return {
    options,
    calls: () => calls,
    clock: () => clock,
  };
}

test("Immediate deployment success", async () => {
  const s = simulation(["COMPLETED"]);

  const result = await waitForDeployment(s.options);

  assert.equal(result.state, "COMPLETED");
  assert.equal(result.attempts, 1);
  assert.equal(result.elapsedSeconds, 0);
  assert.equal(result.taskDefinition, target);
  assert.equal(result.deploymentId, deploymentId);
  assert.ok(Object.isFrozen(result));
});

test("Progressing deployment completes", async () => {
  const s = simulation([
    "RUNNING",
    "RUNNING",
    "COMPLETED",
  ]);

  const result = await waitForDeployment(s.options);

  assert.equal(result.attempts, 3);
  assert.equal(result.elapsedSeconds, 30);
});

test("Initial previous revision tolerated", async () => {
  const s = simulation([
    "PREVIOUS",
    "RUNNING",
    "COMPLETED",
  ]);

  const result = await waitForDeployment(s.options);

  assert.equal(result.state, "COMPLETED");
  assert.equal(result.attempts, 3);
});

test("Pending tasks delay completion", async () => {
  const s = simulation([
    "PENDING",
    "COMPLETED",
  ]);

  const result = await waitForDeployment(s.options);

  assert.equal(result.attempts, 2);
});

test("Failed rollout stops immediately", async () => {
  const s = simulation(["FAILED"]);

  await assert.rejects(
    waitForDeployment(s.options),
    /target deployment failed/,
  );

  assert.equal(s.calls(), 1);
});

test("Superseded deployment rejected", async () => {
  const s = simulation([
    "RUNNING",
    "SUPERSEDED",
  ]);

  await assert.rejects(
    waitForDeployment(s.options),
    /superseded/,
  );

  assert.equal(s.calls(), 2);
});

test("Possible rollback detected", async () => {
  const s = simulation([
    "RUNNING",
    "PREVIOUS",
  ]);

  await assert.rejects(
    waitForDeployment(s.options),
    /verify rollback/,
  );

  assert.equal(s.calls(), 2);
});

test("Offline service rejected", async () => {
  const s = simulation(["OFFLINE"]);

  await assert.rejects(
    waitForDeployment(s.options),
    /Unexpected desired task count/,
  );
});

test("Ten minute timeout enforced", async () => {
  const s = simulation(["RUNNING"]);

  await assert.rejects(
    waitForDeployment(s.options),
    /timed out/,
  );

  assert.equal(s.clock(), 600000);
  assert.equal(s.calls(), 40);
});

test("Previous revision cannot cause endless polling", async () => {
  const s = simulation(["PREVIOUS"]);

  await assert.rejects(
    waitForDeployment(s.options),
    /timed out/,
  );

  assert.equal(s.calls(), 40);
});

test("Missing service reader rejected", async () => {
  const s = simulation(["COMPLETED"]);

  s.options.readService = null;

  await assert.rejects(
    waitForDeployment(s.options),
    /Service reader unavailable/,
  );
});

test("Invalid polling interval rejected", async () => {
  const s = simulation(["COMPLETED"]);

  s.options.intervalMs = 0;

  await assert.rejects(
    waitForDeployment(s.options),
    /Invalid polling interval/,
  );
});

test("Excessive timeout rejected", async () => {
  const s = simulation(["COMPLETED"]);

  s.options.timeoutMs = 900001;

  await assert.rejects(
    waitForDeployment(s.options),
    /Invalid deployment timeout/,
  );
});

test("AWS service reader error propagated", async () => {
  const s = simulation(["COMPLETED"]);

  s.options.readService = async () => {
    throw Error("Simulated AWS API failure");
  };

  await assert.rejects(
    waitForDeployment(s.options),
    /Simulated AWS API failure/,
  );
});

test("Final polling delay respects deadline", async () => {
  const s = simulation(["RUNNING"]);

  s.options.timeoutMs = 20000;

  await assert.rejects(
    waitForDeployment(s.options),
    /timed out/,
  );

  assert.equal(s.clock(), 20000);
  assert.equal(s.calls(), 2);
});

test("Unresponsive service reader aborted", async () => {
  const s = simulation(["RUNNING"]);

  let aborted = false;

  s.options.timeoutMs = 100;

  s.options.readService = ({ signal }) =>
    new Promise(() => {
      signal.addEventListener("abort", () => {
        aborted = true;
      });
    });

  await assert.rejects(
    waitForDeployment(s.options),
    /timed out/,
  );

  assert.equal(aborted, true);
});
