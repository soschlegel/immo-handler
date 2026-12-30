"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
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
 * Klick auf den abgedunkelten Hintergrund und Escape schließen nur, solange im Dialog nichts eingegeben wurde; sonst
 * bleibt er offen und weist darauf hin. „Abbrechen“ und das Kreuz schließen immer.
 * Er entsteht erst beim ersten Öffnen (Paket „klicks“): Listen mit einem Dialog je Zeile trugen sonst Dutzende leere Dialoge im HTML. Danach
 * bleibt er stehen, damit der Browser beim Schließen den Fokus zurückgibt.
 */
export function Dialog(props: DialogProps) {
  const [gebraucht, setGebraucht] = useState(props.offen);
  if (props.offen && !gebraucht) setGebraucht(true);
  return gebraucht || props.offen ? <DialogFenster {...props} /> : null;
}

function DialogFenster({ offen, onSchliessen, titel, beschreibung, children, aktionen, className }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titelId = useId();
  const beschreibungId = useId();
  // Eingaben seit dem Öffnen (Ereignisse `input`/`change` aus dem Dialog); versteckte Felder lösen keine aus.
  const geaendert = useRef(false);
  const [warnung, setWarnung] = useState(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (offen && !dialog.open) {
      geaendert.current = false;
      setWarnung(false);
      dialog.showModal();
    }
    if (!offen && dialog.open) dialog.close();
  }, [offen]);

  /** Schließen ohne ausdrücklichen Knopf (Hintergrund, Escape): bei Eingaben nur warnen. */
  function nebenbeiSchliessen(): boolean {
    if (!geaendert.current) return true;
    setWarnung(true);
    return false;
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={titelId}
      aria-describedby={beschreibung ? beschreibungId : undefined}
      // Das Ereignis kommt verzögert: Ist der Dialog inzwischen wieder offen, gehört es zum vorigen Schließen.
      onClose={(e) => {
        if (!e.currentTarget.open) onSchliessen();
      }}
      // Escape schon beim Tastendruck abfangen: Das `cancel`-Ereignis lässt Chrome ohne vorherige Nutzeraktion im
      // Dialog nicht abbrechen; `cancel` bleibt für andere Wege (z. B. Zurück-Geste).
      onKeyDown={(e) => {
        if (e.key === "Escape" && !nebenbeiSchliessen()) e.preventDefault();
      }}
      onCancel={(e) => {
        if (!nebenbeiSchliessen()) e.preventDefault();
      }}
      onInput={() => {
        geaendert.current = true;
      }}
      onChange={() => {
        geaendert.current = true;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && nebenbeiSchliessen()) onSchliessen();
      }}
      className={cn(
        // Nie höher als der Bildschirm: Der Inhalt scrollt im Dialog, die Knöpfe bleiben erreichbar.
        "m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-rand bg-flaeche p-0 text-text shadow-2xl",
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
          className="dialog-kreuz -mt-1 -mr-1 rounded-md p-1.5 text-gedaempft hover:bg-flaeche-2 hover:text-text"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      {warnung && (
        <p role="status" className="mx-5 mt-3 rounded-lg border border-akzent/20 bg-akzent-weich px-3.5 py-2.5 text-sm font-medium text-akzent-weich-text">
          Ihre Eingaben sind noch nicht gespeichert. Zum Verwerfen „Abbrechen“ wählen.
        </p>
      )}
      {children && <div className="@container px-5 py-4 text-sm">{children}</div>}
      {aktionen && (
        <div className="flex justify-end gap-2 border-t border-rand bg-flaeche-2/50 px-5 py-3">{aktionen}</div>
      )}
    </dialog>
  );
}
