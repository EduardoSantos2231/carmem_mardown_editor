import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

const e2e = process.env.VITE_E2E === "1";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Em E2E o backend Wails é trocado pelo cofre em memória; em produção
    // a fachada `@/lib/api` aponta para os bindings reais.
    alias: [
      ...(e2e
        ? [
            {
              find: "@/lib/api",
              replacement: path.resolve(__dirname, "./src/test/api.fake.ts"),
            },
          ]
        : []),
      { find: "@", replacement: path.resolve(__dirname, "./src") },
    ],
  },
});
