"use client";
import Link from "next/link";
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
  Users,
  CheckCircle2,
  Clock,
  BellRing,
  Check,
} from "lucide-react";

// ---- Aaj ka hisaab (sample — Supabase lagne ke baad asli sales aayengi) ----
const STATS = {
  totalSales: 2520,
  totalOrders: 30,
  avgBill: 84,
  bestSeller: "Masala Chai",
  bestSellerSold: 14,
};

// ---- Payment method ke hisaab se sales (sample) ----
const PAYMENTS = [
  { method: "Cash", amount: 860, orders: 11, icon: Banknote, color: "bg-green-600" },
  { method: "UPI", amount: 1240, orders: 14, icon: Smartphone, color: "bg-amber-800" },
  { method: "Card", amount: 420, orders: 5, icon: CreditCard, color: "bg-blue-600" },
];

// ---- Best sellers — top 5 (sample) ----
const BEST_SELLERS = [
  { name: "Masala Chai", qty: 14, revenue: 560 },
  { name: "Cutting Chai", qty: 12, revenue: 240 },
  { name: "Filter Coffee", qty: 9, revenue: 450 },
  { name: "Cappuccino", qty: 8, revenue: 1040 },
  { name: "Bun Maska", qty: 10, revenue: 400 },
];

// ---- Orders by status (sample) ----
const STATUS = [
  { label: "Received", count: 2, icon: Receipt, pill: "bg-blue-100 text-blue-800", bar: "bg-blue-500" },
  { label: "Preparing", count: 3, icon: ChefHat, pill: "bg-amber-100 text-amber-800", bar: "bg-amber-500" },
  { label: "Ready", count: 1, icon: BellRing, pill: "bg-green-100 text-green-800", bar: "bg-green-500" },
  { label: "Served", count: 12, icon: Check, pill: "bg-gray-200 text-gray-700", bar: "bg-gray-500" },
];

// ---- Tables (sample) ----
const TABLES = [
  { n: 1, occupied: false, bill: 0 },
  { n: 2, occupied: true, bill: 1450 },
  { n: 3, occupied: false, bill: 0 },
  { n: 4, occupied: false, bill: 0 },
  { n: 5, occupied: true, bill: 820 },
  { n: 6, occupied: false, bill: 0 },
  { n: 7, occupied: false, bill: 0 },
  { n: 8, occupied: false, bill: 0 },
];

export default function OwnerPage() {
  const maxPayment = Math.max(...PAYMENTS.map((p) => p.amount));
  const maxSellerQty = Math.max(...BEST_SELLERS.map((b) => b.qty));
  const maxStatus = Math.max(...STATUS.map((s) => s.count));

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
              <Clock className="h-4 w-4" /> Aaj — 25 Nov 2026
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
        {/* ============ 1. STAT CARDS ============ */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl bg-amber-800 p-5 text-white shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <TrendingUp className="h-5 w-5" /> Aaj ki Sales
            </p>
            <p className="mt-2 text-3xl font-extrabold">₹ {STATS.totalSales.toLocaleString()}</p>
            <p className="mt-1 text-sm text-amber-100">Aaj — 25 Nov 2026</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              <ShoppingBag className="h-5 w-5 text-amber-800" /> Orders
            </p>
            <p className="mt-2 text-3xl font-extrabold">{STATS.totalOrders}</p>
            <p className="mt-1 text-sm text-gray-500">Aaj ke total orders</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              <Wallet className="h-5 w-5 text-green-600" /> Average Bill
            </p>
            <p className="mt-2 text-3xl font-extrabold">₹ {STATS.avgBill}</p>
            <p className="mt-1 text-sm text-gray-500">Har order par ausat</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              <Crown className="h-5 w-5 text-yellow-500" /> Best Seller
            </p>
            <p className="mt-2 text-2xl font-extrabold">{STATS.bestSeller}</p>
            <p className="mt-1 text-sm text-gray-500">{STATS.bestSellerSold} sold aaj</p>
          </div>
        </div>

        {/* ============ 2. SALES BY PAYMENT METHOD ============ */}
        <section className="mt-10 rounded-2xl bg-white p-6 shadow-md">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Wallet className="h-7 w-7 text-amber-800" /> Sales by Payment Method
          </h2>
          <div className="mt-5 space-y-5">
            {PAYMENTS.map((p) => {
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
                    <p className="text-lg font-extrabold text-amber-800">₹ {p.amount.toLocaleString()}</p>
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
            <span>Total</span>
            <span className="text-amber-800">₹ {STATS.totalSales.toLocaleString()}</span>
          </p>
        </section>

        {/* ============ 3. BEST SELLERS ============ */}
        <section className="mt-10 rounded-2xl bg-white p-6 shadow-md">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Crown className="h-7 w-7 text-amber-800" /> Best Sellers
          </h2>
          <p className="mt-1 text-gray-600">Aaj sab se zyada kya bik raha hai.</p>
          <div className="mt-5 space-y-5">
            {BEST_SELLERS.map((b, i) => (
              <div key={b.name}>
                <div className="flex items-center justify-between">
                  <p className="font-bold">
                    <span className="mr-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-100 text-sm font-extrabold text-amber-900">
                      {i + 1}
                    </span>
                    {b.name}
                    <span className="ml-2 text-sm font-semibold text-gray-500">{b.qty} sold</span>
                  </p>
                  <p className="font-extrabold text-amber-800">₹ {b.revenue.toLocaleString()}</p>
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
        </section>

        {/* ============ 4. ORDERS BY STATUS ============ */}
        <section className="mt-10 rounded-2xl bg-white p-6 shadow-md">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <CheckCircle2 className="h-7 w-7 text-amber-800" /> Orders by Status
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STATUS.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.label} className="rounded-2xl bg-gray-50 p-4">
                  <p className="flex items-center gap-2 font-bold">
                    <Icon className="h-5 w-5 text-gray-600" /> {s.label}
                  </p>
                  <p className="mt-2 text-3xl font-extrabold">{s.count}</p>
                  <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-bold ${s.pill}`}>
                    {s.count} order{s.count === 1 ? "" : "s"}
                  </span>
                  <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-gray-200">
                    <div
                      className={`h-full rounded-full ${s.bar}`}
                      style={{ width: `${Math.round((s.count / maxStatus) * 100)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ============ 5. TABLES OVERVIEW ============ */}
        <section className="mt-10">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Users className="h-7 w-7 text-amber-800" /> Tables Overview
          </h2>
          <p className="mt-1 text-gray-600">Konsi table par customer hai, aur bill kitna hai.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TABLES.map((t) => (
              <div
                key={t.n}
                className={`rounded-2xl border-2 p-5 text-center shadow-sm ${
                  t.occupied ? "border-amber-600 bg-amber-50" : "border-gray-200 bg-white"
                }`}
              >
                <p className="text-2xl font-extrabold">Table {t.n}</p>
                {t.occupied ? (
                  <>
                    <p className="mt-2 inline-block rounded-full bg-amber-800 px-3 py-1 text-sm font-bold text-white">
                      Occupied
                    </p>
                    <p className="mt-2 text-lg font-bold text-amber-800">₹ {t.bill}</p>
                    <p className="text-sm text-gray-500">Current bill</p>
                  </>
                ) : (
                  <p className="mt-2 inline-block rounded-full bg-green-100 px-3 py-1 text-sm font-bold text-green-700">
                    Free
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* ============ DEMO NOTE ============ */}
        <p className="mt-10 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">
          Demo note: abhi sample data hai — Supabase lagne ke baad asli sales yahan dikhengi.
        </p>
      </main>
    </div>
  );
}
