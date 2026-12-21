import { useContext, useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ShieldCheck,
  LayoutDashboard,
  History,
  Send,
  LogOut,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  Menu,
  X,
  Eye,
  EyeOff,
} from "lucide-react";
import { Session } from "../services/session";
import { auth } from "../services/auth";

function money(p) {
  const a = BigInt(p);
  return (
    "₹" +
    (a / 100n).toLocaleString("en-IN") +
    "." +
    (a % 100n).toString().padStart(2, "0")
  );
}
const card = "rounded-2xl border border-slate-200 bg-white p-5 sm:p-6";
const field =
  "mt-2 block w-full rounded-xl border border-slate-300 p-3 text-base font-normal outline-blue-600";
const action =
  "rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50";
export default function Account() {
  const { user, refresh, setUser } = useContext(Session);
  const navigate = useNavigate();
  const [data, update] = useState(null),
    [error, fail] = useState(""),
    [notice, notify] = useState("");
  const [page, go] = useState("Overview"),
    [open, toggle] = useState(false),
    [hidden, hide] = useState(false);
  const [pending, review] = useState(null),
    [busy, lock] = useState(false),
    [filter, search] = useState("");
  const seq = useRef(0);
  const load = useCallback(async () => {
    const n = ++seq.current;
    try {
      const d = await auth("wallet");
      if (n !== seq.current) return;
      if (d.owner !== user.id) {
        update(null);
        await refresh();
        return;
      }
      update(d);
      fail("");
    } catch (e) {
      if (n === seq.current) {
        fail(e.message);
        await refresh();
      }
    }
  }, [user.id, refresh]);
  useEffect(() => {
    load();
    window.addEventListener("focus", load);
    return () => {
      seq.current++;
      window.removeEventListener("focus", load);
    };
  }, [load]);
  function change(p) {
    go(p);
    toggle(false);
    review(null);
    notify("");
    search("");
    if (data) fail("");
  }
  async function logout() {
    try {
      await auth("logout", {});
      setUser(null);
      navigate("/login", { replace: true });
    } catch (e) {
      fail(e.message);
    }
  }
  function prepare(e) {
    e.preventDefault();
    if (user.frozen) return fail("Transfers are paused for this wallet.");
    fail("");
    notify("");
    const f = new FormData(e.currentTarget);
    const email = f.get("email").trim().toLowerCase(),
      raw = f.get("amount").trim();
    if (email === user.email) return fail("Choose another account.");
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(raw))
      return fail("Enter rupees with up to two decimal places.");
    const [r, p = ""] = raw.split(".");
    const amount = Number(r) * 100 + Number(p.padEnd(2, "0"));
    if (amount < 1 || amount > 100000000)
      return fail("Enter ₹0.01 to ₹10,00,000.");
    if (BigInt(amount) > BigInt(data.balance))
      return fail("Insufficient balance.");
    review({ owner: user.id, email, amount, requestId: crypto.randomUUID() });
  }
  async function send() {
    if (busy) return;
    lock(true);
    fail("");
    try {
      const response = await auth("transfer", pending);
      change("Overview");
      notify(
        response.status === "sent"
          ? money(pending.amount) + " sent to " + pending.email
          : "Already completed. No second payment was made.",
      );
      await load();
    } catch (e) {
      fail(
        e.message +
          " Check history before starting a new payment. Retrying this confirmation uses the same request ID.",
      );
      await refresh();
    } finally {
      lock(false);
    }
  }
  const rows = data?.items || [];
  const sum = (direction) =>
    rows.reduce((total, row) => {
      const x = BigInt(row.amount) * direction;
      return x > 0n ? total + x : total;
    }, 0n);
  const shown = rows
    .filter((x) => x.name.toLowerCase().includes(filter.toLowerCase()))
    .slice(0, page === "Overview" ? 5 : undefined);
  const display = (x) => (hidden ? "••••••" : money(x));
  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      <aside className="flex flex-col border-r border-slate-200 bg-white p-5 lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0">
        <div className="flex justify-between">
          <Link to="/" className="flex items-center gap-2 text-xl font-bold">
            <ShieldCheck className="text-blue-600" size={30} />
            Aegis Cloud
          </Link>
          <button
            className="lg:hidden"
            aria-label="Toggle menu"
            onClick={() => toggle(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
        <nav
          className={
            (open ? "flex" : "hidden") +
            " mt-8 flex-1 flex-col gap-2 text-sm font-medium lg:flex"
          }
        >
          {[
            [LayoutDashboard, "Overview"],
            [Send, "Send money"],
            [History, "History"],
          ].map(([Icon, p]) => (
            <button
              key={p}
              disabled={busy}
              className={
                "flex items-center gap-3 rounded-xl p-3 " +
                (page === p
                  ? "bg-blue-50 text-blue-700"
                  : "text-slate-600 hover:bg-slate-50")
              }
              onClick={() => change(p)}
            >
              <Icon size={19} />
              {p}
            </button>
          ))}
          <Link className="p-3 text-slate-600" to="/demo">
            Practice wallet ↗
          </Link>
          <button
            disabled={busy}
            className="mt-auto flex items-center gap-3 p-3 text-slate-600"
            onClick={logout}
          >
            <LogOut size={18} /> Log out
          </button>
        </nav>
      </aside>
      <main className="mx-auto w-full min-w-0 max-w-6xl p-5 sm:p-10">
        <header className="mb-8 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="mb-2 text-xs font-bold tracking-widest text-blue-700">
              PERSONAL WALLET · SIMULATED INR
            </p>
            <h1 className="text-3xl font-bold tracking-tight wrap-anywhere">
              {page === "Overview" ? "Welcome, " + user.fullName : page}
            </h1>
            <p className="mt-1 text-sm text-slate-500 wrap-anywhere">
              {user.email}
            </p>
          </div>
          <button
            aria-label="Refresh wallet"
            disabled={busy}
            className="rounded-xl border border-slate-200 bg-white p-3"
            onClick={load}
          >
            <RefreshCw size={18} />
          </button>
        </header>
        {user.frozen && (
          <p className="mb-5 rounded-xl bg-orange-50 p-4 text-orange-800">
            Transfers are paused for this wallet. Your balance and history are
            still available.
          </p>
        )}
        {notice && (
          <p
            className="mb-5 rounded-xl bg-emerald-50 p-4 text-emerald-800 wrap-anywhere"
            role="status"
          >
            {notice}
          </p>
        )}
        {error && (
          <p role="alert" className="mb-4 text-red-700">
            {error}
          </p>
        )}
        {!data && !error && <p>Loading wallet…</p>}
        {data && (
          <>
            {page === "Overview" && (
              <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr]">
                <div className="relative overflow-hidden rounded-2xl bg-linear-to-br from-blue-600 to-indigo-900 p-6 text-white md:col-span-2 xl:col-span-1">
                  <div className="pointer-events-none absolute -right-20 -bottom-20 size-60 rounded-full border-24 border-white/10 ring-24 ring-white/5" />
                  <div className="flex items-center gap-3 text-sm">
                    Available balance
                    <button
                      aria-label={hidden ? "Show balance" : "Hide balance"}
                      onClick={() => hide(!hidden)}
                    >
                      {hidden ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  <div className="my-5 text-3xl font-bold wrap-anywhere">
                    {display(data.balance)}
                  </div>
                  <button
                    className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-semibold text-blue-700"
                    onClick={() => change("Send money")}
                  >
                    <Send size={16} />
                    Send money
                  </button>
                </div>
                {[
                  [1n, "Received", ArrowDownLeft],
                  [-1n, "Sent", ArrowUpRight],
                ].map(([d, label, Icon]) => (
                  <div key={label} className={card}>
                    <Icon
                      className={
                        d > 0
                          ? "mb-4 rounded-full bg-emerald-50 p-2 text-emerald-700"
                          : "mb-4 rounded-full bg-orange-50 p-2 text-orange-700"
                      }
                      size={40}
                    />
                    <p className="text-sm text-slate-600">{label} · All time</p>
                    <p className="mt-2 text-2xl font-bold wrap-anywhere">
                      {display(sum(d))}
                    </p>
                    <p className="mt-2 text-xs text-slate-500">
                      {rows.filter((r) => BigInt(r.amount) * d > 0n).length}{" "}
                      transfers
                    </p>
                  </div>
                ))}
              </div>
            )}
            {page === "Send money" ? (
              <form
                className={card + " grid max-w-xl gap-5 text-sm font-medium"}
                onSubmit={prepare}
              >
                <p>Available balance · {display(data.balance)}</p>
                <label>
                  Recipient email
                  <input
                    required
                    readOnly={!!pending}
                    className={field}
                    type="email"
                    name="email"
                    placeholder="Registered account email"
                  />
                </label>
                <label>
                  Amount in rupees
                  <input
                    required
                    readOnly={!!pending}
                    className={field}
                    name="amount"
                    inputMode="decimal"
                    placeholder="500.00"
                  />
                </label>
                {pending ? (
                  <>
                    <p className="rounded-xl bg-blue-50 p-4 wrap-anywhere">
                      Send {money(pending.amount)} to {pending.email}?
                    </p>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={send}
                      className={action}
                    >
                      {busy ? "Sending…" : "Confirm transfer"}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        review(null);
                        fail("");
                      }}
                    >
                      Edit details
                    </button>
                  </>
                ) : (
                  <button className={action}>Review transfer</button>
                )}
              </form>
            ) : (
              <section className={card}>
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="text-lg font-bold">
                    {page === "Overview" ? "Recent transfers" : "All transfers"}
                  </h2>
                  {page === "Overview" ? (
                    <button
                      onClick={() => change("History")}
                      className="text-sm font-semibold text-blue-700"
                    >
                      View all
                    </button>
                  ) : (
                    <input
                      aria-label="Search by name"
                      placeholder="Search by name"
                      className="max-w-full rounded-lg border border-slate-200 p-2"
                      value={filter}
                      onChange={(e) => search(e.target.value)}
                    />
                  )}
                </div>
                {!shown.length && (
                  <p className="py-10 text-center text-slate-500">
                    {filter ? "No matching transfers." : "No transfers yet."}
                  </p>
                )}
                {shown.map((r) => {
                  const n = BigInt(r.amount),
                    credit = n > 0n;
                  return (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center gap-3 border-b border-slate-100 py-5"
                    >
                      <span className="grid size-10 place-items-center rounded-full bg-blue-50 font-semibold text-blue-700">
                        {r.name.slice(0, 1)}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold wrap-anywhere">{r.name}</p>
                        <p className="text-xs text-slate-500">
                          {new Date(r.date).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <span
                        className={
                          credit
                            ? "font-semibold text-emerald-700"
                            : "font-semibold"
                        }
                      >
                        {credit ? "+" : "−"}
                        {display(credit ? n : -n)}
                      </span>
                    </div>
                  );
                })}
                <p className="mt-5 text-xs text-slate-500">
                  Transfer totals exclude opening credits. Practice wallet
                  activity stays separate.
                </p>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
