import { Send, ChartLine, History } from "lucide-react";

const items = [
  [Send, "Practice transfers", "Choose a sample recipient and send a whole-rupee amount within your balance."],
  [ChartLine, "Balance trends", "Switch between seven days and thirty days. Point to the chart to see a daily balance."],
  [History, "Transaction history", "Check each payment against your balance. Green amounts show incoming funds."],
];

export default function Features() {
  return <section id="features" className="mx-auto max-w-6xl px-5 py-20">
    <h2 className="mb-10 text-4xl font-bold tracking-tight">Inside your wallet</h2>
    <div className="grid gap-6 md:grid-cols-3">
      {items.map(([Icon,title,text]) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-7">
        <Icon className="mb-6 rounded-xl bg-blue-50 p-3 text-blue-600" size={48}/>
        <h3 className="text-xl font-semibold">{title}</h3>
        <p className="mt-3 leading-7 text-slate-600">{text}</p>
      </article>)}
    </div>
  </section>;
}
