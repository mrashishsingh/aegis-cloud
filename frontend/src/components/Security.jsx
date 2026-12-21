import { ShieldCheck } from "lucide-react";

export default function Security() {
  return <section id="security" className="bg-blue-50">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6 px-5 py-14">
      <ShieldCheck size={60} className="text-blue-600"/>
      <div className="max-w-2xl">
        <h2 className="text-2xl font-bold">Security in the demo</h2>
        <p className="mt-3 leading-7 text-slate-600">All funds and recipients are fictional. Use the eye icon to hide amounts when sharing your screen. The demo never asks for a bank PIN, card number or OTP.</p>
      </div>
    </div>
  </section>;
}
