import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// In development the React app runs on :5173 and forwards /api calls to the Express server.
// The target defaults to http://127.0.0.1:5000 (same as PORT in server/.env); override with VITE_API_PROXY_TARGET in client/.env.
// 127.0.0.1 (not "localhost") avoids Node resolving localhost to IPv6 ::1 while the server listens on IPv4.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.VITE_API_PROXY_TARGET || "http://127.0.0.1:5000";
  return {
    plugins: [react()],
    server: { port: 5173, strictPort: true, proxy: { "/api": { target, changeOrigin: true } } },
    preview: { port: 5173, proxy: { "/api": { target, changeOrigin: true } } },
  };
});
