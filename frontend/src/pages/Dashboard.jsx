import { useState } from "react";
import Navbar from "../components/Navbar";
import DashboardPreview from "../components/DashboardPreview";

export default function Dashboard() {
  const [payments, setPayments] = useState([]);
  const [message, setMessage] = useState("");
  function send(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const amount = Number(form.elements.amount.value);
    const name = form.elements.recipient.value;
    const available = 48650 - payments.reduce((total,p) => total + p.amount, 0);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > available) {
      setMessage("Enter a whole number of rupees within your available balance.");
      return;
    }
    setPayments([{name,amount}, ...payments]);
    setMessage("Sent ₹" + amount.toLocaleString("en-IN") + " to " + name + " in the demo.");
    form.reset();
  }
  return <>
    <Navbar />
    <main className="mx-auto grid max-w-6xl items-start gap-10 px-5 py-14 lg:grid-cols-2">
      <div>
        <h1 className="text-4xl font-bold tracking-tight">Practice a transfer</h1>
        <p className="my-5 text-slate-600">Funds are simulated. Leaving this page or refreshing resets the wallet.</p>
        <form onSubmit={send} className="grid gap-5">
          <label>Recipient
            <select name="recipient" className="mt-2 block w-full rounded-xl border border-slate-300 bg-white p-3">
              <option>Riya Sharma</option><option>Aman Kumar</option><option>Neha Singh</option>
            </select>
          </label>
          <label>Amount in rupees
            <input required type="number" min="1" step="1" name="amount" placeholder="500" className="mt-2 block w-full rounded-xl border border-slate-300 bg-white p-3"/>
          </label>
          <button className="rounded-xl bg-blue-600 py-4 font-semibold text-white hover:bg-blue-700">Send demo funds</button>
        </form>
        <p role="status" className="my-4 font-medium">{message}</p>
        <button className="text-blue-700 underline" onClick={() => {setPayments([]);setMessage("Wallet reset.");}}>Reset wallet</button>
      </div>
      <DashboardPreview payments={payments} />
    </main>
  </>;
}
