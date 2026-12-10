"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChefHat, Clock, Flame, Check, BellRing, Bell, Trash2, Volume2, VolumeX, Timer, AlertTriangle, Droplets, Sparkles, Receipt, LayoutDashboard } from "lucide-react";
import ChatBox from "../../components/ChatBox";
import { isSupabaseConfigured } from "../../lib/supabase";
import {
  fetchActiveOrders,
  getDismissedOrderIds,
  markOrderDismissed,
  subscribeToLiveOrders,
  updateOrderStatus,
  type SupabaseOrder,
} from "../../lib/supabase-orders";
import {
  fetchActiveServiceRequests,
  resolveServiceRequest,
  subscribeToServiceRequests,
} from "../../lib/supabase-requests";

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

// ---- Aik live order ka view — kitchen screen par har order ka apna card ----
// (Supabase row ho ya local fallback — card ko yehi shape chahiye.)
type LiveView = {
  key: string;
  rowId: string | null; // Supabase row id — local fallback ke liye null
  table: number;
  mode: OrderMode;
  customer: Customer;
  items: { name: string; qty: number; sugar?: string }[];
  fullItems: { name: string; qty: number; price: number; sugar?: string }[];
  payment: string | null;
  status: LiveStatus;
  cancelled: boolean;
  createdAt: number; // ms — countdown + "X min ago" ke liye
  prepStart: number | null;
  prepEnd: number | null;
  instructions: string | null; // Cart wali "Special instructions" note
};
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
function readCartFull(): { name: string; qty: number; price: number; sugar?: string }[] | null {
  try {
    const raw = localStorage.getItem(PLACED_KEY); // SIRF placed order — shopping cart kitchen ko kabhi nahi dikhna chahiye
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.map((it: { name: string; qty: number; price: number; sugar?: string }) => ({
      name: String(it.name || ""),
      qty: Number(it.qty) || 1,
      price: Number(it.price) || 0,
      sugar: typeof it.sugar === "string" ? it.sugar : undefined,
    }));
  } catch {
    return null;
  }
}

