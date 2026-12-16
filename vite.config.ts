import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { defineConfig } from "vite";

// L'application est installable (PWA) grâce à deux fichiers statiques de client/public :
// manifest.json et sw.js (service worker minimal, sans mise en cache).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Les bibliothèques changent rarement : les isoler améliore la mise en cache
        manualChunks: {
          "vendor-ui": ["@radix-ui/react-dialog", "@radix-ui/react-select", "@radix-ui/react-dropdown-menu"],
          "vendor-charts": ["recharts"],
        },
      },
    },
  },
  server: {
    host: "0.0.0.0", // accessible depuis le réseau local (test sur téléphone)
    port: 3000,
    fs: { strict: true, deny: ["**/.*"] },
  },
});
