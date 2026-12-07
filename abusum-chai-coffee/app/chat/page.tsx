"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  MessageCircle,
} from "lucide-react";
import ChatBox from "../../components/ChatBox";

// ---- Customer chat — ?table=N se table number ----
// Customer yahan se staff ko message karta hai — bill, pani,
// ya kuch aur chahiye ho. Chat Supabase Realtime se chalti hai.
function ChatPageContent() {
  const params = useSearchParams();
  const t = parseInt(params.get("table") || "", 10);
  const tableNum = Number.isFinite(t) && t > 0 ? t : 5;

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* ============ NAVBAR ============ */}
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-amber-800">
            <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-10 w-10 rounded-full object-cover" /> Abusum
          </Link>
          <Link
            href={`/track?table=${tableNum}`}
            className="flex items-center gap-1 font-semibold hover:text-amber-800"
          >
            <ArrowLeft className="h-5 w-5" /> Wapas Tracking
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        <div className="mb-6 text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
            <MessageCircle className="h-8 w-8 text-amber-800" />
          </span>
          <h1 className="mt-4 text-3xl font-extrabold">Staff se baat karo</h1>
          <p className="mt-1 text-gray-600">
            Table {tableNum} — bill, pani, ya kuch aur chahiye? Seedha message karo.
          </p>
        </div>

        <ChatBox tableNumber={tableNum} sender="customer" senderName={`Table ${tableNum}`} />

        <p className="mt-6 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">
          Staff ka jawab yahin aayega — page band mat karo, message aate hi dikh jayega.
        </p>
      </main>
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center font-bold">Chat khul raha hai...</p>}>
      <ChatPageContent />
    </Suspense>
  );
}
