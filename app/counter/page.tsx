"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Receipt,
  ChefHat,
  ShieldCheck,
  Check,
  CheckCircle2,
  Banknote,
  Smartphone,
  Printer,
  Users,
  ShoppingBag,
  TrendingUp,
  LayoutDashboard,
  Plus,
  Minus,
  ShoppingCart,
  Send,
  Bike,
  Clock,
  Droplets,
  Sparkles,
  Bell,
} from "lucide-react";
import TableChatPanel from "../../components/TableChatPanel";
import TableChatButton from "../../components/TableChatButton";
import { useTableChatUnread } from "../../components/useTableChatUnread";
import { sendChatMessage } from "../../lib/supabase";
import {
  fetchActiveServiceRequests,
  resolveServiceRequest,
  subscribeToServiceRequests,
} from "../../lib/supabase-requests";
import {
  createOrder,
  fetchLatestActiveOrder,
  fetchOrdersForOwner,
  isSupabaseConfigured,
  storeOrderId,
  supabaseOrderToHistoryEntry,
} from "../../lib/supabase-orders";

// ---- Aaj ki billing — ASLI (kitchen "Serve Karo" par bane history record se) ----
// Owner dashboard bhi YAHI record parhta hai — is liye counter aur owner ke
// numbers hamesha aik jaise hote hain. Payment baad me ho to "Pending" hota hai.
const HISTORY_KEY = "abusum_order_history";
type HistoryEntry = {
  id: number;
  date: string;
  time: string;
  table: number;
  mode?: string;
  items: { name: string; qty: number; price: number }[];
  total: number;
  payment: string;
  status: string;
};
type Billing = { totalSales: number; totalOrders: number; cash: number; online: number; pending: number };
const EMPTY_BILLING: Billing = { totalSales: 0, totalOrders: 0, cash: 0, online: 0, pending: 0 };
function todayStr(): string {
  return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function billingFromEntries(entries: HistoryEntry[]): Billing {
  const today = todayStr();
  const list = entries.filter((e) => e && e.date === today);
  const sum = (arr: HistoryEntry[]) => arr.reduce((s, e) => s + (Number(e.total) || 0), 0);
  const pay = (p: string) => (p || "").toLowerCase();
  const isCash = (e: HistoryEntry) => pay(e.payment).includes("cash");
  const isOnline = (e: HistoryEntry) =>
    pay(e.payment).includes("upi") || pay(e.payment).includes("card");
  return {
    totalSales: sum(list),
    totalOrders: list.length,
    cash: sum(list.filter(isCash)),
    online: sum(list.filter(isOnline)),
    pending: sum(list.filter((e) => !isCash(e) && !isOnline(e))),
  };
}

function readBilling(): Billing {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return EMPTY_BILLING;
    return billingFromEntries(parsed as HistoryEntry[]);
  } catch {
    return EMPTY_BILLING;
  }
}

