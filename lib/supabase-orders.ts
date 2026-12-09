// ---- Supabase orders — cross-device live orders (ABUSUM) ----
// Ye file lib/supabase.ts ke client ko reuse karti hai (chat wali file).
// Supabase keys (.env.local) na hon to har helper khamoshi se no-op karta hai —
// null / [] / false wapas, kabhi throw nahi. Is liye ye code bina Supabase ke
// bhi chalta hai: tab sab kuch localStorage se hi hota hai, jaise aaj tak tha.
//
// Table: abusum_orders (supabase-orders.sql) — id, created_at, table_number,
// mode, customer_name, customer_phone, delivery_address, items jsonb,
// total, payment_method, status (received/preparing/ready/served/paid/cancelled),
// pickup_time, order_code. Realtime ON hai — kitchen/track/counter live sunte hain.
import { supabase } from "./supabase";

export { isSupabaseConfigured } from "./supabase";

export type OrderStatus =
  | "received"
  | "preparing"
  | "ready"
  | "served"
  | "paid"
  | "cancelled";

export type OrderItem = {
  name: string;
  qty: number;
  price: number;
  img?: string;
  sugar?: string; // Cheeni — "Less" / "Extra" (menu se chuna; "Normal" default, nahi aata)
};

export type SupabaseOrder = {
  id: string;
  created_at: string;
  table_number: number | null;
  mode: string;
  customer_name: string | null;
  customer_phone: string | null;
  delivery_address: string | null;
  items: OrderItem[];
  total: number;
  payment_method: string | null;
  status: OrderStatus;
  pickup_time: string | null;
  order_code: string | null;
  instructions: string | null; // Cart wali "Special instructions" note (poore order ke liye)
};

// ---- Is device ka order — cart/counter push karte waqt save hota hai ----
// Track/payment isi id se apna order dhoondte hain.
const ORDER_ID_KEY = "abusum_supabase_order_id";
// Kitchen ne jis cancelled order ko "Remove Karo" se hataya — dobara na dikhe.
const DISMISSED_KEY = "abusum_supabase_dismissed_id";

export function getStoredOrderId(): string | null {
  try {
    return localStorage.getItem(ORDER_ID_KEY);
  } catch {
    return null;
  }
}

export function storeOrderId(id: string): void {
  try {
    localStorage.setItem(ORDER_ID_KEY, id);
  } catch {
    // ignore
  }
}

export function clearStoredOrderId(): void {
  try {
    localStorage.removeItem(ORDER_ID_KEY);
  } catch {
    // ignore
  }
}

// ---- Kitchen ne jin orders ko "Remove Karo" se hataya — dobara na dikhen ----
// (Aik se zyada ho sakte hain, is liye poora set save hota hai.)
export function getDismissedOrderIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((x): x is string => typeof x === "string"));
    }
    // Purana format — aik id seedhi likhi hui
    return new Set([raw]);
  } catch {
    return new Set();
  }
}

export function markOrderDismissed(id: string): void {
  try {
    const set = getDismissedOrderIds();
    set.add(id);
    localStorage.setItem(DISMISSED_KEY, JSON.stringify([...set]));
  } catch {
    // ignore
  }
}

// ---- SAB live orders — kitchen par aik time par unlimited dikhane ke liye ----
// Active: received / preparing / ready / served — cancelled bhi, taake kitchen
// ko "ORDER CANCELLED" warning dikhe. Paid order yahan nahi aata (wo ho gaya).
// Purana pehle (created_at ascending) — awaz bhi isi order me aati hai.
// null = network fail (purani list hi rehne do); [] = koi active order nahi.
export async function fetchActiveOrders(): Promise<SupabaseOrder[] | null> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from("abusum_orders")
      .select("*")
      .in("status", ["received", "preparing", "ready", "served", "cancelled"])
      .order("created_at", { ascending: true });
    if (error || !data) return null;
    return (data as any[])
      .map(parseOrder)
      .filter((o): o is SupabaseOrder => o !== null);
  } catch {
    return null;
  }
}

