// Small shared pieces: formatting, badges, tiles, hooks for loading / filtering / sorting.
import { createContext, useContext, useEffect, useState, useId } from "react";
import { api } from "./api";
import { Link } from "./router.jsx";

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

export const fmtD = (v) => (v ? String(v).slice(0, 10) : "");
export const fmtDt = (v) => (v ? String(v).slice(0, 16).replace("T", " ") : "");

export function Badge({ v }) {
  return <span className={"badge " + v}>{String(v).replace(/_/g, " ")}</span>;
}

export function Drop({ className }) {
  return (
    <svg viewBox="0 0 24 28" aria-hidden="true" className={className}>
      <path d="M12 1C12 1 2 12.5 2 18a10 10 0 0 0 20 0C22 12.5 12 1 12 1z" />
    </svg>
  );
}

// Small line icons (24x24, drawn with strokes so they follow the text colour).
const ICONS = {
  home: "M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 22V12h6v10",
  list: "M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01",
  box: "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z M3.3 7L12 12l8.7-5 M12 22V12",
  users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  activity: "M22 12h-4l-3 9L9 3l-3 9H2",
  bell: "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9 M13.73 21a2 2 0 0 1-3.46 0",
  building: "M3 21h18 M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17 M10 8h4 M12 6v4 M10 21v-5h4v5",
  sliders: "M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6",
  plus: "M12 5v14 M5 12h14",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9",
  menu: "M3 12h18 M3 6h18 M3 18h18",
  close: "M18 6L6 18 M6 6l12 12",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  "eye-off": "M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94 M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19 M14.12 14.12a3 3 0 1 1-4.24-4.24 M1 1l22 22",
  check: "M20 6L9 17l-5-5",
  heart: "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z M12 6v6l4 2",
};
export function Icon({ name, size = 18 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="icon">
      {(ICONS[name] || "").split(" M").map((d, i) => <path key={i} d={i ? "M" + d : d} />)}
    </svg>
  );
}

// Password field with an eye button inside it: click to show, click again to hide.
export function PasswordInput({ value, onChange, label, required = true, minLength, autoComplete = "current-password", name, className = "" }) {
  const [show, setShow] = useState(false);
  const id = useId();
  const field = (
    <span className={"pw " + className}>
      <input id={id} name={name} type={show ? "text" : "password"} value={value} onChange={onChange} required={required}
        minLength={minLength} autoComplete={autoComplete} />
      <button type="button" className="pw-toggle" onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} title={show ? "Hide password" : "Show password"}>
        <Icon name={show ? "eye-off" : "eye"} size={18} />
      </button>
    </span>
  );
  return label ? <label htmlFor={id}>{label}{field}</label> : field;
}

export function StockBar({ avail, minimum }) {
  const pct = minimum ? (avail / (minimum * 2)) * 100 : 100;
  return <div className="bar"><i style={{ width: Math.min(pct, 100) + "%" }} /></div>;
}

// One simple stock status per blood group; detailed IDs stay internal.
export function StockTile({ s }) {
  const state = s.available_units === 0 ? "empty" : s.available_units < s.min_stock_level ? "low" : "normal";
  const label = state === "empty" ? "Out of stock" : state === "low" ? "Low stock" : "Normal";
  return (
    <div className={"tile " + state}>
      <div className="g">{s.group_name}</div>
      <div className="n">{s.available_units}</div>
      <small className="stock-state">{label}</small>
      <StockBar avail={s.available_units} minimum={s.min_stock_level} />
      <small>min {s.min_stock_level}{s.expiring_in_7_days ? ` · ${s.expiring_in_7_days} expiring soon` : ""}</small>
    </div>
  );
}

export function Head({ title, sub, children }) {
  return (
    <div className="row">
      <div><h1>{title}</h1>{sub && <p className="sub">{sub}</p>}</div>
      {children && <div className="actions">{children}</div>}
    </div>
  );
}

export const Empty = ({ cols, children }) => <tr><td colSpan={cols} className="muted">{children}</td></tr>;

// ---- loading data -------------------------------------------------------
export function useQuery(path, params) {
  const key = JSON.stringify(params || {});
  const [state, setState] = useState({ data: null, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    api.get(path, params)
      .then((data) => alive && setState({ data, error: null }))
      .catch((e) => alive && setState({ data: null, error: e.message }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, key, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}

// <Async q={query}>{(data) => ...}</Async>
export function Async({ q, children }) {
  if (q.error) return <div className="flash error">{q.error}</div>;
  if (!q.data) return <p className="muted">Loading...</p>;
  return children(q.data);
}

// ---- sorting (click a column heading) ----------------------------------------
export function useSort(key, dir = "asc") {
  const [sort, setSort] = useState({ key, dir });
  const onSort = (k) => setSort((s) => ({ key: k, dir: s.key === k && s.dir === "asc" ? "desc" : "asc" }));
  return [sort, onSort];
}

export function Th({ label, k, sort, onSort }) {
  return (
    <th>
      <a role="button" onClick={() => onSort(k)}>{label}{sort.key === k ? (sort.dir === "asc" ? " ▲" : " ▼") : ""}</a>
    </th>
  );
}

// ---- filter bar ---------------------------------------------------------
export function useFilters(initial) {
  const [form, setForm] = useState(initial);
  const [applied, setApplied] = useState(initial);
  return {
    form, applied,
    set: (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value })),
    apply: (e) => { if (e) e.preventDefault(); setApplied(form); },
    reset: () => { setForm(initial); setApplied(initial); },
  };
}

export function FilterBar({ f, children }) {
  return (
    <form className="filters" onSubmit={f.apply}>
      {children}
      <button>Filter</button>
      <button type="button" className="ghost" onClick={f.reset}>Reset</button>
    </form>
  );
}

export function Txt({ label, f, k, type = "text" }) {
  return <label>{label}<input type={type} value={f.form[k]} onChange={f.set(k)} /></label>;
}

export function Pick({ label, f, k, options, all = "all" }) {
  return (
    <label>{label}
      <select value={f.form[k]} onChange={f.set(k)}>
        <option value="">{all}</option>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}

// ---- button that calls the API, shows the message and refreshes the page ----------
export function Act({ run, done, confirm, className = "small ghost", children }) {
  const { act } = useApp();
  const onClick = async () => {
    if (confirm && !window.confirm(confirm)) return;
    const ok = await act(run);
    if (ok && done) done();
  };
  return <button className={className} onClick={onClick}>{children}</button>;
}

export function LinkBtn({ to, className = "btn small ghost", children }) {
  return <Link to={to} className={className}>{children}</Link>;
}
