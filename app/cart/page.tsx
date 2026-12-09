"use client";
import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { clearStoredOrderId, createOrder, storeOrderId } from "../../lib/supabase-orders";
import {
  Coffee,
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  Check,
  MapPin,
  ArrowLeft,
  MessageSquareText,
  Navigation,
  X,
  Clock,
  Bike,
  ShoppingBag,
  Phone,
  User,
  Home,
} from "lucide-react";

// ---- Location check ON/OFF — testing ke liye OFF hai ----
// Testing ke liye location check OFF hai — testing ke baad true kar dena, location wapas lag jayegi.
const LOCATION_CHECK_ENABLED = false;

// ---- Chai shop ki location — REAL chai shop ke coordinates yahan daalo ----
// Google Maps par chai shop kholo → right-click karo → coordinates copy karo
// (jaise 19.0760, 72.8777 — Mumbai SAMPLE) → neeche daal do.
// SAMPLE hai (Mumbai) — asli chai shop ke coordinates se badlo!
const RESTAURANT_LAT = 19.076;
const RESTAURANT_LNG = 72.8777;
// Dine-in order sirf itne meter ke andar se hoga (chai shop + paas ka area)
// GPS ki accuracy ~10-50 meter hoti hai, is liye 200 meter safe hai.
const ALLOWED_RADIUS_METERS = 200;

// ---- Delivery fee — SAMPLE — asli rate confirm karke badlo ----
// ₹499 ya zyada ka order ho to delivery FREE, warna ₹40 fee.
const DELIVERY_FEE = 40;
const FREE_DELIVERY_ABOVE = 499;

// ---- Order mode: Dine-in (table) / Takeaway / Delivery (ghar se) ----
type OrderMode = "dine-in" | "takeaway" | "delivery";

// ---- Customer details — Takeaway / Delivery ke liye (localStorage "abusum_customer") ----
type Customer = {
  name: string;
  phone: string;
  address: string;
  area: string;
  pickupTime: string; // Takeaway: "15" | "20" | "30" (minute)
};

const EMPTY_CUSTOMER: Customer = { name: "", phone: "", address: "", area: "", pickupTime: "20" };
const PICKUP_TIMES = ["10", "15", "20"];

