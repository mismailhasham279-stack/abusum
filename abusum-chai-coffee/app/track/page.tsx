"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Coffee,
  Receipt,
  ChefHat,
  Check,
  Clock,
  MapPin,
  MessageCircle,
  BellRing,
  Droplets,
  Sparkles,
  ArrowLeft,
  Timer,
  ShieldCheck,
  Star,
  RotateCcw,
  Gamepad2,
  Users,
  User,
  Trophy,
  Zap,
  Hand,
  Play,
  Car,
  Crown,
  ShoppingBag,
  Bike,
} from "lucide-react";

// ---- Order mode: Dine-in (table) / Takeaway / Delivery ----
type OrderMode = "dine-in" | "takeaway" | "delivery";

// ---- Customer details — cart se localStorage "abusum_customer" me aate hain ----
type Customer = {
  name: string;
  phone: string;
  address: string;
  area: string;
  pickupTime: string;
};

const EMPTY_CUSTOMER: Customer = { name: "", phone: "", address: "", area: "", pickupTime: "20" };

function readCustomer(): Customer {
  try {
    const raw = localStorage.getItem("abusum_customer");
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

// ---- Countdown — har mode ka apna waqt (minute) ----
const COUNTDOWN_MINUTES: Record<OrderMode, number> = {
  "dine-in": 10,
  takeaway: 10,
  delivery: 30,
};

// ---- Sample order — cart se Place Order karne par yahi order banta hai ----
const ORDER = {
  id: 25,
  table: 5,
  total: 220,
  placedAt: "6:02 PM",
  items: [
    { name: "Masala Chai", qty: 2, price: 40, img: "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg" },
    { name: "Cold Coffee", qty: 1, price: 140, img: "https://b.zmtcdn.com/data/dish_photos/ea2/ae84da03033e92a22fe88382c137dea2.jpeg" },
  ],
};

// ---- Dine-in steps — SIRF kitchen status se ("abusum_order_status") ----
// received → sirf Step 1; preparing → Steps 1-2; ready → Steps 1-3; served → sab 4.
// Koi step apne status se pehle green nahi hota — pending step hamesha grey + "—".
const STEP_BASE = [
  { title: "Order Received", desc: "Kitchen ko order mil gaya", icon: Receipt },
  { title: "Preparing", desc: "Chef aap ka order bana raha hai", icon: ChefHat },
  { title: "Ready", desc: "Order tayyar — serve hone wala hai", icon: BellRing },
  { title: "Served", desc: "Enjoy! Order aap ki table par", icon: Check },
];

// ---- Takeaway steps — 3 steps (table nahi, pickup hai) ----
const TAKEAWAY_STEPS = [
  { title: "Order Received", desc: "Kitchen ko order mil gaya", icon: Receipt },
  { title: "Preparing", desc: "Chef aap ka order bana raha hai", icon: ChefHat },
  { title: "Ready for Pickup", desc: "Order tayyar — counter par Order # dikhao", icon: ShoppingBag },
];

// ---- Delivery steps — 4 steps (rider ghar par layega) ----
const DELIVERY_STEPS = [
  { title: "Order Received", desc: "Kitchen ko order mil gaya", icon: Receipt },
  { title: "Preparing", desc: "Chef aap ka order bana raha hai", icon: ChefHat },
  { title: "Out for Delivery", desc: "Rider order le kar nikal gaya", icon: Bike },
  { title: "Delivered", desc: "Enjoy! Order aap ke ghar par", icon: Check },
];

type KitchenStatus = "received" | "preparing" | "ready" | "served";
const STATUS_KEY = "abusum_order_status";

const STATUS_INDEX: Record<KitchenStatus, number> = {
  received: 0,
  preparing: 1,
  ready: 2,
  served: 3,
};

function readKitchenStatus(): KitchenStatus | null {
  try {
    const v = localStorage.getItem(STATUS_KEY);
    if (v === "received" || v === "preparing" || v === "ready" || v === "served") return v;
  } catch {
    // localStorage na chale to null — Step 1 se shuru dikhao
  }
  return null;
}

// ---- Order ke har step ka waqt — localStorage "abusum_order_times" ----
// Cart naya order start karte waqt { received: <waqt> } likhta hai.
// Status badalte hi har step ka waqt yahan save hota hai — purane order
// ka status/times kabhi naye order par nahi dikhega.
type OrderTimes = { received?: string; preparing?: string; ready?: string; served?: string };
const TIMES_KEY = "abusum_order_times";
const STEP_KEYS: (keyof OrderTimes)[] = ["received", "preparing", "ready", "served"];
const TAKEAWAY_KEYS: (keyof OrderTimes)[] = ["received", "preparing", "ready"];

function readOrderTimes(): OrderTimes {
  try {
    const raw = localStorage.getItem(TIMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed as OrderTimes;
  } catch {
    // localStorage na chale ya data kharab ho to khaali
  }
  return {};
}

function nowTime(): string {
  return new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

// ---- GAME — "Perfect Stop" timing challenge (mushkil!) — SIRF DINE-IN ----
// Needle tezi se aage-peeche chalti hai, green zone sirf 8% chaura hai.
// STOP dabao jab needle green zone ke andar ho. 3 rounds, har round ~25% tez.
// 3 rounds jeetna waqai mushkil hai — is liye jeetne par 10% off milta hai.
const ZONE_WIDTH = 8;
const BASE_SPEED = 120; // % per second — round 1
const SPEED_LABELS = ["Tez", "Aur tez!", "Bohat tez!"];


export default function TrackPage() {
  // ---- Order mode — URL ?mode= se, na ho to localStorage, na ho to dine-in ----
  const [mode, setMode] = useState<OrderMode>("dine-in");
  const isDineIn = mode === "dine-in";
  const [customer, setCustomer] = useState<Customer>(EMPTY_CUSTOMER);

  // ---- Table number — URL ?table=N se (na ho to sample Table 5) — SIRF DINE-IN ----
  const [tableNum, setTableNum] = useState(ORDER.table);
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const t = parseInt(params.get("table") || "", 10);
      if (Number.isFinite(t) && t > 0) setTableNum(t);
      // Mode — URL pehle, warna localStorage (cart/payment wahan likhte hain)
      const m = params.get("mode");
      if (m === "takeaway" || m === "delivery" || m === "dine-in") {
        setMode(m);
        setSecondsLeft(COUNTDOWN_MINUTES[m] * 60);
      } else {
        const saved = localStorage.getItem("abusum_order_mode");
        if (saved === "takeaway" || saved === "delivery" || saved === "dine-in") {
          setMode(saved);
          setSecondsLeft(COUNTDOWN_MINUTES[saved] * 60);
        }
      }
      setCustomer(readCustomer());
    } catch {
      // URL na parha jaye to Table 5 + dine-in hi rahe
    }
  }, []);

  // ---- Table badal li? — nayi table chuno, kitchen ko khud pata chal jayega (DINE-IN) ----
  const [showTableChange, setShowTableChange] = useState(false);
  const [tableChangedMsg, setTableChangedMsg] = useState(false);
  // ---- Order cancel — sirf banne se pehle (received / preparing) ----
  const [showCancel, setShowCancel] = useState(false);
  const [orderCancelled, setOrderCancelled] = useState(false);

  // ---- Live countdown — mode ke hisab se (dine-in 15:00, takeaway 20:00, delivery 45:00) ----
  const [secondsLeft, setSecondsLeft] = useState(15 * 60);
  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(timer);
  }, [secondsLeft]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const timeLeft = `${mm}:${ss}`;

  // ---- Kitchen status + step times — har 2 second me localStorage se dobara parho ----
  // Kitchen screen par "Ready Karo" / "Serve Karo" dabate hi yahan status badlega.
  // Jo step ab tak pohncha hai, us ka waqt "abusum_order_times" me save hota hai —
  // pending step ka waqt "—" rehta hai aur wo grey rehta hai, kabhi green nahi.
  const [kitchenStatus, setKitchenStatus] = useState<KitchenStatus | null>(null);
  const [orderTimes, setOrderTimes] = useState<OrderTimes>({});

  useEffect(() => {
    const refresh = () => {
      const s = readKitchenStatus();
      if (s) {
        const times = readOrderTimes();
        // Takeaway ke 3 steps hain — served bhi step 3 (Ready for Pickup) tak hi
        const keys = mode === "takeaway" ? TAKEAWAY_KEYS : STEP_KEYS;
        const idx = mode === "takeaway" ? Math.min(STATUS_INDEX[s], 2) : STATUS_INDEX[s];
        let changed = false;
        const next: OrderTimes = { ...times };
        for (let i = 0; i <= idx; i++) {
          if (!next[keys[i]]) {
            next[keys[i]] = nowTime();
            changed = true;
          }
        }
        if (changed) {
          try {
            localStorage.setItem(TIMES_KEY, JSON.stringify(next));
          } catch {
            // localStorage na chale to bhi page chalta rahe
          }
        }
        setOrderTimes(next);
      }
      setKitchenStatus(s);
      try {
        setOrderCancelled(localStorage.getItem("abusum_order_cancelled") === "true");
      } catch {
        // ignore
      }
    };
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, [mode]);

  // ---- Table badlo — nayi table save karo, URL bhi update karo (DINE-IN) ----
  // Kitchen har 2 second me "abusum_table" parhta hai — nayi table wahan khud aa jayegi.
  const changeTable = (n: number) => {
    setTableNum(n);
    try {
      localStorage.setItem("abusum_table", String(n));
    } catch {}
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("table", String(n));
      window.history.replaceState(null, "", url.toString());
    } catch {}
    setShowTableChange(false);
    setTableChangedMsg(true);
  };

  // ---- Order cancel karo — kitchen ko "cancelled" flag se pata chalega ----
  const cancelOrder = () => {
    try {
      localStorage.setItem("abusum_order_cancelled", "true");
    } catch {}
    setOrderCancelled(true);
    setShowCancel(false);
  };

  // ---- Call Waiter button (DINE-IN) ----
  const [waiterCalled, setWaiterCalled] = useState(false);

  // ---- Service buttons — Pani / Bill / Table saaf (DINE-IN ONLY) ----
  // Request localStorage "abusum_service_requests" me save hoti hai —
  // kitchen aur counter screen har 2 second me parhte hain, "Ho gaya" dabate hi
  // request khatam ho jati hai aur yahan button wapas normal ho jata hai.
  // Supabase ki zaroorat nahi — localStorage se hi kaam chalta hai.
  type ServiceType = "water" | "bill" | "clean";
  const SERVICE_LABELS: Record<ServiceType, string> = {
    water: "Pani chahiye",
    bill: "Bill chahiye",
    clean: "Table saaf karo",
  };
  const [sentServices, setSentServices] = useState<ServiceType[]>([]);
  useEffect(() => {
    const refresh = () => {
      try {
        const raw = localStorage.getItem("abusum_service_requests");
        const list = raw ? JSON.parse(raw) : null;
        if (!Array.isArray(list)) {
          setSentServices([]);
          return;
        }
        const mine = list
          .filter((r: any) => r && Number(r.table) === tableNum && typeof r.type === "string")
          .map((r: any) => r.type as ServiceType)
          .filter((t: ServiceType) => t === "water" || t === "bill" || t === "clean");
        setSentServices(mine);
      } catch {
        // localStorage na chale to buttons normal rehne do
      }
    };
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, [tableNum]);

  const sendServiceRequest = (type: ServiceType) => {
    try {
      const raw = localStorage.getItem("abusum_service_requests");
      const list = raw ? JSON.parse(raw) : null;
      const arr = Array.isArray(list) ? list : [];
      const exists = arr.some(
        (r: any) => r && Number(r.table) === tableNum && r.type === type
      );
      if (exists) return; // pehle se bheji hui hai — dobara mat bhejo
      arr.push({ id: Date.now(), table: tableNum, type, time: nowTime() });
      localStorage.setItem("abusum_service_requests", JSON.stringify(arr));
      setSentServices((prev) => [...prev, type]);
    } catch {
      // localStorage na chale to bhi button dabane ka asar dikhao
      setSentServices((prev) => [...prev, type]);
    }
  };

  // ---- Payment status — localStorage "abusum_paid" se (Payment Done ke baad true) ----
  // Dine-in: khane ke baad pay hota hai. Takeaway/Delivery: payment pehle ho chuki hoti hai.
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    try {
      setPaid(localStorage.getItem("abusum_paid") === "true");
    } catch {
      // localStorage na chale to Pay Bill dikhao
    }
  }, []);

  // ---- Rating — chai / coffee kaisi lagi? (5 stars + comment) — sab modes me ----
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [ratingSubmitted, setRatingSubmitted] = useState(false);

  // ---- Order Summary — asli cart se (na mile to sample order) ----
  const [summaryItems, setSummaryItems] = useState(ORDER.items);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("abusum_cart");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return;
      const cleaned = parsed
        .map((s: any) => ({
          name: String(s.name || ""),
          qty: Number(s.qty) || 1,
          price: Number(s.price) || 0,
          img: typeof s.img === "string" && s.img ? s.img : "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg",
        }))
        .filter((it: { name: string }) => it.name);
      if (cleaned.length > 0) setSummaryItems(cleaned);
    } catch {
      // kuch ghalat ho to sample order hi rehne do
    }
  }, []);

  // ---- GAME — Perfect Stop (SIRF DINE-IN — table par wait karte hue) ----
  // Har game ka apna chhota mode toggle game ke ANDAR hai — Akele khelo
  // (solo, poora playable) ya Dosri table se khelo (Supabase ke baad live hoga).
  const [perfectMode, setPerfectMode] = useState<"solo" | "table">("solo");
  const [round, setRound] = useState(1); // 1..3
  const [needle, setNeedle] = useState(0); // 0..100 — track par position
  const [zoneStart, setZoneStart] = useState(46); // green zone kahan se shuru (0..92)
  const [playing, setPlaying] = useState(false);
  const [roundMsg, setRoundMsg] = useState("");
  const [gameResult, setGameResult] = useState<"none" | "won" | "lost">("none");
  const [reward, setReward] = useState<number | null>(null);

  const needleRef = useRef(0);
  const dirRef = useRef(1); // 1 = aage, -1 = peeche
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef(0);
  const speedRef = useRef(BASE_SPEED);

  // Pehle se jeeta hua reward ho to dikhao
  useEffect(() => {
    try {
      const v = parseInt(localStorage.getItem("abusum_game_reward") || "", 10);
      if (v === 10 || v === 20) setReward(v);
    } catch {
      // localStorage na chale to reward na dikhao
    }
  }, []);

  // Round shuru karo — green zone nayi jagah, speed round ke hisab se
  const startRound = (r: number) => {
    const zs = 10 + Math.random() * (100 - ZONE_WIDTH - 20);
    setZoneStart(zs);
    setRoundMsg("");
    needleRef.current = 0;
    dirRef.current = 1;
    speedRef.current = BASE_SPEED * Math.pow(1.25, r - 1);
    setNeedle(0);
    setRound(r);
    setGameResult("none");
    setPlaying(true);
  };

  // Needle chalao — requestAnimationFrame se tezi se aage-peeche
  useEffect(() => {
    if (!playing || perfectMode !== "solo") return;
    lastRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - lastRef.current) / 1000, 0.05);
      lastRef.current = now;
      let p = needleRef.current + dirRef.current * speedRef.current * dt;
      if (p >= 100) {
        p = 100;
        dirRef.current = -1;
      }
      if (p <= 0) {
        p = 0;
        dirRef.current = 1;
      }
      needleRef.current = p;
      setNeedle(p);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [playing, perfectMode]);

  // STOP dabao — needle green zone me hai ya nahi?
  const handleStop = () => {
    if (!playing || perfectMode !== "solo") return;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    const p = needleRef.current;
    setPlaying(false);
    const hit = p >= zoneStart && p <= zoneStart + ZONE_WIDTH;
    if (hit) {
      if (round >= 3) {
        // 3 rounds jeet gaye — 10% off!
        try {
          localStorage.setItem("abusum_game_reward", "10");
        } catch {
          // localStorage na chale to bhi celebration dikhao
        }
        setReward(10);
        setGameResult("won");
      } else {
        // Round jeet gaye — agla round aur tez
        setRoundMsg(`Round ${round} jeet gaye! Round ${round + 1} — aur tez!`);
        const next = round + 1;
        setTimeout(() => startRound(next), 900);
      }
    } else {
      setGameResult("lost");
    }
  };

  const startSolo = () => {
    setPerfectMode("solo");
    setGameResult("none");
    setRoundMsg("");
    startRound(1);
  };

  const replayGame = () => {
    setGameResult("none");
    setRoundMsg("");
    startRound(1);
  };

  // Perfect Stop ka mode toggle — Dosri table par needle ruk jati hai
  const selectPerfectMode = (m: "solo" | "table") => {
    setPerfectMode(m);
    if (m === "table") setPlaying(false);
  };

  // ---- Order totals — jeetne par 10% off ke sath (dine-in game reward) ----
  const orderTotal = summaryItems.reduce((s, it) => s + it.price * it.qty, 0);
  const gameDiscount = reward ? Math.round((orderTotal * reward) / 100) : 0;
  const discountedTotal = orderTotal - gameDiscount;

  // ---- Steps — mode ke hisab se, SIRF kitchen status se ----
  // Dine-in: received → Step 1; preparing → 1-2; ready → 1-3; served → sab 4.
  // Takeaway: received → 1; preparing → 1-2; ready/served → sab 3 (Ready for Pickup / Picked Up).
  // Delivery: received → 1; preparing → 1-2; ready → 1-3 (Out for Delivery); served → sab 4 (Delivered).
  // Status na ho (page seedha khola ho) to Step 1 se shuru — koi step apne
  // status se pehle green nahi hota, pending step hamesha grey + "—" rehta hai.
  const STEPS_BASE =
    mode === "takeaway" ? TAKEAWAY_STEPS : mode === "delivery" ? DELIVERY_STEPS : STEP_BASE;
  const stepKeys = mode === "takeaway" ? TAKEAWAY_KEYS : STEP_KEYS;
  const statusIndex = kitchenStatus
    ? mode === "takeaway"
      ? Math.min(STATUS_INDEX[kitchenStatus], 2)
      : STATUS_INDEX[kitchenStatus]
    : 0;
  const currentIndex = statusIndex;
  const isServed = kitchenStatus === "served";
  const progress = ((statusIndex + 1) / STEPS_BASE.length) * 100;

  // Order kab place hua — asli waqt "abusum_order_times" se, na ho to sample
  const placedAt = kitchenStatus && orderTimes.received ? orderTimes.received : ORDER.placedAt;

  const STEPS = STEPS_BASE.map((s, i) => {
    const done = i <= statusIndex;
    const current = i === statusIndex && !isServed;
    // Waqt SIRF pohnche hue step ka dikhao — pending step par hamesha "—"
    const time = done ? orderTimes[stepKeys[i]] || "—" : "—";
    return { ...s, done, current, time };
  });

  // ---- Upar wala status pill — kitchen status + mode ke hisab se ----
  const effectiveStatus: KitchenStatus = kitchenStatus ?? "received";
  const statusPill = isServed
    ? {
        text:
          mode === "takeaway"
            ? "Picked Up — Enjoy!"
            : mode === "delivery"
              ? "Delivered — Enjoy!"
              : "Served — Enjoy!",
        style: "bg-green-100 text-green-800",
      }
    : effectiveStatus === "ready"
      ? {
          text:
            mode === "takeaway"
              ? "Ready for Pickup — counter par Order # dikhao"
              : mode === "delivery"
                ? "Out for Delivery — rider nikal gaya"
                : "Ready — serve hone wala hai",
          style: "bg-green-100 text-green-800",
        }
      : effectiveStatus === "received"
        ? { text: "Order Received — kitchen ko mil gaya", style: "bg-amber-100 text-amber-900" }
        : {
            text: `Preparing · ${secondsLeft > 0 ? `${timeLeft} left` : "Almost ready!"}`,
            style: "bg-amber-100 text-amber-800",
          };

  // ---- Dobara wahi order — mode ke sath (table sirf dine-in me) ----
  const reorderHref = isDineIn ? `/menu?table=${tableNum}` : `/menu?mode=${mode}`;

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* ============ NAVBAR ============ */}
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-amber-800">
            <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-10 w-10 rounded-full object-cover" /> Abusum
          </Link>
          <Link href="/" className="flex items-center gap-1 font-semibold hover:text-amber-800">
            <ArrowLeft className="h-5 w-5" /> Back to Menu
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        {/* ============ ORDER CANCELLED — customer ne order cancel kiya ============ */}
        {orderCancelled && (
          <div className="mb-6 rounded-3xl bg-red-50 p-6 text-center shadow-sm">
            <p className="text-2xl font-extrabold text-red-700">Order cancel ho gaya</p>
            <p className="mt-2 text-gray-600">
              {isDineIn
                ? "Waiter ko bata diya gaya — kitchen ne order rok diya hai. Naya order menu se karo."
                : "Kitchen ko bata diya gaya — order rok diya hai. Naya order menu se karo."}
            </p>
            <Link
              href={reorderHref}
              className="mt-4 inline-block rounded-full bg-amber-800 px-6 py-3 font-bold text-white"
            >
              Naya Order Karo
            </Link>
          </div>
        )}

        {/* ============ (a) ORDER HEADER + LIVE COUNTDOWN ============ */}
        <div className="rounded-3xl bg-amber-50 p-6 text-center shadow-sm">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
            <ChefHat className="h-8 w-8 text-amber-800" />
          </span>
          <h1 className="mt-4 text-3xl font-extrabold">Order #{ORDER.id}</h1>
          <p className="mt-1 text-gray-600">
            {isDineIn
              ? `Table ${tableNum} · Placed at ${placedAt}`
              : mode === "takeaway"
                ? `Takeaway · Placed at ${placedAt}`
                : `Delivery · Placed at ${placedAt}`}
          </p>

          {/* Live countdown timer */}
          <div className="mx-auto mt-4 flex w-fit items-center gap-2 rounded-2xl bg-white px-5 py-3 shadow-sm">
            <Timer className="h-6 w-6 text-amber-800" />
            <span className="text-3xl font-extrabold tabular-nums text-amber-800">{timeLeft}</span>
            <span className="text-sm font-semibold text-gray-500">min left</span>
          </div>

          <p className={`mt-3 inline-flex items-center gap-2 rounded-full px-4 py-1 font-bold ${statusPill.style}`}>
            <Clock className="h-4 w-4" /> {statusPill.text}
          </p>
        </div>

        {/* ============ TAKEAWAY — ORDER CODE BOX ============ */}
        {mode === "takeaway" && (
          <div className="mt-6 rounded-3xl border-2 border-amber-700 bg-amber-50 p-6 text-center shadow-sm">
            <p className="text-sm font-bold text-amber-900">Aap ka Order Code</p>
            <p className="mt-1 text-4xl font-extrabold text-amber-800">Order #{ORDER.id}</p>
            <p className="mt-2 text-gray-700">Counter par ye code dikhao — order tayyar hote hi le jao.</p>
            {customer.name && (
              <p className="mt-1 text-sm font-semibold text-gray-600">
                {customer.name} · {customer.phone}
              </p>
            )}
            <p className="mt-1 text-sm font-semibold text-gray-600">
              Pickup: {customer.pickupTime || "20"} min me
            </p>
          </div>
        )}

        {/* ============ DELIVERY — ADDRESS BOX ============ */}
        {mode === "delivery" && (
          <div className="mt-6 rounded-3xl bg-amber-50 p-6 shadow-sm">
            <p className="text-center text-lg font-extrabold">Deliver ho raha hai — yahan pahunchega:</p>
            {customer.name && (
              <p className="mt-2 text-center font-bold">
                {customer.name} · {customer.phone}
              </p>
            )}
            {customer.address && (
              <p className="mt-1 text-center text-gray-600">
                {customer.address}
                {customer.area ? `, ${customer.area}` : ""}
              </p>
            )}
          </div>
        )}

        {/* ============ CALL WAITER — DINE-IN ONLY ============ */}
        {isDineIn && (
          <div className="mt-6">
            {waiterCalled ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl bg-green-100 p-4 font-bold text-green-800">
                <Check className="h-6 w-6" /> Waiter is on the way to Table {tableNum}
              </div>
            ) : (
              <button
                onClick={() => setWaiterCalled(true)}
                className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-6 py-3 font-bold text-amber-800 hover:bg-amber-50"
              >
                <BellRing className="h-5 w-5" /> Call Waiter
              </button>
            )}
          </div>
        )}

        {/* ============ SERVICE BUTTONS — Pani / Bill / Table saaf — DINE-IN ONLY ============ */}
        {isDineIn && (
          <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
            <h2 className="text-xl font-bold">Kuch aur chahiye?</h2>
            <p className="mt-1 text-sm text-gray-500">
              Dabao — waiter aur counter ko foran pata chal jayega.
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2">
              {(["water", "bill", "clean"] as ServiceType[]).map((t) => {
                const sent = sentServices.includes(t);
                const Icon = t === "water" ? Droplets : t === "bill" ? Receipt : Sparkles;
                return (
                  <button
                    key={t}
                    onClick={() => sendServiceRequest(t)}
                    disabled={sent}
                    className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-4 text-sm font-bold ${
                      sent
                        ? "bg-green-100 text-green-700"
                        : "bg-amber-50 text-amber-900 hover:bg-amber-100"
                    }`}
                  >
                    <Icon className="h-6 w-6" />
                    {sent ? "Bhej diya ✓" : SERVICE_LABELS[t]}
                  </button>
                );
              })}
            </div>
            {sentServices.length > 0 && (
              <p className="mt-3 text-center text-sm font-semibold text-green-700">
                Request bhej di — staff aa raha hai. Ho jate hi button wapas normal ho jayega.
              </p>
            )}
          </div>
        )}

        {/* ============ STAFF SE BAAT KARO — live chat (Supabase) — DINE-IN ONLY ============ */}
        {isDineIn && (
          <div className="mt-3">
            <Link
              href={`/chat?table=${tableNum}`}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
            >
              <MessageCircle className="h-5 w-5" /> Staff se baat karo
            </Link>
            <p className="mt-2 text-center text-sm text-gray-500">
              Bill, pani ya kuch aur chahiye? Staff ko seedha message karo.
            </p>
          </div>
        )}

        {/* ============ TABLE BADAL LI? — DINE-IN ONLY ============ */}
        {isDineIn && !isServed && !orderCancelled && (
          <div className="mt-6 rounded-2xl bg-white p-4 shadow-md">
            {tableChangedMsg ? (
              <p className="text-center font-bold text-green-700">
                Table {tableNum} par shift ho gaya — kitchen ko bata diya gaya.
              </p>
            ) : showTableChange ? (
              <>
                <p className="text-center font-bold">Kis table par chale gaye?</p>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <button
                      key={n}
                      onClick={() => changeTable(n)}
                      className={`rounded-xl py-2 font-bold ${tableNum === n ? "bg-amber-800 text-white" : "bg-gray-100 hover:bg-amber-100"}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setShowTableChange(false)}
                  className="mt-3 w-full rounded-full bg-gray-100 py-2 font-bold text-gray-700"
                >
                  Wapas
                </button>
              </>
            ) : (
              <button
                onClick={() => setShowTableChange(true)}
                className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-6 py-3 font-bold text-amber-800 hover:bg-amber-50"
              >
                <MapPin className="h-5 w-5" /> Table badal li?
              </button>
            )}
          </div>
        )}

        {/* ============ PROGRESS BAR ============ */}
        <div className="mt-8">
          <div className="h-3 w-full overflow-hidden rounded-full bg-gray-200">
            <div className="h-full rounded-full bg-amber-800 transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-2 text-center text-sm font-semibold text-gray-600">
            {isServed
              ? mode === "takeaway"
                ? `Step 3 of 3 — Ready for Pickup`
                : mode === "delivery"
                  ? `Step 4 of 4 — Delivered`
                  : `Step 4 of 4 — Served`
              : `Step ${currentIndex + 1} of ${STEPS.length} — ${STEPS[currentIndex].title}`}
          </p>
        </div>

        {/* ============ (b) STATUS TIMELINE ============ */}
        <div className="mt-8 space-y-0">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <div key={i} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-full ${
                      s.done
                        ? "bg-green-600 text-white"
                        : s.current
                          ? "bg-amber-800 text-white ring-4 ring-amber-100"
                          : "bg-gray-200 text-gray-400"
                    }`}
                  >
                    <Icon className="h-6 w-6" />
                  </span>
                  {i < STEPS.length - 1 && (
                    <span className={`w-1 flex-1 ${s.done || s.current ? "bg-amber-800" : "bg-gray-200"}`} style={{ minHeight: 32 }} />
                  )}
                </div>
                <div className="pb-8 pt-2">
                  <p className={`text-lg font-bold ${s.current ? "text-amber-800" : s.done ? "text-gray-900" : "text-gray-400"}`}>
                    {s.title}
                    {s.current && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-900">LIVE</span>}
                  </p>
                  <p className="text-sm text-gray-500">{s.desc}</p>
                  <p className="mt-1 text-sm font-semibold text-gray-600">{s.time}</p>
                </div>
              </div>
            );
          })}
        </div>

        {/* ============ (c) GAME — Perfect Stop — DINE-IN ONLY ============ */}
        {isDineIn && (
        <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-md">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100">
            <Gamepad2 className="h-7 w-7 text-amber-800" />
          </span>
          <h2 className="mt-3 text-xl font-bold">Order bante hue khelo</h2>
          <p className="mt-1 text-sm text-gray-500">
            Aik mushkil game — jeeto to 10% off milega!
          </p>

          {/* Arena games — seedha yahin, dosri line me (koi detail nahi, sirf naam) */}
          <div className="mt-2 flex items-center gap-1.5 sm:gap-2">
            <Link
              href="/play/racing"
              className="flex flex-1 items-center justify-center gap-1 rounded-full border-2 border-amber-800 bg-amber-50 px-2 py-2 text-[13px] font-bold text-amber-800 hover:bg-amber-100 sm:text-sm"
            >
              <Car className="h-4 w-4 shrink-0" /> Racing
            </Link>
            <Link
              href="/play/chess"
              className="flex flex-1 items-center justify-center gap-1 rounded-full border-2 border-amber-800 bg-amber-50 px-2 py-2 text-[13px] font-bold text-amber-800 hover:bg-amber-100 sm:text-sm"
            >
              <Crown className="h-4 w-4 shrink-0" /> Chess
            </Link>
          </div>

          {/* Perfect Stop — aik hi game hai, seedha dikhao */}
            <>
              <p className="mt-4 rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">
                Kaise khelo? Needle chalte hue STOP dabao jab wo green zone me ho — 3 rounds jeeto to 10% off!
              </p>

              {/* Mode toggle — game ke ANDAR (chhota) */}
              <div className="mt-4 flex gap-2 rounded-full bg-gray-100 p-1">
                <button
                  onClick={() => selectPerfectMode("solo")}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-sm font-bold ${
                    perfectMode === "solo" ? "bg-amber-800 text-white shadow" : "text-gray-600 hover:bg-white"
                  }`}
                >
                  <User className="h-4 w-4 shrink-0" /> Akele khelo
                </button>
                <button
                  onClick={() => selectPerfectMode("table")}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-2 text-sm font-bold ${
                    perfectMode === "table" ? "bg-amber-800 text-white shadow" : "text-gray-600 hover:bg-white"
                  }`}
                >
                  <Users className="h-4 w-4 shrink-0" /> Dosri table se khelo
                </button>
              </div>

              {/* Dosri table se khelo — Supabase ke baad live hoga */}
              {perfectMode === "table" && (
                <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">
                  Dosri table se khelna Supabase ke baad live hoga — live khel ke liye
                  Supabase Realtime chahiye. Tab tak akele khelo, wo poora chalta hai!
                </p>
              )}

              {/* Solo mode — Perfect Stop */}
              {perfectMode === "solo" && gameResult !== "won" && (
                <>
                  {/* Shuru karne ka button — pehli dafa */}
                  {!playing && roundMsg === "" && gameResult === "none" && (
                    <button
                      onClick={startSolo}
                      className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-4 text-lg font-extrabold text-white hover:bg-amber-900"
                    >
                      <Play className="h-6 w-6" /> Khelo — Perfect Stop
                    </button>
                  )}

                  {(playing || roundMsg !== "" || gameResult === "lost") && (
                    <>
                      {/* Round dots */}
                      <div className="mt-4 flex items-center justify-center gap-2">
                        {[1, 2, 3].map((r) => (
                          <span
                            key={r}
                            className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-extrabold ${
                              r < round ? "bg-green-600 text-white" : r === round ? "bg-amber-800 text-white" : "bg-gray-200 text-gray-500"
                            }`}
                          >
                            {r < round ? <Check className="h-5 w-5" /> : r}
                          </span>
                        ))}
                        <span className="ml-1 text-sm font-bold text-gray-600">Round {round} / 3</span>
                      </div>
                      <p className="mt-2 flex items-center justify-center gap-1 text-sm font-bold text-amber-800">
                        <Zap className="h-4 w-4" /> Speed: {SPEED_LABELS[round - 1]}
                      </p>

                      {/* Track — green zone + needle */}
                      <div className="relative mt-6 h-4 w-full rounded-full bg-gray-200">
                        <div
                          className="absolute top-0 h-full rounded-full bg-green-500"
                          style={{ left: `${zoneStart}%`, width: `${ZONE_WIDTH}%` }}
                        />
                        <div
                          className="absolute -top-2 h-8 w-1.5 -translate-x-1/2 rounded-full bg-red-600 shadow"
                          style={{ left: `${needle}%` }}
                        />
                      </div>
                      <p className="mt-2 text-xs text-gray-500">
                        Green zone sirf 8% hai — sahi waqt par STOP dabao!
                      </p>

                      {/* STOP button */}
                      <button
                        onClick={handleStop}
                        disabled={!playing}
                        className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-red-600 px-6 py-4 text-xl font-extrabold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        <Hand className="h-7 w-7" /> STOP
                      </button>

                      {/* Round jeetne ka message */}
                      {roundMsg && (
                        <p className="mt-3 rounded-xl bg-green-100 p-3 font-bold text-green-700">{roundMsg}</p>
                      )}

                      {/* Haar — Dobara khelo */}
                      {gameResult === "lost" && (
                        <div className="mt-4">
                          <p className="rounded-2xl bg-red-50 p-4 font-bold text-red-700">
                            Miss! Needle {Math.round(needle)}% par ruka — green zone{" "}
                            {Math.round(zoneStart)}% se {Math.round(zoneStart + ZONE_WIDTH)}% tak tha.
                          </p>
                          <button
                            onClick={replayGame}
                            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
                          >
                            <RotateCcw className="h-5 w-5" /> Dobara khelo
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </>
              )}

              {/* Jeet — celebration card */}
              {perfectMode === "solo" && gameResult === "won" && (
                <div className="mt-5 rounded-2xl bg-green-50 p-6">
                  <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                    <Trophy className="h-9 w-9 text-green-600" />
                  </span>
                  <h3 className="mt-3 text-2xl font-extrabold text-green-800">Congratulations!</h3>
                  <p className="mt-1 text-lg font-bold text-green-700">10% off lag gaya!</p>
                  <div className="mt-4 space-y-1 rounded-2xl bg-white p-4 text-left">
                    <p className="flex justify-between text-gray-500">
                      <span>Pehle:</span>
                      <span className="font-bold line-through">₹ {orderTotal}</span>
                    </p>
                    <p className="flex justify-between text-lg font-extrabold text-green-700">
                      <span>Ab:</span>
                      <span>₹ {discountedTotal}</span>
                    </p>
                    <p className="pt-1 text-center text-sm font-bold text-green-700">
                      Aap ne ₹ {gameDiscount} bachaye!
                    </p>
                  </div>
                  <p className="mt-3 text-sm text-gray-600">
                    Discount payment page par bhi lagega — Pay Bill dabao.
                  </p>
                  <button
                    onClick={replayGame}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
                  >
                    <RotateCcw className="h-5 w-5" /> Dobara khelo
                  </button>
                </div>
              )}
            </>

          {/* Jeeta hua reward — bill par dikhane ke liye */}
          {reward !== null && gameResult !== "won" && (
            <p className="mt-4 rounded-xl bg-green-100 p-3 text-sm font-bold text-green-700">
              Aap ka reward: {reward}% off — bill pay karte waqt lagega.
            </p>
          )}
        </div>
        )}

        {/* ============ (d) PAY BILL — DINE-IN ONLY (khane ke baad pay) ============ */}
        {isDineIn && (
          <>
            {orderCancelled ? null : paid ? (
              <div className="mt-6 flex items-start gap-3 rounded-2xl bg-amber-50 p-4">
                <ShieldCheck className="h-6 w-6 shrink-0 text-amber-600" />
                <div>
                  <p className="inline-flex items-center gap-2 rounded-full bg-amber-200 px-3 py-1 text-sm font-bold text-amber-900">
                    Payment: Verification Pending
                  </p>
                  <p className="mt-2 text-sm text-amber-900">
                    {isServed
                      ? "Order serve ho gaya hai — ab payment ka step hai. Counter par apna payment screenshot dikhaye, verify hote hi payment complete ho jayegi."
                      : "Counter par apna payment screenshot dikhaye — verify hote hi payment complete ho jayegi."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-6">
                <Link
                  href={`/payment?table=${tableNum}&mode=dine-in`}
                  className="flex items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-4 text-lg font-bold text-white shadow-md hover:bg-amber-900"
                >
                  <Receipt className="h-6 w-6" /> Pay Bill
                </Link>
                <p className="mt-2 text-center text-sm text-gray-500">
                  Chai pee li? Ab bill pay karo — QR scan karo ya cash do.
                </p>
              </div>
            )}
          </>
        )}

        {/* ============ TAKEAWAY / DELIVERY — PAYMENT PEHLE HO CHUKI ============ */}
        {!isDineIn && !orderCancelled && (
          <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl bg-green-100 p-4 font-bold text-green-800">
            <Check className="h-6 w-6" /> Payment Done — shukriya!
          </div>
        )}

        {/* ============ ORDER CANCEL — ghalat / double order (banne se pehle) ============ */}
        {!orderCancelled && !isServed && (effectiveStatus === "received" || effectiveStatus === "preparing") && (
          <div className="mt-6 rounded-2xl bg-white p-4 text-center shadow-md">
            {showCancel ? (
              <>
                <p className="text-center text-sm font-bold text-red-700">
                  Order cancel kar dun? Kitchen ko foran bata diya jayega.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={cancelOrder}
                    className="flex-1 rounded-full bg-red-600 py-2.5 font-bold text-white"
                  >
                    Haan, Cancel Karo
                  </button>
                  <button
                    onClick={() => setShowCancel(false)}
                    className="flex-1 rounded-full bg-gray-100 py-2.5 font-bold text-gray-700"
                  >
                    Wapas
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={() => setShowCancel(true)}
                className="w-full text-center text-sm font-bold text-red-600 underline"
              >
                Order me kuch ghalat hai? (double order / ghalat item) — Cancel karo
              </button>
              {!isDineIn && (
                <p className="mt-2 text-center text-xs font-semibold text-gray-500">
                  Payment pehle ho chuki hai — cancel par refund ke liye counter se rabta karo.
                </p>
              )}
            )}
          </div>
        )}

        {/* ============ (e) RATING — Chai / coffee kaisi lagi? — SIRF order complete hone ke baad ============ */}
        {/* Order mile baghair rating ka koi matlab nahi — is liye ye card sirf Served / Picked Up / Delivered ke baad dikhta hai. */}
        {isServed ? (
        <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-md">
          <h2 className="text-xl font-bold">Chai / coffee kaisi lagi?</h2>
          {ratingSubmitted ? (
            <p className="mt-4 rounded-xl bg-green-100 p-4 font-bold text-green-700">
              Shukriya! Aap ki rating mil gayi.
            </p>
          ) : (
            <>
              <div className="mt-4 flex justify-center gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} onClick={() => setRating(n)} aria-label={`${n} star`}>
                    <Star
                      className={`h-10 w-10 ${
                        n <= rating ? "fill-yellow-400 text-yellow-400" : "fill-gray-200 text-gray-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <p className="mt-2 text-sm text-gray-500">
                {rating === 0
                  ? "Star dabao — 1 se 5 tak"
                  : rating <= 2
                    ? "Afsos! Agli dafa behtar karenge."
                    : rating === 3
                      ? "Theek tha — shukriya!"
                      : rating === 4
                        ? "Bohat acha — shukriya!"
                        : "Zabardast! Shukriya!"}
              </p>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Kuch kehna hai? (optional) — jaise chai bohat tasty thi..."
                rows={3}
                className="mt-4 w-full rounded-2xl border-2 border-gray-200 p-3 text-left outline-none focus:border-amber-800"
              />
              <button
                onClick={() => rating > 0 && setRatingSubmitted(true)}
                disabled={rating === 0}
                className={`mt-4 w-full rounded-full px-6 py-3 font-bold text-white ${
                  rating === 0 ? "cursor-not-allowed bg-gray-300" : "bg-amber-800 hover:bg-amber-900"
                }`}
              >
                Submit Rating
              </button>
              {rating === 0 && (
                <p className="mt-2 text-sm text-gray-500">Pehle star chuno, phir Submit dabao.</p>
              )}
            </>
          )}
        </div>
        ) : (
          <p className="mt-6 rounded-2xl bg-gray-50 p-4 text-center text-sm font-semibold text-gray-500">
            Order milte hi yahan rating de sakte ho — abhi order ban raha hai.
          </p>
        )}

        {/* ============ DOBARA WAHI ORDER KARO — SIRF order complete hone ke baad ============ */}
        {isServed && (
        <Link
          href={reorderHref}
          className="mt-6 flex items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-6 py-3 text-center font-bold text-amber-800 hover:bg-amber-50"
        >
          <RotateCcw className="h-5 w-5" /> Dobara wahi order karo
        </Link>
        )}

        {/* ============ NOTE — kitchen screen se status ============ */}
        <p className="mt-6 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">
          {isDineIn
            ? "Kitchen screen par \"Ready Karo\" ya \"Serve Karo\" dabate hi yahan status badal jayega — Ready aur Served ab kitchen se hota hai, timer se nahi."
            : mode === "takeaway"
              ? "Kitchen screen par \"Ready Karo\" dabate hi yahan status badal jayega — Ready for Pickup hote hi counter par Order # dikhao."
              : "Kitchen screen par status badalte hi yahan dikhega — Out for Delivery hote hi rider nikal jayega."}
        </p>

      </main>
    </div>
  );
}
