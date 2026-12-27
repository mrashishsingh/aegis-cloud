"use strict";

const assert = require("node:assert/strict");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

const execute = promisify(execFile);

const region = "ap-south-1";
const account = "532132110410";

const cluster = "aegis-staging-cluster";
const serviceName = "aegis-staging-wallet-service";

const prefix = `arn:aws:ecs:${region}:${account}`;

const clusterArn =
  `${prefix}:cluster/${cluster}`;

const serviceArn =
  `${prefix}:service/${cluster}/${serviceName}`;

async function readService({
  signal,
  timeoutMs = 30000,
} = {}) {
  assert.ok(
    Number.isSafeInteger(timeoutMs) &&
      timeoutMs > 0,
    "Invalid service reader timeout",
  );

  const timeout = Math.min(timeoutMs, 30000);

  const { stdout } = await execute(
    "aws",
    [
      "ecs",
      "describe-services",
      "--cluster",
      cluster,
      "--services",
      serviceName,
      "--region",
      region,
      "--output",
      "json",
      "--no-cli-pager",
    ],
    {
      encoding: "utf8",
      windowsHide: true,
      timeout,
      signal,
      maxBuffer: 4 * 1024 * 1024,
    },
  );

  const result = JSON.parse(stdout);

  assert.ok(
    Array.isArray(result.failures) &&
      result.failures.length === 0,
    "AWS ECS service lookup failed",
  );

  assert.ok(
    Array.isArray(result.services) &&
      result.services.length === 1,
    "Expected exactly one ECS service",
  );

  const service = result.services[0];

  assert.equal(
    service.serviceArn,
    serviceArn,
    "Unexpected ECS service ARN",
  );

  assert.equal(
    service.clusterArn,
    clusterArn,
    "Unexpected ECS cluster ARN",
  );

  assert.equal(
    service.serviceName,
    serviceName,
    "Unexpected ECS service name",
  );

  assert.equal(
    service.status,
    "ACTIVE",
    "ECS service is not active",
  );

  return service;
}

module.exports = {
  readService,
};