// ---- Counter se order ke liye wahi 8 menu items jo homepage/menu par hain — WAHI local photos ----
const COUNTER_MENU = [
  { id: 1, name: "Masala Chai", desc: "Ginger, cardamom, spices", price: 40, img: "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg" },
  { id: 2, name: "Cutting Chai", desc: "Mumbai style, small glass, strong", price: 20, img: "https://b.zmtcdn.com/data/dish_photos/abb/d863b3d6e411d0b152f52dcc3f01cabb.jpg" },
  { id: 3, name: "Doodh Patti", desc: "Milk, tea leaves, cardamom", price: 50, img: "https://deliciouscurryhouse.us/wp-content/uploads/2025/02/India-Tea-or-Masala-Chai.webp" },
  { id: 4, name: "Adrak Chai", desc: "With ginger, served hot", price: 45, img: "https://ikneadtoeat.com/wp-content/uploads/2019/01/Masala-Chai-Recipe-1.jpg" },
  { id: 5, name: "Elaichi Chai", desc: "Cardamom, milk", price: 50, img: "https://b.zmtcdn.com/data/dish_photos/c72/13cda56c653a5865ec6c8a97345afc72.jpeg" },
  { id: 6, name: "Kashmiri Chai", desc: "Pink chai, badam, pista", price: 120, img: "https://tasticon.com/wp-content/uploads/2025/07/Kashmiri_Pink_Chai_Noon_Tea_1-819x1024.webp" },
  { id: 7, name: "Kulhad Chai", desc: "In a clay kulhad, desi style", price: 40, img: "https://b.zmtcdn.com/data/dish_photos/0a2/c3e6b7db3fa374262a8410d035e2f0a2.jpeg" },
  { id: 8, name: "Green Tea", desc: "Sabz chai, shehed", price: 60, img: "https://awhimsyplate.com/wp-content/uploads/2025/11/C5P5featureimage_compressed.webp" },
  { id: 9, name: "Filter Coffee", desc: "South Indian, davara-tumbler", price: 50, img: "https://images.slurrp.com/webstories/wp-content/uploads/2022/10/11122152/cropped-shutterstock_2180281265-1.jpg" },
  { id: 10, name: "Espresso", desc: "Strong coffee shot", price: 90, img: "https://zefiro-caffe.com/images/coffee/espresso.jpg" },
  { id: 11, name: "Americano", desc: "Espresso + hot water", price: 110, img: "https://d1w7312wesee68.cloudfront.net/57f9RbSEqSfa6DJ4xSWVnp4M5FGCjJyUhR7BiQFm6t8/resize:fit:720:720/plain/s3://toasttab/menu_service/restaurants/3857f75e-f527-43c5-a112-2ca982f22073/MenuItem/f41e258a-bb83-4ae6-ae02-d4f74d321581.png" },
  { id: 12, name: "Cappuccino", desc: "Espresso, milk foam", price: 130, img: "https://b.zmtcdn.com/data/dish_photos/da7/260ff3eb5c5ccff29f48d8936148cda7.jpeg" },
  { id: 13, name: "Latte", desc: "Smooth coffee, extra milk", price: 150, img: "https://10labottegadelcaffe.it/wp-content/uploads/2023/06/capuccino.jpg" },
  { id: 14, name: "Mocha", desc: "Coffee + chocolate", price: 160, img: "https://azulnube.web.app/images/products/cappuccino.jpg" },
  { id: 15, name: "Cold Brew", desc: "Cold, slow brewed", price: 170, img: "https://framerusercontent.com/images/GQKNRA17lkOOZIG3jBdId1K7Y.jpg?width=1080&height=1440" },
  { id: 16, name: "Cold Coffee", desc: "Cold, ice, coffee", price: 140, img: "https://b.zmtcdn.com/data/dish_photos/ea2/ae84da03033e92a22fe88382c137dea2.jpeg" },
  { id: 17, name: "Iced Latte", desc: "Cold milk, espresso, ice", price: 160, img: "https://i.pinimg.com/originals/52/ff/42/52ff42ec9549f5725cf0d02f8f40753b.jpg" },
  { id: 18, name: "Iced Tea", desc: "Lemon, ice, tea", price: 90, img: "https://i.pinimg.com/originals/4f/69/c4/4f69c40a7eb59760e73bb5539f1e4449.webp" },
  { id: 19, name: "Bun Maska", desc: "Mumbai bun, butter", price: 40, img: "https://curlytales.com/wp-content/uploads/2023/09/bun-muska.jpg" },
  { id: 20, name: "Samosa", desc: "Aloo samosa, chutney", price: 25, img: "https://www.spiceupthecurry.com/wp-content/uploads/2016/10/Samosa-recipe-1-1-720x1080.jpg" },
  { id: 21, name: "Cookies", desc: "Butter cookies, 2 pcs", price: 60, img: "https://i.pinimg.com/originals/41/83/43/418343979bd5b7692e60b45ff5f9c55d.png" },
  { id: 22, name: "Cake Slice", desc: "Chocolate cake, 1 slice", price: 100, img: "https://foodfornet.com/wp-content/uploads/A-slice-of-chocolate-cake-on-a-small-black-plate-800x534.jpg" },
];

// ---- Payment verify karne wale orders (sample) ----
type PendingOrder = {
  id: number;
  table: number;
  name: string;
  method: "UPI" | "Cash on Table";
  amount: number;
};

const INITIAL_PENDING: PendingOrder[] = [
  { id: 25, table: 5, name: "Ahmed", method: "UPI", amount: 220 },
  { id: 26, table: 3, name: "Fatima", method: "UPI", amount: 240 },
  { id: 27, table: 7, name: "Hassan", method: "Cash on Table", amount: 20 },
];

// ---- Live orders (sample) ----
type LiveStatus = "Preparing" | "Ready" | "Served";

type LiveOrder = {
  id: number;
  table: number;
  items: { name: string; qty: number }[];
  status: LiveStatus;
};

const INITIAL_LIVE: LiveOrder[] = [
  { id: 24, table: 5, items: [{ name: "Masala Chai", qty: 2 }, { name: "Cutting Chai", qty: 1 }], status: "Preparing" },
  { id: 23, table: 2, items: [{ name: "Doodh Patti", qty: 2 }, { name: "Kashmiri Chai", qty: 1 }], status: "Ready" },
  { id: 22, table: 8, items: [{ name: "Elaichi Chai", qty: 1 }, { name: "Kulhad Chai", qty: 2 }], status: "Served" },
];

// ---- Tables (sample bill) ----
type TableInfo = {
  n: number;
  occupied: boolean;
  bill: number;
  items: { name: string; qty: number; price: number }[];
};

const TABLES: TableInfo[] = [
  { n: 1, occupied: false, bill: 0, items: [] },
  { n: 2, occupied: false, bill: 0, items: [] },
  {
    n: 3,
    occupied: true,
    bill: 240,
    items: [
      { name: "Espresso", qty: 1, price: 90 },
      { name: "Latte", qty: 1, price: 150 },
    ],
  },
  { n: 4, occupied: false, bill: 0, items: [] },
  {
    n: 5,
    occupied: true,
    bill: 180,
    items: [
      { name: "Masala Chai", qty: 2, price: 40 },
      { name: "Cake Slice", qty: 1, price: 100 },
    ],
  },
  { n: 6, occupied: false, bill: 0, items: [] },
  {
    n: 7,
    occupied: true,
    bill: 20,
    items: [
      { name: "Cutting Chai", qty: 1, price: 20 },
    ],
  },
  { n: 8, occupied: false, bill: 0, items: [] },
];

