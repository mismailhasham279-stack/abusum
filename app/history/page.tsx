"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  History,
  Search,
  Receipt,
  TrendingUp,
  ShoppingBag,
  LayoutDashboard,
  ChefHat,
  Banknote,
  Smartphone,
  Clock,
  Users,
} from "lucide-react";

// ---- Order record — kitchen "Serve Karo" par localStorage "abusum_order_history" me save hota hai ----
type HistoryItem = { name: string; qty: number; price: number };
type HistoryEntry = {
  id: number;
  date: string;
  time: string;
  table: number;
  items: HistoryItem[];
  total: number;
  payment: string;
  status: string;
};

const HISTORY_KEY = "abusum_order_history";

// ---- Sample past orders — asli history khaali ho to ye dikhte hain (demo) ----
const SAMPLE_HISTORY: HistoryEntry[] = [
  {
    id: 5,
    date: "27 Nov 2026",
    time: "7:45 PM",
    table: 5,
    items: [
      { name: "Masala Chai", qty: 2, price: 40 },
      { name: "Cold Coffee", qty: 1, price: 140 },
    ],
    total: 220,
    payment: "UPI",
    status: "Paid",
  },
  {
    id: 4,
    date: "27 Nov 2026",
    time: "1:20 PM",
    table: 2,
    items: [
      { name: "Cutting Chai", qty: 2, price: 20 },
      { name: "Bun Maska", qty: 1, price: 40 },
    ],
    total: 80,
    payment: "Cash on Table",
    status: "Paid",
  },
  {
    id: 3,
    date: "26 Nov 2026",
    time: "8:05 PM",
    table: 7,
    items: [
      { name: "Cappuccino", qty: 1, price: 130 },
      { name: "Cake Slice", qty: 2, price: 100 },
    ],
    total: 330,
    payment: "UPI",
    status: "Served",
  },
  {
    id: 2,
    date: "26 Nov 2026",
    time: "12:40 PM",
    table: 3,
    items: [{ name: "Filter Coffee", qty: 1, price: 50 }],
    total: 50,
    payment: "Cash on Table",
    status: "Paid",
  },
];

const STATUS_FILTERS = ["All", "Served", "Paid"] as const;
const PAYMENT_FILTERS = ["All", "Cash", "UPI", "Card"] as const;

