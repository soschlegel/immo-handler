"use client";

import { useId } from "react";
import { entwirfAuftragMailAktion } from "@/app/(app)/postfach/gesendet/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { FotoWahl } from "./auftrag-dialog";
import { MIETER_NENNEN_FELD } from "./felder";

const FELDER: FeldDefinition[] = [
  { name: "beschreibung", beschriftung: "Was ist zu tun?", typ: "textbereich", pflicht: true, breit: true, hinweis: "Geht so an den Handwerker. Bitte Namen und Persönliches des Mieters herausnehmen." },
  { name: "wunschtermin", beschriftung: "Gewünschter Termin", platzhalter: "z. B. in der Woche ab 11.01.", breit: true },
  { name: "angebot", beschriftung: "Vor der Ausführung ein Angebot", typ: "schalter", breit: true, hinweis: "Macht aus dem Auftrag eine Bitte um ein Angebot." },
];

/** Auftrag an den Handwerker per E-Mail (Paket „mailversand“): öffnet einen Entwurf, gesendet wird erst in der Vorschau. */
export function AuftragMailDialog({ schadenId, fotoIds, mitMieter, an, werte }: { schadenId: string; fotoIds: string[]; mitMieter: boolean; an: string | null; werte: Record<string, string> }) {
  const id = useId();
  return (
    <FormularDialog
      adresse="schadenauftrag-mail"
      mindestens="mittel"
      knopf="Auftrag per E-Mail"
      titel="Auftrag per E-Mail"
      beschreibung={an ? `Entwurf an ${an}. Text und Empfänger lassen sich danach noch ändern; gesendet wird erst nach der Vorschau.` : "Am Handwerker ist keine E-Mail-Adresse hinterlegt; Sie tragen sie im Entwurf ein. Gesendet wird erst nach der Vorschau."}
      aktion={entwirfAuftragMailAktion}
      felder={mitMieter ? [...FELDER, MIETER_NENNEN_FELD] : FELDER}
      werte={werte}
      versteckt={{ id: schadenId }}
      absenden="Entwurf öffnen"
      zusatz={(fehler) => fotoIds.length > 0 && <FotoWahl schadenId={schadenId} fotoIds={fotoIds} fehler={fehler.fotoIds} id={id} />}
    />
  );
}
