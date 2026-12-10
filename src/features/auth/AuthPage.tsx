import { useState, type FormEvent } from "react";
import { Eye, EyeOff, LoaderCircle, LockKeyhole, LogIn, Mail, Sparkles } from "lucide-react";
import { AUTH_UPLOAD_ENTRY_KEY } from "./authSession";
import { getSupabaseClient, isSupabaseConfigured } from "../editor/collaboration/supabaseClient";
import logo from "../../assets/logo.png";
import hero from "../../assets/hero.png";
import googleIcon from "../../assets/google.png";
import "./auth.css";

type AuthPageProps = { configurationError?: string };

function setUploadEntryIntent() {
  try { sessionStorage.setItem(AUTH_UPLOAD_ENTRY_KEY, "true"); } catch { /* Continue without session storage. */ }
}

function clearUploadEntryIntent() {
  try { sessionStorage.removeItem(AUTH_UPLOAD_ENTRY_KEY); } catch { /* Continue without session storage. */ }
}

export function AuthPage({ configurationError = "" }: AuthPageProps) {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(configurationError);
  const [notice, setNotice] = useState("");

  const validate = () => {
    const normalizedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return "Enter a valid email address.";
    }
    if (mode === "sign-up" && displayName.trim().length < 2) {
      return "Add your name so your account is easy to recognize.";
    }
    if (password.length < 8) return "Use a password with at least 8 characters.";
    if (mode === "sign-up" && password !== confirmPassword) {
      return "Those passwords do not match.";
    }
    return "";
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!isSupabaseConfigured) {
      setError("Account sign-in is not configured for this deployment.");
      return;
    }

    setBusy(true);
    setUploadEntryIntent();
    try {
      const supabase = getSupabaseClient();
      if (mode === "sign-up") {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: { display_name: displayName.trim() },
            emailRedirectTo: window.location.origin,
          },
        });
        if (authError) throw authError;
        if (!data.session) {
          setNotice("Check your inbox to verify your email, then come back to sign in.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (authError) throw authError;
      }
    } catch (authError) {
      clearUploadEntryIntent();
      setError(authError instanceof Error ? authError.message : "We could not verify those details.");
    } finally {
      setBusy(false);
    }
  };

  const signInWithProvider = async (provider: "google" | "github") => {
    if (!isSupabaseConfigured) {
      setError("Account sign-in is not configured for this deployment.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    setUploadEntryIntent();
    try {
      const { error: authError } = await getSupabaseClient().auth.signInWithOAuth({
        provider,
        options: { redirectTo: window.location.origin },
      });
      if (authError) throw authError;
    } catch (authError) {
      clearUploadEntryIntent();
      setError(authError instanceof Error ? authError.message : "Social sign-in could not be started.");
      setBusy(false);
    }
  };

  const switchMode = (nextMode: "sign-in" | "sign-up") => {
    setMode(nextMode);
    setError("");
    setNotice("");
  };

  return (
    <main className="auth-page">
      <section className="auth-art-panel" aria-label="Estudio creative studio">
        <div className="auth-art-topline">
          <a className="auth-brand" href="/" aria-label="Estudio home">
            <img src={logo} alt="" />
            <span>estudio</span>
          </a>
          <span className="auth-edition">CREATIVE WORKSPACE · 01</span>
        </div>
        <div className="auth-art-copy">
          <p className="auth-kicker"><Sparkles size={14} /> YOUR IDEAS, IN MOTION</p>
          <h1>Make a little<br />room for <em>bold.</em></h1>
          <p className="auth-art-caption">A fresh canvas is closer than it looks.</p>
        </div>
        <div className="auth-artwork" aria-hidden="true">
          <span className="auth-star auth-star-one" />
          <span className="auth-star auth-star-two" />
          <span className="auth-star auth-star-three" />
          <span className="auth-star auth-star-four" />
          <span className="auth-orbit auth-orbit-one" />
          <span className="auth-orbit auth-orbit-two" />
          <img src={hero} alt="" />
          <span className="auth-sticker">IDEAS<br />WELCOME</span>
        </div>
        <div className="auth-art-footer">
          <span>EST. FOR MAKING</span>
        </div>
      </section>

      <section className="auth-form-panel">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand">
            <img src={logo} alt="" /> <span>estudio</span>
          </div>
          <div className="auth-heading">
            <p className="auth-kicker">WELCOME TO THE STUDIO</p>
            <h2>{mode === "sign-in" ? "Welcome Back!" : "Let’s get started."}</h2>
            <p>{mode === "sign-in" ? "Sign in to pick up where your ideas left off." : "Create an account and open your canvas."}</p>
          </div>

          <div className="auth-provider-grid">
            <button className="auth-provider-button" type="button" onClick={() => void signInWithProvider("google")} disabled={busy || !isSupabaseConfigured}>
              <img className="google-g" src={googleIcon} alt="" aria-hidden="true" />
              <span>Continue with Google</span>
            </button>
          </div>

          <div className="auth-divider"><span>OR</span></div>

          <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
            {mode === "sign-up" && (
              <label className="auth-field">
                <span>Your name</span>
                <input autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Alex Morgan" disabled={busy} />
              </label>
            )}
            <label className="auth-field">
              <span>Email address</span>
              <span className="auth-input-wrap"><Mail size={16} aria-hidden="true" /><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" disabled={busy} /></span>
            </label>
            <label className="auth-field">
              <span>Password</span>
              <span className="auth-input-wrap"><LockKeyhole size={16} aria-hidden="true" /><input type={showPassword ? "text" : "password"} autoComplete={mode === "sign-in" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" disabled={busy} /><button className="auth-password-toggle" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></span>
            </label>
            {mode === "sign-up" && (
              <label className="auth-field">
                <span>Confirm password</span>
                <span className="auth-input-wrap"><LockKeyhole size={16} aria-hidden="true" /><input type={showPassword ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Type it again" disabled={busy} /></span>
              </label>
            )}
            {error && <p className="auth-feedback auth-error" role="alert">{error}</p>}
            {notice && <p className="auth-feedback auth-notice" role="status">{notice}</p>}
            <button className="auth-submit" type="submit" disabled={busy || !isSupabaseConfigured}>
              {busy ? (
                <LoaderCircle className="auth-spinner" size={17} />
              ) : (
                <>
                  {mode === "sign-in" && <LogIn size={17} aria-hidden="true" />}
                  <span>{mode === "sign-in" ? "Sign in" : "Create account"}</span>
                </>
              )}
            </button>
          </form>

          <p className="auth-switch">
            {mode === "sign-in" ? "New around here?" : "Already have an account?"}{" "}
            <button type="button" onClick={() => switchMode(mode === "sign-in" ? "sign-up" : "sign-in")}>
              {mode === "sign-in" ? "Create an account" : "Sign in"}
            </button>
          </p>
          <p className="auth-terms">By continuing, you agree to keep this a place for good ideas.</p>
        </div>
        <footer className="auth-form-footer"><span>ESTUDIO · CREATIVE TOOLS</span><span>MAKE SOMETHING GOOD</span></footer>
      </section>
    </main>
  );
}