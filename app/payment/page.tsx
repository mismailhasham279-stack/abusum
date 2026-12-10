"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import {
  fetchOrderById,
  findCurrentOrderId,
  updateOrderPayment,
  updateOrderStatus,
} from "../../lib/supabase-orders";
import {
  Coffee,
  Receipt,
  ArrowLeft,
  Banknote,
  Smartphone,
  CreditCard,
  Check,
  CheckCircle2,
  Copy,
  Info,
  QrCode,
  Star,
  HeartHandshake,
  Users,
  Home,
} from "lucide-react";

// ---- Order mode: Dine-in (table) / Takeaway / Delivery ----
type OrderMode = "dine-in" | "takeaway" | "delivery";

// ---- Delivery fee — SAMPLE — asli rate confirm karke badlo ----
// ₹499 ya zyada ka order ho to delivery FREE, warna ₹40 fee.
const DELIVERY_FEE = 40;
const FREE_DELIVERY_ABOVE = 499;

// ---- Har item ki aik hi photo — menu, cart, payment, track, kitchen sab jagah wahi ----
const DISH_IMG: Record<string, string> = {
  "Masala Chai": "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg",
  "Cutting Chai": "https://b.zmtcdn.com/data/dish_photos/abb/d863b3d6e411d0b152f52dcc3f01cabb.jpg",
  "Doodh Patti": "https://deliciouscurryhouse.us/wp-content/uploads/2025/02/India-Tea-or-Masala-Chai.webp",
  "Adrak Chai": "https://ikneadtoeat.com/wp-content/uploads/2019/01/Masala-Chai-Recipe-1.jpg",
  "Elaichi Chai": "https://b.zmtcdn.com/data/dish_photos/c72/13cda56c653a5865ec6c8a97345afc72.jpeg",
  "Kashmiri Chai": "https://tasticon.com/wp-content/uploads/2025/07/Kashmiri_Pink_Chai_Noon_Tea_1-819x1024.webp",
  "Kulhad Chai": "https://b.zmtcdn.com/data/dish_photos/0a2/c3e6b7db3fa374262a8410d035e2f0a2.jpeg",
  "Green Tea": "https://awhimsyplate.com/wp-content/uploads/2025/11/C5P5featureimage_compressed.webp",
  "Filter Coffee": "https://images.slurrp.com/webstories/wp-content/uploads/2022/10/11122152/cropped-shutterstock_2180281265-1.jpg",
  "Espresso": "https://zefiro-caffe.com/images/coffee/espresso.jpg",
  "Americano": "https://d1w7312wesee68.cloudfront.net/57f9RbSEqSfa6DJ4xSWVnp4M5FGCjJyUhR7BiQFm6t8/resize:fit:720:720/plain/s3://toasttab/menu_service/restaurants/3857f75e-f527-43c5-a112-2ca982f22073/MenuItem/f41e258a-bb83-4ae6-ae02-d4f74d321581.png",
  "Cappuccino": "https://b.zmtcdn.com/data/dish_photos/da7/260ff3eb5c5ccff29f48d8936148cda7.jpeg",
  "Latte": "https://10labottegadelcaffe.it/wp-content/uploads/2023/06/capuccino.jpg",
  "Mocha": "https://azulnube.web.app/images/products/cappuccino.jpg",
  "Cold Brew": "https://framerusercontent.com/images/GQKNRA17lkOOZIG3jBdId1K7Y.jpg?width=1080&height=1440",
  "Cold Coffee": "https://b.zmtcdn.com/data/dish_photos/ea2/ae84da03033e92a22fe88382c137dea2.jpeg",
  "Iced Latte": "https://i.pinimg.com/originals/52/ff/42/52ff42ec9549f5725cf0d02f8f40753b.jpg",
  "Iced Tea": "https://i.pinimg.com/originals/4f/69/c4/4f69c40a7eb59760e73bb5539f1e4449.webp",
  "Bun Maska": "https://curlytales.com/wp-content/uploads/2023/09/bun-muska.jpg",
  "Samosa": "https://www.spiceupthecurry.com/wp-content/uploads/2016/10/Samosa-recipe-1-1-720x1080.jpg",
  "Cookies": "https://i.pinimg.com/originals/41/83/43/418343979bd5b7692e60b45ff5f9c55d.png",
  "Cake Slice": "https://foodfornet.com/wp-content/uploads/A-slice-of-chocolate-cake-on-a-small-black-plate-800x534.jpg",
};

function imgFor(name: string): string {
  return DISH_IMG[name] || "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg";
}

