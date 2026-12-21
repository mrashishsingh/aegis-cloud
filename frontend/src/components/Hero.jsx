import { Link } from "react-router-dom";
import { ArrowRight, Wallet } from "lucide-react";
import DashboardPreview from "./DashboardPreview";

export default function Hero() {
  return (
    <section className="bg-linear-to-br from-white via-blue-50 to-indigo-100">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-14 lg:grid-cols-2 lg:py-24">
        <div>
          <p className="mb-6 flex items-center gap-2 text-xs font-bold tracking-widest text-blue-700">
            <Wallet size={18} /> DIGITAL WALLET DEMO
          </p>
          <h1 className="text-5xl font-bold leading-[1.06] tracking-tight sm:text-6xl lg:text-7xl">
            Send money.
            <br />
            <span className="text-blue-600">
              See where
              <br />
              it goes.
            </span>
          </h1>
          <p className="my-7 max-w-md text-lg leading-8 text-slate-600">
            Try a transfer, check your balance and follow every rupee in a
            practice wallet. No bank account required.
          </p>
          <div className="flex flex-wrap items-center gap-5 font-semibold">
            <Link
              to="/demo"
              className="flex items-center gap-3 rounded-xl bg-blue-600 px-6 py-4 text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700 motion-safe:hover:-translate-y-1"
            >
              Try the wallet <ArrowRight size={19} />
            </Link>
            <a href="#features" className="text-blue-700 hover:underline">
              Explore features
            </a>
          </div>
        </div>
        <DashboardPreview />
      </div>
    </section>
  );
}
