// ============================================================================
// ABUSUM CHESS — Online Table vs Table (Supabase Realtime)
// Nayi file: lib/supabase-chess.ts  (project root ki lib/ me)
// SQL pehle chalao: supabase-chess.sql (Supabase SQL Editor me)
// ============================================================================
// Kaam: aik table challenge banati hai (4-harf code), dosri table code daal kar
// join karti hai. Har chaal abusum_chess_games row me save hoti hai (fen + turn)
// aur dosri table ki screen Realtime + 2-sec poll se update hoti hai.
// ============================================================================

import { supabase } from "./supabase";

export const CHESS_START_FEN =
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

export type ChessGameStatus = "waiting" | "playing" | "finished";
export type ChessGameResult = "white_wins" | "black_wins" | "draw";

export type ChessGameRow = {
  id: string;
  code: string;
  table_white: number;
  table_black: number | null;
  fen: string;
  turn: string;
  status: ChessGameStatus;
  result: ChessGameResult | null;
  created_at: string;
};

function parseChessGame(row: any): ChessGameRow | null {
  if (!row || typeof row !== "object") return null;
  if (!row.id || !row.code) return null;
  return {
    id: String(row.id),
    code: String(row.code),
    table_white: Number(row.table_white) || 0,
    table_black: row.table_black === null || row.table_black === undefined ? null : Number(row.table_black),
    fen: typeof row.fen === "string" ? row.fen : CHESS_START_FEN,
    turn: row.turn === "b" ? "b" : "w",
    status: row.status === "playing" || row.status === "finished" ? row.status : "waiting",
    result:
      row.result === "white_wins" || row.result === "black_wins" || row.result === "draw"
        ? row.result
        : null,
    created_at: typeof row.created_at === "string" ? row.created_at : "",
  };
}

// ---- 4-harf code — aasan harf (I, L, O, 0, 1 nahi — ghalat parhne se bacho) ----
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function makeCode(): string {
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
  }
  return code;
}

// ---- Challenge banao — main White hun, dosri table ke join ka intezar ----
export async function createChessGame(tableWhite: number): Promise<ChessGameRow | null> {
  if (!supabase) return null;
  // Code takra jaye to naya code try karo (3 dafa)
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { data, error } = await supabase
        .from("abusum_chess_games")
        .insert({
          code: makeCode(),
          table_white: tableWhite,
          table_black: null,
          fen: CHESS_START_FEN,
          turn: "w",
          status: "waiting",
          result: null,
        })
        .select()
        .single();
      if (!error && data) return parseChessGame(data);
      // Code pehle se ho to dobara try karo, warna null
      if (!error || !String((error as any)?.message || "").toLowerCase().includes("duplicate")) {
        if (error && data === null && attempt === 2) return null;
        if (error) continue;
      }
    } catch {
      return null;
    }
  }
  return null;
}

// ---- Code se game dhoondo (join karne se pehle) ----
export async function fetchChessGameByCode(code: string): Promise<ChessGameRow | null> {
  if (!supabase || !code) return null;
  try {
    const { data, error } = await supabase
      .from("abusum_chess_games")
      .select("*")
      .eq("code", code.trim().toUpperCase())
      .maybeSingle();
    if (error || !data) return null;
    return parseChessGame(data);
  } catch {
    return null;
  }
}

// ---- Aik game id se parho (poll + sync ke liye) ----
export async function fetchChessGameById(id: string): Promise<ChessGameRow | null> {
  if (!supabase || !id) return null;
  try {
    const { data, error } = await supabase
      .from("abusum_chess_games")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error || !data) return null;
    return parseChessGame(data);
  } catch {
    return null;
  }
}

// ---- Challenge join karo — main Black hun, game shuru ----
// Sirf tab jab game abhi "waiting" ho — warna null (koi aur pehle join kar gaya).
export async function joinChessGame(id: string, tableBlack: number): Promise<ChessGameRow | null> {
  if (!supabase || !id) return null;
  try {
    const { data, error } = await supabase
      .from("abusum_chess_games")
      .update({ table_black: tableBlack, status: "playing" })
      .eq("id", id)
      .eq("status", "waiting")
      .select()
      .single();
    if (error || !data) return null;
    return parseChessGame(data);
  } catch {
    return null;
  }
}

// ---- Apni chaal bhejo — fen + baari update karo (sirf khelte hue game me) ----
export async function updateChessGameFen(id: string, fen: string, turn: string): Promise<boolean> {
  if (!supabase || !id || !fen) return false;
  try {
    const { error } = await supabase
      .from("abusum_chess_games")
      .update({ fen, turn: turn === "b" ? "b" : "w", updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "playing");
    return !error;
  } catch {
    return false;
  }
}

// ---- Game khatam karo — jeet/haar/draw likho ----
export async function finishChessGame(id: string, result: ChessGameResult): Promise<boolean> {
  if (!supabase || !id) return false;
  try {
    const { error } = await supabase
      .from("abusum_chess_games")
      .update({ status: "finished", result, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "playing");
    return !error;
  } catch {
    return false;
  }
}

// ---- Intezar wala challenge cancel karo — row delete (sirf waiting wali) ----
export async function deleteChessGame(id: string): Promise<boolean> {
  if (!supabase || !id) return false;
  try {
    const { error } = await supabase
      .from("abusum_chess_games")
      .delete()
      .eq("id", id)
      .eq("status", "waiting");
    return !error;
  } catch {
    return false;
  }
}

// ---- Aik game ki har tabdeeli suno (Realtime) ----
export function subscribeToChessGame(gameId: string, onChange: () => void): () => void {
  if (!supabase || !gameId) return () => {};
  const client = supabase;
  const channel = client
    .channel(`abusum-chess-${gameId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "abusum_chess_games", filter: `id=eq.${gameId}` },
      () => {
        onChange();
      },
    )
    .subscribe();
  return () => {
    client.removeChannel(channel);
  };
}
