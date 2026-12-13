"use client";

import { type ReactNode } from "react";
import { motion, type HTMLMotionProps } from "motion/react";
import { EXPO } from "../lib/motion";

/** A card landing in reading order: up, a touch of scale, settle. */
export function Land({
  i = 0,
  className = "",
  children,
  as = "section",
  label,
  immediate = false,
  ...props
}: HTMLMotionProps<"div"> & {
  i?: number;
  children: ReactNode;
  as?: "section" | "div";
  label?: string;
  immediate?: boolean;
}) {
  const Comp = as === "section" ? motion.section : motion.div;
  return (
    <Comp
      aria-label={label}
      {...props}
      className={className}
      initial={immediate ? false : { opacity: 0, y: 26, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.9, ease: EXPO, delay: 0.05 + i * 0.07 }}
    >
      {children}
    </Comp>
  );
}
