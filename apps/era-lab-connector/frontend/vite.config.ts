import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import wails from "@wailsio/runtime/plugins/vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const mock = process.env.VITE_MOCK === "1";
const rootDir = path.dirname(fileURLToPath(import.meta.url));

// https://vitejs.dev/config/
export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: Number(process.env.WAILS_VITE_PORT) || 9245,
    strictPort: true,
  },
  plugins: mock ? [react()] : [react(), wails("./bindings")],
  resolve: mock
    ? {
        alias: [
          {
            find: /.*\/bindings\/era\/lab-connector\/internal\/app$/,
            replacement: path.resolve(rootDir, "src/mocks/bindings.ts"),
          },
          {
            find: "@wailsio/runtime",
            replacement: path.resolve(rootDir, "src/mocks/wails-runtime.ts"),
          },
        ],
      }
    : undefined,
});
