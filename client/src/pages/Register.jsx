import { useState } from "react";
import { createUserWithEmailAndPassword, sendEmailVerification, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { api } from "../api.js";
import { assertFirebaseReady, authFlow, friendlyAuthError } from "../auth.js";
import { Link, navigate } from "../router.jsx";
import { PasswordInput, useQuery } from "../ui.jsx";
import { firebaseAuth } from "../firebase.js";
import { AuthShell } from "./Login.jsx";

export default function Register() {
  const groups = useQuery("/groups");
  const [v, setV] = useState({ full_name: "", email: "", password: "", group_name: "", gender: "male", date_of_birth: "", phone: "", city: "" });
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault(); setError(""); setBusy(true); authFlow.busy = true;
    let user = null, createdNow = false;
    try {
      assertFirebaseReady();
      if (!groups.data?.length) throw new Error("Blood group list is not available. Check that the server and database are running.");
      const email = v.email.trim();
      try {
        user = (await createUserWithEmailAndPassword(firebaseAuth, email, v.password)).user;
        createdNow = true;
      } catch (err) {
        // The Firebase account may be left over from an earlier attempt that failed before the profile was saved.
        // If the password matches, finish that registration instead of leaving the person stuck.
        if (err.code !== "auth/email-already-in-use") throw err;
        try { user = (await signInWithEmailAndPassword(firebaseAuth, email, v.password)).user; }
        catch { throw new Error("This email already has an account. Please log in, or use Forgot password on the login page."); }
      }
      const result = await api.post("/firebase/register", { ...v, email, group_name: v.group_name });
      const needsVerification = !!result.verification_required;
      if (needsVerification) await sendEmailVerification(user).catch(() => {});
      setDone({ verified: !needsVerification });
      await signOut(firebaseAuth); // they log in after verifying
    } catch (err) {
      if (user && createdNow) { try { await user.delete(); } catch { /* cleaned up on next attempt */ } }
      else if (user) await signOut(firebaseAuth).catch(() => {});
      setError(friendlyAuthError(err));
    } finally { authFlow.busy = false; setBusy(false); }
  };

  return (
    <AuthShell title="Become a blood donor" tagline="Create one account for your login and your donor profile. It takes about a minute.">
      <h2>Create donor account</h2><p className="sub">Already registered? <Link to="/login">Log in</Link></p>
      {error && <div className="flash error" role="alert">{error}</div>}
      {done ? (
        <>
          <div className="flash ok">{done.verified ? "Registration complete. You can log in now." : "Registration complete. We sent a verification link to your email. Verify it, then log in."}</div>
          <button className="wide" onClick={() => navigate("/login")}>Go to login</button>
        </>
      ) : (
        <form onSubmit={submit}>
          <label>Full name <input value={v.full_name} onChange={set("full_name")} required autoFocus autoComplete="name" /></label>
          <label>Email <input type="email" value={v.email} onChange={set("email")} required autoComplete="email" /></label>
          <PasswordInput label="Password (min 6 characters)" minLength={6} autoComplete="new-password" value={v.password} onChange={set("password")} />
          <div className="two">
            <label>Blood group<select value={v.group_name} onChange={set("group_name")} required><option value="">Select</option>{(groups.data || []).map((g) => <option key={g.blood_group_id} value={g.group_name}>{g.group_name}</option>)}</select></label>
            <label>Gender<select value={v.gender} onChange={set("gender")}><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></label>
            <label>Date of birth <input type="date" value={v.date_of_birth} onChange={set("date_of_birth")} required /></label>
            <label>Phone <input value={v.phone} onChange={set("phone")} autoComplete="tel" /></label>
          </div>
          <label>City <input value={v.city} onChange={set("city")} required /></label>
          <button className="wide" disabled={busy}>{busy ? "Creating account…" : "Register as donor"}</button>
        </form>
      )}
    </AuthShell>
  );
}
