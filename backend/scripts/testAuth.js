// Uses the running API. Creates one fictional local account per run.
const { randomUUID } = require("node:crypto");
const assert = require("node:assert/strict");
async function run() {
  const email = randomUUID() + "@example.test",
    password = randomUUID();
  let cookie = "";
  async function call(route, status, body, expectedCookie = cookie) {
    const response = await fetch("http://127.0.0.1:5000/api/auth/" + route, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
        Cookie: expectedCookie,
      },
      body: JSON.stringify(body),
    });
    assert.equal(
      response.status,
      status,
      route + " expected " + status + " got " + response.status,
    );
    if (route === "login" && status === 200) {
      const value = response.headers.get("set-cookie");
      assert.match(value, /HttpOnly/i);
      cookie = value.split(";")[0];
    }
    console.log("PASS", route, status);
    if (route === "wallet" && status === 200)
      console.log("History cache:", response.headers.get("x-history-cache"));
    return response.json();
  }
  await call("me", 401);
  const details = { email, password, fullName: "Local API test" };
  await call("register", 201, details);
  await call("register", 409, details);
  await call("login", 401, { email, password: randomUUID() });
  await call("login", 200, { email, password });
  const { user } = await call("me", 200);
  assert.equal(user.email, email);
  assert.equal(user.balancePaise, "0");
  assert.deepEqual(Object.keys(user).sort(), [
    "balancePaise",
    "email",
    "frozen",
    "fullName",
    "id",
    "isAdmin",
  ]);
  await call("wallet", 200);
  await call("wallet", 200);
  await call("logout", 200, {});
  await call("me", 401, undefined, cookie);
  await call("wallet", 401, undefined, cookie);
  console.log("All authentication checks passed");
}
run().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
