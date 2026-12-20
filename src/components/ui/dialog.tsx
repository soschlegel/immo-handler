"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface DialogProps {
  offen: boolean;
  onSchliessen: () => void;
  titel: ReactNode;
  beschreibung?: ReactNode;
  children?: ReactNode;
  /** Knöpfe im Fuß, z. B. Abbrechen und Speichern. */
  aktionen?: ReactNode;
  className?: string;
}

/**
 * Modaler Dialog auf Basis von <dialog>: Fokusfalle, Escape und Hintergrund-Sperre liefert der Browser.
 * Klick auf den abgedunkelten Hintergrund schließt.
 */
export function Dialog({ offen, onSchliessen, titel, beschreibung, children, aktionen, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titelId = useId();
  const beschreibungId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (offen && !dialog.open) dialog.showModal();
    if (!offen && dialog.open) dialog.close();
  }, [offen]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titelId}
      aria-describedby={beschreibung ? beschreibungId : undefined}
      onClose={onSchliessen}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSchliessen();
      }}
      className={cn(
        "m-auto w-[calc(100%-2rem)] max-w-lg rounded-xl border border-rand bg-flaeche p-0 text-text shadow-2xl",
        "backdrop:bg-black/40 backdrop:backdrop-blur-[2px]",
        className,
      )}
    >
      {/* Ohne Inhalt folgt der Fuß direkt; dann Abstand, damit der Text nicht an dessen Linie stößt. */}
      <div className={cn("flex items-start justify-between gap-4 px-5 pt-5", !children && "pb-4")}>
        <div>
          <h2 id={titelId} className="text-base font-semibold tracking-tight">
            {titel}
          </h2>
          {beschreibung && (
            <p id={beschreibungId} className="mt-1 text-sm text-gedaempft">
              {beschreibung}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onSchliessen}
          aria-label="Schließen"
          className="-mt-1 -mr-1 rounded-md p-1.5 text-gedaempft hover:bg-flaeche-2 hover:text-text"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {children && <div className="px-5 py-4 text-sm">{children}</div>}
      {aktionen && (
        <div className="flex justify-end gap-2 border-t border-rand bg-flaeche-2/50 px-5 py-3">{aktionen}</div>
      )}
    </dialog>
  );
}