// ---- Sample order — agar cart khaali ho to yahi dikhega (Masala Chai x2 + Green Tea x1) ----
const SAMPLE_ORDER = [
  { name: "Masala Chai", qty: 2, price: 40, img: "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg" },
  { name: "Cold Coffee", qty: 1, price: 140, img: "https://b.zmtcdn.com/data/dish_photos/ea2/ae84da03033e92a22fe88382c137dea2.jpeg" },
];

// ---- Chai shop ke payment details (SAMPLE — asli UPI ID yahan likho) ----
// India me UPI chalta hai (Google Pay / PhonePe / Paytm).
const UPI_ID = "abusum@okhdfcbank";
// UPI QR value — is link se QR banta hai (customer amount khud likhta hai)
const UPI_QR_VALUE = `upi://pay?pa=${UPI_ID}&pn=Abusum%20Chai%20%26%20Coffee&cu=INR`;

// ---- Tip (optional) — payment ke waqt dena ya na dena, aap ki marzi ----
const TIP_OPTIONS = [0, 10, 20, 50];

// ---- Split bill: kitne log bill baant rahe hain — SIRF DINE-IN ----
const SPLIT_OPTIONS = [1, 2, 3, 4];

// ---- Game reward: localStorage "abusum_game_reward" (10 ya 20) — subtotal par off ----

// ---- Sample reviews — pehli feedback par ye bhi localStorage me save hote hain ----
const SAMPLE_REVIEWS = [
  { name: "Ahmed", stars: 5, comment: "Masala Chai was so tasty, and the order came fast", date: "Nov 2026" },
  { name: "Fatima", stars: 5, comment: "QR se order karna bohat asaan tha, service fast thi", date: "Nov 2026" },
  { name: "Hassan", stars: 4, comment: "Chai was fresh, and the price is fair", date: "Nov 2026" },
];

// ---- Payment methods — Cash / Card ka naam mode ke hisab se badalta hai ----
type MethodId = "cash" | "upi" | "card";

function methodsFor(mode: OrderMode): { id: MethodId; label: string; desc: string; icon: typeof Banknote }[] {
  const cash =
    mode === "dine-in"
      ? { label: "Cash on Table", desc: "Pay cash at the table" }
      : mode === "takeaway"
        ? { label: "Cash on Pickup", desc: "Pay cash at the counter" }
        : { label: "Cash on Delivery", desc: "Pay cash at home" };
  const card =
    mode === "dine-in"
      ? { label: "Card on Table", desc: "Pay by card at the table" }
      : mode === "takeaway"
        ? { label: "Card on Pickup", desc: "Pay by card at the counter" }
        : { label: "Card on Delivery", desc: "Pay by card at home" };
  return [
    { id: "cash", label: cash.label, desc: cash.desc, icon: Banknote },
    { id: "upi", label: "UPI", desc: "Pay with Google Pay / PhonePe / Paytm", icon: Smartphone },
    { id: "card", label: card.label, desc: card.desc, icon: CreditCard },
  ];
}

