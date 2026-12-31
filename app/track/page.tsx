"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  fetchLatestActiveOrder,
  fetchOrderById,
  findCurrentOrderId,
  subscribeToLiveOrders,
  type SupabaseOrder,
} from "../../lib/supabase-orders";
import {
  createServiceRequest,
  fetchActiveServiceRequests,
} from "../../lib/supabase-requests";
import {
  Coffee,
  Receipt,
  ChefHat,
  Check,
  Clock,
  MessageCircle,
  BellRing,
  Droplets,
  Sparkles,
  ArrowLeft,
  Timer,
  ShieldCheck,
  RotateCcw,
  Gamepad2,
  Users,
  User,
  Trophy,
  Zap,
  Hand,
  Play,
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
  { title: "Order Received", desc: "Kitchen got your order", icon: Receipt },
  { title: "Preparing", desc: "Chef is making your order", icon: ChefHat },
  { title: "Ready", desc: "Order is ready — being served", icon: BellRing },
  { title: "Served", desc: "Enjoy! Order is at your table", icon: Check },
];

// ---- Takeaway steps — 3 steps (table nahi, pickup hai) ----
const TAKEAWAY_STEPS = [
  { title: "Order Received", desc: "Kitchen got your order", icon: Receipt },
  { title: "Preparing", desc: "Chef is making your order", icon: ChefHat },
  { title: "Ready for Pickup", desc: "Order is ready — show Order # at the counter", icon: ShoppingBag },
];

