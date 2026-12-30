import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => ({
  ...(["candidate","public-preview","r3"].includes(mode) && { publicDir: false, envDir: false, envPrefix: "WAYLINE_PUBLIC_BUILD_" }),
  ...(["mac","hosted"].includes(mode) && {envDir:false,envPrefix:mode==="mac"?"WAYLINE_MAC_BUILD_":"WAYLINE_HOSTED_BUILD_",define:{
    "import.meta.env.VITE_AMAP_KEY":"window.waylineBrowserKey",
    "import.meta.env.VITE_AMAP_DAY_STYLE":"window.waylineMapStyle"
  }}),
  ...(mode==="r3" && {build:{rollupOptions:{input:"r3.html"}}}),
  plugins: [react(), mode==="hosted" && {
    name:"wayline-hosted-entry",
    transformIndexHtml: html => html.replace("<head>",'<head><meta name="wayline-build" content="hosted">')
  }],
  server: {
    // Keep development requests same-origin, including isolated UI test ports.
    proxy: { "/api": "http://127.0.0.1:8787" },
  },
}));