function PaymentContent() {
  // Cart page se aaye table number aur mode — jaise /payment?table=5&mode=dine-in
  // Takeaway / Delivery me table nahi hota — sirf ?mode= aata hai
  const searchParams = useSearchParams();
  const router = useRouter();
  const table = Number(searchParams.get("table")) || 5;
  const urlMode = searchParams.get("mode");
  const [mode, setMode] = useState<OrderMode>(
    urlMode === "takeaway" || urlMode === "delivery" ? urlMode : "dine-in"
  );
  const isDineIn = mode === "dine-in";

  // URL me mode na ho to localStorage se lo (cart wahan likhta hai)
  useEffect(() => {
    if (urlMode === "takeaway" || urlMode === "delivery" || urlMode === "dine-in") return;
    try {
      const saved = localStorage.getItem("abusum_order_mode");
      if (saved === "takeaway" || saved === "delivery" || saved === "dine-in") setMode(saved);
    } catch {
      // ignore
    }
  }, [urlMode]);

  const METHODS = methodsFor(mode);

  // ---- Asli order load karo — placed order se (Place Order ke baad ka asli order) ----
  // Na mile ya khaali ho to sample order dikhega
  const [orderItems, setOrderItems] = useState(SAMPLE_ORDER);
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
          img: typeof s.img === "string" && s.img ? s.img : imgFor(String(s.name || "")),
        }))
        .filter((it: { name: string }) => it.name);
      if (cleaned.length > 0) setOrderItems(cleaned);
    } catch {
      // kuch ghalat ho to sample order hi rehne do
    }
  }, []);

  // ---- Game reward load karo — localStorage se ----
  const [gameReward, setGameReward] = useState(0);
  useEffect(() => {
    try {
      const gr = Number(localStorage.getItem("abusum_game_reward")) || 0;
      if (gr === 10 || gr === 20) setGameReward(gr);
    } catch {
      // localStorage na chale to game reward 0 hi rehne do
    }
  }, []);

  // ---- Tip (optional) — ab payment page par chuna jata hai (default 0) — sab modes me ----
  const [tip, setTip] = useState(0);
  const [showCustom, setShowCustom] = useState(false);
  const [customTip, setCustomTip] = useState("");

  // ---- Split bill (default: 1 — akela) — SIRF DINE-IN ----
  const [split, setSplit] = useState(1);

  const [method, setMethod] = useState<MethodId>("cash");
  const [paymentDone, setPaymentDone] = useState(false);
  const [cashDone, setCashDone] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  // ---- Feedback form (Payment Done ke baad) ----
  const [stars, setStars] = useState(0);
  const [fbName, setFbName] = useState("");
  const [fbComment, setFbComment] = useState("");
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  const subtotal = orderItems.reduce((s, it) => s + it.price * it.qty, 0);
  const service = 0;
  // Game reward subtotal par lagta hai — tip se pehle (10% ya 20%)
  const gameDiscount =
    gameReward === 10 || gameReward === 20 ? Math.round((subtotal * gameReward) / 100) : 0;
  // Delivery fee — SAMPLE: ₹499+ par FREE, warna ₹40 (sirf delivery mode)
  const deliveryFee = mode === "delivery" ? (subtotal - gameDiscount >= FREE_DELIVERY_ABOVE ? 0 : DELIVERY_FEE) : 0;
  const total = subtotal - gameDiscount + service + tip + deliveryFee;
  // Har aik ka hissa (split bill — dine-in)
  const perPerson = split > 1 ? Math.round(total / split) : total;

  // UPI online hai — Cash aur Card counter / table / ghar par hote hain
  const isOnline = method === "upi";
  const methodLabel = METHODS.find((m) => m.id === method)?.label || "";

  // ---- Tracking ka link — mode hamesha sath (table sirf dine-in me) ----
  const trackHref = isDineIn ? `/track?table=${table}&mode=dine-in` : `/track?mode=${mode}`;
  const cartHref = isDineIn ? `/cart?table=${table}&mode=dine-in` : `/cart?mode=${mode}`;
  // Screenshot kisko dikhana hai — dine-in/takeaway: counter; delivery: rider
  const screenshotWho = mode === "delivery" ? "Show your payment screenshot to the rider" : "Show your payment screenshot at the counter";

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // clipboard na chale to kuch nahi — number upar dikh hi raha hai
    }
  };

  const handlePaymentDone = () => {
    // Payment ho gayi — tracking page par Pay Bill chhup jaye, Verification Pending dikhe
    try {
      localStorage.setItem("abusum_paid", "true");
      localStorage.setItem("abusum_order_mode", mode);
    } catch {
      // localStorage na chale to bhi aage badho
    }
    // Payment method save karo — kitchen history me dikhega (Cash / UPI / Card)
    try {
      localStorage.setItem("abusum_payment_method", methodLabel);
    } catch {
      // ignore
    }
    // History me isi table ka Served order "Paid" kar do (dine-in: serve ke baad pay)
    try {
      const raw = localStorage.getItem("abusum_order_history");
      const list = raw ? JSON.parse(raw) : null;
      if (Array.isArray(list)) {
        for (let i = 0; i < list.length; i++) {
          if (list[i].table === table && list[i].status === "Served") {
            list[i].status = "Paid";
            list[i].payment = methodLabel;
            break;
          }
        }
        localStorage.setItem("abusum_order_history", JSON.stringify(list));
      }
    } catch {
      // history na ho to kuch nahi
    }
    // Supabase row bhi update karo — kitchen/counter/owner ko payment pata chale
    void (async () => {
      const id = await findCurrentOrderId();
      if (!id) return;
      await updateOrderPayment(id, methodLabel);
      // Dine-in: serve ke baad pay — served order ko paid karo (serve se pehle paid NAHI)
      if (isDineIn) {
        const row = await fetchOrderById(id);
        if (row && row.status === "served") await updateOrderStatus(id, "paid");
      }
    })();
    if (isOnline) {
      // QR se pay kiya — ab success screen + feedback form dikhao
      setPaymentDone(true);
    } else if (method === "cash" || method === "card") {
      // Cash / Card — payment counter/table par hoti hai, abhi "Order Confirm!" dikhao.
      // (Card pehle track page par wapas bhejta tha — wo bug tha.)
      setCashDone(true);
    } else {
      router.push(trackHref);
    }
  };

  const handleFeedbackSubmit = () => {
    if (stars === 0) return;
    // Review save karo — homepage par "Customer Reviews" me dikhegi
    try {
      const stored = localStorage.getItem("abusum_reviews");
      const existing = stored ? JSON.parse(stored) : null;
      const list = Array.isArray(existing) && existing.length > 0 ? existing : [...SAMPLE_REVIEWS];
      list.push({
        name: fbName.trim() || "Guest",
        stars,
        comment: fbComment.trim(),
        date: new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      });
      localStorage.setItem("abusum_reviews", JSON.stringify(list));
    } catch {
      // localStorage na chale to bhi shukriya dikhao
    }
    setFeedbackSubmitted(true);
  };

  // ============ CASH / CARD SUCCESS STATE — Cash ya Card + Confirm ============
  if (cashDone) {
    return (
      <div className="min-h-screen bg-white text-gray-900">
        <header className="sticky top-0 z-50 bg-white shadow-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-amber-800">
              <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-10 w-10 rounded-full object-cover" /> Abusum
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-2xl px-4 py-8 text-center">
          <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
            <CheckCircle2 className="h-12 w-12 text-green-600" />
          </span>
          <h1 className="mt-6 text-3xl font-extrabold text-green-700">Order Confirm!</h1>
          <p className="mt-3 text-lg text-gray-600">
            Order #25 ·{" "}
            {isDineIn
              ? `Table ${table} · ${methodLabel}`
              : mode === "takeaway"
                ? `Takeaway · ${methodLabel}`
                : `Delivery · ${methodLabel}`}{" "}
            · ₹ {total}
          </p>

          {/* Logo — Dhanyavaad card ke upar */}
          <img
            src="/abusum-logo-mark.jpg"
            alt="Abusum Chai & Coffee"
            className="mx-auto mt-6 h-20 w-20 rounded-full object-cover ring-2 ring-[#c9a227]"
          />
          {/* Shukriya card — payment ke baad */}
          <div className="mt-4 rounded-2xl bg-[#1c1410] p-6 text-center text-white shadow-md">
            <Coffee className="mx-auto h-10 w-10 text-[#c9a227]" />
            <p className="mt-3 text-2xl font-extrabold">Dhanyavaad!</p>
            <p className="mt-2 text-amber-100">
              Aapka order confirm ho gaya. Umeed hai hamari chai / coffee aapko pasand aayegi — phir zaroor aaiyega!
            </p>
          </div>

          {/* Naram thank-you card — mode ke hisab se (Cash ya Card) */}
          <div className="mt-6 rounded-2xl bg-green-50 p-6">
            <p className="text-xl font-extrabold text-green-800">
              {method === "card"
                ? "Pay by card — Dhanyavaad!"
                : isDineIn
                  ? "Pay cash at the table — Dhanyavaad!"
                  : mode === "takeaway"
                    ? "Pay cash at the counter — Dhanyavaad!"
                    : "Pay cash to the rider — Dhanyavaad!"}
            </p>
            <p className="mt-2 text-green-800">
              {method === "card"
                ? isDineIn
                  ? `Order is served — staff will bring the card machine to the table. Keep ₹ ${total} ready.`
                  : mode === "takeaway"
                    ? `Order is confirmed — being made. Once ready, show Order #25 at the counter and pay by card machine — keep ₹ ${total} ready.`
                    : `Order is confirmed — being made. Pay by card machine when the rider arrives — keep ₹ ${total} ready.`
                : isDineIn
                  ? `Order is served — staff will collect cash at the table. Keep ₹ ${total} ready.`
                  : mode === "takeaway"
                    ? `Order is confirmed — being made. Once ready, show Order #25 at the counter and pay cash — keep ₹ ${total} ready.`
                    : `Order is confirmed — being made. Pay cash when the rider arrives — keep ₹ ${total} ready.`}
            </p>
          </div>

          {/* ============ FEEDBACK FORM — SIRF DINE-IN (order mil gaya, is liye abhi feedback theek hai) ============ */}
          {/* Takeaway / Delivery me order abhi mila hi nahi — wahan feedback tracking page par order milne ke baad aayegi. */}
          {isDineIn && (
          <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-md">
            <h2 className="text-xl font-bold">Your feedback — how was the chai / coffee?</h2>
            {feedbackSubmitted ? (
              <p className="mt-4 rounded-xl bg-green-100 p-4 font-bold text-green-700">
                Dhanyavaad! Your review is now on the website.
              </p>
            ) : (
              <>
                <div className="mt-4 flex justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} onClick={() => setStars(n)} aria-label={`${n} star`} className="p-1">
                      <Star
                        className={`h-10 w-10 ${
                          n <= stars ? "fill-yellow-400 text-yellow-400" : "fill-gray-200 text-gray-300"
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm text-gray-500">
                  {stars === 0
                    ? "Tap a star — 1 to 5"
                    : stars <= 2
                      ? "Sorry! We'll do better next time."
                      : stars === 3
                        ? "It was okay — Dhanyavaad!"
                        : stars === 4
                          ? "Very good — Dhanyavaad!"
                          : "Amazing! Dhanyavaad!"}
                </p>
                <input
                  type="text"
                  value={fbName}
                  onChange={(e) => setFbName(e.target.value)}
                  placeholder="Your name — e.g. Ahmed"
                  className="mt-4 w-full rounded-2xl border-2 border-gray-200 p-3 outline-none focus:border-amber-800"
                />
                <textarea
                  value={fbComment}
                  onChange={(e) => setFbComment(e.target.value)}
                  placeholder="Want to say something? — e.g. the chai was so tasty..."
                  rows={3}
                  className="mt-3 w-full rounded-2xl border-2 border-gray-200 p-3 text-left outline-none focus:border-amber-800"
                />
                <button
                  onClick={handleFeedbackSubmit}
                  disabled={stars === 0}
                  className={`mt-4 w-full rounded-full px-6 py-3 font-bold text-white ${
                    stars === 0 ? "cursor-not-allowed bg-gray-300" : "bg-amber-800 hover:bg-amber-900"
                  }`}
                >
                  Submit Feedback
                </button>
                {stars === 0 && (
                  <p className="mt-2 text-sm text-gray-500">Choose a star first, then tap Submit.</p>
                )}
              </>
            )}
          </div>
          )}

          {/* Back to Home — payment ke baad */}
          <Link
            href="/"
            className="mx-auto mt-6 flex w-fit items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-10 py-3 font-bold text-amber-800 hover:bg-amber-50"
          >
            <Home className="h-5 w-5" /> Back to Home
          </Link>

        </main>
      </div>
    );
  }

  // ============ SUCCESS STATE — Payment Done ke baad ============
  if (paymentDone) {
    return (
      <div className="min-h-screen bg-white text-gray-900">
        <header className="sticky top-0 z-50 bg-white shadow-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-amber-800">
              <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-10 w-10 rounded-full object-cover" /> Abusum
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-2xl px-4 py-8 text-center">
          <span className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
            <CheckCircle2 className="h-12 w-12 text-green-600" />
          </span>
          <h1 className="mt-6 text-3xl font-extrabold text-green-700">Payment Done!</h1>
          <p className="mt-3 text-lg text-gray-600">
            Order #25 ·{" "}
            {isDineIn
              ? `Table ${table}`
              : mode === "takeaway"
                ? "Takeaway"
                : "Delivery"}{" "}
            · {methodLabel} · ₹ {total}
          </p>

          {/* Logo — Dhanyavaad card ke upar */}
          <img
            src="/abusum-logo-mark.jpg"
            alt="Abusum Chai & Coffee"
            className="mx-auto mt-6 h-20 w-20 rounded-full object-cover ring-2 ring-[#c9a227]"
          />
          {/* Shukriya card — payment ke baad */}
          <div className="mt-4 rounded-2xl bg-[#1c1410] p-6 text-center text-white shadow-md">
            <Coffee className="mx-auto h-10 w-10 text-[#c9a227]" />
            <p className="mt-3 text-2xl font-extrabold">Dhanyavaad!</p>
            <p className="mt-2 text-amber-100">
              Aapka payment mil gaya. Umeed hai hamari chai / coffee aapko pasand aayegi — phir zaroor aaiyega!
            </p>
          </div>

          {/* Bara instruction box — screenshot kisko dikhana hai, mode ke hisab se */}
          <div className="mt-6 rounded-2xl border-2 border-amber-400 bg-amber-50 p-6">
            <p className="text-xl font-extrabold text-amber-900">{screenshotWho}</p>
            <p className="mt-2 text-amber-900">
              {mode === "delivery"
                ? "Show the screenshot when the rider arrives — your order confirms once verified."
                : mode === "takeaway"
                  ? "Also show Order #25 at the counter — it verifies there, then your order goes to the kitchen. No confirmation without the screenshot."
                  : "Show your screenshot at the counter — payment completes once verified."}
            </p>
          </div>

          {/* ============ FEEDBACK FORM — SIRF DINE-IN (order mil gaya, is liye abhi feedback theek hai) ============ */}
          {/* Takeaway / Delivery me order abhi mila hi nahi — wahan feedback tracking page par order milne ke baad aayegi. */}
          {isDineIn && (
          <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-md">
            <h2 className="text-xl font-bold">Your feedback — how was the chai / coffee?</h2>
            {feedbackSubmitted ? (
              <p className="mt-4 rounded-xl bg-green-100 p-4 font-bold text-green-700">
                Dhanyavaad! Your review is now on the website.
              </p>
            ) : (
              <>
                <div className="mt-4 flex justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} onClick={() => setStars(n)} aria-label={`${n} star`} className="p-1">
                      <Star
                        className={`h-10 w-10 ${
                          n <= stars ? "fill-yellow-400 text-yellow-400" : "fill-gray-200 text-gray-300"
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm text-gray-500">
                  {stars === 0
                    ? "Tap a star — 1 to 5"
                    : stars <= 2
                      ? "Sorry! We'll do better next time."
                      : stars === 3
                        ? "It was okay — Dhanyavaad!"
                        : stars === 4
                          ? "Very good — Dhanyavaad!"
                          : "Amazing! Dhanyavaad!"}
                </p>
                <input
                  type="text"
                  value={fbName}
                  onChange={(e) => setFbName(e.target.value)}
                  placeholder="Your name — e.g. Ahmed"
                  className="mt-4 w-full rounded-2xl border-2 border-gray-200 p-3 outline-none focus:border-amber-800"
                />
                <textarea
                  value={fbComment}
                  onChange={(e) => setFbComment(e.target.value)}
                  placeholder="Want to say something? — e.g. the chai was so tasty..."
                  rows={3}
                  className="mt-3 w-full rounded-2xl border-2 border-gray-200 p-3 text-left outline-none focus:border-amber-800"
                />
                <button
                  onClick={handleFeedbackSubmit}
                  disabled={stars === 0}
                  className={`mt-4 w-full rounded-full px-6 py-3 font-bold text-white ${
                    stars === 0 ? "cursor-not-allowed bg-gray-300" : "bg-amber-800 hover:bg-amber-900"
                  }`}
                >
                  Submit Feedback
                </button>
                {stars === 0 && (
                  <p className="mt-2 text-sm text-gray-500">Choose a star first, then tap Submit.</p>
                )}
              </>
            )}
          </div>
          )}

          {/* Back to Home — payment ke baad */}
          <Link
            href="/"
            className="mx-auto mt-6 flex w-fit items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-10 py-3 font-bold text-amber-800 hover:bg-amber-50"
          >
            <Home className="h-5 w-5" /> Back to Home
          </Link>

        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* ============ NAVBAR ============ */}
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-amber-800">
            <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-10 w-10 rounded-full object-cover" /> Abusum
          </Link>
          <Link href={cartHref} className="flex items-center gap-1 font-semibold hover:text-amber-800">
            <ArrowLeft className="h-5 w-5" /> Back to Order
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <Receipt className="h-8 w-8 text-amber-800" /> Payment
        </h1>
        <p className="mt-1 text-gray-600">
          {isDineIn
            ? `Table ${table} · Order #25 — order is served, now pay the bill.`
            : mode === "takeaway"
              ? "Takeaway · Order #25 — pay first, then pick up from the counter."
              : "Delivery · Order #25 — pay first, then the rider brings it home."}
        </p>

        {/* ============ MANUAL PAYMENT NOTE ============ */}
        <div className="mt-6 flex gap-3 rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
          <Info className="h-5 w-5 shrink-0 text-amber-600" />
          <p>
            <span className="font-bold">Online payment is manual</span> — scan the QR or send
            to the number, then <span className="font-bold">{screenshotWho.toLowerCase()}</span> — it verifies there. No upload needed
            on the website. Automatic payment will come later via a gateway.
          </p>
        </div>

        {/* ============ ORDER SUMMARY ============ */}
        <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
          <h2 className="text-xl font-bold">Order Summary</h2>
          <ul className="mt-4 space-y-4">
            {orderItems.map((it, i) => (
              <li key={i} className="flex items-center gap-4">
                <img src={it.img} alt={it.name} className="h-16 w-16 rounded-xl object-cover" />
                <div className="flex-1">
                  <p className="font-bold">{it.name}</p>
                  <p className="text-sm text-gray-500">₹ {it.price} × {it.qty}</p>
                </div>
                <p className="font-bold">₹ {it.price * it.qty}</p>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-2 border-t pt-4">
            <p className="flex justify-between"><span className="text-gray-600">Subtotal</span><span className="font-semibold">₹ {subtotal}</span></p>
            {gameReward > 0 && (
              <p className="flex justify-between font-bold text-green-600"><span>Game reward ({gameReward}%)</span><span>-₹ {gameDiscount}</span></p>
            )}
            {mode === "delivery" && (
              <p className="flex justify-between">
                <span className="text-gray-600">Delivery fee</span>
                <span className="font-semibold text-amber-800">{deliveryFee === 0 ? "FREE" : `₹ ${deliveryFee}`}</span>
              </p>
            )}
            <p className="flex justify-between"><span className="text-gray-600">Service charges</span><span className="font-semibold text-green-600">Free</span></p>
            <p className="flex justify-between"><span className="text-gray-600">Tip</span><span className="font-semibold">{tip > 0 ? `₹ ${tip}` : "—"}</span></p>
            <p className="flex justify-between border-t pt-3 text-lg font-bold">
              <span>Total</span>
              <span className="text-amber-800">₹ {total}</span>
            </p>
          </div>
        </div>

        {/* ============ PAYMENT METHODS ============ */}
        <h2 className="mt-8 text-xl font-bold">Payment Method Chuno</h2>
        <div className="mt-4 space-y-2">
          {METHODS.map((m) => {
            const Icon = m.icon;
            const selected = method === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setMethod(m.id)}
                className={`flex w-full items-center gap-3 rounded-2xl border-2 p-4 text-left ${
                  selected ? "border-amber-800 bg-amber-50" : "border-gray-200 hover:border-amber-300"
                }`}
              >
                <span className={`flex h-12 w-12 items-center justify-center rounded-full ${selected ? "bg-amber-800 text-white" : "bg-gray-100 text-gray-600"}`}>
                  <Icon className="h-6 w-6" />
                </span>
                <span className="flex-1">
                  <span className="block font-bold">{m.label}</span>
                  <span className="block text-sm text-gray-500">{m.desc}</span>
                </span>
                {selected && (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-amber-800 text-white">
                    <Check className="h-4 w-4" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

                {/* ============ UPI DETAILS — QR CODE + UPI ID + STEPS ============ */}
        {method === "upi" && (
          <div className="mt-4 rounded-2xl bg-white p-6 shadow-md">
            <h3 className="text-lg font-bold">Pay with UPI</h3>

            {/* QR code + UPI ID — dono sath dikhte hain */}
            <div className="mt-4 rounded-2xl border-2 border-amber-200 bg-amber-50 p-5 text-center">
              <p className="flex items-center justify-center gap-2 font-bold text-amber-900">
                <QrCode className="h-5 w-5" /> Scan with Google Pay / PhonePe / Paytm
              </p>
              <div className="mx-auto mt-4 w-fit rounded-2xl bg-white p-3 shadow-sm">
                <QRCodeSVG value={UPI_QR_VALUE} size={180} />
              </div>
              <p className="mt-3 text-sm font-semibold">Abusum Chai & Coffee · ₹ {total}</p>
              <p className="mt-2 text-xl font-extrabold tracking-wide text-gray-900">{UPI_ID}</p>
              <button
                onClick={() => copyText(UPI_ID, "upi")}
                className="mt-3 inline-flex items-center gap-1 rounded-full bg-amber-800 px-4 py-3 text-sm font-bold text-white hover:bg-amber-900"
              >
                <Copy className="h-4 w-4" /> {copied === "upi" ? "Copied!" : "Copy UPI ID"}
              </button>
              <p className="mt-3 text-xs text-gray-500">
                A real merchant QR comes free from your UPI app (Google Pay / PhonePe / Paytm) —
                this demo shows a QR with the UPI ID.
              </p>
            </div>

            <ol className="mt-4 list-decimal space-y-1 pl-5 text-gray-600">
              <li>Open your <span className="font-bold text-gray-900">UPI app (Google Pay / PhonePe / Paytm)</span>.</li>
              <li>Tap <span className="font-bold text-gray-900">Scan QR</span>.</li>
              <li>Scan the <span className="font-bold text-gray-900">QR above</span>.</li>
              <li>Enter the amount — <span className="font-bold text-gray-900">₹ {total}</span>.</li>
              <li>Pay with your <span className="font-bold text-gray-900">UPI PIN</span>.</li>
            </ol>

            {/* Counter reminder — payment page par pehli jagah */}
            <div className="mt-4 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4 text-center">
              <p className="font-extrabold text-amber-900">{screenshotWho}</p>
              <p className="mt-1 text-sm text-amber-900">
                It verifies there, then your order goes to the kitchen.
              </p>
            </div>
          </div>
        )}

{/* ============ CASH / CARD INFO ============ */}
        {method === "cash" && (
          <div className="mt-4 flex gap-3 rounded-2xl bg-green-50 p-4 text-sm text-green-900">
            <Check className="h-5 w-5 shrink-0 text-green-600" />
            <p>
              {isDineIn
                ? `Nothing to do — staff will collect cash at the table when your order arrives. Keep ₹ ${total} ready.`
                : mode === "takeaway"
                  ? `Nothing to do — show Order #25 at the counter and pay cash. Keep ₹ ${total} ready.`
                  : `Nothing to do — pay cash when the rider arrives. Keep ₹ ${total} ready.`}
            </p>
          </div>
        )}
        {method === "card" && (
          <div className="mt-4 flex gap-3 rounded-2xl bg-blue-50 p-4 text-sm text-blue-900">
            <Check className="h-5 w-5 shrink-0 text-blue-600" />
            <p>
              {isDineIn
                ? `Staff will bring the card machine when your order arrives — pay ₹ ${total} by card then.`
                : mode === "takeaway"
                  ? `Pay ₹ ${total} by card machine at the counter when you pick up.`
                  : `The rider brings the card machine — pay ₹ ${total} by card at home.`}
            </p>
          </div>
        )}

        {/* ============ TIP (OPTIONAL) — payment ke waqt (sab modes me) ============ */}
        <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
          <h2 className="flex items-center gap-2 text-xl font-bold">
            <HeartHandshake className="h-6 w-6 text-amber-800" /> Tip (optional)
          </h2>
          <p className="mt-1 text-sm text-gray-500">Staff ke liye shukriya — dena ya na dena, aap ki marzi.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {TIP_OPTIONS.map((t) => (
              <button
                key={t}
                onClick={() => { setTip(t); setShowCustom(false); setCustomTip(""); }}
                className={`rounded-full px-4 py-3 font-bold ${tip === t && !showCustom ? "bg-amber-800 text-white" : "bg-gray-100 hover:bg-amber-100"}`}
              >
                ₹ {t}
              </button>
            ))}
            <button
              onClick={() => setShowCustom(true)}
              className={`rounded-full px-4 py-3 font-bold ${showCustom ? "bg-amber-800 text-white" : "bg-gray-100 hover:bg-amber-100"}`}
            >
              Custom
            </button>
          </div>
          {showCustom && (
            <input
              type="number"
              min={0}
              value={customTip}
              onChange={(e) => { setCustomTip(e.target.value); setTip(Number(e.target.value) || 0); }}
              placeholder="Enter your own tip — e.g. 75"
              className="mt-3 w-full rounded-2xl border-2 border-gray-200 p-3 outline-none focus:border-amber-800"
            />
          )}
        </div>

        {/* ============ SPLIT BILL — SIRF DINE-IN ============ */}
        {isDineIn && (
          <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
            <h2 className="flex items-center gap-2 text-xl font-bold">
              <Users className="h-6 w-6 text-amber-800" /> Split Bill
            </h2>
            <p className="mt-1 text-sm text-gray-500">How many people are splitting the bill?</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SPLIT_OPTIONS.map((n) => (
                <button
                  key={n}
                  onClick={() => setSplit(n)}
                  className={`rounded-full px-3 py-3 font-bold ${
                    split === n ? "bg-amber-800 text-white" : "bg-gray-100 hover:bg-amber-100"
                  }`}
                >
                  {n} {n === 1 ? "person" : "people"}
                </button>
              ))}
            </div>
            {split > 1 && (
              <p className="mt-3 rounded-xl bg-amber-50 p-3 text-center font-bold text-amber-900">
                Each person's share: ₹ {perPerson} ({split} × ₹ {perPerson} = ₹ {total})
              </p>
            )}
          </div>
        )}

        {/* ============ PAYMENT DONE / CONFIRM ============ */}
        <button
          onClick={handlePaymentDone}
          className="mx-auto mt-8 flex w-fit items-center justify-center gap-2 rounded-full bg-amber-800 px-10 py-4 text-lg font-bold text-white hover:bg-amber-900"
        >
          <Check className="h-6 w-6" /> {isOnline ? `Payment Done · ₹ ${total}` : `Confirm Order · ₹ ${total}`}
        </button>
        <p className="mt-3 text-center text-sm text-gray-500">
          {isOnline
            ? isDineIn
              ? "After tapping Payment Done, show your payment screenshot at the counter — payment completes once verified."
              : `After tapping Payment Done, ${screenshotWho.toLowerCase()} — your order goes to the kitchen once verified.`
            : isDineIn
              ? "Confirm and payment completes — then live tracking shows."
              : "Confirm and your order goes to the kitchen — then live tracking shows."}
        </p>
      </main>
    </div>
  );
}

// useSearchParams ke liye Suspense zaroori hai (Next.js ka rule)
export default function PaymentPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-lg font-bold text-amber-800">
          Payment load ho raha hai...
        </div>
      }
    >
      <PaymentContent />
    </Suspense>
  );
}
