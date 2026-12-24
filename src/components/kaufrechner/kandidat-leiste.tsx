"use client";

// Leiste eines Kaufkandidaten (Paket „kaufrechner“): Status mit einem Klick, „Verworfen“ mit optionaler Notiz, Link zur
// Anzeige (abgerufen nur unter „Exposé“ auf Knopfdruck, Paket „kauf2“) und „Gekauft – in den Bestand übernehmen“ (nur wer darf; die Seite entscheidet).

import { ExternalLink } from "lucide-react";
import { useActionState } from "react";
import { setzeKandidatStatusAktion, uebernimmInBestandAktion } from "@/app/(app)/kaufkandidaten/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { formularName } from "@/lib/formular/adresse";
import { START } from "@/components/formular/typen";
import { Meldung } from "@/components/ui/meldung";
import { cn } from "@/lib/cn";
import { datumZuEingabe, heute } from "@/lib/datum";
import { formatiereCent } from "@/lib/kaufrechner/format";
import { formatiereBp } from "@/lib/prozent";
import { KANDIDATEN_STATUS, STATUS_BEZEICHNUNG, type ObjektStatus } from "@/lib/objekt-status";

export interface UebernahmeSzenario {
  id: string;
  name: string;
  hauptszenario: boolean;
  darlehen: { name: string; betragCent: number }[];
  /** Paket „steuer“: vorgeschlagene Abschreibungsreihe (null = Eigennutzung, keine) */
  abschreibung?: { bemessungCent: number; satzBp: number } | null;
}

export function KandidatLeiste({
  objekt,
  schreiben,
  uebernehmen,
  szenarien,
}: {
  objekt: { id: string; version: number; status: ObjektStatus; anzeigeUrl: string | null; angebotspreisCent: number | null };
  schreiben: boolean;
  /** „In den Bestand übernehmen“ anbieten (ADMIN bzw. wer das Objekt ändern darf, Web-Sitzung) */
  uebernehmen: boolean;
  szenarien: UebernahmeSzenario[];
}) {
  const [zustand, ausloesen, laeuft] = useActionState(setzeKandidatStatusAktion, START);
  const haupt = szenarien.find((s) => s.hauptszenario) ?? szenarien[0];
  return (
    <section aria-label="Kaufkandidat" className="mb-6 flex flex-col gap-3 rounded-xl border border-akzent/30 bg-akzent-weich/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="font-medium">
          Kaufkandidat{objekt.angebotspreisCent !== null && <> · Angebot {formatiereCent(objekt.angebotspreisCent)}</>}
        </p>
        {objekt.anzeigeUrl && (
          <a href={objekt.anzeigeUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-1.5 text-akzent underline-offset-4 hover:underline">
            <ExternalLink className="size-4" aria-hidden />
            Zur Anzeige
          </a>
        )}
      </div>
      <form action={ausloesen} className="flex flex-wrap gap-1.5">
        <input type="hidden" name="id" value={objekt.id} />
        <input type="hidden" name="baseVersion" value={objekt.version} />
        {KANDIDATEN_STATUS.map((s) => (
          <button
            key={s}
            type="submit"
            name="status"
            value={s}
            disabled={!schreiben || laeuft || objekt.status === s}
            aria-pressed={objekt.status === s}
            className={cn(
              "min-h-10 rounded-full px-3 text-sm ring-1 ring-inset ring-rand disabled:cursor-default",
              objekt.status === s ? "bg-akzent font-medium text-akzent-text ring-akzent" : "bg-flaeche text-gedaempft hover:text-text",
            )}
          >
            {STATUS_BEZEICHNUNG[s]}
          </button>
        ))}
        {objekt.status === "VERWORFEN" && <span className="inline-flex min-h-10 items-center rounded-full bg-flaeche-2 px-3 text-sm font-medium">Verworfen</span>}
      </form>
      {zustand.status === "fehler" && <Meldung>{zustand.meldung}</Meldung>}
      {schreiben && (
        <div className="flex flex-wrap gap-2">
          {objekt.status !== "VERWORFEN" && (
            <FormularDialog
              knopf="Verwerfen"
              titel="Kandidat verwerfen"
              beschreibung="Das Objekt bleibt mit allen Angaben erhalten und lässt sich später wieder auf einen Status setzen."
              aktion={setzeKandidatStatusAktion}
              felder={[{ name: "notiz", beschriftung: "Notiz (optional)", typ: "textbereich", hinweis: "Wird mit Datum an die Notiz des Objekts angehängt.", breit: true }]}
              versteckt={{ id: objekt.id, baseVersion: String(objekt.version), status: "VERWORFEN" }}
              absenden="Verwerfen"
            />
          )}
          {uebernehmen && haupt && objekt.status !== "VERWORFEN" && (
            <FormularDialog
              adresse={formularName("bestand", objekt.id)} mindestens="mittel"
              knopf="Gekauft – in den Bestand übernehmen"
              knopfVariante="primaer"
              titel="In den Bestand übernehmen"
              beschreibung="Setzt den Status auf Bestand, trägt Kaufpreis und Kaufdatum in die Einheiten ein (nur wo noch keiner steht) und legt die gewählten Darlehen und auf Wunsch die Abschreibung an. Danach zählt das Objekt in allen Auswertungen."
              aktion={uebernimmInBestandAktion}
              felder={[
                { name: "szenarioId", beschriftung: "Szenario", typ: "auswahl", pflicht: true, optionen: szenarien.map((s) => ({ wert: s.id, text: s.name })) },
                { name: "kaufdatum", beschriftung: "Kaufdatum", typ: "datum", pflicht: true },
              ]}
              werte={{ szenarioId: haupt.id, kaufdatum: datumZuEingabe(heute()) }}
              versteckt={{ id: objekt.id, baseVersion: String(objekt.version) }}
              absenden="Übernehmen"
              zusatz={() => (
                <>
                {haupt.abschreibung && (
                  <fieldset className="col-span-full flex flex-col gap-2 text-sm">
                    <legend className="mb-1 font-medium">Abschreibung (Steuer-Report)</legend>
                    <label className="flex min-h-11 items-center gap-2">
                      <input type="checkbox" name="abschreibung" value="ja" defaultChecked className="size-5" />
                      Abschreibungsreihe anlegen: {formatiereCent(haupt.abschreibung.bemessungCent)} × {formatiereBp(haupt.abschreibung.satzBp, "ohneNullen")} ab dem Kaufdatum
                    </label>
                    <span className="text-xs text-gedaempft">
                      Gebäudeanteil von Kaufpreis und Nebenkosten laut Hauptszenario (bei einem anderen Szenario dessen Werte). Überschlag, keine
                      Steuerberatung – bitte mit dem Kaufvertrag prüfen; später an der Einheit änderbar.
                    </span>
                  </fieldset>
                )}
                {haupt.darlehen.length > 0 ? (
                  <fieldset className="col-span-full flex flex-col gap-2 text-sm">
                    <legend className="mb-1 font-medium">Darlehen des Hauptszenarios anlegen</legend>
                    {haupt.darlehen.map((d, i) => (
                      <label key={i} className="flex min-h-11 items-center gap-2">
                        <input type="checkbox" name="darlehen" value={String(i)} defaultChecked={d.betragCent > 0} className="size-5" />
                        {d.name} · {formatiereCent(d.betragCent)}
                      </label>
                    ))}
                    <span className="text-xs text-gedaempft">Bei einem anderen Szenario gelten dessen Darlehen in derselben Reihenfolge.</span>
                  </fieldset>
                ) : null}
                </>
              )}
            />
          )}
        </div>
      )}
    </section>
  );
}
