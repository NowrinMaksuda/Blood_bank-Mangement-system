import { Component, useCallback, useEffect, useState } from "react";
import { api } from "./api.js";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { firebaseAuth } from "./firebase.js";
import { currentPath, Link, matchRoute, navigate, useHash } from "./router.jsx";
import { authFlow } from "./auth.js";
import { AppCtx, Drop, Icon } from "./ui.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import { AdminDashboard, StaffDashboard, DonorDashboard } from "./pages/Dashboards.jsx";
import { Users, Hospitals, BloodGroups, Alerts } from "./pages/AdminPages.jsx";
import { Donors, Donations, Stock, Requests } from "./pages/ListPages.jsx";
import RequestDetail from "./pages/RequestDetail.jsx";
import * as F from "./pages/Forms.jsx";

// [path, page, roles allowed]
const ROUTES = [
  ["/admin", AdminDashboard, ["admin"]],
  ["/staff", StaffDashboard, ["staff"]],
  ["/donor", DonorDashboard, ["donor"]],
  ["/users", Users, ["admin"]],
  ["/users/new", F.UserNew, ["admin"]],
  ["/users/:id/edit", F.UserEdit, ["admin"]],
  ["/hospitals", Hospitals, ["admin"]],
  ["/hospitals/new", F.HospitalNew, ["admin"]],
  ["/hospitals/:id/edit", F.HospitalEdit, ["admin"]],
  ["/groups", BloodGroups, ["admin"]],
  ["/donors", Donors, ["admin", "staff"]],
  ["/donors/:id/edit", F.DonorEdit, ["admin", "donor"]],
  ["/donations", Donations, ["admin", "staff"]],
  ["/donations/new", F.DonationNew, ["admin", "staff"]],
  ["/stock", Stock, ["admin", "staff"]],
  ["/units/:id/edit", F.UnitEdit, ["admin"]],
  ["/requests", Requests, ["admin", "staff"]],
  ["/requests/new", F.RequestNew, ["staff"]],
  ["/requests/:id/edit", F.RequestEdit, ["admin", "staff"]],
  ["/requests/:id", RequestDetail, ["admin", "staff"]],
  ["/alerts", Alerts, ["admin", "staff"]],
].map(([path, page, roles]) => [path, { page, roles }]);

const HOME = { admin: "/admin", staff: "/staff", donor: "/donor" };
const ROLE_LABEL = { admin: "Administrator", staff: "Hospital staff", donor: "Donor" };

