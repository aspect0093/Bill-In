import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import pkg from "./package.json";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiPort = env.PORT || "3001";
  const frontendPort = Number(env.FRONTEND_PORT) || 5173;
  return {
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },
    plugins: [react()],
    root: "client",
    build: { outDir: "dist", emptyOutDir: true },
    server: {
      host: true,
      allowedHosts: true,
      port: frontendPort,
      proxy: {
        "/api": `http://localhost:${apiPort}`,
        "/uploads": `http://localhost:${apiPort}`,
        "/site.webmanifest": `http://localhost:${apiPort}`,
        "/favicon.ico": `http://localhost:${apiPort}`,
        "/favicon-16x16.png": `http://localhost:${apiPort}`,
        "/favicon-32x32.png": `http://localhost:${apiPort}`,
        "/apple-touch-icon.png": `http://localhost:${apiPort}`,
        "/icon-192.png": `http://localhost:${apiPort}`,
        "/icon-512.png": `http://localhost:${apiPort}`,
      },
    },
    preview: {
      host: true,
      allowedHosts: true,
      port: frontendPort,
    },
  };
});
