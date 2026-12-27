"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  prepareServiceUpdate,
} = require("../service-update.cjs");

const prefix =
  "arn:aws:ecs:ap-south-1:532132110410";

const task =
  `${prefix}:task-definition/aegis-staging-wallet:`;

function setup() {
  return {
    current: {
      serviceArn:
        `${prefix}:service/aegis-staging-cluster/aegis-staging-wallet-service`,

      clusterArn:
        `${prefix}:cluster/aegis-staging-cluster`,

      status: "ACTIVE",
      desiredCount: 1,
      runningCount: 1,
      pendingCount: 0,

      taskDefinition: task + 4,

      enableExecuteCommand: false,

      deploymentController: {
        type: "ECS",
      },

      deployments: [
        {
          status: "PRIMARY",
          rolloutState: "COMPLETED",
          taskDefinition: task + 4,
        },
      ],

      deploymentConfiguration: {
        deploymentCircuitBreaker: {
          enable: true,
          rollback: true,
        },
      },
    },

    registration: {
      action: "REGISTERED",
      previousTaskDefinition: task + 4,
      taskDefinition: task + 5,
      revision: 5,
    },
  };
}

test("Valid service update prepared", () => {
  const args = setup();

  const result = prepareServiceUpdate(args);

  assert.equal(result.action, "UPDATE_SERVICE");

  assert.equal(
    result.previousTaskDefinition,
    task + 4,
  );

  assert.equal(
    result.targetTaskDefinition,
    task + 5,
  );

  assert.deepEqual(result.request, {
    cluster: args.current.clusterArn,
    service: args.current.serviceArn,
    taskDefinition: task + 5,
  });
});

test("Update request is immutable", () => {
  const result = prepareServiceUpdate(setup());

  assert.ok(Object.isFrozen(result));
  assert.ok(Object.isFrozen(result.request));

  assert.throws(() => {
    result.request.desiredCount = 10;
  }, TypeError);
});

test("Unchanged deployment skipped", () => {
  const args = setup();

  args.registration.action = "NO_CHANGE";
  args.registration.taskDefinition = task + 4;
  args.registration.revision = 4;

  const result = prepareServiceUpdate(args);

  assert.equal(result.action, "NO_CHANGE");
  assert.equal(result.request, undefined);
});

test("Revision gaps supported", () => {
  const args = setup();

  args.registration.taskDefinition = task + 9;
  args.registration.revision = 9;

  const result = prepareServiceUpdate(args);

  assert.equal(result.targetTaskDefinition, task + 9);
  assert.equal(result.previousTaskDefinition, task + 4);
});

function reject(name, mutate, expected) {
  test(name, () => {
    const args = setup();

    mutate(args);

    assert.throws(
      () => prepareServiceUpdate(args),
      expected,
    );
  });
}

reject(
  "Missing registration rejected",
  a => {
    a.registration = null;
  },
  /Registration result unavailable/,
);

reject(
  "Concurrent revision change rejected",
  a => {
    a.current.taskDefinition = task + 6;
    a.current.deployments[0].taskDefinition = task + 6;
  },
  /Service revision changed/,
);

reject(
  "Older revision rejected",
  a => {
    a.registration.taskDefinition = task + 3;
    a.registration.revision = 3;
  },
  /must be newer/,
);

reject(
  "Same revision registration rejected",
  a => {
    a.registration.taskDefinition = task + 4;
    a.registration.revision = 4;
  },
  /must be newer/,
);

reject(
  "Revision number mismatch rejected",
  a => {
    a.registration.revision = 8;
  },
  /Registration revision mismatch/,
);

reject(
  "Unauthorized task family rejected",
  a => {
    a.registration.taskDefinition =
      `${prefix}:task-definition/unauthorized:5`;
  },
  /Invalid target revision ARN/,
);

reject(
  "Incorrect AWS account rejected",
  a => {
    a.registration.taskDefinition =
      a.registration.taskDefinition.replace(
        "532132110410",
        "111111111111",
      );
  },
  /Invalid target revision ARN/,
);

reject(
  "Incorrect AWS region rejected",
  a => {
    a.registration.taskDefinition =
      a.registration.taskDefinition.replace(
        "ap-south-1",
        "us-east-1",
      );
  },
  /Invalid target revision ARN/,
);

reject(
  "Invalid registration action rejected",
  a => {
    a.registration.action = "FORCE_DEPLOY";
  },
  /Unexpected registration action/,
);

reject(
  "False no-change claim rejected",
  a => {
    a.registration.action = "NO_CHANGE";
  },
  /Invalid unchanged task definition/,
);

reject(
  "Offline deployment rejected",
  a => {
    a.current.desiredCount = 0;
    a.current.runningCount = 0;
  },
  /one desired task/,
);

reject(
  "Deployment with disabled rollback rejected",
  a => {
    a.current.deploymentConfiguration
      .deploymentCircuitBreaker.rollback = false;
  },
  /Automatic rollback disabled/,
);

reject(
  "Deployment during existing rollout rejected",
  a => {
    a.current.deployments[0].rolloutState =
      "IN_PROGRESS";
  },
  /Previous deployment is incomplete/,
);

reject(
  "Unsafe revision number rejected",
  a => {
    a.registration.taskDefinition =
      task + "9007199254740992";

    a.registration.revision = 9007199254740992;
  },
  /Invalid revision number/,
);
