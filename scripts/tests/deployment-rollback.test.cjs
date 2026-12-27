"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  prepareRollback,
} = require("../deployment-rollback.cjs");

const prefix =
  "arn:aws:ecs:ap-south-1:532132110410";

const task =
  `${prefix}:task-definition/aegis-staging-wallet:`;

const previous = task + 4;
const target = task + 5;

const deploymentId = "ecs-svc/test-deployment-5";

function setup() {
  return {
    previous,
    target,
    deploymentId,
    reason: "APPLICATION_HEALTH_FAILED",

    service: {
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
    },
  };
}

function reject(name, mutate, expected) {
  test(name, () => {
    const args = setup();

    mutate(args);

    assert.throws(
      () => prepareRollback(args),
      expected,
    );
  });
}

test("Valid rollback request prepared", () => {
  const args = setup();

  const result = prepareRollback(args);

  assert.equal(result.action, "ROLLBACK");
  assert.equal(result.failedTaskDefinition, target);
  assert.equal(result.restoreTaskDefinition, previous);

  assert.deepEqual(result.request, {
    cluster: args.service.clusterArn,
    service: args.service.serviceArn,
    taskDefinition: previous,
  });
});

test("Rollback request is immutable", () => {
  const result = prepareRollback(setup());

  assert.ok(Object.isFrozen(result));
  assert.ok(Object.isFrozen(result.request));

  assert.throws(() => {
    result.request.desiredCount = 5;
  }, TypeError);
});

test("Already restored revision skips rollback", () => {
  const args = setup();

  args.service.taskDefinition = previous;
  args.service.deployments[0].taskDefinition = previous;
  args.service.deployments[0].id = "restored-deployment";

  const result = prepareRollback(args);

  assert.equal(
    result.action,
    "PREVIOUS_ALREADY_ACTIVE",
  );

  assert.equal(result.request, undefined);
});

test("Rollback across revision gaps supported", () => {
  const args = setup();

  args.previous = task + 2;

  const result = prepareRollback(args);

  assert.equal(result.restoreTaskDefinition, task + 2);
});

reject(
  "Unauthorized rollback reason rejected",
  a => {
    a.reason = "MANUAL_OVERRIDE";
  },
  /Rollback reason not authorized/,
);

reject(
  "Missing deployment ID rejected",
  a => {
    a.deploymentId = "";
  },
  /Deployment ID unavailable/,
);

reject(
  "Incorrect AWS account rejected",
  a => {
    a.previous = previous.replace(
      "532132110410",
      "111111111111",
    );
  },
  /Invalid rollback revision/,
);

reject(
  "Incorrect AWS region rejected",
  a => {
    a.previous = previous.replace(
      "ap-south-1",
      "us-east-1",
    );
  },
  /Invalid rollback revision/,
);

reject(
  "Unauthorized task family rejected",
  a => {
    a.previous =
      `${prefix}:task-definition/another-service:4`;
  },
  /Invalid rollback revision/,
);

reject(
  "Invalid target ARN rejected",
  a => {
    a.target = "invalid-target";
  },
  /Invalid target revision/,
);

reject(
  "Rollback to same revision rejected",
  a => {
    a.previous = target;
  },
  /earlier revision/,
);

reject(
  "Rollback to newer revision rejected",
  a => {
    a.previous = task + 8;
  },
  /earlier revision/,
);

reject(
  "Different deployment owner rejected",
  a => {
    a.service.deployments[0].id =
      "another-deployment";
  },
  /Deployment ownership changed/,
);

reject(
  "Unexpected service revision rejected",
  a => {
    a.service.taskDefinition = task + 9;
    a.service.deployments[0].taskDefinition = task + 9;
  },
  /Service changed since deployment/,
);

reject(
  "Offline rollback rejected",
  a => {
    a.service.desiredCount = 0;
    a.service.runningCount = 0;
  },
  /one desired task/,
);

reject(
  "Rollback during active deployment rejected",
  a => {
    a.service.deployments[0].rolloutState =
      "IN_PROGRESS";
  },
  /Previous deployment is incomplete/,
);

reject(
  "Disabled circuit breaker rejected",
  a => {
    a.service.deploymentConfiguration
      .deploymentCircuitBreaker.enable = false;
  },
  /circuit breaker disabled/,
);

reject(
  "Disabled rollback protection rejected",
  a => {
    a.service.deploymentConfiguration
      .deploymentCircuitBreaker.rollback = false;
  },
  /Automatic rollback disabled/,
);

reject(
  "Unsafe revision number rejected",
  a => {
    a.target = task + "9007199254740992";
  },
  /Invalid revision number/,
);

reject(
  "Unhealthy restored revision rejected",
  a => {
    a.service.taskDefinition = previous;
    a.service.deployments[0].taskDefinition = previous;
    a.service.deployments[0].runningCount = 0;
  },
  /Previous revision is not running/,
);
