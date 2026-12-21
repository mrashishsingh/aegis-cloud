import { useState, useContext } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, ShieldCheck, ArrowLeft } from "lucide-react";
import { auth } from "../services/auth";
import { Session } from "../services/session";

const field =
  "mt-2 block w-full rounded-xl border border-slate-300 bg-white p-3 text-base font-normal outline-blue-600";
export default function AuthForm({ register = false }) {
  const [show, toggle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { refresh } = useContext(Session);
  const { state } = useLocation();
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const { fullName, email, password, confirm } = Object.fromEntries(
      new FormData(event.currentTarget),
    );
    setError("");
    if (register && !fullName.trim()) return setError("Enter your name.");
    if (register && confirm !== password)
      return setError("Passwords must match.");
    if (new TextEncoder().encode(password).length > 72)
      return setError("Password exceeds 72 bytes. Try a shorter one.");
    setBusy(true);
    try {
      if (register) {
        await auth("register", { fullName, email, password });
        navigate("/login", { replace: true, state: { created: true, email } });
      } else {
        await auth("login", { email, password });
        if (!(await refresh()))
          throw new Error(
            "Sign-in could not be verified. Allow cookies and retry.",
          );
        navigate("/dashboard", { replace: true });
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto grid min-h-screen max-w-6xl items-center gap-8 p-5 lg:grid-cols-2 lg:gap-16">
      <section className="relative hidden h-[85vh] max-h-190 min-h-130 flex-col justify-between overflow-hidden rounded-[36px] bg-linear-to-br from-blue-800 via-blue-600 to-indigo-900 p-12 text-white lg:flex">
        <Link to="/" className="flex items-center gap-2 text-xl font-bold">
          <ShieldCheck size={34} /> Aegis Cloud
        </Link>
        <div className="relative z-10">
          <p className="mb-5 text-xs font-semibold tracking-[.22em] text-blue-100">
            PERSONAL WALLET
          </p>
          <h2 className="text-5xl font-bold leading-tight tracking-tight">
            Your wallet,
            <br />
            your own space.
          </h2>
          <p className="mt-5 max-w-xs leading-7 text-blue-100">
            Your account starts at ₹0. Use the separate practice wallet to try a
            transfer with sample funds.
          </p>
        </div>
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 w-full"
          viewBox="0 0 500 280"
        >
          {Array.from({ length: 20 }, (_, i) => (
            <path
              key={i}
              d={`M-20 ${110 + i * 8} Q 130 ${370 - i * 7} 300 ${165 + i * 4} T 560 ${10 + i * 7}`}
              fill="none"
              stroke="white"
              opacity=".22"
            />
          ))}
        </svg>
        <Link
          className="relative flex items-center gap-2 font-semibold"
          to="/demo"
        >
          Explore the demo <ArrowRight size={18} />
        </Link>
      </section>
      <section className="mx-auto w-full max-w-md py-5">
        <Link
          to="/"
          className="mb-7 inline-flex items-center gap-2 text-sm text-slate-600"
        >
          <ArrowLeft size={16} /> Back to Aegis Cloud
        </Link>
        <h1 className="text-4xl font-bold tracking-tight">
          {register ? "Create your account" : "Welcome back"}
        </h1>
        <p className="mt-3 text-slate-600">
          {register
            ? "Use fictional details for this local project."
            : "Log in to view your wallet balance."}
        </p>
        {!register && state?.created && (
          <p
            role="status"
            className="mt-5 rounded-lg bg-emerald-50 p-3 text-emerald-800"
          >
            Account created. Log in to continue.
          </p>
        )}
        <form
          onSubmit={submit}
          className="mt-7 grid gap-4 text-sm font-semibold"
        >
          {register && (
            <label>
              Full name
              <input
                className={field}
                name="fullName"
                autoComplete="name"
                required
                maxLength={100}
              />
            </label>
          )}
          <label>
            Email address
            <input
              className={field}
              name="email"
              autoComplete="email"
              type="email"
              defaultValue={state?.email || ""}
              required
              maxLength={254}
            />
          </label>
          <div className="relative">
            <label>
              Password
              <input
                className={field + " pr-12"}
                name="password"
                autoComplete={register ? "new-password" : "current-password"}
                required
                type={show ? "text" : "password"}
                minLength={12}
              />
            </label>
            <button
              className="absolute right-4 bottom-4 text-slate-500"
              type="button"
              aria-label={show ? "Hide password" : "Show password"}
              onClick={() => toggle(!show)}
            >
              {show ? <EyeOff size={19} /> : <Eye size={19} />}
            </button>
          </div>
          {register && (
            <>
              <p className="text-xs font-normal text-slate-600">
                Use at least 12 characters and at most 72 bytes.
              </p>
              <label>
                Confirm password
                <input
                  className={field}
                  name="confirm"
                  autoComplete="new-password"
                  required
                  type={show ? "text" : "password"}
                />
              </label>
            </>
          )}
          {error && (
            <p className="text-red-700" role="alert">
              {error}
            </p>
          )}
          <button
            disabled={busy}
            className="mt-2 flex justify-center gap-3 rounded-xl bg-blue-600 p-4 text-base text-white hover:bg-blue-700 disabled:opacity-60"
          >
            {busy ? "Please wait…" : register ? "Create account" : "Log in"}{" "}
            <ArrowRight size={20} />
          </button>
        </form>
        <p className="mt-6 text-center text-sm">
          {register ? "Already registered? " : "New to Aegis Cloud? "}
          <Link
            className="font-semibold text-blue-700"
            to={register ? "/login" : "/register"}
          >
            {register ? "Log in" : "Sign up"}
          </Link>
        </p>
      </section>
    </main>
  );
}
