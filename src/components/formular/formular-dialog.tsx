"use client";

import { CalendarX, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DatenFormular, type DatenFormularProps } from "./daten-formular";

const ICONS = { plus: Plus, stift: Pencil, ende: CalendarX, loeschen: Trash2 };

export interface FormularDialogProps extends Omit<DatenFormularProps, "onErfolg" | "onAbbrechen"> {
  knopf: string;
  knopfVariante?: ButtonVariante;
  icon?: keyof typeof ICONS;
  /** Nur das Icon zeigen; `knopf` wird zur Beschriftung für Screenreader und zum Tooltip. */
  nurIcon?: boolean;
  titel: string;
  beschreibung?: ReactNode;
}

/** Knopf, der ein Formular im Dialog öffnet; schließt nach Erfolg. */
export function FormularDialog({
  knopf,
  knopfVariante = "sekundaer",
  icon,
  nurIcon,
  titel,
  beschreibung,
  ...formular
}: FormularDialogProps) {
  const [offen, setOffen] = useState(false);
  const Icon = icon ? ICONS[icon] : null;
  return (
    <>
      {nurIcon && Icon ? (
        <Button variante={knopfVariante} groesse="icon" aria-label={knopf} title={knopf} onClick={() => setOffen(true)}>
          <Icon aria-hidden />
        </Button>
      ) : (
        <Button variante={knopfVariante} groesse="klein" onClick={() => setOffen(true)}>
          {Icon && <Icon aria-hidden />}
          {knopf}
        </Button>
      )}
      <Dialog
        offen={offen}
        onSchliessen={() => setOffen(false)}
        titel={titel}
        beschreibung={beschreibung}
        className="max-h-[calc(100dvh-2rem)] max-w-2xl overflow-y-auto"
      >
        {offen && <DatenFormular {...formular} onErfolg={() => setOffen(false)} onAbbrechen={() => setOffen(false)} />}
      </Dialog>
    </>
  );
}

/** Löschen mit Rückfrage. Die Aktion leitet nach Erfolg selbst weiter. */
export function LoeschenDialog({
  aktion,
  id,
  was,
  text,
}: {
  aktion: DatenFormularProps["aktion"];
  id: string;
  was: string;
  text?: string;
}) {
  return (
    <FormularDialog
      knopf="Löschen"
      knopfVariante="geist"
      icon="loeschen"
      titel={`${was} löschen?`}
      aktion={aktion}
      felder={[]}
      versteckt={{ id }}
      absenden="Endgültig löschen"
      absendenVariante="gefahr"
      vorspann={
        <p className="text-gedaempft">
          {text ?? "Das lässt sich nicht rückgängig machen."} Gelöscht werden kann nur, woran nichts mehr hängt.
        </p>
      }
    />
  );
}
