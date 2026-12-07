import Link from "next/link";
import {
  ArrowLeft,
} from "lucide-react";

// ============================================================================
// ABUSUM PLAY ARENA — hub (chhota, aik line me)
// Paste target: app/play/page.tsx
// Sirf 3 chhoti tiles — chhoti image + game ka naam. Poori tile clickable hai.
// Game ki details us ke apne page par hain (/play/racing, /play/chess).
// Upar wahi Abusum navbar hai jo track page par hai (logo + Back to Menu).
// ============================================================================

const GAMES = [
  {
    name: "Abusum Racing",
    href: "/play/racing",
    img: "https://images.unsplash.com/photo-1502877338535-766e1452684a?q=80&w=800&auto=format&fit=crop",
    alt: "Abusum Racing — 3D car racing",
  },
  {
    name: "Chess Championship",
    href: "/play/chess",
    img: "https://images.unsplash.com/photo-1529699211952-734e80c4d42b?q=80&w=800&auto=format&fit=crop",
    alt: "Chess Championship — shatranj khelo",
  },
];

export default function PlayPage() {
  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* ============ NAVBAR — track page jaisa ============ */}
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-amber-800">
            <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-10 w-10 rounded-full object-cover" /> Abusum
          </Link>
          <Link href="/menu" className="flex items-center gap-1 font-semibold hover:text-amber-800">
            <ArrowLeft className="h-5 w-5" /> Back to Menu
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <h1 className="text-center text-2xl font-extrabold">Abusum Play Arena</h1>
        <p className="mt-1 text-center text-sm text-gray-500">Game chuno — jeeto to 10% off!</p>

        {/* ============ 3 CHHOTI TILES — AIK LINE ME ============ */}
        <div className="mt-5 flex gap-3">
          {GAMES.map((g) => (
            <Link
              key={g.href}
              href={g.href}
              className="flex-1 overflow-hidden rounded-2xl bg-white shadow-md transition hover:shadow-lg"
            >
              <img src={g.img} alt={g.alt} className="h-20 w-full object-cover sm:h-28" />
              <p className="px-2 py-2 text-center text-sm font-extrabold sm:text-base">{g.name}</p>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
