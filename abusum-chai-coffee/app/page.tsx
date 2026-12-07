"use client";
import { useEffect, useRef, useState } from "react";
import { Playfair_Display } from "next/font/google";
import {
  QrCode,
  Coffee,
  ChefHat,
  Clock,
  Star,
  Phone,
  MapPin,
  ShoppingCart,
  ShoppingBag,
  Plus,
  Check,
  Bike,
  Wallet,
} from "lucide-react";

// ---- Premium serif font — sirf headings ke liye (Kadak chai. Asli coffee.) ----
const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["700", "800", "900"],
  style: ["normal", "italic"],
});

// ---- Sample menu (baad me asli menu lagayenge) — photos ONLINE hain (temporary) ----
const MENU = [
  { id: 1, name: "Masala Chai", desc: "Adrak, elaichi, masala", price: 40, category: "Chai", img: "https://b.zmtcdn.com/data/dish_photos/653/48e0057bbc852aecabcd12a586d56653.jpg", tag: "Best Seller" },
  { id: 2, name: "Cutting Chai", desc: "Mumbai style, chhota glass, kadak", price: 20, category: "Chai", img: "https://b.zmtcdn.com/data/dish_photos/abb/d863b3d6e411d0b152f52dcc3f01cabb.jpg", tag: "Popular" },
  { id: 3, name: "Doodh Patti", desc: "Doodh, patti, elaichi", price: 50, category: "Chai", img: "https://deliciouscurryhouse.us/wp-content/uploads/2025/02/India-Tea-or-Masala-Chai.webp", tag: "" },
  { id: 4, name: "Adrak Chai", desc: "Adrak wali, garam", price: 45, category: "Chai", img: "https://ikneadtoeat.com/wp-content/uploads/2019/01/Masala-Chai-Recipe-1.jpg", tag: "" },
  { id: 5, name: "Elaichi Chai", desc: "Elaichi, doodh", price: 50, category: "Chai", img: "https://b.zmtcdn.com/data/dish_photos/c72/13cda56c653a5865ec6c8a97345afc72.jpeg", tag: "" },
  { id: 6, name: "Kashmiri Chai", desc: "Pink chai, badam, pista", price: 120, category: "Chai", img: "https://tasticon.com/wp-content/uploads/2025/07/Kashmiri_Pink_Chai_Noon_Tea_1-819x1024.webp", tag: "" },
  { id: 7, name: "Kulhad Chai", desc: "Mitti ke kulhad me, desi", price: 40, category: "Chai", img: "https://b.zmtcdn.com/data/dish_photos/0a2/c3e6b7db3fa374262a8410d035e2f0a2.jpeg", tag: "" },
  { id: 8, name: "Green Tea", desc: "Sabz chai, shehed", price: 60, category: "Chai", img: "https://awhimsyplate.com/wp-content/uploads/2025/11/C5P5featureimage_compressed.webp", tag: "" },
  { id: 9, name: "Filter Coffee", desc: "South Indian, davara-tumbler", price: 50, category: "Coffee", img: "https://images.slurrp.com/webstories/wp-content/uploads/2022/10/11122152/cropped-shutterstock_2180281265-1.jpg", tag: "South Special" },
  { id: 10, name: "Espresso", desc: "Strong coffee shot", price: 90, category: "Coffee", img: "https://zefiro-caffe.com/images/coffee/espresso.jpg", tag: "" },
  { id: 11, name: "Americano", desc: "Espresso + garam pani", price: 110, category: "Coffee", img: "https://d1w7312wesee68.cloudfront.net/57f9RbSEqSfa6DJ4xSWVnp4M5FGCjJyUhR7BiQFm6t8/resize:fit:720:720/plain/s3://toasttab/menu_service/restaurants/3857f75e-f527-43c5-a112-2ca982f22073/MenuItem/f41e258a-bb83-4ae6-ae02-d4f74d321581.png", tag: "" },
  { id: 12, name: "Cappuccino", desc: "Espresso, doodh ki jhaag", price: 130, category: "Coffee", img: "https://b.zmtcdn.com/data/dish_photos/da7/260ff3eb5c5ccff29f48d8936148cda7.jpeg", tag: "Popular" },
  { id: 13, name: "Latte", desc: "Naram coffee, zyada doodh", price: 150, category: "Coffee", img: "https://10labottegadelcaffe.it/wp-content/uploads/2023/06/capuccino.jpg", tag: "" },
  { id: 14, name: "Mocha", desc: "Coffee + chocolate", price: 160, category: "Coffee", img: "https://azulnube.web.app/images/products/cappuccino.jpg", tag: "" },
  { id: 15, name: "Cold Brew", desc: "Thanda, slow brewed", price: 170, category: "Coffee", img: "https://framerusercontent.com/images/GQKNRA17lkOOZIG3jBdId1K7Y.jpg?width=1080&height=1440", tag: "" },
  { id: 16, name: "Cold Coffee", desc: "Thanda, baraf, coffee", price: 140, category: "Cold", img: "https://b.zmtcdn.com/data/dish_photos/ea2/ae84da03033e92a22fe88382c137dea2.jpeg", tag: "" },
  { id: 17, name: "Iced Latte", desc: "Thanda doodh, espresso, baraf", price: 160, category: "Cold", img: "https://i.pinimg.com/originals/52/ff/42/52ff42ec9549f5725cf0d02f8f40753b.jpg", tag: "" },
  { id: 18, name: "Iced Tea", desc: "Nimbu, baraf, chai", price: 90, category: "Cold", img: "https://i.pinimg.com/originals/4f/69/c4/4f69c40a7eb59760e73bb5539f1e4449.webp", tag: "" },
  { id: 19, name: "Bun Maska", desc: "Mumbai bun, makhan", price: 40, category: "Snacks", img: "https://curlytales.com/wp-content/uploads/2023/09/bun-muska.jpg", tag: "Mumbai Special" },
  { id: 20, name: "Samosa", desc: "Aloo samosa, chutney", price: 25, category: "Snacks", img: "https://www.spiceupthecurry.com/wp-content/uploads/2016/10/Samosa-recipe-1-1-720x1080.jpg", tag: "" },
  { id: 21, name: "Cookies", desc: "Butter cookies, 2 pcs", price: 60, category: "Snacks", img: "https://i.pinimg.com/originals/41/83/43/418343979bd5b7692e60b45ff5f9c55d.png", tag: "" },
  { id: 22, name: "Cake Slice", desc: "Chocolate cake, 1 slice", price: 100, category: "Snacks", img: "https://foodfornet.com/wp-content/uploads/A-slice-of-chocolate-cake-on-a-small-black-plate-800x534.jpg", tag: "" },
];