// Placed order ki "Special instructions" note (cart se aati hai)
function readPlacedInstructions(): string | null {
  try {
    return localStorage.getItem("abusum_order_instructions") || null;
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

// ---- Supabase order serve ho gaya — us ki row se history record banao ----
// (Kitchen doosre device par ho to localStorage cart nahi milta — row me hi
// items + price + payment sab kuch hai.)
function recordHistoryFromRow(view: LiveView) {
  try {
    const total = view.fullItems.reduce((s, it) => s + (Number(it.price) || 0) * it.qty, 0);
    const now = new Date();
    const entry = {
      id: Date.now(),
      date: now.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
      time: now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      table: view.table,
      mode: view.mode,
      customer: view.customer.name,
      items: view.fullItems.map((it) => ({ name: it.name, qty: it.qty, price: Number(it.price) || 0 })),
      total,
      payment: view.payment || "Pending",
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

// ---- Bolne ki queue — aik ke baad aik, kabhi beech me kaat-ti nahi ----
// Pehle order ki awaz poori ho, phir dosre ki — is liye har message queue me
// jata hai. (Purana speakText speechSynthesis.cancel() karta tha — dosra order
// aate hi pehli awaz kat jati thi. Ab aisa nahi hota.)
// Awaz ka order: 1) ElevenLabs MP3 file (public/sounds/ me ho to) — sab se
// achi awaz, foran bajti hai. 2) Na mile to browser ki apni awaz (fallback).
type VoiceMsg = { dev: string; rom: string; beep: boolean; audioCandidates?: string[] };
let voiceQueue: VoiceMsg[] = [];
let voiceBusy = false;
let voiceWaiting = false;
let currentAudio: HTMLAudioElement | null = null;

// ---- Browser ki awaz se bolo (MP3 na mile to fallback) ----
// tries: voices load hone ka wait sirf 3 dafa (taqreeban 2.4 second) — us ke baad
// is awaz ko chhor do aur queue ko aage badhao. Warna aik awaz (jis ki voices
// kabhi load na hon) poori queue ko hamesha ke liye rok deti hai — na Test Awaz
// bajti hai, na naye orders ki awaz aati hai.
function speakUtterance(msg: VoiceMsg, onDone: () => void, tries = 0) {
  try {
    const voices = cachedVoices.length > 0 ? cachedVoices : window.speechSynthesis.getVoices();
    if (voices.length === 0) {
      // Voices abhi load nahi hui — thora ruko, phir dobara koshish karo
      // (Pehle event AUR timeout dono retry karte thay — pehli awaz do dafa bolti thi.
      // Ab sirf aik retry: jo pehle aaye — voices load ho ya 800ms guzar jaye.)
      if (tries >= 3) {
        // 3 dafa wait kar liya, voices phir bhi nahi aayi — is awaz ko chhoro,
        // queue ko aage badhao (warna sab awazein hamesha ke liye ruk jati hain)
        onDone();
        return;
      }
      if (!voiceWaiting) {
        voiceWaiting = true;
        let retried = false;
        const retry = () => {
          if (retried) return;
          retried = true;
          voiceWaiting = false;
          speakUtterance(msg, onDone, tries + 1);
        };
        window.speechSynthesis.addEventListener("voiceschanged", retry, { once: true });
        setTimeout(retry, 800);
      }
      return;
    }
    const voice = pickSoftFemaleVoice();
    const isHindi = voice !== null && voice.lang.toLowerCase().startsWith("hi");
    const u = new SpeechSynthesisUtterance(isHindi ? msg.dev : msg.rom);
    u.lang = "hi-IN";
    u.rate = 0.9; // halki slow — naram lage
    u.pitch = 1.15; // halki unchi — female jaisi naram
    u.volume = 1;
    if (voice) u.voice = voice;
    u.onend = onDone;
    u.onerror = onDone;
    window.speechSynthesis.speak(u);
  } catch {
    onDone();
  }
}

// ---- MP3 files aik ke baad aik try karo — pehli jo mile, wahi bajegi ----
function playAudioChain(msg: VoiceMsg, idx: number) {
  const list = msg.audioCandidates || [];
  if (idx >= list.length) {
    // Koi MP3 nahi mili — browser ki awaz se bolo
    speakUtterance(msg, () => {
      voiceQueue.shift();
      voiceBusy = false;
      processVoiceQueue();
    });
    return;
  }
  try {
    const audio = new Audio(encodeURI(list[idx])); // naam me space hai ("TABLE FIVE.mp3") — encode karo
    currentAudio = audio; // chalte hue delete na ho
    // 404 par error event AUR play() ka reject DONO aate hain — bina guard ke chain
    // do dafa chalti hai (aik hi MP3 do dafa bajti, ya browser awaz do dafa bolti).
    let settled = false;
    const next = () => {
      if (settled) return;
      settled = true;
      playAudioChain(msg, idx + 1);
    };
    const done = () => {
      if (settled) return;
      settled = true;
      voiceQueue.shift();
      voiceBusy = false;
      processVoiceQueue();
    };
    audio.onended = done;
    audio.onerror = next;
    if (idx === 0 && msg.beep) playBeep();
    audio.play().catch(next);
  } catch {
    playAudioChain(msg, idx + 1);
  }
}

function processVoiceQueue() {
  try {
    if (voiceBusy || voiceQueue.length === 0) return;
    const msg = voiceQueue[0];
    voiceBusy = true;
    if (msg.audioCandidates && msg.audioCandidates.length > 0) {
      playAudioChain(msg, 0);
      return;
    }
    if (msg.beep) playBeep();
    speakUtterance(msg, () => {
      voiceQueue.shift();
      voiceBusy = false;
      processVoiceQueue();
    });
  } catch {
    voiceBusy = false;
  }
}

// ---- Bolna — Hindi voice ho to Devanagari, warna Roman Hindi (naram, halki raftaar) ----
function speakText(devanagari: string, roman: string, audioCandidates?: string[]) {
  voiceQueue.push({ dev: devanagari, rom: roman, beep: false, audioCandidates });
  processVoiceQueue();
}

// ---- VOICE folder ki MP3 files — naam me number lafz me hai (ONE, TWO...) ----
// Ismail ne files public/VOICE me rakhi hain: "TABLE FIVE.mp3", "PANI TABLE
// FIVE.mp3", "COME TABLE FIVE.mp3", "TABLE SAAF FIVE.mp3" (Table 1–10).
const NUM_WORDS = ["", "ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN"];
const tableWord = (t: number) => (t >= 1 && t <= 10 ? NUM_WORDS[t] : String(t));
const voicePath = (name: string) => `/VOICE/${name}.mp3`;

function speakOrder(table: number, mode: OrderMode) {
  // Pehle VOICE folder ki MP3 try karo (table wali, phir generic) — na mile to browser ki awaz.
  // Dine-in: "TABLE FIVE.mp3" (Table 1–10); "TABEL" wali galat spelling bhi try hoti hai.
  const candidates =
    mode === "takeaway"
      ? [voicePath("TAKEAWAY ORDER"), voicePath("NEW ORDER")]
      : mode === "delivery"
        ? [voicePath("DELIVERY ORDER"), voicePath("NEW ORDER")]
        : [voicePath(`TABLE ${tableWord(table)}`), voicePath(`TABEL ${tableWord(table)}`), voicePath("NEW ORDER")];
  const dev =
    mode === "takeaway"
      ? "टेकअवे का नया ऑर्डर आया है"
      : mode === "delivery"
        ? "डिलीवरी का नया ऑर्डर आया है"
        : `टेबल ${table} का नया ऑर्डर आया है`;
  const rom =
    mode === "takeaway"
      ? "Takeaway ka naya order aaya hai"
      : mode === "delivery"
        ? "Delivery ka naya order aaya hai"
        : `Table ${table} ka naya order aaya hai`;
  voiceQueue.push({ dev, rom, beep: true, audioCandidates: candidates });
  processVoiceQueue();
}

// ---- Service request ki awaz — Pani / Bill / Table saaf / Waiter ko bulao ----
function speakRequest(table: number, type: ServiceType) {
  // Service request ki MP3 bhi VOICE folder se — na mile to browser ki awaz.
  // "BILL TABLE FIVE.mp3" abhi nahi bani — ban jaye to khud bajne lagegi.
  const w = tableWord(table);
  if (type === "water") speakText(`टेबल ${table} को पानी चाहिए`, `Table ${table} ko pani chahiye`, [voicePath(`PANI TABLE ${w}`)]);
  else if (type === "bill") speakText(`टेबल ${table} का बिल चाहिए`, `Table ${table} ka bill chahiye`, [voicePath(`BILL TABLE ${w}`)]);
  // 2 files ke naam me ".mp3" se pehle space hai ("COME TABLE THREE .mp3",
  // "TABLE SAAF ONE .mp3") — dono spelling try karo, rename ki zaroorat nahi.
  else if (type === "come") speakText(`टेबल ${table} पर वेटर को बुलाया है`, `Table ${table} par waiter ko bulaya hai`, [voicePath(`COME TABLE ${w}`), voicePath(`COME TABLE ${w} `)]);
  else speakText(`टेबल ${table} की टेबल साफ़ करनी है`, `Table ${table} ki table saaf karni hai`, [voicePath(`TABLE SAAF ${w}`), voicePath(`TABLE SAAF ${w} `)]);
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
  instructions,
}: {
  title: string;
  table: number;
  items: { name: string; qty: number; sugar?: string }[];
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
  instructions?: string | null;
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

      {/* ---- Items — naam bara aur saaf, taake aik nazar me pata chale konsi chai hai ---- */}
      {/* Har item apni line par: naam upar, cheeni ka chip us ke neeche — kuch bhi ghusa hua nahi lagta */}
      <ul className="mt-4 space-y-2">
        {items.map((it, i) => (
          <li key={i} className="flex items-start justify-between gap-3 border-b border-gray-100 pb-2">
            <div className="min-w-0">
              <p className="text-base font-bold leading-snug">{it.name}</p>
              {it.sugar && it.sugar !== "Normal" && (
                <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-xs font-extrabold text-amber-800">
                  Sugar: {it.sugar}
                </span>
              )}
            </div>
            <span className="shrink-0 text-base font-extrabold">× {it.qty}</span>
          </li>
        ))}
      </ul>

      {/* ---- Special instructions — customer ne cart me likhi ho to yahan saaf dikhe ---- */}
      {instructions && (
        <div className="mt-3 rounded-xl bg-amber-50 px-3 py-2">
          <p className="text-xs font-extrabold uppercase tracking-wide text-amber-700">Kitchen Note</p>
          <p className="mt-0.5 text-sm font-bold leading-snug text-amber-900">{instructions}</p>
        </div>
      )}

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
type ServiceType = "water" | "bill" | "clean" | "come";
type ServiceRequest = { id: number | string; table: number; type: ServiceType; time: string };
const SERVICE_KEY = "abusum_service_requests";
const SERVICE_LABELS: Record<ServiceType, string> = {
  water: "Pani chahiye",
  bill: "Bill chahiye",
  clean: "Table saaf karo",
  come: "Waiter ko bulao",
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

export default function KitchenPage() {
  // ---- Timers har second update hon — warna ghadi ruk jayegi ----
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // ---- Live orders — SAB active orders (aik time par unlimited) ----
  const [liveViews, setLiveViews] = useState<LiveView[]>([]);
  // Supabase se naya order aate hi screen foran update ho — sync ke baad refresh turant chale
  const [sbTick, setSbTick] = useState(0);

  // ---- Supabase live orders — doosre device ke orders bhi yahan dikhen ----
  // Supabase connect na ho to sbOrdersRef khaali rehta hai aur neeche localStorage hi chalta hai.
  const sbOrdersRef = useRef<SupabaseOrder[]>([]);
  // Har order ki awaz — aik dafa (pehle aaya pehle bola, queue me)
  const announcedIdsRef = useRef<Set<string>>(new Set());
  // Har order ka timer — kab aaya / preparing kab shuru / ready kab hua (order id ke hisab se)
  const prepTimersRef = useRef<Map<string, { since: number | null; start: number | null; end: number | null }>>(new Map());
  // Serve + payment pata ho to aik dafa "paid" mark karo — dobara update mat bhejo
  const paidMarkedRef = useRef<Set<string>>(new Set());
  // Countdown alarm — har order ke liye aik dafa (warned / timeup)
  const warnedIdsRef = useRef<Set<string>>(new Set());
  const timeupIdsRef = useRef<Set<string>>(new Set());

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
  const knownRequestIdsRef = useRef<Set<number | string>>(new Set());
  useEffect(() => {
    let alive = true;
    const refresh = async () => {
      const rows = await fetchActiveServiceRequests();
      if (!alive) return;
      if (rows === null) {
        // Supabase nahi — localStorage wali purani list
        const list = readServiceRequests();
        handleFreshRequests(list);
        setServiceRequests(list);
        setServedToday(readServedToday());
        return;
      }
      const list: ServiceRequest[] = rows.map((r) => ({
        id: r.id,
        table: r.table_number,
        type: (r.type === "water" || r.type === "bill" || r.type === "clean" || r.type === "come"
          ? r.type
          : "water") as ServiceType,
        time: new Date(r.created_at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
      }));
      handleFreshRequests(list);
      setServiceRequests(list);
      setServedToday(readServedToday());
    };
    // Nayi request aayi? — upar notification + awaz
    // (Kitchen khulte hi pending request ho to us ki bhi khabar do — staff ne dekhi nahi)
    const handleFreshRequests = (list: ServiceRequest[]) => {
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    // Beep + bolna — speakOrder ke andar queue me (aik ke baad aik)
    speakOrder(table, mode);
  };

  // ---- Supabase se SAB live orders suno — realtime + har 1 second poll (backup) ----
  useEffect(() => {
    let alive = true;
    const sync = async () => {
      const rows = await fetchActiveOrders();
      if (!alive) return;
      // Network fail ho to purani list hi rehne do (screen khaali nahi hogi)
      if (rows === null) return;
      const dismissed = getDismissedOrderIds();
      sbOrdersRef.current = rows.filter((r) => !dismissed.has(r.id));
    };
    // Har sync ke baad refresh turant chalao — 1 second ka wait khatam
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

  // ---- Live orders har 1 second me dobara parho (poll) ----
  // Supabase se SAB active orders aate hain (unlimited) — localStorage fallback
  // (Supabase band ho to) sirf aik order dikhata hai, jaise pehle tha.
  useEffect(() => {
    const refresh = () => {
      try {
        const rows = sbOrdersRef.current;
        if (rows.length > 0) {
          // ---- Supabase rows — har aik ka apna view (card) ----
          const views: LiveView[] = [];
          for (const row of rows) {
            const mode: OrderMode = row.mode === "takeaway" || row.mode === "delivery" ? row.mode : "dine-in";
            const status: LiveStatus =
              row.status === "cancelled" ? "received" : row.status === "paid" ? "served" : row.status;
            const timers = prepTimersRef.current.get(row.id) || { since: null, start: null, end: null };
            if (timers.since === null) {
              const t = Date.parse(row.created_at);
              timers.since = Number.isFinite(t) ? t : Date.now();
            }
            if (status === "preparing" && timers.start === null) timers.start = Date.now();
            if (status === "ready") {
              if (timers.start === null) timers.start = Date.now();
              if (timers.end === null) timers.end = Date.now();
            }
            if (status === "received") {
              timers.start = null;
              timers.end = null;
            }
            prepTimersRef.current.set(row.id, timers);
            views.push({
              key: row.id,
              rowId: row.id,
              table: row.table_number ?? 5,
              mode,
              customer: {
                name: row.customer_name || "",
                phone: row.customer_phone || "",
                address: row.delivery_address || "",
                area: "",
                pickupTime: row.pickup_time || "20",
              },
              items: row.items.map((it) => ({ name: it.name, qty: it.qty, sugar: it.sugar })),
              fullItems: row.items.map((it) => ({ name: it.name, qty: it.qty, price: it.price, sugar: it.sugar })),
              payment: row.payment_method,
              status,
              cancelled: row.status === "cancelled",
              createdAt: timers.since,
              prepStart: timers.start,
              prepEnd: timers.end,
              instructions: row.instructions ?? null,
            });
            // Serve ho gaya aur payment pata hai (pehle pay hua tha) — paid mark karo (aik dafa)
            if (row.status === "served" && row.payment_method && !paidMarkedRef.current.has(row.id)) {
              paidMarkedRef.current.add(row.id);
              updateOrderStatus(row.id, "paid");
            }
          }
          setLiveViews(views);
          // ---- Naye orders aaye? — pehle aaya pehle bola (queue me, aik ke baad aik) ----
          const fresh = rows.filter((r) => r.status === "received" && !announcedIdsRef.current.has(r.id));
          if (fresh.length > 0) {
            for (const r of fresh) announcedIdsRef.current.add(r.id);
            const first = fresh[0];
            const fmode: OrderMode = first.mode === "takeaway" || first.mode === "delivery" ? first.mode : "dine-in";
            showToast(
              fresh.length > 1
                ? `${fresh.length} naye orders aaye`
                : fmode === "takeaway"
                  ? "Naya order aaya — Takeaway"
                  : fmode === "delivery"
                    ? "Naya order aaya — Delivery"
                    : `Naya order aaya — Table ${first.table_number ?? 5}`,
              "order"
            );
            if (soundOnRef.current) {
              for (const r of fresh) {
                const m: OrderMode = r.mode === "takeaway" || r.mode === "delivery" ? r.mode : "dine-in";
                speakOrder(r.table_number ?? 5, m);
              }
            }
          }
          prevLiveRef.current = views.length > 0;
          prevPlacedAtRef.current = "";
        } else {
          // ---- Local fallback — aik order (Supabase band ho to) ----
          const localItems = readCartItems();
          const localTable = readTable();
          const localMode = readMode();
          const localCustomer = readCustomer();
          let s = readStatus();
          // Cart me order hai aur status abhi tak nahi bana — to "received" se shuru karo
          if (localItems && localItems.length > 0 && !s) {
            s = "received";
            localStorage.setItem(STATUS_KEY, s);
          }
          // Customer ne order cancel kiya? (tracking page se "cancelled" flag)
          let cancelled = false;
          try {
            cancelled = localStorage.getItem(CANCELLED_KEY) === "true";
          } catch {
            // ignore
          }
          // Order poora ho gaya (served) aur payment bhi ho gayi — cart khud clear kar do, agla order fresh
          if (s === "served" && !cancelled) {
            try {
              if (localStorage.getItem("abusum_paid") === "true") {
                localStorage.removeItem("abusum_paid");
                localStorage.removeItem(STATUS_KEY);
                localStorage.removeItem(PLACED_KEY);
                localStorage.removeItem(CART_KEY);
                localStorage.removeItem(CANCELLED_KEY);
                localStorage.removeItem("abusum_order_placed_at");
                setLiveViews([]);
                prevLiveRef.current = false;
                prevPlacedAtRef.current = "";
                return;
              }
            } catch {
              // ignore
            }
          }
          if (localItems && localItems.length > 0 && s) {
            const timers = prepTimersRef.current.get("local") || { since: null, start: null, end: null };
            let placedAt = "";
            try {
              placedAt = localStorage.getItem("abusum_order_placed_at") || "";
            } catch {
              // ignore
            }
            if (timers.since === null) {
              const t = Date.parse(placedAt);
              timers.since = Number.isFinite(t) ? t : Date.now();
            }
            if (s === "preparing" && timers.start === null) timers.start = Date.now();
            if (s === "ready") {
              if (timers.start === null) timers.start = Date.now();
              if (timers.end === null) timers.end = Date.now();
            }
            if (s === "received") {
              timers.start = null;
              timers.end = null;
            }
            prepTimersRef.current.set("local", timers);
            const full = readCartFull();
            setLiveViews([
              {
                key: "local",
                rowId: null,
                table: localTable,
                mode: localMode,
                customer: localCustomer,
                items: localItems.map((it) => ({ name: it.name, qty: it.qty, sugar: (it as any).sugar })),
                fullItems: full || localItems.map((it) => ({ name: it.name, qty: it.qty, price: 0, sugar: (it as any).sugar })),
                payment: null,
                status: s,
                cancelled,
                createdAt: timers.since,
                prepStart: timers.start,
                prepEnd: timers.end,
                instructions: readPlacedInstructions(),
              },
            ]);
            // ---- Naya order aaya? — SIRF Place Order ki nayi nishani (placedAt) ya pehli dafa dikha ----
            // (Table number ya quantity badalne se kabhi awaz nahi aani chahiye — wo order nahi hai)
            // Supabase on ho to yahan NA bolo — row aate hi upar wali Supabase branch
            // aik dafa bolegi. Warna aik hi order do dafa bolta hai (pehle local, phir row).
            const hadLive = prevLiveRef.current;
            const isNewOrder =
              s === "received" && ((placedAt !== "" && placedAt !== prevPlacedAtRef.current) || !hadLive);
            if (isNewOrder && !isSupabaseConfigured) {
              alertNewOrder(localTable, localMode);
            }
            prevLiveRef.current = true;
            prevPlacedAtRef.current = placedAt;
          } else {
            setLiveViews([]);
            prevLiveRef.current = false;
            prevPlacedAtRef.current = "";
          }
        }
      } catch {
        // localStorage na chale to sample orders hi dikhao
      }
    };
    refresh();
    const id = setInterval(refresh, 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sbTick]);

  // ---- Live orders aaye to chat bhi naye order ki table par chala jaye ----
  // (Manual table select tab bhi rehta hai — live table tab badalti hai jab order badle.)
  const newestView = liveViews.length > 0 ? liveViews[liveViews.length - 1] : null;
  useEffect(() => {
    if (newestView) setChatTable(newestView.table);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveViews]);

  // ---- Aik order ka status badlo — tracking page par bhi waisa hi dikhega ----
  const setOrderStatus = (view: LiveView, s: LiveStatus) => {
    if (view.rowId) {
      // Supabase row update karo — customer ki tracking par bhi status badle
      updateOrderStatus(view.rowId, s);
      // Screen foran update — agle sync ka wait nahi
      sbOrdersRef.current = sbOrdersRef.current.map((r) => (r.id === view.rowId ? { ...r, status: s } : r));
      setSbTick((t) => t + 1);
    } else {
      try {
        localStorage.setItem(STATUS_KEY, s);
      } catch {
        // localStorage na chale to bhi screen par dikhao
      }
      setSbTick((t) => t + 1);
    }
  };

  // ---- Aik order ka agla step — Start Preparing / Ready Karo / Serve Karo / Remove ----
  const nextFor = (view: LiveView) => {
    if (view.status === "received") setOrderStatus(view, "preparing");
    else if (view.status === "preparing") setOrderStatus(view, "ready");
    else if (view.status === "ready") {
      // ---- Serve Karo — pehle history me record save karo, phir status badlo ----
      if (view.rowId) recordHistoryFromRow(view);
      else {
        const full = readCartFull();
        if (full && full.length > 0) recordHistory(view.table, full, view.mode, view.customer.name);
      }
      setOrderStatus(view, "served");
    } else removeView(view);
  };

  // ---- Aik order hatado — Remove dabane par (serve ke baad ya cancel ke baad) ----
  const removeView = (view: LiveView) => {
    if (view.rowId) {
      // Supabase row ho to us ko band karo: served + payment pata ho to "paid",
      // serve se pehle ka order ho to "cancelled" (sale nahi banti). Dismiss bhi
      // karo taake ye row dobara live screen par na aaye.
      const row = sbOrdersRef.current.find((r) => r.id === view.rowId);
      if (row) {
        if (row.status === "served" && row.payment_method) {
          updateOrderStatus(row.id, "paid");
        } else if (row.status !== "served" && row.status !== "cancelled" && row.status !== "paid") {
          updateOrderStatus(row.id, "cancelled");
        }
      }
      markOrderDismissed(view.rowId);
      sbOrdersRef.current = sbOrdersRef.current.filter((r) => r.id !== view.rowId);
      announcedIdsRef.current.delete(view.rowId);
      prepTimersRef.current.delete(view.rowId);
      paidMarkedRef.current.delete(view.rowId);
      warnedIdsRef.current.delete(view.key);
      timeupIdsRef.current.delete(view.key);
      setSbTick((t) => t + 1);
    } else {
      // Local order — keys saaf karo, agla order fresh shuru hoga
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
      setLiveViews([]);
      prevLiveRef.current = false;
      prevPlacedAtRef.current = "";
    }
  };

  // ---- Sab live orders clear karo — Clear button (test saaf se shuru karne ke liye) ----
  const clearAllLiveOrders = () => {
    for (const view of liveViews) {
      if (view.rowId) {
        const row = sbOrdersRef.current.find((r) => r.id === view.rowId);
        if (row) {
          if (row.status === "served" && row.payment_method) {
            updateOrderStatus(row.id, "paid");
          } else if (row.status !== "served" && row.status !== "cancelled" && row.status !== "paid") {
            updateOrderStatus(row.id, "cancelled");
          }
        }
        markOrderDismissed(view.rowId);
      }
    }
    sbOrdersRef.current = [];
    announcedIdsRef.current.clear();
    prepTimersRef.current.clear();
    paidMarkedRef.current.clear();
    warnedIdsRef.current.clear();
    timeupIdsRef.current.clear();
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
    setLiveViews([]);
    prevLiveRef.current = false;
    prevPlacedAtRef.current = "";
  };

  // ---- Har order ka 15-minute countdown alarm — 1 minute se kam bache ya time khatm ho ----
  // Har order ke liye aik dafa bajao (pehle wale order ki alarm dosre ko nahi rokti).
  useEffect(() => {
    if (!soundOnRef.current) return;
    for (const v of liveViews) {
      if (v.status === "served" || v.cancelled) continue;
      const remaining = ORDER_LIMIT_MS - (now - v.createdAt);
      if (remaining <= 0) {
        if (!timeupIdsRef.current.has(v.key)) {
          timeupIdsRef.current.add(v.key);
          playAlarm();
        }
      } else if (remaining < 60000) {
        if (!warnedIdsRef.current.has(v.key)) {
          warnedIdsRef.current.add(v.key);
          playAlarm();
        }
      }
    }
  }, [now, liveViews]);

  // ---- Aik order ka naam — banner + card ke liye (mode ke hisab se) ----
  const labelFor = (view: LiveView) =>
    view.mode === "takeaway"
      ? "Takeaway order"
      : view.mode === "delivery"
        ? "Delivery order"
        : `Table ${view.table} ka order`;

  // ---- 5 minute se zyada ho gaya? Laal chip + upar laal banner (har order ke liye) ----
  const overdue: string[] = [];
  for (const v of liveViews) {
    if (v.status === "served" || v.cancelled) continue;
    const elapsed = v.prepStart === null ? 0 : (v.prepEnd ?? now) - v.prepStart;
    if (elapsed > OVERDUE_MS) overdue.push(labelFor(v));
  }

  // ---- "X min ago" — order kab aaya tha ----
  const timeFor = (createdAt: number) => {
    const mins = Math.floor((Date.now() - createdAt) / 60000);
    return mins < 1 ? "Abhi aaya — just now" : `${mins} min ago`;
  };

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
                // Beep speakOrder ke andar queue me bajti hai (double beep nahi)
                speakOrder(newestView ? newestView.table : 5, newestView ? newestView.mode : "dine-in");
              }}
              className="flex items-center gap-2 rounded-full bg-amber-800 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-900"
              title="Awaz check karo — beep bajegi aur order bol kar batayegi"
            >
              <Volume2 className="h-5 w-5" /> Test Awaz
            </button>
            {/* ---- Clear — SAB live orders khatam karo (test saaf se shuru karne ke liye) ---- */}
            <button
              onClick={() => {
                clearAllLiveOrders();
                showToast("Sab live orders clear kar diye", "order");
              }}
              className="flex items-center gap-2 rounded-full bg-gray-800 px-4 py-2 text-sm font-semibold text-gray-300 hover:bg-gray-700"
              title="Sab live orders khatam karo — naya test saaf se shuru karo"
            >
              <Trash2 className="h-5 w-5" /> Clear
            </button>
            <p className="flex items-center gap-2 rounded-full bg-gray-800 px-4 py-2 text-sm font-semibold">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-500 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-green-500" />
              </span>
              LIVE · {liveViews.length > 0 ? `${liveViews.length} order${liveViews.length > 1 ? "s" : ""}` : "Koi order nahi"}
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
                              ) : r.type === "come" ? (
                                <Bell className="h-5 w-5" />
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
            LIVE — Customer ke orders
            {liveViews.length > 0 && (
              <span className="rounded-full bg-amber-800 px-3 py-0.5 text-sm font-extrabold text-white">
                {liveViews.length}
              </span>
            )}
          </p>
          <p className="mb-3 text-sm font-semibold text-gray-500">Aaj serve hue: {servedToday} orders</p>
          {liveViews.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {liveViews.map((view) =>
                view.cancelled ? (
                  <div key={view.key} className="rounded-2xl border-2 border-red-500 bg-red-50 p-4 shadow-md">
                    <p className="text-xl font-extrabold text-red-700">⚠️ ORDER CANCELLED</p>
                    <p className="mt-1 text-2xl font-extrabold text-amber-800">
                      {view.mode === "takeaway"
                        ? "Takeaway"
                        : view.mode === "delivery"
                          ? "Delivery"
                          : `Table ${view.table}`}
                    </p>
                    {view.customer.name && (
                      <p className="mt-1 font-bold">
                        {view.customer.name} · {view.customer.phone}
                      </p>
                    )}
                    <ul className="mt-4 space-y-2">
                      {view.items.map((it, i) => (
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
                      onClick={() => removeView(view)}
                      className="mt-4 w-full rounded-full bg-red-600 px-4 py-3 text-base font-bold text-white"
                    >
                      Remove Karo
                    </button>
                  </div>
                ) : (
                  <OrderCard
                    key={view.key}
                    title="Customer ka order"
                    table={view.table}
                    items={view.items}
                    time={timeFor(view.createdAt)}
                    step={view.status === "received" ? 0 : view.status === "preparing" ? 1 : view.status === "ready" ? 2 : 3}
                    badge={{ label: liveLabelFor(view.status, view.mode), color: LIVE_BADGE[view.status] }}
                    highlight
                    onNext={() => nextFor(view)}
                    note={
                      view.status === "served"
                        ? view.mode === "takeaway"
                          ? "Picked Up — customer order le gaya. Record History me save ho gaya."
                          : view.mode === "delivery"
                            ? "Delivered — order ghar par pahunch gaya. Record History me save ho gaya."
                            : "Serve ho gaya — customer kha raha hai, ab Pay Bill karega. Record History me save ho gaya."
                        : undefined
                    }
                    stations={stationsFor(view.items)}
                    elapsedMs={view.prepStart === null ? 0 : (view.prepEnd ?? now) - view.prepStart}
                    mode={view.mode}
                    customer={view.customer}
                    countdownMs={view.status === "served" ? null : ORDER_LIMIT_MS - (now - view.createdAt)}
                    instructions={view.instructions}
                  />
                )
              )}
            </div>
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
