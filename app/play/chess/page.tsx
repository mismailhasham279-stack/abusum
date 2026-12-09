"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Chess } from "chess.js";
import {
  ArrowLeft,
  RotateCcw,
  Undo2,
  Users,
  Timer,
  Crown,
  Flag,
  Swords,
  Sparkles,
  Smile,
  Zap,
  ChevronRight,
  Wifi,
} from "lucide-react";
import {
  createChessGame,
  fetchChessGameByCode,
  fetchChessGameById,
  joinChessGame,
  updateChessGameFen,
  finishChessGame,
  deleteChessGame,
  subscribeToChessGame,
  type ChessGameResult,
} from "../../../lib/supabase-chess";

// ============================================================================
// ABUSUM CHESS — Solo vs AI (Easy / Medium / Advance) + 2 Players (aik hi phone)
//            + Table vs Table ONLINE (Supabase Realtime)
// Paste target: app/play/chess/page.tsx  (folder: app/play/chess/)
// Install pehle:  npm install chess.js   (pehle se installed hai — 1.4.0)
// SQL pehle chalao: supabase-chess.sql (Supabase SQL Editor) — warna online
//   challenge nahi banega (neeche "Supabase se connect nahi hua" dikhega).
// ============================================================================
// SCOPE (sach):
// - Solo vs AI poora playable hai — difficulty par tap karo, game foran shuru.
// - 2 Players: aik hi phone par, baari baari — White vs Black, dono human.
// - Table vs Table ONLINE: aik table challenge banati hai (4-harf code), dosri
//   table code daal kar join karti hai. Har chaal Supabase me save hoti hai aur
//   dosri table ki screen par foran dikhti hai. Dono tables ko game ke doran
//   page par rehna hai — koi bahar gaya to game wahin ruk jayegi.
// - 10% off: Advance AI ko haraane par YA online match jeetne par milta hai.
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

type DifficultyId = "easy" | "medium" | "advance";
type GameMode = "ai" | "2p" | "online";
type Screen = "menu" | "game" | "online";

// ---- Sirf naam — koi lambi explanation nahi. Tap karo, game shuru. ----
const DIFFICULTIES = [
  { id: "easy" as DifficultyId, name: "Easy" },
  { id: "medium" as DifficultyId, name: "Medium" },
  { id: "advance" as DifficultyId, name: "Advance" },
] as const;

type OnlineGame = {
  id: string;
  code: string;
  myColor: "w" | "b";
  oppTable: number | null;
  status: "waiting" | "playing" | "finished";
};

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