const CATEGORIES = ["All", "Chai", "Coffee", "Cold", "Snacks"];

// ---- Sample reviews — jab koi feedback nahi hai to ye dikhte hain ----
const SAMPLE_REVIEWS = [
  { name: "Ahmed", stars: 5, comment: "Masala Chai bohat tasty thi, order bhi fast aaya", date: "Nov 2026" },
  { name: "Fatima", stars: 5, comment: "QR se order karna bohat asaan tha, service fast thi", date: "Nov 2026" },
  { name: "Hassan", stars: 4, comment: "Chai fresh thi, price bhi theek hai", date: "Nov 2026" },
];

export default function Home() {
  const [category, setCategory] = useState("All");
  const [cart, setCart] = useState<number[]>([]);

  // ---- Pehle se save hua cart wapas lao — cart page se wapas aao to items na khoyein ----
  const firstSave = useRef(true);
  useEffect(() => {
    try {
      const raw = localStorage.getItem("abusum_cart");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return;
      const restored: number[] = [];
      parsed.forEach((s: any) => {
        const m = MENU.find((x) => x.name === s.name);
        if (m) {
          for (let i = 0; i < (Number(s.qty) || 1); i++) restored.push(m.id);
        }
      });
      if (restored.length > 0) setCart(restored);
    } catch {
      // kuch ghalat ho to cart khaali hi rehne do
    }
  }, []);

  // ---- Cart badle to localStorage "abusum_cart" me save karo — menu, cart aur payment page use karenge ----
  useEffect(() => {
    // Pehli dafa save mat karo — pehle load effect ko purana cart lane do
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    try {
      const grouped: Record<number, number> = {};
      cart.forEach((id) => {
        grouped[id] = (grouped[id] || 0) + 1;
      });
      const saved = Object.entries(grouped).map(([id, qty]) => {
        const m = MENU.find((x) => x.id === Number(id))!;
        return { name: m.name, qty, price: m.price, img: m.img };
      });
      localStorage.setItem("abusum_cart", JSON.stringify(saved));
    } catch {
      // localStorage na chale to bhi homepage chalta rahe
    }
  }, [cart]);

  // ---- Customer reviews — payment page se aayi feedback yahan dikhti hai ----
  const [reviews, setReviews] = useState(SAMPLE_REVIEWS);
  useEffect(() => {
    try {
      const stored = localStorage.getItem("abusum_reviews");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) setReviews(parsed);
      }
    } catch {
      // localStorage na chale to sample reviews hi dikhao
    }
  }, []);

  const filtered = category === "All" ? MENU : MENU.filter((m) => m.category === category);
  const total = cart.reduce((sum, id) => sum + (MENU.find((m) => m.id === id)?.price || 0), 0);

  return (
    <div className="min-h-screen bg-[#faf6ef] text-[#2b1d12]">
      {/* ============ 1. NAVBAR ============ */}
      <header className="sticky top-0 z-50 border-b border-[#e8dcc8] bg-[#fffdf8]/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <a href="#" className="flex items-center gap-3">
            <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-11 w-11 rounded-full object-cover ring-2 ring-[#c9a227]/50" />
            <span className="leading-none">
              <span className={`${playfair.className} block text-2xl font-extrabold text-[#2b1d12]`}>Abusum</span>
              <span className="mt-1 block text-[10px] font-bold tracking-[0.25em] text-[#b98a2f]">CHAI &amp; COFFEE</span>
            </span>
          </a>
          <nav className="hidden gap-7 font-medium text-[#5c4632] md:flex">
            <a href="#" className="hover:text-[#b98a2f]">Home</a>
            <a href="#menu" className="hover:text-[#b98a2f]">Menu</a>
            <a href="#how" className="hover:text-[#b98a2f]">How it works</a>
            <a href="#contact" className="hover:text-[#b98a2f]">Contact</a>
          </nav>
          <a href="/cart" className="flex items-center gap-2 rounded-full bg-[#2b1d12] px-4 py-2 font-semibold text-[#faf6ef] hover:bg-[#4a3220]">
            <ShoppingCart className="h-5 w-5" /> Cart ({cart.length}) · ₹ {total}
          </a>
        </div>
      </header>

      {/* ============ 2. HERO SECTION — dark espresso + gold ============ */}
      <section className="bg-[#1c1410] bg-[radial-gradient(ellipse_at_top_right,rgba(201,162,39,0.22),transparent_55%)]">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-2">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#c9a227]/50 bg-white/5 px-4 py-1 text-sm font-semibold text-[#e3c878]">
              <Coffee className="h-4 w-4" /> Freshly Brewed · Served Hot
            </span>
            <h1 className={`${playfair.className} mt-5 text-5xl font-black leading-[1.05] text-[#f5efe4] md:text-6xl`}>
              Kadak chai.<br />
              <span className="italic text-[#d4af37]">Asli coffee.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-[#d8cbb8]">
              Masala chai se South Indian filter coffee tak — har cup taaza
              banta hai, har sip me swad. Table par QR scan karo, ya ghar
              mangwao. No app download, no waiting.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <a href="#menu" className="rounded-full bg-[#c9a227] px-7 py-3 font-bold text-[#1c1410] hover:bg-[#d4af37]">
                Menu Dekho
              </a>
              <a href="#how" className="rounded-full border-2 border-[#c9a227]/60 px-7 py-3 font-semibold text-[#f5efe4] hover:border-[#c9a227] hover:text-[#d4af37]">
                Kaise order karein?
              </a>
            </div>
            <div className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-[#d8cbb8]">
              <span className="flex items-center gap-2"><Check className="h-5 w-5 text-[#d4af37]" /> No app download</span>
              <span className="flex items-center gap-2"><Check className="h-5 w-5 text-[#d4af37]" /> Live order tracking</span>
              <span className="flex items-center gap-2"><Check className="h-5 w-5 text-[#d4af37]" /> Pay after enjoying</span>
            </div>
          </div>
          <div className="relative">
            <img
              src="https://vickyflipfloptravels.co.uk/wp-content/uploads/2023/01/India-tea-424x600.jpg"
              alt="Masala chai in a kulhad"
              className="h-[420px] w-full rounded-[2rem] object-cover shadow-2xl ring-1 ring-[#c9a227]/40"
            />
            <div className="absolute -bottom-5 left-4 flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-xl">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#c9a227]/15"><ChefHat className="h-6 w-6 text-[#b98a2f]" /></span>
              <div><p className="text-sm font-bold text-[#2b1d12]">Order #24 · Table 5</p><p className="text-xs font-semibold text-green-600">Brewing · 10 min left</p></div>
            </div>
          </div>
        </div>
      </section>

      {/* ============ 3. HOW IT WORKS ============ */}
      <section id="how" className="py-16">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className={`${playfair.className} text-center text-4xl font-extrabold text-[#2b1d12]`}>How it works</h2>
          <div className="mx-auto mt-4 h-1 w-14 rounded-full bg-[#c9a227]" />
          <p className="mt-3 text-center text-[#6b563e]">Sirf 3 steps — aur aap ki chai aap ki table par.</p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            <div className="rounded-3xl bg-white p-7 text-center shadow-sm ring-1 ring-[#e8dcc8]">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#c9a227]/15"><QrCode className="h-7 w-7 text-[#b98a2f]" /></span>
              <h3 className={`${playfair.className} mt-5 text-xl font-bold`}>1. QR scan karo</h3>
              <p className="mt-2 text-[#6b563e]">Table par laga QR code apne phone se scan karo — koi app nahi chahiye.</p>
            </div>
            <div className="rounded-3xl bg-white p-7 text-center shadow-sm ring-1 ring-[#e8dcc8]">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#c9a227]/15"><Coffee className="h-7 w-7 text-[#b98a2f]" /></span>
              <h3 className={`${playfair.className} mt-5 text-xl font-bold`}>2. Chai ya coffee chuno</h3>
              <p className="mt-2 text-[#6b563e]">Menu se apni pasand chuno — cheeni kam ya zyada, jaisi aap ko pasand ho.</p>
            </div>
            <div className="rounded-3xl bg-white p-7 text-center shadow-sm ring-1 ring-[#e8dcc8]">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#c9a227]/15"><ChefHat className="h-7 w-7 text-[#b98a2f]" /></span>
              <h3 className={`${playfair.className} mt-5 text-xl font-bold`}>3. Garam serve</h3>
              <p className="mt-2 text-[#6b563e]">Order seedha counter par — taaza bane, garam serve. Live track bhi karo.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ============ TAKEAWAY / DELIVERY — ghar se order karo ============ */}
      {/* Table par baitha customer ye nahi dekhta — ye sirf ghar se aane walon ke liye hai */}
      <section className="mx-auto max-w-6xl px-4 pb-2">
        <div className="rounded-[2rem] bg-[#2b1d12] px-6 py-12 text-center shadow-xl ring-1 ring-[#c9a227]/30">
          <h2 className={`${playfair.className} text-4xl font-extrabold text-[#f5efe4]`}>Ghar baithe chai-coffee?</h2>
          <p className="mx-auto mt-3 max-w-xl text-[#d8cbb8]">
            Dukaan aane ki zaroorat nahi — counter se le jao ya ghar mangwao.
            Chai garam, coffee fresh, snacks taaze.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <a
              href="/menu?mode=takeaway"
              className="flex items-center gap-2 rounded-full bg-[#c9a227] px-6 py-3 font-bold text-[#1c1410] hover:bg-[#d4af37]"
            >
              <ShoppingBag className="h-5 w-5" /> Takeaway Order Karo
            </a>
            <a
              href="/menu?mode=delivery"
              className="flex items-center gap-2 rounded-full border-2 border-[#c9a227]/60 px-6 py-3 font-bold text-[#f5efe4] hover:border-[#c9a227] hover:text-[#d4af37]"
            >
              <Bike className="h-5 w-5" /> Delivery Order Karo
            </a>
          </div>
          <p className="mt-4 text-sm text-[#b8a88f]">
            Takeaway: khud counter se le jao · Delivery: ghar par pahunchega
          </p>
        </div>
      </section>

      {/* ============ 4. MENU SECTION ============ */}
      <section id="menu" className="mx-auto max-w-6xl px-4 py-16">
        <h2 className={`${playfair.className} text-center text-4xl font-extrabold text-[#2b1d12]`}>Our Menu</h2>
        <div className="mx-auto mt-4 h-1 w-14 rounded-full bg-[#c9a227]" />
        <p className="mt-3 text-center text-[#6b563e]">Har cup taaza banta hai — apni pasand chuno.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`rounded-full px-5 py-2 font-semibold ${category === c ? "bg-[#2b1d12] text-white" : "bg-white text-[#5c4632] ring-1 ring-[#e8dcc8] hover:bg-[#c9a227]/10"}`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((item) => (
            <div key={item.id} className="overflow-hidden rounded-3xl bg-white shadow-md ring-1 ring-[#e8dcc8]">
              <div className="relative">
                <img src={item.img} alt={item.name} className="h-48 w-full object-cover" />
                {item.tag && <span className="absolute left-3 top-3 rounded-full bg-[#c9a227] px-3 py-1 text-xs font-bold text-[#1c1410]">{item.tag}</span>}
              </div>
              <div className="p-4">
                <h3 className="text-lg font-bold text-[#2b1d12]">{item.name}</h3>
                <p className="mt-1 text-sm text-[#6b563e]">{item.desc}</p>
                <div className="mt-4 flex items-center justify-between">
                  <span className="text-lg font-extrabold text-[#2b1d12]">₹ {item.price}</span>
                  <button
                    onClick={() => setCart([...cart, item.id])}
                    className={`flex items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold ${cart.includes(item.id) ? "bg-[#c9a227] text-[#1c1410]" : "bg-[#2b1d12] text-white hover:bg-[#4a3220]"}`}
                  >
                    {cart.includes(item.id) ? <><Check className="h-4 w-4" /> Added</> : <><Plus className="h-4 w-4" /> Add</>}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ============ 5. FEATURES ============ */}
      <section className="bg-[#1c1410] py-16 text-[#f5efe4]">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className={`${playfair.className} text-center text-4xl font-extrabold`}>Why Abusum?</h2>
          <div className="mx-auto mt-4 h-1 w-14 rounded-full bg-[#c9a227]" />
          <div className="mt-10 grid gap-6 md:grid-cols-4">
            <div className="text-center"><Coffee className="mx-auto h-10 w-10 text-[#d4af37]" /><h3 className="mt-3 font-bold">Taaza, har dafa</h3><p className="mt-1 text-sm text-[#b8a88f]">Har cup order par banta hai — pehle se bana hua kuch nahi.</p></div>
            <div className="text-center"><Clock className="mx-auto h-10 w-10 text-[#d4af37]" /><h3 className="mt-3 font-bold">Fast Service</h3><p className="mt-1 text-sm text-[#b8a88f]">Order seedha counter par — lambi wait nahi.</p></div>
            <div className="text-center"><Bike className="mx-auto h-10 w-10 text-[#d4af37]" /><h3 className="mt-3 font-bold">Takeaway &amp; Delivery</h3><p className="mt-1 text-sm text-[#b8a88f]">Ghar par bhi, office me bhi — garam pahunchega.</p></div>
            <div className="text-center"><Wallet className="mx-auto h-10 w-10 text-[#d4af37]" /><h3 className="mt-3 font-bold">Easy UPI Payment</h3><p className="mt-1 text-sm text-[#b8a88f]">UPI, Cash ya Card — jo aasan lage.</p></div>
          </div>
        </div>
      </section>

      {/* ============ 6. CUSTOMER REVIEWS ============ */}
      <section className="mx-auto max-w-6xl px-4 py-16">
        <h2 className={`${playfair.className} text-center text-4xl font-extrabold text-[#2b1d12]`}>Customers kya kehte hain</h2>
        <div className="mx-auto mt-4 h-1 w-14 rounded-full bg-[#c9a227]" />
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {reviews.map((r, i) => (
            <div key={i} className="rounded-3xl bg-white p-6 shadow-md ring-1 ring-[#e8dcc8]">
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`h-5 w-5 ${n <= r.stars ? "fill-[#d4af37] text-[#d4af37]" : "fill-gray-200 text-gray-300"}`}
                  />
                ))}
              </div>
              <p className="mt-3 text-[#4a3826]">&ldquo;{r.comment}&rdquo;</p>
              <p className="mt-4 font-bold text-[#2b1d12]">{r.name}</p>
              <p className="text-sm text-[#9a8a76]">{r.date}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ============ 7. FOOTER ============ */}
      <footer id="contact" className="bg-[#140e0a] py-12 text-[#b8a88f]">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 md:grid-cols-4">
          <div>
            <p className="flex items-center gap-2 text-2xl font-bold text-white"><Coffee className="h-6 w-6 text-[#d4af37]" /> <span className={playfair.className}>Abusum</span></p>
            <p className="mt-3 text-sm">Chai, coffee aur snacks — taaza, garam, fast. Scan karo, order karo, enjoy karo.</p>
          </div>
          <div>
            <h4 className="font-bold text-white">Quick Links</h4>
            <ul className="mt-3 space-y-2 text-sm"><li><a href="#" className="hover:text-[#d4af37]">Home</a></li><li><a href="#menu" className="hover:text-[#d4af37]">Menu</a></li><li><a href="#how" className="hover:text-[#d4af37]">How it works</a></li></ul>
          </div>
          <div>
            <h4 className="font-bold text-white">Contact</h4>
            <ul className="mt-3 space-y-2 text-sm">
              <li className="flex items-center gap-2"><Phone className="h-4 w-4" /> +91 98765 43210</li>
              <li className="flex items-center gap-2"><MapPin className="h-4 w-4" /> Bandra West, Mumbai</li>
              <li className="flex items-center gap-2"><Clock className="h-4 w-4" /> 7 AM – 11 PM, daily</li>
            </ul>
          </div>
          <div>
            <h4 className="font-bold text-white">Opening Hours</h4>
            <p className="mt-3 text-sm">Mon – Sun: 7 AM – 11 PM</p>
          </div>
        </div>
        <p className="mt-10 text-center text-sm text-[#7d6f5c]">© 2026 Abusum Chai &amp; Coffee — All rights reserved.</p>
      </footer>
    </div>
  );
}
