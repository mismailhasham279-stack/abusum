"use client";
import { useEffect, useRef, useState } from "react";
import { MessageCircle, Send, Receipt, WifiOff } from "lucide-react";
import {
  isSupabaseConfigured,
  fetchChatHistory,
  sendChatMessage,
  subscribeToTableChat,
  type ChatMessage,
} from "../lib/supabase";

// ---- ChatBox — customer aur staff dono ke liye waisa hi ----
// Table number ke hisab se chat dikhata hai. Supabase Realtime se
// naya message foran aata hai; agar realtime na chale to har 2
// second me dobara parhta hai (kitchen/track wali polling style).
// Supabase keys na hon to koi fake message nahi — saaf note dikhata hai.

// ---- Quick chips — aik tap me message (Xtrudeo wale service buttons
// ki jagah: ye button nahi, chat ke andar shortcut hain) ----
const QUICK_CHIPS = ["Water please", "Bill please", "Clean table", "Call waiter"];

export default function ChatBox({
  tableNumber,
  sender,
  senderName,
}: {
  tableNumber: number;
  sender: "customer" | "staff";
  senderName: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [showNewPill, setShowNewPill] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // User neeche ke qareeb hai ya purane message parhne upar gaya hai
  const nearBottomRef = useRef(true);
  const lastMsgIdRef = useRef<number | null>(null);
  const firstLoadRef = useRef(true);
  const forceScrollRef = useRef(false);

  const scrollToBottom = (smooth: boolean) => {
    const el = scrollRef.current;
    if (!el) return;
    try {
      el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    } catch {
      el.scrollTop = el.scrollHeight;
    }
    nearBottomRef.current = true;
    setShowNewPill(false);
  };

  // Auto-scroll SIRF jab waqai naya message aaye AUR user pehle se
  // neeche ke qareeb ho. Purane message parhne upar gaya ho to use
  // neeche nahi kheenchna — "New message" wala button dikha do.
  // (Polling har 2 second me list dobara laati hai, us par scroll nahi hoga.)
  useEffect(() => {
    if (messages.length === 0) return;
    const lastId = messages[messages.length - 1].id;
    const isNew = lastId !== lastMsgIdRef.current;
    lastMsgIdRef.current = lastId;
    if (!isNew) return;
    if (firstLoadRef.current) {
      firstLoadRef.current = false;
      scrollToBottom(false);
      return;
    }
    if (forceScrollRef.current || nearBottomRef.current) {
      forceScrollRef.current = false;
      scrollToBottom(true);
    } else {
      setShowNewPill(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages]);

  const onScrollBox = () => {
    const el = scrollRef.current;
    if (!el) return;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    nearBottomRef.current = gap <= 120;
    if (nearBottomRef.current) setShowNewPill(false);
  };

  // History + Realtime + 2 second polling fallback
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    // Table badli — nayi chat neeche se khulegi, purana pill saaf
    firstLoadRef.current = true;
    lastMsgIdRef.current = null;
    nearBottomRef.current = true;
    setShowNewPill(false);
    let alive = true;
    const load = async () => {
      const list = await fetchChatHistory(tableNumber);
      if (alive) setMessages(list);
    };
    load();
    const unsubscribe = subscribeToTableChat(tableNumber, (msg) => {
      if (!alive) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });
    const poll = setInterval(load, 2000);
    return () => {
      alive = false;
      unsubscribe();
      clearInterval(poll);
    };
  }, [tableNumber]);

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    if (!isSupabaseConfigured) {
      setError("Supabase is not connected — add the keys in .env.local first, then chat will work.");
      return;
    }
    setSending(true);
    setError("");
    const res = await sendChatMessage({
      tableNumber,
      sender,
      senderName,
      message: clean,
      kind: "text",
      billTotal: null,
    });
    setSending(false);
    if (res.ok) {
      setInput("");
      // Apna bheja hua message hamesha neeche dikhao
      forceScrollRef.current = true;
      scrollToBottom(true);
    } else setError(res.error || "Message not sent — try again.");
  };

  // ---- Supabase connect nahi hai — fake chat kabhi nahi dikhana ----
  if (!isSupabaseConfigured) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-6 text-center shadow-sm">
        <p className="flex items-center justify-center gap-2 text-lg font-bold text-amber-800">
          <WifiOff className="h-6 w-6" /> Chat is off for now
        </p>
        <p className="mt-2 text-sm text-amber-800">
          Connect Supabase — create the project, run the SQL, add the URL + anon key
          in .env.local, then restart the dev server. Real chat will work here after that.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white shadow-md">
      {/* Header */}
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amber-100">
          <MessageCircle className="h-5 w-5 text-amber-800" />
        </span>
        <div>
          <p className="font-bold">Table {tableNumber} — Chat</p>
          <p className="text-xs text-gray-500">
            {sender === "customer" ? "Talk to staff" : "Talk to customer"}
          </p>
        </div>
        <span className="ml-auto flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-700">
          <span className="h-2 w-2 rounded-full bg-green-500" /> Live
        </span>
      </div>

      {/* Messages */}
      <div className="relative">
      <div ref={scrollRef} onScroll={onScrollBox} className="h-80 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <p className="mt-10 text-center text-sm text-gray-500">
            No messages yet — write the first message!
          </p>
        ) : (
          <div className="space-y-3">
            {messages.map((m) => {
              const mine = m.sender === sender;
              // Bill card — counter ne bill chat me bheja
              if (m.kind === "bill") {
                return (
                  <div key={m.id} className="flex justify-center">
                    <div className="w-full max-w-xs rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center">
                      <Receipt className="mx-auto h-6 w-6 text-amber-600" />
                      <p className="mt-1 font-bold text-amber-900">Bill — Table {m.table_number}</p>
                      <p className="text-2xl font-extrabold text-amber-700">₹ {m.bill_total ?? 0}</p>
                      <p className="mt-1 text-xs text-amber-800">{m.message}</p>
                    </div>
                  </div>
                );
              }
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[75%] rounded-2xl px-4 py-2 ${
                      mine ? "bg-amber-800 text-white" : "bg-gray-100 text-gray-900"
                    }`}
                  >
                    <p className={`flex flex-wrap items-center gap-1.5 text-xs font-bold ${mine ? "text-amber-100" : "text-gray-500"}`}>
                      {/* Staff ko har customer message par table saaf nazar aaye */}
                      {!mine && sender === "staff" && (
                        <span className="rounded-full bg-amber-800 px-2 py-0.5 text-[11px] font-extrabold text-white">
                          Table {m.table_number}
                        </span>
                      )}
                      <span>{m.sender_name}</span>
                    </p>
                    <p className="mt-0.5">{m.message}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {showNewPill && (
        <button
          onClick={() => scrollToBottom(true)}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-800 px-4 py-1.5 text-sm font-bold text-white shadow-lg hover:bg-amber-900"
        >
          New message ↓
        </button>
      )}
      </div>

      {/* Quick chips — aik tap me message bhejo */}
      <div className="flex flex-wrap gap-2 border-t px-4 pt-3">
        {QUICK_CHIPS.map((chip) => (
          <button
            key={chip}
            onClick={() => send(chip)}
            disabled={sending}
            className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 text-sm font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Input */}
      <div className="flex gap-2 p-4">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") send(input);
          }}
          placeholder="Write a message..."
          className="flex-1 rounded-full border-2 border-gray-200 px-4 py-2.5 outline-none focus:border-amber-800"
        />
        <button
          onClick={() => send(input)}
          disabled={sending || input.trim() === ""}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-800 text-white hover:bg-amber-900 disabled:opacity-50"
          aria-label="Send"
        >
          <Send className="h-5 w-5" />
        </button>
      </div>
      {error && <p className="px-4 pb-4 text-sm font-bold text-red-600">{error}</p>}
    </div>
  );
}
