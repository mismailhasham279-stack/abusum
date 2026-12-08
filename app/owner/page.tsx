"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  fetchOrdersForOwner,
  isSupabaseConfigured,
  supabaseOrderToHistoryEntry,
} from "../../lib/supabase-orders";
import {
  LayoutDashboard,
  ChefHat,
  Receipt,
  TrendingUp,
  ShoppingBag,
  Wallet,
  Crown,
  Banknote,
  Smartphone,
  CreditCard,
  CheckCircle2,
  Clock,
  Bike,
  UtensilsCrossed,
  History,
} from "lucide-react";

// ---- Order record — kitchen "Serve Karo" par localStorage "abusum_order_history" me save hota hai ----
// Record tab banta hai jab order serve hota hai; payment ke baad status "Paid" ho jata hai.
type HistoryItem = { name: string; qty: number; price: number };
type HistoryEntry = {
  id: number;
  date: string; // "6 Dec 2026"
  time: string; // "6:02 PM"
  table: number;
  mode?: string; // "dine-in" | "takeaway" | "delivery"
  customer?: string;
  items: HistoryItem[];
  total: number;
  payment: string; // "Cash" | "UPI" | "Card" | "Pending"
  status: string; // "Served" | "Paid"
};

const HISTORY_KEY = "abusum_order_history";

function todayStr(): string {
  return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

// ---- History parho — naya order pehle ----
function readHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return [];
    const cleaned = parsed.filter(
      (e: any) => e && typeof e === "object" && Array.isArray(e.items) && typeof e.total === "number"
    ) as HistoryEntry[];
    return [...cleaned].sort((a, b) => (b.id || 0) - (a.id || 0));
  } catch {
    return [];
  }
}

// ---- Payment ka naam aik jaisa karo (Cash / UPI / Card / Pending) ----
function normPayment(p: string): "Cash" | "UPI" | "Card" | "Pending" {
  const s = (p || "").toLowerCase();
  if (s.includes("cash")) return "Cash";
  if (s.includes("upi")) return "UPI";
  if (s.includes("card")) return "Card";
  return "Pending";
}

function normMode(m?: string): "dine-in" | "takeaway" | "delivery" {
  const s = (m || "").toLowerCase();
  if (s === "takeaway") return "takeaway";
  if (s === "delivery") return "delivery";
  return "dine-in";
}

const PAYMENT_META = [
  { method: "Cash" as const, icon: Banknote, color: "bg-green-600" },
  { method: "UPI" as const, icon: Smartphone, color: "bg-amber-800" },
  { method: "Card" as const, icon: CreditCard, color: "bg-blue-600" },
  { method: "Pending" as const, icon: Clock, color: "bg-gray-400" },
];

const MODE_META = [
  { mode: "dine-in" as const, label: "Dine-in", icon: UtensilsCrossed },
  { mode: "takeaway" as const, label: "Takeaway", icon: ShoppingBag },
  { mode: "delivery" as const, label: "Delivery", icon: Bike },
];