// ---- Do locations ke beech ki doori (meter me) — Haversine formula ----
function distanceInMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000; // Earth ka radius (meter me)
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ---- Wahi 8 menu items jo menu page par hain — WAHI local photos ----
// Har item ki aik hi photo har page par — menu, cart, payment, track, kitchen.
const MENU = [
  { id: 1, name: "Masala Chai", desc: "Adrak, elaichi, masala", price: 40, img: "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg" },
  { id: 2, name: "Cutting Chai", desc: "Mumbai style, chhota glass, kadak", price: 20, img: "https://b.zmtcdn.com/data/dish_photos/abb/d863b3d6e411d0b152f52dcc3f01cabb.jpg" },
  { id: 3, name: "Doodh Patti", desc: "Doodh, patti, elaichi", price: 50, img: "https://deliciouscurryhouse.us/wp-content/uploads/2025/02/India-Tea-or-Masala-Chai.webp" },
  { id: 4, name: "Adrak Chai", desc: "Adrak wali, garam", price: 45, img: "https://ikneadtoeat.com/wp-content/uploads/2019/01/Masala-Chai-Recipe-1.jpg" },
  { id: 5, name: "Elaichi Chai", desc: "Elaichi, doodh", price: 50, img: "https://b.zmtcdn.com/data/dish_photos/c72/13cda56c653a5865ec6c8a97345afc72.jpeg" },
  { id: 6, name: "Kashmiri Chai", desc: "Pink chai, badam, pista", price: 120, img: "https://tasticon.com/wp-content/uploads/2025/07/Kashmiri_Pink_Chai_Noon_Tea_1-819x1024.webp" },
  { id: 7, name: "Kulhad Chai", desc: "Mitti ke kulhad me, desi", price: 40, img: "https://b.zmtcdn.com/data/dish_photos/0a2/c3e6b7db3fa374262a8410d035e2f0a2.jpeg" },
  { id: 8, name: "Green Tea", desc: "Sabz chai, shehed", price: 60, img: "https://awhimsyplate.com/wp-content/uploads/2025/11/C5P5featureimage_compressed.webp" },
  { id: 9, name: "Filter Coffee", desc: "South Indian, davara-tumbler", price: 50, img: "https://images.slurrp.com/webstories/wp-content/uploads/2022/10/11122152/cropped-shutterstock_2180281265-1.jpg" },
  { id: 10, name: "Espresso", desc: "Strong coffee shot", price: 90, img: "https://zefiro-caffe.com/images/coffee/espresso.jpg" },
  { id: 11, name: "Americano", desc: "Espresso + garam pani", price: 110, img: "https://d1w7312wesee68.cloudfront.net/57f9RbSEqSfa6DJ4xSWVnp4M5FGCjJyUhR7BiQFm6t8/resize:fit:720:720/plain/s3://toasttab/menu_service/restaurants/3857f75e-f527-43c5-a112-2ca982f22073/MenuItem/f41e258a-bb83-4ae6-ae02-d4f74d321581.png" },
  { id: 12, name: "Cappuccino", desc: "Espresso, doodh ki jhaag", price: 130, img: "https://b.zmtcdn.com/data/dish_photos/da7/260ff3eb5c5ccff29f48d8936148cda7.jpeg" },
  { id: 13, name: "Latte", desc: "Naram coffee, zyada doodh", price: 150, img: "https://10labottegadelcaffe.it/wp-content/uploads/2023/06/capuccino.jpg" },
  { id: 14, name: "Mocha", desc: "Coffee + chocolate", price: 160, img: "https://azulnube.web.app/images/products/cappuccino.jpg" },
  { id: 15, name: "Cold Brew", desc: "Thanda, slow brewed", price: 170, img: "https://framerusercontent.com/images/GQKNRA17lkOOZIG3jBdId1K7Y.jpg?width=1080&height=1440" },
  { id: 16, name: "Cold Coffee", desc: "Thanda, baraf, coffee", price: 140, img: "https://b.zmtcdn.com/data/dish_photos/ea2/ae84da03033e92a22fe88382c137dea2.jpeg" },
  { id: 17, name: "Iced Latte", desc: "Thanda doodh, espresso, baraf", price: 160, img: "https://i.pinimg.com/originals/52/ff/42/52ff42ec9549f5725cf0d02f8f40753b.jpg" },
  { id: 18, name: "Iced Tea", desc: "Nimbu, baraf, chai", price: 90, img: "https://i.pinimg.com/originals/4f/69/c4/4f69c40a7eb59760e73bb5539f1e4449.webp" },
  { id: 19, name: "Bun Maska", desc: "Mumbai bun, makhan", price: 40, img: "https://curlytales.com/wp-content/uploads/2023/09/bun-muska.jpg" },
  { id: 20, name: "Samosa", desc: "Aloo samosa, chutney", price: 25, img: "https://www.spiceupthecurry.com/wp-content/uploads/2016/10/Samosa-recipe-1-1-720x1080.jpg" },
  { id: 21, name: "Cookies", desc: "Butter cookies, 2 pcs", price: 60, img: "https://i.pinimg.com/originals/41/83/43/418343979bd5b7692e60b45ff5f9c55d.png" },
  { id: 22, name: "Cake Slice", desc: "Chocolate cake, 1 slice", price: 100, img: "https://foodfornet.com/wp-content/uploads/A-slice-of-chocolate-cake-on-a-small-black-plate-800x534.jpg" },
];

const TABLES = [1, 2, 3, 4, 5, 6, 7, 8];

// Sample cart — homepage se Add karne par yahi items aayenge
const INITIAL_CART: { id: number; qty: number; img?: string }[] = [
  { id: 1, qty: 2 },
  { id: 8, qty: 1 },
];

// ---- Naya order shuru — purana status, times aur payment reset karo ----
// Taake tracking page hamesha Step 1 se shuru ho — purana "served" ya
// purani payment kabhi naye order par nahi dikhegi.
function orderNowTime(): string {
  return new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

// Menu se chuni hui cheeni — { menuId: "Less" | "Extra" } (sirf Less/Extra kitchen ko dikhegi)
function readSugarMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem("abusum_sugar");
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const out: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      const m = MENU.find((x) => x.id === Number(key));
      if (m && (val === "Less" || val === "Extra")) out[m.name] = val as string;
    }
    return out;
  } catch {
    return {};
  }
}