// ---- Customer ka live order — cart + mode + customer, localStorage se ----
type OrderMode = "dine-in" | "takeaway" | "delivery";
type Customer = { name: string; phone: string; address: string; area: string; pickupTime: string };
const EMPTY_CUSTOMER: Customer = { name: "", phone: "", address: "", area: "", pickupTime: "20" };

type CustomerLiveOrder = {
  items: { name: string; qty: number; price: number; sugar?: string }[];
  mode: OrderMode;
  customer: Customer;
  status: string;
  table: number;
  instructions: string | null;
};

function readCustomerLiveOrder(): CustomerLiveOrder | null {
  try {
    const raw = localStorage.getItem("abusum_placed_order");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    const items = parsed
      .map((s: any) => ({
        name: String(s.name || ""),
        qty: Number(s.qty) || 1,
        price: Number(s.price) || 0,
        sugar: typeof s.sugar === "string" ? s.sugar : undefined,
      }))
      .filter((it: { name: string }) => it.name);
    if (items.length === 0) return null;
    let instructions: string | null = null;
    try {
      instructions = localStorage.getItem("abusum_order_instructions") || null;
    } catch {
      // ignore
    }
    const modeRaw = localStorage.getItem("abusum_order_mode");
    const mode: OrderMode =
      modeRaw === "takeaway" || modeRaw === "delivery" ? modeRaw : "dine-in";
    let customer = EMPTY_CUSTOMER;
    try {
      const cRaw = localStorage.getItem("abusum_customer");
      if (cRaw) {
        const c = JSON.parse(cRaw);
        if (c && typeof c === "object") {
          customer = {
            name: typeof c.name === "string" ? c.name : "",
            phone: typeof c.phone === "string" ? c.phone : "",
            address: typeof c.address === "string" ? c.address : "",
            area: typeof c.area === "string" ? c.area : "",
            pickupTime: typeof c.pickupTime === "string" ? c.pickupTime : "20",
          };
        }
      }
    } catch {
      // ignore
    }
    const status = localStorage.getItem("abusum_order_status") || "received";
    const table = parseInt(localStorage.getItem("abusum_table") || "5", 10) || 5;
    return { items, mode, customer, status, table, instructions };
  } catch {
    return null;
  }
}

// ---- Live order ka status label — mode ke hisab se (Takeaway: Picked Up, Delivery: Delivered) ----
function liveStatusLabel(status: string, mode: OrderMode): { label: string; color: string } {
  if (status === "cancelled") return { label: "Cancelled", color: "bg-red-500" };
  if (status === "served") {
    if (mode === "takeaway") return { label: "Picked Up", color: "bg-gray-500" };
    if (mode === "delivery") return { label: "Delivered", color: "bg-gray-500" };
    return { label: "Served", color: "bg-gray-500" };
  }
  if (status === "ready" && mode === "takeaway") return { label: "Ready for Pickup", color: "bg-green-600" };
  if (status === "ready" && mode === "delivery") return { label: "Out for Delivery", color: "bg-green-600" };
  if (status === "received") return { label: "New", color: "bg-red-500" };
  if (status === "preparing") return { label: "Preparing", color: "bg-amber-500" };
  return { label: "Ready", color: "bg-green-600" };
}

const methodIcon = (m: PendingOrder["method"]) => {
  if (m === "UPI") return <Smartphone className="h-5 w-5" />;
  return <Banknote className="h-5 w-5" />;
};

const statusPill = (s: LiveStatus) => {
  if (s === "Preparing") return "bg-amber-100 text-amber-800";
  if (s === "Ready") return "bg-green-100 text-green-800";
  return "bg-gray-200 text-gray-700";
};

// ---- Service requests — customer ki table se Pani / Bill / Table saaf ----
// localStorage "abusum_service_requests": [{ id, table, type, time }]
// Track page se aati hain, kitchen/counter "Ho gaya" dabate hi khatam hoti hain.
type ServiceType = "water" | "bill" | "clean" | "come";
type ServiceRequest = { id: number | string; table: number; type: ServiceType; time: string };
const SERVICE_KEY = "abusum_service_requests";
const SERVICE_LABELS: Record<ServiceType, string> = {
  water: "Need Water",
  bill: "Need Bill",
  clean: "Clean Table",
  come: "Call Waiter",
};

function readServiceRequests(): ServiceRequest[] {
  try {
    const raw = localStorage.getItem(SERVICE_KEY);
    const list = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (r: any) =>
        r && typeof r.id === "number" && Number(r.table) > 0 &&
        (r.type === "water" || r.type === "bill" || r.type === "clean" || r.type === "come")
    );
  } catch {
    return [];
  }
}

