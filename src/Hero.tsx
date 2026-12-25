// Duży nagłówek miejsca z zakładki „Inne”: ta sama okładka co na kafelku, tytuł i jedno zdanie.
import type { ReactNode } from "react";
import { motion } from "motion/react";
import { cover } from "./ui.tsx";
import "./place.css";

export const Hero = ({ pic, title, text, children }: { pic: string; title: string; text: string; children?: ReactNode }) => (
  <section className="hero" data-pic={pic}>
    <img src={cover(pic)} alt="" draggable={false} />
    <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 160, damping: 20 }}><h1>{title}</h1><p>{text}</p>{children}</motion.div>
  </section>
);
