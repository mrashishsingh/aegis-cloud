"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  runDeployment,
} = require("../deployment-controller.cjs");

const {
  releases,
} = require("../../releases/staging.json");

const prefix =
  "arn:aws:ecs:ap-south-1:532132110410";

const family = "aegis-staging-wallet";

const arn = `${prefix}:task-definition/${family}:`;

const registry =
  "532132110410.dkr.ecr.ap-south-1.amazonaws.com";

const redis =
  "docker.io/library/redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe";

function definition(release) {
  const images = releases[release].images;

  return {
    family,
    cpu: "256",
    memory: "512",
    networkMode: "awsvpc",

    executionRoleArn:
      "arn:aws:iam::532132110410:role/aegis-staging-ecs-execution-role",

    taskRoleArn:
      "arn:aws:iam::532132110410:role/aegis-staging-ecs-task-role",

    containerDefinitions: [
      ...["frontend", "backend"].map(name => ({
        name,
        image:
          `${registry}/aegis-staging-${name}@${images[name]}`,
      })),
      {
        name: "redis",
        image: redis,
      },
    ],
  };
}

function simulation({
  release = "candidate",
  health = [true, true, true],
  approved = true,
  revisionAvailable = true,
  rolloutFails = false,
} = {}) {
  let clock = 0;
  let revision = 4;
  let deploymentId = "deployment-4";
  let healthCalls = 0;
  let registrations = 0;
  let pendingPolls = 0;

  const updates = [];

  const previous = {
    ...definition("baseline"),
    revision: 4,
    taskDefinitionArn: arn + 4,
    status: "ACTIVE",
  };

  function readService() {
    let state = "COMPLETED";

    if (pendingPolls > 0) {
      state = "IN_PROGRESS";
      pendingPolls--;
    }

    if (rolloutFails && revision === 5) {
      state = "FAILED";
    }

    return {
      serviceArn:
        `${prefix}:service/aegis-staging-cluster/aegis-staging-wallet-service`,

      clusterArn:
        `${prefix}:cluster/aegis-staging-cluster`,

      status: "ACTIVE",
      desiredCount: 1,
      runningCount: 1,
      pendingCount: 0,

      taskDefinition: arn + revision,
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
          rolloutState: state,
          taskDefinition: arn + revision,
          runningCount: 1,
          pendingCount: 0,
        },
      ],
    };
  }

  const options = {
    previous,

    definition: definition(release),

    domain: "dtest.cloudfront.net",

    readService,

    register(input) {
      registrations++;

      return {
        taskDefinition: {
          ...input,
          revision: 5,
          status: "ACTIVE",
          taskDefinitionArn: arn + 5,
        },
      };
    },

    async updateService(request) {
      assert.deepEqual(
        Object.keys(request).sort(),
        ["cluster", "service", "taskDefinition"],
      );

      assert.equal(
        request.cluster,
        `${prefix}:cluster/aegis-staging-cluster`,
      );

      assert.equal(
        request.service,
        `${prefix}:service/aegis-staging-cluster/aegis-staging-wallet-service`,
      );

      assert.ok(
        [arn + 4, arn + 5].includes(
          request.taskDefinition,
        ),
      );

      updates.push(request.taskDefinition);

      revision = Number(
        request.taskDefinition.split(":").at(-1),
      );

      deploymentId =
        "deployment-" + revision + "-" + updates.length;

      pendingPolls = 1;

      return { deploymentId };
    },

    async verifyRevision(value) {
      return revisionAvailable && value === arn + 4;
    },

    async verifyRelease() {
      return approved;
    },

    async request(url) {
      assert.equal(
        url,
        "https://dtest.cloudfront.net/api/health",
      );

      const healthy = health[healthCalls++];

      if (!healthy) {
        return Response.json(
          { status: "error" },
          { status: 503 },
        );
      }

      return Response.json({
        status: "ok",
        database: "connected",
        redis: "connected",
      });
    },

    now: () => clock,

    delay: async ms => {
      clock += ms;
    },

    log: () => {},
  };

  return {
    options,
    updates,
    registrations: () => registrations,
    revision: () => revision,
    healthCalls: () => healthCalls,
  };
}

test("Successful end-to-end deployment", async () => {
  const s = simulation();

  const result = await runDeployment(s.options);

  assert.equal(result.state, "SUCCESS");
  assert.equal(result.taskDefinition, arn + 5);
  assert.equal(result.previousTaskDefinition, arn + 4);

  assert.equal(s.registrations(), 1);
  assert.equal(s.revision(), 5);
  assert.equal(s.healthCalls(), 2);

  assert.deepEqual(s.updates, [arn + 5]);
});

test("Existing release skips deployment", async () => {
  const s = simulation({
    release: "baseline",
  });

  const result = await runDeployment(s.options);

  assert.equal(result.state, "NO_CHANGE");
  assert.equal(s.registrations(), 0);
  assert.equal(s.updates.length, 0);
  assert.equal(s.revision(), 4);
});

test("Application failure triggers verified rollback", async () => {
  const s = simulation({
    health: [true, false, true],
  });

  await assert.rejects(
    runDeployment(s.options),
    {
      code: "ROLLBACK_VERIFIED",
    },
  );

  assert.deepEqual(
    s.updates,
    [arn + 5, arn + 4],
  );

  assert.equal(s.revision(), 4);
  assert.equal(s.healthCalls(), 3);
});

test("Unhealthy baseline blocks deployment", async () => {
  const s = simulation({
    health: [false],
  });

  await assert.rejects(
    runDeployment(s.options),
    /HTTP 503/,
  );

  assert.equal(s.registrations(), 0);
  assert.equal(s.updates.length, 0);
});

test("Unapproved release rejected", async () => {
  const s = simulation({
    approved: false,
  });

  await assert.rejects(
    runDeployment(s.options),
    /Release verification failed/,
  );

  assert.equal(s.registrations(), 0);
  assert.equal(s.updates.length, 0);
});

test("Unavailable previous revision blocks deployment", async () => {
  const s = simulation({
    revisionAvailable: false,
  });

  await assert.rejects(
    runDeployment(s.options),
    /Previous revision unavailable/,
  );

  assert.equal(s.registrations(), 0);
  assert.equal(s.updates.length, 0);
});

test("ECS rollout failure stops deployment", async () => {
  const s = simulation({
    rolloutFails: true,
  });

  await assert.rejects(
    runDeployment(s.options),
    /target deployment failed/,
  );

  assert.deepEqual(s.updates, [arn + 5]);
  assert.equal(s.healthCalls(), 1);
});

test("Unhealthy restored application reports failure", async () => {
  const s = simulation({
    health: [true, false, false],
  });

  await assert.rejects(
    runDeployment(s.options),
    /HTTP 503/,
  );

  assert.deepEqual(
    s.updates,
    [arn + 5, arn + 4],
  );

  assert.equal(s.revision(), 4);
  assert.equal(s.healthCalls(), 3);
});