// [path, label, icon]
function menu(user) {
  if (user.role === "admin")
    return [["/admin", "Dashboard", "home"], ["/requests", "Requests", "list"], ["/stock", "Stock", "box"], ["/donors", "Donors", "users"],
      ["/donations", "Donations", "activity"], ["/alerts", "Alerts", "bell"], ["/hospitals", "Hospitals", "building"],
      ["/groups", "Blood groups", "sliders"], ["/users", "Users & staff", "shield"]];
  if (user.role === "staff")
    return [["/staff", "Dashboard", "home"], ["/requests", "My requests", "list"], ["/requests/new", "New request", "plus"], ["/stock", "Stock", "box"],
      ["/donors", "Donors", "users"], ["/donations", "Donations", "activity"], ["/alerts", "Alerts", "bell"]];
  return [["/donor", "My page", "home"], [`/donors/${user.donor_id}/edit`, "My profile", "user"]];
}

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = still checking the saved Firebase login
  const [notice, setNotice] = useState("");     // why the person was sent back to the login page
  const [serverError, setServerError] = useState(""); // backend / Firebase unreachable (NOT a logout)
  const [flash, setFlash] = useState(null);
  const [navOpen, setNavOpen] = useState(false);
  const hash = useHash();
  const path = currentPath();

  // Ask the server who this Firebase user is. A definite "no" (401/403) signs out with the reason;
  // a connection problem keeps the Firebase login and offers a retry, so a server restart never logs anyone out.
  const loadProfile = useCallback(async () => {
    try {
      setUser(await api.get("/me"));
      setServerError("");
    } catch (e) {
      if (e.status === 0 || e.status === 503 || e.status >= 500) { setServerError(e.message); return; }
      setNotice(e.message);
      if (firebaseAuth) await signOut(firebaseAuth).catch(() => {});
      setUser(null);
    }
  }, []);

  // Firebase tells us when the saved login is restored, expires, or is signed out (also in another tab).
  useEffect(() => {
    if (!firebaseAuth) { setUser(null); return undefined; }
    return onAuthStateChanged(firebaseAuth, (fbUser) => {
      if (authFlow.busy) return; // Login / Register are running their own steps
      if (!fbUser) { setUser(null); return; }
      loadProfile();
    });
  }, [loadProfile]);

  // api.js raises this when the server keeps rejecting a freshly refreshed token
  useEffect(() => {
    const out = async () => { if (firebaseAuth) await signOut(firebaseAuth).catch(() => {}); setNotice("Your session ended. Please log in again."); setUser(null); };
    window.addEventListener("bb-logout", out);
    return () => window.removeEventListener("bb-logout", out);
  }, []);

  // messages disappear when you move to another page (unless just created) or after 6 seconds
  useEffect(() => { setFlash((f) => (f && Date.now() - f.at < 800 ? f : null)); setNavOpen(false); }, [hash]);
  useEffect(() => {
    if (!flash) return undefined;
    const t = setTimeout(() => setFlash(null), 6000);
    return () => clearTimeout(t);
  }, [flash]);

  const notify = useCallback((msg, type = "ok") => setFlash({ msg, type, at: Date.now() }), []);

  // act(() => api.post(...)): shows the server message or the database error
  const act = useCallback(async (fn) => {
    try {
      const r = await fn();
      if (r && r.message) notify(r.message, "ok");
      return true;
    } catch (e) {
      notify(e.message, "error");
      return false;
    }
  }, [notify]);

  const logout = async () => { if (firebaseAuth) await signOut(firebaseAuth); setNotice(""); setUser(null); navigate("/"); };

  // send people to the right start page
  useEffect(() => {
    if (user && ["/", "/login", "/register"].includes(path)) navigate(HOME[user.role]);
  }, [user, path]);

  if (serverError && !user)
    return (
      <div className="splash"><div className="card center">
        <Drop className="splash-drop" /><h2>Server not reachable</h2><p className="muted">{serverError}</p>
        <button onClick={() => { setServerError(""); loadProfile(); }}>Try again</button>
      </div></div>
    );

  if (user === undefined) return <div className="splash"><Drop className="splash-drop pulse" /></div>;

  if (!user) {
    return path === "/register"
      ? <Register />
      : <Login notice={notice} onLogin={(u) => { setNotice(""); setUser(u); navigate(HOME[u.role]); }} />;
  }

  const hit = matchRoute(ROUTES, path);
  let page;
  if (!hit) page = <Message code="404" msg="Page not found." />;
  else if (!hit.value.roles.includes(user.role)) page = <Message code="403" msg="You do not have access to this page." />;
  else { const Page = hit.value.page; page = <Page key={hash} params={hit.params} />; }

  return (
    <AppCtx.Provider value={{ user, act, notify }}>
      <div className="shell">
        <header className="topbar">
          <button className="icon-btn" onClick={() => setNavOpen(!navOpen)} aria-label="Menu"><Icon name={navOpen ? "close" : "menu"} size={22} /></button>
          <Link to={HOME[user.role]} className="brand"><Drop />BloodBridge</Link>
        </header>
        {navOpen && <div className="scrim" onClick={() => setNavOpen(false)} />}
        <aside className={"sidebar" + (navOpen ? " open" : "")}>
          <Link to={HOME[user.role]} className="brand"><Drop />BloodBridge</Link>
          <nav className="links">
            {menu(user).map(([to, label, icon]) => (
              <Link key={to} to={to} className={path === to ? "on" : ""}><Icon name={icon} />{label}</Link>
            ))}
          </nav>
          <div className="side-foot">
            <div className="who"><span className="avatar">{String(user.name || "?").trim().charAt(0).toUpperCase()}</span>
              <span><b>{user.name}</b><small>{ROLE_LABEL[user.role]}</small></span></div>
            <button className="logout" onClick={logout}><Icon name="logout" />Log out</button>
          </div>
        </aside>
        <main>
          {flash && <div className={"flash " + flash.type} role="status">{flash.msg}</div>}
          <PageBoundary key={hash}>{page}</PageBoundary>
        </main>
      </div>
    </AppCtx.Provider>
  );
}

// A crash inside one page shows a message instead of a blank screen; the menu keeps working.
class PageBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(err) { console.error("Page error:", err); }
  render() {
    return this.state.failed
      ? <div className="card center"><h2>Something went wrong on this page</h2><p className="muted">Try another menu item or reload the page.</p></div>
      : this.props.children;
  }
}

function Message({ code, msg }) {
  return <div className="card center"><h1>{code}</h1><p>{msg}</p><Link to="/" className="btn">Go home</Link></div>;
}
