"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";

export function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return <dialog ref={ref} className="dialog" aria-labelledby={id}
    onCancel={(event) => { event.preventDefault(); close(); }}
    onClick={(event) => { if (event.currentTarget === event.target) close(); }}>
    <div className="dialog-inner">
      <div className="dialog-heading">
        <h2 id={id}>{title}</h2>
        <button type="button" className="icon-button" onClick={close} aria-label="Close dialog"><X size={18} /></button>
      </div>
      {children}
    </div>
  </dialog>;
}
