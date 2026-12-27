"use strict";

const assert = require("node:assert/strict");

async function checkApplicationHealth(
  domain,
  request = fetch,
) {
  assert.match(
    domain,
    /^[a-z0-9]+\.cloudfront\.net$/,
    "Invalid staging domain",
  );

  const response = await request(
    "https://" + domain + "/api/health",
    {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(10000),

      headers: {
        Accept: "application/json",
      },
    },
  );

  assert.equal(
    response.status,
    200,
    "Health endpoint HTTP " + response.status,
  );

  const type =
    response.headers.get("content-type") || "";

  assert.match(
    type,
    /^application\/json(?:\s*;|$)/i,
    "Expected JSON",
  );

  const data = await response.json();

  assert.ok(
    data?.status === "ok",
    "API unhealthy",
  );

  assert.ok(
    data.database === "connected",
    "PostgreSQL unavailable",
  );

  assert.ok(
    data.redis === "connected",
    "Redis unavailable",
  );

  return true;
}

module.exports = {
  checkApplicationHealth,
};
