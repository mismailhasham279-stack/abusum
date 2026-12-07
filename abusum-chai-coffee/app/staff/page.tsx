"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChefHat,
  Receipt,
  Users,
  MessageCircle,
  LogOut,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import ChatBox from "../../components/ChatBox";

// ---- Staff dashboard — role ke hisab se sections ----
// owner: sab kuch · manager: orders + chat + billing
// waiter: tables + chat · kitchen: kitchen orders + chat
// cashier: billing + chat. Chat sab roles ko milta hai.
type Role = "owner" | "manager" | "waiter" | "kitchen" | "cashier";

const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  waiter: "Waiter",
  kitchen: "Kitchen",
  cashier: "Cashier",
};

export default function StaffPage() {
  const [role, setRole] = useState<Role | null>(null);
  const [staffName, setStaffName] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [chatTable, setChatTable] = useState(1);

  useEffect(() => {
    try {
      const r = localStorage.getItem("abusum_staff_role");
      const n = localStorage.getItem("abusum_staff_name") || "";
      if (r === "owner" || r === "manager" || r === "waiter" || r === "kitchen" || r === "cashier") {
        setRole(r);
      }
      setStaffName(n);
    } catch {
      // localStorage na chale to login dikhao
    }
    setLoaded(true);
  }, []);

  const logout = () => {
    try {
      localStorage.removeItem("abusum_staff_role");
      localStorage.removeItem("abusum_staff_name");
    } catch {
      // ignore
    }
    setRole(null);
  };

  if (!loaded) {
    return <p className="p-8 text-center font-bold">Khul raha hai...</p>;
  }

  // ---- Login nahi hai — pehle login karo ----
  if (!role) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4 text-gray-900">
        <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-md">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
            <ShieldCheck className="h-8 w-8 text-amber-800" />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold">Staff Dashboard</h1>
          <p className="mt-2 text-gray-600">Dashboard dekhne ke liye pehle staff login karo.</p>
          <Link
            href="/staff/login"
            className="mt-6 block rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
          >
            Login Karo
          </Link>
        </div>
      </div>
    );
  }

  const canOrders = role === "owner" || role === "manager" || role === "kitchen";
  const canBilling = role === "owner" || role === "manager" || role === "cashier";
  const canTables = role === "owner" || role === "manager" || role === "waiter";
  // Chat sab roles ko milta hai — customer se baat karna sab ka kaam hai.

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      {/* ============ HEADER ============ */}
      <header className="bg-gray-900 px-4 py-4 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-2xl font-bold">
            <ShieldCheck className="h-7 w-7 text-amber-600" /> Staff Dashboard
          </p>
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-800 px-4 py-2 text-sm font-bold">
              {staffName || ROLE_LABEL[role]} · {ROLE_LABEL[role]}
            </span>
            <button
              onClick={logout}
              className="flex items-center gap-2 rounded-full bg-gray-800 px-4 py-2 text-sm font-semibold hover:bg-gray-700"
            >
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <p className="text-lg font-bold">
          Salam, {staffName || ROLE_LABEL[role]}! Aap ka role: {ROLE_LABEL[role]}
        </p>
        <p className="mt-1 text-sm text-gray-500">
          Neeche sirf wohi sections hain jo aap ke role ko milte hain.
        </p>

        {/* ============ ROLE SECTIONS ============ */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {canOrders && (
            <Link href="/kitchen" className="rounded-2xl bg-white p-6 shadow-md hover:shadow-lg">
              <ChefHat className="h-8 w-8 text-amber-800" />
              <p className="mt-3 text-xl font-bold">Orders — Kitchen</p>
              <p className="mt-1 text-sm text-gray-500">
                Naye orders, Preparing / Ready / Serve — kitchen display kholo.
              </p>
            </Link>
          )}
          {canTables && (
            <Link href="/counter" className="rounded-2xl bg-white p-6 shadow-md hover:shadow-lg">
              <Users className="h-8 w-8 text-amber-800" />
              <p className="mt-3 text-xl font-bold">Tables</p>
              <p className="mt-1 text-sm text-gray-500">
                8 tables — kaun si free hai, kis ka bill kitna hai.
              </p>
            </Link>
          )}
          {canBilling && (
            <Link href="/counter" className="rounded-2xl bg-white p-6 shadow-md hover:shadow-lg">
              <Receipt className="h-8 w-8 text-amber-800" />
              <p className="mt-3 text-xl font-bold">Billing</p>
              <p className="mt-1 text-sm text-gray-500">
                Payment verify karo, aaj ki billing dekho — counter kholo.
              </p>
            </Link>
          )}
          {role === "owner" && (
            <Link href="/owner" className="rounded-2xl bg-white p-6 shadow-md hover:shadow-lg">
              <TrendingUp className="h-8 w-8 text-amber-800" />
              <p className="mt-3 text-xl font-bold">Owner Dashboard</p>
              <p className="mt-1 text-sm text-gray-500">
                Sales, orders, best seller — poora hisaab.
              </p>
            </Link>
          )}
        </div>

        {/* ============ CHAT — sab roles ko milta hai ============ */}
        <div className="mt-10">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <MessageCircle className="h-7 w-7 text-amber-800" /> Table se Chat
          </h2>
          <p className="mt-1 text-gray-600">
            Customer chat karega to yahan dikhega — table chuno, jawab do.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <button
                key={n}
                onClick={() => setChatTable(n)}
                className={`rounded-full px-4 py-2 font-bold ${
                  chatTable === n ? "bg-amber-800 text-white" : "bg-white text-gray-700 shadow-sm hover:bg-amber-50"
                }`}
              >
                Table {n}
              </button>
            ))}
          </div>
          <div className="mt-4">
            <ChatBox tableNumber={chatTable} sender="staff" senderName={staffName || ROLE_LABEL[role]} />
          </div>
        </div>
      </main>
    </div>
  );
}
