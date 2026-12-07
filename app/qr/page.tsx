"use client";
import { QRCodeSVG } from "qrcode.react";
import { QrCode, Printer } from "lucide-react";

// Deploy ke baad yahan apni LIVE website ka link likho,
// jaise: https://abusum-chai-coffee.vercel.app
const SITE_URL = "http://localhost:3000";

const TABLES = [1, 2, 3, 4, 5, 6, 7, 8];

export default function TablesPage() {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
        <p className="flex items-center gap-2 text-2xl font-bold text-amber-800">
          <QrCode className="h-7 w-7" /> Table QR Codes
        </p>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-2 rounded-full bg-amber-800 px-4 py-2 font-semibold text-white hover:bg-amber-900"
        >
          <Printer className="h-5 w-5" /> Print All
        </button>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-14">
        <p className="text-center text-gray-600">
          Har table ka QR code alag hai — customer scan kare to usi table ka order aaye.
          Print kar ke table par lagao.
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
          Note: abhi QR code localhost ka link kholta hai. Deploy ke baad upar SITE_URL me
          apni live website ka link likhna — phir QR code asal website kholega.
        </p>
      </main>
    </div>
  );
}
