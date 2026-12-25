import { widerrufeLinkAktion } from "@/app/(app)/interessenten/aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Karte, KarteInhalt, KarteKopf } from "@/components/ui/karte";
import { formatiereZeitpunkt } from "@/lib/datum";
import { formularName } from "@/lib/formular/adresse";
import { PHASE_TEXT, PHASEN, type InteressentStand } from "@/lib/interessenten/arten";
import { istBeendet, PHASE_VORAUSSETZUNG, phaseErlaubt } from "@/lib/interessenten/regeln";
import { MELDUNG_VERMIETER_FEHLT, type LinkVorgaben } from "@/server/dienste/interessenten-links";
import type { InteressentLinkAnsicht } from "@/server/interessenten/laden";
import { linkFelder, linkWerte } from "./felder";
import { LinkDialog } from "./link-dialog";

/** Links je Zeitpunkt: Stand, erzeugen, widerrufen. Gesperrte nennen den Grund. */
export function LinksKarte({ id, stand, links, vorgaben }: { id: string; stand: InteressentStand; links: InteressentLinkAnsicht[]; vorgaben: LinkVorgaben }) {
  const anmietung = links.filter((l) => l.phase === "ANMIETUNG" && l.angaben?.phase === "ANMIETUNG").at(-1)?.angaben;
  const stelle = anmietung?.phase === "ANMIETUNG" && anmietung.daten.oeffentlicheStelle === true;
  return (
    <Karte data-testid="links-karte">
      <KarteKopf titel="Links für Angaben ohne Konto" beschreibung="Die Person füllt selbst aus. Sie geben den Link weiter, die App verschickt nichts." />
      {istBeendet(stand) ? (
        <KarteInhalt>
          <p className="text-sm text-gedaempft">{PHASE_VORAUSSETZUNG.BESICHTIGUNG}</p>
        </KarteInhalt>
      ) : vorgaben.vermieterFehlt ? (
        <KarteInhalt>
          <p className="lesebreite text-sm text-gedaempft">{MELDUNG_VERMIETER_FEHLT}</p>
        </KarteInhalt>
      ) : (
        <ul className="divide-y divide-rand">
          {PHASEN.map((p) => {
            const gueltig = links.find((l) => l.phase === p && l.gueltig);
            const erlaubt = phaseErlaubt(p, stand);
            return (
              <li key={p} className="flex flex-col gap-2 px-5 py-3.5 text-sm" data-phase={p}>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-medium">{PHASE_TEXT[p].titel}</span>
                  {gueltig && <Abzeichen ton="erfolg">Link gültig</Abzeichen>}
                </div>
                <p className="lesebreite text-xs text-gedaempft">{!erlaubt ? PHASE_VORAUSSETZUNG[p] : gueltig ? `Gültig bis ${formatiereZeitpunkt(gueltig.laeuftAbAm)} Uhr. ${gueltig.angabenAm ? `Zuletzt ausgefüllt am ${formatiereZeitpunkt(gueltig.angabenAm)} Uhr.` : "Noch nichts eingegangen."}` : PHASE_TEXT[p].kurz}</p>
                {erlaubt && (
                  <div className="flex flex-wrap gap-2">
                    <LinkDialog
                      adresse={formularName(`interessentenlink-${p.toLowerCase()}`)}
                      knopf={gueltig ? "Neuen Link erzeugen" : "Link erzeugen"}
                      titel={`Link erzeugen: ${PHASE_TEXT[p].titel}`}
                      beschreibung="Gefragt und gezeigt wird nur, was Sie hier freigeben."
                      felder={linkFelder(p, vorgaben)}
                      werte={linkWerte(p, vorgaben, stelle)}
                      versteckt={{ id, phase: p }}
                      einmalig
                    />
                    {gueltig && <FormularDialog knopf="Widerrufen" knopfVariante="geist" titel="Link widerrufen?" aktion={widerrufeLinkAktion} felder={[]} versteckt={{ id: gueltig.id }} absenden="Widerrufen" absendenVariante="gefahr" vorspann={<p className="text-gedaempft">Wer den Link danach öffnet, sieht nur noch, dass er nicht mehr gültig ist. Bisherige Angaben bleiben hier stehen.</p>} />}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Karte>
  );
}
