import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function dbServer(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const kunci = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !kunci) throw new Error("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum diisi");
  return createClient(url, kunci, { auth: { persistSession: false, autoRefreshToken: false } });
}
