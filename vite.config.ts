import type { IncomingMessage } from "node:http";
import react from "@vitejs/plugin-react";
import { loadEnv, type ProxyOptions } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = (env.API_PROXY_TARGET ?? "").trim();
  const proxy: ProxyOptions = {
    target: proxyTarget,
    changeOrigin: true,
    secure: true,
    configure: (server) => {
      server.on("proxyRes", (proxyRes: IncomingMessage) => {
        const cookies = proxyRes.headers["set-cookie"];
        if (!cookies) return;
        proxyRes.headers["set-cookie"] = cookies.map((cookie) =>
          cookie.replace(/; Secure/gi, "").replace(/; SameSite=None/gi, "; SameSite=Lax"),
        );
      });
    },
  };
  return {
    plugins: [react()],
    preview: {
      allowedHosts: true,
    },
    server: proxyTarget ? { proxy: { "/api": proxy } } : undefined,
    test: {
      environment: "node",
    },
  };
});
