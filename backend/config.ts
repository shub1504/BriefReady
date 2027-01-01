export type AuthMode = "supabase" | "local";

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

export function getAuthConfig() {
  const supabaseUrl = process.env.SUPABASE_URL?.trim() ?? "";
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY?.trim() ?? "";
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  const configuredSupabase = Boolean(supabaseUrl && supabaseAnonKey);
  const authMode: AuthMode = isProduction() || configuredSupabase ? "supabase" : "local";

  return {
    authMode,
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceKey,
    hasServiceKey: Boolean(supabaseServiceKey),
  };
}

/**
 * In production, BriefReady MUST have Supabase configured so the local developer
 * demo login fallback can never run on a public server.
 */
export function assertProductionConfig(): void {
  if (!isProduction()) return;
  const config = getAuthConfig();
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    throw new Error(
      "Refusing to start in production without SUPABASE_URL and SUPABASE_ANON_KEY configured.",
    );
  }
}
