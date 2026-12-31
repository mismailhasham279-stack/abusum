"use client";
import { MessageCircle } from "lucide-react";

// ---- Order card wala Chat button — unread badge ke sath ----
// Customer ka naya message aaye to laal badge par ginti aa jati hai,
// staff ko foran pata chalta hai kis table ne message bheja hai.
export default function TableChatButton({
  unreadCount,
  onClick,
  className = "",
}: {
  unreadCount: number;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`relative flex items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-4 py-2.5 text-sm font-bold text-amber-900 hover:bg-amber-50 ${className}`}
    >
      <MessageCircle className="h-5 w-5" /> Chat
      {unreadCount > 0 && (
        <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-600 px-1 text-xs font-extrabold text-white shadow">
          {unreadCount > 9 ? "9+" : unreadCount}
        </span>
      )}
    </button>
  );
}
