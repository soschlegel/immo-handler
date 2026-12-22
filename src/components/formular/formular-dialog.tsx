"use client";

import { CalendarX, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { DatenFormular, type DatenFormularProps } from "./daten-formular";

const ICONS = { plus: Plus, stift: Pencil, ende: CalendarX, loeschen: Trash2 };

/** Rückmeldung nach Erfolg je Beschriftung des Absende-Knopfs (sonst „Gespeichert“). */
const RUECKMELDUNG: Record<string, string> = {
  Anlegen: "Angelegt",
  Eintragen: "Eingetragen",
  Erfassen: "Erfasst",
  Übernehmen: "Übernommen",
  Hochladen: "Hochgeladen",
  Zuordnen: "Zugeordnet",
  Kopieren: "Kopiert",
  Setzen: "Gesetzt",
  Beenden: "Beendet",
  Bestätigen: "Bestätigt",
  Freischalten: "Freigeschaltet",
  Widerrufen: "Widerrufen",
  Trennen: "Getrennt",
  Aussperren: "Ausgesperrt",
  Abschalten: "Abgeschaltet",
  "PDF erzeugen": "PDF erzeugt",
  "Passwort ändern": "Passwort geändert",
  Löschen: "Gelöscht",
  Entfernen: "Entfernt",
  Verwerfen: "Verworfen",
};

export interface FormularDialogProps extends Omit<DatenFormularProps, "onErfolg" | "onAbbrechen"> {
  knopf: string;
  knopfVariante?: ButtonVariante;
  icon?: keyof typeof ICONS;
  /** Nur das Icon zeigen; `knopf` wird zur Beschriftung für Screenreader und zum Tooltip. */
  nurIcon?: boolean;
  titel: string;
  beschreibung?: ReactNode;
  /** Kurze Rückmeldung nach Erfolg (Vorgabe passend zum Absende-Knopf, sonst „Gespeichert“); `false` ohne. Leitet die Aktion weiter, entfällt sie. */
  rueckmeldung?: string | false;
}

/** Knopf, der ein Formular im Dialog öffnet; schließt nach Erfolg und meldet kurz, was geschehen ist. */
export function FormularDialog({
  knopf,
  knopfVariante = "sekundaer",
  icon,
  nurIcon,
  titel,
  beschreibung,
  rueckmeldung,
  ...formular
}: FormularDialogProps) {
  const [offen, setOffen] = useState(false);
  const meldung = rueckmeldung ?? RUECKMELDUNG[formular.absenden ?? ""] ?? "Gespeichert";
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
        {offen && (
          <DatenFormular
            {...formular}
            onErfolg={() => {
              setOffen(false);
              if (meldung) zeigeRueckmeldung(meldung);
            }}
            onAbbrechen={() => setOffen(false)}
          />
        )}
      </Dialog>
    </>
  );
}

const LOESCH_ARTEN = {
  loeschen: { verb: "Löschen", partizip: "Gelöscht" },
  /** nur aus einer Zuordnung nehmen; der Eintrag selbst bleibt */
  entfernen: { verb: "Entfernen", partizip: "Entfernt" },
  /** Entwürfe und Eingänge */
  verwerfen: { verb: "Verwerfen", partizip: "Verworfen" },
} as const;

/**
 * Löschen mit Rückfrage, einheitlich für alle Einträge: Knopf (mit Text oder nur Symbol), Titel „… löschen?“,
 * Text darüber, was geschieht, optional Aufzählung dessen, was mitgelöscht wird, und der Knopf „Löschen“ (bzw.
 * „Entfernen“/„Verwerfen“). Leitet die Aktion nach Erfolg weiter, ist das die Rückmeldung; sonst erscheint
 * „Gelöscht“.
 */
export function LoeschenDialog({
  aktion,
  id,
  versteckt,
  was,
  art = "loeschen",
  knopf,
  nurIcon = false,
  titel,
  text,
  mitgeloescht,
  sperre = false,
}: {
  aktion: DatenFormularProps["aktion"];
  /** Id des Eintrags (Feld `id`); für andere Felder `versteckt` */
  id?: string;
  versteckt?: Record<string, string>;
  /** Bezeichnung für den Titel, z. B. „Buchung“ → „Buchung löschen?“ */
  was: string;
  art?: keyof typeof LOESCH_ARTEN;
  /** Beschriftung des Knopfs (bei `nurIcon` für Screenreader und Tooltip); Vorgabe das Verb */
  knopf?: string;
  nurIcon?: boolean;
  titel?: string;
  /** Was geschieht; Vorgabe „Das lässt sich nicht rückgängig machen.“ */
  text?: ReactNode;
  /** Was mitgelöscht wird, je Zeile ein Text (z. B. „3 Szenarien“); nur Arten, die es gibt */
  mitgeloescht?: string[];
  /** Hinweis, dass nur gelöscht werden kann, woran nichts mehr hängt (Löschsperre im Dienst) */
  sperre?: boolean;
}) {
  const { verb, partizip } = LOESCH_ARTEN[art];
  return (
    <FormularDialog
      knopf={knopf ?? verb}
      nurIcon={nurIcon}
      knopfVariante="geist"
      icon="loeschen"
      titel={titel ?? `${was} ${verb.toLowerCase()}?`}
      aktion={aktion}
      felder={[]}
      versteckt={{ ...(id ? { id } : {}), ...versteckt }}
      absenden={verb}
      absendenVariante="gefahr"
      rueckmeldung={partizip}
      vorspann={
        <div className="flex flex-col gap-2 text-gedaempft">
          <p>
            {text ?? "Das lässt sich nicht rückgängig machen."}
            {sperre && " Gelöscht werden kann nur, woran nichts mehr hängt."}
          </p>
          {mitgeloescht && mitgeloescht.length > 0 && (
            <div>
              <p className="font-medium text-text">Mitgelöscht werden:</p>
              <ul className="mt-1 list-disc pl-5">
                {mitgeloescht.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      }
    />
  );
}
