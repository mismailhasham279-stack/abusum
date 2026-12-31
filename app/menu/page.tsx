"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Coffee,
  ShoppingCart,
  Plus,
  Minus,
  Clock,
  Search,
  MapPin,
  QrCode,
  ShoppingBag,
  Bike,
  Flame,
} from "lucide-react";

// ---- Wahi 8 sample menu items jo homepage par hain ----
// prepTime = kitne minute me tayyar hoga
// soldOut = aaj khatam ho gaya hai
// spicy = is item par Cheeni / Strength (Kam / Normal / Zyada) poochni hai ya nahi —
// Green Tea, Cold Coffee, Iced Tea aur snacks par ye nahi poochte, is liye un par nahi dikhti
// Photos: 22 items ki photos ab ONLINE hain (temporary — client ki asli
// photos aane par in URLs ko public/ wali files se badal dena).
const MENU = [
  { id: 1, name: "Masala Chai", desc: "Ginger, cardamom, masala", price: 40, category: "Chai", prepTime: 5, soldOut: false, spicy: true, img: "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg", tag: "Best Seller" },
  { id: 2, name: "Cutting Chai", desc: "Mumbai style, small glass, strong", price: 20, category: "Chai", prepTime: 3, soldOut: false, spicy: true, img: "https://b.zmtcdn.com/data/dish_photos/abb/d863b3d6e411d0b152f52dcc3f01cabb.jpg", tag: "Popular" },
  { id: 3, name: "Doodh Patti", desc: "Milk, tea leaves, cardamom", price: 50, category: "Chai", prepTime: 5, soldOut: false, spicy: true, img: "https://deliciouscurryhouse.us/wp-content/uploads/2025/02/India-Tea-or-Masala-Chai.webp", tag: "" },
  { id: 4, name: "Adrak Chai", desc: "With ginger, served hot", price: 45, category: "Chai", prepTime: 5, soldOut: false, spicy: true, img: "https://ikneadtoeat.com/wp-content/uploads/2019/01/Masala-Chai-Recipe-1.jpg", tag: "" },
  { id: 5, name: "Elaichi Chai", desc: "Cardamom, milk", price: 50, category: "Chai", prepTime: 5, soldOut: false, spicy: true, img: "https://b.zmtcdn.com/data/dish_photos/c72/13cda56c653a5865ec6c8a97345afc72.jpeg", tag: "" },
  { id: 6, name: "Kashmiri Chai", desc: "Pink tea, almonds, pistachio", price: 120, category: "Chai", prepTime: 10, soldOut: false, spicy: true, img: "https://tasticon.com/wp-content/uploads/2025/07/Kashmiri_Pink_Chai_Noon_Tea_1-819x1024.webp", tag: "" },
  { id: 7, name: "Kulhad Chai", desc: "In a clay kulhad, desi style", price: 40, category: "Chai", prepTime: 5, soldOut: false, spicy: true, img: "https://b.zmtcdn.com/data/dish_photos/0a2/c3e6b7db3fa374262a8410d035e2f0a2.jpeg", tag: "" },
  { id: 8, name: "Green Tea", desc: "Green tea, honey", price: 60, category: "Chai", prepTime: 3, soldOut: false, spicy: false, img: "https://awhimsyplate.com/wp-content/uploads/2025/11/C5P5featureimage_compressed.webp", tag: "" },
  { id: 9, name: "Filter Coffee", desc: "South Indian, davara-tumbler", price: 50, category: "Coffee", prepTime: 5, soldOut: false, spicy: true, img: "https://images.slurrp.com/webstories/wp-content/uploads/2022/10/11122152/cropped-shutterstock_2180281265-1.jpg", tag: "South Special" },
  { id: 10, name: "Espresso", desc: "Strong coffee shot", price: 90, category: "Coffee", prepTime: 3, soldOut: false, spicy: true, img: "https://zefiro-caffe.com/images/coffee/espresso.jpg", tag: "" },
  { id: 11, name: "Americano", desc: "Espresso + hot water", price: 110, category: "Coffee", prepTime: 3, soldOut: false, spicy: true, img: "https://d1w7312wesee68.cloudfront.net/57f9RbSEqSfa6DJ4xSWVnp4M5FGCjJyUhR7BiQFm6t8/resize:fit:720:720/plain/s3://toasttab/menu_service/restaurants/3857f75e-f527-43c5-a112-2ca982f22073/MenuItem/f41e258a-bb83-4ae6-ae02-d4f74d321581.png", tag: "" },
  { id: 12, name: "Cappuccino", desc: "Espresso, milk froth", price: 130, category: "Coffee", prepTime: 5, soldOut: false, spicy: true, img: "https://b.zmtcdn.com/data/dish_photos/da7/260ff3eb5c5ccff29f48d8936148cda7.jpeg", tag: "Popular" },
  { id: 13, name: "Latte", desc: "Smooth coffee, extra milk", price: 150, category: "Coffee", prepTime: 5, soldOut: false, spicy: true, img: "https://10labottegadelcaffe.it/wp-content/uploads/2023/06/capuccino.jpg", tag: "" },
  { id: 14, name: "Mocha", desc: "Coffee + chocolate", price: 160, category: "Coffee", prepTime: 5, soldOut: false, spicy: true, img: "https://azulnube.web.app/images/products/cappuccino.jpg", tag: "" },
  { id: 15, name: "Cold Brew", desc: "Cold, slow brewed", price: 170, category: "Coffee", prepTime: 2, soldOut: false, spicy: false, img: "https://framerusercontent.com/images/GQKNRA17lkOOZIG3jBdId1K7Y.jpg?width=1080&height=1440", tag: "" },
  { id: 16, name: "Cold Coffee", desc: "Cold, ice, coffee", price: 140, category: "Cold", prepTime: 5, soldOut: false, spicy: false, img: "https://b.zmtcdn.com/data/dish_photos/ea2/ae84da03033e92a22fe88382c137dea2.jpeg", tag: "" },
  { id: 17, name: "Iced Latte", desc: "Cold milk, espresso, ice", price: 160, category: "Cold", prepTime: 5, soldOut: false, spicy: false, img: "https://i.pinimg.com/originals/52/ff/42/52ff42ec9549f5725cf0d02f8f40753b.jpg", tag: "" },
  { id: 18, name: "Iced Tea", desc: "Lemon, ice, tea", price: 90, category: "Cold", prepTime: 3, soldOut: false, spicy: false, img: "https://i.pinimg.com/originals/4f/69/c4/4f69c40a7eb59760e73bb5539f1e4449.webp", tag: "" },
  { id: 19, name: "Bun Maska", desc: "Mumbai bun, butter", price: 40, category: "Snacks", prepTime: 2, soldOut: false, spicy: false, img: "https://curlytales.com/wp-content/uploads/2023/09/bun-muska.jpg", tag: "Mumbai Special" },
  { id: 20, name: "Samosa", desc: "Potato samosa, chutney", price: 25, category: "Snacks", prepTime: 3, soldOut: false, spicy: false, img: "https://www.spiceupthecurry.com/wp-content/uploads/2016/10/Samosa-recipe-1-1-720x1080.jpg", tag: "" },
  { id: 21, name: "Cookies", desc: "Butter cookies, 2 pcs", price: 60, category: "Snacks", prepTime: 2, soldOut: false, spicy: false, img: "https://i.pinimg.com/originals/41/83/43/418343979bd5b7692e60b45ff5f9c55d.png", tag: "" },
  { id: 22, name: "Cake Slice", desc: "Chocolate cake, 1 slice", price: 100, category: "Snacks", prepTime: 2, soldOut: false, spicy: false, img: "https://foodfornet.com/wp-content/uploads/A-slice-of-chocolate-cake-on-a-small-black-plate-800x534.jpg", tag: "" },
];