function resetOrderState() {
  try {
    // Order place ho gaya — cart ka snapshot "placed order" me save karo, phir cart khaali karo
    // (Kitchen / Track / Payment / Counter ab placed order parhte hain — menu/cart phir se khaali dikhenge)
    clearStoredOrderId(); // Naya order — purani Supabase order id hatao
    const rawCart = localStorage.getItem("abusum_cart");
    if (rawCart) {
      // Cheeni bhi snapshot me daalo — kitchen ko pata chale konsi chai me Less/Extra cheeni hai
      try {
        const arr = JSON.parse(rawCart);
        if (Array.isArray(arr)) {
          const sugarMap = readSugarMap();
          const enriched = arr.map((s: any) => {
            const sugar = typeof s?.name === "string" ? sugarMap[s.name] : undefined;
            return sugar ? { ...s, sugar } : s;
          });
          localStorage.setItem("abusum_placed_order", JSON.stringify(enriched));
        } else {
          localStorage.setItem("abusum_placed_order", rawCart);
        }
      } catch {
        localStorage.setItem("abusum_placed_order", rawCart);
      }
    }
    // Special instructions — placed order ke liye save karo, draft saaf karo
    try {
      const note = localStorage.getItem("abusum_instructions") || "";
      if (note.trim()) localStorage.setItem("abusum_order_instructions", note);
      else localStorage.removeItem("abusum_order_instructions");
      localStorage.removeItem("abusum_instructions");
    } catch {
      // ignore
    }
    // Cheeni ki pasand agle order ke liye saaf karo (placed order me ja chuki hai)
    try {
      localStorage.removeItem("abusum_sugar");
    } catch {
      // ignore
    }
    localStorage.removeItem("abusum_cart");
    // Place Order ki nayi nishani — kitchen isi se pehchanta hai ke naya order aaya (har dafa naya waqt)
    localStorage.setItem("abusum_order_placed_at", String(Date.now()));
    localStorage.setItem("abusum_order_status", "received");
    localStorage.removeItem("abusum_paid");
    localStorage.removeItem("abusum_order_cancelled");
    localStorage.setItem("abusum_order_times", JSON.stringify({ received: orderNowTime() }));
  } catch {
    // localStorage na chale to bhi order chalta rahe
  }
}

// ---- Mode + customer details save karo — track, payment, kitchen, counter parhenge ----
function saveOrderMeta(mode: OrderMode, customer: Customer) {
  try {
    localStorage.setItem("abusum_order_mode", mode);
    localStorage.setItem("abusum_customer", JSON.stringify(customer));
  } catch {
    // localStorage na chale to bhi order chalta rahe
  }
}

// ---- Order Supabase me bhi bhejo — doosre device ki kitchen me bhi aaye ----
// localStorage likhne ke BAAD call karo (resetOrderState ke baad) — placed order
// wahan se parha jata hai. Fire-and-forget: Supabase na ho ya fail ho to
// localStorage order hi kaafi hai, customer ko kuch nahi rukta.
async function pushOrderToSupabase(mode: OrderMode, customer: Customer, table: number): Promise<void> {
  try {
    const raw = localStorage.getItem("abusum_placed_order");
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return;
    const items = parsed
      .map((s: any) => ({
        name: String(s.name || ""),
        qty: Number(s.qty) || 1,
        price: Number(s.price) || 0,
        img: typeof s.img === "string" ? s.img : undefined,
        sugar: typeof s.sugar === "string" ? s.sugar : undefined,
      }))
      .filter((it: { name: string }) => it.name);
    if (items.length === 0) return;
    const total = items.reduce((sum, it) => sum + it.price * it.qty, 0);
    let instructions: string | null = null;
    try {
      instructions = localStorage.getItem("abusum_order_instructions") || null;
    } catch {
      // ignore
    }
    const row = await createOrder({
      tableNumber: mode === "dine-in" ? table : null,
      mode,
      customerName: customer.name || null,
      customerPhone: customer.phone || null,
      deliveryAddress:
        mode === "delivery"
          ? [customer.address, customer.area].filter(Boolean).join(", ") || null
          : null,
      items,
      total,
      instructions,
      pickupTime: mode === "takeaway" ? customer.pickupTime || null : null,
      orderCode: "A" + String(Date.now()).slice(-4),
    });
    if (row) storeOrderId(row.id);
  } catch {
    // Supabase na chale to localStorage order hi kaafi hai
  }
}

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

