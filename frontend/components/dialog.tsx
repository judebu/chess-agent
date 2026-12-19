"use client";

import { motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";

export function Dialog({
  title,
  subtitle,
  children,
  close,
  size = "default",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  close: () => void;
  size?: "default" | "wide";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`dialog ${size === "wide" ? "dialog-wide" : ""}`}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.currentTarget === event.target) close();
      }}
    >
      <motion.div
        className="dialog-inner"
        initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="dialog-heading">
          <div>
            <h2 id={id}>{title}</h2>
            {subtitle && <p className="dialog-subtitle">{subtitle}</p>}
          </div>
          <button type="button" className="icon-button dialog-close" onClick={close} aria-label="Close dialog">
            <X size={17} />
          </button>
        </div>
        {children}
      </motion.div>
    </dialog>
  );
}