const CATEGORIES = ["All", "Chai", "Coffee", "Cold", "Snacks"];

// ---- Order mode: Dine-in (table) / Takeaway / Delivery (ghar se) ----
// Table QR se aaya hai to sirf Dine-in — Takeaway/Delivery ka option nahi
// Ghar se khula hai to sirf Takeaway / Delivery — Dine-in nahi (table chahiye)
const MODES = [
  { id: "dine-in", label: "Dine-in", icon: MapPin },
  { id: "takeaway", label: "Takeaway", icon: ShoppingBag },
  { id: "delivery", label: "Delivery", icon: Bike },
];

// ---- Har mode ki apni maloomat (SAMPLE — asli fee/time chai shop se confirm kar ke badal lena) ----
// Dine-in: table par order, peene ke baad Pay Bill
// Takeaway: khud counter se le jao — packing free
// Delivery: ghar par — fee + time neeche
const DELIVERY_FEE = 40;
const FREE_DELIVERY_MIN = 499;
const DELIVERY_TIME = "20–30 min";
const TAKEAWAY_TIME = "10–15 min";

// ---- Cheeni / Strength: Kam / Normal / Zyada (Normal default) ----
const SPICE_LEVELS = ["Less", "Normal", "Extra"];

function MenuContent() {
  // QR code se aaya table number — jaise /menu?table=5
  // ?table= hai to customer table par baitha hai → DINE-IN ONLY
  // ?table= nahi hai to ghar se order hai → sirf Takeaway / Delivery
  const searchParams = useSearchParams();
  const tableParam = searchParams.get("table");
  const isTableOrder = tableParam !== null;
  const table = tableParam || "5";

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [cart, setCart] = useState<Record<number, number>>({});

  // ---- Order mode ----
  // Table QR se aaya hai to mode hamesha "dine-in" (locked, badal nahi sakta)
  // Ghar se khula hai to default "takeaway" (?mode=delivery se Delivery pehle se chuna ja sakta hai)
  const modeParam = searchParams.get("mode");
  const initialMode = isTableOrder
    ? "dine-in"
    : modeParam === "delivery"
      ? "delivery"
      : "takeaway";
  const [mode, setMode] = useState(initialMode);
  // ---- Spice level — har item ki apni pasand, Add karte waqt save hoti hai ----
  const [spice, setSpice] = useState<Record<number, string>>({});

  // Cheeni ki pasand localStorage me bhi save karo — cart page order ke waqt
  // kitchen ko batayega (menu aur cart alag pages hain, is liye yahan se likhna parta hai).
  const pickSpice = (id: number, level: string) => {
    setSpice((prev) => ({ ...prev, [id]: level }));
    try {
      const raw = localStorage.getItem("abusum_sugar");
      const map = raw ? JSON.parse(raw) : {};
      const next = { ...(map && typeof map === "object" ? map : {}), [id]: level };
      localStorage.setItem("abusum_sugar", JSON.stringify(next));
    } catch {
      // localStorage na chale to bhi menu chalta rahe
    }
  };
  // Wapas aao to pehle chuni hui cheeni wapas dikhao
  useEffect(() => {
    try {
      const raw = localStorage.getItem("abusum_sugar");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") setSpice(parsed);
    } catch {
      // ignore
    }
  }, []);

  // ---- Cart localStorage se parho — khaali ho to cart bhi khaali karo ----
  const restoreCartFromStorage = () => {
    try {
      const raw = localStorage.getItem("abusum_cart");
      if (!raw) {
        setCart({});
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setCart({});
        return;
      }
      const restored: Record<number, number> = {};
      parsed.forEach((s: any) => {
        const m = MENU.find((x) => x.name === s.name);
        if (m) restored[m.id] = Number(s.qty) || 1;
      });
      setCart(restored);
    } catch {
      // kuch ghalat ho to cart khaali hi rehne do
      setCart({});
    }
  };

  // ---- Pehle se save hua cart wapas lao — cart page se wapas aao to items na khoyein ----
  const firstSave = useRef(true);
  useEffect(() => {
    restoreCartFromStorage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Wapas aao (Back button / tab) to cart phir se parho + category "All" karo ----
  // (Back dabane par Next.js purana page wapas lata hai — cart tab bhi purana dikhta hai)
  useEffect(() => {
    const onPop = () => {
      restoreCartFromStorage();
      setCategory("All");
    };
    const onFocus = () => restoreCartFromStorage();
    const onVis = () => {
      if (!document.hidden) restoreCartFromStorage();
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVis);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- Cart badle to localStorage "abusum_cart" me save karo — cart aur payment page use karenge ----
  useEffect(() => {
    // Pehli dafa save mat karo — pehle load effect ko purana cart lane do
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    try {
      const saved = Object.entries(cart).map(([id, qty]) => {
        const m = MENU.find((x) => x.id === Number(id))!;
        return { name: m.name, qty, price: m.price, img: m.img };
      });
      localStorage.setItem("abusum_cart", JSON.stringify(saved));
    } catch {
      // localStorage na chale to bhi menu chalta rahe
    }
  }, [cart]);

  const filtered = MENU.filter(
    (m) =>
      (category === "All" || m.category === category) &&
      m.name.toLowerCase().includes(search.toLowerCase())
  );

  const addToCart = (id: number) =>
    setCart((prev) => ({ ...prev, [id]: (prev[id] || 0) + 1 }));

  const changeQty = (id: number, delta: number) =>
    setCart((prev) => {
      const next = { ...prev, [id]: (prev[id] || 0) + delta };
      if (next[id] <= 0) delete next[id];
      return next;
    });

  const itemCount = Object.values(cart).reduce((s, q) => s + q, 0);
  const total = Object.entries(cart).reduce(
    (sum, [id, qty]) => sum + (MENU.find((m) => m.id === Number(id))?.price || 0) * qty,
    0
  );

  // ---- Har mode ki apni line — menu ka subtitle mode ke hisaab se badalta hai ----
  const modeSubtitle =
    mode === "dine-in"
      ? "Choose chai or coffee, tap Add — your order goes straight to the kitchen."
      : mode === "takeaway"
        ? "Choose chai or coffee — pick up from the counter once ready."
        : "Your order arrives at home — add your address in the cart.";

  // ---- Har item ki tayyari ka time — mode ke hisaab se alag likha hota hai ----
  // Dine-in: sirf banne ka time · Takeaway: pickup ke liye tayyar · Delivery: banne ka time + delivery ka time
  const prepLabel = (prepTime: number) =>
    mode === "delivery"
      ? `Ready in ${prepTime} min + 30 min delivery`
      : mode === "takeaway"
        ? `Ready for pickup in ${prepTime} min`
        : `Ready in ${prepTime} min`;

  return (
    <div className="min-h-screen bg-white pb-28 text-gray-900">
      {/* ============ TABLE BANNER — QR se aaya table ============ */}
      <div className="bg-amber-800 px-4 py-4 text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/20">
              {mode === "dine-in" ? (
                <MapPin className="h-6 w-6" />
              ) : mode === "takeaway" ? (
                <ShoppingBag className="h-6 w-6" />
              ) : (
                <Bike className="h-6 w-6" />
              )}
            </span>
            <div>
              {mode === "dine-in" ? (
                <>
                  <p className="text-2xl font-extrabold">Table {table}</p>
                  <p className="text-sm text-amber-100">Abusum Chai & Coffee · Scan and order</p>
                </>
              ) : mode === "takeaway" ? (
                <>
                  <p className="text-2xl font-extrabold">Takeaway</p>
                  <p className="text-sm text-amber-100">Pick up yourself — from the counter</p>
                </>
              ) : (
                <>
                  <p className="text-2xl font-extrabold">Delivery</p>
                  <p className="text-sm text-amber-100">At home — delivered to your address</p>
                </>
              )}
            </div>
          </div>
          {mode === "dine-in" && (
            <span className="hidden items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-sm font-semibold sm:flex">
              <QrCode className="h-4 w-4" /> QR Order
            </span>
          )}
        </div>
      </div>

      {/* ============ HEADER ============ */}
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-amber-800">
            <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-10 w-10 rounded-full object-cover" /> Abusum
          </Link>
          <p className="font-semibold text-gray-600">
            {mode === "dine-in" ? `Table ${table}` : mode === "takeaway" ? "Takeaway" : "Delivery"}
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {/* ============ ORDER MODE TOGGLE ============ */}
        {/* Table QR se aaya hai to toggle bilkul nahi dikhta — sirf Dine-in */}
        {/* Ghar se khula hai to sirf Takeaway / Delivery — Dine-in ka option nahi */}
        {!isTableOrder && (
          <div className="flex gap-2 rounded-2xl bg-gray-100 p-2">
            {MODES.filter((m) => m.id !== "dine-in").map((m) => {
            const Icon = m.icon;
            return (
              <button
                key={m.id}
                onClick={() => setMode(m.id)}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-3 font-bold ${
                  mode === m.id ? "bg-amber-800 text-white shadow" : "text-gray-600 hover:bg-amber-100"
                }`}
              >
                <Icon className="h-5 w-5" /> {m.label}
              </button>
            );
            })}
          </div>
        )}

        {/* ============ MODE INFO STRIP — har mode ki apni maloomat ============ */}
        {/* Dine-in: order kitchen ko, payment khane ke baad · Takeaway: pickup time + counter · Delivery: time + fee + FREE limit */}
        <div className="mt-4 rounded-2xl bg-amber-50 p-4 text-center text-sm font-semibold text-amber-900">
          {mode === "dine-in" ? (
            <>Order goes straight to the kitchen · pay from Pay Bill after your chai / coffee</>
          ) : mode === "takeaway" ? (
            <>Pickup: ready in {TAKEAWAY_TIME} · Collect from the counter · Packing free</>
          ) : (
            <>Delivery: {DELIVERY_TIME} · Fee ₹ {DELIVERY_FEE} · FREE above ₹ {FREE_DELIVERY_MIN}</>
          )}
        </div>

        <h1 className="mt-6 text-3xl font-bold">Menu</h1>
        <p className="mt-1 text-gray-600">{modeSubtitle}</p>

        {/* ============ SEARCH BOX ============ */}
        <div className="relative mt-6">
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search — e.g. Masala Chai, Filter Coffee..."
            className="w-full rounded-full border-2 border-gray-200 py-3 pl-12 pr-4 font-medium outline-none focus:border-amber-800"
          />
        </div>

        {/* ============ CATEGORY FILTER ============ */}
        <div className="mt-5 flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`rounded-full px-5 py-3 font-semibold sm:py-2 ${category === c ? "bg-amber-800 text-white" : "bg-gray-100 hover:bg-amber-100"}`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* ============ NO RESULT ============ */}
        {filtered.length === 0 && (
          <div className="mt-10 rounded-3xl bg-amber-50 p-10 text-center">
            <p className="text-xl font-bold">Nothing found</p>
            <p className="mt-2 text-gray-600">Change the search or category and look again.</p>
          </div>
        )}

        {/* ============ MENU GRID ============ */}
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((item) => {
            const qty = cart[item.id] || 0;
            const chosenSpice = spice[item.id] || "Normal";
            return (
              <div
                key={item.id}
                className={`overflow-hidden rounded-2xl bg-white shadow-md ${item.soldOut ? "opacity-70" : ""}`}
              >
                <div className="relative">
                  <img
                    src={item.img}
                    alt={item.name}
                    className={`h-44 w-full object-cover ${item.soldOut ? "grayscale" : ""}`}
                  />
                  {item.soldOut ? (
                    <span className="absolute left-3 top-3 rounded-full bg-gray-800 px-3 py-1 text-xs font-bold text-white">
                      Sold Out
                    </span>
                  ) : (
                    item.tag && (
                      <span className="absolute left-3 top-3 rounded-full bg-amber-800 px-3 py-1 text-xs font-bold text-white">
                        {item.tag}
                      </span>
                    )
                  )}
                </div>
                <div className="p-4">
                  <h3 className="text-lg font-bold">{item.name}</h3>
                  <p className="mt-1 text-sm text-gray-500">{item.desc}</p>
                  {/* Prep time — har item par, mode ke hisaab se alag likha hota hai */}
                  <p className="mt-2 flex items-center gap-1 text-sm font-semibold text-gray-600">
                    <Clock className="h-4 w-4 text-amber-800" /> {prepLabel(item.prepTime)}
                  </p>
                  {/* ============ CHEENI / STRENGTH — Kam / Normal / Zyada ============ */}
                  {/* Sirf un items par jin par Cheeni/Strength poochni hai — Cold Coffee / Cake Slice par nahi */}
                  {!item.soldOut && item.spicy && (
                    <div className="mt-3">
                      <p className="flex items-center gap-1 text-sm font-semibold text-gray-600">
                        <Flame className="h-4 w-4 text-amber-800" /> Sugar:
                      </p>
                      <div className="mt-2 flex gap-2">
                        {SPICE_LEVELS.map((level) => (
                          <button
                            key={level}
                            onClick={() => pickSpice(item.id, level)}
                            className={`flex-1 rounded-full px-2 py-3 text-sm font-bold sm:py-1.5 ${
                              chosenSpice === level
                                ? "bg-amber-800 text-white"
                                : "bg-gray-100 hover:bg-amber-100"
                            }`}
                          >
                            {level}
                          </button>
                        ))}
                      </div>
                      {qty > 0 && (
                        <p className="mt-2 text-xs font-semibold text-amber-800">
                          In cart: {item.name} · Sugar {chosenSpice}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="mt-4 flex items-center justify-between">
                    <span className="text-lg font-bold text-amber-800">₹ {item.price}</span>
                    {item.soldOut ? (
                      <button
                        disabled
                        className="cursor-not-allowed rounded-full bg-gray-300 px-4 py-2 text-sm font-semibold text-gray-600"
                      >
                        Sold Out
                      </button>
                    ) : qty === 0 ? (
                      <button
                        onClick={() => addToCart(item.id)}
                        className="flex items-center gap-1 rounded-full bg-amber-800 px-4 py-3 text-sm font-semibold text-white hover:bg-amber-900 sm:py-2"
                      >
                        <Plus className="h-4 w-4" /> Add
                      </button>
                    ) : (
                      <div className="flex items-center gap-3 rounded-full bg-amber-100 px-2 py-1">
                        <button
                          onClick={() => changeQty(item.id, -1)}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-white font-bold shadow-sm hover:bg-amber-200 sm:h-8 sm:w-8"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-6 text-center font-bold">{qty}</span>
                        <button
                          onClick={() => changeQty(item.id, 1)}
                          className="flex h-11 w-11 items-center justify-center rounded-full bg-white font-bold shadow-sm hover:bg-amber-200 sm:h-8 sm:w-8"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-8 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">
          Demo note: the cart now saves in the browser — menu, cart and payment pages
          show the same real cart. After Supabase is connected, cart, order and
          kitchen will all be live together.
        </p>
      </main>

      {/* ============ FLOATING VIEW ORDER BUTTON — neeche right corner ============ */}
      {itemCount > 0 && (
        <Link
          href={isTableOrder ? `/cart?table=${table}&mode=${mode}` : `/cart?mode=${mode}`}
          className="fixed bottom-5 right-5 z-50 flex flex-col items-center rounded-full bg-amber-800 px-6 py-3 text-white shadow-xl hover:bg-amber-900"
        >
          <span className="flex items-center gap-2 font-bold">
            <ShoppingCart className="h-5 w-5" /> View Order
          </span>
          <span className="text-xs text-amber-200">
            {itemCount} item{itemCount > 1 ? "s" : ""} · ₹ {total}
          </span>
        </Link>
      )}

    </div>
  );
}

// useSearchParams ke liye Suspense zaroori hai (Next.js ka rule)
export default function MenuPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-lg font-bold text-amber-800">
          Menu is loading...
        </div>
      }
    >
      <MenuContent />
    </Suspense>
  );
}
