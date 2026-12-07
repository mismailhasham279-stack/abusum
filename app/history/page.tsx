"use client";
import { useEffect, useRef, useState } from "react";
import { ChefHat, Clock, Flame, Check, BellRing, Trash2, Volume2, VolumeX, Timer, AlertTriangle, Droplets, Sparkles, Receipt } from "lucide-react";
import ChatBox from "../../components/ChatBox";

// ---- Sample orders (Supabase lagne ke baad asli orders aayenge) ----
type Order = {
  id: number;
  table: number;
  items: { name: string; qty: number }[];
  time: string;
  status: "New" | "Preparing" | "Ready";
};

const INITIAL_ORDERS: Order[] = [
  { id: 24, table: 5, items: [{ name: "Masala Chai", qty: 2 }, { name: "Cutting Chai", qty: 1 }], time: "5 min ago", status: "New" },
  { id: 23, table: 2, items: [{ name: "Cappuccino", qty: 2 }, { name: "Cake Slice", qty: 1 }, { name: "Cold Coffee", qty: 2 }], time: "8 min ago", status: "Preparing" },
  { id: 22, table: 7, items: [{ name: "Latte", qty: 1 }, { name: "Cake Slice", qty: 2 }], time: "12 min ago", status: "Preparing" },
  { id: 21, table: 3, items: [{ name: "Espresso", qty: 1 }], time: "18 min ago", status: "Ready" },
];

// ---- Live order status — customer ki tracking page ke saath share hota hai ----
// localStorage "abusum_order_status": "received" | "preparing" | "ready" | "served"
// Cart "abusum_cart" se items aate hain, table "abusum_table" se (na ho to Table 5)
type LiveStatus = "received" | "preparing" | "ready" | "served";
const STATUS_KEY = "abusum_order_status";
const CART_KEY = "abusum_cart";
const TABLE_KEY = "abusum_table";
const CANCELLED_KEY = "abusum_order_cancelled";
const HISTORY_KEY = "abusum_order_history";
const PAYMENT_KEY = "abusum_payment_method";

// ---- Order mode + customer — cart se localStorage me aate hain ----
type OrderMode = "dine-in" | "takeaway" | "delivery";
type Customer = { name: string; phone: string; address: string; area: string; pickupTime: string };
const EMPTY_CUSTOMER: Customer = { name: "", phone: "", address: "", area: "", pickupTime: "20" };
const MODE_KEY = "abusum_order_mode";
const CUSTOMER_KEY = "abusum_customer";

function readMode(): OrderMode {
  try {
    const v = localStorage.getItem(MODE_KEY);
    if (v === "takeaway" || v === "delivery" || v === "dine-in") return v;
  } catch {
    // ignore
  }
  return "dine-in";
}

function readCustomer(): Customer {
  try {
    const raw = localStorage.getItem(CUSTOMER_KEY);
    if (!raw) return EMPTY_CUSTOMER;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return EMPTY_CUSTOMER;
    return {
      name: typeof parsed.name === "string" ? parsed.name : "",
      phone: typeof parsed.phone === "string" ? parsed.phone : "",
      address: typeof parsed.address === "string" ? parsed.address : "",
      area: typeof parsed.area === "string" ? parsed.area : "",
      pickupTime: typeof parsed.pickupTime === "string" ? parsed.pickupTime : "20",
    };
  } catch {
    return EMPTY_CUSTOMER;
  }
}

// ---- Live order ka badge — mode ke hisab se (Takeaway: Picked Up, Delivery: Delivered) ----
function liveLabelFor(status: LiveStatus, mode: OrderMode): string {
  if (status === "served") {
    if (mode === "takeaway") return "Picked Up";
    if (mode === "delivery") return "Delivered";
    return "Served";
  }
  if (status === "ready" && mode === "takeaway") return "Ready for Pickup";
  if (status === "ready" && mode === "delivery") return "Out for Delivery";
  if (status === "received") return "New";
  if (status === "preparing") return "Preparing";
  return "Ready";
}

const LIVE_BADGE: Record<LiveStatus, string> = {
  received: "bg-red-500",
  preparing: "bg-amber-500",
  ready: "bg-green-600",
  served: "bg-gray-500",
};

// ---- 4 steps — har order card par dikhte hain — MODE ke hisab se ----
// Dine-in: order table par serve hota hai. Takeaway: customer counter se le jata hai.
// Delivery: rider order le kar nikalta hai, phir ghar par deliver karta hai.
function stepsFor(mode: OrderMode): string[] {
  if (mode === "takeaway") return ["New", "Preparing", "Ready for Pickup", "Picked Up"];
  if (mode === "delivery") return ["New", "Preparing", "Out for Delivery", "Delivered"];
  return ["New", "Preparing", "Ready", "Served"];
}

