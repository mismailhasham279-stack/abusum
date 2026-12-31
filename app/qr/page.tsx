"use client";
import { QRCodeSVG } from "qrcode.react";
import { QrCode, Printer } from "lucide-react";

// LIVE website ka link — QR code isi ko kholta hai (Cloudflare Pages demo link)
const SITE_URL = "https://abusum.vercel.app";

const TABLES = [1, 2, 3, 4, 5, 6, 7, 8];

export default function TablesPage() {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4">
        <p className="flex items-center gap-2 text-xl font-bold text-amber-800 sm:text-2xl">
          <QrCode className="h-7 w-7 shrink-0" /> Table QR Codes
        </p>
        <button
          onClick={() => window.print()}
          className="flex min-h-[44px] items-center gap-2 rounded-full bg-amber-800 px-4 py-2 font-semibold text-white hover:bg-amber-900"
        >
          <Printer className="h-5 w-5" /> Print All
        </button>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-14">
        <p className="text-center text-gray-600">
          Every table has its own QR code — when a customer scans, the order comes for that table.
          Print it and put it on the table.
        </p>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {TABLES.map((n) => (
            <div key={n} className="rounded-2xl border-2 border-gray-200 p-6 text-center shadow-sm">
              <p className="text-2xl font-extrabold">Table {n}</p>
              <div className="mx-auto mt-4 w-fit rounded-xl border p-3">
                <QRCodeSVG value={`${SITE_URL}/menu?table=${n}`} size={160} />
              </div>
              <p className="mt-4 font-semibold text-amber-800">Scan to Order</p>
              <p className="mt-1 text-sm font-bold">Abusum Chai & Coffee</p>
            </div>
          ))}
        </div>
        <p className="mt-8 rounded-2xl bg-amber-50 p-4 text-center text-sm text-amber-900">
          The QR code opens the live website — when a customer scans, that table menu opens.
        </p>
      </main>
    </div>
  );
}