// ---- Database row ko saaf type me badlo ----
function parseOrder(row: any): SupabaseOrder | null {
  if (!row || typeof row !== "object" || typeof row.id !== "string") return null;
  const rawItems = Array.isArray(row.items) ? row.items : [];
  const items: OrderItem[] = rawItems
    .map((it: any) => ({
      name: String(it?.name || ""),
      qty: Number(it?.qty) || 1,
      price: Number(it?.price) || 0,
      img: typeof it?.img === "string" ? it.img : undefined,
      sugar: typeof it?.sugar === "string" ? it.sugar : undefined,
    }))
    .filter((it: OrderItem) => it.name);
  const s = String(row.status || "received");
  const status: OrderStatus =
    s === "preparing" || s === "ready" || s === "served" || s === "paid" || s === "cancelled"
      ? s
      : "received";
  return {
    id: row.id,
    created_at: typeof row.created_at === "string" ? row.created_at : new Date().toISOString(),
    table_number: typeof row.table_number === "number" ? row.table_number : null,
    mode: typeof row.mode === "string" ? row.mode : "dine-in",
    customer_name: typeof row.customer_name === "string" ? row.customer_name : null,
    customer_phone: typeof row.customer_phone === "string" ? row.customer_phone : null,
    delivery_address: typeof row.delivery_address === "string" ? row.delivery_address : null,
    items,
    total: Number(row.total) || 0,
    payment_method: typeof row.payment_method === "string" ? row.payment_method : null,
    status,
    pickup_time: typeof row.pickup_time === "string" ? row.pickup_time : null,
    order_code: typeof row.order_code === "string" ? row.order_code : null,
    instructions: typeof row.instructions === "string" ? row.instructions : null,
  };
}

export type CreateOrderInput = {
  tableNumber: number | null;
  mode: string;
  customerName: string | null;
  customerPhone: string | null;
  deliveryAddress: string | null;
  items: OrderItem[];
  total: number;
  pickupTime: string | null;
  orderCode: string | null;
  instructions?: string | null; // Cart se aaye to note, counter se order ho to nahi hoti
};

// ---- Naya order Supabase me daalo — cart/counter se (fire-and-forget) ----
export async function createOrder(input: CreateOrderInput): Promise<SupabaseOrder | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("abusum_orders")
      .insert({
        table_number: input.tableNumber,
        mode: input.mode,
        customer_name: input.customerName,
        customer_phone: input.customerPhone,
        delivery_address: input.deliveryAddress,
        items: input.items,
        total: input.total,
        payment_method: null,
        status: "received",
        pickup_time: input.pickupTime,
        order_code: input.orderCode,
        instructions: input.instructions ?? null,
      })
      .select()
      .single();
    if (error || !data) return null;
    return parseOrder(data);
  } catch {
    return null;
  }
}

// ---- Live order — sab se naya active order (kitchen/track/counter) ----
// Active: received / preparing / ready / served — cancelled bhi, taake kitchen
// ko "ORDER CANCELLED" warning dikhe. Paid order yahan nahi aata (wo ho gaya).
export async function fetchLatestActiveOrder(): Promise<SupabaseOrder | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("abusum_orders")
      .select("*")
      .in("status", ["received", "preparing", "ready", "served", "cancelled"])
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return null;
    return parseOrder(data);
  } catch {
    return null;
  }
}

// ---- Aik order id se parho ----
export async function fetchOrderById(id: string): Promise<SupabaseOrder | null> {
  if (!supabase || !id) return null;
  try {
    const { data, error } = await supabase
      .from("abusum_orders")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return null;
    return parseOrder(data);
  } catch {
    return null;
  }
}

// ---- Is device ka order — pehle save hua id, na ho to sab se naya active ----
export async function findCurrentOrderId(): Promise<string | null> {
  const stored = getStoredOrderId();
  if (stored) return stored;
  const latest = await fetchLatestActiveOrder();
  return latest ? latest.id : null;
}