// ---- Station timers — har order ke items se station nikalo ----
// Chai wali cheez → Chai; Coffee wali cheez → Coffee; baaki (snacks) → Snacks.
// Sirf wohi stations dikhao jo order me asal me hain.
type Station = "Chai" | "Coffee" | "Snacks";
const STATION_ORDER: Station[] = ["Chai", "Coffee", "Snacks"];
const OVERDUE_MS = 5 * 60 * 1000; // 5 minute
const ORDER_LIMIT_MS = 15 * 60 * 1000; // 15 minute — live order ka countdown

function stationsFor(items: { name: string; qty: number }[]): Station[] {
  const used = new Set<Station>();
  for (const it of items) {
    const name = it.name.toLowerCase();
    if (name.includes("chai") || name.includes("tea")) used.add("Chai");
    else if (name.includes("coffee") || name.includes("espresso") || name.includes("latte") || name.includes("cappuccino")) used.add("Coffee");
    else used.add("Snacks");
  }
  return STATION_ORDER.filter((s) => used.has(s));
}

// ---- Timer mm:ss me dikhao (0:00 se shuru) ----
function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

// ---- Countdown mm:ss — 15 minute se neeche ginna (0:00 par TIME UP) ----
function formatRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

// ---- Station chips — har station ka apna timer; 5 minute se zyada ho to laal ----
function StationChips({ stations, elapsedMs }: { stations: Station[]; elapsedMs: number }) {
  if (stations.length === 0) return null;
  const overdue = elapsedMs > OVERDUE_MS;
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {stations.map((s) => (
        <span
          key={s}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ${
            overdue ? "bg-red-600 text-white" : "bg-amber-100 text-amber-900"
          }`}
        >
          <Timer className="h-4 w-4" />
          {s} · {formatElapsed(elapsedMs)}
        </span>
      ))}
    </div>
  );
}

function readStatus(): LiveStatus | null {
  try {
    const v = localStorage.getItem(STATUS_KEY);
    if (v === "received" || v === "preparing" || v === "ready" || v === "served") return v;
  } catch {
    // localStorage na chale to null
  }
  return null;
}

function readCartItems(): { name: string; qty: number }[] | null {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.map((it: { name: string; qty: number }) => ({ name: it.name, qty: it.qty }));
  } catch {
    return null;
  }
}

// ---- Cart poora parho (price ke saath) — history record ke liye ----
function readCartFull(): { name: string; qty: number; price: number }[] | null {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.map((it: { name: string; qty: number; price: number }) => ({
      name: String(it.name || ""),
      qty: Number(it.qty) || 1,
      price: Number(it.price) || 0,
    }));
  } catch {
    return null;
  }
}

function readTable(): number {
  try {
    const n = parseInt(localStorage.getItem(TABLE_KEY) || "5", 10);
    return Number.isFinite(n) && n > 0 ? n : 5;
  } catch {
    return 5;
  }
}

// ---- Order serve ho gaya — history me record save karo (Order History page ke liye) ----
function recordHistory(
  table: number,
  items: { name: string; qty: number; price: number }[],
  mode: OrderMode = "dine-in",
  customerName = ""
) {
  try {
    const total = items.reduce((s, it) => s + (Number(it.price) || 0) * it.qty, 0);
    const payment = localStorage.getItem(PAYMENT_KEY) || "Pending";
    const now = new Date();
    const entry = {
      id: Date.now(),
      date: now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      time: now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      table,
      mode,
      customer: customerName,
      items: items.map((it) => ({ name: it.name, qty: it.qty, price: Number(it.price) || 0 })),
      total,
      payment,
      status: "Served",
    };
    const raw = localStorage.getItem(HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : null;
    const arr = Array.isArray(list) ? list : [];
    arr.unshift(entry);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(arr));
  } catch {
    // history save na ho to bhi order serve ho jaye
  }
}

// ---- Naye order ki awaz — double beep (Web Audio API) ----
function playBeep() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {
        // browser ne awaz rok di — ignore
      });
    }
    const beep = (start: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + 0.25);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + 0.3);
    };
    beep(0);
    beep(0.35);
  } catch {
    // awaz na chale to kuch nahi — screen par order dikh hi raha hai
  }
}

// ---- Naye order ki awaz me bolna — Hindi, female voice (mode ke hisab se) ----
function speakOrder(table: number, mode: OrderMode) {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const text =
      mode === "takeaway"
        ? "टेकअवे का नया ऑर्डर आया है"
        : mode === "delivery"
          ? "डिलीवरी का नया ऑर्डर आया है"
          : `टेबल ${table} का नया ऑर्डर आया है`;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "hi-IN";
    u.rate = 1;
    // Hindi female voice dhoondo — mile to wahi, warna koi bhi Hindi voice
    try {
      const voices = window.speechSynthesis.getVoices();
      const hindi = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("hi"));
      const female =
        hindi.find((v) => /female|महिला|lekha|heera|google हिन्दी/i.test(v.name)) || hindi[0];
      if (female) u.voice = female;
    } catch {
      // voice na mile to default Hindi voice bolegi
    }
    window.speechSynthesis.speak(u);
  } catch {
    // bolna na chale to beep hi kafi hai
  }
}

// ---- Late alarm — 1 minute se kam bache ya time khatm — tez triple beep ----
function playAlarm() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {
        // browser ne awaz rok di — ignore
      });
    }
    const beep = (start: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 1200;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + start);
      gain.gain.exponentialRampToValueAtTime(0.5, ctx.currentTime + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + 0.25);
      osc.start(ctx.currentTime + start);
      osc.stop(ctx.currentTime + start + 0.3);
    };
    beep(0);
    beep(0.3);
    beep(0.6);
  } catch {
    // awaz na chale to kuch nahi — screen par timer laal dikh hi raha hai
  }
}

// ---- Aik hi button — sirf agla kaam (har card par waisa hi) ----
type NextAction = { label: string; color: string; icon: "flame" | "check" | "bell" | "trash" };

function nextAction(step: number, mode: OrderMode = "dine-in"): NextAction {
  if (step === 0) return { label: "Start Preparing", color: "bg-amber-800 hover:bg-amber-900", icon: "flame" };
  if (step === 1) {
    // Delivery: "Rider Ko De Do" tab dabao jab rider order le kar nikal raha ho —
    // customer ko tab "Out for Delivery" dikhta hai.
    if (mode === "delivery") return { label: "Rider Ko De Do", color: "bg-blue-600 hover:bg-blue-700", icon: "check" };
    return { label: "Ready Karo", color: "bg-green-600 hover:bg-green-700", icon: "check" };
  }
  if (step === 2) {
    if (mode === "takeaway") return { label: "Picked Up — De Diya", color: "bg-gray-800 hover:bg-gray-900", icon: "bell" };
    if (mode === "delivery") return { label: "Delivered", color: "bg-gray-800 hover:bg-gray-900", icon: "bell" };
    return { label: "Serve Karo", color: "bg-gray-800 hover:bg-gray-900", icon: "bell" };
  }
  if (mode === "takeaway") return { label: "Picked Up — Remove", color: "bg-gray-400 hover:bg-gray-500", icon: "trash" };
  if (mode === "delivery") return { label: "Delivered — Remove", color: "bg-gray-400 hover:bg-gray-500", icon: "trash" };
  return { label: "Served — Remove", color: "bg-gray-400 hover:bg-gray-500", icon: "trash" };
}

function ActionIcon({ icon }: { icon: NextAction["icon"] }) {
  if (icon === "flame") return <Flame className="h-6 w-6" />;
  if (icon === "check") return <Check className="h-6 w-6" />;
  if (icon === "bell") return <BellRing className="h-6 w-6" />;
  return <Trash2 className="h-6 w-6" />;
}

// ---- 4-step progress — current step highlight, pehle wale green tick ----
function Progress({ step, steps }: { step: number; steps: string[] }) {
  return (
    <div className="mt-6 flex items-center">
      {steps.map((label, i) => {
        const done = i < step || step >= 3;
        const current = i === step && step < 3;
        return (
          <div key={label} className={`flex items-center ${i < steps.length - 1 ? "flex-1" : ""}`}>
            <div className="flex flex-col items-center">
              <div
                className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold ${
                  done
                    ? "bg-green-600 text-white"
                    : current
                      ? "bg-amber-800 text-white ring-4 ring-amber-100"
                      : "bg-gray-200 text-gray-500"
                }`}
              >
                {done ? <Check className="h-5 w-5" /> : i + 1}
              </div>
              <p
                className={`mt-2 w-20 text-center text-xs font-bold ${
                  done ? "text-green-700" : current ? "text-amber-900" : "text-gray-400"
                }`}
              >
                {label}
              </p>
            </div>
            {i < steps.length - 1 && (
              <div className={`mx-2 mb-6 h-1 flex-1 rounded-full ${done ? "bg-green-500" : "bg-gray-200"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---- Aik order card — LIVE aur demo dono ke liye waisa hi ----
// mode + customer mile to card mode badge + customer info dikhata hai
// (Takeaway: naam · phone · pickup time / Delivery: naam · phone · address).
// Na mile to purana "Table N" dikhta hai (demo orders).
function OrderCard({
  title,
  table,
  items,
  time,
  step,
  badge,
  highlight,
  onNext,
  note,
  stations,
  elapsedMs,
  mode,
  customer,
  countdownMs,
}: {
  title: string;
  table: number;
  items: { name: string; qty: number }[];
  time: string;
  step: number;
  badge: { label: string; color: string };
  highlight: boolean;
  onNext: () => void;
  note?: string;
  stations: Station[];
  elapsedMs: number;
  mode?: OrderMode;
  customer?: Customer;
  countdownMs?: number | null;
}) {
  const action = nextAction(step, mode);
  return (
    <div
      className={`rounded-2xl bg-white p-6 shadow-md ${
        highlight ? "border-2 border-amber-700" : "border border-gray-100"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-2xl font-extrabold">{title}</p>
          {mode === "takeaway" ? (
            <>
              <p className="mt-1 text-3xl font-extrabold text-amber-800">Takeaway</p>
              {customer && customer.name && (
                <p className="mt-1 font-bold">
                  {customer.name} · {customer.phone}
                </p>
              )}
              <p className="text-sm text-gray-500">Pickup: {customer?.pickupTime || "20"} min me</p>
            </>
          ) : mode === "delivery" ? (
            <>
              <p className="mt-1 text-3xl font-extrabold text-amber-800">Delivery</p>
              {customer && customer.name && (
                <p className="mt-1 font-bold">
                  {customer.name} · {customer.phone}
                </p>
              )}
              {customer && customer.address && (
                <p className="text-sm text-gray-500">
                  {customer.address}
                  {customer.area ? `, ${customer.area}` : ""}
                </p>
              )}
            </>
          ) : (
            <p className="mt-1 text-3xl font-extrabold text-amber-800">Table {table}</p>
          )}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <span className={`rounded-full px-4 py-1.5 text-sm font-bold text-white ${badge.color}`}>
            {badge.label}
          </span>
          {mode === "takeaway" && (
            <span className="rounded-full bg-gray-900 px-3 py-1 text-xs font-bold text-white">TAKEAWAY</span>
          )}
          {mode === "delivery" && (
            <span className="rounded-full bg-blue-600 px-3 py-1 text-xs font-bold text-white">DELIVERY</span>
          )}
        </div>
      </div>

      <Progress step={step} steps={stepsFor(mode || "dine-in")} />

      {/* ---- 15-minute countdown — 1 minute se kam bache to laal + alarm ---- */}
      {countdownMs !== undefined && countdownMs !== null && (
        <div
          className={`mt-4 flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-xl font-extrabold ${
            countdownMs <= 0
              ? "animate-pulse bg-red-600 text-white"
              : countdownMs < 60000
                ? "animate-pulse bg-red-600 text-white"
                : "bg-amber-100 text-amber-900"
          }`}
        >
          <Timer className="h-6 w-6" />
          {countdownMs <= 0
            ? "TIME UP — late ho gaya!"
            : countdownMs < 60000
              ? `${formatRemaining(countdownMs)} baki — JALDI KARO!`
              : `${formatRemaining(countdownMs)} baki`}
        </div>
      )}

      <ul className="mt-6 space-y-2">
        {items.map((it, i) => (
          <li key={i} className="flex justify-between border-b border-gray-100 pb-2 text-lg">
            <span>{it.name}</span>
            <span className="font-extrabold">× {it.qty}</span>
          </li>
        ))}
      </ul>

      {/* ---- Station timers — sirf woh stations jo is order me hain ---- */}
      <StationChips stations={stations} elapsedMs={elapsedMs} />

      <p className="mt-3 flex items-center gap-1.5 text-sm text-gray-500">
        <Clock className="h-4 w-4" /> {time}
      </p>

      <button
        onClick={onNext}
        className={`mt-5 flex w-full items-center justify-center gap-2 rounded-full px-4 py-4 text-lg font-bold text-white ${action.color}`}
      >
        <ActionIcon icon={action.icon} /> {action.label}
      </button>
      {note && <p className="mt-3 text-center text-sm font-semibold text-green-700">{note}</p>}
    </div>
  );
}

// ---- Service requests — customer ki table se Pani / Bill / Table saaf ----
// localStorage "abusum_service_requests": [{ id, table, type, time }]
// Track page se aati hain, kitchen/counter "Ho gaya" dabate hi khatam hoti hain.
type ServiceType = "water" | "bill" | "clean";
type ServiceRequest = { id: number; table: number; type: ServiceType; time: string };
const SERVICE_KEY = "abusum_service_requests";
const SERVICE_LABELS: Record<ServiceType, string> = {
  water: "Pani chahiye",
  bill: "Bill chahiye",
  clean: "Table saaf karo",
};

function readServiceRequests(): ServiceRequest[] {
  try {
    const raw = localStorage.getItem(SERVICE_KEY);
    const list = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(list)) return [];
    return list.filter(
      (r: any) =>
        r && typeof r.id === "number" && Number(r.table) > 0 &&
        (r.type === "water" || r.type === "bill" || r.type === "clean")
    );
  } catch {
    return [];
  }
}

export default function KitchenPage() {
  const [orders, setOrders] = useState<Order[]>(INITIAL_ORDERS);

  // ---- Timers har second update hon — warna ghadi ruk jayegi ----
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // ---- Demo orders ke station timers — "Start Preparing" se shuru, "Ready Karo" par ruk jaye ----
  // Jo demo order pehle se Preparing/Ready hai, us ka timer page khulte hi 0:00 se shuru hota hai.
  const [prepMap, setPrepMap] = useState<Record<number, { start: number; end: number | null }>>(() => {
    const m: Record<number, { start: number; end: number | null }> = {};
    const t = Date.now();
    for (const o of INITIAL_ORDERS) {
      if (o.status === "Preparing" || o.status === "Ready") m[o.id] = { start: t, end: null };
    }
    return m;
  });

  // ---- Live order (customer ka asli order) — cart + status se ----
  const [liveItems, setLiveItems] = useState<{ name: string; qty: number }[] | null>(null);
  const [liveTable, setLiveTable] = useState(5);
  const [liveStatus, setLiveStatus] = useState<LiveStatus | null>(null);
  // Live order ka mode + customer (takeaway/delivery ke liye)
  const [liveMode, setLiveMode] = useState<OrderMode>("dine-in");
  const [liveCustomer, setLiveCustomer] = useState<Customer>(EMPTY_CUSTOMER);
  // Customer ne order cancel kiya (double / ghalat order) — live card ki jagah red warning
  const [liveCancelled, setLiveCancelled] = useState(false);
  const liveSinceRef = useRef<number | null>(null);
  // Live order ka station timer — "preparing" hote hi shuru, "ready" hote hi ruk jaye
  const livePrepStartRef = useRef<number | null>(null);
  const livePrepEndRef = useRef<number | null>(null);

  // ---- Awaz On/Off — naye order par beep + bolna (default On) ----
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(true);
  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  // ---- Service requests — har 2 second me dobara parho ----
  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>([]);
  useEffect(() => {
    const refresh = () => setServiceRequests(readServiceRequests());
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, []);

  const doneServiceRequest = (id: number) => {
    try {
      const next = readServiceRequests().filter((r) => r.id !== id);
      localStorage.setItem(SERVICE_KEY, JSON.stringify(next));
      setServiceRequests(next);
    } catch {
      // localStorage na chale to bhi screen se hata do
      setServiceRequests((prev) => prev.filter((r) => r.id !== id));
    }
  };

  // ---- Chat — live table se staff chat (Supabase) ----
  // Chat wali table — live order aaye to us ki table khud lag jati hai,
  // warna neeche buttons se koi bhi table chuno.
  const [chatTable, setChatTable] = useState(5);
  const [staffName, setStaffName] = useState("Kitchen");
  useEffect(() => {
    try {
      const n = localStorage.getItem("abusum_staff_name");
      if (n) setStaffName(n);
    } catch {
      // localStorage na chale to "Kitchen" naam hi rahe
    }
  }, []);

  // ---- Naye order ki pehchan — pehle nahi tha, ab aaya ----
  const prevLiveRef = useRef(false);
  const prevStatusRef = useRef<LiveStatus | null>(null);

  const alertNewOrder = (table: number, mode: OrderMode) => {
    if (!soundOnRef.current) return;
    playBeep();
    speakOrder(table, mode);
  };

  // ---- Live order + status har 2 second me dobara parho (poll) ----
  useEffect(() => {
    const refresh = () => {
      try {
        const items = readCartItems();
        setLiveItems(items);
        setLiveTable(readTable());
        setLiveMode(readMode());
        setLiveCustomer(readCustomer());
        let status = readStatus();
        // Cart me order hai aur status abhi tak nahi bana — to "received" se shuru karo
        if (items && items.length > 0 && !status) {
          status = "received";
          localStorage.setItem(STATUS_KEY, status);
        }
        setLiveStatus(status);
        // Customer ne order cancel kiya? (tracking page se "cancelled" flag)
        let cancelled = false;
        try {
          cancelled = localStorage.getItem(CANCELLED_KEY) === "true";
        } catch {
          // ignore
        }
        setLiveCancelled(cancelled);
        // Live order pehli dafa aaya — time note karo
        if (items && items.length > 0 && liveSinceRef.current === null) {
          liveSinceRef.current = Date.now();
        }
        if (!items) liveSinceRef.current = null;
        // ---- Station timer: preparing hote hi shuru, ready hote hi ruk jaye ----
        if (status === "preparing" && livePrepStartRef.current === null) {
          livePrepStartRef.current = Date.now();
          livePrepEndRef.current = null;
        }
        if (status === "ready") {
          if (livePrepStartRef.current === null) livePrepStartRef.current = Date.now();
          if (livePrepEndRef.current === null) livePrepEndRef.current = Date.now();
        }
        if (status === "received" || status === "served" || !items) {
          if (status === "received") {
            livePrepStartRef.current = null;
            livePrepEndRef.current = null;
          }
        }
        // ---- Naya order aaya? Pehle nahi tha, ab "received" hai — awaz bajao ----
        const hadLive = prevLiveRef.current;
        const wasStatus = prevStatusRef.current;
        if (items && items.length > 0 && status === "received" && (!hadLive || wasStatus !== "received")) {
          alertNewOrder(readTable(), readMode());
        }
        prevLiveRef.current = !!(items && items.length > 0);
        prevStatusRef.current = status;
      } catch {
        // localStorage na chale to sample orders hi dikhao
      }
    };
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Live order ki table aaye to chat bhi usi table par chala jaye ----
  // (Manual table select tab bhi rehta hai — live table tab badalti hai jab order badle.)
  useEffect(() => {
    setChatTable(liveTable);
  }, [liveTable]);

  // ---- Live order ka status badlo — tracking page par bhi waisa hi dikhega ----
  const setStatus = (s: LiveStatus) => {
    try {
      localStorage.setItem(STATUS_KEY, s);
    } catch {
      // localStorage na chale to bhi screen par dikhao
    }
    setLiveStatus(s);
  };

  // ---- Order serve ho gaya — status + cart clear karo, agla order fresh shuru hoga ----
  const clearLiveOrder = () => {
    try {
      localStorage.removeItem(STATUS_KEY);
      localStorage.removeItem(CART_KEY);
      localStorage.removeItem(CANCELLED_KEY);
    } catch {
      // ignore
    }
    setLiveStatus(null);
    setLiveCancelled(false);
    setLiveItems(null);
    liveSinceRef.current = null;
    livePrepStartRef.current = null;
    livePrepEndRef.current = null;
  };

  const move = (id: number, next: Order["status"]) =>
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: next } : o)));

  const served = (id: number) => setOrders((prev) => prev.filter((o) => o.id !== id));

  // ---- Upar wale counters — sample orders + live order dono ----
  const count = (s: Order["status"]) => {
    let n = orders.filter((o) => o.status === s).length;
    if (liveStatus === "received" && s === "New") n += 1;
    if (liveStatus === "preparing" && s === "Preparing") n += 1;
    if (liveStatus === "ready" && s === "Ready") n += 1;
    return n;
  };

  const sampleStep = (s: Order["status"]) => (s === "New" ? 0 : s === "Preparing" ? 1 : 2);
  const sampleBadge = (s: Order["status"]) =>
    s === "New"
      ? { label: "New", color: "bg-red-500" }
      : s === "Preparing"
        ? { label: "Preparing", color: "bg-amber-500" }
        : { label: "Ready", color: "bg-green-600" };
  const sampleNext = (o: Order) => {
    if (o.status === "New") {
      // Start Preparing — station timer abhi se shuru
      setPrepMap((prev) => ({ ...prev, [o.id]: { start: Date.now(), end: null } }));
      move(o.id, "Preparing");
    } else if (o.status === "Preparing") {
      // Ready Karo — station timer yahin ruk jaye
      setPrepMap((prev) => {
        const cur = prev[o.id];
        if (!cur) return prev;
        return { ...prev, [o.id]: { ...cur, end: Date.now() } };
      });
      move(o.id, "Ready");
    } else served(o.id);
  };

  // ---- Demo order ka station timer — abhi tak start nahi hua to 0:00 ----
  const sampleElapsed = (o: Order): number => {
    const p = prepMap[o.id];
    if (!p) return 0;
    return (p.end ?? now) - p.start;
  };

  const liveStep =
    liveStatus === "received" ? 0 : liveStatus === "preparing" ? 1 : liveStatus === "ready" ? 2 : 3;
  const liveNext = () => {
    if (liveStatus === "received") setStatus("preparing");
    else if (liveStatus === "preparing") setStatus("ready");
    else if (liveStatus === "ready") {
      // ---- Serve Karo — pehle history me record save karo, phir status badlo ----
      const full = readCartFull();
      if (full && full.length > 0) recordHistory(liveTable, full, liveMode, liveCustomer.name);
      setStatus("served");
    } else clearLiveOrder();
  };
  const liveMins = liveSinceRef.current
    ? Math.floor((Date.now() - liveSinceRef.current) / 60000)
    : 0;
  const liveTime = liveMins < 1 ? "Abhi aaya — just now" : `${liveMins} min ago`;
  const liveElapsed =
    livePrepStartRef.current === null
      ? 0
      : (livePrepEndRef.current ?? now) - livePrepStartRef.current;

  // ---- Live order ka 15-minute countdown — order aate hi shuru ----
  const liveRemainingMs =
    liveSinceRef.current === null ? null : ORDER_LIMIT_MS - (now - liveSinceRef.current);

  // ---- Countdown alarm — 1 minute se kam bache ya time khatm ho — aik dafa bajao ----
  const liveAlarmRef = useRef<"ok" | "warned" | "timeup">("ok");
  useEffect(() => {
    if (!liveItems || liveItems.length === 0 || !liveStatus || liveStatus === "served" || liveCancelled) {
      liveAlarmRef.current = "ok";
      return;
    }
    if (liveSinceRef.current === null) return;
    const remaining = ORDER_LIMIT_MS - (now - liveSinceRef.current);
    if (remaining <= 0) {
      if (liveAlarmRef.current !== "timeup") {
        liveAlarmRef.current = "timeup";
        if (soundOnRef.current) playAlarm();
      }
    } else if (remaining < 60000) {
      if (liveAlarmRef.current === "ok") {
        liveAlarmRef.current = "warned";
        if (soundOnRef.current) playAlarm();
      }
    }
  }, [now, liveItems, liveStatus, liveCancelled]);

  // ---- Live order ka naam — banner + card ke liye (mode ke hisab se) ----
  const liveLabel =
    liveMode === "takeaway"
      ? "Takeaway order"
      : liveMode === "delivery"
        ? "Delivery order"
        : `Table ${liveTable} ka order`;

  // ---- 5 minute se zyada ho gaya? Laal chip + upar laal banner ----
  const overdue: string[] = [];
  if (liveItems && liveItems.length > 0 && liveStatus && liveStatus !== "served" && !liveCancelled && liveElapsed > OVERDUE_MS) {
    overdue.push(liveLabel);
  }
  for (const o of orders) {
    if (o.status === "Preparing" || o.status === "Ready") {
      if (sampleElapsed(o) > OVERDUE_MS) overdue.push(`Table ${o.table} ka order`);
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      <header className="bg-gray-900 px-4 py-4 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-2xl font-bold">
            <ChefHat className="h-7 w-7 text-amber-600" /> Kitchen Display
          </p>
          <div className="flex items-center gap-2">
            {/* ---- Awaz On/Off — naye order ki beep + bolna ---- */}
            <button
              onClick={() => setSoundOn((v) => !v)}
              className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
                soundOn ? "bg-green-600 text-white" : "bg-gray-800 text-gray-300"
              }`}
            >
              {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
              Awaz: {soundOn ? "On" : "Off"}
            </button>
            <p className="flex items-center gap-2 rounded-full bg-gray-800 px-4 py-2 text-sm font-semibold">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
              </span>
              LIVE · {count("New")} new orders
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {/* ============ LATE ORDER BANNER — koi station 5 minute se zyada ho gaya ============ */}
        {overdue.length > 0 && (
          <div role="alert" className="mb-6 space-y-2">
            {overdue.map((label, i) => (
              <p
                key={`${label}-${i}`}
                className="flex items-center gap-2 rounded-2xl bg-red-600 px-5 py-3 text-base font-bold text-white shadow-md"
              >
                <AlertTriangle className="h-5 w-5 shrink-0" />
                {label} 5 minute se zyada ho gaya!
              </p>
            ))}
          </div>
        )}

        {/* ============ GUIDE — pehle ye parho ============ */}
        <div className="rounded-2xl bg-white p-5 shadow-md">
          <p className="text-base font-bold text-gray-700">Kaise kaam karega?</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <p className="flex items-center gap-3 rounded-xl bg-amber-50 px-4 py-3 text-base font-semibold">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-amber-800 text-base font-bold text-white">1</span>
              Naya order aaye → Start Preparing dabao
            </p>
            <p className="flex items-center gap-3 rounded-xl bg-green-50 px-4 py-3 text-base font-semibold">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-600 text-base font-bold text-white">2</span>
              Order tayyar ho → Ready Karo dabao (Delivery: rider ko de do)
            </p>
            <p className="flex items-center gap-3 rounded-xl bg-gray-100 px-4 py-3 text-base font-semibold">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gray-800 text-base font-bold text-white">3</span>
              Order pahuncha do → Serve Karo dabao (Takeaway: De Diya · Delivery: Delivered)
            </p>
          </div>
        </div>

        {/* ============ COUNTERS ============ */}
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl bg-red-500 p-5 text-center text-white shadow-md">
            <p className="text-4xl font-extrabold">{count("New")}</p>
            <p className="text-lg font-bold">New</p>
            <p className="text-sm opacity-90">Naya order</p>
          </div>
          <div className="rounded-2xl bg-amber-500 p-5 text-center text-white shadow-md">
            <p className="text-4xl font-extrabold">{count("Preparing")}</p>
            <p className="text-lg font-bold">Preparing</p>
            <p className="text-sm opacity-90">Ban raha hai</p>
          </div>
          <div className="rounded-2xl bg-green-600 p-5 text-center text-white shadow-md">
            <p className="text-4xl font-extrabold">{count("Ready")}</p>
            <p className="text-lg font-bold">Ready</p>
            <p className="text-sm opacity-90">Tayyar hai</p>
          </div>
        </div>

        {/* ============ LIVE ORDER — customer ka asli order (cart se) ============ */}
        <div className="mt-10">
          <p className="mb-4 flex items-center gap-2 text-xl font-extrabold">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-green-500" />
            </span>
            LIVE — Customer ka order
          </p>
          {liveItems && liveItems.length > 0 && liveStatus ? (
            liveCancelled ? (
              <div className="rounded-2xl border-2 border-red-500 bg-red-50 p-6 shadow-md">
                <p className="text-2xl font-extrabold text-red-700">⚠️ ORDER CANCELLED</p>
                <p className="mt-1 text-3xl font-extrabold text-amber-800">
                  {liveMode === "takeaway"
                    ? "Takeaway"
                    : liveMode === "delivery"
                      ? "Delivery"
                      : `Table ${liveTable}`}
                </p>
                {liveCustomer.name && (
                  <p className="mt-1 font-bold">
                    {liveCustomer.name} · {liveCustomer.phone}
                  </p>
                )}
                <ul className="mt-4 space-y-2">
                  {liveItems.map((it, i) => (
                    <li key={i} className="flex justify-between border-b border-red-100 pb-2 text-lg">
                      <span>{it.name}</span>
                      <span className="font-extrabold">× {it.qty}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-sm font-semibold text-red-700">
                  Customer ne cancel kiya (double / ghalat order) — ye order NAHI banana.
                </p>
                <button
                  onClick={clearLiveOrder}
                  className="mt-5 w-full rounded-full bg-red-600 px-4 py-4 text-lg font-bold text-white"
                >
                  Remove Karo
                </button>
              </div>
            ) : (
            <OrderCard
              title="Customer ka order"
              table={liveTable}
              items={liveItems}
              time={liveTime}
              step={liveStep}
              badge={{ label: liveLabelFor(liveStatus, liveMode), color: LIVE_BADGE[liveStatus] }}
              highlight
              onNext={liveNext}
              note={
                liveStatus === "served"
                  ? liveMode === "takeaway"
                    ? "Picked Up — customer order le gaya. Record History me save ho gaya."
                    : liveMode === "delivery"
                      ? "Delivered — order ghar par pahunch gaya. Record History me save ho gaya."
                      : "Serve ho gaya — customer kha raha hai, ab Pay Bill karega. Record History me save ho gaya."
                  : undefined
              }
              stations={stationsFor(liveItems)}
              elapsedMs={liveElapsed}
              mode={liveMode}
              customer={liveCustomer}
              countdownMs={liveStatus === "served" ? null : liveRemainingMs}
            />
            )
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-white p-8 text-center shadow-sm">
              <p className="text-lg font-semibold text-gray-500">
                Koi live order nahi hai — customer order karega to yahan dikhega, beep bajegi aur awaz aayegi.
              </p>
            </div>
          )}
        </div>

        {/* ============ TABLE REQUESTS — Pani / Bill / Table saaf ============ */}
        <div className="mt-10">
          <p className="mb-1 text-xl font-extrabold">Table Requests</p>
          <p className="mb-4 text-sm text-gray-500">
            Customer ne table se Pani, Bill ya Table saaf karne ki request bheji hai — kar ke &quot;Ho gaya&quot; dabao.
          </p>
          {serviceRequests.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-white p-6 text-center shadow-sm">
              <p className="text-lg font-semibold text-gray-500">Koi request nahi hai.</p>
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
                    <Check className="h-5 w-5" /> Ho gaya
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ============ CHAT — table se baat karo (Supabase) ============ */}
        <div className="mt-10">
          <p className="mb-1 text-xl font-extrabold">Table se Chat</p>
          <p className="mb-4 text-sm text-gray-500">
            Customer chat karega to yahan dikhega — jawab do, bill bhi chat me bhej sakte ho (counter se).
          </p>
          {/* Chat wali table chuno — live order ki table khud lag jati hai */}
          <div className="mb-3 flex flex-wrap gap-2">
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
          <ChatBox tableNumber={chatTable} sender="staff" senderName={staffName} />
        </div>

        {/* ============ DEMO ORDERS (sample) ============ */}
        <div className="mt-10">
          <p className="mb-1 text-xl font-extrabold">Demo orders (sample)</p>
          <p className="mb-4 text-sm text-gray-500">
            Ye sample hain — asli order upar LIVE me aayega.
          </p>
          <div className="grid gap-6 md:grid-cols-2">
            {orders.map((o) => (
              <OrderCard
                key={o.id}
                title={`Order #${o.id}`}
                table={o.table}
                items={o.items}
                time={o.time}
                step={sampleStep(o.status)}
                badge={sampleBadge(o.status)}
                highlight={false}
                onNext={() => sampleNext(o)}
                stations={stationsFor(o.items)}
                elapsedMs={sampleElapsed(o)}
              />
            ))}
            {orders.length === 0 && (
              <p className="rounded-2xl bg-white p-8 text-center text-lg text-gray-500 md:col-span-2">
                Koi demo order nahi — sab serve ho gaye.
              </p>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