export default function CounterPage() {
  const [pending, setPending] = useState<PendingOrder[]>(INITIAL_PENDING);
  const [verifiedIds, setVerifiedIds] = useState<number[]>([]);
  const [live, setLive] = useState<LiveOrder[]>(INITIAL_LIVE);
  const [selectedTable, setSelectedTable] = useState<TableInfo | null>(null);

  // ---- Customer ka live order — har 2 second me dobara parho ----
  // Supabase row ho to wahan se (doosre device ka order bhi), warna localStorage.
  const [customerOrder, setCustomerOrder] = useState<CustomerLiveOrder | null>(null);
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const row = await fetchLatestActiveOrder();
      if (!alive) return;
      if (row) {
        setCustomerOrder({
          items: row.items.map((it) => ({ name: it.name, qty: it.qty, price: it.price, sugar: it.sugar })),
          mode: row.mode === "takeaway" || row.mode === "delivery" ? row.mode : "dine-in",
          customer: {
            name: row.customer_name || "",
            phone: row.customer_phone || "",
            address: row.delivery_address || "",
            area: "",
            pickupTime: row.pickup_time || "20",
          },
          status: row.status === "paid" ? "served" : row.status,
          table: row.table_number ?? 5,
          instructions: row.instructions ?? null,
        });
        return;
      }
      setCustomerOrder(readCustomerLiveOrder());
    };
    refresh();
    const id = setInterval(refresh, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // ---- Aaj ki billing — har 2 second me dobara parho (live hisaab) ----
  // Supabase connect ho to served/paid orders wahan se, warna localStorage history.
  const [billing, setBilling] = useState<Billing>(EMPTY_BILLING);
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      if (isSupabaseConfigured) {
        const rows = await fetchOrdersForOwner();
        if (!alive) return;
        setBilling(billingFromEntries(rows.map(supabaseOrderToHistoryEntry)));
        return;
      }
      setBilling(readBilling());
    };
    refresh();
    const id = setInterval(refresh, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // ---- Service requests — Supabase pehle (phone se aaye to bhi dikhe), warna localStorage ----
  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>([]);
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const rows = await fetchActiveServiceRequests();
      if (!alive) return;
      if (rows === null) {
        setServiceRequests(readServiceRequests());
        return;
      }
      setServiceRequests(
        rows.map((r) => ({
          id: r.id,
          table: r.table_number,
          type: (r.type === "water" || r.type === "bill" || r.type === "clean" || r.type === "come"
            ? r.type
            : "water") as ServiceType,
          time: new Date(r.created_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
        }))
      );
    };
    refresh();
    const unsub = subscribeToServiceRequests(() => {
      void refresh();
    });
    const id = setInterval(() => {
      void refresh();
    }, 2000);
    return () => {
      alive = false;
      unsub();
      clearInterval(id);
    };
  }, []);

  const doneServiceRequest = (id: number | string) => {
    if (typeof id === "string") {
      // Supabase wali request — resolve karo (doosre device par bhi khatam hogi)
      void resolveServiceRequest(id);
      setServiceRequests((prev) => prev.filter((r) => r.id !== id));
      return;
    }
    try {
      const next = readServiceRequests().filter((r) => r.id !== id);
      localStorage.setItem(SERVICE_KEY, JSON.stringify(next));
      setServiceRequests(next);
    } catch {
      // localStorage na chale to bhi screen se hata do
      setServiceRequests((prev) => prev.filter((r) => r.id !== id));
    }
  };

  // ---- Order from Counter — table, items aur qty (DINE-IN) ----
  const [counterTable, setCounterTable] = useState(1);
  const [counterQty, setCounterQty] = useState<Record<number, number>>({});
  const [counterMsg, setCounterMsg] = useState("");

  // ---- Chat — har order/table card ke sath, page ke neeche alag nahi ----
  // Card ke Chat button par click karo to us table ki chat panel me
  // khulti hai. Naya message aaye to us card par badge aa jata hai.
  const [openChatTable, setOpenChatTable] = useState<number | null>(null);
  const { unread: chatUnread, markRead: markChatRead } = useTableChatUnread(openChatTable);
  const openChat = (table: number) => {
    markChatRead(table);
    setOpenChatTable(table);
  };
  const [billSentMsg, setBillSentMsg] = useState("");

  // Send Bill to Chat — customer ki chat me bill card aa jayega (Xtrudeo jaisa)
  const sendBillToChat = async (t: TableInfo) => {
    const res = await sendChatMessage({
      tableNumber: t.n,
      sender: "staff",
      senderName: "Counter",
      message: `Table ${t.n}, your bill is ready — ₹ ${t.bill}`,
      kind: "bill",
      billTotal: t.bill,
    });
    if (res.ok) setBillSentMsg(`Bill sent to Table ${t.n} chat!`);
    else setBillSentMsg("Bill not sent — Supabase is not connected. Add the keys in .env.local first.");
  };

  const changeCounterQty = (id: number, delta: number) => {
    setCounterMsg("");
    setCounterQty((prev) => {
      const next = Math.max(0, (prev[id] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  const counterTotal = COUNTER_MENU.reduce(
    (sum, item) => sum + item.price * (counterQty[item.id] || 0),
    0,
  );

  // Place Order — cart + table + status localStorage me save karo, order kitchen screen par aa jayega
  // Counter se order hamesha DINE-IN hota hai — mode bhi dine-in save karo.
  const placeCounterOrder = () => {
    const items = COUNTER_MENU.filter((item) => (counterQty[item.id] || 0) > 0).map((item) => ({
      name: item.name,
      qty: counterQty[item.id],
      price: item.price,
      img: item.img,
    }));
    if (items.length === 0) {
      setCounterMsg("Select an item first!");
      return;
    }
    try {
      // Counter se order — placed order me likho (kitchen yahi parhta hai), shopping cart ko haath na lagao
      localStorage.setItem("abusum_placed_order", JSON.stringify(items));
      localStorage.setItem("abusum_order_placed_at", String(Date.now()));
      localStorage.removeItem("abusum_paid");
      localStorage.setItem("abusum_table", String(counterTable));
      localStorage.setItem("abusum_order_status", "received");
      localStorage.setItem("abusum_order_mode", "dine-in");
      localStorage.removeItem("abusum_customer");
    } catch {
      // localStorage na chale to bhi message dikhao
    }
    // Supabase me bhi order bhejo — doosre device ki kitchen me bhi aaye (fire-and-forget)
    void (async () => {
      const row = await createOrder({
        tableNumber: counterTable,
        mode: "dine-in",
        customerName: null,
        customerPhone: null,
        deliveryAddress: null,
        items: items.map((it) => ({ name: it.name, qty: it.qty, price: it.price, img: it.img })),
        total: items.reduce((s, it) => s + it.price * it.qty, 0),
        pickupTime: null,
        orderCode: "A" + String(Date.now()).slice(-4),
      });
      if (row) storeOrderId(row.id);
    })();
    setCounterQty({});
    setCounterMsg("Order sent to the kitchen!");
  };

  // Verify dabao — order live orders me chala jata hai (kitchen ko bhej diya)
  const verify = (o: PendingOrder) => {
    setVerifiedIds((prev) => [...prev, o.id]);
    setPending((prev) => prev.filter((p) => p.id !== o.id));
    setLive((prev) => [
      ...prev,
      {
        id: o.id,
        table: o.table,
        items:
          o.id === 25
            ? [{ name: "Masala Chai", qty: 2 }, { name: "Cold Coffee", qty: 1 }]
            : o.id === 26
              ? [{ name: "Espresso", qty: 1 }, { name: "Latte", qty: 1 }]
              : [{ name: "Cutting Chai", qty: 1 }],
        status: "Preparing",
      },
    ]);
  };

  const advance = (id: number) => {
    setLive((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        if (o.status === "Preparing") return { ...o, status: "Ready" };
        if (o.status === "Ready") return { ...o, status: "Served" };
        return o;
      }),
    );
  };

  const removeServed = (id: number) => setLive((prev) => prev.filter((o) => o.id !== id));

  const customerTotal = customerOrder
    ? customerOrder.items.reduce((s, it) => s + it.price * it.qty, 0)
    : 0;
  const customerStatus = customerOrder
    ? liveStatusLabel(customerOrder.status, customerOrder.mode)
    : null;

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      {/* ============ HEADER ============ */}
      <header className="bg-gray-900 px-4 py-4 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <p className="flex items-center gap-2 text-2xl font-bold">
            <Receipt className="h-7 w-7 text-amber-600" /> Counter
          </p>
          <div className="flex gap-2">
            <Link
              href="/kitchen"
              className="flex items-center gap-2 rounded-full bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900"
            >
              <ChefHat className="h-5 w-5" /> Kitchen Display
            </Link>
            <Link
              href="/owner"
              className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-200"
            >
              <LayoutDashboard className="h-5 w-5" /> Owner Dashboard
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {/* ============ 1. AAJ KI BILLING ============ */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl bg-amber-800 p-5 text-white shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold"><TrendingUp className="h-5 w-5" /> Total Sales</p>
            <p className="mt-2 text-3xl font-extrabold">₹ {billing.totalSales.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500"><ShoppingBag className="h-5 w-5 text-amber-800" /> Total Orders</p>
            <p className="mt-2 text-3xl font-extrabold">{billing.totalOrders}</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500"><Banknote className="h-5 w-5 text-green-600" /> Cash</p>
            <p className="mt-2 text-3xl font-extrabold">₹ {billing.cash.toLocaleString()}</p>
          </div>
          <div className="rounded-2xl bg-white p-5 shadow-md">
            <p className="flex items-center gap-2 text-sm font-semibold text-gray-500"><Smartphone className="h-5 w-5 text-blue-600" /> Online</p>
            <p className="mt-2 text-3xl font-extrabold">₹ {billing.online.toLocaleString()}</p>
          </div>
        </div>
        {billing.pending > 0 && (
          <p className="mt-3 text-center text-sm font-bold text-amber-800">
            Pending: ₹ {billing.pending.toLocaleString()} — payment still due (dine-in, paid after serving)
          </p>
        )}

        {/* ============ LIVE ORDER — customer ka asli order (cart se) ============ */}
        <section className="mt-10">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Clock className="h-7 w-7 text-amber-800" /> Live Order — Customer order
          </h2>
          <p className="mt-1 text-gray-600">
            Dine-in, Takeaway or Delivery — every new order shows here with its mode + customer.
          </p>
          {customerOrder && customerStatus ? (
            <div className="mt-5 rounded-2xl border-2 border-amber-700 bg-white p-6 shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  {customerOrder.mode === "takeaway" ? (
                    <>
                      <p className="text-2xl font-extrabold text-amber-800">Takeaway</p>
                      {customerOrder.customer.name && (
                        <p className="mt-1 font-bold">
                          {customerOrder.customer.name} · {customerOrder.customer.phone}
                        </p>
                      )}
                      <p className="text-sm text-gray-500">
                        Pickup: {customerOrder.customer.pickupTime || "20"} min · Show Order # at the counter
                      </p>
                    </>
                  ) : customerOrder.mode === "delivery" ? (
                    <>
                      <p className="text-2xl font-extrabold text-amber-800">Delivery</p>
                      {customerOrder.customer.name && (
                        <p className="mt-1 font-bold">
                          {customerOrder.customer.name} · {customerOrder.customer.phone}
                        </p>
                      )}
                      {customerOrder.customer.address && (
                        <p className="text-sm text-gray-500">
                          {customerOrder.customer.address}
                          {customerOrder.customer.area ? `, ${customerOrder.customer.area}` : ""}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="text-2xl font-extrabold text-amber-800">Table {customerOrder.table}</p>
                      <p className="text-sm text-gray-500">Dine-in — pays from Pay Bill after eating</p>
                    </>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <span className={`rounded-full px-4 py-1.5 text-sm font-bold text-white ${customerStatus.color}`}>
                    {customerStatus.label}
                  </span>
                  {customerOrder.mode === "takeaway" && (
                    <span className="rounded-full bg-gray-900 px-3 py-1 text-xs font-bold text-white">TAKEAWAY</span>
                  )}
                  {customerOrder.mode === "delivery" && (
                    <span className="flex items-center gap-1 rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white">
                      <Bike className="h-3.5 w-3.5" /> DELIVERY
                    </span>
                  )}
                </div>
              </div>
              <ul className="mt-5 space-y-2">
                {customerOrder.items.map((it, i) => (
                  <li key={i} className="flex items-start justify-between gap-3 border-b border-gray-100 pb-2">
                    <div className="min-w-0">
                      <p className="font-bold leading-snug">
                        {it.name} <span className="font-normal text-gray-500">× {it.qty}</span>
                      </p>
                      {it.sugar && it.sugar !== "Normal" && (
                        <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-800">
                          Sugar: {it.sugar}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-bold">₹ {it.price * it.qty}</span>
                  </li>
                ))}
              </ul>
              {customerOrder.instructions && (
                <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-amber-700">Kitchen Note</p>
                  <p className="mt-0.5 text-sm font-bold leading-snug text-amber-900">{customerOrder.instructions}</p>
                </div>
              )}
              <p className="mt-4 flex justify-between text-lg font-bold">
                <span>Total</span>
                <span className="text-amber-800">₹ {customerTotal}</span>
              </p>
              <TableChatButton
                unreadCount={chatUnread[customerOrder.table] || 0}
                onClick={() => openChat(customerOrder.table)}
                className="mt-4 w-full"
              />
            </div>
          ) : (
            <div className="mt-5 rounded-2xl border-2 border-dashed border-gray-300 bg-white p-8 text-center shadow-sm">
              <p className="text-lg font-semibold text-gray-500">
                No live order yet — when a customer orders, it will show here.
              </p>
            </div>
          )}
        </section>

        {/* ============ TABLE REQUESTS — Pani / Bill / Table saaf ============ */}
        <div className="mt-10">
          <p className="mb-1 text-xl font-extrabold">Table Requests</p>
          <p className="mb-4 text-sm text-gray-500">
            The customer asked for water, bill, or table cleaning from the table — do it, then tap &quot;Done&quot;.
          </p>
          {serviceRequests.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-white p-6 text-center shadow-sm">
              <p className="text-lg font-semibold text-gray-500">No requests yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {serviceRequests.map((r) => (
                <div key={r.id} className="flex items-center justify-between gap-3 rounded-2xl bg-white p-5 shadow-md">
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                      {r.type === "water" ? (
                        <Droplets className="h-6 w-6" />
                      ) : r.type === "bill" ? (
                        <Receipt className="h-6 w-6" />
                      ) : r.type === "come" ? (
                        <Bell className="h-6 w-6" />
                      ) : (
                        <Sparkles className="h-6 w-6" />
                      )}
                    </span>
                    <div>
                      <p className="text-lg font-extrabold">Table {r.table} — {SERVICE_LABELS[r.type]}</p>
                      <p className="text-sm text-gray-500">{r.time}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => doneServiceRequest(r.id)}
                    className="flex shrink-0 items-center gap-1 rounded-full bg-green-600 px-5 py-2.5 font-bold text-white hover:bg-green-700"
                  >
                    <Check className="h-5 w-5" /> Done
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ============ COUNTER SE ORDER ============ */}
        <section className="mt-10">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <ShoppingCart className="h-7 w-7 text-amber-800" /> Order from Counter
          </h2>
          <p className="mt-1 text-gray-600">
            Customer standing at the counter? Select the table, pick items, tap Place Order — the order goes to the kitchen.
          </p>

          {/* Select table */}
          <div className="mt-5 rounded-2xl bg-white p-5 shadow-md">
            <p className="font-bold">Select table</p>
            <div className="mt-3 grid grid-cols-4 gap-3 sm:grid-cols-8">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <button
                  key={n}
                  onClick={() => {
                    setCounterTable(n);
                    setCounterMsg("");
                  }}
                  className={`rounded-full px-4 py-2 font-bold ${
                    counterTable === n
                      ? "bg-amber-800 text-white"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  Table {n}
                </button>
              ))}
            </div>
          </div>

          {/* Menu items — qty + / - */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {COUNTER_MENU.map((item) => (
              <div key={item.id} className="rounded-2xl bg-white p-4 shadow-md">
                <img src={item.img} alt={item.name} className="h-32 w-full rounded-xl object-cover" />
                <p className="mt-3 text-lg font-bold">{item.name}</p>
                <p className="text-sm text-gray-500">{item.desc}</p>
                <p className="mt-1 text-lg font-extrabold text-amber-800">₹ {item.price}</p>
                <div className="mt-3 flex items-center justify-between">
                  <button
                    onClick={() => changeCounterQty(item.id, -1)}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 font-bold text-gray-700 hover:bg-gray-200"
                    aria-label={`Less ${item.name}`}
                  >
                    <Minus className="h-5 w-5" />
                  </button>
                  <span className="text-xl font-extrabold">{counterQty[item.id] || 0}</span>
                  <button
                    onClick={() => changeCounterQty(item.id, 1)}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-800 font-bold text-white hover:bg-amber-900"
                    aria-label={`More ${item.name}`}
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Total + Place Order */}
          <div className="mt-5 rounded-2xl bg-white p-5 shadow-md">
            <p className="flex justify-between text-lg font-bold">
              <span>Table {counterTable} — Total</span>
              <span className="text-amber-800">₹ {counterTotal}</span>
            </p>
            <button
              onClick={placeCounterOrder}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
            >
              <ShoppingCart className="h-5 w-5" /> Place Order
            </button>
            {counterMsg && (
              <p
                className={`mt-4 flex items-center gap-2 rounded-2xl p-4 font-bold ${
                  counterMsg === "Order sent to the kitchen!"
                    ? "bg-green-100 text-green-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {counterMsg === "Order sent to the kitchen!" && <CheckCircle2 className="h-6 w-6" />}
                {counterMsg}
              </p>
            )}
          </div>
        </section>

        {/* ============ 2. PAYMENT VERIFY KARO ============ */}
        <section className="mt-10">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <ShieldCheck className="h-7 w-7 text-amber-800" /> Verify Payment
          </h2>
          <p className="mt-1 text-gray-600">
            The customer shows the screenshot at the counter — check it, then tap Verify, and the order goes to the kitchen.
          </p>

          <div className="mt-5 space-y-4">
            {pending.map((o) => (
              <div key={o.id} className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-md sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xl font-bold">
                    Order #{o.id} · Table {o.table}
                  </p>
                  <p className="mt-1 text-gray-600">
                    {o.name} · <span className="font-semibold">{o.method}</span>
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-sm text-gray-500">
                    {methodIcon(o.method)} Screenshot will be shown at the counter
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="text-2xl font-extrabold text-amber-800">₹ {o.amount}</p>
                  <TableChatButton
                    unreadCount={chatUnread[o.table] || 0}
                    onClick={() => openChat(o.table)}
                  />
                  {o.method === "Cash on Table" ? (
                    <div className="flex flex-col items-end gap-1">
                      <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold text-gray-600">
                        Cash — no verify needed
                      </span>
                      <button
                        onClick={() => verify(o)}
                        className="flex items-center gap-2 rounded-full bg-green-600 px-5 py-2 font-bold text-white hover:bg-green-700"
                      >
                        <Check className="h-5 w-5" /> Serve
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => verify(o)}
                      className="flex items-center gap-2 rounded-full bg-amber-800 px-5 py-2 font-bold text-white hover:bg-amber-900"
                    >
                      <ShieldCheck className="h-5 w-5" /> Verify
                    </button>
                  )}
                </div>
              </div>
            ))}
            {pending.length === 0 && (
              <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-md">
                No payment to verify yet — a new order will show here right away.
              </p>
            )}
            {verifiedIds.length > 0 && (
              <div className="rounded-2xl bg-green-100 p-4 font-bold text-green-800">
                <p className="flex items-center gap-2">
                  <CheckCircle2 className="h-6 w-6" />
                  Verified — {verifiedIds.map((id) => `Order #${id}`).join(", ")} sent to the kitchen.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* ============ 3. LIVE ORDERS ============ */}
        <section className="mt-10">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <ChefHat className="h-7 w-7 text-amber-800" /> Live Orders
          </h2>
          <div className="mt-5 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {live.map((o) => (
              <div key={o.id} className="rounded-2xl bg-white p-5 shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-xl font-bold">Order #{o.id}</p>
                  <span className={`rounded-full px-3 py-1 text-sm font-bold ${statusPill(o.status)}`}>
                    {o.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-500">Table {o.table}</p>
                <ul className="mt-4 space-y-2">
                  {o.items.map((it, i) => (
                    <li key={i} className="flex justify-between border-b border-gray-100 pb-2">
                      <span>{it.name}</span>
                      <span className="font-bold">× {it.qty}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-4">
                  {o.status === "Preparing" && (
                    <button
                      onClick={() => advance(o.id)}
                      className="w-full rounded-full bg-green-600 px-4 py-2 font-bold text-white hover:bg-green-700"
                    >
                      Mark Ready
                    </button>
                  )}
                  {o.status === "Ready" && (
                    <button
                      onClick={() => advance(o.id)}
                      className="w-full rounded-full bg-gray-800 px-4 py-2 font-bold text-white hover:bg-gray-900"
                    >
                      Mark Served
                    </button>
                  )}
                  {o.status === "Served" && (
                    <button
                      onClick={() => removeServed(o.id)}
                      className="w-full rounded-full bg-gray-200 px-4 py-2 font-bold text-gray-700 hover:bg-gray-300"
                    >
                      Done — Remove
                    </button>
                  )}
                </div>
                <TableChatButton
                  unreadCount={chatUnread[o.table] || 0}
                  onClick={() => openChat(o.table)}
                  className="mt-2 w-full"
                />
              </div>
            ))}
            {live.length === 0 && (
              <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-md md:col-span-2 lg:col-span-3">
                No live order yet.
              </p>
            )}
          </div>
        </section>

        {/* ============ 4. TABLES ============ */}
        <section className="mt-10">
          <h2 className="flex items-center gap-2 text-2xl font-bold">
            <Users className="h-7 w-7 text-amber-800" /> Tables
          </h2>
          <p className="mt-1 text-gray-600">Click an occupied table — the bill will show below.</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {TABLES.map((t) => (
              <div
                key={t.n}
                className={`rounded-2xl border-2 p-5 text-center shadow-sm ${
                  t.occupied
                    ? "border-amber-600 bg-amber-50"
                    : "border-gray-200 bg-white"
                } ${selectedTable?.n === t.n ? "ring-4 ring-amber-300" : ""}`}
              >
                <button
                  onClick={() => t.occupied && setSelectedTable(t)}
                  className={`w-full ${t.occupied ? "cursor-pointer" : "cursor-default"}`}
                >
                  <p className="text-2xl font-extrabold">Table {t.n}</p>
                  {t.occupied ? (
                    <>
                      <p className="mt-2 inline-block rounded-full bg-amber-800 px-3 py-1 text-sm font-bold text-white">
                        Occupied
                      </p>
                      <p className="mt-2 text-lg font-bold text-amber-800">₹ {t.bill}</p>
                    </>
                  ) : (
                    <p className="mt-2 inline-block rounded-full bg-green-100 px-3 py-1 text-sm font-bold text-green-700">
                      Free
                    </p>
                  )}
                </button>
                <TableChatButton
                  unreadCount={chatUnread[t.n] || 0}
                  onClick={() => openChat(t.n)}
                  className="mt-3 w-full"
                />
              </div>
            ))}
          </div>

          {/* Selected table ka bill */}
          {selectedTable && (
            <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold">Table {selectedTable.n} — Bill</h3>
                <button
                  onClick={() => setSelectedTable(null)}
                  className="rounded-full bg-gray-100 px-4 py-1 text-sm font-bold text-gray-600 hover:bg-gray-200"
                >
                  Close
                </button>
              </div>
              <ul className="mt-4 space-y-3">
                {selectedTable.items.map((it, i) => (
                  <li key={i} className="flex justify-between border-b border-gray-100 pb-2">
                    <span>
                      {it.name} <span className="text-gray-500">× {it.qty}</span>
                    </span>
                    <span className="font-bold">₹ {it.price * it.qty}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-4 flex justify-between border-t pt-3 text-lg font-bold">
                <span>Total</span>
                <span className="text-amber-800">₹ {selectedTable.bill}</span>
              </p>
              <button
                onClick={() => window.print()}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
              >
                <Printer className="h-5 w-5" /> Print Bill
              </button>
              {/* Send Bill to Chat — customer ki chat me bill card aa jayega */}
              <button
                onClick={() => sendBillToChat(selectedTable)}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-green-600 px-6 py-3 font-bold text-white hover:bg-green-700"
              >
                <Send className="h-5 w-5" /> Send Bill to Chat
              </button>
              {billSentMsg && (
                <p className="mt-3 rounded-xl bg-green-100 p-3 text-center text-sm font-bold text-green-700">
                  {billSentMsg}
                </p>
              )}
            </div>
          )}
        </section>

        {/* ============ DEMO NOTE ============ */}
        <p className="mt-10 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">
          Demo note: orders and billing are samples for now. After Supabase is connected, real
          orders, payments and billing will show live here — when the counter verifies,
          both kitchen and customer see it live.
        </p>
      </main>

      {/* Chat panel — card ke Chat button se khulta hai, usi table ki chat */}
      {openChatTable !== null && (
        <TableChatPanel
          tableNumber={openChatTable}
          senderName="Counter"
          onClose={() => setOpenChatTable(null)}
        />
      )}
    </div>
  );
}