export default function OwnerPage() {
  const [entries, setEntries] = useState<HistoryEntry[]>([]);
  const today = todayStr();

  // ---- History har 2 second me dobara parho (live dashboard) ----
  // Supabase connect ho to served/paid orders wahan se (doosre device ke bhi),
  // warna localStorage history (aaj tak jaisa tha).
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      if (isSupabaseConfigured) {
        const rows = await fetchOrdersForOwner();
        if (!alive) return;
        setEntries(rows.map(supabaseOrderToHistoryEntry));
        return;
      }
      setEntries(readHistory());
    };
    refresh();
    const id = setInterval(refresh, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // ============ AAJ KA HISAAB ============
  const todayEntries = entries.filter((e) => e.date === today);
  const todaySales = todayEntries.reduce((s, e) => s + (Number(e.total) || 0), 0);
  const todayOrders = todayEntries.length;
  const avgBill = todayOrders > 0 ? Math.round(todaySales / todayOrders) : 0;
  // Mil gaya = payment ka tareeqa pata hai (Cash/UPI/Card) — status se nahi,
  // kyunke Takeaway/Delivery pehle pay hota hai, record baad me banta hai.
  const paidToday = todayEntries
    .filter((e) => normPayment(e.payment) !== "Pending")
    .reduce((s, e) => s + (Number(e.total) || 0), 0);
  const pendingToday = todaySales - paidToday;

  // ============ ALL TIME (poora record) ============
  const allTimeSales = entries.reduce((s, e) => s + (Number(e.total) || 0), 0);
  const allTimeOrders = entries.length;

  // ============ BEST SELLER (aaj) ============
  const itemMap = new Map<string, { qty: number; revenue: number }>();
  for (const e of todayEntries) {
    for (const it of e.items || []) {
      const prev = itemMap.get(it.name) || { qty: 0, revenue: 0 };
      prev.qty += Number(it.qty) || 0;
      prev.revenue += (Number(it.price) || 0) * (Number(it.qty) || 0);
      itemMap.set(it.name, prev);
    }
  }
  const bestSellers = [...itemMap.entries()]
    .map(([name, v]) => ({ name, qty: v.qty, revenue: v.revenue }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 5);
  const bestSeller = bestSellers[0] || null;
  const maxSellerQty = Math.max(1, ...bestSellers.map((b) => b.qty));

  // ============ PAYMENT METHOD (aaj) ============
  const payments = PAYMENT_META.map((p) => {
    const list = todayEntries.filter((e) => normPayment(e.payment) === p.method);
    return {
      ...p,
      amount: list.reduce((s, e) => s + (Number(e.total) || 0), 0),
      orders: list.length,
    };
  });
  const maxPayment = Math.max(1, ...payments.map((p) => p.amount));

  // ============ MODE (aaj) — Dine-in / Takeaway / Delivery ============
  const modes = MODE_META.map((m) => {
    const list = todayEntries.filter((e) => normMode(e.mode) === m.mode);
    return {
      ...m,
      count: list.length,
      sales: list.reduce((s, e) => s + (Number(e.total) || 0), 0),
    };
  });
  const maxMode = Math.max(1, ...modes.map((m) => m.count));

  // ============ RECENT ORDERS (aakhri 5) ============
  const recent = entries.slice(0, 5);

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      {/* ============ HEADER ============ */}
      <header className="bg-gray-900 px-4 py-4 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-2xl font-bold">
              <LayoutDashboard className="h-7 w-7 text-amber-600" /> Owner Dashboard
            </p>
            <p className="mt-1 flex items-center gap-2 text-sm text-gray-400">
              <Clock className="h-4 w-4" /> Aaj — {today}
            </p>
          </div>
          <div className="flex gap-2">
            <Link
              href="/kitchen"
              className="flex items-center gap-2 rounded-full bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900"
            >
              <ChefHat className="h-5 w-5" /> Kitchen Display
            </Link>
            <Link
              href="/counter"
              className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-200"
            >
              <Receipt className="h-5 w-5" /> Counter
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {/* ============ KOI RECORD NAHI — khaali haal ============ */}
        {entries.length === 0 && (
          <div className="mb-6 rounded-2xl bg-amber-50 p-5 text-center shadow-sm">
            <p className="text-lg font-bold text-amber-900">Abhi tak koi order serve nahi hua</p>
            <p className="mt-1 text-sm text-amber-800">
              Pehla order kitchen se Serve hote hi yahan sales, orders aur best sellers dikhne
              lagenge.
            </p>
          </div>
        )}

        {/* ============ 1. STAT CARDS (aaj) ============ */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl bg-amber-800 p-5 text-white shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <TrendingUp className="h-5 w-5" /> Aaj ki Sales
            </p>
            <p className="mt-2 text-3xl font-extrabold">₹ {todaySales.toLocaleString()}</p>
            <p className="mt-1 text-sm text-amber-100">
              Mil gaya: ₹ {paidToday.toLocaleString()} · Baqi: ₹ {pendingToday.toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              <ShoppingBag className="h-5 w-5 text-amber-800" /> Orders
            </p>
            <p className="mt-2 text-3xl font-extrabold">{todayOrders}</p>
            <p className="mt-1 text-sm text-gray-500">Aaj ke total orders</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              <Wallet className="h-5 w-5 text-green-600" /> Average Bill
            </p>
            <p className="mt-2 text-3xl font-extrabold">₹ {avgBill}</p>
            <p className="mt-1 text-sm text-gray-500">Har order par ausat</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              <Crown className="h-5 w-5 text-yellow-500" /> Best Seller
            </p>
            <p className="mt-2 text-2xl font-extrabold">{bestSeller ? bestSeller.name : "—"}</p>
            <p className="mt-1 text-sm text-gray-500">
              {bestSeller ? `${bestSeller.qty} sold aaj` : "Aaj abhi tak koi sale nahi"}
            </p>
          </div>
        </div>

        {/* ============ ALL TIME LINE ============ */}
        <p className="mt-4 text-center text-sm font-semibold text-gray-500">
          All time record: ₹ {allTimeSales.toLocaleString()} · {allTimeOrders} orders
        </p>

        {/* ============ 2. SALES BY PAYMENT METHOD (aaj) ============ */}
        <section className="mt-8 rounded-2xl bg-white p-6 shadow-md">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Wallet className="h-7 w-7 text-amber-800" /> Sales by Payment Method
          </h2>
          <p className="mt-1 text-gray-600">
            Pending matlab: khana serve ho gaya, payment abhi baqi hai (dine-in, baad me pay hota
            hai).
          </p>
          <div className="mt-5 space-y-5">
            {payments.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.method}>
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-2 font-bold">
                      <Icon className="h-5 w-5 text-gray-600" /> {p.method}
                      <span className="rounded-full bg-gray-100 px-3 py-0.5 text-xs font-bold text-gray-600">
                        {p.orders} orders
                      </span>
                    </p>
                    <p className="text-lg font-extrabold text-amber-800">
                      ₹ {p.amount.toLocaleString()}
                    </p>
                  </div>
                  <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full ${p.color}`}
                      style={{ width: `${Math.round((p.amount / maxPayment) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-5 flex justify-between border-t pt-4 text-lg font-bold">
            <span>Total (aaj)</span>
            <span className="text-amber-800">₹ {todaySales.toLocaleString()}</span>
          </p>
        </section>

        {/* ============ 3. BEST SELLERS (aaj) ============ */}
        <section className="mt-10 rounded-2xl bg-white p-6 shadow-md">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Crown className="h-7 w-7 text-amber-800" /> Best Sellers
          </h2>
          <p className="mt-1 text-gray-600">Aaj sab se zyada kya bik raha hai.</p>
          {bestSellers.length === 0 ? (
            <p className="mt-5 rounded-2xl bg-gray-50 p-4 text-center font-semibold text-gray-500">
              Aaj abhi tak koi sale nahi — pehla order serve hote hi yahan dikhega.
            </p>
          ) : (
            <div className="mt-5 space-y-5">
              {bestSellers.map((b, i) => (
                <div key={b.name}>
                  <div className="flex items-center justify-between">
                    <p className="font-bold">
                      <span className="mr-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-100 text-sm font-extrabold text-amber-900">
                        {i + 1}
                      </span>
                      {b.name}
                      <span className="ml-2 text-sm font-semibold text-gray-500">
                        {b.qty} sold
                      </span>
                    </p>
                    <p className="font-extrabold text-amber-800">
                      ₹ {b.revenue.toLocaleString()}
                    </p>
                  </div>
                  <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full rounded-full bg-amber-800"
                      style={{ width: `${Math.round((b.qty / maxSellerQty) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ============ 4. ORDERS BY MODE (aaj) ============ */}
        <section className="mt-10 rounded-2xl bg-white p-6 shadow-md">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <CheckCircle2 className="h-7 w-7 text-amber-800" /> Orders by Mode
          </h2>
          <p className="mt-1 text-gray-600">Dine-in, Takeaway aur Delivery — aaj kitne, kitne ki sale.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {modes.map((m) => {
              const Icon = m.icon;
              return (
                <div key={m.mode} className="rounded-2xl bg-gray-50 p-4">
                  <p className="flex items-center gap-2 font-bold">
                    <Icon className="h-5 w-5 text-gray-600" /> {m.label}
                  </p>
                  <p className="mt-2 text-3xl font-extrabold">{m.count}</p>
                  <p className="mt-1 font-bold text-amber-800">₹ {m.sales.toLocaleString()}</p>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-200">
                    <div
                      className="h-full rounded-full bg-amber-800"
                      style={{ width: `${Math.round((m.count / maxMode) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ============ 5. RECENT ORDERS ============ */}
        <section className="mt-10 rounded-2xl bg-white p-6 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-2xl font-bold">
              <History className="h-7 w-7 text-amber-800" /> Recent Orders
            </h2>
            <Link
              href="/history"
              className="rounded-full bg-amber-800 px-4 py-2 text-sm font-bold text-white hover:bg-amber-900"
            >
              See Full History →
            </Link>
          </div>
          {recent.length === 0 ? (
            <p className="mt-5 rounded-2xl bg-gray-50 p-4 text-center font-semibold text-gray-500">
              Abhi tak koi order nahi — pehla order serve hote hi yahan dikhega.
            </p>
          ) : (
            <div className="mt-5 space-y-3">
              {recent.map((e) => (
                <div
                  key={e.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-gray-50 p-4"
                >
                  <div>
                    <p className="font-bold">
                      {e.mode && normMode(e.mode) !== "dine-in"
                        ? `${normMode(e.mode) === "takeaway" ? "Takeaway" : "Delivery"}`
                        : `Table ${e.table}`}{" "}
                      <span className="font-semibold text-gray-500">
                        · {e.date} · {e.time}
                      </span>
                    </p>
                    <p className="mt-1 text-sm text-gray-600">
                      {(e.items || []).map((it) => `${it.name} × ${it.qty}`).join(", ")}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold text-amber-800">
                      ₹ {Number(e.total || 0).toLocaleString()}
                    </p>
                    <span
                      className={`mt-1 inline-block rounded-full px-3 py-0.5 text-xs font-bold ${
                        normPayment(e.payment) !== "Pending"
                          ? "bg-green-100 text-green-700"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {normPayment(e.payment) !== "Pending" ? `Paid · ${e.payment}` : "Pending"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ============ NOTE — record kaise banta hai ============ */}
        <p className="mt-10 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">
          Record tab banta hai jab kitchen &ldquo;Serve Karo&rdquo; dabata hai. Dine-in ka payment
          baad me hota hai — tab tak &ldquo;Pending&rdquo; dikhega, payment ke baad &ldquo;Paid&rdquo; ho
          jata hai.
        </p>
      </main>
    </div>
  );
}
