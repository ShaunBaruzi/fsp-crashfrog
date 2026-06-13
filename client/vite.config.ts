import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  base: "http://host.docker.internal:8084/assets/32cc8e51-6641-11f1-b2d1-05e2bc0c0c4e/web/",
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  build: {
    rollupOptions: {
      output: {
        entryFileNames: "assets/bundleCRASHFROG-[hash].js",
        assetFileNames: (assetInfo) => {
          if (assetInfo.name?.endsWith(".css")) {
            return "assets/bundleCRASHFROG-[hash][extname]";
          }

          return "assets/[name]-[hash][extname]";
        },
        chunkFileNames: "assets/chunks-[hash].js",
      },
    },
  },
  plugins: [react()],
});
