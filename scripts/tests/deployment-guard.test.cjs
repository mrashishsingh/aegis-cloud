"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  validateLiveService,
} = require("../deployment-guard.cjs");

const prefix =
  "arn:aws:ecs:ap-south-1:532132110410";

const task =
  `${prefix}:task-definition/aegis-staging-wallet:4`;

function healthyService() {
  return {
    serviceArn:
      `${prefix}:service/aegis-staging-cluster/aegis-staging-wallet-service`,

    clusterArn:
      `${prefix}:cluster/aegis-staging-cluster`,

    status: "ACTIVE",

    desiredCount: 1,
    runningCount: 1,
    pendingCount: 0,

    taskDefinition: task,

    enableExecuteCommand: false,

    deploymentController: {
      type: "ECS",
    },

    deployments: [
      {
        status: "PRIMARY",
        rolloutState: "COMPLETED",
        taskDefinition: task,
      },
    ],

    deploymentConfiguration: {
      deploymentCircuitBreaker: {
        enable: true,
        rollback: true,
      },
    },
  };
}

test("Healthy staging service accepted", () => {
  const result = validateLiveService(healthyService());

  assert.equal(result.previousTaskDefinition, task);
  assert.equal(Object.isFrozen(result), true);
});

function reject(name, mutate, expected) {
  test(name, () => {
    const service = healthyService();

    mutate(service);

    assert.throws(
      () => validateLiveService(service),
      expected,
    );
  });
}

reject(
  "Incorrect AWS account rejected",
  s => {
    s.serviceArn = s.serviceArn.replace(
      "532132110410",
      "111111111111",
    );
  },
  /Unexpected ECS service/,
);

reject(
  "Incorrect cluster rejected",
  s => {
    s.clusterArn = "invalid-cluster";
  },
  /Unexpected ECS cluster/,
);

reject(
  "Inactive service rejected",
  s => {
    s.status = "INACTIVE";
  },
  /inactive/,
);

reject(
  "Offline staging rejected",
  s => {
    s.desiredCount = 0;
    s.runningCount = 0;
  },
  /one desired task/,
);

reject(
  "Missing running task rejected",
  s => {
    s.runningCount = 0;
  },
  /one running task/,
);

reject(
  "Unexpected scaling rejected",
  s => {
    s.desiredCount = 2;
  },
  /one desired task/,
);

reject(
  "Pending tasks rejected",
  s => {
    s.pendingCount = 1;
  },
  /Pending tasks/,
);

reject(
  "Concurrent deployment rejected",
  s => {
    s.deployments.push({...s.deployments[0]});
  },
  /Concurrent deployment/,
);

reject(
  "Failed deployment rejected",
  s => {
    s.deployments[0].rolloutState = "FAILED";
  },
  /incomplete/,
);

reject(
  "In-progress deployment rejected",
  s => {
    s.deployments[0].rolloutState = "IN_PROGRESS";
  },
  /incomplete/,
);

reject(
  "Non-primary deployment rejected",
  s => {
    s.deployments[0].status = "ACTIVE";
  },
  /Primary deployment/,
);

reject(
  "Unauthorized task family rejected",
  s => {
    s.taskDefinition =
      `${prefix}:task-definition/another-service:4`;
  },
  /Unexpected task definition family/,
);

reject(
  "Mismatched task revision rejected",
  s => {
    s.deployments[0].taskDefinition =
      `${prefix}:task-definition/aegis-staging-wallet:5`;
  },
  /Task definition mismatch/,
);

reject(
  "Disabled circuit breaker rejected",
  s => {
    s.deploymentConfiguration
      .deploymentCircuitBreaker.enable = false;
  },
  /circuit breaker disabled/,
);

reject(
  "Disabled automatic rollback rejected",
  s => {
    s.deploymentConfiguration
      .deploymentCircuitBreaker.rollback = false;
  },
  /Automatic rollback disabled/,
);

reject(
  "Unexpected ECS Exec enabled rejected",
  s => {
    s.enableExecuteCommand = true;
  },
  /Unexpected ECS Exec/,
);

reject(
  "Unexpected deployment controller rejected",
  s => {
    s.deploymentController.type = "EXTERNAL";
  },
  /Unexpected deployment controller/,
);

test("Missing ECS service rejected", () => {
  assert.throws(
    () => validateLiveService(null),
    /ECS service unavailable/,
  );
});
