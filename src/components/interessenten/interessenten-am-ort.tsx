import Link from "next/link";
import { FormularLink } from "@/components/formular/formular-link";
import { formatiereZeitpunkt, heute as heuteBerechnen } from "@/lib/datum";
import { formularSeite } from "@/lib/formular/adresse";
import { MAX_OFFEN_GESAMT } from "@/lib/interessenten/arten";
import type { Akteur } from "@/server/access/regeln";
import type { OrtRechte } from "@/server/access/sicht";
import { listeInteressenten } from "@/server/dienste/interessenten";
import { listeEinladungslinks } from "@/server/dienste/interessenten-linkliste";
import { holeOffenenLink, linkVorgaben, MELDUNG_VERMIETER_FEHLT } from "@/server/dienste/interessenten-links";
import { linkFelder, linkWerte } from "./felder";
import { InteressentenListe } from "./interessenten-liste";
import { LinkAktionen } from "./link-aktionen";
import { LinkListe } from "./linkliste";
import { LinkDialog } from "./link-dialog";

/** Offene Interessenten einer Einheit mit Anlegen und offenem Link für Aushang oder Anzeige. */
export async function InteressentenAmOrt({ akteur, wohnungId, rechte }: { akteur: Akteur; wohnungId: string; rechte: OrtRechte }) {
  const web = rechte.schreiben && akteur.art === "sitzung";
  const ort = { art: "wohnung" as const, id: wohnungId };
  const [offen, alle, persoenliche, link, vorgaben] = await Promise.all([
    listeInteressenten(akteur, { ort, stand: "offen", proSeite: 20 }),
    listeInteressenten(akteur, { ort, proSeite: 1 }),
    listeEinladungslinks(akteur, { ort, nurPersoenliche: true, proSeite: 10 }),
    web ? holeOffenenLink(akteur, wohnungId) : null,
    web ? linkVorgaben(akteur, wohnungId) : null,
  ]);
  return (
    <section aria-labelledby="interessenten-titel" id="interessenten" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 id="interessenten-titel" className="text-base font-semibold tracking-tight">
          Interessenten{offen.gesamt > 0 ? ` (${offen.gesamt})` : ""}
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {alle.gesamt > offen.eintraege.length && (
            <Link href={`/interessenten?ort=wohnung:${wohnungId}&stand=alle`} className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
              Alle {alle.gesamt}
            </Link>
          )}
          {web && (
            <FormularLink href={formularSeite("/interessenten/neu", { wohnung: wohnungId }, `/wohnungen/${wohnungId}?reiter=mietverhaeltnisse`)} icon="plus">
              Interessent anlegen
            </FormularLink>
          )}
        </div>
      </div>
      <InteressentenListe interessenten={offen.eintraege} heute={heuteBerechnen()} leerText="Keine offenen Interessenten." />
      {persoenliche.gesamt > 0 && (
        <div className="mt-5" data-testid="links-der-einheit">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Offene Links an Interessenten ({persoenliche.gesamt})</h3>
            {persoenliche.gesamt > persoenliche.eintraege.length && (
              <Link href={`/interessenten/links?ort=wohnung:${wohnungId}`} className="text-sm font-medium text-akzent underline-offset-4 hover:underline">
                Alle anzeigen
              </Link>
            )}
          </div>
          <LinkListe links={persoenliche.eintraege} jetzt={new Date()} leerText="Keine offenen Links." />
        </div>
      )}
      {web && vorgaben && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-gedaempft" data-testid="offener-link">
          {vorgaben.vermieterFehlt ? (
            <p className="lesebreite">{MELDUNG_VERMIETER_FEHLT}</p>
          ) : (
            <>
              <p className="min-w-0 flex-1 basis-60">
                {link ? `Offener Link gültig bis ${formatiereZeitpunkt(link.laeuftAbAm)} Uhr, ${link.eingaenge} von höchstens ${MAX_OFFEN_GESAMT} Anfragen in 30 Tagen.` : "Offener Link für Aushang oder Anzeige: Wer ihn ausfüllt, steht hier als neue Anfrage."}
              </p>
              <LinkDialog
                adresse="offenerlink-neu"
                knopf={link ? "Neuen offenen Link erzeugen" : "Offenen Link erzeugen"}
                titel="Offenen Link erzeugen"
                beschreibung="Fragt nur Name, eine Kontaktangabe und Wunschtermine. Gefragt und gezeigt wird, was Sie hier freigeben."
                felder={linkFelder("BESICHTIGUNG", vorgaben)}
                werte={linkWerte("BESICHTIGUNG", vorgaben)}
                versteckt={{ wohnungId }}
                einmalig={false}
              />
              {link && <LinkAktionen l={{ id: link.id, mitPin: false, pinFehlversuche: 0, pinGesperrtAm: null }} offen />}
            </>
          )}
        </div>
      )}
    </section>
  );
}
