"use client";

import { CalendarX, Pencil, Plus, Trash2, Unlink } from "lucide-react";
import type { ReactNode } from "react";
import { Button, type ButtonVariante } from "@/components/ui/button";
import { formularStufe } from "@/lib/formular/stufe";
import { leereFelder, weitererFelder } from "@/lib/formular/weiterer";
import { DatenFormular, type DatenFormularProps } from "./daten-formular";
import { FormularFenster, useFormularFenster } from "./detailfeld";

/** Kurzer Text eines Symbol-Knopfs im Drei-Punkte-Menü (`ZeilenAktionen`). */
const MENUE_TEXT: Partial<Record<string, string>> = { stift: "Bearbeiten", loeschen: "Löschen", loesen: "Lösen" };

/** Art der Aktion für den Seitenkopf (src/lib/kopf-aktionen.ts) */
const AKTION: Partial<Record<string, string>> = { stift: "bearbeiten", loeschen: "loeschen" };

const ICONS = { plus: Plus, stift: Pencil, ende: CalendarX, loeschen: Trash2, loesen: Unlink };

/** Rückmeldung nach Erfolg je Beschriftung des Absende-Knopfs (sonst „Gespeichert“). */
export const RUECKMELDUNG: Record<string, string> = {
  Anlegen: "Angelegt",
  Eintragen: "Eingetragen",
  Erfassen: "Erfasst",
  Übernehmen: "Übernommen",
  Hochladen: "Hochgeladen",
  Zuordnen: "Zugeordnet",
  Buchen: "Gebucht",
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

export interface FormularDialogProps extends Omit<DatenFormularProps, "onErfolg" | "onAbbrechen" | "onGespeichert" | "weiterer" | "mitAbschnitten" | "bezeichnung" | "rueckmeldung"> {
  knopf: string;
  knopfVariante?: ButtonVariante;
  icon?: keyof typeof ICONS;
  /** Nur das Icon zeigen; `knopf` wird zur Beschriftung für Screenreader und zum Tooltip. */
  nurIcon?: boolean;
  titel: string;
  beschreibung?: ReactNode;
  /** Kurze Rückmeldung nach Erfolg (Vorgabe passend zum Absende-Knopf, sonst „Gespeichert“); `false` ohne. Leitet die Aktion weiter, entfällt sie. */
  rueckmeldung?: string | false;
  /**
   * Name in der Adresse (`formularName("buchung", id)`), Pflicht ab sechs Feldern: Das Formular öffnet dann im Detailfeld
   * rechts neben der Seite statt als Popup. Bei bis zu fünf Feldern bleibt es ein Popup, der Name wird nicht gebraucht.
   */
  adresse?: string;
  /** Zahl der Felder im größten Zustand, wenn sie nicht in `felder` stehen (`zusatz`). */
  feldzahl?: number;
  /** Auch mit wenigen Feldern im Detailfeld (Eintrag einer Liste neben Geschwistern im Detailfeld). */
  mindestens?: "mittel";
  /** Im Seitenkopf am Handy sichtbar statt „Bearbeiten“, höchstens einmal je Seite (Regel: src/lib/kopf-aktionen.ts) */
  kopfAktion?: "bevorzugt";
}

/** Knopf, der ein Formular öffnet – als Popup oder im Detailfeld, je nach Stufe; schließt nach Erfolg und meldet kurz, was geschehen ist. */
export function FormularDialog({
  knopf,
  knopfVariante = "sekundaer",
  icon,
  nurIcon,
  titel,
  beschreibung,
  rueckmeldung,
  adresse,
  kopfAktion,
  feldzahl,
  mindestens,
  ...formular
}: FormularDialogProps) {
  const mittel = formularStufe({ felder: feldzahl ?? formular.felder.length, mindestens }) === "mittel";
  if (process.env.NODE_ENV !== "production" && mittel && !adresse) throw new Error(`Formular „${titel}“ hat mehr als fünf Felder und braucht \`adresse\` (Detailfeld).`);
  const fenster = useFormularFenster(mittel && adresse ? adresse : null);
  const meldung = rueckmeldung ?? RUECKMELDUNG[formular.absenden ?? ""] ?? "Gespeichert";
  const Icon = icon ? ICONS[icon] : null;
  return (
    <>
      {nurIcon && Icon ? (
        <Button variante={knopfVariante} groesse="icon" aria-label={knopf} title={knopf} data-menue={MENUE_TEXT[icon ?? ""]} data-aktion={AKTION[icon ?? ""]} {...fenster.knopf}>
          <Icon aria-hidden />
        </Button>
      ) : (
        <Button variante={knopfVariante} groesse="klein" data-aktion={kopfAktion ?? AKTION[icon ?? ""]} {...fenster.knopf}>
          {Icon && <Icon aria-hidden />}
          {knopf}
        </Button>
      )}
      <FormularFenster fenster={fenster} titel={titel} beschreibung={beschreibung} className="max-w-2xl">
        {fenster.offen && (
          <DatenFormular
            // Nach „… und weiterer Eintrag“ entsteht das Formular neu: leer bis auf die Werte, die stehen bleiben.
            key={fenster.weiter?.nr ?? 0}
            {...formular}
            werte={{ ...formular.werte, ...(fenster.weiter && { ...leereFelder(adresse), ...fenster.weiter.werte }) }}
            weiterer={mittel && fenster.detail ? weitererFelder(adresse) : null}
            rueckmeldung={meldung || undefined}
            onGespeichert={fenster.gespeichert}
            onErfolg={fenster.fertig}
            onAbbrechen={fenster.abbrechen}
          />
        )}
      </FormularFenster>
    </>
  );
}

const LOESCH_ARTEN = {
  loeschen: { verb: "Löschen", partizip: "Gelöscht" },
  /** nur aus einer Zuordnung nehmen; der Eintrag selbst bleibt */
  entfernen: { verb: "Entfernen", partizip: "Entfernt" },
  /** Zuordnung eines Eintrags zu einem Vorgang (Paket „vorgang“) */
  loesen: { verb: "Lösen", partizip: "Gelöst" },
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
      icon={art === "loesen" ? "loesen" : "loeschen"}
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
