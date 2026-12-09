"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChefHat, Clock, Flame, Check, BellRing, Trash2, Volume2, VolumeX, Timer, AlertTriangle, Droplets, Sparkles, Receipt, LayoutDashboard } from "lucide-react";
import ChatBox from "../../components/ChatBox";
import {
  fetchLatestActiveOrder,
  fetchOrderById,
  getDismissedOrderId,
  markOrderDismissed,
  subscribeToLiveOrders,
  updateOrderStatus,
  type SupabaseOrder,
} from "../../lib/supabase-orders";

// ---- Live order status — customer ki tracking page ke saath share hota hai ----
// localStorage "abusum_order_status": "received" | "preparing" | "ready" | "served"
// Cart "abusum_cart" se items aate hain, table "abusum_table" se (na ho to Table 5)
type LiveStatus = "received" | "preparing" | "ready" | "served";
const STATUS_KEY = "abusum_order_status";
const CART_KEY = "abusum_cart";
const PLACED_KEY = "abusum_placed_order"; // Place Order ke baad ka order — kitchen yahi parhta hai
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
    const raw = localStorage.getItem(PLACED_KEY); // SIRF placed order — shopping cart kitchen ko kabhi nahi dikhna chahiye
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
    const raw = localStorage.getItem(PLACED_KEY); // SIRF placed order — shopping cart kitchen ko kabhi nahi dikhna chahiye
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

// ---- Awaz unlock — browser pehle click se pehle awaz NAHI bajne deta ----
// Pehla order aksar page khulte hi aa jata hai (koi click nahi hua hota) —
// is liye beep + bolna dono chup rehte hain. Fix: aik hi AudioContext rakho,
// page khulte hi warm up karo, aur pehli dafa kahin bhi click karte hi unlock karo.
let sharedCtx: AudioContext | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
function getAudioCtx(): AudioContext | null {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!sharedCtx) sharedCtx = new Ctx();
    if (sharedCtx.state === "suspended") sharedCtx.resume().catch(() => {});
    return sharedCtx;
  } catch {
    return null;
  }
}
function unlockAudio() {
  try {
    getAudioCtx(); // AudioContext banao + resume ki koshish karo
    const v = window.speechSynthesis.getVoices(); // voices load karna shuru karo
    if (v.length > 0) cachedVoices = v;
  } catch {
    // ignore
  }
}

// ---- Naye order ki awaz — double beep (Web Audio API) ----
function playBeep() {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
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
// ---- Naram female voice — sab se naram wali chuno (Hindi, warna female English) ----
// (Voice computer ki hoti hai — website se install nahi hoti; jo sab se naram mile wahi bolegi)
function pickSoftFemaleVoice(): SpeechSynthesisVoice | null {
  try {
    const voices = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
    if (voices.length === 0) return null;
    const hindi = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith("hi"));
    // Sab se naram Hindi female voices pehle
    const softHindi =
      hindi.find((v) => /heera|google हिन्दी|lekha/i.test(v.name)) ||
      hindi.find((v) => /female|महिला/i.test(v.name)) ||
      hindi[0];
    if (softHindi) return softHindi;
    // Hindi voice nahi — naram female English voice (Roman Hindi bolegi)
    const femaleEn =
      voices.find((v) => /zira|samantha|google us english|aria|jenny|natural/i.test(v.name)) ||
      voices.find((v) => /female/i.test(v.name));
    return femaleEn || null;
  } catch {
    return null;
  }
}

// ---- Bolna — Hindi voice ho to Devanagari, warna Roman Hindi (naram, halki raftaar) ----
// Pehla order aksar voices load hone se pehle aa jata hai — is liye pehle
// bolne ki koshish karo, na ho to voices aate hi bolo (800ms me bhi na aayen
// to default voice se bolo) — pehle order ki awaz ab nahi chhootegi.
function speakText(devanagari: string, roman: string) {
  try {
    if (!("speechSynthesis" in window)) return;
    let done = false;
    const trySpeak = () => {
      if (done) return;
      done = true;
      try {
        window.speechSynthesis.cancel();
        const voice = pickSoftFemaleVoice();
        const isHindi = voice !== null && voice.lang.toLowerCase().startsWith("hi");
        const u = new SpeechSynthesisUtterance(isHindi ? devanagari : roman);
        u.lang = "hi-IN";
        u.rate = 0.9; // halki slow — naram lage
        u.pitch = 1.15; // halki unchi — female jaisi naram
        u.volume = 1;
        if (voice) u.voice = voice;
        window.speechSynthesis.speak(u);
      } catch {
        // bolna na chale to beep hi kafi hai
      }
    };
    const voices = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
    if (voices.length > 0) {
      trySpeak();
    } else {
      window.speechSynthesis.addEventListener("voiceschanged", trySpeak, { once: true });
      setTimeout(trySpeak, 800);
    }
  } catch {
    // bolna na chale to beep hi kafi hai
  }
}

