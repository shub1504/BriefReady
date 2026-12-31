import { useState } from "react";
import { FolderKanban, LoaderCircle, Lock, Mail, Sparkles, X } from "lucide-react";
import { loginLocalDemo } from "../api.ts";
import { getSupabaseClient, mapSupabaseUser } from "../supabase.ts";
import type { AppConfig, AuthUser } from "../types.ts";

type Props = {
  open: boolean;
  reason?: string;
  config: AppConfig | null;
  onClose: () => void;
  onSuccess: (user: AuthUser, token: string) => void;
  onBeforeOAuthRedirect?: () => void;
};

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthModal({
  open,
  reason,
  config,
  onClose,
  onSuccess,
  onBeforeOAuthRedirect,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showEmail, setShowEmail] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");

  if (!open) return null;

  const isLocal = !config || config.authMode === "local";

  async function handleGoogle() {
    setError(null);
    setNotice(null);
    if (isLocal) {
      setBusy(true);
      try {
        const res = await loginLocalDemo({
          email: email.trim() || "workspace@briefready.local",
          name: name.trim() || "Workspace Owner",
        });
        onSuccess(res.user, res.accessToken);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not sign in.");
      } finally {
        setBusy(false);
      }
      return;
    }

    const supabase = getSupabaseClient(config.supabaseUrl, config.supabaseAnonKey);
    if (!supabase) {
      setError("Supabase client is not configured.");
      return;
    }

    setBusy(true);
    try {
      onBeforeOAuthRedirect?.();
      const { error: authErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (authErr) throw authErr;
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : "Could not start Google sign-in.");
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (isLocal) {
      setBusy(true);
      try {
        const res = await loginLocalDemo({ email: email.trim() || "workspace@briefready.local", name: name.trim() });
        onSuccess(res.user, res.accessToken);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not sign in.");
      } finally {
        setBusy(false);
      }
      return;
    }

    const supabase = getSupabaseClient(config.supabaseUrl, config.supabaseAnonKey);
    if (!supabase) {
      setError("Supabase client is not configured.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: name.trim() ? { full_name: name.trim() } : undefined,
          },
        });
        if (signUpErr) throw signUpErr;
        if (data.session && data.user) {
          const mapped = mapSupabaseUser(data.user);
          if (mapped) onSuccess(mapped, data.session.access_token);
        } else {
          setNotice("Account created! Check your inbox to confirm your email, then sign in.");
        }
      } else {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        if (data.session && data.user) {
          const mapped = mapSupabaseUser(data.user);
          if (mapped) onSuccess(mapped, data.session.access_token);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal-card auth-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-icon">
              <FolderKanban size={18} />
            </span>
            <div>
              <h2 id="auth-modal-title">Sign in to BriefReady</h2>
              <p className="muted-copy">
                {reason || "Save projects, share client forms, and get notified when clients reply."}
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" aria-label="Close sign in" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <ul className="auth-perks">
          <li>Save client briefs permanently instead of losing them on refresh</li>
          <li>Update saved projects when new client emails or files arrive</li>
          <li>Turn open questions into a shareable client form that auto-updates your brief</li>
        </ul>

        {isLocal && (
          <div className="banner-info">
            <Sparkles size={16} />
            <div>
              <strong>Local preview auth active</strong>
              <p>
                Add <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code> to <code>.env</code> to enable live Google Sign-In via Supabase.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="banner-error" role="alert">
            {error}
          </div>
        )}
        {notice && (
          <div className="banner-success" role="status">
            {notice}
          </div>
        )}

        <button
          type="button"
          className="btn-google"
          disabled={busy}
          onClick={() => void handleGoogle()}
        >
          {busy ? <LoaderCircle className="spin" size={18} /> : <GoogleMark />}
          <span>{isLocal ? "Continue with Local Demo Account" : "Continue with Google"}</span>
        </button>

        <div className="divider-row">
          <span>or</span>
        </div>

        {!showEmail ? (
          <button
            type="button"
            className="btn-secondary full-width"
            onClick={() => setShowEmail(true)}
          >
            <Mail size={16} />
            <span>{isLocal ? "Customize demo email & name" : "Continue with email & password"}</span>
          </button>
        ) : (
          <form className="auth-email-form" onSubmit={(e) => void handleEmailSubmit(e)}>
            {(mode === "signup" || isLocal) && (
              <label className="field-stack">
                <span>Your name</span>
                <input
                  type="text"
                  value={name}
                  placeholder="Alex Morgan"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
            )}
            <label className="field-stack">
              <span>Work email</span>
              <input
                type="email"
                required={!isLocal}
                value={email}
                placeholder="you@studio.com"
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            {!isLocal && (
              <label className="field-stack">
                <span>Password</span>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  placeholder="At least 6 characters"
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            <button type="submit" className="btn-primary full-width" disabled={busy}>
              <Lock size={15} />
              <span>
                {isLocal
                  ? "Sign in locally"
                  : mode === "signup"
                    ? "Create account"
                    : "Sign in with email"}
              </span>
            </button>
            {!isLocal && (
              <button
                type="button"
                className="btn-text full-width"
                onClick={() => setMode(mode === "signin" ? "signup" : "signin")}
              >
                {mode === "signin"
                  ? "Need an account? Sign up"
                  : "Already have an account? Sign in"}
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
