import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// L'API est servie sous /api, sur la même origine que l'application :
// le cookie de session fonctionne sans configuration CORS.
const proxy = {
  "/api": {
    target: "http://127.0.0.1:3001",
    rewrite: (chemin: string) => chemin.replace(/^\/api/, ""),
  },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { proxy },
  preview: { proxy },
});