function speakOrder(table: number, mode: OrderMode) {
  if (mode === "takeaway") speakText("टेकअवे का नया ऑर्डर आया है", "Takeaway ka naya order aaya hai");
  else if (mode === "delivery") speakText("डिलीवरी का नया ऑर्डर आया है", "Delivery ka naya order aaya hai");
  else speakText(`टेबल ${table} का नया ऑर्डर आया है`, `Table ${table} ka naya order aaya hai`);
}

// ---- Service request ki awaz — Pani / Bill / Table saaf (female, naram) ----
function speakRequest(table: number, type: ServiceType) {
  if (type === "water") speakText(`टेबल ${table} को पानी चाहिए`, `Table ${table} ko pani chahiye`);
  else if (type === "bill") speakText(`टेबल ${table} का बिल चाहिए`, `Table ${table} ka bill chahiye`);
  else speakText(`टेबल ${table} की टेबल साफ़ करनी है`, `Table ${table} ki table saaf karni hai`);
}

// ---- Late alarm — 1 minute se kam bache ya time khatm — tez triple beep ----
function playAlarm() {
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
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
      className={`rounded-2xl bg-white p-4 shadow-md ${
        highlight ? "border-2 border-amber-700" : "border border-gray-100"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-lg font-extrabold">{title}</p>
          {mode === "takeaway" ? (
            <>
              <p className="mt-1 text-xl font-extrabold text-amber-800">Takeaway</p>
              {customer && customer.name && (
                <p className="mt-1 font-bold">
                  {customer.name} · {customer.phone}
                </p>
              )}
              <p className="text-sm text-gray-500">Pickup: {customer?.pickupTime || "20"} min me</p>
            </>
          ) : mode === "delivery" ? (
            <>
              <p className="mt-1 text-xl font-extrabold text-amber-800">Delivery</p>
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
            <p className="mt-1 text-xl font-extrabold text-amber-800">Table {table}</p>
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
          className={`mt-4 flex items-center justify-center gap-2 rounded-2xl px-4 py-2 text-base font-extrabold ${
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

      <ul className="mt-4 space-y-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex justify-between border-b border-gray-100 pb-1.5 text-sm">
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
        className={`mt-4 flex w-full items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold text-white ${action.color}`}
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
  // ---- Timers har second update hon — warna ghadi ruk jayegi ----
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // ---- Live order (customer ka asli order) — cart + status se ----
  const [liveItems, setLiveItems] = useState<{ name: string; qty: number }[] | null>(null);
  const [liveTable, setLiveTable] = useState(5);
  const [liveStatus, setLiveStatus] = useState<LiveStatus | null>(null);
  // Live order ka mode + customer (takeaway/delivery ke liye)
  const [liveMode, setLiveMode] = useState<OrderMode>("dine-in");
  const [liveCustomer, setLiveCustomer] = useState<Customer>(EMPTY_CUSTOMER);
  // Supabase se naya order aate hi screen foran update ho — sync ke baad refresh turant chale
  const [sbTick, setSbTick] = useState(0);
  // Customer ne order cancel kiya (double / ghalat order) — live card ki jagah red warning
  const [liveCancelled, setLiveCancelled] = useState(false);
  const liveSinceRef = useRef<number | null>(null);
  // Live order ka station timer — "preparing" hote hi shuru, "ready" hote hi ruk jaye
  const livePrepStartRef = useRef<number | null>(null);
  const livePrepEndRef = useRef<number | null>(null);

  // ---- Supabase live order — doosre device ka order bhi yahan dikhe ----
  // Supabase connect na ho to sbOrderRef null rehta hai aur neeche localStorage hi chalta hai.
  const sbOrderRef = useRef<SupabaseOrder | null>(null);
  const prevSbRowIdRef = useRef<string>("");
  // Serve + payment pata ho to aik dafa "paid" mark karo — dobara update mat bhejo
  const paidMarkedRef = useRef<string>("");

  // ---- Awaz On/Off — naye order par beep + bolna (default On) ----
  const [soundOn, setSoundOn] = useState(true);
  const soundOnRef = useRef(true);
  useEffect(() => {
    soundOnRef.current = soundOn;
  }, [soundOn]);

  // ---- Awaz ready? — browser pehle click se pehle awaz nahi bajne deta ----
  // Page khulte hi warm up karo; pehli dafa kahin bhi click karte hi ready.
  const [audioReady, setAudioReady] = useState(false);
  useEffect(() => {
    unlockAudio();
    const onVoices = () => {
      try {
        const v = window.speechSynthesis.getVoices();
        if (v.length > 0) cachedVoices = v;
      } catch {
        // ignore
      }
    };
    window.speechSynthesis.addEventListener("voiceschanged", onVoices);
    const onGesture = () => {
      unlockAudio();
      setAudioReady(true);
    };
    window.addEventListener("pointerdown", onGesture);
    window.addEventListener("keydown", onGesture);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", onVoices);
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("keydown", onGesture);
    };
  }, []);

  // ---- Upar wala notification (toast) — naya order ya request aaye to thora dikhao ----
  const [toast, setToast] = useState<{ msg: string; kind: "order" | "request" } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string, kind: "order" | "request") => {
    setToast({ msg, kind });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 8000);
  };

  // ---- Aaj serve hue — history se gino (Serve dabate hi record banta hai) ----
  const readServedToday = () => {
    try {
      const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (!Array.isArray(parsed)) return 0;
      return parsed.filter((e: any) => e && e.date === today).length;
    } catch {
      return 0;
    }
  };
  const [servedToday, setServedToday] = useState(0);

  // ---- Requests panel — header button se khulta hai (number ke sath) ----
  const [showRequests, setShowRequests] = useState(false);

  // ---- Service requests — har 2 second me dobara parho ----
  const [serviceRequests, setServiceRequests] = useState<ServiceRequest[]>([]);
  // Nayi request ki pehchan — pehle wali IDs yaad rakho
  const knownRequestIdsRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    const refresh = () => {
      const list = readServiceRequests();
      // Nayi request aayi? — upar notification + awaz
      // (Kitchen khulte hi pending request ho to us ki bhi khabar do — staff ne dekhi nahi)
      const fresh = list.filter((r) => !knownRequestIdsRef.current.has(r.id));
      if (fresh.length > 0) {
        const r = fresh[fresh.length - 1];
        showToast(`Table ${r.table} — ${SERVICE_LABELS[r.type]}`, "request");
        if (soundOnRef.current) {
          playBeep();
          speakRequest(r.table, r.type);
        }
      }
      knownRequestIdsRef.current = new Set(list.map((r) => r.id));
      setServiceRequests(list);
      setServedToday(readServedToday());
    };
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  // Place Order ki nishani (placedAt) — har placement par naya waqt
  const prevPlacedAtRef = useRef<string>("");

  const alertNewOrder = (table: number, mode: OrderMode) => {
    showToast(
      mode === "takeaway"
        ? "Naya order aaya — Takeaway"
        : mode === "delivery"
          ? "Naya order aaya — Delivery"
          : `Naya order aaya — Table ${table}`,
      "order"
    );
    if (!soundOnRef.current) return;
    playBeep();
    speakOrder(table, mode);
  };

  // ---- Supabase se live order suno — realtime + har 2 second poll (backup) ----
  useEffect(() => {
    let alive = true;
    const sync = async () => {
      // Jis row ko dekh rahe hain, pehle usi ko dobara parho
      if (sbOrderRef.current) {
        const cur = await fetchOrderById(sbOrderRef.current.id);
        if (!alive) return;
        if (cur) {
          if (cur.status === "paid") {
            // Order poora + paid — live screen khaali karo
            clearLiveOrder();
            return;
          }
          sbOrderRef.current = cur;
          return;
        }
        // Fetch fail hua (network) — purani row hi rehne do
        return;
      }
      const latest = await fetchLatestActiveOrder();
      if (!alive) return;
      if (latest && latest.id !== getDismissedOrderId()) {
        sbOrderRef.current = latest;
      } else {
        sbOrderRef.current = null;
      }
    };
    // Har sync ke baad refresh turant chalao — 2 second ka wait khatam
    const runSync = async () => {
      await sync();
      if (alive) setSbTick((t) => t + 1);
    };
    runSync();
    const unsub = subscribeToLiveOrders(() => {
      runSync();
    });
    const poll = setInterval(runSync, 1000);
    return () => {
      alive = false;
      unsub();
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Live order + status har 2 second me dobara parho (poll) ----
  useEffect(() => {
    const refresh = () => {
      try {
        const row = sbOrderRef.current;
        let items: { name: string; qty: number }[] | null;
        let status: LiveStatus | null;
        let cancelled = false;
        let orderTable = 5;
        let orderMode: OrderMode = "dine-in";
        if (row) {
          // ---- Supabase row — doosre device ka order (ya isi device ka, Supabase wala) ----
          const mapped = row.items.map((it) => ({ name: it.name, qty: it.qty }));
          items = mapped.length > 0 ? mapped : null;
          setLiveItems(items);
          orderTable = row.table_number ?? 5;
          setLiveTable(orderTable);
          orderMode = row.mode === "takeaway" || row.mode === "delivery" ? row.mode : "dine-in";
          setLiveMode(orderMode);
          setLiveCustomer({
            name: row.customer_name || "",
            phone: row.customer_phone || "",
            address: row.delivery_address || "",
            area: "",
            pickupTime: row.pickup_time || "20",
          });
          if (row.status === "cancelled") {
            cancelled = true;
            status = "received";
          } else if (row.status === "paid") {
            status = "served";
          } else {
            status = row.status;
          }
          setLiveStatus(status);
          setLiveCancelled(cancelled);
          // Nayi row aayi — timer us ke banne ke waqt se (doosre device par bhi sahi)
          if (row.id !== prevSbRowIdRef.current) {
            prevSbRowIdRef.current = row.id;
            const t = Date.parse(row.created_at);
            liveSinceRef.current = Number.isFinite(t) ? t : Date.now();
          }
          // Serve ho gaya aur payment pata hai (pehle pay hua tha) — paid mark karo (aik dafa)
          if (row.status === "served" && row.payment_method) {
            if (paidMarkedRef.current !== row.id) {
              paidMarkedRef.current = row.id;
              updateOrderStatus(row.id, "paid");
            }
          }
        } else {
          const localItems = readCartItems();
          items = localItems;
          setLiveItems(localItems);
          orderTable = readTable();
          setLiveTable(orderTable);
          orderMode = readMode();
          setLiveMode(orderMode);
          setLiveCustomer(readCustomer());
          let s = readStatus();
          // Cart me order hai aur status abhi tak nahi bana — to "received" se shuru karo
          if (localItems && localItems.length > 0 && !s) {
            s = "received";
            localStorage.setItem(STATUS_KEY, s);
          }
          status = s;
          setLiveStatus(status);
          // Customer ne order cancel kiya? (tracking page se "cancelled" flag)
          try {
            cancelled = localStorage.getItem(CANCELLED_KEY) === "true";
          } catch {
            // ignore
          }
          setLiveCancelled(cancelled);
          // Order poora ho gaya (served) aur payment bhi ho gayi — cart khud clear kar do, agla order fresh
          if (status === "served" && !cancelled) {
            try {
              if (localStorage.getItem("abusum_paid") === "true") {
                localStorage.removeItem("abusum_paid");
                clearLiveOrder();
                return;
              }
            } catch {
              // ignore
            }
          }
        }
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
        // ---- Naya order aaya? — SIRF Place Order ki nayi nishani (placedAt) ya pehli dafa dikha ----
        // (Table number ya quantity badalne se kabhi awaz nahi aani chahiye — wo order nahi hai)
        const hadLive = prevLiveRef.current;
        let placedAt = "";
        try {
          placedAt = row ? row.id : localStorage.getItem("abusum_order_placed_at") || "";
        } catch {
          placedAt = row ? row.id : "";
        }
        const isNewOrder =
          items &&
          items.length > 0 &&
          status === "received" &&
          ((placedAt !== "" && placedAt !== prevPlacedAtRef.current) || !hadLive);
        if (isNewOrder) {
          alertNewOrder(orderTable, orderMode);
        }
        prevLiveRef.current = !!(items && items.length > 0);
        prevStatusRef.current = status;
        prevPlacedAtRef.current = placedAt;
      } catch {
        // localStorage na chale to sample orders hi dikhao
      }
    };
    refresh();
    const id = setInterval(refresh, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sbTick]);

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
    // Supabase row bhi update karo — customer ki tracking par bhi status badle
    const row = sbOrderRef.current;
    if (row) {
      updateOrderStatus(row.id, s);
    }
  };

  // ---- Order serve ho gaya — status + cart clear karo, agla order fresh shuru hoga ----
  const clearLiveOrder = () => {
    // Supabase row ho to us ko band karo: served + payment pata ho to "paid",
    // serve se pehle ka order ho to "cancelled" (sale nahi banti). Dismiss bhi
    // karo taake ye row dobara live screen par na aaye.
    const row = sbOrderRef.current;
    if (row) {
      if (row.status === "served" && row.payment_method) {
        updateOrderStatus(row.id, "paid");
      } else if (row.status !== "served" && row.status !== "cancelled" && row.status !== "paid") {
        updateOrderStatus(row.id, "cancelled");
      }
      markOrderDismissed(row.id);
      sbOrderRef.current = null;
      prevSbRowIdRef.current = "";
      paidMarkedRef.current = "";
    }
    try {
      localStorage.removeItem(STATUS_KEY);
      localStorage.removeItem(PLACED_KEY);
      localStorage.removeItem(CART_KEY);
      localStorage.removeItem(CANCELLED_KEY);
      localStorage.removeItem("abusum_order_placed_at");
      localStorage.removeItem("abusum_paid");
    } catch {
      // ignore
    }
    setLiveStatus(null);
    setLiveCancelled(false);
    setLiveItems(null);
    liveSinceRef.current = null;
    livePrepStartRef.current = null;
    livePrepEndRef.current = null;
    prevLiveRef.current = false;
    prevStatusRef.current = null;
    prevPlacedAtRef.current = "";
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

  return (
    <div className="min-h-screen bg-gray-100 text-gray-900">
      <header className="bg-gray-900 px-4 py-4 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-2xl font-bold">
            <ChefHat className="h-7 w-7 text-amber-600" /> Kitchen Display
            <span className="rounded-full bg-gray-800 px-2 py-0.5 text-xs font-semibold text-gray-400">v5</span>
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
            {/* ---- Sound ready? — pehle order ki awaz ke liye page par aik dafa click zaroori ---- */}
            <p
              className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${
                audioReady ? "bg-green-600 text-white" : "bg-amber-700 text-white"
              }`}
              title={
                audioReady
                  ? "Awaz tayyar hai — naye order par beep + bolna aayega"
                  : "Pehle order ki awaz ke liye page par kahin bhi aik dafa click karo"
              }
            >
              {audioReady ? "Sound: Ready" : "Sound: Click karo"}
            </p>
            {/* ---- Test Awaz — beep + bolna abhi check karo ---- */}
            <button
              onClick={() => {
                playBeep();
                speakOrder(liveTable, liveMode);
              }}
              className="flex items-center gap-2 rounded-full bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900"
              title="Awaz check karo — beep bajegi aur order bol kar batayegi"
            >
              <Volume2 className="h-5 w-5" /> Test Awaz
            </button>
            {/* ---- Clear — live order khatam karo (test saaf se shuru karne ke liye) ---- */}
            <button
              onClick={() => {
                clearLiveOrder();
                showToast("Live order clear kar diya", "order");
              }}
              className="flex items-center gap-2 rounded-full bg-gray-800 px-4 py-2 text-sm font-semibold text-gray-300 hover:bg-gray-700"
              title="Live order khatam karo — naya test saaf se shuru karo"
            >
              <Trash2 className="h-5 w-5" /> Clear
            </button>
            <p className="flex items-center gap-2 rounded-full bg-gray-800 px-4 py-2 text-sm font-semibold">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
              </span>
              LIVE · {liveStatus && liveItems && liveItems.length > 0 ? liveLabel : "Koi order nahi"}
            </p>
            {/* ---- Requests — Pani / Bill / Table saaf, aik button me (number ke sath) ---- */}
            <div className="relative">
              <button
                onClick={() => setShowRequests((v) => !v)}
                className="relative flex items-center gap-2 rounded-full bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900"
                title="Customer ki requests — Pani, Bill, Table saaf"
              >
                <BellRing className="h-5 w-5" /> Requests
                {serviceRequests.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full bg-red-500 text-xs font-extrabold text-white ring-2 ring-gray-900">
                    {serviceRequests.length}
                  </span>
                )}
              </button>
              {showRequests && (
                <div className="absolute right-0 z-50 mt-2 w-80 rounded-2xl bg-white p-3 text-gray-900 shadow-xl">
                  <div className="flex items-center justify-between px-1 pb-2">
                    <p className="font-extrabold">Requests</p>
                    <button
                      onClick={() => setShowRequests(false)}
                      className="rounded-full bg-gray-100 px-3 py-1 text-sm font-bold text-gray-600 hover:bg-gray-200"
                    >
                      ×
                    </button>
                  </div>
                  {serviceRequests.length === 0 ? (
                    <p className="rounded-xl bg-gray-50 p-4 text-center text-sm font-semibold text-gray-500">
                      Koi request nahi hai.
                    </p>
                  ) : (
                    <div className="max-h-80 space-y-2 overflow-y-auto">
                      {serviceRequests.map((r) => (
                        <div
                          key={r.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 p-2.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100 text-amber-800">
                              {r.type === "water" ? (
                                <Droplets className="h-5 w-5" />
                              ) : r.type === "bill" ? (
                                <Receipt className="h-5 w-5" />
                              ) : (
                                <Sparkles className="h-5 w-5" />
                              )}
                            </span>
                            <div>
                              <p className="text-sm font-extrabold">
                                Table {r.table} — {SERVICE_LABELS[r.type]}
                              </p>
                              <p className="text-xs text-gray-500">{r.time}</p>
                            </div>
                          </div>
                          <button
                            onClick={() => doneServiceRequest(r.id)}
                            className="flex shrink-0 items-center gap-1 rounded-full bg-green-600 px-3 py-1.5 text-sm font-bold text-white hover:bg-green-700"
                          >
                            <Check className="h-4 w-4" /> Ho gaya
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
            <Link
              href="/counter"
              className="flex items-center gap-2 rounded-full bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900"
            >
              <Receipt className="h-5 w-5" /> Counter
            </Link>
            <Link
              href="/owner"
              className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-200"
            >
              <LayoutDashboard className="h-5 w-5" /> Owner
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        {/* ============ TOP NOTIFICATION — naya order / request aaye to upar dikhao ============ */}
        {toast && (
          <div
            role="status"
            className={`mb-4 flex items-center justify-between gap-3 rounded-2xl px-5 py-3 text-base font-bold text-white shadow-lg ${
              toast.kind === "order" ? "bg-amber-700" : "bg-blue-600"
            }`}
          >
            <span className="flex items-center gap-2">
              <BellRing className="h-5 w-5 shrink-0" /> {toast.msg}
            </span>
            <button
              onClick={() => setToast(null)}
              className="shrink-0 rounded-full bg-white/20 px-3 py-1 text-sm font-bold hover:bg-white/30"
              aria-label="Band karo"
            >
              ✕
            </button>
          </div>
        )}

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

        {/* ============ LIVE ORDER — customer ka asli order (cart se) ============ */}
        <div className="mt-6">
          <p className="mb-3 flex items-center gap-2 text-lg font-extrabold">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-green-500" />
            </span>
            LIVE — Customer ka order
          </p>
          <p className="mb-3 text-sm font-semibold text-gray-500">Aaj serve hue: {servedToday} orders</p>
          {liveItems && liveItems.length > 0 && liveStatus ? (
            liveCancelled ? (
              <div className="rounded-2xl border-2 border-red-500 bg-red-50 p-4 shadow-md">
                <p className="text-xl font-extrabold text-red-700">⚠️ ORDER CANCELLED</p>
                <p className="mt-1 text-2xl font-extrabold text-amber-800">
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
                  className="mt-4 w-full rounded-full bg-red-600 px-4 py-3 text-base font-bold text-white"
                >
                  Remove Karo
                </button>
              </div>
            ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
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
            </div>
            )
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-white p-8 text-center shadow-sm">
              <p className="text-lg font-semibold text-gray-500">
                Koi live order nahi hai.
              </p>
            </div>
          )}
        </div>

        {/* ============ CHAT — table se baat karo (Supabase) ============ */}
        <div className="mt-6">
          <p className="mb-4 text-lg font-extrabold">Table se Chat</p>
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

      </main>
    </div>
  );
}
