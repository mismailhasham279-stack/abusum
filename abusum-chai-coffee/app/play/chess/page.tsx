"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import {
  ArrowLeft,
  Trophy,
  Play,
  RotateCcw,
  Undo2,
  Users,
  User,
  Timer,
  Crown,
  Medal,
  Gamepad2,
  Swords,
  ShieldCheck,
  HelpCircle,
  Clock,
  Flag,
  Check,
  Sparkles,
} from "lucide-react";

// ============================================================================
// ABUSUM CHESS CHAMPIONSHIP — Solo vs AI + Table vs Table tournament lobby
// Paste target: app/play/chess/page.tsx  (naya folder: app/play/chess/)
// Install pehle:  npm install chess.js
// ============================================================================
// HONEST SCOPE: Solo vs AI poora playable hai — tap karo, khelo, jeeto.
// Table vs Table (live) Supabase ke baad chalu hoga — wahan koi fake game nahi.
// 10% off SIRF Hard AI ko haraane par (ya tournament jeetne par) milta hai.
// ============================================================================

const REWARD_KEY = "abusum_game_reward";

// ---- Chess pieces — Unicode (koi image nahi chahiye) ----
const PIECE_SYMBOL: Record<string, string> = {
  wK: "♔",
  wQ: "♕",
  wR: "♖",
  wB: "♗",
  wN: "♘",
  wP: "♙",
  bK: "♚",
  bQ: "♛",
  bR: "♜",
  bB: "♝",
  bN: "♞",
  bP: "♟",
};

const PIECE_VALUE: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const PIECE_NAME: Record<string, string> = {
  p: "Pyada",
  n: "Ghoda",
  b: "Camel",
  r: "Rukh",
  q: "Wazir",
  k: "Badshah",
};

type DifficultyId = "easy" | "medium" | "hard";
type Screen = "menu" | "game" | "tournament";

const DIFFICULTIES = [
  {
    id: "easy" as DifficultyId,
    name: "Easy",
    urdu: "Aasan — seekhne ke liye",
    desc: "AI random chaal chalega — pehli dafa khelne walon ke liye best.",
    reward: "Jeetne par koi reward nahi — sirf practice.",
  },
  {
    id: "medium" as DifficultyId,
    name: "Medium",
    urdu: "Darmiyana — thoda challenge",
    desc: "AI har dafa sab se achhi capture dhoondta hai — dhyaan se khelo.",
    reward: "Jeetne par koi reward nahi — Hard ki practice karo.",
  },
  {
    id: "hard" as DifficultyId,
    name: "Hard",
    urdu: "Mushkil — Champion level",
    desc: "AI 2 chaal aage sochta hai — jeeto to 10% off milega!",
    reward: "Hard AI ko harao to 10% off — bill par lagega!",
  },
] as const;

// ---- Leaderboard — SAMPLE DATA ----
// Ye sirf sample hai — asli leaderboard Supabase ke baad aayega,
// tab har table ka asli score yahan dikhega.
const SAMPLE_LEADERBOARD = [
  { name: "Ahmed", table: 5, game: "Chess — Hard AI jeeta", score: "24 moves" },
  { name: "Fatima", table: 3, game: "Chess — Tournament jeeta", score: "3/3 jeete" },
  { name: "Hassan", table: 7, game: "Chess — Medium AI jeeta", score: "31 moves" },
  { name: "Ayesha", table: 2, game: "Chess — Hard AI jeeta", score: "28 moves" },
  { name: "Bilal", table: 9, game: "Chess — Tournament jeeta", score: "2/3 jeete" },
];

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ---- Board evaluate — AI ke liye (Black ki nazar se) ----
// Black ka material minus White ka material: zyada = Black ke liye behtar.
function evaluateBoard(game: Chess): number {
  let score = 0;
  const board = game.board();
  for (const row of board) {
    for (const square of row) {
      if (!square) continue;
      const value = PIECE_VALUE[square.type] || 0;
      if (square.color === "b") score += value;
      else score -= value;
    }
  }
  if (game.isCheckmate()) {
    // Jis ki baari hai wo checkmate hai — AI (Black) jeete to +1000
    return game.turn() === "w" ? 1000 : -1000;
  }
  if (game.isStalemate() || game.isDraw()) return 0;
  return score;
}

