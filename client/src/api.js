// All talking to the Express server happens here. Every request carries the current Firebase ID token.
import { getIdToken } from "./auth.js";

export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

function toQuery(params) {
  if (!params) return "";
  const s = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== "" && v !== null && v !== undefined) s.append(k, v); });
  const str = s.toString();
  return str ? "?" + str : "";
}

const DOWN = "Cannot reach the BloodBridge server. Make sure it is running (cd server && npm run dev).";

async function send(method, path, body, token) {
  let res;
  try {
    res = await fetch("/api" + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: method === "GET" ? undefined : JSON.stringify(body || {}),
    });
  } catch { throw new ApiError(DOWN, 0); }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  return { res, data };
}

async function request(method, path, body) {
  let token = await getIdToken();
  let { res, data } = await send(method, path, body, token);
  // 401 = the token was rejected. Get a brand-new one from Firebase and retry once before giving up.
  if (res.status === 401 && token) {
    token = await getIdToken(true).catch(() => null);
    if (token) ({ res, data } = await send(method, path, body, token));
    if (res.status === 401 && path !== "/me") window.dispatchEvent(new Event("bb-logout"));
  }
  if (!res.ok) {
    // A non-JSON error from the dev proxy means the Express server is not running.
    if (!data && res.status >= 500) throw new ApiError(DOWN, 0);
    throw new ApiError((data && data.error) || "Request failed", res.status, data && data.code);
  }
  return data;
}

export const api = {
  get: (path, params) => request("GET", path + toQuery(params)),
  post: (path, body) => request("POST", path, body),
  put: (path, body) => request("PUT", path, body),
  del: (path) => request("DELETE", path),
};
