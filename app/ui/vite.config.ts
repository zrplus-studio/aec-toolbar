import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// One self-contained HTML file: WebView2 can load it from disk with no web server.
export default defineConfig({
  plugins: [react(), tailwindcss(), viteSingleFile()],
  server: { fs: { allow: ["../.."] } },
});
