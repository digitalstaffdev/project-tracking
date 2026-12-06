import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  preview: {
    allowedHosts: true,
  },
  test: {
    environment: "node",
  },
});
