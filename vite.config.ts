import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Biblioteki 3D ładują się później; bez tego Vite przeładowałby stronę w trakcie rejestracji.
  optimizeDeps: { include: ["three", "three/addons/utils/BufferGeometryUtils.js", "@react-three/fiber"] },
});
