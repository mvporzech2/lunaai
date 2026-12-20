import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Biblioteki 3D ładują się później; bez tego Vite przeładowałby stronę w trakcie rejestracji.
  optimizeDeps: { include: ["three", "three/addons/environments/RoomEnvironment.js", "three/addons/loaders/GLTFLoader.js", "three/addons/utils/SkeletonUtils.js", "@react-three/fiber", "@mediapipe/tasks-vision"] },
});