// ---- Minimax depth 2 — Hard AI ----
// Black maximize karta hai, White minimize karta hai.
function minimax(game: Chess, depth: number, isMaximizing: boolean): number {
  if (depth === 0 || game.isGameOver()) return evaluateBoard(game);
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return evaluateBoard(game);
  if (isMaximizing) {
    let best = -Infinity;
    for (const move of moves) {
      const copy = new Chess(game.fen());
      copy.move({ from: move.from, to: move.to, promotion: "q" });
      best = Math.max(best, minimax(copy, depth - 1, false));
    }
    return best;
  }
  let best = Infinity;
  for (const move of moves) {
    const copy = new Chess(game.fen());
    copy.move({ from: move.from, to: move.to, promotion: "q" });
    best = Math.min(best, minimax(copy, depth - 1, true));
  }
  return best;
}

function pickAiMove(game: Chess, difficulty: DifficultyId) {
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return null;

  // Easy — random legal move
  if (difficulty === "easy") {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  // Medium — greedy: sab se qeemti capture chuno, warna random
  if (difficulty === "medium") {
    let bestScore = -1;
    let bestMoves: typeof moves = [];
    for (const move of moves) {
      let score = 0;
      if (move.captured) score = PIECE_VALUE[move.captured] || 0;
      // Check dene wali chaal ko thoda bonus
      const copy = new Chess(game.fen());
      copy.move({ from: move.from, to: move.to, promotion: "q" });
      if (copy.isCheckmate()) score += 100;
      else if (copy.isCheck()) score += 1;
      if (score > bestScore) {
        bestScore = score;
        bestMoves = [move];
      } else if (score === bestScore) {
        bestMoves.push(move);
      }
    }
    if (bestScore <= 0) return moves[Math.floor(Math.random() * moves.length)];
    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  // Hard — simple minimax depth 2
  let bestScore = -Infinity;
  let bestMove = moves[0];
  for (const move of moves) {
    const copy = new Chess(game.fen());
    copy.move({ from: move.from, to: move.to, promotion: "q" });
    const score = minimax(copy, 1, false);
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }
  return bestMove;
}

export default function ChessPage() {
  // ---- Table number — URL ?table=N se (na ho to Table 5) ----
  const [tableNum, setTableNum] = useState(5);
  useEffect(() => {
    try {
      const t = parseInt(new URLSearchParams(window.location.search).get("table") || "", 10);
      if (Number.isFinite(t) && t > 0) setTableNum(t);
    } catch {
      // URL na parha jaye to Table 5 hi rahe
    }
  }, []);

  const [screen, setScreen] = useState<Screen>("menu");
  const [difficultyId, setDifficultyId] = useState<DifficultyId>("easy");

  // ---- Pehle se jeeta hua reward ho to dikhao ----
  const [savedReward, setSavedReward] = useState<number | null>(null);
  useEffect(() => {
    try {
      const v = parseInt(localStorage.getItem(REWARD_KEY) || "", 10);
      if (v === 10) setSavedReward(10);
    } catch {
      // localStorage na chale to reward na dikhao
    }
  }, []);

  // ---- Chess game — ref me asli game, fen state me re-render ke liye ----
  const gameRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState(gameRef.current.fen());
  const [selected, setSelected] = useState<string | null>(null);
  const [legalTargets, setLegalTargets] = useState<string[]>([]);
  const [aiThinking, setAiThinking] = useState(false);
  const [gameResult, setGameResult] = useState<string | null>(null);
  const [rewardWon, setRewardWon] = useState(false);

  // ---- Move timer — game shuru hote hi chalta hai ----
  const [seconds, setSeconds] = useState(0);
  const [lastMoveAt, setLastMoveAt] = useState<number | null>(null);
  const [lastMoveSeconds, setLastMoveSeconds] = useState(0);

  useEffect(() => {
    if (screen !== "game") return;
    if (gameResult) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [screen, gameResult]);

  const game = gameRef.current;
  const history = game.history({ verbose: true });
  const board = game.board();
  const isCheck = game.isCheck();
  const turn = game.turn();
  const lastMove = history.length > 0 ? history[history.length - 1] : null;

  // Captured pieces — history se
  const capturedByWhite: string[] = [];
  const capturedByBlack: string[] = [];
  for (const move of history) {
    if (move.captured) {
      if (move.color === "w") capturedByWhite.push(move.captured);
      else capturedByBlack.push(move.captured);
    }
  }

  const difficulty = DIFFICULTIES.find((d) => d.id === difficultyId) || DIFFICULTIES[0];

  // ---- Game khatam hua ya nahi — har fen change par check karo ----
  useEffect(() => {
    const g = gameRef.current;
    if (g.isCheckmate()) {
      if (g.turn() === "b") {
        // White (aap) ne checkmate diya — aap jeete!
        setGameResult("checkmate-win");
        if (difficultyId === "hard") {
          try {
            localStorage.setItem(REWARD_KEY, "10");
          } catch {
            // localStorage na chale to bhi celebration dikhao
          }
          setSavedReward(10);
          setRewardWon(true);
        }
      } else {
        // Black (AI) ne checkmate diya — AI jeeta
        setGameResult("checkmate-lose");
      }
    } else if (g.isStalemate()) {
      setGameResult("stalemate");
    } else if (g.isDraw()) {
      setGameResult("draw");
    } else {
      setGameResult(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen]);

  // ---- AI ki baari — Black ki chaal khud chalao ----
  useEffect(() => {
    if (screen !== "game") return;
    if (gameResult) return;
    const g = gameRef.current;
    if (g.turn() !== "b" || g.isGameOver()) return;
    setAiThinking(true);
    const id = setTimeout(() => {
      const move = pickAiMove(g, difficultyId);
      if (move) {
        try {
          g.move({ from: move.from, to: move.to, promotion: "q" });
          setFen(g.fen());
          setLastMoveSeconds(seconds);
          setLastMoveAt(Date.now());
        } catch {
          // illegal move kabhi nahi honi chahiye — phir bhi safe raho
        }
      }
      setAiThinking(false);
    }, 600);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, screen, gameResult]);

  const refreshLegalTargets = (square: string) => {
    try {
      const moves = gameRef.current.moves({ square: square as never, verbose: true });
      setLegalTargets(moves.map((m) => m.to));
    } catch {
      setLegalTargets([]);
    }
  };

  // ---- Board par tap — pehle piece, phir square (mobile-friendly, no drag) ----
  const onSquareTap = (square: string) => {
    if (screen !== "game") return;
    if (gameResult) return;
    if (aiThinking) return;
    const g = gameRef.current;
    if (g.turn() !== "w") return; // AI ki baari me aap nahi chal sakte

    // Pehle se selected piece par dobara tap — deselect karo
    if (selected === square) {
      setSelected(null);
      setLegalTargets([]);
      return;
    }

    // Koi piece selected hai aur tap wali square legal target hai — chaal chalao
    if (selected && legalTargets.includes(square)) {
      try {
        g.move({ from: selected, to: square, promotion: "q" });
        setFen(g.fen());
        setSelected(null);
        setLegalTargets([]);
        setLastMoveSeconds(seconds);
        setLastMoveAt(Date.now());
      } catch {
        setSelected(null);
        setLegalTargets([]);
      }
      return;
    }

    // Apni (White) piece par tap — usay select karo
    const piece = g.get(square as never);
    if (piece && piece.color === "w") {
      setSelected(square);
      refreshLegalTargets(square);
      return;
    }

    // Khaali ya AI ki piece par tap — selection hata do
    setSelected(null);
    setLegalTargets([]);
  };

  const startNewGame = (diff?: DifficultyId) => {
    const d = diff || difficultyId;
    setDifficultyId(d);
    gameRef.current = new Chess();
    setFen(gameRef.current.fen());
    setSelected(null);
    setLegalTargets([]);
    setAiThinking(false);
    setGameResult(null);
    setRewardWon(false);
    setSeconds(0);
    setLastMoveAt(null);
    setLastMoveSeconds(0);
    setScreen("game");
  };

  // ---- Undo — aap ki aur AI ki dono chaal wapas (aik poora round) ----
  const undoMove = () => {
    if (aiThinking) return;
    const g = gameRef.current;
    if (g.history().length === 0) return;
    // AI ki chaal wapas, phir aap ki chaal wapas — taa ke phir aap ki baari aaye
    g.undo();
    if (g.turn() === "b" && g.history().length > 0) g.undo();
    setFen(g.fen());
    setSelected(null);
    setLegalTargets([]);
    setGameResult(null);
    setRewardWon(false);
  };

  // ---- Table vs Table — challenge / lobby (Supabase ke baad live hoga) ----
  const [challengeCode, setChallengeCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [joinTable, setJoinTable] = useState("");
  const [lobbyMsg, setLobbyMsg] = useState("");

  const createChallenge = () => {
    const code = Math.random().toString(36).slice(2, 6).toUpperCase();
    setChallengeCode(code);
    setLobbyMsg("");
  };

  const joinChallenge = () => {
    const code = joinCode.trim().toUpperCase();
    const t = parseInt(joinTable, 10);
    if (!code || !Number.isFinite(t) || t <= 0 || t === tableNum) return;
    setLobbyMsg(`Table ${t} ko join request bhej di — code ${code}.`);
  };

  const statusText = gameResult
    ? gameResult === "checkmate-win"
      ? "Checkmate — aap jeet gaye!"
      : gameResult === "checkmate-lose"
        ? "Checkmate — AI jeet gaya."
        : gameResult === "stalemate"
          ? "Stalemate — draw ho gaya, koi nahi jeeta."
          : "Draw ho gaya — koi nahi jeeta."
    : isCheck
      ? turn === "w"
        ? "Check! Aap ka Badshah khatre me hai — bachao!"
        : "Check! AI ka Badshah khatre me hai!"
      : turn === "w"
        ? aiThinking
          ? "AI soch raha hai..."
          : "Aap ki baari — White"
        : "AI ki baari — Black";

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* ============ NAVBAR ============ */}
      <header className="sticky top-0 z-50 bg-white shadow-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-2xl font-bold text-amber-800">
            <img src="/abusum-logo-mark.jpg" alt="Abusum" className="h-10 w-10 rounded-full object-cover" /> Abusum
          </Link>
          <Link href="/play" className="flex items-center gap-1 font-semibold hover:text-amber-800">
            <ArrowLeft className="h-5 w-5" /> Back to Play Arena
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        {/* ================= MENU SCREEN ================= */}
        {screen === "menu" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-6 text-center shadow-sm">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <Swords className="h-8 w-8 text-amber-800" />
              </span>
              <h1 className="mt-4 text-3xl font-extrabold">Chess Championship</h1>
              <p className="mt-1 text-gray-600">
                Order bante hue chess khelo — AI ko harao ya dosri table ko challenge karo!
              </p>
              <p className="mt-2 text-sm text-gray-500">Table {tableNum} · Aap White ho, AI Black hai.</p>
              {savedReward === 10 && (
                <p className="mt-3 rounded-xl bg-green-100 p-3 font-bold text-green-700">
                  Aap ka reward: 10% off — bill pay karte waqt lagega.
                </p>
              )}
            </div>

            {/* ---- Kaise khelo? ---- */}
            <div className="mt-6 rounded-3xl bg-white p-6 shadow-md">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <HelpCircle className="h-6 w-6 text-amber-800" /> Kaise khelo?
              </h2>
              <ul className="mt-3 space-y-2 text-sm font-semibold text-gray-700">
                <li>1. Apni piece par tap karo — wo select ho jayegi, jaane wali squares par dot dikhega.</li>
                <li>2. Phir jis square par jaana hai us par tap karo — chaal chal jayegi. Drag karne ki zaroorat nahi.</li>
                <li>3. Castling: Badshah ko 2 squares side par le jao — Rukh khud us ke peeche aa jayega.</li>
                <li>4. En passant: agar AI ka pyada 2 squares aage aaye to aap ka pyada usay side se pakar sakta hai — jaise wo aik hi square aage aaya ho.</li>
                <li>5. Pyada aakhri line tak pahunche to khud Wazir ban jata hai.</li>
                <li>6. Checkmate do to jeet — AI ka Badshah bach na sake to game aap ki!</li>
              </ul>
            </div>

            {/* ---- Difficulty select ---- */}
            <h2 className="mt-8 flex items-center gap-2 text-xl font-bold">
              <Gamepad2 className="h-6 w-6 text-amber-800" /> Difficulty chuno
            </h2>
            <div className="mt-4 grid gap-3">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  onClick={() => setDifficultyId(d.id)}
                  className={`rounded-2xl border-2 p-4 text-left shadow-sm ${
                    difficultyId === d.id ? "border-amber-800 bg-amber-50" : "border-gray-200 bg-white hover:border-amber-300"
                  }`}
                >
                  <span className="flex items-center justify-between">
                    <span className="text-lg font-extrabold">
                      {d.name} <span className="text-sm font-semibold text-gray-500">· {d.urdu}</span>
                    </span>
                    {d.id === "hard" ? (
                      <Crown className="h-5 w-5 text-amber-500" />
                    ) : (
                      difficultyId === d.id && <Check className="h-5 w-5 text-amber-800" />
                    )}
                  </span>
                  <p className="mt-1 text-sm text-gray-500">{d.desc}</p>
                  <p className="mt-1 text-xs font-bold text-amber-800">{d.reward}</p>
                </button>
              ))}
            </div>
            <p className="mt-3 rounded-2xl bg-amber-50 p-3 text-sm font-semibold text-amber-800">
              10% off sirf Hard AI ko haraane par (ya tournament jeetne par) milta hai —
              Easy aur Medium par koi reward nahi.
            </p>

            {/* ---- Start buttons ---- */}
            <div className="mt-6 space-y-3">
              <button
                onClick={() => startNewGame()}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-4 text-lg font-extrabold text-white hover:bg-amber-900"
              >
                <Play className="h-6 w-6" /> Solo khelo — {difficulty.name} AI ke khilaf
              </button>
              <button
                onClick={() => {
                  setChallengeCode("");
                  setLobbyMsg("");
                  setScreen("tournament");
                }}
                className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-6 py-3 font-bold text-amber-800 hover:bg-amber-50"
              >
                <Users className="h-5 w-5" /> Table vs Table Tournament
              </button>
            </div>

            {/* ---- Leaderboard — SAMPLE DATA ---- */}
            <div className="mt-8 rounded-3xl bg-white p-6 shadow-md">
              <div className="flex items-center justify-center gap-2">
                <Trophy className="h-7 w-7 text-amber-800" />
                <h2 className="text-2xl font-extrabold">Leaderboard</h2>
              </div>
              <p className="mt-2 text-center text-sm font-bold text-amber-700">
                Sample data — asli leaderboard Supabase ke baad aayega.
              </p>
              <ul className="mt-5 space-y-3">
                {SAMPLE_LEADERBOARD.map((row, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-2xl bg-gray-50 p-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold ${
                        i === 0 ? "bg-yellow-400 text-white" : i === 1 ? "bg-gray-300 text-white" : i === 2 ? "bg-amber-600 text-white" : "bg-gray-200 text-gray-600"
                      }`}
                    >
                      {i === 0 ? <Crown className="h-5 w-5" /> : i + 1}
                    </span>
                    <div className="flex-1">
                      <p className="font-bold">
                        {row.name} <span className="text-sm font-semibold text-gray-500">· Table {row.table}</span>
                      </p>
                      <p className="text-sm text-gray-500">{row.game}</p>
                    </div>
                    <p className="font-extrabold text-amber-800">{row.score}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-center text-xs text-gray-500">
                Supabase lagne ke baad har table ka asli score yahan live dikhega.
              </p>
            </div>

            {/* ---- Reward Rules ---- */}
            <div className="mt-8 rounded-3xl bg-amber-50 p-6 shadow-md">
              <div className="flex items-center justify-center gap-2">
                <ShieldCheck className="h-7 w-7 text-amber-700" />
                <h2 className="text-2xl font-extrabold text-amber-900">Reward Rules</h2>
              </div>
              <ul className="mt-4 space-y-2 text-sm font-semibold text-amber-900">
                <li>10% off sirf Hard AI ko haraane par ya tournament jeetne par milta hai.</li>
                <li>Aik order par aik hi reward lagta hai — do rewards aik bill par nahi.</li>
                <li>Jeetne ke baad staff verify karega — counter par apni jeet dikhao.</li>
                <li>Staff verification ke baghair discount nahi milega.</li>
                <li>Cheating ya repeated discounts nahi — aik hi jeet aik hi dafa use hogi.</li>
              </ul>
            </div>
          </>
        )}

        {/* ================= GAME SCREEN ================= */}
        {screen === "game" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-4 text-center shadow-sm">
              <h1 className="flex items-center justify-center gap-2 text-2xl font-extrabold">
                <Swords className="h-6 w-6 text-amber-800" /> Chess — {difficulty.name}
              </h1>
              <p className="mt-1 text-sm text-gray-600">
                Table {tableNum} · Aap White ho · AI Black hai · {difficulty.urdu}
              </p>
              <p className={`mt-2 font-bold ${isCheck && !gameResult ? "text-red-600" : "text-gray-700"}`}>{statusText}</p>
            </div>

            {/* ---- Timer + moves ---- */}
            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-gray-500">
                  <Timer className="h-4 w-4" /> Time
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums">{formatTime(seconds)}</p>
              </div>
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-gray-500">
                  <Clock className="h-4 w-4" /> Last move
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums">
                  {lastMoveAt ? `${formatTime(lastMoveSeconds)}` : "—"}
                </p>
              </div>
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-gray-500">
                  <Flag className="h-4 w-4" /> Moves
                </p>
                <p className="mt-1 text-lg font-extrabold">{history.length}</p>
              </div>
            </div>

            {/* ---- Captured by you (AI ki pieces jo aap ne pakri) ---- */}
            <div className="mt-4 rounded-2xl bg-white p-3 shadow-sm">
              <p className="text-xs font-bold text-gray-500">Aap ne pakri (Black ki pieces):</p>
              <p className="mt-1 min-h-7 text-2xl leading-7">
                {capturedByWhite.length > 0
                  ? capturedByWhite.map((t) => PIECE_SYMBOL[`b${t.toUpperCase()}`]).join(" ")
                  : "— abhi koi nahi"}
              </p>
              <p className="mt-2 text-xs font-bold text-gray-500">AI ne pakri (aap ki pieces):</p>
              <p className="mt-1 min-h-7 text-2xl leading-7">
                {capturedByBlack.length > 0
                  ? capturedByBlack.map((t) => PIECE_SYMBOL[`w${t.toUpperCase()}`]).join(" ")
                  : "— abhi koi nahi"}
              </p>
            </div>

            {/* ---- BOARD — 8x8, tap to move ---- */}
            <div className="mt-4 overflow-hidden rounded-2xl shadow-md ring-2 ring-amber-800/20">
              <div className="grid grid-cols-8">
                {board.flatMap((row, rowIdx) =>
                  row.map((sq, colIdx) => {
                    const file = "abcdefgh"[colIdx];
                    const rank = 8 - rowIdx;
                    const square = `${file}${rank}`;
                    const isLight = (rowIdx + colIdx) % 2 === 0;
                    const isSelected = selected === square;
                    const isTarget = legalTargets.includes(square);
                    const isLastMove = lastMove !== null && (lastMove.from === square || lastMove.to === square);
                    const piece = sq ? PIECE_SYMBOL[`${sq.color}${sq.type.toUpperCase()}`] : "";
                    const isWhitePiece = sq?.color === "w";
                    return (
                      <button
                        key={square}
                        onClick={() => onSquareTap(square)}
                        aria-label={square + (sq ? ` ${PIECE_NAME[sq.type]}` : "")}
                        className={`relative flex aspect-square items-center justify-center text-3xl leading-none sm:text-4xl ${
                          isSelected
                            ? "bg-amber-600"
                            : isLastMove
                              ? isLight
                                ? "bg-yellow-200"
                                : "bg-yellow-300"
                              : isLight
                                ? "bg-[#f0d9b5]"
                                : "bg-[#b58863]"
                        }`}
                      >
                        {piece && (
                          <span className={isWhitePiece ? "text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]" : "text-gray-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.5)]"}>
                            {piece}
                          </span>
                        )}
                        {isTarget && !piece && (
                          <span className="h-3 w-3 rounded-full bg-amber-800/70 sm:h-4 sm:w-4" />
                        )}
                        {isTarget && piece && (
                          <span className="absolute inset-0 rounded-none ring-4 ring-amber-800/80 ring-inset" />
                        )}
                        {isSelected && (
                          <span className="absolute inset-0 ring-4 ring-amber-900 ring-inset" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
            <p className="mt-2 text-center text-xs text-gray-500">
              Files a–h (left se right) · Ranks 8–1 (upar se neeche) · Pehle piece par tap karo, phir square par.
            </p>

            {/* ---- Reward / result banner ---- */}
            {rewardWon && gameResult === "checkmate-win" && (
              <div className="mt-4 rounded-3xl bg-green-100 p-5 text-center shadow-md">
                <p className="flex items-center justify-center gap-2 text-2xl font-extrabold text-green-700">
                  <Sparkles className="h-7 w-7" /> Congratulations! 10% off lag gaya!
                </p>
                <p className="mt-1 text-sm text-green-700">
                  Aap ne Hard AI ko hara diya — bill pay karte waqt 10% off lagega. Counter par
                  ye screen dikhao.
                </p>
              </div>
            )}
            {gameResult === "checkmate-win" && !rewardWon && (
              <div className="mt-4 rounded-3xl bg-green-100 p-5 text-center shadow-md">
                <p className="text-xl font-extrabold text-green-700">Checkmate — aap jeet gaye!</p>
                <p className="mt-1 text-sm text-green-700">
                  {difficultyId === "hard"
                    ? "Reward save ho gaya — bill par 10% off lagega."
                    : "10% off ke liye Hard AI ko harao — phir se khelo, Hard chuno!"}
                </p>
              </div>
            )}
            {gameResult === "checkmate-lose" && (
              <div className="mt-4 rounded-3xl bg-red-50 p-5 text-center shadow-md">
                <p className="text-xl font-extrabold text-red-700">Checkmate — AI jeet gaya.</p>
                <p className="mt-1 text-sm text-red-700">Koi baat nahi — dobara khelo, is dafa jeet aap ki!</p>
              </div>
            )}
            {(gameResult === "stalemate" || gameResult === "draw") && (
              <div className="mt-4 rounded-3xl bg-gray-100 p-5 text-center shadow-md">
                <p className="text-xl font-extrabold text-gray-700">
                  {gameResult === "stalemate" ? "Stalemate — draw!" : "Draw ho gaya!"}
                </p>
                <p className="mt-1 text-sm text-gray-600">Koi nahi jeeta — dobara khelo!</p>
              </div>
            )}

            {/* ---- Controls ---- */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <button
                onClick={undoMove}
                disabled={history.length === 0 || aiThinking}
                className={`flex items-center justify-center gap-2 rounded-full px-6 py-3 font-bold ${
                  history.length === 0 || aiThinking
                    ? "cursor-not-allowed bg-gray-200 text-gray-400"
                    : "bg-white text-gray-700 ring-2 ring-gray-200 hover:bg-gray-50"
                }`}
              >
                <Undo2 className="h-5 w-5" /> Undo move
              </button>
              <button
                onClick={() => startNewGame()}
                className="flex items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
              >
                <RotateCcw className="h-5 w-5" /> New Game
              </button>
            </div>
            <p className="mt-2 text-center text-xs text-gray-500">
              Undo aik poora round wapas karta hai — aap ki aur AI ki dono chaal.
            </p>

            {/* ---- Move history ---- */}
            <div className="mt-6 rounded-3xl bg-white p-6 shadow-md">
              <h2 className="flex items-center gap-2 text-xl font-bold">
                <Medal className="h-6 w-6 text-amber-800" /> Move History
              </h2>
              {history.length === 0 ? (
                <p className="mt-3 text-sm text-gray-500">Abhi koi chaal nahi — pehli chaal aap ki hai!</p>
              ) : (
                <ol className="mt-3 max-h-48 space-y-1 overflow-y-auto text-sm">
                  {Array.from({ length: Math.ceil(history.length / 2) }, (_, i) => {
                    const white = history[i * 2];
                    const black = history[i * 2 + 1];
                    return (
                      <li key={i} className="flex gap-3 rounded-xl bg-gray-50 px-3 py-2 font-semibold">
                        <span className="w-8 shrink-0 font-extrabold text-gray-500">{i + 1}.</span>
                        <span className="w-20">{white?.san || ""}</span>
                        <span className="text-gray-600">{black?.san || ""}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
              <p className="mt-3 text-xs text-gray-500">
                SAN notation me — jaise e4, Nf3, O-O (castling), exd6 (en passant capture).
              </p>
            </div>

            {/* ---- Difficulty change + tournament ---- */}
            <div className="mt-6 space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => startNewGame(d.id)}
                    className={`rounded-2xl border-2 px-3 py-3 text-sm font-extrabold ${
                      difficultyId === d.id ? "border-amber-800 bg-amber-50 text-amber-900" : "border-gray-200 bg-white text-gray-600 hover:border-amber-300"
                    }`}
                  >
                    {d.name}
                    {d.id === "hard" && " 👑"}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setScreen("tournament")}
                className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-6 py-3 font-bold text-amber-800 hover:bg-amber-50"
              >
                <Users className="h-5 w-5" /> Table vs Table Tournament
              </button>
              <button
                onClick={() => setScreen("menu")}
                className="w-full rounded-full border-2 border-gray-200 px-6 py-3 font-bold text-gray-600 hover:bg-gray-50"
              >
                Wapas — Menu
              </button>
            </div>
          </>
        )}

        {/* ================= TOURNAMENT SCREEN ================= */}
        {screen === "tournament" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-6 text-center shadow-sm">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <Trophy className="h-8 w-8 text-amber-800" />
              </span>
              <h1 className="mt-4 text-3xl font-extrabold">Chess Tournament</h1>
              <p className="mt-1 text-gray-600">Table vs Table — dosri table ko challenge karo, jeeto to 10% off!</p>
              <p className="mt-2 text-sm text-gray-500">Table {tableNum} se khel rahe ho.</p>
            </div>

            <p className="mt-6 rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">
              Table vs Table live khelna Supabase ke baad live hoga — live game ke liye
              Supabase Realtime chahiye. Tab tak challenge code bana kar lobby me intezar
              kar sakte ho, lekin game abhi start nahi hogi. Yahan koi fake multiplayer
              game nahi hai — solo AI game poora chalta hai!
            </p>

            {/* Challenge banao */}
            <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-md">
              <h2 className="text-xl font-bold">Challenge banao</h2>
              <p className="mt-1 text-sm text-gray-500">
                Code banao aur dosri table ko batao — wo code daal kar join karegi.
              </p>
              {!challengeCode ? (
                <button
                  onClick={createChallenge}
                  className="mt-4 w-full rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
                >
                  Challenge code banao
                </button>
              ) : (
                <>
                  <p className="mt-4 text-sm font-bold text-gray-600">Aap ka challenge code:</p>
                  <p className="mt-1 text-4xl font-extrabold tracking-widest text-amber-800">{challengeCode}</p>
                  <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">
                    Lobby: Table {tableNum} intezar kar rahi hai — dosri table ke join karne
                    par yahan dikhega. Live game Supabase ke baad chalu hogi.
                  </p>
                  <button
                    onClick={createChallenge}
                    className="mt-4 w-full rounded-full border-2 border-amber-800 px-6 py-3 font-bold text-amber-800 hover:bg-amber-50"
                  >
                    Naya code banao
                  </button>
                </>
              )}
            </div>

            {/* Challenge join karo */}
            <div className="mt-6 rounded-2xl bg-white p-6 text-center shadow-md">
              <h2 className="text-xl font-bold">Challenge join karo</h2>
              <p className="mt-1 text-sm text-gray-500">Dosri table ne code diya hai? Yahan daalo.</p>
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="Code — jaise K7Q2"
                maxLength={6}
                className="mt-4 w-full rounded-2xl border-2 border-gray-200 p-3 text-center text-lg font-bold tracking-widest outline-none focus:border-amber-800"
              />
              <input
                type="number"
                min={1}
                value={joinTable}
                onChange={(e) => setJoinTable(e.target.value)}
                placeholder="Challenge wali table — jaise 7"
                className="mt-3 w-full rounded-2xl border-2 border-gray-200 p-3 text-center outline-none focus:border-amber-800"
              />
              <button
                onClick={joinChallenge}
                disabled={!joinCode.trim() || !joinTable || parseInt(joinTable, 10) <= 0 || parseInt(joinTable, 10) === tableNum}
                className={`mt-4 w-full rounded-full px-6 py-3 font-bold text-white ${
                  !joinCode.trim() || !joinTable || parseInt(joinTable, 10) <= 0 || parseInt(joinTable, 10) === tableNum
                    ? "cursor-not-allowed bg-gray-300"
                    : "bg-amber-800 hover:bg-amber-900"
                }`}
              >
                Join karo
              </button>
              {parseInt(joinTable, 10) === tableNum && (
                <p className="mt-2 text-sm text-gray-500">Apni hi table ko join nahi kar sakte.</p>
              )}
              {lobbyMsg && <p className="mt-3 rounded-xl bg-green-100 p-3 font-bold text-green-700">{lobbyMsg}</p>}
              <p className="mt-3 text-sm text-gray-500">
                Live game Supabase ke baad chalu hogi — tab tak solo AI se khelo, wo poori
                chalti hai!
              </p>
            </div>

            {/* Tournament rules */}
            <div className="mt-6 rounded-3xl bg-white p-6 shadow-md">
              <h2 className="text-xl font-bold">Tournament rules</h2>
              <ul className="mt-3 space-y-2 text-sm font-semibold text-gray-700">
                <li>Har match aik game — jeetne wali table aage jati hai.</li>
                <li>Tournament jeetne wali table ko 10% off milta hai.</li>
                <li>Har chaal ke liye 30 second — time khatam to chaal miss.</li>
                <li>Checkmate, stalemate aur draw ke rules wahi hain jo solo game me hain.</li>
              </ul>
            </div>

            <button
              onClick={() => setScreen("menu")}
              className="mt-6 w-full rounded-full border-2 border-gray-200 px-6 py-3 font-bold text-gray-600 hover:bg-gray-50"
            >
              Wapas
            </button>
            <button
              onClick={() => startNewGame()}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
            >
              <User className="h-5 w-5" /> Tab tak akele khelo — AI ke khilaf
            </button>
          </>
        )}

        {/* ============ WAPAS ============ */}
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/track"
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3 font-bold text-white hover:bg-amber-900"
          >
            <Timer className="h-5 w-5" /> Order Track Karo
          </Link>
          <Link
            href="/play"
            className="flex flex-1 items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-6 py-3 font-bold text-amber-800 hover:bg-amber-50"
          >
            <ArrowLeft className="h-5 w-5" /> Back to Play Arena
          </Link>
        </div>
      </main>
    </div>
  );
}
