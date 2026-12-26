import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  ...(["candidate","public-preview","r3"].includes(mode) && { publicDir: false, envDir: false, envPrefix: "WAYLINE_PUBLIC_BUILD_" }),
  ...(mode==="mac" && {envDir:false,envPrefix:"WAYLINE_MAC_BUILD_",define:{
    "import.meta.env.VITE_AMAP_KEY":"window.waylineBrowserKey",
    "import.meta.env.VITE_AMAP_DAY_STYLE":"window.waylineMapStyle"
  }}),
  ...(mode==="r3" && {build:{rollupOptions:{input:"r3.html"}}}),
  plugins: [react()],
  server: {
    // Keep development requests same-origin, including isolated UI test ports.
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
}));
