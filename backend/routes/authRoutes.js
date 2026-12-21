const router = require("express").Router();
const { limit } = require("../config/redis");
const walletView = require("../config/walletCache");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const { pool, profile } = require("../config/db");
const key = require("node:fs")
  .readFileSync(process.env.AEGIS_JWT_FILE || require("node:path").join(__dirname, "../.env.jwt"), "utf8")
  .trim();
if (!/^[0-9a-f]{64}$/.test(key)) throw Error("Check .env.jwt");
const cookie = { httpOnly: true, sameSite: "strict", path: "/api/auth" };
const issuer = "aegis-local";
const limiter = limit("auth", 15);
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z
    .string()
    .min(12)
    .refine(
      (p) =>
        Buffer.byteLength(p) <= 72 && !p.includes("\0") && p.isWellFormed(),
    ),
});
const registration = credentials.extend({
  fullName: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((n) => !n.includes("\0")),
});
function token(req) {
  try {
    return jwt.verify(req.cookies.aegis, key, {
      algorithms: ["HS256"],
      issuer,
    });
  } catch {
    return null;
  }
}
router.post("/register", limiter, async (req, res) => {
  const parsed = registration.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({
      error:
        "Enter a name, valid email and password (12+ characters, at most 72 bytes).",
    });
  const { fullName, email, password } = parsed.data;
  const { rows } = await pool.query(
    "SELECT aegis.register_user($1,$2,$3) AS id",
    [fullName, email, password],
  );
  if (!rows[0].id)
    return res
      .status(409)
      .json({ error: "Account already exists. Try logging in." });
  res.status(201).json({ message: "Account created" });
});
router.post("/login", limiter, async (req, res) => {
  const parsed = credentials.safeParse(req.body);
  const invalid = () =>
    res.status(401).json({ error: "Invalid email or password" });
  if (!parsed.success) return invalid();
  const { email, password } = parsed.data;
  const {
    rows: [user],
  } = await pool.query("SELECT * FROM aegis.login_user($1,$2)", [
    email,
    password,
  ]);
  if (!user) return invalid();
  const signed = jwt.sign({}, key, {
    algorithm: "HS256",
    subject: user.uid,
    jwtid: user.sid,
    expiresIn: "30m",
    issuer,
  });
  res
    .cookie("aegis", signed, { ...cookie, maxAge: 1800000 })
    .json({ message: "Signed in" });
});
router.get("/me", async (req, res) => {
  const claims = token(req);
  const user = claims && (await profile(claims.sub, claims.jti));
  if (!user) return res.status(401).json({ error: "Please log in" });
  res.json({ user });
});
router.post("/logout", async (req, res) => {
  const claims = token(req);
  if (claims)
    await pool.query("SELECT aegis.logout_user($1,$2)", [
      claims.sub,
      claims.jti,
    ]);
  res.clearCookie("aegis", cookie).json({ message: "Signed out" });
});
router.get("/wallet", async (req, res) => {
  const c = token(req);
  if (!c) return res.sendStatus(401);
  const result = await walletView(c.sub, c.jti);
  if (!result) return res.status(401).json({ error: "Session expired" });
  const { hit, ...wallet } = result;
  res.set("X-History-Cache", hit ? "HIT" : "MISS").json(wallet);
});
router.post("/transfer", limit("transfer", 30), async (req, res) => {
  const c = token(req);
  if (!c) return res.status(401).json({ error: "Log in again" });
  const parsed = z
    .object({
      owner: z.string().uuid(),
      email: z.string().trim().toLowerCase().email().max(254),
      amount: z.number().int().min(1).max(100000000),
      requestId: z.string().uuid(),
    })
    .safeParse(req.body);
  if (!parsed.success || parsed.data.owner !== c.sub)
    return res.status(400).json({ error: "Check account, email and amount." });
  const { email, amount, requestId } = parsed.data;
  const {
    rows: [{ status }],
  } = await pool.query("SELECT aegis.send_funds($1,$2,$3,$4,$5) AS status", [
    c.sub,
    c.jti,
    email,
    amount,
    requestId,
  ]);
  if (["sent", "replayed"].includes(status)) return res.json({ status });
  const messages = {
    expired: "Log in again.",
    self: "Choose another account.",
    missing: "No wallet for this email.",
    invalid: "Invalid amount.",
    conflict: "Request already used.",
    insufficient: "Insufficient balance.",
  };
  res
    .status(status === "expired" ? 401 : 409)
    .json({ error: messages[status] || "Transfer rejected." });
});
router.get("/admin", async (req, res) => {
  const c = token(req);
  if (!c) return res.status(401).json({ error: "Please log in." });
  const {
    rows: [{ report }],
  } = await pool.query("SELECT aegis.admin_report($1,$2) AS report", [
    c.sub,
    c.jti,
  ]);
  if (!report)
    return res.status(403).json({ error: "Administrator access required." });
  res.json(report);
});
router.post("/admin/freeze", limit("freeze", 30), async (req, res) => {
  const c = token(req);
  if (!c) return res.status(401).json({ error: "Please log in." });
  const parsed = z
    .object({ id: z.string().uuid(), frozen: z.boolean() })
    .strict()
    .safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: "Invalid request." });
  const {
    rows: [{ status }],
  } = await pool.query("SELECT aegis.set_freeze($1,$2,$3,$4) AS status", [
    c.sub,
    c.jti,
    parsed.data.id,
    parsed.data.frozen,
  ]);
  if (status !== "ok") return res.status(403).json({ error: "Action denied." });
  res.json({ status });
});
router.use((err, req, res, next) => {
  if (err.code === "AW001")
    return res
      .status(409)
      .json({ error: "Transfers are paused for one of these wallets." });
  next(err);
});
module.exports = router;
