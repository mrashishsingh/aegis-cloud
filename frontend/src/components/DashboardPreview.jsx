import { useState } from "react";
import { AreaChart, Area, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownLeft, ArrowUpRight, Eye, EyeOff } from "lucide-react";

const money = value => "₹" + value.toLocaleString("en-IN");
const history = [31200,32000,31700,34200,33400,35900,38700,36800,39100,40200,39500,41000,39800,41900,43200,41700,43900,43500,45700,43300,44900,46100,45300,47000,46200,48100,46800,49300,48050,48650];

export default function DashboardPreview({ payments = [] }) {
  const [period, setPeriod] = useState(7);
  const [hidden, setHidden] = useState(false);
  const balance = 48650 - payments.reduce((sum, item) => sum + item.amount, 0);
  const data = history.slice(-period).map((value, i) => ({
    day: i === period - 1 ? "Today" : (period - i - 1) + "d ago",
    balance: i === period - 1 ? balance : value,
  }));
  const rows = [...payments, {name:"Riya Sharma", amount:-600}, {name:"Metro pass", amount:1250}];
  return <article className="min-w-0 rounded-3xl border border-blue-100 bg-white p-5 shadow-xl shadow-blue-900/10 sm:p-8">
    <div className="flex items-center justify-between">
      <span className="text-sm text-slate-600">Available balance</span>
      <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">Demo INR</span>
    </div>
    <div className="my-2 flex items-center gap-3 text-4xl font-bold tracking-tight" aria-live="polite">
      {hidden ? "••••••" : money(balance)}
      <button aria-label={hidden ? "Show balance" : "Hide balance"} onClick={() => setHidden(!hidden)} className="text-slate-500">
        {hidden ? <EyeOff size={19}/> : <Eye size={19}/>}
      </button>
    </div>
    <div className="mt-6 flex items-center justify-between text-sm">
      <strong>Balance history</strong>
      <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
        {[7,30].map(n => <button key={n} aria-pressed={period === n} onClick={() => setPeriod(n)}
          className={"rounded-md px-3 py-1 text-xs font-semibold " + (period === n ? "bg-white text-blue-700 shadow-sm" : "text-slate-600")}>{n}D</button>)}
      </div>
    </div>
    <div className="my-3 h-40">
      {hidden ? <div className="grid h-full place-items-center text-slate-500">Balance hidden</div> :
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{top:12,left:5,right:5,bottom:0}}>
            <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563eb" stopOpacity={0.28}/>
              <stop offset="100%" stopColor="#2563eb" stopOpacity={0}/>
            </linearGradient></defs>
            <XAxis dataKey="day" ticks={[data[0].day, data[Math.floor(period/2)].day, "Today"]} tickLine={false} axisLine={false} fontSize={11}/>
            <YAxis hide domain={["dataMin - 500","dataMax + 500"]}/>
            <Tooltip formatter={value => [money(value), "Balance"]}/>
            <Area type="monotone" dataKey="balance" stroke="#2563eb" strokeWidth={3} fill="url(#sky)" animationDuration={450}/>
          </AreaChart>
        </ResponsiveContainer>}
    </div>
    <h2 className="border-t border-slate-100 pt-5 font-semibold">Recent activity</h2>
    {rows.map(({name,amount}, i) => <div key={i} className="mt-4 flex items-center gap-3 text-sm">
      {amount < 0 ? <ArrowDownLeft className="rounded-full bg-emerald-50 p-2 text-emerald-700" size={36}/> :
        <ArrowUpRight className="rounded-full bg-blue-50 p-2 text-blue-700" size={36}/>}
      <span className="flex-1 font-medium">{name}</span>
      <span className={amount < 0 ? "font-semibold text-emerald-700" : "font-semibold"}>
        {hidden ? "••••" : (amount < 0 ? "+" : "−") + money(Math.abs(amount))}
      </span>
    </div>)}
  </article>;
}
