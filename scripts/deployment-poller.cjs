"use strict";

const assert = require("node:assert/strict");
const { performance } = require("node:perf_hooks");
const { setTimeout: sleep } = require("node:timers/promises");

const {
  inspectDeployment,
} = require("./deployment-monitor.cjs");

async function waitForDeployment({
  target,
  previous,
  deploymentId,
  readService,
  intervalMs = 15000,
  timeoutMs = 600000,
  now = () => performance.now(),
  delay = sleep,
  log = console.log,
}) {
  assert.equal(
    typeof readService,
    "function",
    "Service reader unavailable",
  );

  assert.ok(
    Number.isSafeInteger(intervalMs) &&
      intervalMs > 0 &&
      intervalMs <= 60000,
    "Invalid polling interval",
  );

  assert.ok(
    Number.isSafeInteger(timeoutMs) &&
      timeoutMs > 0 &&
      timeoutMs <= 900000,
    "Invalid deployment timeout",
  );

  const start = now();
  const deadline = start + timeoutMs;

  let attempts = 0;
  let targetObserved = false;

  while (now() < deadline) {
    attempts++;

    const remaining = Math.ceil(deadline - now());

    if (remaining <= 0) break;

    const controller = new AbortController();

    let timer;
    let service;

    try {
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error("Deployment polling timed out"));
        }, remaining);
      });

      service = await Promise.race([
        Promise.resolve().then(() => readService({
          signal: controller.signal,
          timeoutMs: remaining,
        })),
        timeout,
      ]);
    } finally {
      clearTimeout(timer);
    }

    if (now() >= deadline) break;

    const result = inspectDeployment({
      service,
      target,
      previous,
      deploymentId,
    });

    const elapsed = Math.floor(
      (now() - start) / 1000,
    );

    log(
      "Attempt " + attempts +
      " | Elapsed " + elapsed + "s" +
      " | State " + result.state,
    );

    switch (result.state) {
      case "COMPLETED":
        return Object.freeze({
          state: "COMPLETED",
          taskDefinition: target,
          deploymentId,
          attempts,
          elapsedSeconds: elapsed,
        });

      case "FAILED":
        throw new Error(
          "ECS target deployment failed",
        );

      case "SUPERSEDED":
        throw new Error(
          "Deployment superseded by another deployment",
        );

      case "PREVIOUS_ACTIVE":
        if (targetObserved) {
          throw new Error(
            "Previous revision active after target observed; verify rollback",
          );
        }

        break;

      case "IN_PROGRESS":
        targetObserved = true;
        break;

      default:
        throw new Error(
          "Unexpected deployment monitoring state",
        );
    }

    const wait = Math.min(
      intervalMs,
      deadline - now(),
    );

    if (wait > 0) {
      await delay(wait);
    }
  }

  throw new Error("Deployment polling timed out");
}

module.exports = {
  waitForDeployment,
};
