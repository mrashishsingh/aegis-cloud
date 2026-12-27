"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  inspectDeployment,
} = require("../deployment-monitor.cjs");

const prefix =
  "arn:aws:ecs:ap-south-1:532132110410";

const task =
  `${prefix}:task-definition/aegis-staging-wallet:`;

function setup() {
  return {
    target: task + 5,
    previous: task + 4,
    deploymentId: "ecs-svc/test-deployment-5",

    service: {
      serviceArn:
        `${prefix}:service/aegis-staging-cluster/aegis-staging-wallet-service`,

      clusterArn:
        `${prefix}:cluster/aegis-staging-cluster`,

      status: "ACTIVE",
      desiredCount: 1,
      runningCount: 1,
      pendingCount: 0,

      taskDefinition: task + 5,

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
          id: "ecs-svc/test-deployment-5",
          status: "PRIMARY",
          rolloutState: "COMPLETED",
          taskDefinition: task + 5,
          runningCount: 1,
          pendingCount: 0,
        },
      ],
    },
  };
}

function expectState(name, mutate, expected) {
  test(name, () => {
    const args = setup();

    mutate(args);

    const result = inspectDeployment(args);

    assert.equal(result.state, expected);
  });
}

function reject(name, mutate, expected) {
  test(name, () => {
    const args = setup();

    mutate(args);

    assert.throws(
      () => inspectDeployment(args),
      expected,
    );
  });
}

test("Healthy target deployment completed", () => {
  const args = setup();

  const result = inspectDeployment(args);

  assert.equal(result.state, "COMPLETED");
  assert.equal(result.taskDefinition, task + 5);
  assert.equal(result.deploymentId, args.deploymentId);
  assert.ok(Object.isFrozen(result));
});

expectState(
  "Rolling deployment detected",
  a => {
    a.service.deployments[0].rolloutState =
      "IN_PROGRESS";
  },
  "IN_PROGRESS",
);

expectState(
  "Failed deployment detected",
  a => {
    a.service.deployments[0].rolloutState =
      "FAILED";
  },
  "FAILED",
);

expectState(
  "Previous revision still active detected",
  a => {
    a.service.taskDefinition = task + 4;
    a.service.deployments[0].taskDefinition = task + 4;
    a.service.deployments[0].id = "previous-id";
  },
  "PREVIOUS_ACTIVE",
);

expectState(
  "Unexpected replacement deployment detected",
  a => {
    a.service.deployments[0].taskDefinition = task + 8;
    a.service.deployments[0].id = "another-id";
  },
  "SUPERSEDED",
);

expectState(
  "Different deployment with same revision detected",
  a => {
    a.service.deployments[0].id = "different-id";
  },
  "SUPERSEDED",
);

expectState(
  "Missing running task prevents success",
  a => {
    a.service.runningCount = 0;
  },
  "IN_PROGRESS",
);

expectState(
  "Pending service task prevents success",
  a => {
    a.service.pendingCount = 1;
  },
  "IN_PROGRESS",
);

expectState(
  "Pending deployment task prevents success",
  a => {
    a.service.deployments[0].pendingCount = 1;
  },
  "IN_PROGRESS",
);

expectState(
  "Old deployment draining prevents success",
  a => {
    a.service.deployments.push({
      id: "old-deployment",
      status: "ACTIVE",
      rolloutState: "COMPLETED",
      taskDefinition: task + 4,
      runningCount: 0,
      pendingCount: 0,
    });
  },
  "IN_PROGRESS",
);

expectState(
  "Service task revision mismatch prevents success",
  a => {
    a.service.taskDefinition = task + 4;
  },
  "IN_PROGRESS",
);

reject(
  "Invalid target ARN rejected",
  a => {
    a.target = "invalid-target";
  },
  /Invalid target ARN/,
);

reject(
  "Invalid previous ARN rejected",
  a => {
    a.previous = "invalid-previous";
  },
  /Invalid previous ARN/,
);

reject(
  "Identical target and previous revision rejected",
  a => {
    a.target = a.previous;
  },
  /must differ/,
);

reject(
  "Missing deployment ID rejected",
  a => {
    a.deploymentId = "";
  },
  /Deployment ID unavailable/,
);

reject(
  "Unexpected service rejected",
  a => {
    a.service.serviceArn = "invalid-service";
  },
  /Unexpected ECS service/,
);

reject(
  "Offline service rejected",
  a => {
    a.service.desiredCount = 0;
  },
  /Unexpected desired task count/,
);

reject(
  "Missing deployment information rejected",
  a => {
    a.service.deployments = [];
  },
  /Deployment information unavailable/,
);

reject(
  "Deployment ID revision conflict rejected",
  a => {
    a.service.deployments[0].taskDefinition =
      task + 9;
  },
  /Deployment ID does not match target/,
);

reject(
  "Unknown rollout state rejected",
  a => {
    a.service.deployments[0].rolloutState =
      "UNKNOWN";
  },
  /Unknown deployment rollout state/,
);
