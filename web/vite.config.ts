import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    lib: {
      entry: path.resolve(__dirname, "src/mount-dock.tsx"),
      name: "IwuloDock",
      formats: ["es"],
      fileName: () => "dock.js",
    },
    outDir: path.resolve(__dirname, "../public/dock"),
    emptyOutDir: true,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        assetFileNames: "dock.[ext]",
      },
    },
  },
  server: {
    port: 5173,
  },
});