// Dine-in confirm modal ke steps — confirm, phir location, phir denied / far
// denied = location nahi di · far = location di lekin chai shop se bahir hai
type ModalStep = "confirm" | "location" | "denied" | "far";

function CartContent() {
  // Menu page se aaya table number — jaise /cart?table=5 (default 5)
  const searchParams = useSearchParams();
  const router = useRouter();
  const tableFromUrl = Number(searchParams.get("table")) || 5;
  // Menu page se aaya mode — dine-in / takeaway / delivery (default dine-in)
  const modeParam = searchParams.get("mode");
  const mode: OrderMode =
    modeParam === "takeaway" || modeParam === "delivery" ? modeParam : "dine-in";
  const isDineIn = mode === "dine-in";

  const [cart, setCart] = useState(INITIAL_CART);
  const [table, setTable] = useState(tableFromUrl);
  const [instructions, setInstructions] = useState("");
  // Note wapas aao to pehle likhi hui note wapas dikhao (menu par ja kar wapas aane par bhi)
  useEffect(() => {
    try {
      const saved = localStorage.getItem("abusum_instructions");
      if (saved) setInstructions(saved);
    } catch {
      // ignore
    }
  }, []);

  // ---- Customer details — Takeaway / Delivery ke liye ----
  const [customer, setCustomer] = useState<Customer>(EMPTY_CUSTOMER);
  const [formError, setFormError] = useState("");

  // ---- Dine-in confirm + location modal ----
  const [showModal, setShowModal] = useState(false);
  const [modalStep, setModalStep] = useState<ModalStep>("confirm");
  const [locLoading, setLocLoading] = useState(false);

  // ---- Pehle se save hua customer wapas lao (naam/phone dobara na likhna pare) ----
  useEffect(() => {
    setCustomer(readCustomer());
  }, []);

  // ---- Table number save karo — SIRF dine-in ke liye ----
  // Takeaway / Delivery me table hota hi nahi — wahan fake table save nahi karna.
  useEffect(() => {
    if (!isDineIn) return;
    try {
      localStorage.setItem("abusum_table", String(table));
    } catch {}
  }, [table, isDineIn]);

  // ---- Menu se aaya asli cart load karo — na mile to sample items rehne do ----
  // Photo hamesha menu wali local png (m.img) — purani Unsplash photo nahi.
  const firstSave = useRef(true);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("abusum_cart");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return;
      const mapped = parsed
        .map((s: any) => {
          const m = MENU.find((x) => x.name === s.name);
          return m ? { id: m.id, qty: Number(s.qty) || 1, img: m.img } : null;
        })
        .filter(Boolean) as { id: number; qty: number; img?: string }[];
      if (mapped.length > 0) setCart(mapped);
    } catch {
      // kuch ghalat ho to sample items hi rehne do
    }
  }, []);

  // ---- Cart badle (qty +/-, remove) to localStorage bhi update karo — payment page sahi order dikhaye ----
  useEffect(() => {
    // Pehli dafa save mat karo — pehle load effect ko menu wala cart lane do
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    try {
      const saved = cart.map((c) => {
        const m = MENU.find((x) => x.id === c.id)!;
        return { name: m.name, qty: c.qty, price: m.price, img: m.img };
      });
      localStorage.setItem("abusum_cart", JSON.stringify(saved));
    } catch {
      // localStorage na chale to bhi cart chalta rahe
    }
  }, [cart]);

  const changeQty = (id: number, delta: number) =>
    setCart((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );

  const removeItem = (id: number) => setCart((prev) => prev.filter((c) => c.id !== id));

  // Menu wali photo — har page par wahi aik photo
  const items = cart.map((c) => {
    const m = MENU.find((x) => x.id === c.id)!;
    return { ...m, qty: c.qty, img: m.img };
  });

  const total = items.reduce((sum, it) => sum + it.price * it.qty, 0);
  // Delivery fee — SAMPLE: ₹499+ par FREE, warna ₹40
  const deliveryFee = mode === "delivery" ? (total >= FREE_DELIVERY_ABOVE ? 0 : DELIVERY_FEE) : 0;

  // ---- Dine-in order confirm hone ke baad — naya order reset karo, phir tracking par jao ----
  const proceedToTrack = () => {
    saveOrderMeta("dine-in", EMPTY_CUSTOMER);
    resetOrderState();
    void pushOrderToSupabase("dine-in", EMPTY_CUSTOMER, table);
    router.push(`/track?table=${table}&mode=dine-in`);
  };

  // ---- Location check — doori naapi jayegi, sirf permission nahi ----
  // Testing me flag OFF hai to location mange baghair seedha tracking par jao
  const requestLocation = () => {
    if (!LOCATION_CHECK_ENABLED) {
      proceedToTrack();
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setModalStep("denied");
      return;
    }
    setLocLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocLoading(false);
        // Customer chai shop se kitni door hai? (meter me)
        const d = distanceInMeters(
          pos.coords.latitude,
          pos.coords.longitude,
          RESTAURANT_LAT,
          RESTAURANT_LNG
        );
        if (d <= ALLOWED_RADIUS_METERS) {
          // Chai shop ke andar hai — order jayega
          proceedToTrack();
        } else {
          // Bahir se order — dine-in nahi hoga
          setModalStep("far");
        }
      },
      () => {
        setLocLoading(false);
        setModalStep("denied");
      },
      { timeout: 10000 }
    );
  };

  const closeModal = () => {
    setShowModal(false);
    setModalStep("confirm");
    setLocLoading(false);
  };

  // ---- Takeaway / Delivery — mode + customer save karo, phir payment par jao ----
  const goToPayment = () => {
    saveOrderMeta(mode, customer);
    resetOrderState();
    void pushOrderToSupabase(mode, customer, table);
    router.push(`/payment?mode=${mode}`);
  };

  const handleOrder = () => {
    if (isDineIn) {
      // Dine-in: pehle confirm modal — phir location check, phir tracking
      setModalStep("confirm");
      setShowModal(true);
      return;
    }
    // Takeaway: naam + phone lazmi (pickup par pehchan ke liye)
    if (mode === "takeaway") {
      if (!customer.name.trim() || !customer.phone.trim()) {
        setFormError("Enter your name and phone number — needed to identify you at pickup.");
        return;
      }
    }
    // Delivery: naam + phone + address lazmi (rider ko pata chahiye)
    if (mode === "delivery") {
      if (!customer.name.trim() || !customer.phone.trim() || !customer.address.trim()) {
        setFormError("Enter your name, phone and home address — the rider needs it.");
        return;
      }
    }
    setFormError("");
    goToPayment();
  };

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
        <h1 className="flex items-center gap-2 text-3xl font-bold">
          <ShoppingCart className="h-8 w-8 text-amber-800" /> Your Order
        </h1>
        {/* Mode line — customer ko pata chale kis tareeqe se order ho raha hai */}
        <p className="mt-1 text-gray-600">
          {isDineIn
            ? `Dine-in · Table ${table} — enjoy first, pay after`
            : mode === "takeaway"
              ? "Takeaway — pay first, then pick up from the counter"
              : "Delivery — pay first, your order comes home"}
        </p>

        {cart.length === 0 ? (
          <div className="mt-10 rounded-3xl bg-amber-50 p-10 text-center">
            <p className="text-xl font-bold">No items in your order yet</p>
            <p className="mt-2 text-gray-600">Choose something from the menu, then come back here.</p>
            <Link href="/" className="mt-6 inline-block rounded-full bg-amber-800 px-6 py-3 font-semibold text-white hover:bg-amber-900">
              Go to Menu
            </Link>
          </div>
        ) : (
          <>
            {/* ============ CART ITEMS ============ */}
            <div className="mt-8 space-y-4">
              {items.map((it) => (
                <div key={it.id} className="flex gap-4 rounded-2xl bg-white p-4 shadow-md">
                  <img src={it.img} alt={it.name} className="h-20 w-20 shrink-0 rounded-xl object-cover sm:h-24 sm:w-24" />
                  <div className="flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-lg font-bold">{it.name}</h3>
                        <p className="text-sm text-gray-500">{it.desc}</p>
                        <p className="mt-1 text-sm font-semibold text-gray-600">₹ {it.price}</p>
                      </div>
                      <button onClick={() => removeItem(it.id)} aria-label="Remove item" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 hover:bg-red-100">
                        <Trash2 className="h-5 w-5" />
                      </button>
                    </div>
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center gap-3 rounded-full bg-gray-100 px-2 py-1">
                        <button onClick={() => changeQty(it.id, -1)} aria-label="Decrease quantity" className="flex h-10 w-10 items-center justify-center rounded-full bg-white font-bold shadow-sm hover:bg-amber-100">
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="w-6 text-center font-bold">{it.qty}</span>
                        <button onClick={() => changeQty(it.id, 1)} aria-label="Increase quantity" className="flex h-10 w-10 items-center justify-center rounded-full bg-white font-bold shadow-sm hover:bg-amber-100">
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="font-bold">₹ {it.price * it.qty}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* ============ SPECIAL INSTRUCTIONS ============ */}
            <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <MessageSquareText className="h-6 w-6 text-amber-800" /> Special Instructions
              </h2>
              <textarea
                value={instructions}
                onChange={(e) => {
                  setInstructions(e.target.value);
                  try {
                    localStorage.setItem("abusum_instructions", e.target.value);
                  } catch {
                    // ignore
                  }
                }}
                placeholder="e.g. less sugar, extra strong, less ice..."
                rows={3}
                className="mt-4 w-full rounded-2xl border-2 border-gray-200 p-3 outline-none focus:border-amber-800"
              />
              <p className="mt-2 text-sm text-gray-500">This note goes to the kitchen.</p>
            </div>

            {/* ============ TABLE SELECTOR — SIRF DINE-IN ============ */}
            {isDineIn && (
              <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
                <p className="flex items-center gap-2 text-xl font-bold">
                  <MapPin className="h-6 w-6 text-amber-800" /> Your Table
                </p>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {TABLES.map((n) => (
                    <button
                      key={n}
                      onClick={() => setTable(n)}
                      className={`rounded-xl py-3 font-bold ${table === n ? "bg-amber-800 text-white" : "bg-gray-100 hover:bg-amber-100"}`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* ============ TAKEAWAY DETAILS — pickup time + naam + phone ============ */}
            {mode === "takeaway" && (
              <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
                <h2 className="flex items-center gap-2 text-xl font-bold">
                  <ShoppingBag className="h-6 w-6 text-amber-800" /> Pickup Details
                </h2>
                <p className="mt-1 text-sm text-gray-500">When will you pick up? Show Order # at the counter and take your order.</p>
                <p className="mt-4 flex items-center gap-2 font-bold">
                  <Clock className="h-5 w-5 text-amber-800" /> Kab lene aoge?
                </p>
                <div className="mt-2 flex gap-2">
                  {PICKUP_TIMES.map((t) => (
                    <button
                      key={t}
                      onClick={() => setCustomer((prev) => ({ ...prev, pickupTime: t }))}
                      className={`flex-1 rounded-full px-3 py-3 font-bold ${
                        customer.pickupTime === t ? "bg-amber-800 text-white" : "bg-gray-100 hover:bg-amber-100"
                      }`}
                    >
                      {t} min me
                    </button>
                  ))}
                </div>
                <div className="relative mt-4">
                  <User className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={customer.name}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Your name — e.g. Ahmed"
                    className="w-full rounded-2xl border-2 border-gray-200 py-3 pl-12 pr-4 outline-none focus:border-amber-800"
                  />
                </div>
                <div className="relative mt-3">
                  <Phone className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
                  <input
                    type="tel"
                    value={customer.phone}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="Phone — e.g. +91 98765 43210"
                    className="w-full rounded-2xl border-2 border-gray-200 py-3 pl-12 pr-4 outline-none focus:border-amber-800"
                  />
                </div>
              </div>
            )}

            {/* ============ DELIVERY DETAILS — naam + phone + address + area ============ */}
            {mode === "delivery" && (
              <div className="mt-6 rounded-2xl bg-white p-6 shadow-md">
                <h2 className="flex items-center gap-2 text-xl font-bold">
                  <Bike className="h-6 w-6 text-amber-800" /> Delivery Details
                </h2>
                <p className="mt-1 text-sm text-gray-500">Where should the order go? The rider needs the right address.</p>
                <div className="relative mt-4">
                  <User className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={customer.name}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="Your name — e.g. Ahmed"
                    className="w-full rounded-2xl border-2 border-gray-200 py-3 pl-12 pr-4 outline-none focus:border-amber-800"
                  />
                </div>
                <div className="relative mt-3">
                  <Phone className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
                  <input
                    type="tel"
                    value={customer.phone}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, phone: e.target.value }))}
                    placeholder="Phone — e.g. +91 98765 43210"
                    className="w-full rounded-2xl border-2 border-gray-200 py-3 pl-12 pr-4 outline-none focus:border-amber-800"
                  />
                </div>
                <div className="relative mt-3">
                  <Home className="absolute left-4 top-4 h-5 w-5 text-gray-400" />
                  <textarea
                    value={customer.address}
                    onChange={(e) => setCustomer((prev) => ({ ...prev, address: e.target.value }))}
                    placeholder="Home address — e.g. House 12, Street 5, Gulgasht"
                    rows={2}
                    className="w-full rounded-2xl border-2 border-gray-200 py-3 pl-12 pr-4 outline-none focus:border-amber-800"
                  />
                </div>
                <input
                  type="text"
                  value={customer.area}
                  onChange={(e) => setCustomer((prev) => ({ ...prev, area: e.target.value }))}
                  placeholder="Area — e.g. Gulgasht, Bosan Road"
                  className="mt-3 w-full rounded-2xl border-2 border-gray-200 py-3 px-4 outline-none focus:border-amber-800"
                />
                {/* Delivery fee — SAMPLE: ₹499+ par FREE */}
                <div className="mt-4 space-y-1 rounded-2xl bg-amber-50 p-4 text-sm">
                  <p className="flex justify-between">
                    <span className="text-gray-600">Items</span>
                    <span className="font-bold">₹ {total}</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-gray-600">Delivery fee</span>
                    <span className="font-bold text-amber-800">
                      {deliveryFee === 0 ? "FREE" : `₹ ${deliveryFee}`}
                    </span>
                  </p>
                  {deliveryFee > 0 && (
                    <p className="text-xs text-gray-500">₹ {FREE_DELIVERY_ABOVE} ya zyada ka order ho to delivery FREE hai.</p>
                  )}
                  <p className="flex justify-between border-t border-amber-200 pt-2 text-base font-bold">
                    <span>Total</span>
                    <span className="text-amber-800">₹ {total + deliveryFee}</span>
                  </p>
                </div>
              </div>
            )}

            {/* ============ FORM ERROR ============ */}
            {formError && (
              <p className="mt-6 rounded-2xl bg-red-50 p-4 text-center font-bold text-red-700">{formError}</p>
            )}

            {/* ============ ORDER BUTTON ============ */}
            <button
              onClick={handleOrder}
              className="mx-auto mt-6 flex w-fit items-center justify-center gap-2 rounded-full bg-amber-800 px-10 py-4 text-lg font-bold text-white hover:bg-amber-900"
            >
              <Check className="h-6 w-6" /> {isDineIn ? "Place Order" : "Continue to Payment"}
            </button>
            <p className="mt-3 text-center text-sm text-gray-500">
              {isDineIn
                ? "Your order comes first — pay from Pay Bill after your chai / coffee."
                : mode === "takeaway"
                  ? "Payment is in the next step — cash, UPI, or card. Then pick up from the counter."
                  : "Payment is in the next step — cash, UPI, or card. Then the rider brings it home."}
            </p>
          </>
        )}
      </main>

      {/* ============ DINE-IN CONFIRM + LOCATION MODAL ============ */}
      {showModal && isDineIn && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-xl font-bold">
                {modalStep === "confirm" && "Is this your final order?"}
                {modalStep === "location" && "Turn On Location"}
                {modalStep === "denied" && "Location Needed"}
                {modalStep === "far" && "You Are Not at the Chai Shop"}
              </h2>
              <button onClick={closeModal} aria-label="Close" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200">
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalStep === "confirm" && (
              <>
                {/* Order summary — items + table number */}
                <div className="mt-4 space-y-2 rounded-2xl bg-amber-50 p-4">
                  {items.map((it) => (
                    <div key={it.id} className="flex items-center justify-between text-sm">
                      <span className="font-semibold">{it.name} × {it.qty}</span>
                      <span className="font-bold">₹ {it.price * it.qty}</span>
                    </div>
                  ))}
                  <div className="flex items-center justify-between border-t border-amber-200 pt-2 text-sm font-bold">
                    <span>Total</span>
                    <span>₹ {total}</span>
                  </div>
                  <p className="flex items-center gap-1 pt-1 text-sm font-semibold text-gray-700">
                    <MapPin className="h-4 w-4 text-amber-800" /> Table {table}
                  </p>
                </div>
                <p className="mt-3 text-sm text-gray-500">Your order comes first — pay from Pay Bill after your chai / coffee.</p>
                <div className="mt-5 flex gap-3">
                  <button
                    onClick={() => {
                      // Testing me location OFF hai to seedha tracking — warna location step
                      if (!LOCATION_CHECK_ENABLED) {
                        proceedToTrack();
                      } else {
                        setModalStep("location");
                      }
                    }}
                    className="flex flex-1 items-center justify-center gap-2 rounded-full bg-amber-800 px-4 py-3 font-bold text-white hover:bg-amber-900"
                  >
                    <Check className="h-5 w-5" /> Yes, Place Order
                  </button>
                  <button
                    onClick={closeModal}
                    className="flex-1 rounded-full bg-gray-100 px-4 py-3 font-bold text-gray-700 hover:bg-gray-200"
                  >
                    Back
                  </button>
                </div>
              </>
            )}

            {modalStep === "location" && (
              <>
                <p className="mt-4 text-gray-600">
                  Dine-in order needs your location — to confirm you are at the chai shop.
                </p>
                <button
                  onClick={requestLocation}
                  disabled={locLoading}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900 disabled:opacity-60"
                >
                  <Navigation className="h-5 w-5" />
                  {locLoading ? "Getting location..." : "Turn On Location"}
                </button>
                <button
                  onClick={closeModal}
                  className="mt-3 w-full rounded-full bg-gray-100 px-4 py-3 font-bold text-gray-700 hover:bg-gray-200"
                >
                  Back
                </button>
              </>
            )}

            {modalStep === "denied" && (
              <>
                <p className="mt-4 text-gray-600">
                  Location is needed for a dine-in order — turn it on or choose Takeaway.
                </p>
                <button
                  onClick={requestLocation}
                  disabled={locLoading}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900 disabled:opacity-60"
                >
                  <Navigation className="h-5 w-5" />
                  {locLoading ? "Getting location..." : "Try Location Again"}
                </button>
                <button
                  onClick={() => {
                    // Takeaway chuno — table nahi, seedha payment (mode save karo)
                    saveOrderMeta("takeaway", customer);
                    resetOrderState();
                    void pushOrderToSupabase("takeaway", customer, table);
                    router.push(`/payment?mode=takeaway`);
                  }}
                  className="mt-3 w-full rounded-full bg-gray-100 px-4 py-3 font-bold text-gray-700 hover:bg-gray-200"
                >
                  Choose Takeaway
                </button>
                <button
                  onClick={closeModal}
                  className="mt-3 w-full rounded-full bg-gray-100 px-4 py-3 font-bold text-gray-700 hover:bg-gray-200"
                >
                  Back
                </button>
              </>
            )}

            {modalStep === "far" && (
              <>
                <p className="mt-4 text-gray-600">
                  You are not inside the chai shop — dine-in orders only work from the chai shop. To order from home, choose Takeaway.
                </p>
                <button
                  onClick={() => {
                    // Takeaway chuno — table nahi, seedha payment (mode save karo)
                    saveOrderMeta("takeaway", customer);
                    resetOrderState();
                    void pushOrderToSupabase("takeaway", customer, table);
                    router.push(`/payment?mode=takeaway`);
                  }}
                  className="mt-5 w-full rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
                >
                  Choose Takeaway
                </button>
                <button
                  onClick={closeModal}
                  className="mt-3 w-full rounded-full bg-gray-100 px-4 py-3 font-bold text-gray-700 hover:bg-gray-200"
                >
                  Back
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// useSearchParams ke liye Suspense zaroori hai (Next.js ka rule)
export default function CartPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-white text-lg font-bold text-amber-800">
          Cart is loading...
        </div>
      }
    >
      <CartContent />
    </Suspense>
  );
}
