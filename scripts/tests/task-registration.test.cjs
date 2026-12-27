"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  registerRevision,
} = require("../task-registration.cjs");

const {
  releases,
} = require("../../releases/staging.json");

const family = "aegis-staging-wallet";

const arn =
  "arn:aws:ecs:ap-south-1:532132110410:task-definition/" +
  family + ":";

const repo =
  "532132110410.dkr.ecr.ap-south-1.amazonaws.com/aegis-staging-";

const redis =
  "docker.io/library/redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe";

function definition(name) {
  const images = releases[name].images;

  return {
    family,
    cpu: "256",
    memory: "512",
    networkMode: "awsvpc",
    taskRoleArn: "mock-task",
    executionRoleArn: "mock-execution",

    containerDefinitions: [
      ...["frontend", "backend"].map(key => ({
        name: key,
        image: repo + key + "@" + images[key],
      })),
      {
        name: "redis",
        image: redis,
      },
    ],
  };
}

function active(input, revision) {
  return {
    ...input,
    revision,
    status: "ACTIVE",
    taskDefinitionArn: arn + revision,
  };
}

function setup(target = "candidate") {
  return {
    previous: active(definition("baseline"), 4),
    definition: definition(target),

    register: input => ({
      taskDefinition: active(input, 7),
    }),
  };
}

test("Candidate retains exact rollback ARN across revision gaps", () => {
  const args = setup();

  const result = registerRevision(args);

  assert.equal(result.action, "REGISTERED");
  assert.equal(result.previousTaskDefinition, arn + 4);
  assert.equal(result.taskDefinition, arn + 7);
  assert.equal(result.revision, 7);
  assert.ok(Object.isFrozen(result));
});

test("Unchanged release skips registration", () => {
  const args = setup("baseline");

  args.register = () =>
    assert.fail("Unexpected registration");

  const result = registerRevision(args);

  assert.equal(result.action, "NO_CHANGE");
  assert.equal(result.taskDefinition, arn + 4);
});

for (const [name, edit, error] of [
  [
    "Inactive source",
    a => a.previous.status = "INACTIVE",
    /Previous revision/,
  ],
  [
    "Wrong source ARN",
    a => a.previous.taskDefinitionArn = arn + 5,
    /previous task ARN/,
  ],
  [
    "Wrong family",
    a => a.definition.family = "other",
    /registration family/,
  ],
  [
    "Changed Redis",
    a => a.definition.containerDefinitions[2].image =
      "redis:latest",
    /Redis image/,
  ],
  [
    "Mutable frontend",
    a => a.definition.containerDefinitions[0].image =
      repo + "frontend:latest",
    /repository/,
  ],
]) {
  test(name + " blocked before registration", () => {
    const args = setup();

    edit(args);

    args.register = () =>
      assert.fail("Unexpected registration");

    assert.throws(
      () => registerRevision(args),
      error,
    );
  });
}

for (const [name, edit, error] of [
  [
    "Stale revision",
    t => t.revision = 4,
    /Invalid registered revision/,
  ],
  [
    "Wrong ARN",
    t => t.taskDefinitionArn = arn + 8,
    /ARN mismatch/,
  ],
  [
    "Inactive response",
    t => t.status = "INACTIVE",
    /revision is inactive/,
  ],
  [
    "Wrong images",
    t => t.containerDefinitions =
      definition("baseline").containerDefinitions,
    /image mismatch/,
  ],
  [
    "Changed role",
    t => t.taskRoleArn = "other",
    /mismatch: taskRoleArn/,
  ],
  [
    "Changed memory",
    t => t.memory = "1024",
    /mismatch: memory/,
  ],
]) {
  test(name + " rejected after simulated registration", () => {
    const args = setup();

    args.register = input => {
      const taskDefinition = active(input, 7);

      edit(taskDefinition);

      return { taskDefinition };
    };

    assert.throws(
      () => registerRevision(args),
      error,
    );
  });
}