// ---- Payment ho gayi? — method ka naam Cash/UPI/Card ho ----
// (Owner/counter jaisi normalisation: lowercase me cash/upi/card dhoondho.)
function hasKnownPayment(p: string | null): boolean {
  if (!p) return false;
  const s = p.toLowerCase();
  return s.includes("cash") || s.includes("upi") || s.includes("card");
}

// ---- Owner/counter ke liye — serve hue, paid, ya pay-first orders (sales) ----
// Served/paid hamesha; received/preparing sirf jab payment ho chuki ho —
// takeaway/delivery pay-first hote hain, is liye serve se pehle bhi owner me
// dikhne chahiye (Payment Done ke foran baad).
export async function fetchOrdersForOwner(): Promise<SupabaseOrder[]> {
  if (!supabase) return [];
  try {
    const { data, error } = await supabase
      .from("abusum_orders")
      .select("*")
      .in("status", ["received", "preparing", "ready", "served", "paid"])
      .order("created_at", { ascending: false });
    if (error || !data) return [];
    return (data as any[])
      .map(parseOrder)
      .filter((o): o is SupabaseOrder => o !== null)
      .filter(
        (o) =>
          o.status === "served" ||
          o.status === "paid" ||
          ((o.status === "received" ||
            o.status === "preparing" ||
            o.status === "ready") &&
            hasKnownPayment(o.payment_method)),
      );
  } catch {
    return [];
  }
}

// ---- Order ka status badlo (kitchen: received → preparing → ready → served) ----
export async function updateOrderStatus(id: string, status: OrderStatus): Promise<boolean> {
  if (!supabase || !id) return false;
  try {
    const { error } = await supabase.from("abusum_orders").update({ status }).eq("id", id);
    return !error;
  } catch {
    return false;
  }
}

// ---- Payment method likho (payment page: Cash/UPI/Card label) ----
export async function updateOrderPayment(id: string, paymentMethod: string): Promise<boolean> {
  if (!supabase || !id) return false;
  try {
    const { error } = await supabase
      .from("abusum_orders")
      .update({ payment_method: paymentMethod })
      .eq("id", id);
    return !error;
  } catch {
    return false;
  }
}

// ---- Live suno — abusum_orders me koi insert/update ho to foran khabar ----
// Callback ko row nahi milti — caller dobara fetch karta hai (aik hi jagah logic).
// Band karne ke liye jo function mile use call karo.
export function subscribeToLiveOrders(onChange: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel("abusum-live-orders")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "abusum_orders" },
      () => {
        onChange();
      },
    )
    .subscribe();
  return () => {
    client.removeChannel(channel);
  };
}

// ---- Supabase row ko owner/counter wali HistoryEntry shape me badlo ----
// (Owner/counter ke saare hisaab — aaj ki sale, best seller, billing —
//  entries par chalte hain, is liye shape wahi rehti hai.)
export type HistoryEntryLike = {
  id: number;
  date: string;
  time: string;
  table: number;
  mode?: string;
  customer?: string;
  items: { name: string; qty: number; price: number }[];
  total: number;
  payment: string;
  status: string;
};

export function supabaseOrderToHistoryEntry(row: SupabaseOrder): HistoryEntryLike {
  const d = new Date(row.created_at);
  return {
    id: Date.parse(row.created_at) || 0,
    date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
    time: d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
    table: row.table_number ?? 0,
    mode: row.mode,
    customer: row.customer_name || "",
    items: row.items.map((it) => ({ name: it.name, qty: it.qty, price: it.price })),
    total: row.total,
    payment: row.payment_method || "Pending",
    // Payment mil gayi ho to "Paid" — serve hua ho ya abhi na hua ho
    // (pay-first takeaway/delivery); serve hua par payment baqi ho to "Served".
    status: hasKnownPayment(row.payment_method) || row.status === "paid" ? "Paid" : "Served",
  };
}
