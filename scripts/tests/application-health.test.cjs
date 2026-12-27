"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  checkApplicationHealth: check,
} = require("../application-health.cjs");

const domain = "dtest.cloudfront.net";

const healthy = {
  status: "ok",
  database: "connected",
  redis: "connected",
};

test("Healthy API with HTTPS, timeout and no redirects", async () => {
  const result = await check(
    domain,
    async (url, options) => {
      assert.equal(
        url,
        "https://" + domain + "/api/health",
      );

      assert.equal(options.redirect, "error");

      assert.ok(
        options.signal instanceof AbortSignal,
      );

      return Response.json(healthy);
    },
  );

  assert.equal(result, true);
});

for (const [name, reply, reason] of [
  [
    "HTTP error",
    () => new Response("", { status: 503 }),
    /HTTP 503/,
  ],
  [
    "HTML fallback",
    () => new Response("<html>"),
    /Expected JSON/,
  ],
  [
    "Invalid JSON",
    () => new Response("{", {
      headers: {
        "Content-Type": "application/json",
      },
    }),
    SyntaxError,
  ],
  [
    "API down",
    () => Response.json({
      ...healthy,
      status: "error",
    }),
    /API unhealthy/,
  ],
  [
    "Database down",
    () => Response.json({
      ...healthy,
      database: "down",
    }),
    /PostgreSQL/,
  ],
  [
    "Redis missing",
    () => Response.json({
      status: "ok",
      database: "connected",
    }),
    /Redis/,
  ],
  [
    "Timeout",
    () => {
      throw new Error("Timed out");
    },
    /Timed out/,
  ],
]) {
  test(name, async () => {
    await assert.rejects(
      check(domain, reply),
      reason,
    );
  });
}

test("Reject unexpected host before request", async () => {
  await assert.rejects(
    check(
      domain + ".example.org",
      () => assert.fail(),
    ),
    /Invalid staging domain/,
  );
});
