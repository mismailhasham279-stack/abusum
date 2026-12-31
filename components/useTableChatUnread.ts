"use client";
import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

// ---- Table chat unread badge — kis table ka naya message aaya hai ----
// Chat ab order card ke sath hai: customer message bheje to us table ke
// card par laal badge aa jata hai. Ye hook har 2 second me chat_messages
// me naye customer messages dekhta hai (kitchen/counter polling style).
// Page khulte hi purane messages badge nahi bante — sirf us ke baad aane
// wale naye messages ginay jate hain. Jis table ki chat khuli ho, us ke
// messages khud read ho jate hain. Supabase schema waisa hi hai, koi
// nayi table/column nahi.
export function useTableChatUnread(openTable: number | null) {
  const [unread, setUnread] = useState<Record<number, number>>({});
  // Ab tak dekhe hue sab se bare message id — is se aage wale naye hain
  const seenUpToRef = useRef<number | null>(null);
  const openTableRef = useRef<number | null>(openTable);
  openTableRef.current = openTable;

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let alive = true;

    const poll = async () => {
      // Pehli dafa: sirf nishani lagao ke ab tak ke messages purane hain
      if (seenUpToRef.current === null) {
        const { data, error } = await client
          .from("chat_messages")
          .select("id")
          .order("id", { ascending: false })
          .limit(1);
        if (!alive || error) return;
        seenUpToRef.current = data && data.length > 0 ? (data[0].id as number) : 0;
        return;
      }
      const { data, error } = await client
        .from("chat_messages")
        .select("id, table_number")
        .eq("sender", "customer")
        .gt("id", seenUpToRef.current)
        .order("id", { ascending: true });
      if (!alive || error || !data || data.length === 0) return;
      seenUpToRef.current = data[data.length - 1].id as number;
      setUnread((prev) => {
        const next = { ...prev };
        for (const row of data) {
          const t = row.table_number as number;
          // Khuli hui chat wali table ke messages read hain, badge nahi
          if (t === openTableRef.current) continue;
          next[t] = (next[t] || 0) + 1;
        }
        return next;
      });
    };

    poll();
    const id = setInterval(poll, 2000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  // Chat kholo to us table ka badge saaf
  const markRead = (table: number) => {
    setUnread((prev) => {
      if (!prev[table]) return prev;
      const next = { ...prev };
      delete next[table];
      return next;
    });
  };

  return { unread, markRead };
}