function todayStr(): string {
  return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

function statusBadge(status: string): string {
  if (status === "Paid") return "bg-blue-100 text-blue-800";
  if (status === "Served") return "bg-green-100 text-green-800";
  return "bg-gray-100 text-gray-700";
}

function paymentBadge(payment: string): string {
  if (payment.includes("UPI")) return "bg-amber-100 text-amber-900";
  if (payment.includes("Cash")) return "bg-green-100 text-green-800";
  if (payment.includes("Card")) return "bg-purple-100 text-purple-800";
  return "bg-gray-100 text-gray-700";
}

function paymentIcon(payment: string) {
  if (payment.includes("UPI")) return <Smartphone className="h-4 w-4" />;
  return <Banknote className="h-4 w-4" />;
}

export default function HistoryPage() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const [isSample, setIsSample] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>("All");
  const [paymentFilter, setPaymentFilter] = useState<(typeof PAYMENT_FILTERS)[number]>("All");

  // ---- History load karo — khaali ho to sample dikhao ----
  useEffect(() => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (Array.isArray(parsed) && parsed.length > 0) {
        // Naya order pehle — id (time) ke hisab se sort
        const sorted = [...parsed].sort((a, b) => (b.id || 0) - (a.id || 0));
        setEntries(sorted);
        setIsSample(false);
      } else {
        setEntries(SAMPLE_HISTORY);
        setIsSample(true);
      }
    } catch {
      setEntries(SAMPLE_HISTORY);
      setIsSample(true);
    }
  }, []);

  // ---- Summary cards — upar wale 3 hisaab ----
  const totalOrders = entries.length;
  const totalSales = entries.reduce((s, e) => s + (Number(e.total) || 0), 0);
  const todayOrders = entries.filter((e) => e.date === todayStr()).length;

  // ---- Search + filters — table number ya khane ka naam, status, payment ----
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((e) => {
      if (statusFilter !== "All" && e.status !== statusFilter) return false;
      if (paymentFilter !== "All" && !e.payment.includes(paymentFilter)) return false;
      if (!q) return true;
      if (String(e.table).includes(q)) return true;
      return e.items.some((it) => it.name.toLowerCase().includes(q));
    });
  }, [entries, search, statusFilter, paymentFilter]);

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      {/* ============ HEADER ============ */}
      <header className="bg-gray-900 px-4 py-4 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-2xl font-bold">
              <History className="h-7 w-7 text-amber-600" /> Order History
            </p>
            <p className="mt-1 flex items-center gap-2 text-sm text-gray-400">
              <Clock className="h-4 w-4" /> Poora record — kitne order aaye, konsa item, kitni sales
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/owner"
              className="flex min-h-[44px] items-center gap-2 rounded-full bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900"
            >
              <LayoutDashboard className="h-5 w-5" /> Owner Dashboard
            </Link>
            <Link
              href="/kitchen"
              className="flex min-h-[44px] items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-200"
            >
              <ChefHat className="h-5 w-5" /> Kitchen Display
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {/* ============ SUMMARY CARDS ============ */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-amber-800 p-5 text-white shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingBag className="h-5 w-5" /> Total Orders
            </p>
            <p className="mt-2 text-3xl font-extrabold">{totalOrders}</p>
            <p className="mt-1 text-sm text-amber-100">Ab tak ke total orders</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              <TrendingUp className="h-5 w-5 text-green-600" /> Total Sales
            </p>
            <p className="mt-2 text-3xl font-extrabold">₹ {totalSales.toLocaleString()}</p>
            <p className="mt-1 text-sm text-gray-500">Sab orders ki total sales</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              <Receipt className="h-5 w-5 text-amber-800" /> Aaj ke Orders
            </p>
            <p className="mt-2 text-3xl font-extrabold">{todayOrders}</p>
            <p className="mt-1 text-sm text-gray-500">Aaj — {todayStr()}</p>
          </div>
        </div>

        {/* ============ SEARCH + FILTERS ============ */}
        <div className="mt-8 rounded-2xl bg-white p-5 shadow-md">
          <div className="relative">
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Dhoondo — table number ya khane ka naam (jaise 5 ya Masala Chai)"
              className="w-full rounded-full border-2 border-gray-200 py-3 pl-12 pr-4 font-semibold outline-none focus:border-amber-800"
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-gray-500">Status:</span>
            {STATUS_FILTERS.map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`rounded-full px-4 py-2 text-sm font-bold min-h-[44px] flex items-center ${
                  statusFilter === s ? "bg-amber-800 text-white" : "bg-gray-100 hover:bg-amber-100"
                }`}
              >
                {s === "All" ? "Sab" : s}
              </button>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-gray-500">Payment:</span>
            {PAYMENT_FILTERS.map((p) => (
              <button
                key={p}
                onClick={() => setPaymentFilter(p)}
                className={`rounded-full px-4 py-2 text-sm font-bold min-h-[44px] flex items-center ${
                  paymentFilter === p ? "bg-amber-800 text-white" : "bg-gray-100 hover:bg-amber-100"
                }`}
              >
                {p === "All" ? "Sab" : p}
              </button>
            ))}
          </div>
        </div>

        {/* ============ ORDER LIST — naya order pehle ============ */}
        <div className="mt-8 space-y-4">
          {filtered.length === 0 && (
            <div className="rounded-2xl bg-white p-8 text-center shadow-md">
              <p className="text-lg font-bold text-gray-600">Koi order nahi mila</p>
              <p className="mt-1 text-sm text-gray-500">
                Search ya filter badlo — ya abhi tak koi order serve nahi hua.
              </p>
            </div>
          )}
          {filtered.map((e) => (
            <div key={e.id} className="rounded-2xl bg-white p-6 shadow-md">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-xl font-extrabold">
                    <Users className="h-5 w-5 text-amber-800" /> Table {e.table}
                    <span className="text-sm font-semibold text-gray-400">· Order #{String(e.id).slice(-4)}</span>
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-500">
                    <Clock className="h-4 w-4" /> {e.date} · {e.time}
                  </p>
                </div>
                <div className="flex gap-2">
                  <span className={`rounded-full px-3 py-1 text-sm font-bold ${statusBadge(e.status)}`}>
                    {e.status}
                  </span>
                  <span
                    className={`flex items-center gap-1 rounded-full px-3 py-1 text-sm font-bold ${paymentBadge(e.payment)}`}
                  >
                    {paymentIcon(e.payment)} {e.payment}
                  </span>
                </div>
              </div>

              <ul className="mt-4 space-y-2">
                {e.items.map((it, i) => (
                  <li key={i} className="flex justify-between border-b border-gray-100 pb-2">
                    <span>
                      {it.name} <span className="font-bold text-gray-600">× {it.qty}</span>
                    </span>
                    <span className="font-bold">₹ {(it.price || 0) * it.qty}</span>
                  </li>
                ))}
              </ul>

              <p className="mt-3 flex justify-between text-lg font-extrabold">
                <span>Total</span>
                <span className="text-amber-800">₹ {Number(e.total || 0).toLocaleString()}</span>
              </p>
            </div>
          ))}
        </div>

        {/* ============ DEMO NOTE ============ */}
        {isSample && (
          <p className="mt-8 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">
            Demo note: ye sample orders hain — jab kitchen se koi order serve hoga to asli
            record yahan aayega, aur ye sample chale jayenge.
          </p>
        )}
      </main>
    </div>
  );
}
