import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// ---- Supabase client — .env.local se URL + anon key ----
// Keys na hon to client null — chat phir "Supabase connect karo" note
// dikhata hai, kabhi fake message nahi. Yehi file pehle
// supabase-setup.md Step 5 me chhoti thi; ab chat helpers bhi
// isi me hain — poori file replace karo.
// NOTE: lib folder project ROOT me hai (restaurant-qr\lib),
// app folder ke andar nahi.

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

// Supabase connect hai ya nahi
export const isSupabaseConfigured = url.length > 0 && key.length > 0;

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url, key)
  : null;

export type ChatSender = "customer" | "staff";
export type ChatKind = "text" | "bill";

export type ChatMessage = {
  id: number;
  table_number: number;
  sender: ChatSender;
  sender_name: string;
  message: string;
  kind: ChatKind;
  bill_total: number | null;
  created_at: string;
};

// ---- Aik table ki poori chat history (purani se nayi) ----
export async function fetchChatHistory(tableNumber: number): Promise<ChatMessage[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("table_number", tableNumber)
    .order("created_at", { ascending: true });
  if (error || !data) return [];
  return data as ChatMessage[];
}

// ---- Message bhejo (text ya bill) ----
export async function sendChatMessage(msg: {
  tableNumber: number;
  sender: ChatSender;
  senderName: string;
  message: string;
  kind: ChatKind;
  billTotal: number | null;
}): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) return { ok: false, error: "Supabase connect nahi hai." };
  const { error } = await supabase.from("chat_messages").insert({
    table_number: msg.tableNumber,
    sender: msg.sender,
    sender_name: msg.senderName,
    message: msg.message,
    kind: msg.kind,
    bill_total: msg.billTotal,
  });
  if (error) return { ok: false, error: "Message nahi gaya — dobara try karo." };
  return { ok: true };
}

// ---- Naya message aate hi foran suno (Supabase Realtime) ----
// Har table ka apna channel hai. Band karne ke liye jo function
// mile use call karo. (Agar realtime na chale to ChatBox har
// 2 second me dobara parhta hai — polling fallback.)
export function subscribeToTableChat(
  tableNumber: number,
  onMessage: (msg: ChatMessage) => void,
): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel(`abusum-chat-table-${tableNumber}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "chat_messages",
        filter: `table_number=eq.${tableNumber}`,
      },
      (payload) => {
        onMessage(payload.new as ChatMessage);
      },
    )
    .subscribe();
  return () => {
    client.removeChannel(channel);
  };
}
