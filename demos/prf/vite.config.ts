import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    outDir: "../../docs/public/prf-demo",
    emptyOutDir: true,
  },
});
