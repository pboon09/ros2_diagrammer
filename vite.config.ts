import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "/ros2_diagrammer/",
  plugins: [react(), tailwindcss()],
});
