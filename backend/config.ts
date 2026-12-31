export type AuthMode = "supabase" | "local";

export function getAuthConfig() {
  const supabaseUrl = process.env.SUPABASE_URL?.trim() ?? "";
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY?.trim() ?? "";
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  const authMode: AuthMode = supabaseUrl && supabaseAnonKey ? "supabase" : "local";

  return {
    authMode,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceKey,
    hasServiceKey: Boolean(supabaseServiceKey),
  };
}