// ---- Delivery steps — 4 steps (rider ghar par layega) ----
const DELIVERY_STEPS = [
  { title: "Order Received", desc: "Kitchen got your order", icon: Receipt },
  { title: "Preparing", desc: "Chef is making your order", icon: ChefHat },
  { title: "Out for Delivery", desc: "Rider is on the way", icon: Bike },
  { title: "Delivered", desc: "Enjoy! Order is at your home", icon: Check },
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
const SPEED_LABELS = ["Fast", "Faster!", "Very fast!"];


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
      } else {
        const saved = localStorage.getItem("abusum_order_mode");
        if (saved === "takeaway" || saved === "delivery" || saved === "dine-in") {
          setMode(saved);
        }
      }
      setCustomer(readCustomer());
    } catch {
      // URL na parha jaye to Table 5 + dine-in hi rahe
    }
  }, []);

  // ---- Order cancel — kitchen/counter se cancel ho to yahan dikhega ----
  const [orderCancelled, setOrderCancelled] = useState(false);

  // ---- Live countdown — order ke ASLI start waqt se hisaab hota hai ----
  // Chess/chat se wapas aane par timer dobara 10:00 se shuru NAHI hota —
  // bacha hua waqt order ke start time se nikalta hai (neeche sbOrder ke baad).

  // ---- Kitchen status + step times — har 2 second me localStorage se dobara parho ----
  // Kitchen screen par "Ready Karo" / "Serve Karo" dabate hi yahan status badlega.
  // Jo step ab tak pohncha hai, us ka waqt "abusum_order_times" me save hota hai —
  // pending step ka waqt "—" rehta hai aur wo grey rehta hai, kabhi green nahi.
  const [kitchenStatus, setKitchenStatus] = useState<KitchenStatus | null>(null);
  const [orderTimes, setOrderTimes] = useState<OrderTimes>({});

  // ---- Supabase live order — doosre device ki kitchen se status bhi yahan aaye ----
  // Supabase connect na ho to sbOrder null rehta hai aur neeche localStorage hi chalta hai.
  const [sbOrder, setSbOrder] = useState<SupabaseOrder | null>(null);
  const sbOrderRef = useRef<SupabaseOrder | null>(null);

  // ---- Countdown ka start waqt — pehle Supabase order ka created_at,
  // warna cart ka likha hua "abusum_order_placed_at" (order place karne ka waqt),
  // warna pehli dafa page khulne ka waqt save kar lo. Isi liye chess/chat
  // se wapas aane par bhi bacha hua waqt sahi dikhta hai, 10:00 se dobara nahi.
  const [orderStartMs, setOrderStartMs] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const fromDb = sbOrder?.created_at ? Date.parse(sbOrder.created_at) : NaN;
    if (Number.isFinite(fromDb)) {
      setOrderStartMs(fromDb);
      return;
    }
    try {
      const placed = Number(localStorage.getItem("abusum_order_placed_at"));
      if (Number.isFinite(placed) && placed > 0) {
        setOrderStartMs(placed);
        return;
      }
      const saved = Number(localStorage.getItem("abusum_order_start_ts"));
      if (Number.isFinite(saved) && saved > 0) {
        setOrderStartMs(saved);
        return;
      }
      const start = Date.now();
      localStorage.setItem("abusum_order_start_ts", String(start));
      setOrderStartMs(start);
    } catch {
      setOrderStartMs((prev) => prev ?? Date.now());
    }
  }, [sbOrder]);

  const totalSeconds = COUNTDOWN_MINUTES[mode] * 60;
  const secondsLeft =
    orderStartMs == null
      ? totalSeconds
      : Math.min(
          totalSeconds,
          Math.max(0, totalSeconds - Math.floor((nowMs - orderStartMs) / 1000))
        );
  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const timeLeft = `${mm}:${ss}`;

  // ---- Supabase se live order suno — realtime + har 2 second poll (backup) ----
  useEffect(() => {
    let alive = true;
    const sync = async () => {
      const id = await findCurrentOrderId();
      const row = id ? await fetchOrderById(id) : await fetchLatestActiveOrder();
      if (!alive) return;
      sbOrderRef.current = row;
      setSbOrder(row);
    };
    sync();
    const unsub = subscribeToLiveOrders(() => {
      sync();
    });
    const poll = setInterval(sync, 2000);
    return () => {
      alive = false;
      unsub();
      clearInterval(poll);
    };
  }, []);

  useEffect(() => {
    const refresh = () => {
      // Supabase row ho to us ka status lo (doosre device ki kitchen se bhi),
      // warna localStorage (aaj tak jaisa tha). Paid = served, cancelled = alag flag.
      const row = sbOrderRef.current;
      const s = row
        ? row.status === "paid"
          ? "served"
          : row.status === "cancelled"
            ? null
            : row.status
        : readKitchenStatus();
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
        setOrderCancelled(
          row ? row.status === "cancelled" : localStorage.getItem("abusum_order_cancelled") === "true"
        );
      } catch {
        // ignore
      }
    };
    refresh();
    const id = setInterval(refresh, 2000);
    return () => clearInterval(id);
  }, [mode]);

  // ---- Call Staff button (DINE-IN) ----
  const [staffCalled, setStaffCalled] = useState(false);

  // ---- Service buttons — Pani / Bill / Table saaf / Waiter ko bulao (DINE-IN ONLY) ----
  // Request localStorage "abusum_service_requests" me save hoti hai —
  // kitchen aur counter screen har 2 second me parhte hain, "Ho gaya" dabate hi
  // request khatam ho jati hai aur yahan button wapas normal ho jata hai.
  // Supabase ki zaroorat nahi — localStorage se hi kaam chalta hai.
  type ServiceType = "water" | "bill" | "clean" | "come";
  const SERVICE_LABELS: Record<ServiceType, string> = {
    water: "Need Water",
    bill: "Need Bill",
    clean: "Clean Table",
    come: "Call Waiter",
  };
  const [sentServices, setSentServices] = useState<ServiceType[]>([]);
  // ---- 30 second ka wait — button dabane ke baad 30 second tak "Sent ✓" rehta hai,
  // phir dobara dab sakta hai (staff ne "Ho gaya" na bhi kiya ho) ----
  const [cooldownUntil, setCooldownUntil] = useState<Partial<Record<ServiceType, number>>>({});
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      // Supabase pehle — doosre device ki kitchen/counter me bhi request jayegi
      const rows = await fetchActiveServiceRequests();
      if (!alive) return;
      if (rows) {
        const mine = rows
          .filter((r) => r.table_number === tableNum && typeof r.type === "string")
          .map((r) => r.type as ServiceType)
          .filter((t: ServiceType) => t === "water" || t === "bill" || t === "clean" || t === "come");
        setSentServices(mine);
        return;
      }
      // Supabase nahi — localStorage wali purani list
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
          .filter((t: ServiceType) => t === "water" || t === "bill" || t === "clean" || t === "come");
        setSentServices(mine);
      } catch {
        // localStorage na chale to buttons normal rehne do
      }
    };
    refresh();
    const id = setInterval(() => {
      void refresh();
    }, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [tableNum]);

  const sendServiceRequest = (type: ServiceType) => {
    // 30 second ka wait abhi chal raha ho to dobara mat bhejo (double-click se bhi)
    if (Date.now() < (cooldownUntil[type] ?? 0)) return;
    setCooldownUntil((prev) => ({ ...prev, [type]: Date.now() + 30000 }));
    // Supabase me bhi bhejo — force: purani active request khatam kar ke nayi bhejo,
    // taake kitchen me dobara awaz + fresh request aaye (30 second baad dobara dabane par)
    void createServiceRequest(tableNum, type, true);
    try {
      const raw = localStorage.getItem("abusum_service_requests");
      const list = raw ? JSON.parse(raw) : null;
      const arr = Array.isArray(list) ? list : [];
      // Purani entry hatao, nayi daalo (naya id — kitchen dobara awaz karega)
      const next = arr.filter(
        (r: any) => !(r && Number(r.table) === tableNum && r.type === type)
      );
      next.push({ id: Date.now(), table: tableNum, type, time: nowTime() });
      localStorage.setItem("abusum_service_requests", JSON.stringify(next));
      setSentServices((prev) => (prev.includes(type) ? prev : [...prev, type]));
    } catch {
      // localStorage na chale to bhi button dabane ka asar dikhao
      setSentServices((prev) => (prev.includes(type) ? prev : [...prev, type]));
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

  // ---- Order Summary — placed order se (Place Order ke baad ka asli order) ----
  const [summaryItems, setSummaryItems] = useState(ORDER.items);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("abusum_placed_order");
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

  // ---- Supabase row ke items — doosre device ka order ho to us ke items dikhao ----
  useEffect(() => {
    if (!sbOrder || sbOrder.items.length === 0) return;
    const cleaned = sbOrder.items
      .map((s) => ({
        name: String(s.name || ""),
        qty: Number(s.qty) || 1,
        price: Number(s.price) || 0,
        img:
          typeof s.img === "string" && s.img
            ? s.img
            : "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg",
      }))
      .filter((it: { name: string }) => it.name);
    if (cleaned.length > 0) setSummaryItems(cleaned);
  }, [sbOrder]);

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
        setRoundMsg(`You won Round ${round}! Round ${round + 1} — faster!`);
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
              ? "Ready for Pickup — show Order # at the counter"
              : mode === "delivery"
                ? "Out for Delivery — rider is on the way"
                : "Ready — being served now",
          style: "bg-green-100 text-green-800",
        }
      : effectiveStatus === "received"
        ? { text: "Order Received — sent to kitchen", style: "bg-amber-100 text-amber-900" }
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
            <p className="text-2xl font-extrabold text-red-700">Order cancelled</p>
            <p className="mt-2 text-gray-600">
              {isDineIn
                ? "Staff has been told — the kitchen stopped the order. Place a new order from the menu."
                : "Kitchen has been told — the order is stopped. Place a new order from the menu."}
            </p>
            <Link
              href={reorderHref}
              className="mt-4 inline-block rounded-full bg-amber-800 px-6 py-3 font-bold text-white"
            >
              Place a New Order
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
            <p className="text-sm font-bold text-amber-900">Your Order Code</p>
            <p className="mt-1 text-4xl font-extrabold text-amber-800">Order #{ORDER.id}</p>
            <p className="mt-2 text-gray-700">Show this code at the counter — pick up once your order is ready.</p>
            {customer.name && (
              <p className="mt-1 text-sm font-semibold text-gray-600">
                {customer.name} · {customer.phone}
              </p>
            )}
            <p className="mt-1 text-sm font-semibold text-gray-600">
              Pickup: in {customer.pickupTime || "20"} min
            </p>
          </div>
        )}

        {/* ============ DELIVERY — ADDRESS BOX ============ */}
        {mode === "delivery" && (
          <div className="mt-6 rounded-3xl bg-amber-50 p-6 shadow-sm">
            <p className="text-center text-lg font-extrabold">Being delivered — it will reach here:</p>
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

        {/* ============ CALL STAFF — DINE-IN ONLY ============ */}
        {isDineIn && (
          <div className="mt-6">
            {staffCalled ? (
              <div className="flex items-center justify-center gap-2 rounded-2xl bg-green-100 p-4 font-bold text-green-800">
                <Check className="h-6 w-6" /> Staff is coming to Table {tableNum}
              </div>
            ) : (
              <button
                onClick={() => setStaffCalled(true)}
                className="mx-auto flex w-fit items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-10 py-3 font-bold text-amber-800 hover:bg-amber-50"
              >
                <BellRing className="h-5 w-5" /> Call Staff
              </button>
            )}
          </div>
        )}

        {/* ============ SERVICE BUTTONS — Pani / Bill / Table saaf / Waiter ko bulao — DINE-IN ONLY ============ */}
        {isDineIn && (
          <div className="mt-6 rounded-2xl bg-white p-4 shadow-md sm:p-6">
            <h2 className="text-xl font-bold">Need Anything Else?</h2>
            <p className="mt-1 text-sm text-gray-500">
              Tap a button — staff will know right away.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {(["water", "bill", "clean", "come"] as ServiceType[]).map((t) => {
                const sent = sentServices.includes(t);
                // 30 second ka wait khatm ho to button dobara dab sakta hai
                // (request abhi active ho to bhi — har 2 second refresh hota hai, is liye
                // wait khatm hote hi button khud wapas normal ho jayega)
                const cooling = sent && Date.now() < (cooldownUntil[t] ?? 0);
                const Icon = t === "water" ? Droplets : t === "bill" ? Receipt : t === "come" ? Hand : Sparkles;
                return (
                  <button
                    key={t}
                    onClick={() => sendServiceRequest(t)}
                    disabled={cooling}
                    className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-4 text-[13px] font-bold sm:text-sm ${
                      cooling
                        ? "bg-green-100 text-green-700"
                        : "bg-amber-50 text-amber-900 hover:bg-amber-100"
                    }`}
                  >
                    <Icon className="h-6 w-6" />
                    {cooling ? "Sent ✓" : SERVICE_LABELS[t]}
                  </button>
                );
              })}
            </div>
            {sentServices.length > 0 && (
              <p className="mt-3 text-center text-sm font-semibold text-green-700">
                Request sent — staff is coming.
              </p>
            )}
          </div>
        )}

        {/* ============ STAFF SE BAAT KARO — live chat (Supabase) — DINE-IN ONLY ============ */}
        {isDineIn && (
          <div className="mt-3">
            <Link
              href={`/chat?table=${tableNum}`}
              className="mx-auto flex w-fit items-center justify-center gap-2 rounded-full bg-amber-800 px-10 py-3 font-bold text-white hover:bg-amber-900"
            >
              <MessageCircle className="h-5 w-5" /> Chat with Staff
            </Link>
            <p className="mt-2 text-center text-sm text-gray-500">
              Need a bill, water, or anything else? Message staff.
            </p>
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
          <h2 className="mt-3 text-xl font-bold">Play While You Wait</h2>
          <p className="mt-1 text-sm text-gray-500">
            Win the game, get 10% off!
          </p>

          {/* Arena games — Chess yahin se khulta hai */}
          <div className="mt-2 flex items-center gap-1.5 sm:gap-2">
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
                How to play? Tap STOP in the green zone — win 3 rounds, get 10% off!
              </p>

              {/* Mode toggle — game ke ANDAR (chhota) */}
              <div className="mt-4 flex flex-col gap-2 rounded-2xl bg-gray-100 p-1 sm:flex-row sm:rounded-full">
                <button
                  onClick={() => selectPerfectMode("solo")}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-3 text-sm font-bold sm:py-2 ${
                    perfectMode === "solo" ? "bg-amber-800 text-white shadow" : "text-gray-600 hover:bg-white"
                  }`}
                >
                  <User className="h-4 w-4 shrink-0" /> Play Solo
                </button>
                <button
                  onClick={() => selectPerfectMode("table")}
                  className={`flex flex-1 items-center justify-center gap-1 rounded-full px-2 py-3 text-sm font-bold sm:py-2 ${
                    perfectMode === "table" ? "bg-amber-800 text-white shadow" : "text-gray-600 hover:bg-white"
                  }`}
                >
                  <Users className="h-4 w-4 shrink-0" /> Play with Another Table
                </button>
              </div>

              {/* Dosri table se khelo — Supabase ke baad live hoga */}
              {perfectMode === "table" && (
                <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">
                  Playing with another table goes live after Supabase. For now, play solo — it works fully!
                </p>
              )}

              {/* Solo mode — Perfect Stop */}
              {perfectMode === "solo" && gameResult !== "won" && (
                <>
                  {/* Shuru karne ka button — pehli dafa */}
                  {!playing && roundMsg === "" && gameResult === "none" && (
                    <button
                      onClick={startSolo}
                      className="mx-auto mt-5 flex w-fit items-center justify-center gap-2 rounded-full bg-amber-800 px-10 py-4 text-lg font-extrabold text-white hover:bg-amber-900"
                    >
                      <Play className="h-6 w-6" /> Play Perfect Stop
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
                        The green zone is only 8% — tap STOP at the right time!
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
                            Miss! The needle stopped at {Math.round(needle)}% — the green zone was{" "}
                            {Math.round(zoneStart)}% to {Math.round(zoneStart + ZONE_WIDTH)}%.
                          </p>
                          <button
                            onClick={replayGame}
                            className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
                          >
                            <RotateCcw className="h-5 w-5" /> Play Again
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
                  <p className="mt-1 text-lg font-bold text-green-700">10% off applied!</p>
                  <div className="mt-4 space-y-1 rounded-2xl bg-white p-4 text-left">
                    <p className="flex justify-between text-gray-500">
                      <span>Before:</span>
                      <span className="font-bold line-through">₹ {orderTotal}</span>
                    </p>
                    <p className="flex justify-between text-lg font-extrabold text-green-700">
                      <span>Now:</span>
                      <span>₹ {discountedTotal}</span>
                    </p>
                    <p className="pt-1 text-center text-sm font-bold text-green-700">
                      You saved ₹ {gameDiscount}!
                    </p>
                  </div>
                  <p className="mt-3 text-sm text-gray-600">
                    Your discount will apply on the payment page too — tap Pay Bill.
                  </p>
                  <button
                    onClick={replayGame}
                    className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
                  >
                    <RotateCcw className="h-5 w-5" /> Play Again
                  </button>
                </div>
              )}
            </>

          {/* Jeeta hua reward — bill par dikhane ke liye */}
          {reward !== null && gameResult !== "won" && (
            <p className="mt-4 rounded-xl bg-green-100 p-3 text-sm font-bold text-green-700">
              Your reward: {reward}% off — applied on your bill.
            </p>
          )}
        </div>
        )}

        {/* ============ (d) PAY BILL — DINE-IN ONLY (chai/coffee ke baad pay) ============ */}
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
                      ? "Order is served — now the payment step. Show your payment screenshot at the counter; payment completes once verified."
                      : "Show your payment screenshot at the counter — payment completes once verified."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-6">
                <Link
                  href={`/payment?table=${tableNum}&mode=dine-in`}
                  className="mx-auto flex w-fit items-center justify-center gap-2 rounded-full bg-amber-800 px-10 py-4 text-lg font-bold text-white shadow-md hover:bg-amber-900"
                >
                  <Receipt className="h-6 w-6" /> Pay Bill
                </Link>
              </div>
            )}
          </>
        )}

        {/* ============ TAKEAWAY / DELIVERY — PAYMENT PEHLE HO CHUKI ============ */}
        {!isDineIn && !orderCancelled && (
          <div className="mt-6 flex items-center justify-center gap-2 rounded-2xl bg-green-100 p-4 font-bold text-green-800">
            <Check className="h-6 w-6" /> Payment Done — Thank you!
          </div>
        )}

      </main>
    </div>
  );
}