// ---- Minimax depth 2 — Advance AI ----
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

  // Advance — simple minimax depth 2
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
  const [mode, setMode] = useState<GameMode>("ai");
  const [difficultyId, setDifficultyId] = useState<DifficultyId>("easy");

  // ---- Online match — challenge / join / live game ----
  const [online, setOnline] = useState<OnlineGame | null>(null);
  const [onlineView, setOnlineView] = useState<"choose" | "waiting" | "join">("choose");
  const [joinCode, setJoinCode] = useState("");
  const [onlineMsg, setOnlineMsg] = useState("");
  const [onlineResult, setOnlineResult] = useState<ChessGameResult | null>(null);
  const [onlineBusy, setOnlineBusy] = useState(false);
  const onlineRef = useRef<OnlineGame | null>(null);
  const screenRef = useRef<Screen>("menu");
  useEffect(() => {
    onlineRef.current = online;
  });
  useEffect(() => {
    screenRef.current = screen;
  });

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

  useEffect(() => {
    if (screen !== "game") return;
    if (gameResult || onlineResult) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [screen, gameResult, onlineResult]);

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

  // ---- Online match sync — Realtime + 2-sec poll (jaise kitchen) ----
  useEffect(() => {
    const gameId = online?.id;
    if (!gameId) return;
    let alive = true;
    const syncOnline = async () => {
      const row = await fetchChessGameById(gameId);
      if (!alive || !row) return;
      const cur = onlineRef.current;
      if (!cur) return;
      if (row.status === "playing" && cur.status === "waiting") {
        // Dosri table join kar gayi — game shuru (main White hun)
        setOnline({ ...cur, status: "playing", oppTable: row.table_black });
        setMode("online");
        gameRef.current = new Chess();
        setFen(gameRef.current.fen());
        setSelected(null);
        setLegalTargets([]);
        setAiThinking(false);
        setGameResult(null);
        setRewardWon(false);
        setOnlineResult(null);
        setSeconds(0);
        setScreen("game");
      } else if (row.status === "playing" && screenRef.current === "game") {
        // Dosri table ki chaal aayi?
        if (row.fen && row.fen !== gameRef.current.fen()) {
          try {
            gameRef.current.load(row.fen);
            setFen(row.fen);
            setSelected(null);
            setLegalTargets([]);
          } catch {
            // purani fen hi rehne do
          }
        }
      } else if (row.status === "finished") {
        if (row.fen && row.fen !== gameRef.current.fen()) {
          try {
            gameRef.current.load(row.fen);
            setFen(row.fen);
          } catch {
            // ignore
          }
        }
        if (row.result === "white_wins" || row.result === "black_wins" || row.result === "draw") {
          setOnlineResult(row.result);
          const iWon =
            (row.result === "white_wins" && cur.myColor === "w") ||
            (row.result === "black_wins" && cur.myColor === "b");
          if (iWon) {
            try {
              localStorage.setItem(REWARD_KEY, "10");
            } catch {
              // ignore
            }
            setSavedReward(10);
            setRewardWon(true);
          }
        }
        setOnline((o) => (o ? { ...o, status: "finished" } : o));
      }
    };
    syncOnline();
    const unsub = subscribeToChessGame(gameId, () => {
      syncOnline();
    });
    const poll = setInterval(syncOnline, 2000);
    return () => {
      alive = false;
      unsub();
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [online?.id]);

  // ---- Game khatam hua ya nahi — har fen change par check karo ----
  useEffect(() => {
    const g = gameRef.current;
    if (g.isCheckmate()) {
      if (g.turn() === "b") {
        // White ne checkmate diya
        setGameResult("checkmate-win");
        if (mode === "ai" && difficultyId === "advance") {
          try {
            localStorage.setItem(REWARD_KEY, "10");
          } catch {
            // localStorage na chale to bhi celebration dikhao
          }
          setSavedReward(10);
          setRewardWon(true);
        }
      } else {
        // Black ne checkmate diya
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

  // ---- AI ki baari — Black ki chaal khud chalao (sirf Solo mode me) ----
  useEffect(() => {
    if (screen !== "game") return;
    if (mode !== "ai") return;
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
        } catch {
          // illegal move kabhi nahi honi chahiye — phir bhi safe raho
        }
      }
      setAiThinking(false);
    }, 600);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, screen, gameResult, mode]);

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
    if (gameResult || onlineResult) return;
    if (aiThinking) return;
    const g = gameRef.current;
    // Solo me sirf White (aap) chal sakte ho; 2 Players me jis ki baari hai wo;
    // Online me sirf apna rang (White ya Black) — apni baari par.
    const myColor = mode === "ai" ? "w" : mode === "online" ? (online?.myColor ?? "w") : g.turn();
    if (g.turn() !== myColor) return;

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
        // Online — chaal dosri table ko bhejo
        if (mode === "online" && onlineRef.current) {
          const og = onlineRef.current;
          void updateChessGameFen(og.id, g.fen(), g.turn());
          if (g.isCheckmate()) {
            const result: ChessGameResult = g.turn() === "b" ? "white_wins" : "black_wins";
            void finishChessGame(og.id, result);
            setOnlineResult(result);
            try {
              localStorage.setItem(REWARD_KEY, "10");
            } catch {
              // ignore
            }
            setSavedReward(10);
            setRewardWon(true);
          } else if (g.isStalemate() || g.isDraw()) {
            void finishChessGame(og.id, "draw");
            setOnlineResult("draw");
          }
        }
      } catch {
        setSelected(null);
        setLegalTargets([]);
      }
      return;
    }

    // Apni piece par tap — usay select karo
    const piece = g.get(square as never);
    if (piece && piece.color === myColor) {
      setSelected(square);
      refreshLegalTargets(square);
      return;
    }

    // Khaali ya dosre ki piece par tap — selection hata do
    setSelected(null);
    setLegalTargets([]);
  };

  const startNewGame = (diff?: DifficultyId, m?: "ai" | "2p") => {
    const d = diff || difficultyId;
    const newMode = m || mode;
    setDifficultyId(d);
    setMode(newMode);
    gameRef.current = new Chess();
    setFen(gameRef.current.fen());
    setSelected(null);
    setLegalTargets([]);
    setAiThinking(false);
    setGameResult(null);
    setRewardWon(false);
    setSeconds(0);
    setScreen("game");
  };

  // ---- Undo — Solo me aik poora round (aap + AI), 2 Players me aik chaal ----
  // Online me undo nahi — dosri table ki chaal wapas nahi ho sakti.
  const undoMove = () => {
    if (aiThinking) return;
    const g = gameRef.current;
    if (g.history().length === 0) return;
    g.undo();
    if (mode === "ai" && g.turn() === "b" && g.history().length > 0) g.undo();
    setFen(g.fen());
    setSelected(null);
    setLegalTargets([]);
    setGameResult(null);
    setRewardWon(false);
  };

  // ---- Online — challenge banao (main White) ----
  const createOnlineGame = async () => {
    if (onlineBusy) return;
    setOnlineBusy(true);
    setOnlineMsg("");
    const row = await createChessGame(tableNum);
    setOnlineBusy(false);
    if (!row) {
      setOnlineMsg("Supabase se connect nahi hua — pehle supabase-chess.sql chalao, phir dobara try karo.");
      return;
    }
    setOnline({ id: row.id, code: row.code, myColor: "w", oppTable: null, status: "waiting" });
    setMode("online");
    setOnlineView("waiting");
  };

  // ---- Online — intezar wala challenge cancel karo ----
  const cancelOnlineGame = async () => {
    if (online) await deleteChessGame(online.id);
    setOnline(null);
    setOnlineView("choose");
    setOnlineMsg("");
  };

  // ---- Online — code se challenge join karo (main Black) ----
  const joinOnlineGame = async () => {
    if (onlineBusy) return;
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 4) {
      setOnlineMsg("Code 4 harf ka hota hai.");
      return;
    }
    setOnlineBusy(true);
    setOnlineMsg("");
    const row = await fetchChessGameByCode(code);
    if (!row) {
      setOnlineBusy(false);
      setOnlineMsg("Code nahi mila — code dobara check karo.");
      return;
    }
    if (row.status !== "waiting") {
      setOnlineBusy(false);
      setOnlineMsg("Ye game shuru ho chuki hai.");
      return;
    }
    if (row.table_white === tableNum) {
      setOnlineBusy(false);
      setOnlineMsg("Apni hi table ko join nahi kar sakte.");
      return;
    }
    const updated = await joinChessGame(row.id, tableNum);
    setOnlineBusy(false);
    if (!updated) {
      setOnlineMsg("Join nahi hua — dobara try karo.");
      return;
    }
    setOnline({ id: row.id, code: row.code, myColor: "b", oppTable: row.table_white, status: "playing" });
    setMode("online");
    gameRef.current = new Chess();
    setFen(gameRef.current.fen());
    setSelected(null);
    setLegalTargets([]);
    setAiThinking(false);
    setGameResult(null);
    setRewardWon(false);
    setOnlineResult(null);
    setSeconds(0);
    setScreen("game");
  };

  // ---- Online — haar maan lo (dosri table jeet jayegi) ----
  const resignOnline = async () => {
    if (mode !== "online" || !onlineRef.current || onlineResult) return;
    const og = onlineRef.current;
    const result: ChessGameResult = og.myColor === "w" ? "black_wins" : "white_wins";
    await finishChessGame(og.id, result);
    setOnlineResult(result);
  };

  // ---- Online se wapas menu — khelte hue nahi, pehle resign karo ----
  // Lobby (intezar) se wapas jao to challenge bhi cancel ho jata hai.
  const goMenu = () => {
    if (mode === "online" && screenRef.current === "game" && !onlineResult) return;
    if (online && online.status === "waiting") void deleteChessGame(online.id);
    setOnline(null);
    setOnlineResult(null);
    setOnlineView("choose");
    setOnlineMsg("");
    setScreen("menu");
  };

  const onlineIWon =
    onlineResult !== null &&
    onlineResult !== "draw" &&
    ((onlineResult === "white_wins" && online?.myColor === "w") ||
      (onlineResult === "black_wins" && online?.myColor === "b"));

  const getStatusText = (): string => {
    if (mode === "online" && onlineResult) {
      if (onlineResult === "draw") return "Draw ho gaya.";
      return onlineIWon ? "Aap jeet gaye! 10% off!" : `Table ${online?.oppTable} jeet gaya.`;
    }
    if (mode === "online") {
      if (isCheck)
        return turn === online?.myColor ? "Check! Aap ka Badshah khatre me hai." : "Check! Dosri table khatre me hai.";
      return turn === online?.myColor
        ? "Aap ki baari"
        : `Table ${online?.oppTable} ki baari — intezar karo`;
    }
    if (gameResult) {
      if (gameResult === "checkmate-win")
        return mode === "2p" ? `${turn === "b" ? "White" : "Black"} jeet gaya!` : "Checkmate — aap jeet gaye!";
      if (gameResult === "checkmate-lose")
        return mode === "2p" ? `${turn === "b" ? "White" : "Black"} jeet gaya!` : "Checkmate — AI jeet gaya.";
      if (gameResult === "stalemate") return "Stalemate — draw ho gaya.";
      return "Draw ho gaya.";
    }
    if (isCheck) return turn === "w" ? "Check! White khatre me hai." : "Check! Black khatre me hai.";
    if (turn === "w") return mode === "2p" ? "White ki baari" : "Aap ki baari — White";
    return mode === "2p" ? "Black ki baari" : "AI ki baari — Black";
  };

  // ---- Board direction — Online me Black apni taraf se dekhta hai ----
  const orientedBlack = mode === "online" && online?.myColor === "b";
  const displayBoard = orientedBlack
    ? [...board].reverse().map((r) => [...r].reverse())
    : board;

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

      <main className="mx-auto w-full max-w-2xl px-4 py-6 sm:py-8">
        {/* ================= MENU SCREEN ================= */}
        {screen === "menu" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-6 text-center shadow-sm">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <Swords className="h-8 w-8 text-amber-800" />
              </span>
              <h1 className="mt-4 text-3xl font-extrabold">Chess Championship</h1>
              <p className="mt-1 text-gray-600">Order ka intezar — chess khelo.</p>
              <p className="mt-2 text-sm font-semibold text-gray-500">Table {tableNum}</p>
              {savedReward === 10 && (
                <p className="mt-3 rounded-xl bg-green-100 p-3 font-bold text-green-700">
                  Aap ka reward: 10% off — bill pay karte waqt lagega.
                </p>
              )}
            </div>

            {/* ---- Solo — difficulty par tap karo, game foran shuru ---- */}
            <div className="mt-6 grid gap-3">
              {DIFFICULTIES.map((d) => (
                <button
                  key={d.id}
                  onClick={() => startNewGame(d.id, "ai")}
                  className="flex w-full touch-manipulation items-center justify-between rounded-2xl border-2 border-gray-200 bg-white p-5 text-left shadow-sm transition active:scale-[0.98] hover:border-amber-400"
                >
                  <span className="flex items-center gap-3">
                    {d.id === "easy" ? (
                      <Smile className="h-7 w-7 text-green-600" />
                    ) : d.id === "medium" ? (
                      <Zap className="h-7 w-7 text-amber-500" />
                    ) : (
                      <Crown className="h-7 w-7 text-amber-600" />
                    )}
                    <span className="text-2xl font-extrabold">{d.name}</span>
                  </span>
                  <ChevronRight className="h-6 w-6 shrink-0 text-gray-400" />
                </button>
              ))}
            </div>

            {/* ---- 2 Players — aik hi phone par, baari baari ---- */}
            <button
              onClick={() => startNewGame(undefined, "2p")}
              className="mt-3 flex w-full touch-manipulation items-center justify-between rounded-2xl bg-gray-900 p-4 text-left text-white shadow-sm transition active:scale-[0.98] hover:bg-gray-800 sm:p-5"
            >
              <span className="flex items-center gap-3">
                <Users className="h-6 w-6 sm:h-7 sm:w-7" />
                <span>
                  <span className="block text-xl font-extrabold sm:text-2xl">Vs Friend — 2 Players</span>
                  <span className="block text-sm font-semibold text-gray-300">Aik hi phone par — baari baari</span>
                </span>
              </span>
              <ChevronRight className="h-6 w-6 shrink-0 text-gray-400" />
            </button>

            {/* ---- Table vs Table — ONLINE ---- */}
            <button
              onClick={() => {
                setOnlineView("choose");
                setOnlineMsg("");
                setScreen("online");
              }}
              className="mt-3 flex w-full touch-manipulation items-center justify-between rounded-2xl bg-amber-800 p-4 text-left text-white shadow-sm transition active:scale-[0.98] hover:bg-amber-900 sm:p-5"
            >
              <span className="flex items-center gap-3">
                <Wifi className="h-6 w-6 sm:h-7 sm:w-7" />
                <span>
                  <span className="block text-xl font-extrabold sm:text-2xl">Table vs Table — Online</span>
                  <span className="block text-sm font-semibold text-amber-100">Dosri table se live khelo</span>
                </span>
              </span>
              <ChevronRight className="h-6 w-6 shrink-0 text-amber-200" />
            </button>
          </>
        )}

        {/* ================= ONLINE LOBBY ================= */}
        {screen === "online" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-6 text-center shadow-sm">
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100">
                <Wifi className="h-8 w-8 text-amber-800" />
              </span>
              <h1 className="mt-4 text-3xl font-extrabold">Table vs Table — Online</h1>
              <p className="mt-1 text-gray-600">Dosri table se live khelo.</p>
              <p className="mt-2 text-sm font-semibold text-gray-500">Table {tableNum}</p>
            </div>

            {onlineView === "choose" && (
              <>
                <button
                  onClick={createOnlineGame}
                  disabled={onlineBusy}
                  className="mt-6 flex w-full touch-manipulation items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-4 text-lg font-extrabold text-white hover:bg-amber-900 disabled:bg-gray-300"
                >
                  <Swords className="h-6 w-6" /> Challenge banao
                </button>
                <button
                  onClick={() => {
                    setOnlineView("join");
                    setOnlineMsg("");
                  }}
                  className="mt-3 flex w-full touch-manipulation items-center justify-center gap-2 rounded-full border-2 border-amber-800 bg-white px-6 py-4 text-lg font-bold text-amber-800 hover:bg-amber-50"
                >
                  <Users className="h-6 w-6" /> Challenge join karo
                </button>
                <p className="mt-4 text-center text-sm text-gray-500">
                  Challenge banao to code milega — wo code dosri table ko batao. Dono tables
                  ka internet on hona chahiye, aur game ke doran page par rehna hai.
                </p>
              </>
            )}

            {onlineView === "waiting" && online && (
              <>
                <div className="mt-6 rounded-3xl bg-white p-6 text-center shadow-md">
                  <p className="text-sm font-bold text-gray-600">Aap ka challenge code:</p>
                  <p className="mt-2 text-5xl font-extrabold tracking-[0.3em] text-amber-800">{online.code}</p>
                  <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">
                    Ye code dosri table ko batao — wo join karegi to game foran shuru hogi.
                  </p>
                  <p className="mt-3 flex items-center justify-center gap-2 text-sm font-bold text-gray-600">
                    <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-green-500" />
                    Table {tableNum} · dosri table ka intezar...
                  </p>
                  <button
                    onClick={cancelOnlineGame}
                    className="mt-5 w-full touch-manipulation rounded-full border-2 border-gray-200 px-6 py-3.5 font-bold text-gray-600 hover:bg-gray-50"
                  >
                    Cancel karo
                  </button>
                </div>
              </>
            )}

            {onlineView === "join" && (
              <>
                <div className="mt-6 rounded-3xl bg-white p-6 text-center shadow-md">
                  <h2 className="text-xl font-bold">Challenge join karo</h2>
                  <p className="mt-1 text-sm text-gray-500">Dosri table ne code diya hai? Yahan daalo.</p>
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                    placeholder="CODE"
                    maxLength={4}
                    autoCapitalize="characters"
                    autoComplete="off"
                    className="mt-4 w-full touch-manipulation rounded-2xl border-2 border-gray-200 p-4 text-center text-3xl font-extrabold tracking-[0.4em] outline-none focus:border-amber-800"
                  />
                  <button
                    onClick={joinOnlineGame}
                    disabled={onlineBusy || joinCode.trim().length !== 4}
                    className={`mt-4 w-full touch-manipulation rounded-full px-6 py-4 text-lg font-extrabold text-white ${
                      onlineBusy || joinCode.trim().length !== 4
                        ? "cursor-not-allowed bg-gray-300"
                        : "bg-amber-800 hover:bg-amber-900"
                    }`}
                  >
                    Join karo
                  </button>
                  <button
                    onClick={() => {
                      setOnlineView("choose");
                      setOnlineMsg("");
                    }}
                    className="mt-3 w-full touch-manipulation rounded-full border-2 border-gray-200 px-6 py-3.5 font-bold text-gray-600 hover:bg-gray-50"
                  >
                    Wapas
                  </button>
                </div>
              </>
            )}

            {onlineMsg && (
              <p className="mt-4 rounded-xl bg-red-50 p-3 text-center text-sm font-bold text-red-700">{onlineMsg}</p>
            )}

            <button
              onClick={goMenu}
              className="mt-6 w-full touch-manipulation rounded-full border-2 border-gray-200 px-6 py-3.5 font-bold text-gray-600 hover:bg-gray-50"
            >
              Wapas — Menu
            </button>
          </>
        )}

        {/* ================= GAME SCREEN ================= */}
        {screen === "game" && (
          <>
            <div className="rounded-3xl bg-amber-50 p-4 text-center shadow-sm">
              <h1 className="flex items-center justify-center gap-2 text-xl font-extrabold sm:text-2xl">
                <Swords className="h-6 w-6 text-amber-800" />
                Chess —{" "}
                {mode === "2p" ? "2 Players" : mode === "online" ? "Table vs Table" : difficulty.name}
              </h1>
              <p className="mt-1 text-sm text-gray-600">
                {mode === "online"
                  ? `Table ${tableNum} vs Table ${online?.oppTable} · Aap ${
                      online?.myColor === "w" ? "White" : "Black"
                    } ho`
                  : mode === "2p"
                    ? `Table ${tableNum} · White vs Black — baari baari`
                    : `Table ${tableNum} · Aap White ho · AI Black hai`}
              </p>
              <p className={`mt-2 font-bold ${isCheck && !gameResult && !onlineResult ? "text-red-600" : "text-gray-700"}`}>
                {getStatusText()}
              </p>
            </div>

            {/* ---- Time + Moves ---- */}
            <div className="mt-4 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-gray-500">
                  <Timer className="h-4 w-4" /> Time
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums">{formatTime(seconds)}</p>
              </div>
              <div className="rounded-2xl bg-white p-3 shadow-sm">
                <p className="flex items-center justify-center gap-1 text-xs font-bold text-gray-500">
                  <Flag className="h-4 w-4" /> Moves
                </p>
                <p className="mt-1 text-lg font-extrabold">{history.length}</p>
              </div>
            </div>

            {/* ---- Captured pieces — aik compact line ---- */}
            <div className="mt-4 rounded-2xl bg-white px-4 py-3 shadow-sm">
              <p className="text-xs font-bold text-gray-500">
                {mode === "online"
                  ? online?.myColor === "w"
                    ? "Aap"
                    : `Table ${online?.oppTable}`
                  : mode === "2p"
                    ? "White"
                    : "Aap"}{" "}
                ne pakri:{" "}
                <span className="text-lg leading-none">
                  {capturedByWhite.length > 0
                    ? capturedByWhite.map((t) => PIECE_SYMBOL[`b${t.toUpperCase()}`]).join(" ")
                    : "—"}
                </span>
              </p>
              <p className="mt-1 text-xs font-bold text-gray-500">
                {mode === "online"
                  ? online?.myColor === "b"
                    ? "Aap"
                    : `Table ${online?.oppTable}`
                  : mode === "2p"
                    ? "Black"
                    : "AI"}{" "}
                ne pakri:{" "}
                <span className="text-lg leading-none">
                  {capturedByBlack.length > 0
                    ? capturedByBlack.map((t) => PIECE_SYMBOL[`w${t.toUpperCase()}`]).join(" ")
                    : "—"}
                </span>
              </p>
            </div>

            {/* ---- BOARD — professional: frame, coordinates, bari pieces ---- */}
            <div className="mx-auto mt-4 w-full max-w-[520px]">
              <div className="rounded-2xl bg-amber-900 p-1.5 shadow-xl ring-1 ring-amber-950/40 sm:p-2">
                <div className="grid grid-cols-8 overflow-hidden rounded-xl">
                  {displayBoard.flatMap((row, rowIdx) =>
                    row.map((sq, colIdx) => {
                      const fileIdx = orientedBlack ? 7 - colIdx : colIdx;
                      const rank = orientedBlack ? rowIdx + 1 : 8 - rowIdx;
                      const file = "abcdefgh"[fileIdx];
                      const square = `${file}${rank}`;
                      const isLight = (fileIdx + rank) % 2 === 0;
                      const isSelected = selected === square;
                      const isTarget = legalTargets.includes(square);
                      const isLastMove = lastMove !== null && (lastMove.from === square || lastMove.to === square);
                      const isKingInCheck =
                        isCheck && !gameResult && !onlineResult && sq?.type === "k" && sq.color === turn;
                      const piece = sq ? PIECE_SYMBOL[`${sq.color}${sq.type.toUpperCase()}`] : "";
                      const isWhitePiece = sq?.color === "w";
                      return (
                        <button
                          key={square}
                          onClick={() => onSquareTap(square)}
                          aria-label={square + (sq ? ` ${PIECE_NAME[sq.type]}` : "")}
                          className={`relative flex aspect-square touch-manipulation select-none items-center justify-center text-4xl leading-none sm:text-5xl ${
                            isSelected
                              ? "bg-amber-600"
                              : isKingInCheck
                                ? "bg-red-500"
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
                            <span
                              className={
                                isWhitePiece
                                  ? "text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]"
                                  : "text-gray-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.6)]"
                              }
                            >
                              {piece}
                            </span>
                          )}
                          {isTarget && !piece && (
                            <span className="h-3.5 w-3.5 rounded-full bg-amber-800/70 sm:h-4 sm:w-4" />
                          )}
                          {isTarget && piece && (
                            <span className="absolute inset-0 ring-4 ring-amber-800/80 ring-inset" />
                          )}
                          {isSelected && (
                            <span className="absolute inset-0 ring-4 ring-amber-900 ring-inset" />
                          )}
                          {colIdx === 0 && (
                            <span
                              className={`pointer-events-none absolute left-0.5 top-0.5 text-[10px] font-bold leading-none ${
                                isLight ? "text-[#b58863]" : "text-[#f0d9b5]"
                              }`}
                            >
                              {rank}
                            </span>
                          )}
                          {rowIdx === 7 && (
                            <span
                              className={`pointer-events-none absolute bottom-0.5 right-1 text-[10px] font-bold leading-none ${
                                isLight ? "text-[#b58863]" : "text-[#f0d9b5]"
                              }`}
                            >
                              {file}
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            {/* ---- Result banner ---- */}
            {mode === "online" && onlineResult ? (
              <div
                className={`mt-4 rounded-3xl p-5 text-center shadow-md ${
                  onlineResult === "draw"
                    ? "bg-gray-100"
                    : onlineIWon
                      ? "bg-green-100"
                      : "bg-red-50"
                }`}
              >
                {onlineResult === "draw" ? (
                  <>
                    <p className="text-xl font-extrabold text-gray-700">Draw ho gaya!</p>
                    <p className="mt-1 text-sm text-gray-600">Koi nahi jeeta — dobara khelo!</p>
                  </>
                ) : onlineIWon ? (
                  <>
                    <p className="flex items-center justify-center gap-2 text-2xl font-extrabold text-green-700">
                      <Sparkles className="h-7 w-7" /> Aap jeet gaye! 10% off lag gaya!
                    </p>
                    <p className="mt-1 text-sm text-green-700">
                      Bill pay karte waqt 10% off lagega. Counter par ye screen dikhao.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-xl font-extrabold text-red-700">Table {online?.oppTable} jeet gaya.</p>
                    <p className="mt-1 text-sm text-red-700">Koi baat nahi — dobara khelo!</p>
                  </>
                )}
              </div>
            ) : (
              <>
                {gameResult === "checkmate-win" && (
                  <div className="mt-4 rounded-3xl bg-green-100 p-5 text-center shadow-md">
                    {mode === "2p" ? (
                      <p className="text-xl font-extrabold text-green-700">
                        {turn === "b" ? "White" : "Black"} jeet gaya!
                      </p>
                    ) : rewardWon ? (
                      <>
                        <p className="flex items-center justify-center gap-2 text-2xl font-extrabold text-green-700">
                          <Sparkles className="h-7 w-7" /> Congratulations! 10% off lag gaya!
                        </p>
                        <p className="mt-1 text-sm text-green-700">
                          Aap ne Advance AI ko hara diya — bill pay karte waqt 10% off lagega.
                          Counter par ye screen dikhao.
                        </p>
                      </>
                    ) : (
                      <p className="text-xl font-extrabold text-green-700">Checkmate — aap jeet gaye!</p>
                    )}
                  </div>
                )}
                {gameResult === "checkmate-lose" && (
                  <div className="mt-4 rounded-3xl bg-red-50 p-5 text-center shadow-md">
                    {mode === "2p" ? (
                      <p className="text-xl font-extrabold text-red-700">
                        {turn === "b" ? "White" : "Black"} jeet gaya!
                      </p>
                    ) : (
                      <>
                        <p className="text-xl font-extrabold text-red-700">Checkmate — AI jeet gaya.</p>
                        <p className="mt-1 text-sm text-red-700">Koi baat nahi — dobara khelo!</p>
                      </>
                    )}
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
              </>
            )}

            {/* ---- Controls ---- */}
            {mode === "online" ? (
              !onlineResult ? (
                <button
                  onClick={resignOnline}
                  className="mt-4 w-full touch-manipulation rounded-full border-2 border-red-300 bg-white px-6 py-3.5 font-bold text-red-600 hover:bg-red-50"
                >
                  Haar maan lo
                </button>
              ) : null
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3">
                <button
                  onClick={undoMove}
                  disabled={history.length === 0 || aiThinking}
                  className={`flex touch-manipulation items-center justify-center gap-2 rounded-full px-6 py-3.5 font-bold ${
                    history.length === 0 || aiThinking
                      ? "cursor-not-allowed bg-gray-200 text-gray-400"
                      : "bg-white text-gray-700 ring-2 ring-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <Undo2 className="h-5 w-5" /> Undo move
                </button>
                <button
                  onClick={() => startNewGame()}
                  className="flex touch-manipulation items-center justify-center gap-2 rounded-full bg-amber-800 px-6 py-3.5 font-bold text-white hover:bg-amber-900"
                >
                  <RotateCcw className="h-5 w-5" /> New Game
                </button>
              </div>
            )}

            {/* ---- Difficulty badlo — tap karte hi nayi game shuru (Solo only) ---- */}
            {mode !== "online" && (
              <>
                <div className="mt-6 grid grid-cols-3 gap-2">
                  {DIFFICULTIES.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => startNewGame(d.id, "ai")}
                      className={`touch-manipulation rounded-2xl border-2 px-3 py-3.5 text-sm font-extrabold ${
                        mode === "ai" && difficultyId === d.id
                          ? "border-amber-800 bg-amber-50 text-amber-900"
                          : "border-gray-200 bg-white text-gray-600 hover:border-amber-300"
                      }`}
                    >
                      {d.name}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => setScreen("menu")}
                  className="mt-3 w-full touch-manipulation rounded-full border-2 border-gray-200 px-6 py-3.5 font-bold text-gray-600 hover:bg-gray-50"
                >
                  Wapas — Menu
                </button>
              </>
            )}
            {mode === "online" && onlineResult && (
              <button
                onClick={goMenu}
                className="mt-6 w-full touch-manipulation rounded-full border-2 border-gray-200 px-6 py-3.5 font-bold text-gray-600 hover:bg-gray-50"
              >
                Wapas — Menu
              </button>
            )}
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
