import { Session } from "../services/session";
import { useContext } from "react";
import { ShieldCheck, Menu, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";

export default function Navbar() {
  const { user } = useContext(Session);
  const [open, setOpen] = useState(false);
  return (
    <header className="relative z-20 border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link
          to="/"
          className="flex items-center gap-2 text-xl font-bold tracking-tight"
        >
          <ShieldCheck className="text-blue-600" size={32} />
          <span>
            Aegis <span className="text-blue-600">Cloud</span>
          </span>
        </Link>
        <button
          className="md:hidden"
          aria-label="Toggle menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
        <div
          onClick={() => setOpen(false)}
          className={
            (open ? "flex" : "hidden") +
            " absolute inset-x-0 top-full flex-col gap-6 bg-white p-6 text-sm font-medium shadow-lg md:static md:flex md:flex-row md:items-center md:p-0 md:shadow-none"
          }
        >
          <a href="/#features" className="hover:text-blue-600">
            Features
          </a>
          <a href="/#security" className="hover:text-blue-600">
            Security
          </a>
          <Link to="/demo" className="hover:text-blue-600">
            Demo wallet
          </Link>
          {user ? (
            <Link
              className="rounded-xl bg-blue-600 px-5 py-3 text-white"
              to="/dashboard"
            >
              My wallet
            </Link>
          ) : (
            <>
              <Link to="/login" className="md:ml-8">
                Log in
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-blue-600 px-5 py-3 text-center text-white hover:bg-blue-700"
              >
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}
