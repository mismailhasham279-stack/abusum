// ABUSUM — Service requests Supabase par (Pani / Bill / Table saaf / Waiter ko bulao)
// (2026-12-09) Pehle sirf localStorage tha — phone se request laptop kitchen me
// kabhi nahi aati thi. Ab Supabase me save hoti hai (orders ki tarah), kitchen
// aur counter live sunte hain. Supabase band ho to localStorage fallback chalta hai.
import { supabase } from "./supabase";

export type ServiceRequestRow = {
  id: string;
  table_number: number;
  type: string;
  created_at: string;
};

function parseRequest(row: any): ServiceRequestRow | null {
  if (!row || typeof row !== "object" || typeof row.id !== "string") return null;
  return {
    id: row.id,
    table_number: typeof row.table_number === "number" ? row.table_number : 0,
    type: typeof row.type === "string" ? row.type : "",
    created_at: typeof row.created_at === "string" ? row.created_at : new Date().toISOString(),
  };
}

// ---- Nayi request bhejo — track page se (fire-and-forget) ----
// Pehle se active wahi (table, type) ho to dobara nahi bhejta — siwaaye force ke:
// 30 second baad dobara dabane par purani request khatam kar ke nayi bhejta hai,
// taake kitchen me dobara awaz aaye.
export async function createServiceRequest(table: number, type: string, force = false): Promise<ServiceRequestRow | null> {
  if (!supabase) return null;
  try {
    const { data: existing } = await supabase
      .from("abusum_service_requests")
      .select("id")
      .eq("table_number", table)
      .eq("type", type)
      .eq("status", "active")
      .limit(1);
    if (existing && existing.length > 0) {
      if (!force) return null; // pehle se bheji hui hai
      // Force: purani active request khatam karo, phir nayi bhejo
      await supabase
        .from("abusum_service_requests")
        .update({ status: "resolved", resolved_at: new Date().toISOString() })
        .eq("table_number", table)
        .eq("type", type)
        .eq("status", "active");
    }
    const { data, error } = await supabase
      .from("abusum_service_requests")
      .insert({ table_number: table, type, status: "active" })
      .select()
      .single();
    if (error || !data) return null;
    return parseRequest(data);
  } catch {
    return null;
  }
}

// ---- Active requests — kitchen/counter parhte hain ----
// null = Supabase nahi hai ya network fail — purani list hi rehne do.
export async function fetchActiveServiceRequests(): Promise<ServiceRequestRow[] | null> {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase
      .from("abusum_service_requests")
      .select("*")
      .eq("status", "active")
      .order("created_at", { ascending: true });
    if (error || !data) return null;
    return data.map(parseRequest).filter((r): r is ServiceRequestRow => r !== null);
  } catch {
    return null;
  }
}

// ---- Request khatam karo — kitchen/counter "Ho gaya" dabaye ----
export async function resolveServiceRequest(id: string): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from("abusum_service_requests")
      .update({ status: "resolved", resolved_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "active");
    return !error;
  } catch {
    return false;
  }
}

// ---- Live suno — nayi request aate hi kitchen/counter ko khabar ----
export function subscribeToServiceRequests(onChange: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;
  const channel = client
    .channel("abusum-live-requests")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "abusum_service_requests" },
      () => {
        onChange();
      },
    )
    .subscribe();
  return () => {
    client.removeChannel(channel);
  };
}
