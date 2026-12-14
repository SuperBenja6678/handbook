import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Capacitor loads the exported HTML/CSS/JS in its own WebView, so the app
  // ships as static files in `out/` — the `webDir` that capacitor.config.ts
  // points at.
  output: "export",
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
