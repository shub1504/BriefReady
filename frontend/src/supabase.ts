import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { AuthUser } from "./types.ts";

let client: SupabaseClient | null = null;
let clientKey = "";

export function getSupabaseClient(url: string | null, anonKey: string | null): SupabaseClient | null {
  if (!url || !anonKey) return null;
  const key = `${url}::${anonKey}`;
  if (!client || clientKey !== key) {
    client = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
    clientKey = key;
  }
  return client;
}

export function mapSupabaseUser(user: User | null): AuthUser | null {
  if (!user) return null;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  return {
    id: user.id,
    email: user.email ?? "",
    name:
      (typeof meta.full_name === "string" && meta.full_name) ||
      (typeof meta.name === "string" && meta.name) ||
      undefined,
    avatarUrl: typeof meta.avatar_url === "string" ? meta.avatar_url : undefined,
  };
}
