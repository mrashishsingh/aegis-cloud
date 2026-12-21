import { useState, useEffect, useContext, useCallback } from "react";
import {
  ShieldCheck,
  Users,
  Lock,
  ArrowLeftRight,
  RefreshCw,
  LogOut,
} from "lucide-react";
import { auth } from "../services/auth";
import { Session } from "../services/session";
import { useNavigate } from "react-router-dom";

function inr(value) {
  const p = BigInt(value);
  return (
    "₹" +
    (p / 100n).toLocaleString("en-IN") +
    "." +
    (p % 100n).toString().padStart(2, "0")
  );
}
export default function Admin() {
  const { user, refresh, setUser } = useContext(Session);
  const navigate = useNavigate();
  const [report, show] = useState(null),
    [tab, select] = useState("Users"),
    [query, search] = useState("");
  const [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const load = useCallback(async () => {
    try {
      show(await auth("admin"));
      fail("");
    } catch (e) {
      show(null);
      fail(e.message);
      await refresh();
    }
  }, [refresh]);
  useEffect(() => {
    load();
  }, [load]);
  async function toggle(row) {
    if (
      !window.confirm(
        (row.frozen ? "Resume" : "Pause") +
          " incoming and outgoing transfers for " +
          row.email +
          "?",
      )
    )
      return;
    lock(true);
    try {
      await auth("admin/freeze", { id: row.id, frozen: !row.frozen });
      await load();
    } catch (e) {
      fail(e.message);
      await refresh();
    } finally {
      lock(false);
    }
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
  const accounts = report?.users || [];
  const tabs = {
    Users: accounts,
    Transfers: report?.transfers || [],
    "Audit log": report?.events || [],
  };
  const rows = tabs[tab].filter((r) =>
    Object.values(r)
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between p-5">
          <div className="flex items-center gap-2 text-xl font-bold">
            <ShieldCheck className="text-blue-600" />
            Aegis Cloud
          </div>
          <button className="flex items-center gap-2 text-sm" onClick={logout}>
            <LogOut size={17} />
            Log out
          </button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-9">
        <div className="mb-7 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold tracking-widest text-blue-700">
              ADMINISTRATION
            </p>
            <h1 className="my-2 text-3xl font-bold tracking-tight">
              Wallet management
            </h1>
            <p className="text-sm text-slate-500 wrap-anywhere">{user.email}</p>
          </div>
          <button
            disabled={busy}
            className="rounded-xl border border-slate-200 bg-white p-3"
            aria-label="Refresh report"
            onClick={load}
          >
            <RefreshCw size={18} />
          </button>
        </div>
        {error && (
          <p role="alert" className="mb-5 text-red-700">
            {error}
          </p>
        )}
        {report ? (
          <>
            <div className="mb-7 grid gap-4 sm:grid-cols-3">
              {[
                [Users, "Customer wallets", accounts.length],
                [
                  Lock,
                  "Frozen wallets",
                  accounts.filter((a) => a.frozen).length,
                ],
                [ArrowLeftRight, "Completed transfers", report.count],
              ].map(([Icon, title, n], i) => (
                <div
                  key={title}
                  className={
                    "rounded-2xl border border-slate-200 p-6 " +
                    (i
                      ? "bg-white"
                      : "bg-linear-to-br from-blue-600 to-indigo-900 text-white")
                  }
                >
                  <div className="flex items-center justify-between text-sm font-medium">
                    {title}
                    <Icon size={22} />
                  </div>
                  <p className="mt-5 text-3xl font-bold">{n}</p>
                </div>
              ))}
            </div>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <nav className="flex flex-wrap gap-1 text-sm font-semibold">
                  {Object.keys(tabs).map((t) => (
                    <button
                      key={t}
                      onClick={() => {
                        select(t);
                        search("");
                      }}
                      className={
                        "rounded-lg px-3 py-2 " +
                        (t === tab
                          ? "bg-blue-50 text-blue-700"
                          : "text-slate-600")
                      }
                    >
                      {t}
                    </button>
                  ))}
                </nav>
                <input
                  aria-label="Search records"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                  placeholder="Search records"
                  className="w-full rounded-xl border border-slate-200 px-4 py-2 sm:w-64"
                />
              </div>
              <p className="my-5 text-sm text-slate-500">
                {tab === "Users"
                  ? "Freezing blocks transfers in both directions. Users can still log in."
                  : "Showing up to 100 recent records."}
              </p>
              {rows.length === 0 && (
                <p className="py-8 text-center text-slate-500">
                  No matching records
                </p>
              )}
              {rows.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 py-4 text-sm"
                >
                  {tab === "Users" ? (
                    <>
                      <div className="min-w-0 flex-auto wrap-anywhere">
                        <h3 className="font-semibold">{r.name}</h3>
                        <p className="text-slate-500">{r.email}</p>
                      </div>
                      <span className="font-semibold">{inr(r.balance)}</span>
                      <span
                        className={
                          r.frozen ? "text-orange-700" : "text-emerald-700"
                        }
                      >
                        {r.frozen ? "Frozen" : "Active"}
                      </span>
                      <button
                        disabled={busy}
                        onClick={() => toggle(r)}
                        className="w-24 rounded-lg border border-slate-200 p-2 font-semibold text-blue-700 hover:bg-blue-50"
                      >
                        {r.frozen ? "Unfreeze" : "Freeze"}
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="min-w-0 wrap-anywhere">
                        <p className="font-semibold">
                          {tab === "Transfers"
                            ? r.sender + " → " + r.recipient
                            : r.actor || "System"}
                        </p>
                        <p className="mt-1 text-slate-500">
                          {new Date(r.at).toLocaleString("en-IN")}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {tab === "Transfers" ? r.id : r.event}
                        </p>
                      </div>
                      {tab === "Transfers" && <strong>{inr(r.amount)}</strong>}
                    </>
                  )}
                </div>
              ))}
            </section>
          </>
        ) : (
          !error && <p>Loading report…</p>
        )}
      </main>
    </>
  );
}
