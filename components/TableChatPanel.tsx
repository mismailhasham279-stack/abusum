"use client";
import { X } from "lucide-react";
import ChatBox from "./ChatBox";

// ---- Table chat panel — order card ke Chat button se khulta hai ----
// Chat page ke neeche alag section nahi hai; jis table ke card par
// click karo, usi table ki chat yahan upar panel me khul jati hai.
// Bahir (kaale hisse par) click ya X dabao to band, orders wapas.
export default function TableChatPanel({
  tableNumber,
  senderName,
  onClose,
}: {
  tableNumber: number;
  senderName: string;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-label={`Table ${tableNumber} chat`}
    >
      <div
        className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          aria-label="Close chat"
          className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 font-bold text-gray-700 shadow-sm hover:bg-gray-200"
        >
          <X className="h-5 w-5" />
        </button>
        <ChatBox tableNumber={tableNumber} sender="staff" senderName={senderName} />
      </div>
    </div>
  );
}
