import { useState } from "react";
import {
  GoogleAuthProvider, signInWithPopup, signInWithEmailAndPassword,
  sendPasswordResetEmail, sendEmailVerification, signOut,
} from "firebase/auth";
import { api } from "../api.js";
import { assertFirebaseReady, authFlow, friendlyAuthError } from "../auth.js";
import { Link } from "../router.jsx";
import { Drop, Icon, PasswordInput } from "../ui.jsx";
import { firebaseAuth } from "../firebase.js";

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

export function AuthShell({ title, tagline, children }) {
  return (
    <div className="auth-wrap">
      <div className="auth-side">
        <div className="auth-brand"><Drop /> BloodBridge</div>
        <img className="auth-art" src="/img/hero-donation.svg" alt="Blood drop with a heart" width="420" height="340" />
        <h1>{title}</h1>
        <p>{tagline}</p>
        <ul className="auth-points">
          <li><Icon name="heart" size={16} /> Donors matched to urgent hospital requests</li>
          <li><Icon name="box" size={16} /> Live blood stock and expiry tracking</li>
          <li><Icon name="shield" size={16} /> Secure, role-based access</li>
        </ul>
      </div>
      <div className="auth-form"><div className="box">{children}</div></div>
    </div>
  );
}

export default function Login({ onLogin, notice }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState(notice ? { type: "error", text: notice } : null);
  const [busy, setBusy] = useState(false);

  // Whole login runs with authFlow.busy so App does not react halfway. Steps:
  // Firebase sign-in -> email verified? -> ask the server for the BloodBridge profile (role, hospital).
  const run = async (signIn) => {
    setMessage(null); setBusy(true); authFlow.busy = true;
    try {
      assertFirebaseReady();
      const user = await signIn();
      let appUser;
      try { appUser = await api.get("/me"); }
      catch (e) {
        // The server decides whether verification is required (REQUIRE_EMAIL_VERIFICATION in server/.env).
        if (e.code === "email_not_verified") {
          await sendEmailVerification(user).catch(() => {});
          e = new Error("Please verify your email address first. We sent a new verification link to your inbox (check spam too).");
          e.status = 403;
        }
        if (e.status === 401 || e.status === 403) await signOut(firebaseAuth);
        throw e;
      }
      onLogin(appUser);
    } catch (err) {
      setMessage({ type: "error", text: friendlyAuthError(err) });
    } finally {
      authFlow.busy = false; setBusy(false);
    }
  };

  const submit = (e) => { e.preventDefault(); run(async () => (await signInWithEmailAndPassword(firebaseAuth, email.trim(), password)).user); };
  const googleLogin = () => run(async () => (await signInWithPopup(firebaseAuth, googleProvider)).user);

  const resetPassword = async () => {
    setMessage(null);
    if (!email.trim()) return setMessage({ type: "error", text: "Enter your email first, then click Forgot password." });
    try {
      assertFirebaseReady();
      await sendPasswordResetEmail(firebaseAuth, email.trim());
      setMessage({ type: "ok", text: "If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder." });
    } catch (err) { setMessage({ type: "error", text: friendlyAuthError(err) }); }
  };

  return (
    <AuthShell title="Connecting blood donors with hospitals" tagline="One platform for donors, hospital staff and blood bank administrators.">
      <h2>Welcome back</h2><p className="sub">Log in to your BloodBridge account.</p>
      {message && <div className={"flash " + message.type} role="alert">{message.text}</div>}
      <form onSubmit={submit}>
        <label>Email <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus autoComplete="email" /></label>
        <PasswordInput label="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="forgot"><button type="button" className="text-button" onClick={resetPassword} disabled={busy}>Forgot password?</button></div>
        <button className="wide" disabled={busy}>{busy ? "Please wait…" : "Log in"}</button>
      </form>
      <div className="login-divider"><span>OR</span></div>
      <button type="button" className="wide google-login" onClick={googleLogin} disabled={busy}>
        <svg aria-hidden="true" viewBox="0 0 48 48" width="19" height="19">
          <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" transform="translate(0 5)"/>
          <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6C44.4 37.96 46.98 31.92 46.98 24.55z" transform="translate(0 -1)"/>
          <path fill="#FBBC05" d="M10.54 28.59A14.4 14.4 0 0 1 9.77 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78l7.98-6.19z"/>
          <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.73-6c-2.14 1.44-4.88 2.3-8.17 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
        </svg>
        Continue with Google
      </button>
      <p className="alt">New donor? <Link to="/register">Create an account</Link></p>
      <p className="alt small-print">Hospital staff accounts are created by an administrator.</p>
    </AuthShell>
  );
}
