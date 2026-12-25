import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import "@fontsource-variable/onest";
import "@fontsource-variable/unbounded";
import "./styles.css";
import "./more.css";
import "./soft.css";
import "./keep.css";
import "./theme.ts";
import { App } from "./App.tsx";

createRoot(document.getElementById("root")!).render(
  <MotionConfig reducedMotion="user" transition={{ type: "spring", stiffness: 170, damping: 24 }}><App /></MotionConfig>,
);
