import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  // Project Pages serve from a subpath; the default "/" 404s every asset.
  base: "/ros2_diagrammer/",
  plugins: [react(), tailwindcss()],
});
