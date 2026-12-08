// A tiny hash router (#/requests/5). No extra library and no server setup needed.
import { useEffect, useState } from "react";

export const currentPath = () => (window.location.hash.slice(1) || "/").split("?")[0];

export function currentParams() {
  const q = window.location.hash.split("?")[1] || "";
  return Object.fromEntries(new URLSearchParams(q));
}

export const navigate = (to) => { window.location.hash = to; };

export function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const onChange = () => setHash(window.location.hash);
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return hash;
}

// routes = [[pattern, value], ...]  pattern like "/requests/:id". First match wins.
export function matchRoute(routes, path) {
  for (const [pattern, value] of routes) {
    const keys = [];
    const re = new RegExp("^" + pattern.replace(/:([a-z]+)/g, (_, k) => { keys.push(k); return "([^/]+)"; }) + "/?$");
    const m = re.exec(path);
    if (m) {
      const params = {};
      keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      return { value, params };
    }
  }
  return null;
}

export function Link({ to, className, children }) {
  return <a href={"#" + to} className={className}>{children}</a>;
}
